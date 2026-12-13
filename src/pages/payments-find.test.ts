import { describe, expect, it } from 'vitest';
import type { OrderSummary } from '@shared/types';
import { findOrders } from './Payments';

const o = (tagCode: string, customerName: string, mobile: string, orderNumber = `LD-${tagCode}`) => ({ id: tagCode, tagCode, customerName, mobile, orderNumber }) as OrderSummary;
const orders = [o('1012', 'Arun Kumar', '9876500000'), o('1001', 'Priya', '9876543210'), o('2100', 'Selvi', '9361801001'), o('1100', 'Kumaran', '9000012345')];

describe('finding an order to pay', () => {
  it('puts the exact tag code first', () => {
    // The exact tag comes first; a phone number containing the digits follows.
    expect(findOrders(orders, '1001').map(x => x.tagCode)).toEqual(['1001', '2100']);
    expect(findOrders(orders, '#1012')[0].tagCode).toBe('1012');
    expect(findOrders(orders, '10').map(x => x.tagCode)).toEqual(['1012', '1001']);
  });
  it('finds by phone number in any format', () => {
    expect(findOrders(orders, '+91 98765 43210').map(x => x.tagCode)).toEqual(['1001']);
    expect(findOrders(orders, '43210').map(x => x.tagCode)).toEqual(['1001']);
  });
  it('finds by name, word starts before other matches', () => {
    expect(findOrders(orders, 'kum').map(x => x.customerName)).toEqual(['Arun Kumar', 'Kumaran']);
    expect(findOrders(orders, 'zzz')).toEqual([]);
  });
  it('shows every unpaid order when nothing is typed', () => {
    expect(findOrders(orders, '  ')).toHaveLength(4);
  });
});
