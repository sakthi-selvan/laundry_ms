/** Order flow: received -> ready -> collected (or cancelled). Older databases may still hold 'processing'; it is migrated to 'received' on start. */
export type OrderStatus = 'received' | 'ready' | 'collected' | 'cancelled';
export type PaymentMethod = 'cash' | 'upi' | 'card' | 'other';
export type PaymentStatus = 'unpaid' | 'partial' | 'paid';
export type BillingMode = 'piece' | 'weight';
export type Language = 'en' | 'ta' | 'both';

export interface Customer {
  id: string; name: string; mobile: string; whatsapp: string; address: string | null;
  createdAt: string; totalOrders: number; totalSpent: number; outstandingBalance: number;
  membershipName?: string | null; membershipExpiresAt?: string | null; membershipDiscount?: number; walletBalance?: number;
  whatsappOptIn: boolean;
}
export interface CatalogItem { id: string; name: string; active: boolean; }
export interface PriceEntry { id: string; clothingItemId: string; serviceId: string; clothingName: string; serviceName: string; price: number; billingMode: BillingMode; active: boolean; }
export interface OrderLineInput { clothingItemId: string; serviceId: string; itemName: string; serviceName: string; quantity: number; unitPrice: number; billingMode: BillingMode; notes?: string; }
export interface CreateOrderInput { customerId: string; expectedDeliveryAt: string; discount: number; advance: number; paymentMethod: PaymentMethod; instructions?: string; items: OrderLineInput[]; }
export interface UpdateOrderInput { customerId: string; expectedDeliveryAt: string; discount: number; instructions?: string; items: OrderLineInput[]; }
export interface OrderSummary { id: string; orderNumber: string; /** 4-digit number written on the garment tags */ tagCode: string; customerId: string; customerName: string; mobile: string; whatsapp?: string; whatsappOptIn: boolean; receivedAt: string; expectedDeliveryAt: string; status: OrderStatus; subtotal: number; discount: number; total: number; paid: number; balance: number; paymentStatus: PaymentStatus; itemCount: number; }
export interface OrderDetail extends OrderSummary { instructions: string | null; /** Set when the order is cancelled. */ cancellationReason?: string | null; items: Array<OrderLineInput & { id: string; total: number }>; payments: Payment[]; }
export interface Payment { id: string; orderId: string; amount: number; method: PaymentMethod; reference: string | null; notes: string | null; createdAt: string; }
export interface DashboardData { metrics: { ordersToday: number; revenueToday: number; pending: number; processing: number; ready: number; completed: number; outstanding: number; }; recentOrders: OrderSummary[]; recentPayments: Array<Payment & { orderNumber: string; customerName: string }>; weeklyRevenue: Array<{ day: string; revenue: number }>; }
/** Garment tag label size in millimetres (width x height). */
export type TagLabelSize = '50x25' | '38x25' | '50x30' | '75x50';
export interface ShopSettings { tagLabelSize: TagLabelSize; shopName: string; address: string; phone: string; companyEmail: string; gstNumber: string; companyLogoPath: string; currency: string; receiptFooter: string; terms: string; backupFolder: string; autoBackup: boolean; communicationLanguage: Language; upiId: string; upiPayeeName: string; whatsappAutomationEnabled: boolean; /** Master switch: when off, no WhatsApp message is sent automatically */ whatsappAutoMessages: boolean; whatsappAutoConfirmation: boolean; whatsappAutoReady: boolean; dropdownShortcuts: string[]; }
export interface WhatsAppConnectionStatus { state: 'disabled' | 'disconnected' | 'connecting' | 'qr' | 'connected' | 'error'; qrDataUrl?: string; account?: string; message?: string; updatedAt: string; }
export interface WhatsAppMessageLog { id: string; orderId: string; customerId: string; type: 'confirmation'|'ready'|'reminder'; status: 'queued'|'sent'|'failed'; error: string|null; createdAt: string; sentAt:string|null; }
export interface MembershipPlan { id: string; name: string; tamilName: string; price: number; discountPercent: number; validityDays: number; walletCredit: number; active: boolean; }
export interface CustomerMembership { id: string; customerId: string; planId: string; planName: string; startedAt: string; expiresAt: string; walletBalance: number; discountPercent: number; status: 'active' | 'expired' | 'cancelled'; }
/** Headline numbers for one period (see electron/services/analytics.ts). */
export interface AnalyticsTotals { sales: number; orders: number; customers: number; avgBill: number; collected: number; outstanding: number; discount: number; newCustomers: number; returningCustomers: number; cancelled: number; cancelledValue: number; pieces: number; kg: number; }
export interface AnalyticsHour { hour: number; label: string; orders: number; sales: number; }
export interface AnalyticsData {
  period: import('./report-period.js').ReportPeriod; from: string; to: string; previousFrom: string; previousTo: string; days: number;
  totals: AnalyticsTotals; previous: AnalyticsTotals; perDay: { sales: number; orders: number; customers: number };
  trendBy: 'hour' | 'day' | 'month'; trend: Array<{ key: string; label: string; sales: number; orders: number; customers: number; collected: number }>;
  hours: AnalyticsHour[]; peakHour: (AnalyticsHour & { range: string }) | null; slowHour: (AnalyticsHour & { range: string }) | null;
  weekdays: Array<{ day: string; orders: number; sales: number; customers: number; avgSales: number }>;
  bestDay: { date: string; sales: number; orders: number; customers: number } | null; slowestDay: { date: string; sales: number; orders: number; customers: number } | null;
  customers: Array<{ id: string; name: string; mobile: string; orders: number; sales: number; balance: number; lastVisit: string; isNew: boolean }>; customersTotal: number;
  items: Array<{ name: string; pieces: number; kg: number; sales: number }>; services: Array<{ name: string; pieces: number; kg: number; sales: number }>;
  payments: Array<{ method: string; amount: number; count: number }>;
  attention: { readyCount: number; readyBalance: number; overdueCount: number };
}
export interface ReportData { from: string; to: string; revenue: number; collected: number; orders: number; completed: number; outstanding: number; byService: Array<{ name: string; revenue: number; quantity: number }>; byPayment: Array<{ method: string; amount: number }>; daily: Array<{ date: string; revenue: number; collected: number; orders: number }>; }
export interface LicenseInfo { licenseId: string; activatedAt: string | null; expiresAt: string | null; /** clock: the computer's date is earlier than the latest date the app has seen (clock turned back). */ status: 'active' | 'expiring' | 'expired' | 'unlicensed' | 'clock'; remainingDays: number; lastValidatedAt: string | null; lastSeenAt?: string | null; offlineGraceDays: number; }

