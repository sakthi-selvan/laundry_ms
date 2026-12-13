import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { createWriteStream, existsSync } from 'node:fs';
import path from 'node:path';
import type { AnalyticsData, AnalyticsTotals, OrderDetail, ShopSettings } from '../../shared/types.js';
import { brandAsset, logoPathFor } from './brand-assets.js';

/**
 * The sales report a shop owner can share: headline numbers with the change against the previous
 * period, busy and slow times, a sales chart, breakdowns by service, payment method, garment and
 * customer, and a register of every order in the period. Available as PDF and Excel.
 */
export interface SalesReport { title: string; periodLabel: string; analytics: AnalyticsData; orders: OrderDetail[]; }

const NAVY = '#001549', BLUE = '#0b4fc4', CYAN = '#13c6ef', LIME = '#8cc63f', INK = '#1d2939', MUTED = '#667085', LINE = '#e4e8f0', TINT = '#f3f6fb';
const rs = (v: number) => `Rs. ${v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const rs0 = (v: number) => `Rs. ${Math.round(v).toLocaleString('en-IN')}`;
const num = (v: number) => v.toLocaleString('en-IN', { maximumFractionDigits: 2 });
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
const dayTime = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit' });
const keyDay = (key: string) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' }); };
const STATUS: Record<string, string> = { received: 'Received', ready: 'Ready', collected: 'Collected', cancelled: 'Cancelled' };
const METHOD: Record<string, string> = { cash: 'Cash', upi: 'UPI', card: 'Card', other: 'Other' };
const qty = (pieces: number, kg: number) => [pieces ? `${num(pieces)} pcs` : '', kg ? `${num(kg)} kg` : ''].filter(Boolean).join(' + ') || '-';
const itemsText = (o: OrderDetail) => o.items.map(i => `${i.itemName} x${num(i.quantity)}${i.billingMode === 'weight' ? 'kg' : ''} (${i.serviceName})`).join(', ');
export function change(now: number, before: number) {
  if (!before) return now ? 'New' : '-';
  const pct = Math.round((now - before) / before * 100);
  return pct === 0 ? 'Same' : `${pct > 0 ? '+' : ''}${pct}%`;
}
const tamilFont = [path.join(process.cwd(), 'build', 'NotoSansTamil.ttf'), path.join(process.resourcesPath || '', 'build', 'NotoSansTamil.ttf'), path.join(process.resourcesPath || '', 'app.asar', 'build', 'NotoSansTamil.ttf')].find(existsSync);
const hasTamil = (t: string) => /[஀-௿]/.test(t);

export function headlineRows(a: AnalyticsData): Array<[string, string, string, string]> {
  const t = a.totals, p = a.previous;
  const row = (label: string, k: keyof AnalyticsTotals, fmt: (v: number) => string): [string, string, string, string] => [label, fmt(t[k]), fmt(p[k]), change(t[k], p[k])];
  return [row('Sales', 'sales', rs), row('Orders', 'orders', num), row('Customers', 'customers', num), row('Average bill', 'avgBill', rs), row('Collected', 'collected', rs), row('Unpaid on these orders', 'outstanding', rs), row('Discounts given', 'discount', rs), row('Pieces', 'pieces', num), row('Weight (kg)', 'kg', num), row('New customers', 'newCustomers', num), row('Returning customers', 'returningCustomers', num), row('Cancelled orders', 'cancelled', num)];
}
export function highlightRows(a: AnalyticsData): Array<[string, string]> {
  const rows: Array<[string, string]> = [];
  if (a.peakHour) rows.push(['Peak time', `${a.peakHour.range}  -  ${a.peakHour.orders} orders, ${rs0(a.peakHour.sales)}`]);
  if (a.slowHour) rows.push(['Slowest time (open hours)', `${a.slowHour.range}  -  ${a.slowHour.orders} orders, ${rs0(a.slowHour.sales)}`]);
  if (a.days > 1 && a.bestDay) rows.push(['Best day', `${keyDay(a.bestDay.date)}  -  ${rs0(a.bestDay.sales)}, ${a.bestDay.orders} orders, ${a.bestDay.customers} customers`]);
  if (a.days > 1 && a.slowestDay) rows.push(['Slowest day', `${keyDay(a.slowestDay.date)}  -  ${rs0(a.slowestDay.sales)}, ${a.slowestDay.orders} orders`]);
  if (a.days > 1) rows.push(['Average per day', `${rs0(a.perDay.sales)} sales, ${num(a.perDay.orders)} orders, ${num(a.perDay.customers)} customers`]);
  rows.push(['Waiting for collection now', `${a.attention.readyCount} orders ready, ${rs(a.attention.readyBalance)} still to collect, ${a.attention.overdueCount} overdue`]);
  return rows;
}

// ---------------- PDF ----------------
export async function createSalesReportPdf(file: string, report: SalesReport, settings: ShopSettings) {
  const a = report.analytics, M = 40;
  const doc = new PDFDocument({ size: 'A4', margin: M, bufferPages: true, info: { Title: `${report.title} - ${report.periodLabel}`, Author: settings.shopName } });
  const stream = createWriteStream(file); doc.pipe(stream);
  if (tamilFont) doc.registerFont('Tamil', tamilFont);
  const W = doc.page.width, H = doc.page.height, CW = W - M * 2, BOTTOM = H - 50;
  const font = (text: string, bold = false) => doc.font(tamilFont && hasTamil(text) ? 'Tamil' : bold ? 'Helvetica-Bold' : 'Helvetica');
  const ensure = (h: number) => { if (doc.y + h > BOTTOM) { doc.addPage(); doc.y = M; } };
  const heading = (text: string, sub?: string) => {
    ensure(60); const y0 = doc.y + 8;
    doc.rect(M, y0 + 1, 3.5, 14).fill(BLUE);
    doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(12.5).text(text, M + 10, y0, { lineBreak: false });
    if (sub) doc.fillColor(MUTED).font('Helvetica').fontSize(8.5).text(sub, M + 10, y0 + 17, { lineBreak: false });
    doc.y = y0 + (sub ? 34 : 22);
  };
  type Col = { label: string; width: number; align?: 'left' | 'right' | 'center' };
  const table = (cols: Col[], rows: string[][], opts: { total?: string[]; size?: number } = {}) => {
    const size = opts.size ?? 8.6, pad = 5;
    const head = () => { const y = doc.y; doc.rect(M, y, CW, 20).fill(NAVY); let x = M; for (const c of cols) { doc.fillColor('#fff').font('Helvetica-Bold').fontSize(8).text(c.label.toUpperCase(), x + pad, y + 6.5, { width: c.width - pad * 2, align: c.align ?? 'left', lineBreak: false }); x += c.width; } doc.y = y + 20; };
    const line = (cells: string[], i: number, bold = false) => {
      const heights = cells.map((c, j) => { font(c, bold).fontSize(size); return doc.heightOfString(c || ' ', { width: cols[j].width - pad * 2 }); });
      const h = Math.max(...heights) + 9;
      if (doc.y + h > BOTTOM) { doc.addPage(); doc.y = M; head(); }
      const y = doc.y;
      if (bold) doc.rect(M, y, CW, h).fill('#e8eefb'); else if (i % 2) doc.rect(M, y, CW, h).fill(TINT);
      let x = M; cells.forEach((c, j) => { font(c, bold).fontSize(size).fillColor(INK).text(c, x + pad, y + 4.5, { width: cols[j].width - pad * 2, align: cols[j].align ?? 'left' }); x += cols[j].width; });
      doc.moveTo(M, y + h).lineTo(M + CW, y + h).lineWidth(0.5).strokeColor(LINE).stroke(); doc.y = y + h;
    };
    head(); rows.forEach((r, i) => line(r, i)); if (opts.total) line(opts.total, 0, true); doc.y += 6;
  };
  const scale = (ws: number[]) => { const sum = ws.reduce((s, w) => s + w, 0); return ws.map(w => w / sum * CW); };

  // Header band with the logo on the brand navy.
  doc.rect(0, 0, W, 96).fill(NAVY);
  doc.rect(0, 96, W, 3).fill(CYAN); doc.rect(W * 0.62, 96, W * 0.38, 3).fill(LIME);
  const banner = brandAsset('brand/logo-banner.png');
  if (banner) doc.image(banner, M - 6, 12, { height: 72 }); else { const logo = logoPathFor(settings); if (logo) doc.image(logo, M, 16, { height: 64 }); }
  doc.fillColor('#fff').font('Helvetica-Bold').fontSize(20).text(report.title.toUpperCase(), M, 24, { width: CW, align: 'right' });
  doc.fillColor('#cfe0ff').font('Helvetica-Bold').fontSize(11).text(report.periodLabel, M, 50, { width: CW, align: 'right' });
  doc.fillColor('#9fb6e0').font('Helvetica').fontSize(8.5).text(`${day(`${a.from}T12:00:00`)} to ${day(`${a.to}T12:00:00`)}  |  compared with ${day(`${a.previousFrom}T12:00:00`)} to ${day(`${a.previousTo}T12:00:00`)}`, M, 67, { width: CW, align: 'right' });
  doc.y = 110;
  const shopLine = [settings.shopName, settings.address, settings.phone && `Ph: ${settings.phone}`, settings.gstNumber && `GSTIN: ${settings.gstNumber}`].filter(Boolean).join('   |   ');
  font(shopLine).fontSize(8).fillColor(MUTED).text(shopLine, M, doc.y, { width: CW, align: 'center' });
  doc.y += 18;

  // KPI cards.
  const t = a.totals, p = a.previous;
  const cards: Array<[string, string, string]> = [
    ['SALES', rs0(t.sales), change(t.sales, p.sales)], ['ORDERS', num(t.orders), change(t.orders, p.orders)], ['CUSTOMERS', num(t.customers), change(t.customers, p.customers)], ['AVERAGE BILL', rs0(t.avgBill), change(t.avgBill, p.avgBill)],
    ['COLLECTED', rs0(t.collected), change(t.collected, p.collected)], ['UNPAID', rs0(t.outstanding), ''], ['GARMENTS', qty(t.pieces, t.kg), ''], ['NEW / RETURNING', `${t.newCustomers} / ${t.returningCustomers}`, ''],
  ];
  const cw = (CW - 3 * 10) / 4, ch = 58, top = doc.y;
  cards.forEach(([label, value, delta], i) => {
    const x = M + (i % 4) * (cw + 10), y = top + Math.floor(i / 4) * (ch + 10);
    doc.roundedRect(x, y, cw, ch, 7).fillAndStroke('#ffffff', LINE);
    doc.rect(x, y + 10, 3, ch - 20).fill(i < 4 ? BLUE : CYAN);
    doc.fillColor(MUTED).font('Helvetica-Bold').fontSize(7.2).text(label, x + 12, y + 10, { width: cw - 20, characterSpacing: 0.4 });
    doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(value.length > 14 ? 11 : 14.5).text(value, x + 12, y + 23, { width: cw - 20, lineBreak: false });
    if (delta && delta !== '-') { const up = delta.startsWith('+') || delta === 'New', down = delta.startsWith('-'); doc.fillColor(up ? '#067647' : down ? '#b42318' : MUTED).font('Helvetica').fontSize(7.5).text(`${delta} vs previous`, x + 12, y + 42, { width: cw - 20 }); }
  });
  doc.y = top + ch * 2 + 22;

  heading('Highlights');
  const hl = highlightRows(a);
  const hy = doc.y, hh = hl.length * 17 + 14;
  doc.roundedRect(M, hy, CW, hh, 7).fill(TINT);
  hl.forEach(([k, v], i) => { const y = hy + 9 + i * 17; doc.fillColor(MUTED).font('Helvetica').fontSize(8.6).text(k, M + 14, y, { width: 150 }); doc.fillColor(INK).font('Helvetica-Bold').fontSize(8.6).text(v, M + 170, y, { width: CW - 184 }); });
  doc.y = hy + hh + 6;

  // Sales chart.
  const trend = a.trend.filter(x => a.trendBy !== 'hour' || x.orders > 0 || x.sales > 0);
  if (trend.length > 1) {
    heading(`Sales by ${a.trendBy}`, 'Bars show sales; the number above each bar is orders');
    ensure(170);
    const cx = M + 44, cy = doc.y + 4, cwid = CW - 50, chh = 120, max = Math.max(...trend.map(x => x.sales), 1);
    const nice = (() => { const step = Math.pow(10, Math.floor(Math.log10(max))); return Math.ceil(max / step) * step; })();
    for (let g = 0; g <= 4; g++) { const y = cy + chh - chh * g / 4; doc.moveTo(cx, y).lineTo(cx + cwid, y).lineWidth(0.5).dash(2, { space: 2 }).strokeColor('#d7dde8').stroke().undash(); doc.fillColor(MUTED).font('Helvetica').fontSize(6.8).text(rs0(nice * g / 4).replace('Rs. ', ''), M - 4, y - 3.5, { width: 44, align: 'right' }); }
    const slot = cwid / trend.length, bw = Math.min(26, slot * 0.66), every = Math.ceil(trend.length / 16);
    trend.forEach((x, i) => {
      const h = x.sales / nice * chh, bx = cx + slot * i + (slot - bw) / 2;
      if (h > 0) doc.roundedRect(bx, cy + chh - h, bw, h, Math.min(3, bw / 3)).fill(x.sales === max ? LIME : BLUE);
      if (x.orders && slot > 13) doc.fillColor(MUTED).font('Helvetica').fontSize(6.3).text(String(x.orders), bx - 6, cy + chh - h - 9, { width: bw + 12, align: 'center' });
      if (i % every === 0) doc.fillColor(INK).font('Helvetica').fontSize(6.8).text(x.label, cx + slot * i - 8, cy + chh + 5, { width: slot + 16, align: 'center', lineBreak: false });
    });
    doc.y = cy + chh + 24;
  }

  heading('Compared with the previous period');
  table([{ label: 'Measure', width: CW * 0.34 }, { label: 'This period', width: CW * 0.24, align: 'right' }, { label: 'Previous', width: CW * 0.24, align: 'right' }, { label: 'Change', width: CW * 0.18, align: 'right' }], headlineRows(a));

  if (a.trend.length && a.trendBy !== 'hour') {
    heading(`Sales by ${a.trendBy}`);
    const rows = a.trend.map(x => [a.trendBy === 'day' ? keyDay(x.key) : x.label, num(x.orders), num(x.customers), rs(x.sales), rs(x.collected)]);
    const ws = scale([30, 14, 14, 21, 21]);
    table([{ label: a.trendBy === 'day' ? 'Day' : 'Month', width: ws[0] }, { label: 'Orders', width: ws[1], align: 'right' }, { label: 'Customers', width: ws[2], align: 'right' }, { label: 'Sales', width: ws[3], align: 'right' }, { label: 'Collected', width: ws[4], align: 'right' }], rows, { total: ['Total', num(t.orders), num(t.customers), rs(t.sales), rs(t.collected)] });
  }
  if (a.days >= 7 && a.weekdays.some(w => w.orders)) {
    heading('Day of the week', 'Average sales on each weekday');
    const ws = scale([28, 18, 18, 36]);
    table([{ label: 'Day', width: ws[0] }, { label: 'Orders', width: ws[1], align: 'right' }, { label: 'Customers', width: ws[2], align: 'right' }, { label: 'Average sales', width: ws[3], align: 'right' }], a.weekdays.map(w => [w.day, num(w.orders), num(w.customers), rs(w.avgSales)]));
  }
  const busy = a.hours.filter(h => h.orders);
  if (busy.length) {
    heading('Busy hours', 'Orders taken in each hour');
    const ws = scale([40, 25, 35]);
    table([{ label: 'Hour', width: ws[0] }, { label: 'Orders', width: ws[1], align: 'right' }, { label: 'Sales', width: ws[2], align: 'right' }], busy.map(h => [`${h.label}${a.peakHour?.hour === h.hour ? '   (peak)' : a.slowHour?.hour === h.hour ? '   (slowest)' : ''}`, num(h.orders), rs(h.sales)]));
  }
  if (a.services.length) {
    heading('Services');
    const ws = scale([40, 25, 15, 20]);
    table([{ label: 'Service', width: ws[0] }, { label: 'Quantity', width: ws[1], align: 'right' }, { label: 'Share', width: ws[2], align: 'right' }, { label: 'Sales', width: ws[3], align: 'right' }], a.services.map(s => [s.name, qty(s.pieces, s.kg), t.sales ? `${Math.round(s.sales / t.sales * 100)}%` : '-', rs(s.sales)]));
  }
  if (a.payments.length) {
    heading('Payments received', 'Money received in this period, by method');
    const ws = scale([40, 25, 35]);
    table([{ label: 'Method', width: ws[0] }, { label: 'Payments', width: ws[1], align: 'right' }, { label: 'Amount', width: ws[2], align: 'right' }], a.payments.map(x => [METHOD[x.method] ?? x.method, num(x.count), rs(x.amount)]), { total: ['Total', num(a.payments.reduce((s, x) => s + x.count, 0)), rs(a.payments.reduce((s, x) => s + x.amount, 0))] });
  }
  if (a.items.length) {
    heading('Top garments');
    const ws = scale([8, 52, 20, 20]);
    table([{ label: '#', width: ws[0] }, { label: 'Garment', width: ws[1] }, { label: 'Quantity', width: ws[2], align: 'right' }, { label: 'Sales', width: ws[3], align: 'right' }], a.items.map((x, i) => [String(i + 1), x.name, qty(x.pieces, x.kg), rs(x.sales)]));
  }
  if (a.customers.length) {
    heading('Customers', `${a.customersTotal} customers in this period, highest spend first`);
    const ws = scale([6, 27, 17, 10, 14, 13, 13]);
    table([{ label: '#', width: ws[0] }, { label: 'Customer', width: ws[1] }, { label: 'WhatsApp', width: ws[2] }, { label: 'Orders', width: ws[3], align: 'right' }, { label: 'Sales', width: ws[4], align: 'right' }, { label: 'Unpaid', width: ws[5], align: 'right' }, { label: 'Type', width: ws[6] }], a.customers.map((c, i) => [String(i + 1), c.name, c.mobile, num(c.orders), rs(c.sales), c.balance > 0 ? rs(c.balance) : '-', c.isNew ? 'New' : 'Returning']));
  }
  heading('Order register', `${report.orders.length} orders in this period`);
  if (report.orders.length) {
    const ws = scale([11, 6, 16, 31, 10, 9, 9, 9]);
    const live = report.orders.filter(o => o.status !== 'cancelled');
    table([{ label: 'Date', width: ws[0] }, { label: 'Tag', width: ws[1] }, { label: 'Customer', width: ws[2] }, { label: 'Items', width: ws[3] }, { label: 'Status', width: ws[4] }, { label: 'Total', width: ws[5], align: 'right' }, { label: 'Paid', width: ws[6], align: 'right' }, { label: 'Due', width: ws[7], align: 'right' }],
      report.orders.map(o => [dayTime(o.receivedAt), o.tagCode, `${o.customerName}\n${o.whatsapp?.slice(-10) || o.mobile}`, itemsText(o), STATUS[o.status] ?? o.status, num(o.total), num(o.paid), o.status === 'cancelled' ? '-' : num(o.balance)]),
      { size: 7.4, total: ['Total', '', `${live.length} orders`, '', '', num(live.reduce((s, o) => s + o.total, 0)), num(live.reduce((s, o) => s + o.paid, 0)), num(live.reduce((s, o) => s + o.balance, 0))] });
    doc.fillColor(MUTED).font('Helvetica').fontSize(7.5).text('Amounts in rupees. Cancelled orders are listed but not counted in totals.', M, doc.y, { width: CW });
  } else doc.fillColor(MUTED).font('Helvetica').fontSize(9).text('No orders in this period.', M, doc.y);

  // Footer on every page.
  const range = doc.bufferedPageRange();
  const generated = new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    doc.page.margins.bottom = 0; // the footer sits below the normal bottom margin; without this PDFKit would start a new page
    const y = H - 34;
    doc.moveTo(M, y - 6).lineTo(W - M, y - 6).lineWidth(0.6).strokeColor(LINE).stroke();
    doc.fillColor(MUTED).font('Helvetica').fontSize(7.5).text(`${settings.shopName}  |  ${report.title}: ${report.periodLabel}  |  Generated ${generated}`, M, y, { width: CW * 0.8, lineBreak: false });
    doc.text(`Page ${i + 1} of ${range.count}`, M, y, { width: CW, align: 'right', lineBreak: false });
  }
  doc.end();
  await new Promise<void>((resolve, reject) => stream.on('finish', resolve).on('error', reject));
}

// ---------------- Excel ----------------
const XNAVY = 'FF001549', XTINT = 'FFF3F6FB', XLINE = 'FFE4E8F0';
const RUPEE = '"₹"#,##0.00';
export async function createSalesReportXlsx(file: string, report: SalesReport, settings: ShopSettings) {
  const a = report.analytics, wb = new ExcelJS.Workbook();
  wb.creator = settings.shopName; wb.created = new Date(); wb.title = `${report.title} - ${report.periodLabel}`;
  const logo = brandAsset('brand/logo-banner.png'); const logoId = logo ? wb.addImage({ filename: logo, extension: 'png' }) : undefined;
  const titleBlock = (ws: ExcelJS.Worksheet, title: string, cols: number) => {
    ws.mergeCells(1, 1, 1, cols); ws.mergeCells(2, 1, 2, cols); ws.mergeCells(3, 1, 3, cols);
    for (const r of [1, 2, 3]) ws.getRow(r).eachCell({ includeEmpty: true }, c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: XNAVY } }; });
    ws.getRow(1).height = 30; ws.getRow(2).height = 20; ws.getRow(3).height = 18;
    const c1 = ws.getCell(1, 1); c1.value = `${settings.shopName} — ${title}`; c1.font = { bold: true, size: 15, color: { argb: 'FFFFFFFF' } }; c1.alignment = { vertical: 'middle', horizontal: 'right' };
    const c2 = ws.getCell(2, 1); c2.value = `${report.periodLabel}  (${a.from} to ${a.to})`; c2.font = { bold: true, size: 11, color: { argb: 'FFCFE0FF' } }; c2.alignment = { horizontal: 'right' };
    const c3 = ws.getCell(3, 1); c3.value = [settings.address, settings.phone, settings.gstNumber && `GSTIN ${settings.gstNumber}`].filter(Boolean).join('  |  '); c3.font = { size: 9, color: { argb: 'FF9FB6E0' } }; c3.alignment = { horizontal: 'right' };
    if (logoId !== undefined) ws.addImage(logoId, { tl: { col: 0.1, row: 0.1 }, ext: { width: 200, height: 62 } });
    ws.addRow([]);
  };
  const section = (ws: ExcelJS.Worksheet, title: string, cols: number) => { const r = ws.addRow([title]); ws.mergeCells(r.number, 1, r.number, cols); r.getCell(1).font = { bold: true, size: 12, color: { argb: XNAVY } }; r.height = 22; r.getCell(1).alignment = { vertical: 'bottom' }; };
  const header = (ws: ExcelJS.Worksheet, labels: string[]) => { const r = ws.addRow(labels); r.height = 20; r.eachCell(c => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: XNAVY } }; c.alignment = { vertical: 'middle' }; }); };
  const body = (ws: ExcelJS.Worksheet, rows: unknown[][], money: number[] = [], total?: unknown[]) => {
    rows.forEach((v, i) => { const r = ws.addRow(v); r.eachCell({ includeEmpty: true }, (c, n) => { if (n > v.length) return; if (i % 2) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: XTINT } }; c.border = { bottom: { style: 'thin', color: { argb: XLINE } } }; if (money.includes(n)) c.numFmt = RUPEE; c.alignment = { vertical: 'top', wrapText: true }; }); });
    if (total) { const r = ws.addRow(total); r.eachCell(c => { c.font = { bold: true }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8EEFB' } }; }); money.forEach(n => { r.getCell(n).numFmt = RUPEE; }); }
    ws.addRow([]);
  };

  // Summary sheet
  const s = wb.addWorksheet('Summary', { views: [{ showGridLines: false }], pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  s.columns = [{ width: 32 }, { width: 22 }, { width: 22 }, { width: 14 }, { width: 18 }];
  titleBlock(s, report.title, 5);
  section(s, 'Headline numbers', 5); header(s, ['Measure', 'This period', 'Previous period', 'Change']);
  const t = a.totals, p = a.previous;
  const moneyKeys = new Set(['sales', 'avgBill', 'collected', 'outstanding', 'discount']);
  const keys: Array<[string, keyof AnalyticsTotals]> = [['Sales', 'sales'], ['Orders', 'orders'], ['Customers', 'customers'], ['Average bill', 'avgBill'], ['Collected', 'collected'], ['Unpaid on these orders', 'outstanding'], ['Discounts given', 'discount'], ['Pieces', 'pieces'], ['Weight (kg)', 'kg'], ['New customers', 'newCustomers'], ['Returning customers', 'returningCustomers'], ['Cancelled orders', 'cancelled']];
  keys.forEach(([label, k], i) => { const r = s.addRow([label, t[k], p[k], change(t[k], p[k])]); if (moneyKeys.has(k)) { r.getCell(2).numFmt = RUPEE; r.getCell(3).numFmt = RUPEE; } if (i % 2) r.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: XTINT } }; }); const ch = String(r.getCell(4).value); r.getCell(4).font = { bold: true, color: { argb: ch.startsWith('+') || ch === 'New' ? 'FF067647' : ch.startsWith('-') && ch !== '-' ? 'FFB42318' : 'FF667085' } }; r.getCell(4).alignment = { horizontal: 'right' }; });
  s.addRow([]);
  section(s, 'Highlights', 5); for (const [k, v] of highlightRows(a)) { const r = s.addRow([k, v.replace(/Rs\. /g, '₹')]); s.mergeCells(r.number, 2, r.number, 5); r.getCell(1).font = { color: { argb: 'FF667085' } }; r.getCell(2).font = { bold: true }; }
  s.addRow([]);
  if (a.services.length) { section(s, 'Services', 5); header(s, ['Service', 'Pieces', 'Kg', 'Share', 'Sales']); body(s, a.services.map(x => [x.name, x.pieces, x.kg, t.sales ? x.sales / t.sales : 0, x.sales]), [5]); s.getColumn(4).numFmt = '0%'; }
  if (a.payments.length) { section(s, 'Payments received', 5); header(s, ['Method', 'Payments', 'Amount']); body(s, a.payments.map(x => [METHOD[x.method] ?? x.method, x.count, x.amount]), [3], ['Total', a.payments.reduce((v, x) => v + x.count, 0), a.payments.reduce((v, x) => v + x.amount, 0)]); }

  // Trend sheet
  const tr = wb.addWorksheet(`By ${a.trendBy}`, { views: [{ showGridLines: false }] });
  tr.columns = [{ width: 24 }, { width: 12 }, { width: 13 }, { width: 18 }, { width: 18 }];
  titleBlock(tr, `Sales by ${a.trendBy}`, 5);
  header(tr, [a.trendBy === 'hour' ? 'Hour' : a.trendBy === 'day' ? 'Day' : 'Month', 'Orders', 'Customers', 'Sales', 'Collected']);
  body(tr, a.trend.map(x => [a.trendBy === 'day' ? keyDay(x.key) : x.label, x.orders, x.customers, x.sales, x.collected]), [4, 5], ['Total', t.orders, t.customers, t.sales, t.collected]);
  section(tr, 'Busy hours', 5); header(tr, ['Hour', 'Orders', 'Sales']); body(tr, a.hours.filter(h => h.orders).map(h => [h.label + (a.peakHour?.hour === h.hour ? ' (peak)' : a.slowHour?.hour === h.hour ? ' (slowest)' : ''), h.orders, h.sales]), [3]);
  if (a.days >= 7) { section(tr, 'Day of the week', 5); header(tr, ['Day', 'Orders', 'Customers', 'Average sales']); body(tr, a.weekdays.map(w => [w.day, w.orders, w.customers, w.avgSales]), [4]); }

  // Customers, garments, orders
  const cs = wb.addWorksheet('Customers', { views: [{ showGridLines: false }] });
  cs.columns = [{ width: 6 }, { width: 28 }, { width: 15 }, { width: 10 }, { width: 16 }, { width: 16 }, { width: 20 }, { width: 12 }];
  titleBlock(cs, 'Customers', 8); header(cs, ['#', 'Customer', 'WhatsApp', 'Orders', 'Sales', 'Unpaid', 'Last visit', 'Type']);
  body(cs, a.customers.map((c, i) => [i + 1, c.name, c.mobile, c.orders, c.sales, c.balance, dayTime(c.lastVisit), c.isNew ? 'New' : 'Returning']), [5, 6]);
  const gs = wb.addWorksheet('Garments', { views: [{ showGridLines: false }] });
  gs.columns = [{ width: 6 }, { width: 30 }, { width: 12 }, { width: 12 }, { width: 18 }];
  titleBlock(gs, 'Top garments', 5); header(gs, ['#', 'Garment', 'Pieces', 'Kg', 'Sales']); body(gs, a.items.map((x, i) => [i + 1, x.name, x.pieces, x.kg, x.sales]), [5]);
  const os = wb.addWorksheet('Orders', { views: [{ showGridLines: false, state: 'frozen', ySplit: 5 }] });
  os.columns = [{ width: 18 }, { width: 8 }, { width: 18 }, { width: 22 }, { width: 14 }, { width: 46 }, { width: 12 }, { width: 12 }, { width: 13 }, { width: 13 }, { width: 13 }, { width: 13 }];
  titleBlock(os, 'Order register', 12);
  header(os, ['Date', 'Tag', 'Order no.', 'Customer', 'WhatsApp', 'Items', 'Status', 'Subtotal', 'Discount', 'Total', 'Paid', 'Balance']);
  const live = report.orders.filter(o => o.status !== 'cancelled');
  body(os, report.orders.map(o => [new Date(o.receivedAt), o.tagCode, o.orderNumber, o.customerName, o.whatsapp?.slice(-10) || o.mobile, itemsText(o), STATUS[o.status] ?? o.status, o.subtotal, o.discount, o.total, o.paid, o.status === 'cancelled' ? 0 : o.balance]), [8, 9, 10, 11, 12],
    ['Total (excluding cancelled)', '', `${live.length} orders`, '', '', '', '', live.reduce((v, o) => v + o.subtotal, 0), live.reduce((v, o) => v + o.discount, 0), live.reduce((v, o) => v + o.total, 0), live.reduce((v, o) => v + o.paid, 0), live.reduce((v, o) => v + o.balance, 0)]);
  os.getColumn(1).numFmt = 'dd-mmm-yyyy hh:mm';
  if (report.orders.length) os.autoFilter = { from: { row: 5, column: 1 }, to: { row: 5 + report.orders.length, column: 12 } };
  await wb.xlsx.writeFile(file);
}
