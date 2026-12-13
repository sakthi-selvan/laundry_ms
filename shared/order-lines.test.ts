import { describe, expect, it } from 'vitest';
import { discountAmount, mergeOrderLines, orderProblem } from './order-lines.js';

const line = (over: Record<string, unknown> = {}) => ({ clothingItemId: 'jeans', serviceId: 'dry', billingMode: 'piece' as const, quantity: 1, unitPrice: 17, notes: '', ...over });

describe('merging order lines', () => {
  it('adds up the same item and service entered twice', () => {
    expect(mergeOrderLines([line(), line({ quantity: 2 })])).toEqual([line({ quantity: 3 })]);
  });
  it('keeps different services separate', () => {
    expect(mergeOrderLines([line(), line({ serviceId: 'iron' })])).toHaveLength(2);
  });
  it('keeps per-kg and per-piece, and hand-changed rates, separate', () => {
    expect(mergeOrderLines([line(), line({ billingMode: 'weight' }), line({ unitPrice: 20 })])).toHaveLength(3);
  });
  it('joins notes and leaves unfinished rows alone', () => {
    const merged = mergeOrderLines([line({ notes: 'stain' }), line({ clothingItemId: '' }), line({ notes: 'button loose' })]);
    expect(merged).toHaveLength(2);
    expect(merged[0]).toMatchObject({ quantity: 2, notes: 'stain; button loose' });
  });
  it('adds kilograms without float noise', () => {
    expect(mergeOrderLines([line({ billingMode: 'weight', quantity: .1 }), line({ billingMode: 'weight', quantity: .2 })])[0].quantity).toBe(.3);
  });
});

describe('order value checks', () => {
  it('rejects zero-value orders', () => {
    expect(orderProblem([line({ unitPrice: 0 })], 0)).toMatch('rate above');
    expect(orderProblem([line()], 0)).toMatch('total of ₹0');
    expect(orderProblem([line({ quantity: 0 })], 0)).toMatch('Quantity');
    expect(orderProblem([], 0)).toMatch('at least one');
  });
  it('accepts a normal order', () => {
    expect(orderProblem([line()], 17)).toBeNull();
  });
});

describe('discounts', () => {
  it('works as a percentage or a fixed amount, never more than the bill', () => {
    expect(discountAmount(10, 'percent', 450)).toBe(45);
    expect(discountAmount(150, 'percent', 450)).toBe(450);
    expect(discountAmount(50, 'amount', 450)).toBe(50);
    expect(discountAmount(999, 'amount', 450)).toBe(450);
    expect(discountAmount(-5, 'amount', 450)).toBe(0);
  });
});
