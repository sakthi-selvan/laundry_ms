import { describe, expect, it } from 'vitest';
import { friendly } from './ErrorHandling';

const remote = (msg: string) => new Error(`Error invoking remote method 'x': Error: ${msg}`);

describe('error messages shown to the shop', () => {
  it('removes the technical prefix', () => {
    expect(friendly(remote('Customer not found'))).toBe('Customer not found');
  });
  it('gives printer advice, and stays quiet when printing was cancelled', () => {
    expect(friendly(remote('Printing failed: Print job failed'))).toBe('Printing failed: Print job failed. Check that the printer is switched on, connected and has paper, then try again.');
    expect(friendly(remote('Printing was cancelled'))).toBe('');
  });
  it('explains locked files and a full disk', () => {
    expect(friendly(new Error("EBUSY: resource busy or locked, open 'C:\\report.xlsx'"))).toContain('open in another program');
    expect(friendly(new Error('ENOSPC: no space left on device'))).toBe('The disk is full. Free some space and try again.');
  });
  it('points WhatsApp problems to Settings', () => {
    expect(friendly(remote('WhatsApp is not connected'))).toContain('Check the WhatsApp connection in Settings');
  });
});