export interface LaundryAPI {
  dashboard(range?: { from?: string; to?: string }): Promise<DashboardData>;
  customers: { list(query?: string): Promise<Customer[]>; create(input: { name: string; mobile: string; whatsapp?: string; address?: string; whatsappOptIn?: boolean }): Promise<Customer>; update(id: string, input: Partial<Customer>): Promise<Customer>; setWhatsAppOptIn(id:string,optIn:boolean):Promise<void>; remove(id: string): Promise<void>; history(id: string): Promise<{ orders: OrderSummary[]; payments: Payment[] }>; };
  catalog: { get(): Promise<{ clothing: CatalogItem[]; services: CatalogItem[]; prices: PriceEntry[] }>; savePrice(input: { clothingItemId: string; serviceId: string; price: number; billingMode: BillingMode }): Promise<void>; addItem(kind: 'clothing' | 'service', name: string): Promise<CatalogItem>; };
  orders: { list(filters?: Record<string,string>): Promise<OrderSummary[]>; get(id: string): Promise<OrderDetail>; create(input: CreateOrderInput): Promise<OrderDetail>; update(id:string,input:UpdateOrderInput):Promise<OrderDetail>; updateStatus(id: string, status: OrderStatus, reason?: string, refundAdvance?: boolean): Promise<void>; };
  payments: { list(filters?: Record<string,string>): Promise<Array<Payment & { orderNumber: string; customerName: string; tagCode?: string; mobile?: string }>>; add(input: { orderId: string; amount: number; method: PaymentMethod; reference?: string; notes?: string }): Promise<Payment & { orderCollected?: boolean }>; upi(orderId: string): Promise<{ uri: string; qrDataUrl: string; amount: number; configured: boolean }>; };
  memberships: { plans(): Promise<MembershipPlan[]>; addPlan(input: Omit<MembershipPlan,'id'|'active'>): Promise<MembershipPlan>; enroll(input: { customerId: string; planId: string }): Promise<CustomerMembership>; customer(customerId: string): Promise<CustomerMembership | null>; useWallet(input: { orderId: string; amount: number }): Promise<Payment>; };
  reports(range: { from: string; to: string }): Promise<ReportData>;
  analytics(input: { period: import('./report-period.js').ReportPeriod; from: string; to: string }): Promise<AnalyticsData>;
  exportReport(input: { format: 'xlsx' | 'pdf'; from: string; to: string; period?: import('./report-period.js').ReportPeriod }): Promise<string | null>;
  receipt(input: { orderId: string; layout: 'a4' | 'thermal'; print?: boolean }): Promise<string | null>;
  /** Prints one garment tag per piece (print: true) or saves them as a PDF. Returns the number of labels, or null if cancelled. */
  tags(input: { orderId: string; print: boolean }): Promise<number | null>;
  whatsapp(input: { orderId: string; type: 'confirmation' | 'ready' | 'reminder' }): Promise<void>;
  whatsappAutomation: { status():Promise<WhatsAppConnectionStatus>; connect():Promise<WhatsAppConnectionStatus>; disconnect():Promise<WhatsAppConnectionStatus>; send(input:{orderId:string;type:'confirmation'|'ready'|'reminder'}):Promise<{status:'queued'|'sent'|'off'}>; logs():Promise<WhatsAppMessageLog[]>; onStatus(callback:(status:WhatsAppConnectionStatus)=>void):()=>void; };
  settings: { get(): Promise<ShopSettings>; save(input: ShopSettings): Promise<void>; };
  backup: { create(): Promise<string | null>; restore(): Promise<boolean>; };
    storage: { location(): Promise<DataLocationInfo>; openFolder(): Promise<boolean>; openLogs(): Promise<boolean>; changeFolder(): Promise<{ changed: boolean }> };
    app: { logError(where: string, message: string): Promise<boolean>; onError(callback: (message: string) => void): () => void };
  /** WhatsApp marketing to all or selected opted-in customers; sending runs in the background. */
  marketing: { chooseImage(): Promise<{ path: string; name: string; dataUrl: string } | null>; send(input: { to: 'all' | string[]; text: string; imagePath?: string }): Promise<{ total: number }>; status(): Promise<CampaignStatus>; cancel(): Promise<CampaignStatus>; history(): Promise<CampaignRecord[]>; resend(campaignId: string): Promise<{ total: number }> };
    messages: { summary(from: string): Promise<MessageSummary>; history(filters?: { status?: 'queued' | 'sent' | 'failed'; kind?: 'order' | 'marketing'; search?: string; orderId?: string; from?: string; limit?: number }): Promise<MessageRecord[]>; retry(id: string): Promise<{ status: string }> };
  /** Excel/CSV import (preview, then commit) and export of customers and orders. */
  data: { export(input: { kind: DataKind; from?: string; to?: string }): Promise<{ file: string; count: number } | null>; template(kind: DataKind): Promise<{ file: string } | null>; importRead(kind: DataKind): Promise<ImportPreview | null>; importCommit(token: string): Promise<{ added: number; existing?: number; customersAdded?: number }> };
  /** App lock: fixed shop password, and licence renewal with the admin password. */
  auth: { unlock(password: string): Promise<{ ok: boolean; passwordOk: boolean; licence: LicenseInfo }>; renew(input: { adminPassword: string; expiresAt?: string }): Promise<LicenseInfo>; resetClock(adminPassword: string): Promise<LicenseInfo> };
  admin: { login(password: string): Promise<boolean>; changePassword(current: string, next: string): Promise<boolean>; license(): Promise<LicenseInfo>; activate(input: { expiresAt: string }): Promise<LicenseInfo>; chooseLogo():Promise<{path:string;dataUrl:string}|null>; logoPreview():Promise<string|null>; audit(): Promise<Array<{ id: string; action: string; entityType: string; entityId: string | null; details: string | null; createdAt: string }>>; };
}

