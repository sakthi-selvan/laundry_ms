import { describe, expect, it, vi } from 'vitest';
import { WhatsAppNotConnectedError } from './whatsapp-automation.js';
import { createWhatsAppDelivery, whatsappNumber, type WhatsAppDeliveryStore, type WhatsAppSender } from './whatsapp-delivery.js';

type LogRow = { id: string; orderId: string; customerId: string; type: 'confirmation' | 'ready' | 'reminder'; status: 'queued' | 'sent' | 'failed'; error?: string; providerId?: string };

function setup(connected = true) {
  const logs: LogRow[] = [];
  const order = { id: 'o1', customerId: 'c1', customerName: 'Arun', orderNumber: 'LD-1', mobile: '9000000001', whatsapp: '', whatsappOptIn: true, total: 100, paid: 0, balance: 100, expectedDeliveryAt: '2026-11-20T10:00:00Z', items: [] } as any;
  const db: WhatsAppDeliveryStore = {
    getOrder: () => order,
    settings: () => ({ shopName: 'Shop', communicationLanguage: 'en' }) as any,
    hasWhatsAppLog: (orderId, type) => logs.some(l => l.orderId === orderId && l.type === type && l.status !== 'failed'),
    createWhatsAppLog: (orderId, customerId, type) => { const id = `log${logs.length + 1}`; logs.push({ id, orderId, customerId, type: type as LogRow['type'], status: 'queued' }); return id; },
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
  return { logs, order, db, state, sender, delivery: createWhatsAppDelivery(db, sender) };
}

describe('WhatsApp delivery queue', () => {
  it('sends immediately when connected and records the provider id', async () => {
    const { delivery, logs, sender } = setup();
    await expect(delivery.dispatch('o1', 'confirmation')).resolves.toEqual({ status: 'sent' });
    expect(sender.send).toHaveBeenCalledWith('919000000001', expect.stringContaining('LD-1'));
    expect(logs[0]).toMatchObject({ status: 'sent', providerId: 'WAID' });
  });

  it('queues while disconnected, starts connecting, and sends exactly once on reconnect', async () => {
    const { delivery, logs, sender, state } = setup(false);
    await expect(delivery.dispatch('o1', 'ready')).resolves.toEqual({ status: 'queued' });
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
    await expect(delivery.dispatch('o1', 'reminder', true)).resolves.toEqual({ status: 'queued' });
    expect(logs[0].status).toBe('queued');
    await delivery.resumePending();
    expect(logs[0].status).toBe('sent');
  });

  it('records a real failure once and surfaces it to the caller', async () => {
    const { delivery, logs, sender } = setup();
    sender.send.mockRejectedValueOnce(new Error('+919000000001 is not registered on WhatsApp'));
    await expect(delivery.dispatch('o1', 'confirmation')).rejects.toThrow('not registered');
    expect(logs[0]).toMatchObject({ status: 'failed', error: expect.stringContaining('not registered') });
  });

  it('does not log anything for an invalid number or a customer without consent', async () => {
    const { delivery, logs, order } = setup();
    order.mobile = '123';
    await expect(delivery.dispatch('o1', 'confirmation')).rejects.toThrow('invalid');
    order.mobile = '9000000001'; order.whatsappOptIn = false;
    await expect(delivery.dispatch('o1', 'confirmation')).rejects.toThrow('opted in');
    expect(logs).toHaveLength(0);
  });

  it('skips automatic duplicates but allows a manual resend', async () => {
    const { delivery, sender } = setup();
    await delivery.dispatch('o1', 'confirmation');
    await delivery.dispatch('o1', 'confirmation');
    expect(sender.send).toHaveBeenCalledTimes(1);
    await delivery.dispatch('o1', 'confirmation', true);
    expect(sender.send).toHaveBeenCalledTimes(2);
  });

  it('normalises 10-digit and +91 numbers', () => {
    expect(whatsappNumber({ mobile: '90000 00001', whatsapp: '' } as any)).toBe('919000000001');
    expect(whatsappNumber({ mobile: 'x', whatsapp: '+91-9000000002' } as any)).toBe('919000000002');
  });
});
