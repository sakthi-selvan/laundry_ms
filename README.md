# Smart Dry Live Studio

Windows desktop management software for Smart Dry Live Studio, a laundry and dry-cleaning shop in Tiruppur. It uses Electron, React, TypeScript, SQLite, Drizzle schema definitions, Zod IPC validation, PDFKit receipts, ExcelJS exports, and Electron Builder.

## Shop branding (pre-configured)

The app ships ready for the shop, with nothing to set up in the Admin Panel:

- **Colours, name and tagline** live in [`shared/brand.ts`](shared/brand.ts). The theme, receipts and Excel exports use them.
- **Logo** files are in `build/brand/` (`logo-mark.png` is used on receipts, exports and the window; `build/icon.png` is the installer and desktop icon). A logo uploaded in the Admin Panel still takes priority.
- **Company details** (trade name, GSTIN, address from the GST registration certificate) are the first-run settings. Older databases that still hold the generic "Laundry Desk" values are upgraded automatically; anything the shop changed is kept.
- **Rate card** prices are in [`electron/db/rate-card.ts`](electron/db/rate-card.ts) and load on first run when no prices exist yet. Where the printed card shows a range, the lower price is used and can be adjusted per order or in Price Management.

Phone number, email and UPI ID are not on the certificate; enter them under **Settings** (or add them to `shared/brand.ts` defaults).

## Tamil Nadu features

- English/தமிழ் interface switch plus English, Tamil, or bilingual receipts and WhatsApp messages
- Order-specific UPI QR codes containing the exact outstanding balance
- Per-piece and per-kilogram price lists with decimal weight billing
- Customer membership plans, automatic percentage discounts, validity periods, and prepaid wallets
- Manual WhatsApp Click-to-Chat fallback plus optional local linked-device automation for consented transactional updates
- Numbered keyboard shortcuts on every dropdown, configurable under Settings (defaults to 1–9)
- Easy in-place order editing with automatic recalculation and payment-history protection
- Admin-controlled print branding with company logo, optional GSTIN, contact details, footer and terms
- Branded A4/80 mm bills with Save PDF and system Print actions
- Formatted Excel reports with Summary, Daily Sales, Services and Payment Methods sheets

Configure the shop UPI ID and customer communication language under **Settings**. Memberships can be activated from the customer list. Existing databases are migrated automatically; historical orders remain piece-based and retain their recorded prices.

## WhatsApp connection modes

The default manual mode opens a prepared message for an employee to review and send. Settings also contains an opt-in **Automatic WhatsApp** mode. The shop scans a linked-device QR code once; the session credentials are stored under Electron's local `userData` directory, order confirmations and ready notices are sent for opted-in customers, and every attempt is logged. Protect the Windows account and application-data folder because these credentials can access the linked WhatsApp session.

Automatic QR mode uses the community-maintained Baileys WhatsApp Web protocol. It is not an official Meta API and may be logged out, broken by protocol changes, or cause the number to be restricted. Never use it for marketing or bulk messaging. The official WhatsApp Business Platform is the recommended production integration. The manual Click-to-Chat path remains available if automation is disabled or disconnected.

## Development

```bash
npm install
npm run dev
```

## Login and licence

- The app opens locked every time. The shop password is **2547** (fixed, cannot be changed). The lock button at the top right locks it again.
- The **admin password** (Admin Panel, licence renewal) is `admin@` followed by **today's date** as ddmmyyyy, for example `admin@13122026` on 13 December 2026. It changes every day.
- The licence runs until a **fixed date, 13 December 2027** (`LICENCE_END_DATE` in `electron/services/access.ts`), whenever the app is installed. Uninstalling and installing again, or deleting the app data, does not restart it: installed six months later, about six months are left. The time left is counted from the computer's date and shown under Senthura Pandian's name at the top.
- The app remembers the latest date it has seen. If the computer's clock is turned back, the app stays locked and asks for the correct date; if the date really is right (for example the clock was wrong before), the administrator can accept it with the admin password.
- When the licence runs out the app stays locked until the administrator renews it (on the lock screen or in the Admin Panel) for another year from the end date. A renewal is kept across restarts. For a new end date for every installation, change `LICENCE_END_DATE` and build again.

