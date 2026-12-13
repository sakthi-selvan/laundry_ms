import type { AnalyticsData, AnalyticsTotals } from '../../shared/types.js';
import { daysBetween, fromKey, previousRange, toKey, todayKey, type ReportPeriod } from '../../shared/report-period.js';

/** Raw rows the analysis works from (all timestamps are ISO strings; grouping uses the computer's local time). */
export interface AnalyticsOrder { id: string; customerId: string; customerName: string; mobile: string; receivedAt: string; expectedDeliveryAt: string; status: string; total: number; discount: number; paid: number; }
export interface AnalyticsItem { orderId: string; itemName: string; serviceName: string; quantity: number; billingMode: string; total: number; }
export interface AnalyticsPayment { amount: number; method: string; createdAt: string; }
export interface AnalyticsInput {
  /** Orders received from the start of the previous period to the end of this one, cancelled included. */
  orders: AnalyticsOrder[];
  items: AnalyticsItem[];
  /** Payments taken from the start of the previous period to the end of this one. */
  payments: AnalyticsPayment[];
  /** Each customer's first non-cancelled order, ever. */
  firstOrderAt: Map<string, string>;
  /** Open orders right now, whatever the period: for the "needs attention" numbers. */
  openOrders: Array<Pick<AnalyticsOrder, 'status' | 'expectedDeliveryAt' | 'total' | 'paid'>>;
}

const round = (n: number) => Math.round(n * 100) / 100;
const localDay = (iso: string) => toKey(new Date(iso));
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const weekdayIndex = (key: string) => (fromKey(key).getDay() + 6) % 7;
export const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;
const hourRange = (h: number) => `${hourLabel(h)} – ${hourLabel((h + 1) % 24)}`;

function totals(orders: AnalyticsOrder[], payments: AnalyticsPayment[], firstOrderAt: Map<string, string>, from: string, to: string): AnalyticsTotals {
  const live = orders.filter(o => o.status !== 'cancelled');
  const sales = round(live.reduce((s, o) => s + o.total, 0));
  const customers = new Set(live.map(o => o.customerId));
  const isNew = (id: string) => { const first = firstOrderAt.get(id); return Boolean(first && localDay(first) >= from && localDay(first) <= to); };
  const newCustomers = [...customers].filter(isNew).length;
  const cancelled = orders.filter(o => o.status === 'cancelled');
  return {
    sales, orders: live.length, customers: customers.size, avgBill: live.length ? round(sales / live.length) : 0,
    collected: round(payments.reduce((s, p) => s + p.amount, 0)),
    outstanding: round(live.reduce((s, o) => s + Math.max(0, o.total - o.paid), 0)),
    discount: round(live.reduce((s, o) => s + o.discount, 0)),
    newCustomers, returningCustomers: customers.size - newCustomers,
    cancelled: cancelled.length, cancelledValue: round(cancelled.reduce((s, o) => s + o.total, 0)),
    pieces: 0, kg: 0,
  };
}

