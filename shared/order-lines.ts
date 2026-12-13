import type { OrderLineInput } from './types.js';

type Line = Pick<OrderLineInput, 'clothingItemId' | 'serviceId' | 'billingMode' | 'quantity' | 'unitPrice'> & { notes?: string };
const keyOf = (line: Line) => `${line.clothingItemId}|${line.serviceId}|${line.billingMode}|${line.unitPrice}`;

/**
 * Same garment, same service, same billing and rate entered twice becomes one line with the
 * quantities added (2 + 3 shirts for Iron = 5 shirts for Iron). A different service, or a rate
 * changed by hand, stays a separate line. Lines without an item or service yet are left alone.
 */
export function mergeOrderLines<T extends Line>(lines: T[]): T[] {
  const merged: T[] = [];
  const byKey = new Map<string, T>();
  for (const line of lines) {
    if (!line.clothingItemId || !line.serviceId) { merged.push({ ...line }); continue; }
    const existing = byKey.get(keyOf(line));
    if (!existing) { const copy = { ...line }; byKey.set(keyOf(line), copy); merged.push(copy); continue; }
    existing.quantity = Math.round((existing.quantity + line.quantity) * 1000) / 1000;
    const notes = [existing.notes, line.notes].map(n => n?.trim()).filter(Boolean);
    if (notes.length) existing.notes = [...new Set(notes)].join('; ');
  }
  return merged;
}

/** The reason an order cannot be saved, or null when it is fine. Orders must have a value. */
export function orderProblem(lines: Line[], total: number): string | null {
  if (!lines.length) return 'Add at least one item';
  if (lines.some(line => !line.clothingItemId || !line.serviceId)) return 'Choose an item and a service for every row';
  if (lines.some(line => !(line.quantity > 0))) return 'Quantity must be more than zero on every row';
  if (lines.some(line => !(line.unitPrice > 0))) return 'Every row needs a rate above ₹0. Set the price in Price Management or type the rate.';
  if (!(total > 0)) return 'An order cannot be saved with a total of ₹0';
  return null;
}

/** Discount in rupees from what staff typed: a fixed amount, or a percentage of the amount after any member discount. */
export function discountAmount(value: number, mode: 'amount' | 'percent', base: number) {
  const v = Number.isFinite(value) ? Math.max(0, value) : 0;
  const amount = mode === 'percent' ? base * Math.min(v, 100) / 100 : Math.min(v, base);
  return Math.round(amount * 100) / 100;
}
