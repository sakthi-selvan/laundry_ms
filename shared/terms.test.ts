import { describe, expect, it } from 'vitest';
import { TERMS, termsText } from './terms.js';

describe('terms and conditions', () => {
  const text = termsText();
  it('states the key points clearly', () => {
    expect(text).toMatch(/not responsible/i);
    expect(text).toMatch(/suspend/i);
    expect(text).toMatch(/Meta/);
    expect(text).toMatch(/non-refundable/i);
    expect(text).toMatch(/based on your own instructions/i);
    expect(text).toMatch(/using this software you confirm .* agree/i);
  });
  it('numbers the sections in order', () => {
    expect(TERMS.map(s => Number(s.title.split('.')[0]))).toEqual(TERMS.map((_, i) => i + 1));
  });
});
