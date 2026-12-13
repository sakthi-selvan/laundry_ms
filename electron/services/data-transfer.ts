import ExcelJS from 'exceljs';
import path from 'node:path';
import type { Customer, OrderDetail } from '../../shared/types.js';

/**
 * Excel / CSV import and export for customers and orders.
 * Column headings are matched loosely (case, spaces and punctuation ignored, common alternatives
 * accepted), so a sheet typed by hand or exported from another program usually works as is.
 */
export type Cell = string | number | boolean | Date | null | undefined;
export interface RowProblem { row: number; reason: string; }

const key = (text: unknown) => String(text ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const str = (v: Cell) => v instanceof Date ? v.toISOString() : String(v ?? '').trim();
const digits = (v: Cell) => { const d = str(v).replace(/\.0+$/, '').replace(/\D/g, ''); return d.length === 12 && d.startsWith('91') ? d.slice(2) : d.length === 11 && d.startsWith('0') ? d.slice(1) : d; };
const num = (v: Cell) => { if (typeof v === 'number') return v; const n = Number(str(v).replace(/[₹,\s]|rs\.?/gi, '')); return Number.isFinite(n) ? n : NaN; };
const yes = (v: Cell, fallback: boolean) => { const s = key(v); if (!s) return fallback; return !['no', 'n', 'false', '0', 'off', 'optout'].includes(s); };

/** Finds each wanted column in the header row. `aliases` are compared after `key()`. */
function columns<T extends string>(header: Cell[], wanted: Record<T, string[]>) {
  const keys = header.map(key);
  return Object.fromEntries(Object.entries(wanted).map(([name, aliases]) => [name, keys.findIndex(k => (aliases as string[]).includes(k))])) as Record<T, number>;
}
const at = (row: Cell[], index: number): Cell => index >= 0 ? row[index] : undefined;
const blank = (row: Cell[]) => row.every(c => str(c) === '');

/** Excel serial dates, JS dates, "13/12/2026", "13-12-2026 18:30", "2026-12-13". Day comes first, as in India. */
export function parseDate(v: Cell): Date | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
  if (typeof v === 'number' && v > 20000 && v < 80000) return new Date(Math.round((v - 25569) * 864e5) + new Date().getTimezoneOffset() * 6e4);
  const s = str(v); if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 12, m[5] ? +m[5] : 0);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})(?:\s+(\d{1,2}):(\d{2})\s*(am|pm)?)?/i);
  if (m) { const year = +m[3] < 100 ? 2000 + +m[3] : +m[3]; let hour = m[4] ? +m[4] : 12; if (m[6]?.toLowerCase() === 'pm' && hour < 12) hour += 12; if (m[6]?.toLowerCase() === 'am' && hour === 12) hour = 0; const d = new Date(year, +m[2] - 1, +m[1], hour, m[5] ? +m[5] : 0); return d.getMonth() === +m[2] - 1 ? d : null; }
  return null;
}

// ---------- Customers ----------
export interface CustomerImportRow { name: string; mobile: string; address?: string; whatsappOptIn: boolean; }
const CUSTOMER_COLUMNS = {
  name: ['name', 'customername', 'customer', 'fullname'],
  mobile: ['whatsapp', 'whatsappnumber', 'whatsappno', 'mobile', 'mobileno', 'mobilenumber', 'phone', 'phoneno', 'phonenumber', 'number', 'contact', 'contactno', 'contactnumber', 'cell'],
  address: ['address', 'area', 'location', 'addressoptional'],
  optIn: ['whatsappupdates', 'whatsappoptin', 'optin', 'messages', 'sendwhatsapp', 'consent'],
};

