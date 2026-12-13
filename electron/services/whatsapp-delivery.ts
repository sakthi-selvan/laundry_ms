import type { OrderDetail, ShopSettings } from '../../shared/types.js';
import { WhatsAppNotConnectedError } from './whatsapp-automation.js';
import { buildWhatsAppMessage, type WhatsAppMessageType } from './whatsapp-templates.js';

/** auto: the app sends it on its own (new order saved, order marked ready). manual: staff pressed Send on an order. */
export type MessageSource = 'auto' | 'manual';

/** The parts of LaundryDatabase that message delivery needs. */
export interface WhatsAppDeliveryStore {
  getOrder(id: string): OrderDetail;
  settings(): ShopSettings;
  hasWhatsAppLog(orderId: string, type: string): boolean;
  createWhatsAppLog(orderId: string, customerId: string, type: string, source: MessageSource): string;
  completeWhatsAppLog(id: string, providerId: string): void;
  failWhatsAppLog(id: string, error: string): void;
  pendingWhatsAppLogs(): Array<{ id: string; orderId: string; type: WhatsAppMessageType; source: MessageSource }>;
}

/** The parts of WhatsAppAutomation that message delivery needs. */
export interface WhatsAppSender {
  isConnected(): boolean;
  connect(): Promise<unknown>;
  send(phone: string, text: string): Promise<string>;
}

type Log = { id: string; orderId: string; type: WhatsAppMessageType; source: MessageSource };
const errorText = (error: unknown) => error instanceof Error ? error.message : String(error);
export const AUTO_MESSAGES_OFF = 'Not sent: automatic WhatsApp messages are turned off in Settings';

type AutoSettings = Pick<ShopSettings, 'whatsappAutomationEnabled' | 'whatsappAutoMessages' | 'whatsappAutoConfirmation' | 'whatsappAutoReady'>;
/** Whether the app may send this message on its own: only when WhatsApp is linked, the master switch is on, and that message type is on. */
export function autoSendAllowed(settings: AutoSettings, type: WhatsAppMessageType) {
  if (!settings.whatsappAutomationEnabled || !settings.whatsappAutoMessages) return false;
  return type === 'confirmation' ? settings.whatsappAutoConfirmation : type === 'ready' ? settings.whatsappAutoReady : false;
}

export function whatsappNumber(order: Pick<OrderDetail, 'mobile' | 'whatsapp'>) {
  const digits = String(order.whatsapp || order.mobile || '').replace(/\D/g, '');
  const number = digits.length === 10 ? `91${digits}` : digits;
  if (!/^91\d{10}$/.test(number)) throw new Error('Customer WhatsApp number is invalid');
  return number;
}

/**
 * The message log table is the single source of truth: a log stays 'queued' until it is either
 * sent or fails for a reason other than a dropped connection. Logs being sent right now are tracked
 * so a reconnect (which re-runs the queue) never sends the same message twice.
 */
export function createWhatsAppDelivery(db: WhatsAppDeliveryStore, sender: WhatsAppSender) {
  const inFlight = new Set<string>();
  let resuming = false;

  /** Attempts one queued log. 'queued': waiting for a connection. 'off': an automatic message that is no longer allowed. Throws when it failed for good. */
  async function deliver(log: Log): Promise<'sent' | 'queued' | 'off'> {
    if (inFlight.has(log.id)) return 'queued';
    // Checked again at send time: a message queued while offline must not go out after automation was switched off.
    if (log.source === 'auto' && !autoSendAllowed(db.settings(), log.type)) { db.failWhatsAppLog(log.id, AUTO_MESSAGES_OFF); return 'off'; }
    inFlight.add(log.id);
    try {
      const order = db.getOrder(log.orderId);
      if (!order.whatsappOptIn) throw new Error('Customer WhatsApp consent was removed');
      const providerId = await sender.send(whatsappNumber(order), buildWhatsAppMessage(order, db.settings(), log.type));
      db.completeWhatsAppLog(log.id, providerId);
      return 'sent';
    } catch (error) {
      if (error instanceof WhatsAppNotConnectedError) return 'queued';
      try { db.failWhatsAppLog(log.id, errorText(error)); } catch { /* database already closed during shutdown */ }
      throw error;
    } finally {
      inFlight.delete(log.id);
    }
  }

  /** Records a message and sends it now if connected, otherwise leaves it queued for the next connection. */
  async function dispatch(orderId: string, type: WhatsAppMessageType, source: MessageSource): Promise<{ status: 'sent' | 'queued' | 'off' }> {
    if (source === 'auto' && !autoSendAllowed(db.settings(), type)) return { status: 'off' };
    const order = db.getOrder(orderId);
    if (!order.whatsappOptIn) throw new Error('Customer has not opted in to automatic WhatsApp messages');
    whatsappNumber(order); // reject an invalid number before anything is logged
    if (source === 'auto' && db.hasWhatsAppLog(orderId, type)) return { status: 'sent' }; // never repeat an automatic message
    const id = db.createWhatsAppLog(order.id, order.customerId, type, source);
    if (!sender.isConnected()) { void sender.connect().catch(() => undefined); return { status: 'queued' }; }
    return { status: await deliver({ id, orderId: order.id, type, source }) };
  }

  /** Sends every queued message, oldest first. Called whenever the connection opens. */
  async function resumePending() {
    if (resuming) return;
    resuming = true;
    try {
      for (const log of db.pendingWhatsAppLogs()) {
        if (!sender.isConnected()) break;
        try { await deliver(log); } catch { /* failure already recorded on the log */ }
      }
    } finally {
      resuming = false;
    }
  }

  return { dispatch, resumePending };
}