export function buildAnalytics(input: AnalyticsInput, period: ReportPeriod, from: string, to: string): AnalyticsData {
  const inRange = (iso: string, f: string, t: string) => { const d = localDay(iso); return d >= f && d <= t; };
  const prev = previousRange(period, from, to);
  const orders = input.orders.filter(o => inRange(o.receivedAt, from, to));
  const live = orders.filter(o => o.status !== 'cancelled'), liveIds = new Set(live.map(o => o.id));
  const payments = input.payments.filter(p => inRange(p.createdAt, from, to));
  const current = totals(orders, payments, input.firstOrderAt, from, to);
  const items = input.items.filter(i => liveIds.has(i.orderId));
  current.pieces = items.filter(i => i.billingMode !== 'weight').reduce((s, i) => s + i.quantity, 0);
  current.kg = round(items.filter(i => i.billingMode === 'weight').reduce((s, i) => s + i.quantity, 0));
  const previous = totals(input.orders.filter(o => inRange(o.receivedAt, prev.from, prev.to)), input.payments.filter(p => inRange(p.createdAt, prev.from, prev.to)), input.firstOrderAt, prev.from, prev.to);
  const days = daysBetween(from, to);

  // Trend: by hour for one day, by day up to ~2 months, by month beyond that.
  type Bucket = { key: string; label: string; sales: number; orders: number; collected: number; customers: Set<string> };
  const buckets = new Map<string, Bucket>();
  const bucketOf = (iso: string) => { const d = new Date(iso); return days === 1 ? String(d.getHours()) : days <= 62 ? toKey(d) : toKey(d).slice(0, 7); };
  if (days === 1) for (let h = 0; h < 24; h++) buckets.set(String(h), { key: String(h), label: hourLabel(h), sales: 0, orders: 0, collected: 0, customers: new Set() });
  else if (days <= 62) for (let d = fromKey(from); toKey(d) <= to; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) { const k = toKey(d); buckets.set(k, { key: k, label: days <= 7 ? `${WEEKDAYS[weekdayIndex(k)]} ${d.getDate()}` : String(d.getDate()), sales: 0, orders: 0, collected: 0, customers: new Set() }); }
  else for (let d = fromKey(from); toKey(d) <= to; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) { const k = toKey(d).slice(0, 7); buckets.set(k, { key: k, label: d.toLocaleDateString('en-IN', { month: 'short' }), sales: 0, orders: 0, collected: 0, customers: new Set() }); }
  for (const o of live) { const b = buckets.get(bucketOf(o.receivedAt)); if (b) { b.sales += o.total; b.orders++; b.customers.add(o.customerId); } }
  for (const p of payments) { const b = buckets.get(bucketOf(p.createdAt)); if (b) b.collected += p.amount; }
  let trend = [...buckets.values()].map(b => ({ key: b.key, label: b.label, sales: round(b.sales), orders: b.orders, customers: b.customers.size, collected: round(b.collected) }));
  if (days > 1) { const today = todayKey(); trend = trend.filter(b => (b.key.length === 7 ? `${b.key}-01` : b.key) <= today); } // no empty future days
  if (days === 1) { // show the shop's working hours, not 24 empty slots
    const busy = trend.filter(b => b.orders || b.collected).map(b => Number(b.key));
    const first = busy.length ? Math.min(8, ...busy) : 8, last = busy.length ? Math.max(20, ...busy) : 20;
    trend = trend.filter(b => Number(b.key) >= first && Number(b.key) <= last);
  }

  // Busiest and quietest hour of the day, over the whole period.
  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, label: hourLabel(hour), orders: 0, sales: 0 }));
  for (const o of live) { const h = hours[new Date(o.receivedAt).getHours()]; h.orders++; h.sales += o.total; }
  hours.forEach(h => { h.sales = round(h.sales); });
  const activeHours = hours.filter(h => h.orders > 0).map(h => h.hour);
  const open = activeHours.length ? hours.slice(Math.min(...activeHours), Math.max(...activeHours) + 1) : [];
  const peakHour = open.length ? open.reduce((a, b) => (b.orders > a.orders || (b.orders === a.orders && b.sales > a.sales) ? b : a)) : null;
  const slowHour = open.length > 1 ? open.reduce((a, b) => (b.orders < a.orders || (b.orders === a.orders && b.sales < a.sales) ? b : a)) : null;

  // Day of week, and the best / slowest calendar day (counting days with no orders, up to today).
  const weekdays = WEEKDAYS.map(day => ({ day, orders: 0, sales: 0, customers: 0, daysCounted: 0, avgSales: 0 }));
  const perDate = new Map<string, { sales: number; orders: number; customers: Set<string> }>();
  // Count days from the shop's first recorded order, so a year view does not count months before the app was used.
  const firstEver = [...input.firstOrderAt.values()].map(localDay).sort()[0];
  const countFrom = firstEver && firstEver > from ? firstEver : from;
  for (let d = fromKey(countFrom); toKey(d) <= to && toKey(d) <= todayKey(); d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) { perDate.set(toKey(d), { sales: 0, orders: 0, customers: new Set() }); weekdays[weekdayIndex(toKey(d))].daysCounted++; }
  for (const o of live) { const k = localDay(o.receivedAt), p = perDate.get(k); if (p) { p.sales += o.total; p.orders++; p.customers.add(o.customerId); } }
  for (const [k, p] of perDate) { const w = weekdays[weekdayIndex(k)]; w.orders += p.orders; w.sales += p.sales; w.customers += p.customers.size; }
  weekdays.forEach(w => { w.sales = round(w.sales); w.avgSales = w.daysCounted ? round(w.sales / w.daysCounted) : 0; });
  const dates = [...perDate.entries()].map(([date, p]) => ({ date, sales: round(p.sales), orders: p.orders, customers: p.customers.size }));
  const bestDay = days > 1 && dates.length ? dates.reduce((a, b) => (b.sales > a.sales ? b : a)) : null;
  const slowestDay = days > 1 && dates.length > 1 ? dates.reduce((a, b) => (b.sales < a.sales ? b : a)) : null;
  const daysElapsed = Math.max(1, perDate.size);

  // Who bought, what was washed, how it was paid.
  const customers = new Map<string, { id: string; name: string; mobile: string; orders: number; sales: number; balance: number; lastVisit: string; isNew: boolean }>();
  for (const o of live) {
    const c = customers.get(o.customerId) ?? { id: o.customerId, name: o.customerName, mobile: o.mobile, orders: 0, sales: 0, balance: 0, lastVisit: o.receivedAt, isNew: false };
    c.orders++; c.sales += o.total; c.balance += Math.max(0, o.total - o.paid); if (o.receivedAt > c.lastVisit) c.lastVisit = o.receivedAt;
    const first = input.firstOrderAt.get(o.customerId); c.isNew = Boolean(first && localDay(first) >= from && localDay(first) <= to);
    customers.set(o.customerId, c);
  }
  const customerRows = [...customers.values()].map(c => ({ ...c, sales: round(c.sales), balance: round(c.balance) })).sort((a, b) => b.sales - a.sales);
  const group = <K extends string>(rows: AnalyticsItem[], key: (i: AnalyticsItem) => K) => { const m = new Map<K, { name: K; pieces: number; kg: number; sales: number }>(); for (const i of rows) { const g = m.get(key(i)) ?? { name: key(i), pieces: 0, kg: 0, sales: 0 }; if (i.billingMode === 'weight') g.kg += i.quantity; else g.pieces += i.quantity; g.sales += i.total; m.set(key(i), g); } return [...m.values()].map(g => ({ ...g, kg: round(g.kg), sales: round(g.sales) })).sort((a, b) => b.sales - a.sales); };
  const methods = new Map<string, { method: string; amount: number; count: number }>();
  for (const p of payments) { const m = methods.get(p.method) ?? { method: p.method, amount: 0, count: 0 }; m.amount += p.amount; m.count++; methods.set(p.method, m); }

  const now = new Date().toISOString();
  const ready = input.openOrders.filter(o => o.status === 'ready');
  const overdue = input.openOrders.filter(o => o.status !== 'ready' && o.expectedDeliveryAt < now);

  return {
    period, from, to, previousFrom: prev.from, previousTo: prev.to, days: daysElapsed,
    totals: current, previous,
    // A customer who came on two different days counts on each day.
    perDay: { sales: round(current.sales / daysElapsed), orders: round(current.orders / daysElapsed), customers: round(dates.reduce((n, d) => n + d.customers, 0) / daysElapsed) },
    trendBy: days === 1 ? 'hour' : days <= 62 ? 'day' : 'month', trend,
    hours: open, peakHour: peakHour && { ...peakHour, range: hourRange(peakHour.hour) }, slowHour: slowHour && { ...slowHour, range: hourRange(slowHour.hour) },
    weekdays: weekdays.map(({ daysCounted: _d, ...w }) => w), bestDay, slowestDay,
    customers: customerRows.slice(0, 50), customersTotal: customerRows.length,
    items: group(items, i => i.itemName).slice(0, 15), services: group(items, i => i.serviceName),
    payments: [...methods.values()].map(m => ({ ...m, amount: round(m.amount) })).sort((a, b) => b.amount - a.amount),
    attention: { readyCount: ready.length, readyBalance: round(ready.reduce((s, o) => s + Math.max(0, o.total - o.paid), 0)), overdueCount: overdue.length },
  };
}
