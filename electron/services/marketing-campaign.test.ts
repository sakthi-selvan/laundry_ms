import { describe, expect, it } from 'vitest';
import { MarketingCampaign } from './marketing-campaign.js';

const people = [{ id: '1', name: 'Arun Kumar', phone: '919876500000' }, { id: '2', name: 'Priya', phone: '919876543210' }, { id: '3', name: 'Selvi', phone: '919876522222' }];
const noPause = async () => {};

describe('marketing campaign', () => {
  it('sends a personalised message to each customer, with the image', async () => {
    const sent: Array<[string, string, boolean]> = [];
    const c = new MarketingCampaign(async (p, t, img) => { sent.push([p, t, !!img]); }, noPause);
    await c.start(people, 'Hi {name} from {shop}', Buffer.from('img'), 'SDLS').done;
    expect(sent).toEqual([['919876500000', 'Hi Arun from SDLS', true], ['919876543210', 'Hi Priya from SDLS', true], ['919876522222', 'Hi Selvi from SDLS', true]]);
    expect(c.status()).toMatchObject({ running: false, sent: 3, failed: 0, stoppedReason: null });
  });

  it('records a failed number and carries on', async () => {
    const c = new MarketingCampaign(async p => { if (p.endsWith('43210')) throw new Error('+919876543210 is not registered on WhatsApp'); }, noPause);
    await c.start(people, 'Hi', undefined, 'S').done;
    expect(c.status()).toMatchObject({ sent: 2, failed: 1, failures: [{ name: 'Priya', reason: '+919876543210 is not registered on WhatsApp' }] });
  });

  it('stops when WhatsApp disconnects and lists who was not reached', async () => {
    const c = new MarketingCampaign(async p => { if (p.endsWith('43210')) { const e = new Error('gone'); e.name = 'WhatsAppNotConnectedError'; throw e; } }, noPause);
    await c.start(people, 'Hi', undefined, 'S').done;
    const s = c.status();
    expect(s).toMatchObject({ sent: 1, failed: 2 });
    expect(s.stoppedReason).toMatch('disconnected');
    expect(s.failures.map(f => f.name)).toEqual(['Priya', 'Selvi']);
  });

  it('can be stopped, and refuses empty or overlapping campaigns', async () => {
    let c!: MarketingCampaign;
    c = new MarketingCampaign(async () => { c.cancel(); }, noPause);
    expect(() => c.start([], 'Hi', undefined, 'S')).toThrow('at least one');
    expect(() => c.start(people, '  ', undefined, 'S')).toThrow('image or a message');
    const run = c.start(people, 'Hi', undefined, 'S');
    expect(() => c.start(people, 'Hi', undefined, 'S')).toThrow('already sending');
    await run.done;
    expect(c.status()).toMatchObject({ sent: 1, stoppedReason: 'Stopped by you' });
  });

  it('keeps a record of every customer, including those not reached after a disconnect', async () => {
    const log: string[] = [];
    const recorder = { begin: (_id: string, m: string, img: string | null, _p: string | null, total: number) => log.push(`begin ${m} ${img} ${total}`), result: (_id: string, r: { name: string }, status: string, error?: string) => log.push(`${r.name} ${status}${error ? ` ${error}` : ''}`), finish: (_id: string, reason: string | null) => log.push(`finish ${reason}`) };
    const c = new MarketingCampaign(async p => { if (p.endsWith('2')) { const e = new Error('gone'); e.name = 'WhatsAppNotConnectedError'; throw e; } }, async () => undefined, recorder);
    const run = c.start([{ id: 'a', name: 'A', phone: '919000000001' }, { id: 'b', name: 'B', phone: '919000000002' }, { id: 'c', name: 'C', phone: '919000000003' }], 'Offer', { bytes: Buffer.from('x'), name: 'offer.png', path: 'C:/offer.png' }, 'S');
    await run.done;
    expect(log).toEqual(['begin Offer offer.png 3', 'A sent', 'B failed Not sent (WhatsApp disconnected)', 'C failed Not sent (WhatsApp disconnected)', expect.stringContaining('finish WhatsApp disconnected')]);
    expect(c.status().campaignId).toBe(run.id);
  });
});
