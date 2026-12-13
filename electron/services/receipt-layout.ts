import PDFDocument from 'pdfkit';
import { createWriteStream, existsSync } from 'node:fs';
import path from 'node:path';
import QRCode from 'qrcode';
import type { OrderDetail, ShopSettings } from '../../shared/types.js';
import { createUpiUri } from './upi.js';
import { brandAsset, logoPathFor } from './brand-assets.js';

/**
 * Customer bills. A4 is a full-colour invoice; thermal (80 mm roll) is black only so it prints cleanly
 * on receipt printers. Labels follow the shop's customer language: English, Tamil, or both.
 */
const NAVY = '#001549', BLUE = '#0b4fc4', INK = '#1d2939', GREY = '#667085', LINE = '#d0d5dd', TINT = '#eef4ff';
const inr = (value: number) => `Rs. ${value.toFixed(2)}`;
const hasTamil = (text: string) => /[஀-௿]/.test(text);
const tamilFontPath = () => [path.join(process.cwd(), 'build', 'NotoSansTamil.ttf'), path.join(process.resourcesPath || '', 'build', 'NotoSansTamil.ttf'), path.join(process.resourcesPath || '', 'app.asar', 'build', 'NotoSansTamil.ttf')].find(existsSync);
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
const unitOf = (mode: string) => mode === 'weight' ? 'kg' : 'pcs';
const qtyText = (quantity: number, mode: string) => `${Number.isInteger(quantity) ? quantity : quantity.toFixed(2)} ${unitOf(mode)}`;

type Doc = PDFKit.PDFDocument;
function setup(doc: Doc, settings: ShopSettings) {
  const tamilFont = tamilFontPath();
  if (tamilFont) doc.registerFont('Tamil', tamilFont);
  const lang = settings.communicationLanguage;
  /** Picks a font that can draw the text: Helvetica for Latin, Noto Sans Tamil for anything with Tamil letters. */
  const font = (text: string, bold = false) => { doc.font(tamilFont && hasTamil(text) ? 'Tamil' : bold ? 'Helvetica-Bold' : 'Helvetica'); return text; };
  const label = (en: string, ta: string) => lang === 'en' || !tamilFont ? en : lang === 'ta' ? ta : `${en} / ${ta}`;
  return { font, label };
}
const finish = (doc: Doc, file: string) => new Promise<void>((resolve, reject) => { const stream = createWriteStream(file); stream.on('finish', resolve).on('error', reject); doc.pipe(stream); doc.end(); });
const contact = (settings: ShopSettings) => [settings.phone && `Ph: ${settings.phone}`, settings.companyEmail].filter(Boolean).join('   ');
/** Wide logo for paper: the shop's own upload if set, otherwise the brand emblem. */
const paperLogo = (settings: ShopSettings) => settings.companyLogoPath && existsSync(settings.companyLogoPath) ? settings.companyLogoPath : brandAsset('brand/logo-wide.png') ?? logoPathFor(settings);

export async function createReceipt(file: string, order: OrderDetail, settings: ShopSettings, layout: 'a4' | 'thermal') {
  const upiUri = createUpiUri(order, settings), qr = upiUri && order.balance > 0 ? await QRCode.toBuffer(upiUri, { width: 300, margin: 1 }) : null;
  if (layout === 'thermal') return thermalReceipt(file, order, settings, qr);
  return a4Receipt(file, order, settings, qr);
}

