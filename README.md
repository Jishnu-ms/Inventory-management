# InventoBill

Inventory, point of sale and roll receipts for small businesses. A React + Vite frontend uses Firebase Authentication and Cloud Firestore. Each account owns one private business workspace.

## Try it

Use Node 22.12+ and npm.

```bash
npm ci
npm run dev
```

Open the local Vite URL and select **Explore demo workspace**. Its sample data and all demo changes live in memory until you leave or reload. Real sign-in uses the existing Firebase web app unless you override the four settings in `.env.example` in a local `.env.local`. For isolated development, start the emulators as described below.

- **Dashboard** shows inventory value, stock, weighted average price, sales over 7 or 30 days, product categories, alerts, recent products and invoices. Click a category or stock alert to see its products.
- **Products** supports a photo, SKU, optional barcode or QR value, category, supplier, expiry, description, price, quantity and reorder threshold. New photos become compact private thumbnails in the product document. SKU and barcode reservations are case-insensitive within a workspace.
- **Billing** accepts search, a keyboard scanner followed by Enter, or a camera on HTTPS or localhost. Codes must match a SKU, barcode or sticker code. Choose a customer or use Walk-in. A draft has no effect on stock and is discarded when leaving the page.
- **Invoices** lets you find, reprint, edit and delete a sale. Saving commits the invoice and stock changes together. An edit applies the quantity difference. Deletion restores only the units still on the invoice. Products with linked invoices and suppliers with purchase history are protected against deletion.
- **Customers, staff and suppliers** include search, editing and CSV export. Supplier purchases track quantity, rate, amount paid and due independently of product stock. Staff entries are directory records. Creating a staff entry does not give that person access.
- **Settings** controls the shop name, contact details, default tax rate (initially 18%) and receipt footer. Invoices retain the business details and tax rate used at checkout. The workspace search shortcut is Ctrl+K or Cmd+K.

## Continuous camera scanning

Open **Billing → Scan** and show one label at a time. **Item added** confirms the product and its quantity on the bill. The camera stays open for the next product. Unknown codes and stock limits show a warning without changing the bill.

For another unit of the same product, tap **Add one more** or move the label out of view for a second before scanning again. **Undo** removes the latest addition. Tap **Done** to stop the camera and review the draft. Save the invoice to commit stock changes.

## Customer returns

Open **Invoices → Edit**. Reduce a quantity, remove a line or choose **Return all items**. Review the units going back into stock and the change in the tax-inclusive total. Choose **Reset edits** to undo the draft or **Save return & preview receipt** to commit.

A full return keeps the invoice number and customer, sets the current total to zero and marks the invoice **Returned**. A partial return leaves the remaining units on the bill. The receipt lists the returned items and each change in the bill total. Sales on the dashboard reflect the revised amount on the original sale date.

Only the change from the last saved quantities affects stock. Deleting a fully returned invoice does not add any more stock. A new invoice still needs a product. The refund amount assumes the previous total was paid. Settle any refund or extra charge separately.

## Product stickers

Save a new product with its selling price and MRP to open the label preview. Select **50 × 30 mm** or **60 × 40 mm**, enter 1–100 copies and choose **Print / Save PDF**. Each page is one sticker. Match the paper size, use 100% scale, no margins and no browser headers or footers. Start with a single test print.

- To reprint, open **Products → Label** on the product row. Older products prompt for MRP once. Confirm or change the suggested value before saving. Printing does not deduct stock.
- The sticker includes shop name, product name, SKU, MRP, expiry when available, a Code 128 barcode and a QR code. Long names or SKU captions are shortened to keep both codes intact.
- Both codes identify the same product in Billing. The app uses a compact barcode value first, then a compact SKU. If neither fits, it reserves a persistent numeric code in the workspace. The original identifiers still work. Changing a printed barcode or SKU may require replacing the physical stickers.
- Reprints use current product details. Editing MRP does not change the selling price or existing invoices.

