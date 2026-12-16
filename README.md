# Easy Way — Operations, Delivery & Accounts

An internal hyperlocal shopping, dispatch, delivery staff execution, and double-entry accounting workspace built with React, TypeScript, Vite, Tailwind CSS, Zustand, and IndexedDB persistence.

---

## 1. Quick Start

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

Run automated unit & domain tests:

```bash
npm test
```

---

## 2. Fresh Workspace & Data Reset

- **Fresh Startup:** The application launches with an empty operational workspace (zero test orders, zero test customers, zero test merchants, zero test staff, and zero transactions), with a pre-configured double-entry Chart of Accounts and default operational zones.
- **Getting Started:**
  1. Add partner merchants in **Directory → Merchants**.
  2. Add customers and delivery zones in **Directory → Customers**.
  3. Add delivery staff in **Directory → Staff**.
  4. Optionally post an Opening Balance voucher in **Finance → Accounts**.
  5. Create and dispatch orders from **Orders → New order**.
- **Data Reset Options:** Available in both the **Top Bar (`Reset Data`)** and **Settings → Data Management & Reset**:
  - **Clear Transactions Only:** Removes orders, trips, receipts, vouchers, and activity logs while keeping your Customers, Merchants, Staff, and Settings.
  - **Reset All Data (Fresh Workspace):** Clears all records from IndexedDB and restores factory defaults.

---

## 3. Architecture & Modules

- **Admin / Office Workspace (`#/admin`):** Overview control center, manual WhatsApp/phone order intake, multi-merchant splitting, WhatsApp message previews, route-aware dispatch & batching, tracking token management, directories (Merchants, Customers, Staff), double-entry accounting (Chart of Accounts, Voucher Register, General Ledger, Day/Cash/Bank Books, Trial Balance, P&L, Balance Sheet), Reconciliation, Reports, Audit Log, and Settings.
- **Delivery Staff Mobile Web (`#/staff`):** Mobile-first `Today`, `Trips`, `Cash`, and `Profile` views with availability toggle, pickup/drop checklists, merchant bill & funding source recording, delay reporting, delivery acknowledgement, and personal cash custody tracking.
- **Public Read-Only Tracking (`#/track/:token`):** Privacy-safe status page showing only reference number, current status, estimated delivery window, progress timeline, last updated timestamp, and support contact.

---

## 4. Deployment & Persistence Notes

- `vite.config.ts` uses `base: './'` and `HashRouter` (`#/admin`, `#/staff`, `#/track/:token`) for static/GitHub Pages hosting.
- Local persistence uses browser IndexedDB (`BroadcastChannel` sync across same-origin tabs). Multi-device real-time sync, server authentication, and database-level audit guarantees require a backend such as Supabase/PostgreSQL.
