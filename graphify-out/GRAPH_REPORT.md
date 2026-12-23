# Graph Report - CampusCart Project  (2026-12-23)

## Corpus Check
- Corpus is ~9,581 words - fits in a single context window. You may not need a graph.

## Summary
- 86 nodes · 235 edges · 7 communities (6 shown, 1 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Core Helpers & Tests
- Student Auth Pages
- Homepage & Store Config
- Database Schema & RPCs
- Orders & Shopper Setup
- Homepage & Store Config

## God Nodes (most connected - your core abstractions)
1. `isSupabaseConfigured()` - 17 edges
2. `escapeHtml()` - 15 edges
3. `initNav()` - 14 edges
4. `init()` - 12 edges
5. `getSupabase()` - 11 edges
6. `init()` - 10 edges
7. `init()` - 9 edges
8. `formatRM()` - 8 edges
9. `loadOrders()` - 8 edges
10. `requireAuth()` - 8 edges

## Surprising Connections (you probably didn't know these)
- `init()` --calls--> `isSupabaseConfigured()`  [EXTRACTED]
  js/pages/create-order.js → js/config.js
- `init()` --calls--> `isSupabaseConfigured()`  [EXTRACTED]
  js/pages/home.js → js/config.js
- `init()` --calls--> `isSupabaseConfigured()`  [EXTRACTED]
  js/pages/orders.js → js/config.js
- `updateFeeEstimate()` --calls--> `calculateShoppingFee()`  [EXTRACTED]
  js/pages/home.js → js/core.js
- `updateFeeEstimate()` --calls--> `formatRM()`  [EXTRACTED]
  js/pages/home.js → js/core.js

## Import Cycles
- None detected.

## Communities (7 total, 1 thin omitted)

### Community 0 - "Core Helpers & Tests"
Cohesion: 0.17
Nodes (18): ALLOWED_NEXT_PAGES, ALLOWED_QR_TYPES, ALLOWED_UNAVAILABLE_ACTIONS, calculateShoppingFee(), formatRM(), roundMoney(), validateOrderPayload(), validateQrFile() (+10 more)

### Community 1 - "Student Auth Pages"
Cohesion: 0.29
Nodes (13): COLLEGES, isSupabaseConfigured(), sanitizeNextPage(), initNav(), init(), showError(), init(), showFeedback() (+5 more)

### Community 2 - "Homepage & Store Config"
Cohesion: 0.18
Nodes (6): FALLBACK_FEE_SETTINGS, FALLBACK_STORES, ITEM_UNITS, MALAYSIAN_BANKS, SUPABASE_ANON_KEY, SUPABASE_URL

### Community 3 - "Database Schema & RPCs"
Cohesion: 0.29
Nodes (10): storage:order-receipts, rpc:accept_order_atomic(), rpc:cancel_pending_order(), rpc:create_order_with_items(), public.fee_settings, public.order_items, public.orders, public.profiles (+2 more)

### Community 4 - "Orders & Shopper Setup"
Cohesion: 0.39
Nodes (8): init(), loadOrders(), orderBadgeClass(), paymentBadgeClass(), renderAccount(), showInlineFeedback(), getCurrentProfile(), storage:shopper-qr

### Community 6 - "Homepage & Store Config"
Cohesion: 0.50
Nodes (7): escapeHtml(), feeSettings, init(), populateColleges(), renderStores(), stores, updateFeeEstimate()

## Knowledge Gaps
- **2 isolated node(s):** `storage:shopper-qr`, `storage:order-receipts`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 19 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `escapeHtml()` connect `Homepage & Store Config` to `Core Helpers & Tests`, `Student Auth Pages`, `Orders & Shopper Setup`?**
  _High betweenness centrality (0.076) - this node is a cross-community bridge._
- **What connects `storage:shopper-qr`, `storage:order-receipts` to the rest of the system?**
  _2 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Why does `public.profiles` connect `Database Schema & RPCs` to `Student Auth Pages`, `Orders & Shopper Setup`, `Order Creation Flow`?**
  _High betweenness centrality (0.055) - this node is a cross-community bridge._
- **Why does `isSupabaseConfigured()` connect `Student Auth Pages` to `Core Helpers & Tests`, `Homepage & Store Config`, `Orders & Shopper Setup`, `Homepage & Store Config`?**
  _High betweenness centrality (0.044) - this node is a cross-community bridge._