## Thermal printing

Choose **Save & preview receipt** or open an existing invoice. Choose **58 mm** or **80 mm** and use **Print / Save PDF**. The app remembers the roll width on this browser and measures the wrapped receipt to set the page length. The QR contains the invoice number only.

| Paper | Content width |
| --- | --- |
| 58 mm | 48 mm |
| 80 mm | 72 mm |

For a physical printer, select the matching roll in the driver, 100% scale, no additional margins and no browser headers or footers. Check a test receipt before running a queue. Some drivers override custom page sizes. This uses the browser print dialog. There is no direct ESC/POS, cash drawer or cutter integration.

## Test locally

Install a Firebase CLI and Java 21 for the emulators. The emulator project uses synthetic accounts and local Firestore data. Use two terminals for interactive local testing.

```bash
# Terminal 1
firebase emulators:start --only auth,firestore --project demo-inventobill

# Terminal 2
VITE_EMULATORS=true npm run dev
```

Stop interactive emulators before running automated emulator tests.

```bash
npm run lint
npm test
npm run build
npm run test:rules
npm ci --prefix scripts
firebase emulators:exec --only auth,firestore --project demo-inventobill "node scripts/migration.emulator.mjs"
```

## Release checklist

1. Back up existing data. Check whether other applications depend on the project's current Firestore rules. The included rules deny access outside the listed workspace collections, including the old shared collections. Schedule the cutover with the frontend release.
2. Enable Email/Password in Firebase Authentication, configure authorized domains, and create the default Firestore database. Verify the Firebase web app configuration and CLI target refer to the same project. Keep all Admin SDK credentials outside the repository and frontend environment.
3. Test on an isolated Firebase project first. Publish the rules before accepting any real signups. Deploying a frontend alone does not publish the rules.

```bash
firebase deploy --only firestore:rules --project YOUR_PROJECT_ID
npm run build
# Optional for Firebase Hosting
firebase deploy --only hosting --project YOUR_PROJECT_ID
```

4. For another static host, serve `dist` with a fallback to `index.html`. A Vercel rewrite is included. Verify sign-up, reset email, sign-out and two separate accounts before importing records.
5. Review the migration below if there is an existing business. Verify counts, stock, invoice totals and supplier balances before resuming sales.

## Bringing over a previous single-store database

The old shared records have no reliable per-account ownership. No browser account can claim them. Use the optional Admin SDK helper **only if all old records belong to one verified owner**. Mixed ownership requires a reviewed split first. Freeze legacy writes, keep a backup, and confirm the target owner has finished first sign-in and has an empty workspace.

```bash
npm ci --prefix scripts
export GOOGLE_APPLICATION_CREDENTIALS=/secure/path/outside/repo.json
export TARGET_PROJECT=your-project-id
export TARGET_UID=verified-firebase-auth-uid
export TARGET_EMAIL=confirmed-owner@example.com
node scripts/migrate.mjs
# After verifying the dry run and ownership
node scripts/migrate.mjs --apply
```

The helper reads products, customers, staff, suppliers, nested supplies and bills. It creates a single transaction of up to 450 documents including SKU reservations. It leaves old collections intact and refuses a populated destination, conflicting codes, ambiguous product links or mismatched invoice totals. For larger stores, plan a separate staged migration. Reattach any old photos from trusted originals. Legacy download links are excluded and their existing Storage access must be reviewed separately. Reconcile stock against actual counts because the previous app deducted stock while drafting bills.

## Scope

Each authenticated UID has an independent namespace at `workspaces/{uid}`. The rules check that UID on every request. No shared admin bypass, paid subscriptions or multi-user business membership is configured. Owners control their own data. Business calculations run in the client and the rules enforce isolation. Owners can edit their own invoices. The workspace listens to all its collections and paginates the display locally. Check read costs and add server-side pagination and aggregates before onboarding large catalogues. Transactions require connectivity. This app records invoices and does not process payments.
