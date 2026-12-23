# CampusCart: A Student Personal Shopper System

Milestone 1 web application built with plain HTML, CSS, JavaScript (ES modules), and Supabase (PostgreSQL, Auth, Storage).

## What Is Included in Milestone 1

- `index.html`: Homepage with college selector, quick request starter, category hints, preferred stores list, and live Shopping Fee estimate.
- `register.html`: Student account registration (every new account starts as a Customer).
- `login.html`: Sign in with safe relative redirect support.
- `create-order.html`: Quantity-first shopping request form with dynamic item rows and server-side fee calculation via Supabase RPC.
- `orders.html`: Customer order list (Loading, Empty, Error states, Pending order cancellation) plus Account & Instant Shopper Mode setup (1 bank name + 1 QR code upload).
- `supabase/migrations/001_initial_schema.sql`: Complete schema (6 related tables), RLS policies, trusted RPCs, private Storage buckets, and sample seed data.
- `docs/SUPABASE_SETUP.md`: Step-by-step Supabase setup guide in simple Malay.

## Run Locally

Because the app uses ES modules, open it through a local HTTP server instead of double-clicking `index.html`:

```bash
cd "CampusCart Project"
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

Without Supabase keys in `js/config.js`, `index.html` runs with clearly labeled sample stores and sample fee rates so you can preview the layout. Authentication, order submission, and QR uploads require connecting your Supabase project first (see `docs/SUPABASE_SETUP.md`).

## Run Self-Check Tests

```bash
node tests/core.test.mjs
```

## Planned Next (Milestone 2)

- Shopper available jobs board (`accept_order_atomic` RPC is already included in the SQL migration).
- Shopper purchase cost entry, receipt upload (`order-receipts` bucket is already configured), payment confirmation, and delivery tracking.
- Admin dashboard for users, stores, and fee settings.
- Basic PWA manifest and service worker for phone install.
