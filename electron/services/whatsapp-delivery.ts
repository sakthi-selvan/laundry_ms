import type { OrderDetail, ShopSettings } from '../../shared/types.js';
import { WhatsAppNotConnectedError } from './whatsapp-automation.js';
import { buildWhatsAppMessage, type WhatsAppMessageType } from './whatsapp-templates.js';

/** The parts of LaundryDatabase that message delivery needs. */
export interface WhatsAppDeliveryStore {
  getOrder(id: string): OrderDetail;
  settings(): ShopSettings;
  hasWhatsAppLog(orderId: string, type: string): boolean;
  createWhatsAppLog(orderId: string, customerId: string, type: string): string;
  completeWhatsAppLog(id: string, providerId: string): void;
  failWhatsAppLog(id: string, error: string): void;
  pendingWhatsAppLogs(): Array<{ id: string; orderId: string; type: WhatsAppMessageType }>;
}

/** The parts of WhatsAppAutomation that message delivery needs. */
export interface WhatsAppSender {
  isConnected(): boolean;
  connect(): Promise<unknown>;
  send(phone: string, text: string): Promise<string>;
}

type Log = { id: string; orderId: string; type: WhatsAppMessageType };
const errorText = (error: unknown) => error instanceof Error ? error.message : String(error);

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

  /** Attempts one queued log. Returns 'queued' when it must wait for a connection; throws when it failed for good. */
  async function deliver(log: Log): Promise<'sent' | 'queued'> {
    if (inFlight.has(log.id)) return 'queued';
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
  async function dispatch(orderId: string, type: WhatsAppMessageType, allowDuplicate = false): Promise<{ status: 'sent' | 'queued' }> {
    const order = db.getOrder(orderId);
    if (!order.whatsappOptIn) throw new Error('Customer has not opted in to automatic WhatsApp messages');
    whatsappNumber(order); // reject an invalid number before anything is logged
    if (!allowDuplicate && db.hasWhatsAppLog(orderId, type)) return { status: 'sent' };
    const id = db.createWhatsAppLog(order.id, order.customerId, type);
    if (!sender.isConnected()) { void sender.connect().catch(() => undefined); return { status: 'queued' }; }
    return { status: await deliver({ id, orderId: order.id, type }) };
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
