import type { OrderDetail, TagLabelSize } from '../../shared/types.js';

export interface TagLabel { tagCode: string; index: number; count: number; item: string; service: string; customer: string; delivery: string; orderNumber: string; }

/**
 * One label per garment so every piece can be matched back to its order: 2 pants and 1 shirt make 3
 * labels, all with the order's tag code and numbered 1/3, 2/3, 3/3. A per-kg line is one bag, so one label.
 */
export function buildTagLabels(order: Pick<OrderDetail, 'tagCode' | 'items' | 'customerName' | 'expectedDeliveryAt' | 'orderNumber'>): TagLabel[] {
  const pieces = order.items.flatMap(item => {
    const copies = item.billingMode === 'weight' ? 1 : Math.max(1, Math.ceil(item.quantity));
    const name = item.billingMode === 'weight' ? `${item.itemName} (${item.quantity} kg)` : item.itemName;
    return Array.from({ length: copies }, () => ({ item: name, service: item.serviceName }));
  });
  const delivery = new Date(order.expectedDeliveryAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  return pieces.map((piece, i) => ({ ...piece, tagCode: order.tagCode, index: i + 1, count: pieces.length, customer: order.customerName, delivery, orderNumber: order.orderNumber }));
}

export const TAG_LABEL_SIZES: Record<TagLabelSize, { width: number; height: number; name: string }> = {
  '50x25': { width: 50, height: 25, name: '50 × 25 mm' },
  '38x25': { width: 38, height: 25, name: '38 × 25 mm' },
  '50x30': { width: 50, height: 30, name: '50 × 30 mm' },
  '75x50': { width: 75, height: 50, name: '75 × 50 mm' },
};

const escape = (text: string) => text.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Printable page: one label per page at the label printer's size, black only. */
export function tagLabelsHtml(labels: TagLabel[], size: TagLabelSize, shopName: string) {
  const { width, height } = TAG_LABEL_SIZES[size];
  const scale = Math.min(width / 50, height / 25);
  const big = Math.round(Math.min(height * .42, width * .3) * 10) / 10;
  const body = labels.map(l => `<section class="label"><div class="top"><span class="code">${escape(l.tagCode)}</span><span class="count">${l.index}/${l.count}</span></div><div class="item">${escape(l.item)} · ${escape(l.service)}</div><div class="meta"><span>${escape(l.customer)}</span><span>Due ${escape(l.delivery)}</span></div>${height >= 30 ? `<div class="shop">${escape(shopName)} · ${escape(l.orderNumber)}</div>` : ''}</section>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@page{size:${width}mm ${height}mm;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:"Segoe UI",Arial,"Nirmala UI",sans-serif;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.label{width:${width}mm;height:${height}mm;padding:${1.4 * scale}mm ${2 * scale}mm;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden;page-break-after:always;break-after:page}
.label:last-child{page-break-after:auto;break-after:auto}
.top{display:flex;align-items:center;justify-content:space-between;gap:1mm}
.code{font-weight:900;font-size:${big}mm;line-height:1;letter-spacing:.4mm;background:#000;color:#fff;padding:.4mm 1.6mm;border-radius:1mm}
.count{font-weight:800;font-size:${3.6 * scale}mm;border:.35mm solid #000;border-radius:1mm;padding:.2mm 1mm}
.item{font-weight:700;font-size:${2.9 * scale}mm;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.meta{display:flex;justify-content:space-between;gap:1mm;font-size:${2.5 * scale}mm;line-height:1.1}
.meta span:first-child{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.meta span:last-child{white-space:nowrap;font-weight:700}
.shop{font-size:${2.1 * scale}mm;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
</style></head><body>${body}</body></html>`;
}
