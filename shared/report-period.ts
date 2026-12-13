/** Report periods. Dates are local calendar dates written as YYYY-MM-DD (the shop's own day, not UTC). */
export type ReportPeriod = 'day' | 'week' | 'month' | 'year' | 'custom';

const pad = (n: number) => String(n).padStart(2, '0');
export const toKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromKey = (key: string) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
export const todayKey = () => toKey(new Date());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const daysBetween = (from: string, to: string) => Math.round((fromKey(to).getTime() - fromKey(from).getTime()) / 864e5) + 1;

/** The first and last day of the period that contains `anchor`. Weeks run Monday to Sunday. */
export function periodRange(period: Exclude<ReportPeriod, 'custom'>, anchor: string) {
  const d = fromKey(anchor);
  if (period === 'day') return { from: anchor, to: anchor };
  if (period === 'week') { const monday = addDays(d, -((d.getDay() + 6) % 7)); return { from: toKey(monday), to: toKey(addDays(monday, 6)) }; }
  if (period === 'month') return { from: toKey(new Date(d.getFullYear(), d.getMonth(), 1)), to: toKey(new Date(d.getFullYear(), d.getMonth() + 1, 0)) };
  return { from: `${d.getFullYear()}-01-01`, to: `${d.getFullYear()}-12-31` };
}

/** Moves the anchor one period back (-1) or forward (+1). */
export function shiftAnchor(period: Exclude<ReportPeriod, 'custom'>, anchor: string, step: number) {
  const d = fromKey(anchor);
  if (period === 'day') return toKey(addDays(d, step));
  if (period === 'week') return toKey(addDays(d, 7 * step));
  if (period === 'month') return toKey(new Date(d.getFullYear(), d.getMonth() + step, 1));
  return toKey(new Date(d.getFullYear() + step, 0, 1));
}

/** The period just before [from, to] that it is compared with: yesterday, last week, last month, last year, or the same number of days before. */
export function previousRange(period: ReportPeriod, from: string, to: string) {
  if (period === 'week' || period === 'month' || period === 'year' || period === 'day') { const p = periodRange(period, shiftAnchor(period, from, -1)); return p; }
  const days = daysBetween(from, to), end = addDays(fromKey(from), -1);
  return { from: toKey(addDays(end, -(days - 1))), to: toKey(end) };
}

/** Human label, e.g. "Today", "Sat, 13 Dec 2026", "8 – 14 Dec 2026", "December 2026", "2026". */
export function periodLabel(period: ReportPeriod, from: string, to: string) {
  const f = fromKey(from), t = fromKey(to);
  const day = (d: Date, year = true) => d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) });
  if (period === 'day') return from === todayKey() ? `Today, ${day(f)}` : from === toKey(addDays(new Date(), -1)) ? `Yesterday, ${day(f)}` : day(f);
  if (period === 'month') return f.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  if (period === 'year') return String(f.getFullYear());
  const short = (d: Date) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return `${short(f)} – ${short(t)} ${t.getFullYear()}`;
}