async function a4Receipt(file: string, order: OrderDetail, settings: ShopSettings, qr: Buffer | null) {
  const doc = new PDFDocument({ size: 'A4', margin: 40, bufferPages: true }), { font, label } = setup(doc, settings);
  const L = 40, R = doc.page.width - 40, W = R - L, bottom = doc.page.height - 40;
  const title = settings.gstNumber ? label('TAX INVOICE', 'வரி விலைப்பட்டியல்') : label('BILL', 'ரசீது');

  // Header: logo and shop details on the left, document title and tag code on the right.
  const logo = paperLogo(settings);
  if (logo) try { doc.image(logo, L, 38, { fit: [92, 60], valign: 'center' }); } catch { /* unreadable custom logo */ }
  const tx = L + 104, tw = 250;
  doc.fillColor(NAVY).fontSize(17).text(font(settings.shopName, true), tx, 40, { width: tw });
  doc.fillColor(BLUE).fontSize(8.5).text(font('Smart Cleaning, Better Living'), tx, doc.y + 1, { width: tw });
  doc.fillColor(GREY).fontSize(8).text(font(settings.address), tx, doc.y + 3, { width: tw, lineGap: 1 });
  if (settings.gstNumber) doc.fillColor(INK).fontSize(8).text(font(`GSTIN: ${settings.gstNumber}`, true), tx, doc.y + 2, { width: tw });
  if (contact(settings)) doc.fillColor(GREY).fontSize(8).text(font(contact(settings)), tx, doc.y + 1, { width: tw });
  const leftBottom = doc.y;
  doc.fillColor(NAVY).fontSize(15).text(font(title, true), R - 175, 40, { width: 175, align: 'right' });
  const tagY = doc.y + 6;
  doc.roundedRect(R - 150, tagY, 150, 40, 6).fill(NAVY);
  doc.fillColor('#ffffff').font('Helvetica').fontSize(7).text('TAG CODE', R - 150, tagY + 5, { width: 150, align: 'center', characterSpacing: 1.5 });
  doc.font('Helvetica-Bold').fontSize(20).text(order.tagCode || '-', R - 150, tagY + 14, { width: 150, align: 'center', characterSpacing: 2 });
  let y = Math.max(leftBottom, tagY + 40) + 12;
  doc.rect(L, y, W, 2.5).fill(BLUE); y += 14;

  // Bill-to and order details side by side.
  const boxW = (W - 12) / 2, boxH = 66;
  const box = (x: number, heading: string, rows: Array<[string, string]>) => {
    doc.roundedRect(x, y, boxW, boxH, 6).fill(TINT);
    doc.fillColor(BLUE).fontSize(7.5).text(font(heading.toUpperCase(), true), x + 12, y + 9, { width: boxW - 24, characterSpacing: .6 });
    let ry = y + 24;
    for (const [k, v] of rows) { doc.fillColor(GREY).fontSize(8.5).text(font(k), x + 12, ry, { width: 95 }); doc.fillColor(INK).fontSize(8.5).text(font(v, true), x + 108, ry, { width: boxW - 120 }); ry += 13; }
  };
  box(L, label('Bill to', 'வாடிக்கையாளர்'), [[label('Name', 'பெயர்'), order.customerName], [label('WhatsApp', 'வாட்ஸ்அப்'), order.whatsapp || order.mobile]]);
  box(L + boxW + 12, label('Order details', 'ஆர்டர் விவரம்'), [[label('Bill no.', 'பில் எண்'), order.orderNumber], [label('Received', 'பெற்ற தேதி'), day(order.receivedAt)], [label('Delivery', 'விநியோக தேதி'), day(order.expectedDeliveryAt)]]);
  y += boxH + 16;

  // Item table.
  const cols = [
    { key: '#', x: L, w: 24, align: 'center' as const },
    { key: label('Item', 'துணி'), x: L + 24, w: 165, align: 'left' as const },
    { key: label('Service', 'சேவை'), x: L + 189, w: 130, align: 'left' as const },
    { key: label('Qty', 'அளவு'), x: L + 319, w: 56, align: 'right' as const },
    { key: label('Rate', 'விலை'), x: L + 375, w: 64, align: 'right' as const },
    { key: label('Amount', 'தொகை'), x: L + 439, w: W - 445, align: 'right' as const },
  ];
  const tableHeader = () => {
    doc.rect(L, y, W, 22).fill(NAVY);
    for (const c of cols) doc.fillColor('#ffffff').fontSize(8).text(font(c.key, true), c.x + 4, y + 7, { width: c.w - 8, align: c.align });
    y += 22;
  };
  tableHeader();
  order.items.forEach((item, index) => {
    const notes = item.notes ? item.notes : '';
    doc.fontSize(9); font(item.itemName, true);
    const nameH = doc.heightOfString(item.itemName, { width: cols[1].w - 8 });
    doc.fontSize(7.5); font(notes);
    const rowH = Math.max(22, nameH + (notes ? doc.heightOfString(notes, { width: cols[1].w - 8 }) + 2 : 0) + 12);
    if (y + rowH > bottom - 190) { doc.addPage(); y = 40; tableHeader(); }
    if (index % 2) doc.rect(L, y, W, rowH).fill('#f7f9fc');
    const ty = y + 7;
    doc.fillColor(GREY).fontSize(8.5).text(String(index + 1), cols[0].x + 4, ty, { width: cols[0].w - 8, align: 'center' });
    doc.fillColor(INK).fontSize(9).text(font(item.itemName, true), cols[1].x + 4, ty, { width: cols[1].w - 8 });
    if (notes) doc.fillColor(GREY).fontSize(7.5).text(font(notes), cols[1].x + 4, doc.y + 1, { width: cols[1].w - 8 });
    doc.fillColor(INK).fontSize(8.5).text(font(item.serviceName), cols[2].x + 4, ty, { width: cols[2].w - 8 });
    doc.font('Helvetica').text(qtyText(item.quantity, item.billingMode), cols[3].x + 4, ty, { width: cols[3].w - 8, align: 'right' });
    doc.text(`${inr(item.unitPrice)}${item.billingMode === 'weight' ? '/kg' : ''}`, cols[4].x + 4, ty, { width: cols[4].w - 8, align: 'right' });
    doc.font('Helvetica-Bold').text(inr(item.total), cols[5].x + 4, ty, { width: cols[5].w - 8, align: 'right' });
    y += rowH;
    doc.moveTo(L, y).lineTo(R, y).lineWidth(.5).strokeColor(LINE).stroke();
  });
  const pieces = order.items.filter(i => i.billingMode !== 'weight').reduce((n, i) => n + i.quantity, 0), kg = order.items.filter(i => i.billingMode === 'weight').reduce((n, i) => n + i.quantity, 0);
  doc.fillColor(GREY).fontSize(8).text(font([pieces ? `${label('Total pieces', 'மொத்த துணிகள்')}: ${pieces}` : '', kg ? `${label('Total weight', 'மொத்த எடை')}: ${kg.toFixed(2)} kg` : ''].filter(Boolean).join('     ')), L + 4, y + 6, { width: 300 });
  y += 24;

  // Totals on the right, payment QR or notes on the left.
  const tX = L + W - 230, tW = 230, rows: Array<[string, string]> = [[label('Subtotal', 'கூட்டுத்தொகை'), inr(order.subtotal)]];
  if (order.discount > 0) rows.push([label('Discount', 'தள்ளுபடி'), `- ${inr(order.discount)}`]);
  let ty = y;
  for (const [k, v] of rows) { doc.fillColor(GREY).fontSize(9).text(font(k), tX + 10, ty, { width: 120 }); doc.fillColor(INK).font('Helvetica').text(v, tX + 120, ty, { width: tW - 130, align: 'right' }); ty += 16; }
  doc.roundedRect(tX, ty, tW, 28, 5).fill(NAVY);
  doc.fillColor('#ffffff').fontSize(10.5).text(font(label('Grand total', 'மொத்த தொகை'), true), tX + 10, ty + 9, { width: 120 });
  doc.font('Helvetica-Bold').fontSize(12).text(inr(order.total), tX + 110, ty + 8, { width: tW - 120, align: 'right' });
  ty += 36;
  doc.fillColor(GREY).fontSize(9).text(font(label('Paid', 'செலுத்தியது')), tX + 10, ty, { width: 120 }); doc.fillColor(INK).font('Helvetica').text(inr(order.paid), tX + 120, ty, { width: tW - 130, align: 'right' }); ty += 17;
  const due = order.balance > 0;
  doc.fillColor(due ? '#b42318' : '#067647').fontSize(10).text(font(due ? label('Balance due', 'செலுத்த வேண்டியது') : label('Fully paid', 'முழுமையாக செலுத்தப்பட்டது'), true), tX + 10, ty, { width: 130 });
  doc.font('Helvetica-Bold').text(inr(order.balance), tX + 120, ty, { width: tW - 130, align: 'right' });
  ty += 18;

  let ly = y;
  if (qr) {
    doc.image(qr, L, ly, { width: 92 });
    doc.fillColor(NAVY).fontSize(9).text(font(label('Scan to pay', 'ஸ்கேன் செய்து செலுத்தவும்'), true), L + 102, ly + 18, { width: 150 });
    doc.fillColor(INK).font('Helvetica-Bold').fontSize(11).text(inr(order.balance), L + 102, doc.y + 2, { width: 150 });
    doc.fillColor(GREY).font('Helvetica').fontSize(8).text(`UPI: ${settings.upiId}`, L + 102, doc.y + 2, { width: 150 });
    ly += 100;
  }
  if (order.instructions) {
    doc.fillColor(BLUE).fontSize(8).text(font(label('Instructions', 'குறிப்புகள்').toUpperCase(), true), L, ly, { width: 240 });
    doc.fillColor(INK).fontSize(8.5).text(font(order.instructions), L, doc.y + 2, { width: 240 });
    ly = doc.y + 6;
  }

  // Footer pinned to the bottom of the last page.
  const footY = bottom - 58;
  doc.moveTo(L, footY).lineTo(R, footY).lineWidth(.7).strokeColor(LINE).stroke();
  if (settings.terms) doc.fillColor(GREY).fontSize(7.5).text(font(settings.terms), L, footY + 8, { width: W, align: 'center' });
  doc.fillColor(BLUE).fontSize(9).text(font(settings.receiptFooter, true), L, doc.y + 4, { width: W, align: 'center' });
  doc.fillColor('#98a2b3').fontSize(6.5).text(font(label('This is a computer-generated bill.', 'இது கணினியில் உருவாக்கப்பட்ட ரசீது.')), L, doc.y + 4, { width: W, align: 'center' });
  const pages = doc.bufferedPageRange();
  if (pages.count > 1) for (let i = 0; i < pages.count; i++) { doc.switchToPage(i); doc.fillColor('#98a2b3').font('Helvetica').fontSize(7).text(`Page ${i + 1} of ${pages.count}  ·  ${order.orderNumber}`, L, 22, { width: W, align: 'right' }); }
  void ty; void ly;
  await finish(doc, file);
}

