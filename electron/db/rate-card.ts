import type { BillingMode } from '../../shared/types.js';

/** Raise this when the printed rate card changes: the app then loads the new prices once on next start. */
export const RATE_CARD_VERSION = 1;

/**
 * Smart Dry Live Studio rate card (Menswear, General, Womenswear, Additional garments, Per-kg).
 * Where the printed card gives a range (e.g. ₹80 - 120) the lower figure is used; the rate can be
 * changed on the order or in Price Management.
 */
export const RATE_CARD_SERVICES = ['Iron', 'Starch Iron', 'Wash & Iron', 'Wash & Starch Iron', 'Dry Wash', 'Wash & Fold', 'Premium Wash', 'Curtain Wash'] as const;
type Service = typeof RATE_CARD_SERVICES[number];
type Row = [item: string, iron: number | null, starchIron: number | null, washIron: number | null, washStarchIron: number | null, dryWash: number | null];

const PER_PIECE: Row[] = [
  // Menswear
  ['Shirt', 22, 30, 50, 60, null],
  ['Pant', 15, null, 45, null, null],
  ['White Shirt', 25, 30, 60, 70, null],
  ['White Towel', 15, 20, 50, null, null],
  ['White Dhoti Single', 25, 30, 60, 70, null],
  ['White Dhoti Double', 30, null, null, 100, null],
  ['Blazer', 50, null, null, null, 250],
  ['Incoat', 30, null, null, null, 200],
  ['In Shirt Coat Shirt', 22, null, null, null, 100],
  ['Coat Pant', 15, null, null, null, 100],
  ['Silk Shirt', 30, null, null, null, 175],
  ['Silk Dhoti', 30, null, null, null, 175],
  ['Silk Dhoti (Premium)', 40, null, null, null, 250], // second "Silk Dhoti" row on the card
  ['Silk Towel', 25, null, null, null, 100],
  ['Sherwani', 50, null, null, null, 300],
  // General items
  ['Vest', null, null, 40, null, null],
  ['T-Shirt', 12, null, 45, null, null],
  ['Track Pant', 12, null, 40, null, null],
  ['Tie', null, null, null, null, 30],
  ['Lungi', null, null, 40, null, null],
  // Womenswear
  ['Saree', 60, 150, 150, 200, 350],
  ['Blouse', 20, null, 60, null, 150],
  ['Half Saree', 30, null, null, null, 250], // dry wash ₹250 - 400
  ['Skirt', 100, null, null, null, 300],
  ['Fancy Saree', 60, null, 200, null, null],
  ['Fancy Blouse', 25, null, 60, null, null],
  ['Cotton Saree', 60, null, null, null, null],
  ['Silk Saree', 60, null, null, null, 350],
  ['Silk Blouse', 20, null, null, null, 75],
  ['Chudidhar Top', 22, 70, 80, 100, null], // ₹80 - 120, ₹100 - 150
  ['Chudidhar Pant', 15, 25, 60, 80, null], // ₹60 - 80, ₹80 - 100
  ['Shawl', 15, 25, 50, 70, null], // ₹50 - 80, ₹70 - 100
  ['Leggings', 15, null, null, null, null],
  ['Gown', null, null, null, null, 600],
  ['Lehenga', null, null, null, null, 600],
  ['Lehenga Blouse', null, null, null, null, 100],
  ['Lehenga Half Saree', null, null, null, null, 150],
  // Additional garments
  ['Shorts', 12, null, 30, null, null],
  ['Sweater', null, null, 100, null, null],
  ['Jacket', null, null, 150, null, null],
  ['Hoodie T-Shirt', 25, null, 100, null, null],
  ['Shirt Formal Casual', 40, null, 100, null, 150],
  ['Cloth', null, null, null, null, 150],
  ['Doctor Coat', 30, null, 125, null, null],
];

const PER_KG: Array<[item: string, service: Service, price: number]> = [
  ['Laundry (Per Kg)', 'Wash & Fold', 99],
  ['Laundry (Per Kg)', 'Wash & Iron', 139],
  ['Laundry (Per Kg)', 'Premium Wash', 200],
  ['Curtains / Screens (Per Kg)', 'Curtain Wash', 75], // ₹75 - 200
];

export interface RateCardPrice { item: string; service: Service; price: number; billingMode: BillingMode }

export const RATE_CARD_PRICES: RateCardPrice[] = [
  ...PER_PIECE.flatMap(([item, ...prices]) => (['Iron', 'Starch Iron', 'Wash & Iron', 'Wash & Starch Iron', 'Dry Wash'] as const)
    .flatMap((service, i) => prices[i] == null ? [] : [{ item, service, price: prices[i]!, billingMode: 'piece' as const }])),
  ...PER_KG.map(([item, service, price]) => ({ item, service, price, billingMode: 'weight' as const })),
];

export const RATE_CARD_ITEMS = [...new Set(RATE_CARD_PRICES.map(p => p.item))];
