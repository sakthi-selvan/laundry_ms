import { describe, expect, it, vi } from 'vitest';
import { WhatsAppNotConnectedError } from './whatsapp-automation.js';
import { AUTO_MESSAGES_OFF, autoSendAllowed, createWhatsAppDelivery, whatsappNumber, type MessageSource, type WhatsAppDeliveryStore, type WhatsAppSender } from './whatsapp-delivery.js';

type LogRow = { id: string; orderId: string; customerId: string; type: 'confirmation' | 'ready' | 'reminder'; source: MessageSource; status: 'queued' | 'sent' | 'failed'; error?: string; providerId?: string };
const AUTO_ON = { whatsappAutomationEnabled: true, whatsappAutoMessages: true, whatsappAutoConfirmation: true, whatsappAutoReady: true };

function setup(connected = true, auto: Partial<typeof AUTO_ON> = {}) {
  const logs: LogRow[] = [];
  const order = { id: 'o1', customerId: 'c1', customerName: 'Arun', orderNumber: 'LD-1', tagCode: '1047', mobile: '9000000001', whatsapp: '', whatsappOptIn: true, total: 100, paid: 0, balance: 100, expectedDeliveryAt: '2026-11-20T10:00:00Z', items: [] } as any;
  const settings = { shopName: 'Shop', communicationLanguage: 'en', ...AUTO_ON, ...auto } as any;
  const db: WhatsAppDeliveryStore = {
    getOrder: () => order,
    settings: () => settings,
    hasWhatsAppLog: (orderId, type) => logs.some(l => l.orderId === orderId && l.type === type && l.status !== 'failed'),
    createWhatsAppLog: (orderId, customerId, type, source) => { const id = `log${logs.length + 1}`; logs.push({ id, orderId, customerId, type: type as LogRow['type'], source, status: 'queued' }); return id; },
    completeWhatsAppLog: (id, providerId) => Object.assign(logs.find(l => l.id === id)!, { status: 'sent', providerId }),
    failWhatsAppLog: (id, error) => Object.assign(logs.find(l => l.id === id)!, { status: 'failed', error }),
    pendingWhatsAppLogs: () => logs.filter(l => l.status === 'queued'),
  };
  const state = { connected };
  const sender = {
    isConnected: () => state.connected,
    connect: vi.fn(async () => undefined),
    send: vi.fn(async (_phone: string, _text: string) => 'WAID'),
  } satisfies WhatsAppSender;
  return { logs, order, settings, db, state, sender, delivery: createWhatsAppDelivery(db, sender) };
}

describe('automatic message switch', () => {
  it('allows automatic messages only when linked, switched on, and that type is on', () => {
    expect(autoSendAllowed(AUTO_ON, 'confirmation')).toBe(true);
    expect(autoSendAllowed({ ...AUTO_ON, whatsappAutoMessages: false }, 'confirmation')).toBe(false);
    expect(autoSendAllowed({ ...AUTO_ON, whatsappAutomationEnabled: false }, 'ready')).toBe(false);
    expect(autoSendAllowed({ ...AUTO_ON, whatsappAutoReady: false }, 'ready')).toBe(false);
    expect(autoSendAllowed(AUTO_ON, 'reminder')).toBe(false); // reminders are only ever sent by hand
  });

  it('sends nothing and logs nothing automatically when the master switch is off', async () => {
    const { delivery, logs, sender } = setup(true, { whatsappAutoMessages: false });
    await expect(delivery.dispatch('o1', 'confirmation', 'auto')).resolves.toEqual({ status: 'off' });
    expect(sender.send).not.toHaveBeenCalled();
    expect(logs).toHaveLength(0);
  });

  it('still lets staff send a message by hand while automation is off', async () => {
    const { delivery, sender } = setup(true, { whatsappAutoMessages: false });
    await expect(delivery.dispatch('o1', 'ready', 'manual')).resolves.toEqual({ status: 'sent' });
    expect(sender.send).toHaveBeenCalledTimes(1);
  });

  it('drops automatic messages queued before the switch was turned off, but keeps manual ones', async () => {
    const { delivery, logs, sender, settings, state } = setup(false);
    await delivery.dispatch('o1', 'confirmation', 'auto');
    await delivery.dispatch('o1', 'reminder', 'manual');
    settings.whatsappAutoMessages = false;
    state.connected = true;
    await delivery.resumePending();
    expect(logs.map(l => [l.type, l.status])).toEqual([['confirmation', 'failed'], ['reminder', 'sent']]);
    expect(logs[0].error).toBe(AUTO_MESSAGES_OFF);
    expect(sender.send).toHaveBeenCalledTimes(1);
  });
});

