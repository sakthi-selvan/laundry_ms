import makeWASocket, { Browsers, DisconnectReason, fetchLatestWaWebVersion, useMultiFileAuthState, type WASocket, type WAVersion } from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import pino from 'pino';
import QRCode from 'qrcode';
import { rmSync } from 'node:fs';
import type { WhatsAppConnectionStatus } from '../../shared/types.js';

/** Thrown when a message cannot be sent right now but should be retried once WhatsApp reconnects. */
export class WhatsAppNotConnectedError extends Error {
  constructor(message = 'WhatsApp is not connected') { super(message); this.name = 'WhatsAppNotConnectedError'; }
}

export type WhatsAppSocket = Pick<WASocket, 'ev' | 'user' | 'sendMessage' | 'onWhatsApp' | 'logout' | 'end'>;
export type WhatsAppSocketFactory = (authDir: string, version?: WAVersion) => Promise<WhatsAppSocket>;
export interface WhatsAppAutomationOptions { createSocket?: WhatsAppSocketFactory; sendGapMs?: number; sendTimeoutMs?: number; fetchVersion?: () => Promise<WAVersion | undefined>; }

/** WhatsApp answers 405 when the app reports a WhatsApp Web version it no longer accepts. */
export const OUTDATED_CLIENT = 405;
const fetchCurrentVersion = async () => { const result = await fetchLatestWaWebVersion({}); return result.isLatest ? result.version : undefined; };

const createBaileysSocket: WhatsAppSocketFactory = async (authDir, version) => {
  const { state, saveCreds } = await useMultiFileAuthState(authDir);
  const socket = makeWASocket({ auth: state, logger: pino({ level: 'silent' }), browser: Browsers.windows('Laundry Desk'), markOnlineOnConnect: false, syncFullHistory: false, generateHighQualityLinkPreview: false, ...(version ? { version } : {}) });
  socket.ev.on('creds.update', saveCreds);
  return socket;
};

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const errorText = (error: unknown) => error instanceof Error ? error.message : String(error);
/** Phone-side session ended or is unusable: stored credentials must be discarded and the QR scanned again. */
const SESSION_ENDED = new Set<number>([DisconnectReason.loggedOut, DisconnectReason.badSession, DisconnectReason.forbidden, DisconnectReason.multideviceMismatch]);

export class WhatsAppAutomation {
  private socket?: WhatsAppSocket;
  private opening?: Promise<void>;
  private generation = 0;
  private manualStop = false;
  private reconnectTimer?: NodeJS.Timeout;
  private reconnectAttempts = 0;
  private awaitingScan = false;
  private sendChain: Promise<unknown> = Promise.resolve();
  private lastSentAt = 0;
  private readonly createSocket: WhatsAppSocketFactory;
  private readonly sendGapMs: number;
  private readonly sendTimeoutMs: number;
  private readonly fetchVersion: () => Promise<WAVersion | undefined>;
  /** Set after WhatsApp rejected the built-in version: the current WhatsApp Web version, looked up online. */
  private version?: WAVersion;
  private versionLookedUp = false;
  private current: WhatsAppConnectionStatus = { state: 'disconnected', updatedAt: new Date().toISOString() };

  constructor(private readonly authDir: string, private readonly publish: (status: WhatsAppConnectionStatus) => void, options: WhatsAppAutomationOptions = {}) {
    this.createSocket = options.createSocket ?? createBaileysSocket;
    this.sendGapMs = options.sendGapMs ?? 1500;
    this.sendTimeoutMs = options.sendTimeoutMs ?? 30000;
    this.fetchVersion = options.fetchVersion ?? fetchCurrentVersion;
  }

  status() { return this.current; }
  isConnected() { return this.current.state === 'connected' && this.socket !== undefined; }

  private update(next: Omit<WhatsAppConnectionStatus, 'updatedAt'>) {
    this.current = { ...next, updatedAt: new Date().toISOString() };
    this.publish(this.current);
  }

  /** Starts (or resumes) the linked-device session. Safe to call repeatedly. */
  async connect() {
    this.manualStop = false;
    if (this.opening) { await this.opening; return this.current; }
    if (this.socket) return this.current;
    clearTimeout(this.reconnectTimer);
    await this.open();
    return this.current;
  }

  private open() {
    const run = this.openSocket().finally(() => { if (this.opening === run) this.opening = undefined; });
    this.opening = run;
    return run;
  }

  private async openSocket() {
    const generation = ++this.generation;
    this.update({ state: 'connecting', message: 'Connecting to WhatsApp…' });
    let socket: WhatsAppSocket;
    try {
      socket = await this.createSocket(this.authDir, this.version);
    } catch (error) {
      if (generation === this.generation) this.update({ state: 'error', message: `Could not start WhatsApp: ${errorText(error)}` });
      return;
    }
    // disconnect()/shutdown() ran while the socket was being created.
    if (generation !== this.generation || this.manualStop) { void socket.end(undefined).catch(() => undefined); return; }
    this.socket = socket;
    socket.ev.on('connection.update', update => {
      if (this.socket !== socket) return; // event from a socket that was already replaced or closed
      if (update.qr) {
        this.awaitingScan = true;
        void QRCode.toDataURL(update.qr, { width: 360, margin: 1 })
          .then(qrDataUrl => { if (this.socket === socket) this.update({ state: 'qr', qrDataUrl, message: 'Scan from WhatsApp → Linked devices' }); })
          .catch(error => { if (this.socket === socket) this.update({ state: 'error', message: `Could not draw the QR code: ${errorText(error)}` }); });
      }
      if (update.connection === 'open') {
        this.reconnectAttempts = 0;
        this.awaitingScan = false;
        this.update({ state: 'connected', account: socket.user?.id?.split(':')[0], message: 'Automatic transactional messages are ready' });
      }
      if (update.connection === 'close') this.handleClose(update.lastDisconnect?.error);
    });
  }

