import { describe, expect, it } from 'vitest';
import { parseCustomerRows, parseDate, parseOrderRows } from './data-transfer.js';

describe('customer import', () => {
  it('reads loosely named columns and cleans numbers', () => {
    const { customers, problems } = parseCustomerRows([
      ['Customer Name', 'Mobile No.', 'Address (optional)', 'WhatsApp updates'],
      ['Priya', '+91 98765 43210', 'Tiruppur', 'no'],
      ['Arun', 9876500000, '', ''],
      ['', '', '', ''],
      ['X', '123', '', ''],
      ['Priya again', '09876543210', '', ''],
    ]);
    expect(customers).toEqual([
      { name: 'Priya', mobile: '9876543210', address: 'Tiruppur', whatsappOptIn: false },
      { name: 'Arun', mobile: '9876500000', address: undefined, whatsappOptIn: true },
    ]);
    expect(problems.map(p => p.row)).toEqual([5, 6]);
  });
  it('explains a missing column', () => {
    expect(parseCustomerRows([['Name', 'City']]).problems[0].reason).toMatch('WhatsApp');
  });
});

describe('dates', () => {
  it('reads Indian day-first dates, ISO dates and Excel serial numbers', () => {
    expect(parseDate('13/12/2026')?.toDateString()).toBe(new Date(2026, 11, 13).toDateString());
    expect(parseDate('05-01-26 6:30 pm')?.getHours()).toBe(18);
    expect(parseDate('2026-12-13')?.getDate()).toBe(13);
    expect(parseDate(46004)?.getFullYear()).toBe(2025);
    expect(parseDate('31/02/2026')).toBeNull();
    expect(parseDate('soon')).toBeNull();
  });
});

describe('order import', () => {
  const header = ['Order ref', 'Date', 'Customer', 'WhatsApp', 'Item', 'Service', 'Qty', 'Billing', 'Rate', 'Amount', 'Discount', 'Paid', 'Payment method', 'Status', 'Delivery date'];
  it('groups lines into orders and reads the order details from the first line', () => {
    const { orders, problems } = parseOrderRows([header,
      ['A1', '10/12/2026', 'Priya', '9876543210', 'Shirt', 'Iron', 3, '', 22, '', 6, 60, 'GPay', 'Delivered', '12/12/2026'],
      ['A1', '10/12/2026', 'Priya', '9876543210', 'Laundry (Per Kg)', 'Wash & Fold', 2.5, 'kg', '', 247.5, '', '', '', '', ''],
      ['B2', '11/12/2026', 'Arun', '9876500000', 'Saree', 'Dry Wash', 1, '', 350, '', '', '', '', '', ''],
    ]);
    expect(problems).toEqual([]);
    expect(orders).toHaveLength(2);
    expect(orders[0]).toMatchObject({ ref: 'A1', discount: 6, paid: 60, paymentMethod: 'upi', status: 'collected' });
    expect(orders[0].lines[1]).toMatchObject({ billingMode: 'weight', quantity: 2.5, unitPrice: 99 });
    expect(orders[1].status).toBeUndefined();
  });
  it('drops a whole order when one of its lines is wrong, and keeps the rest', () => {
    const { orders, problems } = parseOrderRows([header,
      ['A1', '10/12/2026', 'Priya', '9876543210', 'Shirt', 'Iron', 3, '', 22],
      ['A1', '10/12/2026', 'Priya', '9876543210', 'Pant', 'Iron', 2, '', 0],
      ['B2', 'someday', 'Arun', '9876500000', 'Saree', 'Dry Wash', 1, '', 350],
      ['C3', '11/12/2026', 'Arun', '9876500000', 'Saree', 'Dry Wash', 1, '', 350],
    ]);
    expect(orders.map(o => o.ref)).toEqual(['C3']);
    expect(problems.map(p => p.row)).toEqual([3, 4]);
  });
  it('without an Order ref column, groups by customer and day', () => {
    const { orders } = parseOrderRows([['Date', 'Customer', 'Phone', 'Garment', 'Service', 'Pcs', 'Price'],
      ['10/12/2026', 'Priya', '9876543210', 'Shirt', 'Iron', 2, 22], ['10/12/2026', 'Priya', '9876543210', 'Pant', 'Iron', 1, 15], ['11/12/2026', 'Priya', '9876543210', 'Pant', 'Iron', 1, 15]]);
    expect(orders.map(o => o.lines.length)).toEqual([2, 1]);
  });
  it('lists missing columns', () => {
    expect(parseOrderRows([['Date', 'Customer']]).problems[0].reason).toMatch('WhatsApp, Item, Service, Qty, Rate');
  });
});
