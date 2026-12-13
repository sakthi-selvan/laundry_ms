/**
 * Who may open the app, and the yearly licence.
 * - Every time the app opens it asks for the shop password, which is fixed: 2547.
 * - The admin password (Admin Panel, renewing the licence) is "admin@" followed by today's date as
 *   ddmmyyyy, e.g. admin@13122026 on 13 Dec 2026. It changes every day, so it cannot be overheard and reused.
 * - The licence ends on a fixed calendar date (LICENCE_END_DATE), not "one year after installing", so deleting
 *   the app or its data and installing again does not restart the year. Time left is counted from the computer's date.
 * - The app remembers the latest date it has seen. If the computer's clock is turned back (to stretch the licence),
 *   it stays locked until the date is corrected. An expired licence keeps the app locked until renewed.
 */
export const SHOP_PASSWORD = '2547';
/** Last day the licence is valid, as YYYY-MM-DD (valid until 23:59:59 that day, computer's local time). */
export const LICENCE_END_DATE = '2027-12-13';
/** How far back the clock may move (time zone changes, small corrections) before the app treats it as turned back. */
export const CLOCK_TOLERANCE_MS = 36 * 3600_000;

export function licenceEnd(date = LICENCE_END_DATE) { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d, 23, 59, 59); }

export type LicenceStatus = 'active' | 'expiring' | 'expired' | 'unlicensed' | 'clock';
/**
 * Licence state from the stored expiry, the latest time the app has seen, and the computer's clock now.
 * remainingDays counts whole days left, using whichever is later: now or the latest time seen.
 */
export function licenceState(expiresAt: string | null, lastSeenAt: string | null, now = new Date()): { status: LicenceStatus; remainingDays: number } {
  if (!expiresAt) return { status: 'unlicensed', remainingDays: 0 };
  const seen = lastSeenAt ? new Date(lastSeenAt).getTime() : 0;
  if (seen && now.getTime() + CLOCK_TOLERANCE_MS < seen) return { status: 'clock', remainingDays: 0 };
  const left = new Date(expiresAt).getTime() - Math.max(now.getTime(), seen);
  if (left <= 0) return { status: 'expired', remainingDays: 0 };
  const remainingDays = Math.ceil(left / 864e5);
  return { status: remainingDays <= 14 ? 'expiring' : 'active', remainingDays };
}

const pad = (n: number) => String(n).padStart(2, '0');
export const adminPasswordFor = (date: Date) => `admin@${pad(date.getDate())}${pad(date.getMonth() + 1)}${date.getFullYear()}`;

export const isShopPassword = (input: string) => input.trim() === SHOP_PASSWORD;
export const isAdminPassword = (input: string, now = new Date()) => input.trim().toLowerCase() === adminPasswordFor(now);

/** One year on from the later of today and the current expiry, so renewing early never loses days. */
export function renewedExpiry(currentExpiry: string | null, now = new Date()) {
  const base = currentExpiry && new Date(currentExpiry) > now ? new Date(currentExpiry) : now;
  const next = new Date(base); next.setFullYear(next.getFullYear() + 1); next.setHours(23, 59, 59, 0);
  return next.toISOString();
}
