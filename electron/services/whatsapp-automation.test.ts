import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DisconnectReason } from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import { describe, expect, it, vi } from 'vitest';
import type { WhatsAppConnectionStatus } from '../../shared/types.js';
import { OUTDATED_CLIENT, WhatsAppAutomation, WhatsAppNotConnectedError, type WhatsAppSocket } from './whatsapp-automation.js';

class FakeSocket {
  ev = new EventEmitter();
  user = { id: '919876543210:7@s.whatsapp.net' };
  sent: Array<{ jid: string; text: string }> = [];
  registered = new Set(['919000000001']);
  logout = vi.fn(async () => undefined);
  end = vi.fn(async () => undefined);
  onWhatsApp = vi.fn(async (number: string) => [{ jid: `${number}@s.whatsapp.net`, exists: this.registered.has(number) }]);
  sendMessage = vi.fn(async (jid: string, content: { text: string }) => { this.sent.push({ jid, text: content.text }); return { key: { id: `MSG${this.sent.length}` } }; });
  emit(update: object) { this.ev.emit('connection.update', update); }
  open() { this.emit({ connection: 'open' }); }
  close(code: number) { this.emit({ connection: 'close', lastDisconnect: { error: new Boom('closed', { statusCode: code }) } }); }
}

function setup(fetchVersion?: () => Promise<[number, number, number] | undefined>) {
  const authDir = path.join(mkdtempSync(path.join(tmpdir(), 'wa-test-')), 'session');
  mkdirSync(authDir); writeFileSync(path.join(authDir, 'creds.json'), '{}');
  const sockets: FakeSocket[] = [];
  const states: WhatsAppConnectionStatus[] = [];
  const versions: Array<[number, number, number] | undefined> = [];
  const automation = new WhatsAppAutomation(authDir, s => states.push(s), {
    sendGapMs: 0, sendTimeoutMs: 200,
    createSocket: async (_dir, version) => { const socket = new FakeSocket(); sockets.push(socket); versions.push(version); return socket as unknown as WhatsAppSocket; },
    fetchVersion: fetchVersion ?? (async () => undefined),
  });
  const flush = () => new Promise(resolve => setTimeout(resolve, 0));
  return { automation, sockets, states, versions, authDir, flush, last: () => sockets[sockets.length - 1] };
}

describe('WhatsAppAutomation connection', () => {
  it('retries with the current WhatsApp Web version when WhatsApp rejects the built-in one (405)', async () => {
    const { automation, versions, last } = setup(async () => [2, 3000, 999]);
    await automation.connect();
    last().close(OUTDATED_CLIENT);
    await vi.waitFor(() => expect(versions).toEqual([undefined, [2, 3000, 999]]));
    last().emit({ qr: 'pairing-code' });
    await vi.waitFor(() => expect(automation.status().state).toBe('qr'));
  });

  it('stops retrying and explains when WhatsApp keeps rejecting the app', async () => {
    const { automation, sockets, last } = setup(async () => [2, 3000, 999]);
    await automation.connect();
    last().close(OUTDATED_CLIENT);
    await vi.waitFor(() => expect(sockets).toHaveLength(2));
    last().close(OUTDATED_CLIENT);
    await new Promise(r => setTimeout(r, 20));
    expect(sockets).toHaveLength(2);
    expect(automation.status()).toMatchObject({ state: 'error' });
    expect(automation.status().message).toContain('405');
  });

  it('reconnects after the restart WhatsApp requests right after the QR scan', async () => {
    const { automation, sockets, flush, last } = setup();
    await automation.connect();
    last().emit({ qr: 'pairing-code' });
    await vi.waitFor(() => expect(automation.status().state).toBe('qr'));
    last().close(DisconnectReason.restartRequired);
    await flush();
    expect(sockets).toHaveLength(2);
    last().open();
    expect(automation.status()).toMatchObject({ state: 'connected', account: '919876543210' });
  });

  it('reconnects with a delay after a dropped connection', async () => {
    vi.useFakeTimers();
    try {
      const { automation, sockets, last } = setup();
      await automation.connect(); last().open();
      last().close(DisconnectReason.connectionLost);
      expect(automation.status().state).toBe('connecting');
      expect(automation.isConnected()).toBe(false);
      await vi.advanceTimersByTimeAsync(2000);
      expect(sockets).toHaveLength(2);
      last().open();
      expect(automation.isConnected()).toBe(true);
    } finally { vi.useRealTimers(); }
  });

  it('clears the stored session when the phone logs the device out, and does not loop', async () => {
    const { automation, sockets, authDir, flush, last } = setup();
    await automation.connect(); last().open();
    last().close(DisconnectReason.loggedOut);
    await flush();
    expect(automation.status().state).toBe('disconnected');
    expect(existsSync(authDir)).toBe(false);
    expect(sockets).toHaveLength(1);
  });

  it('stops when the QR code expires instead of cycling QR codes forever', async () => {
    const { automation, sockets, flush, last } = setup();
    await automation.connect();
    last().emit({ qr: 'pairing-code' }); await flush();
    last().close(DisconnectReason.timedOut); await flush();
    expect(automation.status()).toMatchObject({ state: 'disconnected', message: expect.stringContaining('expired') });
    expect(sockets).toHaveLength(1);
    await automation.connect();
    expect(sockets).toHaveLength(2);
  });

  it('ignores events from a socket after disconnect and only opens one socket for concurrent connects', async () => {
    const { automation, sockets, last } = setup();
    await Promise.all([automation.connect(), automation.connect()]);
    expect(sockets).toHaveLength(1);
    const old = last(); old.open();
    await automation.disconnect();
    expect(old.logout).toHaveBeenCalled();
    old.open();
    expect(automation.status().state).toBe('disconnected');
  });
});

describe('WhatsAppAutomation sending', () => {
  it('reports not-connected so the message can stay queued', async () => {
    const { automation } = setup();
    await expect(automation.send('919000000001', 'hi')).rejects.toBeInstanceOf(WhatsAppNotConnectedError);
  });

  it('sends to the JID WhatsApp returns, one message at a time', async () => {
    const { automation, last } = setup();
    await automation.connect(); last().open();
    const ids = await Promise.all([automation.send('+91 90000 00001', 'one'), automation.send('919000000001', 'two')]);
    expect(ids).toEqual(['MSG1', 'MSG2']);
    expect(last().sent.map(m => m.text)).toEqual(['one', 'two']);
    expect(last().sent[0].jid).toBe('919000000001@s.whatsapp.net');
  });

  it('fails clearly for a number that is not on WhatsApp', async () => {
    const { automation, last } = setup();
    await automation.connect(); last().open();
    await expect(automation.send('919111111111', 'hi')).rejects.toThrow('not registered on WhatsApp');
    expect(last().sendMessage).not.toHaveBeenCalled();
  });

  it('treats a hung send as retryable rather than a permanent failure', async () => {
    const { automation, last } = setup();
    await automation.connect(); last().open();
    last().sendMessage.mockImplementationOnce(() => new Promise(() => undefined));
    await expect(automation.send('919000000001', 'hi')).rejects.toBeInstanceOf(WhatsAppNotConnectedError);
    await expect(automation.send('919000000001', 'again')).resolves.toBe('MSG1');
  });

  it('rejects numbers without the Indian country code', async () => {
    const { automation } = setup();
    await expect(automation.send('12345', 'hi')).rejects.toThrow('country code 91');
  });
});