The rules are in `electron/services/access.ts`.

## Build a Windows installer

Run this on Windows (or in a Windows build runner):

```bash
npm run dist:win
```

Customer data is stored in `%APPDATA%\Laundry Desk` (kept from earlier versions so upgrades keep existing data), outside the installation folder. Uninstalling does not silently remove it.

## Licensing boundary

The app includes installation identity, local license state, expiry UI, offline grace-period storage, and administrative activation. A production deployment must connect these to a separately hosted validation service that returns signed license payloads and authoritative server time. Laundry/customer records remain local and must never be sent to that service.

## Tag codes

Every new order gets a 4-digit **tag code** (1001, 1002, …), shown in a dark box on the order list, the order window and both receipt formats, and included in every WhatsApp message. Write it on the garment tags. A customer who comes twice gets two different codes. Type the code in the All Orders search box to find the order. After 9999 the codes start again at 1001, skipping any code still on an order that has not been collected or cancelled. Orders that existed before this feature were given codes automatically, oldest first.

## Automatic WhatsApp messages

In **Settings → WhatsApp**, the **Send WhatsApp messages automatically** switch controls every message the app sends on its own. It is **off** by default and saves the moment you click it. When it is off nothing is sent automatically, and messages still waiting for a connection are dropped instead of being sent later. Staff can still send a message from an order by hand. When it is on, the two options below it choose which messages go out: confirmation of a new order and the "ready for collection" message.

## Garment tags

After an order is saved the order window offers **Print N tags**: one label per garment (one per bag for per-kg items), each with the order's tag code and numbered 1/N, 2/N… so every piece can be matched to its order. **Print tags** on any order prints them again. Pick the label size in **Settings → Garment tags** (50 × 25 mm by default) and choose the tag printer in the print dialog.

## Languages

**Settings → Language** has two separate choices, both saved immediately:
- **Customer language** (English, Tamil or both) is used for WhatsApp messages and printed bills.
- **App language** (English by default) is used for the menus on this computer.

## Orders

- Discounts can be typed in rupees or as a percentage (₹ / % switch).
- An order cannot be saved with a total of ₹0, and every row needs a rate.
- The same item with the same service, billing and rate is merged into one line with the quantities added; a different service stays a separate line.
- The prices from the shop's printed rate card are loaded automatically (`electron/db/rate-card.ts`). Raise `RATE_CARD_VERSION` there when the card changes and the app loads the new prices once on next start.

## Reports

**Reports** opens on today. Switch between **Daily, Weekly, Monthly, Yearly** or a **Custom** range, and step back or forward with the arrows. Every figure is compared with the previous period. The page shows:
- sales, orders, customers, average bill, collected, unpaid, garments (pieces and kg), new vs returning customers;
- **peak time** and **slowest time** (by hour), **best day** and **slowest day**, and average customers, sales and orders per day;
- a chart of sales and customers by hour, day or month, busy hours, and average sales by weekday;
- every customer in the period with their orders, sales, unpaid amount and last visit;
- top garments, services and payment methods, plus orders ready to collect and overdue orders right now.

Times and days follow this computer's clock (the shop's local time).

## Dropdowns

Every dropdown supports shortcut keys (1–9 by default, changeable in Settings) with the list open or closed, and typing letters searches the list (`sh` → Shirt, Shorts…).

## Importing and exporting

**Customers** and **All Orders** each have **Export** (Excel) and **Import** (Excel or CSV) buttons. Import shows a preview and lists any rows with problems before anything is saved; use **Download template** for the right columns.
- Customers: Name and WhatsApp are required; numbers already in the app are skipped.
- Orders: one row per garment line (Date, Customer, WhatsApp, Item, Service, Qty, Rate). Rows with the same Order ref become one order; unknown customers are added; each order keeps its date and gets a new tag code and order number. The "Order lines" sheet of an export can be imported again.

## Order status

Orders go **Received → Ready → Collected** (or Cancelled). The old "Processing" step was removed; any such orders become Received when the app starts.

