import { describe, expect, it } from 'vitest';
import { RATE_CARD_ITEMS, RATE_CARD_PRICES, RATE_CARD_SERVICES } from './rate-card.js';

const price = (item: string, service: string) => RATE_CARD_PRICES.find(p => p.item === item && p.service === service)?.price;

describe('Smart Dry Live Studio rate card', () => {
  it('has one price per item, service and billing mode, all positive', () => {
    const keys = RATE_CARD_PRICES.map(p => `${p.item}|${p.service}|${p.billingMode}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(RATE_CARD_PRICES.every(p => p.price > 0)).toBe(true);
    expect(RATE_CARD_PRICES.every(p => (RATE_CARD_SERVICES as readonly string[]).includes(p.service))).toBe(true);
  });

  it('matches the printed card', () => {
    expect(price('Shirt', 'Iron')).toBe(22);
    expect(price('Shirt', 'Wash & Starch Iron')).toBe(60);
    expect(price('White Dhoti Double', 'Wash & Starch Iron')).toBe(100);
    expect(price('Saree', 'Dry Wash')).toBe(350);
    expect(price('Silk Blouse', 'Dry Wash')).toBe(75);
    expect(price('Doctor Coat', 'Wash & Iron')).toBe(125);
    expect(price('Pant', 'Starch Iron')).toBeUndefined(); // "—" on the card
  });

  it('bills laundry and curtains by weight and garments by piece', () => {
    expect(RATE_CARD_PRICES.filter(p => p.billingMode === 'weight').map(p => [p.item, p.service, p.price])).toEqual([
      ['Laundry (Per Kg)', 'Wash & Fold', 99], ['Laundry (Per Kg)', 'Wash & Iron', 139], ['Laundry (Per Kg)', 'Premium Wash', 200], ['Curtains / Screens (Per Kg)', 'Curtain Wash', 75],
    ]);
    expect(RATE_CARD_ITEMS).toHaveLength(46);
  });
});
