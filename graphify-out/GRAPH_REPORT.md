# Graph Report - CampusCart  (2026-12-24)

## Corpus Check
- Corpus is ~19,605 words - fits in a single context window. You may not need a graph.

## Summary
- 163 nodes · 432 edges · 9 communities
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 3 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- PWA & Navigation Shell
- Order Details, Receipts & QR
- Routing, Map & Fee Estimate
- PWA & Navigation Shell
- Shopper Jobs & Earnings
- Admin Dashboard & CRUD
- Homepage, Photos & Stores
- Homepage, Photos & Stores
- Core Helpers & Tests

## God Nodes (most connected - your core abstractions)
1. `escapeHtml()` - 29 edges
2. `isSupabaseConfigured()` - 25 edges
3. `initNav()` - 24 edges
4. `formatRM()` - 16 edges
5. `getCurrentProfile()` - 16 edges
6. `requireAuth()` - 16 edges
7. `public.orders` - 14 edges
8. `init()` - 12 edges
9. `getSupabase()` - 11 edges
10. `init()` - 10 edges

## Surprising Connections (you probably didn't know these)
- `rpc:list_available_jobs()` --reads--> `public.orders`  [EXTRACTED]
  supabase/migrations/002_shopper_and_admin_rpcs.sql → supabase/migrations/001_initial_schema.sql
- `init()` --calls--> `isSupabaseConfigured()`  [EXTRACTED]
  js/pages/admin.js → js/config.js
- `init()` --calls--> `isSupabaseConfigured()`  [EXTRACTED]
  js/pages/create-order.js → js/config.js
- `init()` --calls--> `isSupabaseConfigured()`  [EXTRACTED]
  js/pages/home.js → js/config.js
- `init()` --calls--> `isSupabaseConfigured()`  [EXTRACTED]
  js/pages/my-jobs.js → js/config.js

## Import Cycles
- None detected.

## Communities (9 total, 0 thin omitted)

### Community 0 - "PWA & Navigation Shell"
Cohesion: 0.13
Nodes (17): COLLEGES, FALLBACK_FEE_SETTINGS, FALLBACK_STORES, isSupabaseConfigured(), SUPABASE_ANON_KEY, SUPABASE_URL, sanitizeNextPage(), initNav() (+9 more)

### Community 1 - "Order Details, Receipts & QR"
Cohesion: 0.12
Nodes (26): getOrderStepIndex(), validateReceiptInput(), bindOrderActions(), fetchSignedImage(), init(), itemStatusBadge(), loadOrder(), orderBadgeClass() (+18 more)

### Community 2 - "Routing, Map & Fee Estimate"
Cohesion: 0.15
Nodes (21): Leaflet + OSM Tiles, OSRM Driving API, COLLEGE_COORDS, STORE_FALLBACK_COORDS, updateSummary(), feeSettings, init(), populateColleges() (+13 more)

### Community 3 - "PWA & Navigation Shell"
Cohesion: 0.11
Nodes (9): background_color, description, display, icons, name, scope, short_name, start_url (+1 more)

### Community 4 - "Shopper Jobs & Earnings"
Cohesion: 0.24
Nodes (10): formatRM(), init(), paymentBadgeClass(), statusBadgeClass(), init(), loadJobs(), showFeedback(), requireAuth() (+2 more)

### Community 5 - "Admin Dashboard & CRUD"
Cohesion: 0.32
Nodes (11): escapeHtml(), allStores, init(), refreshData(), renderOrdersTable(), renderStoresTable(), renderUsersTable(), resetStoreForm() (+3 more)

### Community 6 - "Homepage, Photos & Stores"
Cohesion: 0.27
Nodes (9): ITEM_UNITS, validateOrderPayload(), addItemRow(), collectItems(), feeSettings, init(), refreshRowLabels(), showFeedback() (+1 more)

### Community 7 - "Homepage, Photos & Stores"
Cohesion: 0.31
Nodes (9): MALAYSIAN_BANKS, validateQrFile(), init(), loadOrders(), orderBadgeClass(), paymentBadgeClass(), renderAccount(), showInlineFeedback() (+1 more)

### Community 8 - "Core Helpers & Tests"
Cohesion: 0.27
Nodes (9): ALLOWED_NEXT_PAGES, ALLOWED_QR_TYPES, ALLOWED_UNAVAILABLE_ACTIONS, calculateShopperEarnings(), calculateShoppingFee(), ORDER_STEPS, roundMoney(), fee24 (+1 more)

## Knowledge Gaps
- **4 isolated node(s):** `public.fee_settings`, `storage:order-receipts`, `OSRM Driving API`, `Leaflet + OSM Tiles`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 50 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `escapeHtml()` connect `Admin Dashboard & CRUD` to `PWA & Navigation Shell`, `Order Details, Receipts & QR`, `Routing, Map & Fee Estimate`, `Shopper Jobs & Earnings`, `Homepage, Photos & Stores`, `Homepage, Photos & Stores`, `Core Helpers & Tests`?**
  _High betweenness centrality (0.134) - this node is a cross-community bridge._
- **What connects `public.fee_settings`, `storage:order-receipts`, `OSRM Driving API` to the rest of the system?**
  _4 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `PWA & Navigation Shell` be split into smaller, more focused modules?**
  _Cohesion score 0.12878787878787878 - nodes in this community are weakly interconnected._
- **Why does `initNav()` connect `PWA & Navigation Shell` to `Order Details, Receipts & QR`, `Routing, Map & Fee Estimate`, `Shopper Jobs & Earnings`, `Admin Dashboard & CRUD`, `Homepage, Photos & Stores`, `Homepage, Photos & Stores`?**
  _High betweenness centrality (0.058) - this node is a cross-community bridge._
- **Should `Order Details, Receipts & QR` be split into smaller, more focused modules?**
  _Cohesion score 0.1164021164021164 - nodes in this community are weakly interconnected._
- **Why does `isSupabaseConfigured()` connect `PWA & Navigation Shell` to `Order Details, Receipts & QR`, `Routing, Map & Fee Estimate`, `Shopper Jobs & Earnings`, `Admin Dashboard & CRUD`, `Homepage, Photos & Stores`, `Homepage, Photos & Stores`?**
  _High betweenness centrality (0.056) - this node is a cross-community bridge._
- **Should `Routing, Map & Fee Estimate` be split into smaller, more focused modules?**
  _Cohesion score 0.14624505928853754 - nodes in this community are weakly interconnected._