export function parseCustomerRows(rows: Cell[][]): { customers: CustomerImportRow[]; problems: RowProblem[] } {
  const headerIndex = rows.findIndex(r => !blank(r));
  if (headerIndex < 0) return { customers: [], problems: [{ row: 1, reason: 'The file is empty' }] };
  const col = columns(rows[headerIndex], CUSTOMER_COLUMNS);
  if (col.name < 0 || col.mobile < 0) return { customers: [], problems: [{ row: headerIndex + 1, reason: 'Needs a "Name" column and a "WhatsApp" (or Mobile/Phone) column' }] };
  const customers: CustomerImportRow[] = [], problems: RowProblem[] = [], seen = new Set<string>();
  rows.slice(headerIndex + 1).forEach((r, i) => {
    const row = headerIndex + 2 + i; if (blank(r)) return;
    const name = str(at(r, col.name)), mobile = digits(at(r, col.mobile));
    if (name.length < 2) return problems.push({ row, reason: 'Name is missing' });
    if (mobile.length !== 10) return problems.push({ row, reason: `"${str(at(r, col.mobile)) || 'blank'}" is not a 10-digit number` });
    if (seen.has(mobile)) return problems.push({ row, reason: `${mobile} appears twice in the file` });
    seen.add(mobile);
    customers.push({ name, mobile, address: str(at(r, col.address)) || undefined, whatsappOptIn: yes(at(r, col.optIn), true) });
  });
  return { customers, problems };
}

// ---------- Orders ----------
export interface OrderImportLine { itemName: string; serviceName: string; quantity: number; unitPrice: number; billingMode: 'piece' | 'weight'; notes?: string; }
export interface OrderImport { firstRow: number; ref: string; receivedAt: Date; customerName: string; mobile: string; expectedDeliveryAt: Date; status?: 'received' | 'ready' | 'collected' | 'cancelled'; discount: number; paid: number; paymentMethod: 'cash' | 'upi' | 'card' | 'other'; instructions?: string; lines: OrderImportLine[]; }
const ORDER_COLUMNS = {
  ref: ['orderref', 'ref', 'orderno', 'ordernumber', 'orderid', 'billno', 'billnumber', 'invoiceno', 'order'],
  date: ['date', 'orderdate', 'received', 'receivedat', 'receiveddate', 'billdate'],
  name: ['customer', 'customername', 'name'],
  mobile: ['whatsapp', 'whatsappnumber', 'whatsappno', 'mobile', 'mobileno', 'mobilenumber', 'phone', 'phoneno', 'phonenumber', 'number', 'contact', 'contactno'],
  item: ['item', 'garment', 'cloth', 'clothing', 'particulars', 'itemname'],
  service: ['service', 'servicename', 'work'],
  qty: ['qty', 'quantity', 'pieces', 'pcs', 'qtykg', 'quantitykg', 'kg', 'weight'],
  billing: ['billing', 'billingmode', 'unit', 'per'],
  rate: ['rate', 'price', 'unitprice', 'rateperpiece'],
  amount: ['amount', 'total', 'linetotal', 'value'],
  discount: ['discount', 'orderdiscount'],
  paid: ['paid', 'amountpaid', 'advance', 'received_amount', 'payment'],
  method: ['paymentmethod', 'method', 'mode', 'paymentmode', 'paidby'],
  status: ['status', 'orderstatus'],
  delivery: ['delivery', 'deliverydate', 'expecteddelivery', 'duedate', 'due'],
  notes: ['notes', 'instructions', 'remarks', 'note'],
};
const STATUSES: Record<string, OrderImport['status']> = { received: 'received', pending: 'received', processing: 'received', inprogress: 'received', new: 'received', ready: 'ready', readyforcollection: 'ready', done: 'ready', collected: 'collected', delivered: 'collected', completed: 'collected', closed: 'collected', cancelled: 'cancelled', canceled: 'cancelled' };
const METHODS: Record<string, OrderImport['paymentMethod']> = { cash: 'cash', upi: 'upi', gpay: 'upi', googlepay: 'upi', phonepe: 'upi', paytm: 'upi', card: 'card', debitcard: 'card', creditcard: 'card' };