**Cancelling:** choose Cancelled in the order's status; a dialog asks for the reason (quick choices or your own) and, if an advance was paid, whether it was given back (then the payment is removed so it is not counted as collected). Cancelled orders are left out of sales and can only be reopened as Received. A collected order cannot be cancelled (it can go back to Ready to undo a mistake).

## Payments

**Add payment** opens a finder: type the **tag code**, the customer's **phone number** (any format, e.g. +91 98765 43210) or **name**, and pick the order with the arrow keys and Enter. With nothing typed it lists every unpaid order, newest first. The amount starts at the full balance; part payments show what will still be due. When a payment clears the balance of a Received or Ready order, the order is marked **Collected** automatically (an advance paid in full at drop-off does not do this, because the clothes are still in the shop). If that was wrong, set it back to Ready. The payment history can be searched the same way.

## Marketing

**Marketing** (sidebar) sends an offer or greeting on WhatsApp, with an image, text, or both. Pick a ready-made template (Diwali, Pongal, wedding season, weekend, thank you) or type your own. `{name}` becomes each customer's first name and `{shop}` the shop name, and *bold* _italic_ ~strike~ work as in WhatsApp. A phone preview shows exactly what customers will see as you type.

Send to **all customers** or **selected customers**. Only customers who allow WhatsApp updates are included, and WhatsApp must be connected. Messages go one at a time with a pause of a few seconds between them, so WhatsApp does not flag the number; keep the app open until it finishes. Progress, a Stop button and any numbers that could not be reached are shown on the page.

## Data folder

The installer asks **where to keep the shop data** (orders, customers, payments, settings). If the chosen folder already has `laundry-desk.sqlite`, that data is used as it is; otherwise a new database is created there. The default is the folder used before (`%APPDATA%\Laundry Desk\data`), so updating keeps everything. The choice is saved in `%APPDATA%\Laundry Desk\data-location.txt`.

**Settings → Data folder** shows the folder, opens it, and can move to another folder (uses data found there, or copies the current data; the app restarts and the old folder is left in place). If the chosen folder is unavailable (for example an unplugged drive), the app starts with the default folder and says so.

## When something fails

Every action that fails (printing, WhatsApp, backup, export, saving…) shows a message in the corner with what to do, instead of doing nothing. A screen that crashes shows a Try again button instead of going blank; the app itself does not close. Problems are written to `logs/errors-YYYY-MM.log` in the data folder (Settings → Data folder → Open error log). If the database cannot be opened at start, the app explains why and offers Try again / Open data folder / Quit. Restoring a backup restarts the app by itself.

## Terms & Conditions

The terms live in `shared/terms.ts` (bump `TERMS_VERSION`/`TERMS_DATE` when the wording changes). They are shown in **Settings → Terms & Conditions** (summary + full text) and from the link on the login screen, which says that unlocking and using the software means agreeing to them. Key points: software made for the shop on its instructions, provided as is; not the official WhatsApp Business API, so the developer is not responsible for a WhatsApp/Meta suspension, ban or case; the shop is responsible for its messages, data, backups, bills and taxes; no refunds.

## Message status

The **Messages** page lists every WhatsApp message: order messages (order received, ready, reminder) and each customer of every marketing campaign, with **Sent**, **Failed** (with the reason, e.g. number not on WhatsApp) or **Waiting** (queued until WhatsApp connects). Counts for today, 7 or 30 days sit at the top; click a count to filter. Failed order messages have **Retry**; campaigns have **Resend to failed**. Each order also shows its own messages on the order screen.

The app uses the stable WhatsApp library (Baileys 7.2). If WhatsApp ever rejects the app version (code 405), it looks up the current WhatsApp Web version and tries once more; if that fails too it says so instead of retrying forever.

## Sales report export

The **PDF** and **Excel** buttons on Reports export the period on screen (daily, weekly, monthly, yearly or custom) as a report ready to share:
- headline numbers compared with the previous period, and highlights (peak and slowest time, best and slowest day, averages per day);
- a sales chart, sales by day or month, weekday and busy-hour tables;
- services, payment methods, top garments, customers;
- an order register listing every order with items, status, total, paid and balance.

The Excel file has the same content on separate sheets (Summary, By day, Customers, Garments, Orders) with filters on the order list.
