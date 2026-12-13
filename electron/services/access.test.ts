import { describe, expect, it } from 'vitest';
import { adminPasswordFor, isAdminPassword, isShopPassword, licenceEnd, licenceState, renewedExpiry } from './access.js';

describe('app access', () => {
  it('accepts only the fixed shop password', () => {
    expect(isShopPassword('2547')).toBe(true);
    expect(isShopPassword(' 2547 ')).toBe(true);
    expect(isShopPassword('1234')).toBe(false);
  });

  it('uses admin@ddmmyyyy with today\'s date as the admin password', () => {
    const day = new Date(2026, 11, 3, 10);
    expect(adminPasswordFor(day)).toBe('admin@03122026');
    expect(isAdminPassword('admin@03122026', day)).toBe(true);
    expect(isAdminPassword('Admin@03122026', day)).toBe(true);
    expect(isAdminPassword('admin@02122026', day)).toBe(false); // yesterday's no longer works
    expect(isAdminPassword('admin123', day)).toBe(false);
  });

  it('renews for a year from today, or from the current expiry if that is later', () => {
    const now = new Date(2026, 11, 13, 9);
    expect(new Date(renewedExpiry(null, now)).getFullYear()).toBe(2027);
    expect(new Date(renewedExpiry(new Date(2026, 0, 1).toISOString(), now)).toDateString()).toBe(new Date(2027, 11, 13).toDateString());
    expect(new Date(renewedExpiry(new Date(2027, 2, 1).toISOString(), now)).toDateString()).toBe(new Date(2028, 2, 1).toDateString());
  });
});

describe('licence end date and clock', () => {
  const end = licenceEnd('2027-12-13').toISOString();
  it('ends on the fixed date whenever the app is installed', () => {
    expect(licenceEnd('2027-12-13').toString()).toBe(new Date(2027, 11, 13, 23, 59, 59).toString());
    expect(licenceState(end, null, new Date(2026, 11, 13, 10))).toEqual({ status: 'active', remainingDays: 366 });
    // Installed again six months later: only the time up to the same end date is left.
    expect(licenceState(end, null, new Date(2027, 5, 13, 10)).remainingDays).toBe(184);
    expect(licenceState(end, null, new Date(2027, 11, 5, 10)).status).toBe('expiring');
    expect(licenceState(end, null, new Date(2027, 11, 13, 23, 0))).toEqual({ status: 'expiring', remainingDays: 1 });
    expect(licenceState(end, null, new Date(2027, 11, 14, 0, 1))).toEqual({ status: 'expired', remainingDays: 0 });
  });
  it('locks when the clock is turned back, but allows small corrections', () => {
    const seen = new Date(2027, 11, 20, 10).toISOString();
    expect(licenceState(end, seen, new Date(2027, 5, 1)).status).toBe('clock');
    expect(licenceState(end, new Date(2027, 0, 2, 9).toISOString(), new Date(2027, 0, 1, 20)).status).toBe('active');
  });
  it('counts time left from the latest date seen', () => {
    expect(licenceState(end, new Date(2027, 11, 12, 10).toISOString(), new Date(2027, 11, 11, 20)).remainingDays).toBe(2);
  });
  it('has no licence without an expiry', () => {
    expect(licenceState(null, null).status).toBe('unlicensed');
  });
});