/**
 * One row per garment line. Rows with the same "Order ref" (or, without that column, the same
 * customer number and date) form one order. Discount, Paid, Status and Delivery are read from the
 * order's first row that has them.
 */
export function parseOrderRows(rows: Cell[][]): { orders: OrderImport[]; problems: RowProblem[] } {
  const headerIndex = rows.findIndex(r => !blank(r));
  if (headerIndex < 0) return { orders: [], problems: [{ row: 1, reason: 'The file is empty' }] };
  const col = columns(rows[headerIndex], ORDER_COLUMNS);
  const missing = (['date', 'name', 'mobile', 'item', 'service', 'qty'] as const).filter(c => col[c] < 0);
  if (col.rate < 0 && col.amount < 0) missing.push('rate' as never);
  if (missing.length) return { orders: [], problems: [{ row: headerIndex + 1, reason: `Missing columns: ${missing.map(m => ({ date: 'Date', name: 'Customer', mobile: 'WhatsApp', item: 'Item', service: 'Service', qty: 'Qty', rate: 'Rate (or Amount)' } as Record<string, string>)[m]).join(', ')}` }] };
  const orders = new Map<string, OrderImport>(), problems: RowProblem[] = [], bad = new Set<string>();
  rows.slice(headerIndex + 1).forEach((r, i) => {
    const row = headerIndex + 2 + i; if (blank(r)) return;
    const fail = (reason: string, group?: string) => { problems.push({ row, reason }); if (group) bad.add(group); };
    const date = parseDate(at(r, col.date)), mobile = digits(at(r, col.mobile)), name = str(at(r, col.name));
    if (!date) return fail(`Date "${str(at(r, col.date)) || 'blank'}" is not a date (use dd/mm/yyyy)`);
    if (mobile.length !== 10) return fail(`"${str(at(r, col.mobile)) || 'blank'}" is not a 10-digit WhatsApp number`);
    if (name.length < 2) return fail('Customer name is missing');
    const ref = str(at(r, col.ref)) || `${mobile}|${date.toDateString()}`;
    const itemName = str(at(r, col.item)), serviceName = str(at(r, col.service));
    const billingText = key(at(r, col.billing)), qtyHeader = col.qty >= 0 ? key(rows[headerIndex][col.qty]) : '';
    const billingMode: 'piece' | 'weight' = ['kg', 'perkg', 'weight', 'kilogram'].includes(billingText) || ((qtyHeader === 'kg' || qtyHeader === 'weight') && !billingText) || /\bper\s*kg\b/i.test(itemName) ? 'weight' : 'piece';
    const quantity = num(at(r, col.qty));
    let unitPrice = num(at(r, col.rate));
    const amount = num(at(r, col.amount));
    if (!(unitPrice > 0) && amount > 0 && quantity > 0) unitPrice = Math.round(amount / quantity * 100) / 100;
    if (!itemName || !serviceName) return fail('Item and Service are both needed', ref);
    if (!(quantity > 0)) return fail(`Quantity "${str(at(r, col.qty)) || 'blank'}" must be more than 0`, ref);
    if (billingMode === 'piece' && !Number.isInteger(quantity)) return fail(`Pieces must be a whole number (got ${quantity}); set Billing to "kg" for weight`, ref);
    if (!(unitPrice > 0)) return fail('Rate must be more than ₹0', ref);
    let order = orders.get(ref);
    if (!order) {
      const delivery = parseDate(at(r, col.delivery));
      order = { firstRow: row, ref, receivedAt: date, customerName: name, mobile, expectedDeliveryAt: delivery ?? new Date(date.getTime() + 3 * 864e5), discount: 0, paid: 0, paymentMethod: 'cash', lines: [] };
      orders.set(ref, order);
    } else if (order.mobile !== mobile) return fail(`Order "${ref}" has two different customer numbers`, ref);
    const discount = num(at(r, col.discount)), paid = num(at(r, col.paid)), status = STATUSES[key(at(r, col.status))], method = METHODS[key(at(r, col.method))];
    if (discount > 0 && !order.discount) order.discount = discount;
    if (paid > 0 && !order.paid) order.paid = paid;
    if (status && !order.status) order.status = status;
    if (method) order.paymentMethod = method;
    const notes = str(at(r, col.notes)); if (notes && !order.instructions) order.instructions = notes;
    order.lines.push({ itemName, serviceName, quantity, unitPrice, billingMode });
  });
  for (const ref of bad) orders.delete(ref);
  const result: OrderImport[] = [];
  for (const order of orders.values()) {
    const subtotal = order.lines.reduce((s, l) => s + l.quantity * l.unitPrice, 0);
    if (order.discount >= subtotal) { problems.push({ row: order.firstRow, reason: `Order "${order.ref}": discount is not less than the bill` }); continue; }
    if (order.paid > subtotal - order.discount + 0.009) { problems.push({ row: order.firstRow, reason: `Order "${order.ref}": paid is more than the bill` }); continue; }
    result.push(order);
  }
  return { orders: result, problems: problems.sort((a, b) => a.row - b.row) };
}