  private handleClose(error: Error | undefined) {
    const wasShowingQr = this.awaitingScan;
    this.awaitingScan = false;
    this.socket = undefined;
    if (this.manualStop) return;
    const code = new Boom(error).output.statusCode;
    if (SESSION_ENDED.has(code)) {
      this.clearSession();
      this.update({ state: 'disconnected', message: 'WhatsApp session ended on the phone. Click Connect and scan the QR code again.' });
      return;
    }
    if (code === DisconnectReason.connectionReplaced) {
      this.update({ state: 'error', message: 'This WhatsApp session was opened somewhere else. Close the other Laundry Desk window, then click Connect.' });
      return;
    }
    if (code === DisconnectReason.restartRequired) { void this.open(); return; } // normal right after scanning the QR code
    if (code === OUTDATED_CLIENT) {
      if (!this.versionLookedUp) {
        // Look up the WhatsApp Web version WhatsApp accepts today and try once more with it.
        this.versionLookedUp = true;
        this.update({ state: 'connecting', message: 'Updating the WhatsApp connection…' });
        void this.fetchVersion().catch(() => undefined).then(version => {
          if (this.manualStop || this.socket || this.opening) return;
          if (version) { this.version = version; void this.open(); return; }
          this.update({ state: 'error', message: 'WhatsApp refused the connection (code 405) and the current version could not be checked. Check the internet connection, then click Connect.' });
        });
        return;
      }
      this.versionLookedUp = false; // allow a fresh lookup on the next Connect
      this.update({ state: 'error', message: 'WhatsApp refused this version of the app (code 405). Check that the computer date and time are correct, then click Connect. If it keeps happening, install the latest Smart Dry Live Studio update.' });
      return;
    }
    if (wasShowingQr && code === DisconnectReason.timedOut) {
      this.update({ state: 'disconnected', message: 'The QR code expired before it was scanned. Click Connect to get a new one.' });
      return;
    }
    const delay = Math.min(60000, 2000 * 2 ** this.reconnectAttempts++);
    this.update({ state: 'connecting', message: `Connection lost${code ? ` (code ${code})` : ''}. Reconnecting in ${Math.round(delay / 1000)}s…` });
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => { if (!this.manualStop && !this.socket && !this.opening) void this.open(); }, delay);
  }

  private clearSession() {
    try { rmSync(this.authDir, { recursive: true, force: true }); } catch { /* best effort */ }
  }

  /** Logs out on the phone and removes the stored session. */
  async disconnect() {
    this.manualStop = true;
    this.generation++;
    clearTimeout(this.reconnectTimer);
    const socket = this.socket;
    this.socket = undefined;
    if (socket) {
      await socket.logout().catch(() => undefined);
      await socket.end(undefined).catch(() => undefined);
    }
    this.clearSession();
    this.update({ state: 'disconnected', message: 'Session removed from this computer' });
    return this.current;
  }

  /** Closes the connection on app exit while keeping the session for next launch. */
  shutdown() {
    this.manualStop = true;
    this.generation++;
    clearTimeout(this.reconnectTimer);
    const socket = this.socket;
    this.socket = undefined;
    if (socket) void socket.end(undefined).catch(() => undefined);
  }

  /** Sends one message (text, or an image with an optional caption). Messages go one at a time with a short gap between them. */
  send(phone: string, text: string, image?: Buffer): Promise<string> {
    const number = phone.replace(/\D/g, '');
    if (!/^91\d{10}$/.test(number)) return Promise.reject(new Error('WhatsApp number must be an Indian number with country code 91'));
    const task = () => this.sendOne(number, text, image);
    const run = this.sendChain.then(task, task);
    this.sendChain = run.catch(() => undefined);
    return run;
  }

  private async sendOne(number: string, text: string, image?: Buffer) {
    if (!this.isConnected()) throw new WhatsAppNotConnectedError();
    const cooldown = this.sendGapMs - (Date.now() - this.lastSentAt);
    if (cooldown > 0) await wait(cooldown);
    const socket = this.socket;
    if (!socket || !this.isConnected()) throw new WhatsAppNotConnectedError();
    try {
      const [contact] = (await this.withTimeout(socket.onWhatsApp(number))) ?? [];
      if (!contact?.exists) throw new Error(`+${number} is not registered on WhatsApp`);
      const result = await this.withTimeout(socket.sendMessage(contact.jid, image ? { image, caption: text || undefined } : { text }));
      this.lastSentAt = Date.now();
      return result?.key?.id || 'sent';
    } catch (error) {
      // A dropped connection mid-send is retryable; anything else is a real failure.
      if (error instanceof WhatsAppNotConnectedError || this.socket !== socket || !this.isConnected()) throw new WhatsAppNotConnectedError(`WhatsApp connection dropped while sending: ${errorText(error)}`);
      throw error;
    }
  }

  private withTimeout<T>(promise: Promise<T>) {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new WhatsAppNotConnectedError('WhatsApp did not respond in time')), this.sendTimeoutMs); });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
  }
}
