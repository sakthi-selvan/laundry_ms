import { randomUUID } from 'node:crypto';
import { personalize } from '../../shared/marketing.js';
import type { CampaignStatus } from '../../shared/types.js';

export interface CampaignRecipient { id: string; name: string; phone: string; }
type Send = (phone: string, text: string, image?: Buffer) => Promise<unknown>;
/** Keeps a permanent record of each campaign, so results survive a restart. */
export interface CampaignRecorder {
  begin(id: string, message: string, imageName: string | null, imagePath: string | null, total: number): void;
  result(id: string, recipient: CampaignRecipient, status: 'sent' | 'failed', error?: string): void;
  finish(id: string, stoppedReason: string | null): void;
}
export interface CampaignImage { bytes: Buffer; name: string; path: string; }
const isDisconnect = (e: unknown) => e instanceof Error && e.name === 'WhatsAppNotConnectedError';

/**
 * Sends one marketing message to many customers, one after another, in the background.
 * A random pause between customers keeps the pace human-like so WhatsApp does not flag the number.
 * If WhatsApp disconnects, the campaign stops and reports who was not reached.
 */
export class MarketingCampaign {
  private state: CampaignStatus = { campaignId: null, running: false, total: 0, sent: 0, failed: 0, stoppedReason: null, failures: [], finishedAt: null };
  private cancelled = false;

  constructor(private readonly send: Send, private readonly pause: () => Promise<void> = () => new Promise(r => setTimeout(r, 3000 + Math.random() * 4000)), private readonly recorder?: CampaignRecorder) {}

  status(): CampaignStatus { return { ...this.state, failures: [...this.state.failures] }; }
  cancel() { if (this.state.running) this.cancelled = true; }

  start(recipients: CampaignRecipient[], text: string, image: Buffer | CampaignImage | undefined, shopName: string) {
    const picture = Buffer.isBuffer(image) ? { bytes: image, name: 'image', path: '' } : image;
    if (this.state.running) throw new Error('A campaign is already sending. Wait for it to finish or stop it.');
    if (!recipients.length) throw new Error('Choose at least one customer');
    if (!text.trim() && !picture) throw new Error('Add an image or a message');
    this.cancelled = false;
    const id = randomUUID();
    this.safely(() => this.recorder?.begin(id, text, picture?.name ?? null, picture?.path || null, recipients.length));
    this.state = { campaignId: id, running: true, total: recipients.length, sent: 0, failed: 0, stoppedReason: null, failures: [], finishedAt: null };
    const done = this.run(id, recipients, text, picture?.bytes, shopName);
    return { id, total: recipients.length, done };
  }

  /** Recording must never stop the sending. */
  private safely(record: () => void) { try { record(); } catch { /* database closed or busy */ } }

  private async run(id: string, recipients: CampaignRecipient[], text: string, image: Buffer | undefined, shopName: string) {
    for (const [i, r] of recipients.entries()) {
      if (this.cancelled) { this.state.stoppedReason = 'Stopped by you'; break; }
      try { await this.send(r.phone, personalize(text, r.name, shopName), image); this.state.sent++; this.safely(() => this.recorder?.result(id, r, 'sent')); }
      catch (error) {
        if (isDisconnect(error)) { this.state.stoppedReason = 'WhatsApp disconnected. Reconnect and send again to the customers not reached.'; this.state.failures.push(...recipients.slice(i).map(x => ({ name: x.name, phone: x.phone, reason: 'Not sent (WhatsApp disconnected)' }))); this.state.failed += recipients.length - i; for (const x of recipients.slice(i)) this.safely(() => this.recorder?.result(id, x, 'failed', 'Not sent (WhatsApp disconnected)')); break; }
        const reason = error instanceof Error ? error.message : String(error);
        this.state.failed++; this.state.failures.push({ name: r.name, phone: r.phone, reason }); this.safely(() => this.recorder?.result(id, r, 'failed', reason));
      }
      if (i < recipients.length - 1 && !this.cancelled) await this.pause();
    }
    if (this.cancelled && !this.state.stoppedReason && this.state.sent + this.state.failed < this.state.total) this.state.stoppedReason = 'Stopped by you';
    this.state.running = false; this.state.finishedAt = new Date().toISOString();
    this.safely(() => this.recorder?.finish(id, this.state.stoppedReason));
  }
}
