# Graph Report - CampusCart  (2026-12-24)

## Corpus Check
- Corpus is ~17,118 words - fits in a single context window. You may not need a graph.

## Summary
- 129 nodes · 382 edges · 7 communities
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 3 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Order Details, Receipts & QR
- Student Auth Pages
- Core Helpers & Tests
- Admin Dashboard & CRUD
- Order Details, Receipts & QR
- Shopper Jobs & Earnings
- Admin Dashboard & CRUD

## God Nodes (most connected - your core abstractions)
1. `escapeHtml()` - 27 edges
2. `isSupabaseConfigured()` - 25 edges
3. `initNav()` - 23 edges
4. `formatRM()` - 16 edges
5. `getCurrentProfile()` - 16 edges
6. `requireAuth()` - 16 edges
7. `public.orders` - 14 edges
8. `init()` - 12 edges
9. `getSupabase()` - 11 edges
10. `init()` - 10 edges

## Surprising Connections (you probably didn't know these)
- `init()` --calls--> `isSupabaseConfigured()`  [EXTRACTED]
  js/pages/admin.js → js/config.js
- `init()` --calls--> `isSupabaseConfigured()`  [EXTRACTED]
  js/pages/create-order.js → js/config.js
- `init()` --calls--> `isSupabaseConfigured()`  [EXTRACTED]
  js/pages/my-jobs.js → js/config.js
- `init()` --calls--> `isSupabaseConfigured()`  [EXTRACTED]
  js/pages/order-details.js → js/config.js
- `init()` --calls--> `isSupabaseConfigured()`  [EXTRACTED]
  js/pages/orders.js → js/config.js

## Import Cycles
- None detected.

## Communities (7 total, 0 thin omitted)

### Community 0 - "Order Details, Receipts & QR"
Cohesion: 0.11
Nodes (27): getOrderStepIndex(), validateReceiptInput(), bindOrderActions(), fetchSignedImage(), init(), itemStatusBadge(), loadOrder(), orderBadgeClass() (+19 more)

### Community 1 - "Student Auth Pages"
Cohesion: 0.18
Nodes (17): isSupabaseConfigured(), sanitizeNextPage(), initNav(), feeSettings, init(), populateColleges(), renderStores(), stores (+9 more)

### Community 2 - "Core Helpers & Tests"
Cohesion: 0.15
Nodes (18): ITEM_UNITS, ALLOWED_NEXT_PAGES, ALLOWED_QR_TYPES, ALLOWED_UNAVAILABLE_ACTIONS, calculateShoppingFee(), ORDER_STEPS, roundMoney(), validateOrderPayload() (+10 more)

### Community 3 - "Admin Dashboard & CRUD"
Cohesion: 0.17
Nodes (6): COLLEGES, FALLBACK_FEE_SETTINGS, FALLBACK_STORES, MALAYSIAN_BANKS, SUPABASE_ANON_KEY, SUPABASE_URL

### Community 4 - "Order Details, Receipts & QR"
Cohesion: 0.23
Nodes (8): validateQrFile(), init(), loadOrders(), orderBadgeClass(), paymentBadgeClass(), renderAccount(), showInlineFeedback(), storage:shopper-qr

### Community 5 - "Shopper Jobs & Earnings"
Cohesion: 0.36
Nodes (10): calculateShopperEarnings(), formatRM(), init(), paymentBadgeClass(), statusBadgeClass(), init(), loadJobs(), showFeedback() (+2 more)

### Community 6 - "Admin Dashboard & CRUD"
Cohesion: 0.36
Nodes (11): escapeHtml(), allStores, init(), refreshData(), renderOrdersTable(), renderStoresTable(), renderUsersTable(), resetStoreForm() (+3 more)

## Knowledge Gaps
- **2 isolated node(s):** `public.fee_settings`, `storage:order-receipts`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 23 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `escapeHtml()` connect `Admin Dashboard & CRUD` to `Order Details, Receipts & QR`, `Student Auth Pages`, `Core Helpers & Tests`, `Order Details, Receipts & QR`, `Shopper Jobs & Earnings`?**
  _High betweenness centrality (0.128) - this node is a cross-community bridge._
- **What connects `public.fee_settings`, `storage:order-receipts` to the rest of the system?**
  _2 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Order Details, Receipts & QR` be split into smaller, more focused modules?**
  _Cohesion score 0.11375661375661375 - nodes in this community are weakly interconnected._
- **Why does `isSupabaseConfigured()` connect `Student Auth Pages` to `Order Details, Receipts & QR`, `Core Helpers & Tests`, `Admin Dashboard & CRUD`, `Order Details, Receipts & QR`, `Shopper Jobs & Earnings`, `Admin Dashboard & CRUD`?**
  _High betweenness centrality (0.060) - this node is a cross-community bridge._
- **Should `Core Helpers & Tests` be split into smaller, more focused modules?**
  _Cohesion score 0.1471861471861472 - nodes in this community are weakly interconnected._
- **Why does `initNav()` connect `Student Auth Pages` to `Order Details, Receipts & QR`, `Core Helpers & Tests`, `Order Details, Receipts & QR`, `Shopper Jobs & Earnings`, `Admin Dashboard & CRUD`?**
  _High betweenness centrality (0.054) - this node is a cross-community bridge._