# CampusCart: A Student Personal Shopper System

9-page web application built with plain HTML, CSS, JavaScript (ES modules), and Supabase (PostgreSQL, Auth, Storage).

## Pages (9 Distinct HTML Pages)

1. `index.html`: Homepage with college selector, quick request starter, category hints, preferred stores list, and live Shopping Fee estimate.
2. `register.html`: Student account registration (every new account starts as a Customer).
3. `login.html`: Sign in with safe relative redirect support.
4. `create-order.html`: Quantity-first shopping request form with dynamic item rows and server-side fee calculation via Supabase RPC.
5. `orders.html`: Customer order list (Loading, Empty, Error states, Pending order cancellation) plus Account & Instant Shopper Mode setup (1 bank name + 1 QR code upload).
6. `shopper-jobs.html`: Available Pending jobs board for active shoppers (omits private customer phone/notes until accepted, atomic `accept_order_atomic`).
7. `my-jobs.html`: Shopper's assigned jobs and confirmed earnings summary (strictly `Completed` + `Paid` jobs).
8. `order-details.html`: Shared detail page for Customer, Shopper, and Admin showing 6-step progress tracker, item availability / replacement approval, actual cost & receipt upload (or no-receipt note), private Shopper QR payment flow, payment confirmation, and order completion.
9. `admin.html`: Admin dashboard (Fee Settings, full Store CRUD, User Activate/Deactivate, and recent Orders monitor).

## Database Migrations

Run in Supabase SQL Editor in order:
1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_shopper_and_admin_rpcs.sql`

Step-by-step setup and Admin promotion instructions live in `docs/SUPABASE_SETUP.md`.

## Run Locally

```bash
cd CampusCart
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

## Run Self-Check Tests

```bash
node tests/core.test.mjs
```