describe('WhatsApp delivery queue', () => {
  it('sends immediately when connected, with the tag code in the text', async () => {
    const { delivery, logs, sender } = setup();
    await expect(delivery.dispatch('o1', 'confirmation', 'auto')).resolves.toEqual({ status: 'sent' });
    expect(sender.send).toHaveBeenCalledWith('919000000001', expect.stringContaining('1047'));
    expect(logs[0]).toMatchObject({ status: 'sent', providerId: 'WAID', source: 'auto' });
  });

  it('queues while disconnected, starts connecting, and sends exactly once on reconnect', async () => {
    const { delivery, logs, sender, state } = setup(false);
    await expect(delivery.dispatch('o1', 'ready', 'auto')).resolves.toEqual({ status: 'queued' });
    expect(sender.connect).toHaveBeenCalled();
    expect(sender.send).not.toHaveBeenCalled();
    state.connected = true;
    await Promise.all([delivery.resumePending(), delivery.resumePending()]);
    expect(sender.send).toHaveBeenCalledTimes(1);
    expect(logs[0].status).toBe('sent');
  });

  it('keeps a message queued (not failed) when the connection drops mid-send', async () => {
    const { delivery, logs, sender } = setup();
    sender.send.mockRejectedValueOnce(new WhatsAppNotConnectedError());
    await expect(delivery.dispatch('o1', 'reminder', 'manual')).resolves.toEqual({ status: 'queued' });
    expect(logs[0].status).toBe('queued');
    await delivery.resumePending();
    expect(logs[0].status).toBe('sent');
  });

  it('records a real failure once and surfaces it to the caller', async () => {
    const { delivery, logs, sender } = setup();
    sender.send.mockRejectedValueOnce(new Error('+919000000001 is not registered on WhatsApp'));
    await expect(delivery.dispatch('o1', 'confirmation', 'manual')).rejects.toThrow('not registered');
    expect(logs[0]).toMatchObject({ status: 'failed', error: expect.stringContaining('not registered') });
  });

  it('does not log anything for an invalid number or a customer without consent', async () => {
    const { delivery, logs, order } = setup();
    order.mobile = '123';
    await expect(delivery.dispatch('o1', 'confirmation', 'manual')).rejects.toThrow('invalid');
    order.mobile = '9000000001'; order.whatsappOptIn = false;
    await expect(delivery.dispatch('o1', 'confirmation', 'manual')).rejects.toThrow('opted in');
    expect(logs).toHaveLength(0);
  });

  it('never repeats an automatic message but allows a manual resend', async () => {
    const { delivery, sender } = setup();
    await delivery.dispatch('o1', 'confirmation', 'auto');
    await delivery.dispatch('o1', 'confirmation', 'auto');
    expect(sender.send).toHaveBeenCalledTimes(1);
    await delivery.dispatch('o1', 'confirmation', 'manual');
    expect(sender.send).toHaveBeenCalledTimes(2);
  });

  it('normalises 10-digit and +91 numbers', () => {
    expect(whatsappNumber({ mobile: '90000 00001', whatsapp: '' } as any)).toBe('919000000001');
    expect(whatsappNumber({ mobile: 'x', whatsapp: '+91-9000000002' } as any)).toBe('919000000002');
  });
});