// ---------- Reading and writing files ----------
export async function readSheet(file: string): Promise<Cell[][]> {
  const wb = new ExcelJS.Workbook();
  const ws = path.extname(file).toLowerCase() === '.csv' ? await wb.csv.readFile(file) : (await wb.xlsx.readFile(file), wb.worksheets[0]);
  if (!ws) return [];
  const rows: Cell[][] = [];
  ws.eachRow({ includeEmpty: true }, (row, n) => { const values = row.values as unknown[]; rows[n - 1] = values.slice(1).map(v => (v && typeof v === 'object' && !(v instanceof Date) ? ((v as { result?: Cell; text?: Cell }).result ?? (v as { text?: Cell }).text ?? null) : v) as Cell); });
  return Array.from(rows, r => r ?? []);
}

const NAVY = 'FF001549';
function sheet(wb: ExcelJS.Workbook, name: string, headers: Array<[string, number]>, rows: Cell[][], money: number[] = []) {
  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = headers.map(([header, width]) => ({ header, width }));
  ws.getRow(1).eachCell(c => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } }; c.alignment = { vertical: 'middle' }; });
  ws.getRow(1).height = 22;
  rows.forEach(r => ws.addRow(r));
  for (const c of money) ws.getColumn(c).numFmt = '₹#,##0.00';
  return ws;
}

