import { describe, expect, it } from 'vitest';
import { messageDetail, rangeStart } from './Messages';

describe('message status page', () => {
  it('starts the period at local midnight', () => {
    const now = new Date(2026, 11, 13, 15, 30);
    expect(new Date(rangeStart('today', now)).getTime()).toBe(new Date(2026, 11, 13).getTime());
    expect(new Date(rangeStart('7', now)).getTime()).toBe(new Date(2026, 11, 7).getTime());
  });
  it('explains each status in plain words', () => {
    expect(messageDetail({ status: 'queued', error: null, sentAt: null }, false)).toBe('Waiting for WhatsApp to connect');
    expect(messageDetail({ status: 'queued', error: null, sentAt: null }, true)).toBe('Sending…');
    expect(messageDetail({ status: 'failed', error: '+91… is not registered on WhatsApp', sentAt: null }, true)).toContain('not registered');
    expect(messageDetail({ status: 'sent', error: null, sentAt: null }, true)).toBe('Delivered to WhatsApp');
  });
});
