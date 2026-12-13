import { personalize } from '../../shared/marketing.js';
import type { CampaignStatus } from '../../shared/types.js';

export interface CampaignRecipient { id: string; name: string; phone: string; }
type Send = (phone: string, text: string, image?: Buffer) => Promise<unknown>;
const isDisconnect = (e: unknown) => e instanceof Error && e.name === 'WhatsAppNotConnectedError';

/**
 * Sends one marketing message to many customers, one after another, in the background.
 * A random pause between customers keeps the pace human-like so WhatsApp does not flag the number.
 * If WhatsApp disconnects, the campaign stops and reports who was not reached.
 */
export class MarketingCampaign {
  private state: CampaignStatus = { running: false, total: 0, sent: 0, failed: 0, stoppedReason: null, failures: [], finishedAt: null };
  private cancelled = false;

  constructor(private readonly send: Send, private readonly pause: () => Promise<void> = () => new Promise(r => setTimeout(r, 3000 + Math.random() * 4000))) {}

  status(): CampaignStatus { return { ...this.state, failures: [...this.state.failures] }; }
  cancel() { if (this.state.running) this.cancelled = true; }

  start(recipients: CampaignRecipient[], text: string, image: Buffer | undefined, shopName: string) {
    if (this.state.running) throw new Error('A campaign is already sending. Wait for it to finish or stop it.');
    if (!recipients.length) throw new Error('Choose at least one customer');
    if (!text.trim() && !image) throw new Error('Add an image or a message');
    this.cancelled = false;
    this.state = { running: true, total: recipients.length, sent: 0, failed: 0, stoppedReason: null, failures: [], finishedAt: null };
    const done = this.run(recipients, text, image, shopName);
    return { total: recipients.length, done };
  }

  private async run(recipients: CampaignRecipient[], text: string, image: Buffer | undefined, shopName: string) {
    for (const [i, r] of recipients.entries()) {
      if (this.cancelled) { this.state.stoppedReason = 'Stopped by you'; break; }
      try { await this.send(r.phone, personalize(text, r.name, shopName), image); this.state.sent++; }
      catch (error) {
        if (isDisconnect(error)) { this.state.stoppedReason = 'WhatsApp disconnected. Reconnect and send again to the customers not reached.'; this.state.failures.push(...recipients.slice(i).map(x => ({ name: x.name, phone: x.phone, reason: 'Not sent (WhatsApp disconnected)' }))); this.state.failed += recipients.length - i; break; }
        this.state.failed++; this.state.failures.push({ name: r.name, phone: r.phone, reason: error instanceof Error ? error.message : String(error) });
      }
      if (i < recipients.length - 1 && !this.cancelled) await this.pause();
    }
    this.state.running = false; this.state.finishedAt = new Date().toISOString();
  }
}