export const CUSTOMER_HEADERS: Array<[string, number]> = [['Name', 28], ['WhatsApp', 16], ['Address', 40], ['WhatsApp updates', 18], ['Orders', 10], ['Total spent', 14], ['Outstanding', 14], ['Customer since', 16]];
export async function writeCustomers(file: string, customers: Customer[]) {
  const wb = new ExcelJS.Workbook();
  sheet(wb, 'Customers', CUSTOMER_HEADERS, customers.map(c => [c.name, c.whatsapp || c.mobile, c.address ?? '', c.whatsappOptIn ? 'Yes' : 'No', c.totalOrders, c.totalSpent, c.outstandingBalance, new Date(c.createdAt)]), [6, 7]).getColumn(8).numFmt = 'dd-mmm-yyyy';
  await wb.xlsx.writeFile(file);
}
export const ORDER_IMPORT_HEADERS: Array<[string, number]> = [['Order ref', 12], ['Date', 14], ['Customer', 24], ['WhatsApp', 15], ['Item', 22], ['Service', 18], ['Qty', 8], ['Billing', 9], ['Rate', 10], ['Amount', 11], ['Discount', 10], ['Paid', 10], ['Payment method', 15], ['Status', 12], ['Delivery date', 14], ['Notes', 30]];
/** Orders as one row per garment line, in the same layout the import reads, so an export can be edited and imported elsewhere. */
export async function writeOrders(file: string, orders: OrderDetail[]) {
  const wb = new ExcelJS.Workbook();
  const label: Record<string, string> = { received: 'Received', ready: 'Ready', collected: 'Collected', cancelled: 'Cancelled' };
  sheet(wb, 'Orders', [['Tag', 8], ['Order no.', 18], ['Date', 18], ['Customer', 24], ['WhatsApp', 15], ['Items', 40], ['Total', 12], ['Discount', 11], ['Paid', 12], ['Balance', 12], ['Status', 12], ['Delivery', 14]],
    orders.map(o => [o.tagCode, o.orderNumber, new Date(o.receivedAt), o.customerName, o.whatsapp || o.mobile, o.items.map(i => `${i.itemName} ${i.quantity}${i.billingMode === 'weight' ? 'kg' : ''} (${i.serviceName})`).join(', '), o.total, o.discount, o.paid, o.balance, label[o.status] ?? o.status, new Date(o.expectedDeliveryAt)]), [7, 8, 9, 10]).getColumn(3).numFmt = 'dd-mmm-yyyy hh:mm';
  sheet(wb, 'Order lines', ORDER_IMPORT_HEADERS,
    orders.flatMap(o => o.items.map((i, n) => [o.orderNumber, new Date(o.receivedAt), o.customerName, o.whatsapp || o.mobile, i.itemName, i.serviceName, i.quantity, i.billingMode === 'weight' ? 'kg' : 'piece', i.unitPrice, i.total, n ? null : o.discount, n ? null : o.paid, n ? null : (o.payments[0]?.method ?? ''), n ? null : label[o.status], n ? null : new Date(o.expectedDeliveryAt), n ? null : (o.instructions ?? '')])), [9, 10, 11, 12]).getColumn(2).numFmt = 'dd-mm-yyyy hh:mm';
  await wb.xlsx.writeFile(file);
}

/** Empty sheets with the right headings and one example row, for typing in existing data. */
export async function writeTemplate(file: string, kind: 'customers' | 'orders') {
  const wb = new ExcelJS.Workbook();
  if (kind === 'customers') sheet(wb, 'Customers', CUSTOMER_HEADERS.slice(0, 4), [['Example: Priya', '9876543210', 'Tiruppur', 'Yes']]);
  else sheet(wb, 'Order lines', ORDER_IMPORT_HEADERS, [['1', '13/12/2026', 'Example: Priya', '9876543210', 'Shirt', 'Iron', 3, 'piece', 22, 66, 0, 100, 'UPI', 'Collected', '15/12/2026', ''], ['1', '13/12/2026', 'Example: Priya', '9876543210', 'Laundry (Per Kg)', 'Wash & Fold', 2.5, 'kg', 99, 247.5, '', '', '', '', '', '']]);
  const notes = wb.addWorksheet('How to fill');
  notes.getColumn(1).width = 110;
  (kind === 'customers'
    ? ['One customer per row. Name and WhatsApp (10 digits) are required; Address is optional.', 'WhatsApp updates: Yes or No (blank means Yes).', 'Customers whose number is already in the app are skipped, not duplicated.', 'Delete the example row before importing.']
    : ['One row per garment line. Rows with the same Order ref become one order.', 'Required: Date (dd/mm/yyyy), Customer, WhatsApp, Item, Service, Qty, and Rate (or Amount).', 'Billing: "piece" (default) or "kg". Status: Received, Ready, Collected or Cancelled (blank: Collected if fully paid, else Received).', 'Discount, Paid, Payment method, Status, Delivery date and Notes are read from the first line of each order.', 'New customers are added automatically. Every imported order gets a new tag code and order number.', 'Delete the example rows before importing.']
  ).forEach(t => notes.addRow([t]));
  await wb.xlsx.writeFile(file);
}
