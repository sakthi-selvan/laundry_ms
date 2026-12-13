import { describe, expect, it } from 'vitest';
import { buildTagLabels, tagLabelsHtml } from './tag-labels.js';

const order = (items: any[]) => ({ tagCode: '1007', orderNumber: 'LD-1', customerName: 'Mani', expectedDeliveryAt: '2026-12-16T12:30:00.000Z', items });

describe('garment tag labels', () => {
  it('prints one label per piece, all with the same tag code, numbered across the order', () => {
    const labels = buildTagLabels(order([
      { itemName: 'Pant', serviceName: 'Iron', quantity: 2, billingMode: 'piece' },
      { itemName: 'Shirt', serviceName: 'Wash & Iron', quantity: 1, billingMode: 'piece' },
    ]));
    expect(labels.map(l => `${l.tagCode} ${l.item} ${l.index}/${l.count}`)).toEqual(['1007 Pant 1/3', '1007 Pant 2/3', '1007 Shirt 3/3']);
  });

  it('prints 16 labels for 16 pieces', () => {
    expect(buildTagLabels(order([{ itemName: 'Saree', serviceName: 'Iron', quantity: 16, billingMode: 'piece' }]))).toHaveLength(16);
  });

  it('prints one label per per-kg bag', () => {
    const labels = buildTagLabels(order([{ itemName: 'Laundry (Per Kg)', serviceName: 'Wash & Fold', quantity: 4.5, billingMode: 'weight' }]));
    expect(labels).toHaveLength(1);
    expect(labels[0].item).toBe('Laundry (Per Kg) (4.5 kg)');
  });

  it('makes one printed page per label and escapes text', () => {
    const html = tagLabelsHtml(buildTagLabels(order([{ itemName: '<Pant>', serviceName: 'Iron', quantity: 2, billingMode: 'piece' }])), '50x25', 'Shop');
    expect(html.match(/class="label"/g)).toHaveLength(2);
    expect(html).toContain('@page{size:50mm 25mm');
    expect(html).toContain('&lt;Pant&gt;');
  });
});