async function thermalReceipt(file: string, order: OrderDetail, settings: ShopSettings, qr: Buffer | null) {
  const height = 420 + order.items.length * 34 + (qr ? 150 : 0) + (order.instructions ? 40 : 0);
  const doc = new PDFDocument({ size: [226, height], margin: 10 }), { font, label } = setup(doc, settings);
  const L = 10, R = 216, W = R - L, BLACK = '#000000';
  const dashed = (gap = 6) => { doc.y += gap / 2; doc.moveTo(L, doc.y).lineTo(R, doc.y).lineWidth(.6).dash(2, { space: 2 }).strokeColor(BLACK).stroke().undash(); doc.y += gap / 2 + 3; };
  const pair = (k: string, v: string, size = 7.5, bold = false) => { const y = doc.y; doc.fillColor(BLACK).fontSize(size).text(font(k, bold), L, y, { width: W * .48 }); const h1 = doc.y; doc.fontSize(size).text(font(v, true), L + W * .45, y, { width: W * .55, align: 'right' }); doc.y = Math.max(h1, doc.y) + 1.5; };

  const logo = paperLogo(settings);
  if (logo) try { doc.image(logo, (226 - 90) / 2, 10, { fit: [90, 48], align: 'center' }); doc.y = 62; } catch { /* unreadable logo */ }
  doc.fillColor(BLACK).fontSize(12).text(font(settings.shopName, true), L, doc.y, { width: W, align: 'center' });
  doc.fontSize(6.8).text(font(settings.address), L, doc.y + 2, { width: W, align: 'center' });
  if (settings.gstNumber) doc.fontSize(7).text(font(`GSTIN: ${settings.gstNumber}`, true), L, doc.y + 1, { width: W, align: 'center' });
  if (contact(settings)) doc.fontSize(6.8).text(font(contact(settings)), L, doc.y + 1, { width: W, align: 'center' });
  dashed(8);
  doc.fontSize(9).text(font(settings.gstNumber ? label('TAX INVOICE', 'வரி விலைப்பட்டியல்') : label('BILL', 'ரசீது'), true), L, doc.y, { width: W, align: 'center', characterSpacing: 1 });
  doc.y += 5;
  const tagY = doc.y; doc.roundedRect(L + 33, tagY, W - 66, 30, 4).fill(BLACK);
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(17).text(`TAG ${order.tagCode || '-'}`, L + 33, tagY + 8, { width: W - 66, align: 'center', characterSpacing: 1.5 });
  doc.y = tagY + 38;
  pair(label('Bill no.', 'பில் எண்'), order.orderNumber);
  pair(label('Date', 'தேதி'), day(order.receivedAt));
  pair(label('Delivery', 'விநியோகம்'), day(order.expectedDeliveryAt));
  pair(label('Customer', 'வாடிக்கையாளர்'), order.customerName);
  pair(label('WhatsApp', 'வாட்ஸ்அப்'), order.whatsapp || order.mobile);
  dashed(8);
  const c = { item: [L, 92], qty: [L + 92, 34], rate: [L + 126, 36], amt: [L + 162, W - 162] } as const;
  const hy = doc.y; doc.fontSize(7).fillColor(BLACK);
  doc.text(font(label('Item', 'துணி'), true), c.item[0], hy, { width: c.item[1] }); doc.text(font(label('Qty', 'அளவு'), true), c.qty[0], hy, { width: c.qty[1], align: 'right' }); doc.text(font(label('Rate', 'விலை'), true), c.rate[0], hy, { width: c.rate[1], align: 'right' }); doc.text(font(label('Amt', 'தொகை'), true), c.amt[0], hy, { width: c.amt[1], align: 'right' });
  doc.y = Math.max(doc.y, hy + 9); dashed(4);
  for (const item of order.items) {
    const y = doc.y;
    doc.fontSize(7.5).text(font(item.itemName, true), c.item[0], y, { width: c.item[1] });
    doc.fontSize(6.5).text(font(item.serviceName), c.item[0], doc.y, { width: c.item[1] });
    if (item.notes) doc.fontSize(6.3).text(font(item.notes), c.item[0], doc.y, { width: c.item[1] });
    const end = doc.y;
    doc.font('Helvetica').fontSize(7.3).text(qtyText(item.quantity, item.billingMode), c.qty[0], y, { width: c.qty[1], align: 'right' });
    doc.text(item.unitPrice.toFixed(2), c.rate[0], y, { width: c.rate[1], align: 'right' });
    doc.font('Helvetica-Bold').text(item.total.toFixed(2), c.amt[0], y, { width: c.amt[1], align: 'right' });
    doc.y = end + 4;
  }
  dashed(6);
  pair(label('Subtotal', 'கூட்டுத்தொகை'), inr(order.subtotal));
  if (order.discount > 0) pair(label('Discount', 'தள்ளுபடி'), `- ${inr(order.discount)}`);
  doc.y += 2; pair(label('GRAND TOTAL', 'மொத்த தொகை'), inr(order.total), 10, true); doc.y += 2;
  pair(label('Paid', 'செலுத்தியது'), inr(order.paid));
  pair(order.balance > 0 ? label('Balance due', 'செலுத்த வேண்டியது') : label('Fully paid', 'முழுமையாக செலுத்தப்பட்டது'), inr(order.balance), 8.5, true);
  if (order.instructions) { dashed(6); doc.fontSize(7).text(font(`${label('Instructions', 'குறிப்புகள்')}: ${order.instructions}`), L, doc.y, { width: W }); }
  if (qr) {
    dashed(8); const size = 110; doc.image(qr, (226 - size) / 2, doc.y, { width: size }); doc.y += size + 3;
    doc.fontSize(7.5).text(font(`${label('Scan to pay', 'ஸ்கேன் செய்து செலுத்தவும்')} ${inr(order.balance)}`, true), L, doc.y, { width: W, align: 'center' });
    doc.font('Helvetica').fontSize(6.8).text(settings.upiId, L, doc.y + 1, { width: W, align: 'center' });
  }
  dashed(8);
  if (settings.terms) doc.fontSize(6.5).text(font(settings.terms), L, doc.y, { width: W, align: 'center' });
  doc.fontSize(7.5).text(font(settings.receiptFooter, true), L, doc.y + 3, { width: W, align: 'center' });
  await finish(doc, file);
}
