# CampusCart: A Student Personal Shopper System

9-page installable PWA web application built with plain HTML, CSS, JavaScript (ES modules), OSRM + Leaflet routing, and Supabase (PostgreSQL, Auth, Storage).

## Pages (9 Distinct HTML Pages)

1. `index.html`: Homepage with Warm Cream & Campus Crimson split hero, 4 real category photo cards, preferred stores list, live OSRM road-distance + Leaflet route preview card, and interactive animated 4-step walkthrough with Play/Pause.
2. `register.html`: Student account registration (every new account starts as a Customer).
3. `login.html`: Sign in with safe relative redirect support.
4. `create-order.html`: Quantity-first shopping request form with dynamic item rows, live OSRM road-distance route preview, and server-side fee calculation via Supabase RPC.
5. `orders.html`: Customer order list (Loading, Empty, Error states, Pending order cancellation) plus Account & Instant Shopper Mode setup (1 bank name + 1 QR code upload).
6. `shopper-jobs.html`: Available Pending jobs board for active shoppers (omits private customer phone/notes until accepted, atomic `accept_order_atomic`).
7. `my-jobs.html`: Shopper's assigned jobs and confirmed earnings summary (strictly `Completed` + `Paid` jobs).
8. `order-details.html`: Shared detail page for Customer, Shopper, and Admin showing 6-step progress tracker, item availability / replacement approval, actual cost & receipt upload (or no-receipt note), private Shopper QR payment flow, payment confirmation, and order completion.
9. `admin.html`: Admin dashboard (Fee Settings, full Store CRUD, User Activate/Deactivate, and recent Orders monitor).

## PWA & Multimedia

- `manifest.json`, `sw.js`, `assets/images/icon-192.png`, `assets/images/icon-512.png`: Basic installable PWA shell without stale API caching.
- `assets/images/hero-campus.jpg` and 4 category photos (`cat-*.jpg`): Compressed daylight campus & essentials photos.
- `js/routing.js`: Real OSRM driving-distance lookup with lazy-loaded Leaflet + OpenStreetMap mini route map.

## Database Migrations

Run in Supabase SQL Editor in order:
1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_shopper_and_admin_rpcs.sql`
3. `supabase/migrations/003_road_distance_and_coords.sql`
4. `supabase/migrations/004_colleges_table.sql`

Step-by-step setup and Admin promotion instructions live in `docs/SUPABASE_SETUP.md`.

## Run Locally & Test

```bash
cd CampusCart
python3 -m http.server 8000
node tests/core.test.mjs
```
