import { describe, expect, it } from 'vitest';
import { nextTagCode } from './tag-code.js';

describe('tag codes', () => {
  it('starts at 1001 and counts up', () => {
    expect(nextTagCode(null, () => false)).toBe('1001');
    expect(nextTagCode('1001', () => false)).toBe('1002');
  });

  it('wraps from 9999 back to 1001', () => {
    expect(nextTagCode('9999', () => false)).toBe('1001');
  });

  it('skips codes still on open orders', () => {
    const open = new Set(['1001', '1002']);
    expect(nextTagCode('9999', code => open.has(code))).toBe('1003');
  });

  it('fails clearly when every code is on an open order', () => {
    expect(() => nextTagCode('1001', () => true)).toThrow('Every tag code');
  });
});
