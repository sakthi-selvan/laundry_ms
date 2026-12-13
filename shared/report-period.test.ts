import { describe, expect, it } from 'vitest';
import { daysBetween, periodRange, previousRange, shiftAnchor } from './report-period.js';

describe('report periods', () => {
  it('finds the day, Monday-to-Sunday week, month and year around a date', () => {
    expect(periodRange('day', '2026-12-13')).toEqual({ from: '2026-12-13', to: '2026-12-13' });
    expect(periodRange('week', '2026-12-13')).toEqual({ from: '2026-12-07', to: '2026-12-13' }); // 13 Dec 2026 is a Sunday
    expect(periodRange('week', '2026-12-14')).toEqual({ from: '2026-12-14', to: '2026-12-20' });
    expect(periodRange('month', '2026-02-10')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(periodRange('year', '2026-06-01')).toEqual({ from: '2026-01-01', to: '2026-12-31' });
  });
  it('steps across month and year ends', () => {
    expect(shiftAnchor('day', '2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftAnchor('month', '2026-01-31', 1)).toBe('2026-02-01');
    expect(shiftAnchor('year', '2026-05-05', -1)).toBe('2025-01-01');
  });
  it('compares with the period just before', () => {
    expect(previousRange('day', '2026-12-13', '2026-12-13')).toEqual({ from: '2026-12-12', to: '2026-12-12' });
    expect(previousRange('month', '2026-03-01', '2026-03-31')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(previousRange('custom', '2026-12-10', '2026-12-13')).toEqual({ from: '2026-12-06', to: '2026-12-09' });
    expect(daysBetween('2026-12-10', '2026-12-13')).toBe(4);
  });
});
