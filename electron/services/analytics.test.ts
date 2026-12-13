import { describe, expect, it } from 'vitest';
import { buildAnalytics, type AnalyticsOrder } from './analytics.js';

// Local times on purpose: the shop's day and hours are what matter, not UTC.
const at = (day: number, hour: number, month = 11) => new Date(2025, month, day, hour, 15).toISOString();
let n = 0;
const order = (customerId: string, iso: string, total: number, extra: Partial<AnalyticsOrder> = {}): AnalyticsOrder => ({ id: `o${++n}`, customerId, customerName: customerId.toUpperCase(), mobile: '9000000000', receivedAt: iso, expectedDeliveryAt: iso, status: 'received', total, discount: 0, paid: 0, ...extra });

describe('sales analysis', () => {
  const orders = [
    order('a', at(10, 10), 100, { paid: 100 }),
    order('b', at(10, 10), 200),
    order('a', at(10, 17), 50),
    order('c', at(10, 12), 999, { status: 'cancelled' }),
    order('b', at(9, 11), 80), // yesterday
  ];
  const input = {
    orders,
    items: [{ orderId: orders[0].id, itemName: 'Shirt', serviceName: 'Iron', quantity: 3, billingMode: 'piece', total: 66 }, { orderId: orders[1].id, itemName: 'Laundry (Per Kg)', serviceName: 'Wash & Fold', quantity: 2.5, billingMode: 'weight', total: 247.5 }],
    payments: [{ amount: 100, method: 'upi', createdAt: at(10, 10) }, { amount: 30, method: 'cash', createdAt: at(10, 18) }],
    firstOrderAt: new Map([['a', at(10, 10)], ['b', at(9, 11)]]),
    openOrders: [{ status: 'ready', expectedDeliveryAt: at(1, 9), total: 200, paid: 50 }, { status: 'received', expectedDeliveryAt: at(1, 9, 0), total: 10, paid: 0 }],
  };
  const day = buildAnalytics(input, 'day', '2025-12-10', '2025-12-10');

  it('totals the day, ignoring cancelled orders, and compares with yesterday', () => {
    expect(day.totals).toMatchObject({ sales: 350, orders: 3, customers: 2, avgBill: 116.67, collected: 130, outstanding: 250, cancelled: 1, cancelledValue: 999, pieces: 3, kg: 2.5 });
    expect(day.previous).toMatchObject({ sales: 80, orders: 1, customers: 1 });
  });

  it('splits new and returning customers', () => {
    expect(day.totals).toMatchObject({ newCustomers: 1, returningCustomers: 1 });
    expect(day.customers.find(c => c.id === 'a')).toMatchObject({ orders: 2, sales: 150, isNew: true });
  });

  it('finds the busiest and quietest hour within opening hours', () => {
    expect(day.peakHour).toMatchObject({ hour: 10, orders: 2, range: '10 AM – 11 AM' });
    expect(day.slowHour?.orders).toBe(0); // an hour between 10 AM and 5 PM with no orders
    expect(day.trendBy).toBe('hour');
    expect(day.trend.find(t => t.key === '10')).toMatchObject({ sales: 300, orders: 2, customers: 2 });
  });

  it('ranks garments, services and payment methods', () => {
    expect(day.items[0]).toMatchObject({ name: 'Laundry (Per Kg)', kg: 2.5, sales: 247.5 });
    expect(day.payments.map(p => p.method)).toEqual(['upi', 'cash']);
    expect(day.attention).toEqual({ readyCount: 1, readyBalance: 150, overdueCount: 1 });
  });

  it('reports a week by day with best and slowest day', () => {
    const week = buildAnalytics(input, 'week', '2025-12-08', '2025-12-14');
    expect(week.trendBy).toBe('day');
    expect(week.trend).toHaveLength(7);
    expect(week.bestDay).toMatchObject({ date: '2025-12-10', sales: 350 });
    expect(week.slowestDay?.sales).toBe(0);
    expect(week.weekdays.find(w => w.day === 'Wed')).toMatchObject({ orders: 3, sales: 350 });
  });

  it('reports a year by month', () => {
    const year = buildAnalytics(input, 'year', '2025-01-01', '2025-12-31');
    expect(year.trendBy).toBe('month');
    expect(year.trend).toHaveLength(12);
    expect(year.trend[11]).toMatchObject({ sales: 430, orders: 4, customers: 2 });
  });
});