export type DataKind = 'customers' | 'orders';
export interface ImportPreview { token: string; file: string; ready: number; alreadyThere?: number; newCustomers?: number; lines?: number; total?: number; problems: Array<{ row: number; reason: string }>; preview: string[][]; }

/** Progress of a marketing message being sent to many customers. */
/** Where the shop data is stored. chosenBy: installer/settings when picked by the person, default otherwise. */
export interface DataLocationInfo { dir: string; databasePath: string; chosenBy: 'installer' | 'settings' | 'default'; problem: string | null; logFolder: string | null; }
export interface MessageSummary { orderSent: number; orderFailed: number; waiting: number; marketingSent: number; marketingFailed: number; }
/** One WhatsApp message: an order message (confirmation, ready, reminder) or one customer of a marketing campaign. */
export interface MessageRecord { id: string; kind: 'order' | 'marketing'; type: string; status: 'queued' | 'sent' | 'failed'; error: string | null; createdAt: string; sentAt: string | null; customerName: string; phone: string; orderId: string | null; tagCode: string | null; campaignId: string | null; source: 'auto' | 'manual'; }
export interface CampaignRecord { id: string; message: string; imageName: string | null; total: number; startedAt: string; finishedAt: string | null; stoppedReason: string | null; sent: number; failed: number; }
export interface CampaignStatus { campaignId?: string | null; running: boolean; total: number; sent: number; failed: number; stoppedReason: string | null; failures: Array<{ name: string; phone: string; reason: string }>; finishedAt: string | null; }
