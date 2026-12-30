# CampusCart: A Student Personal Shopper System

13-page installable PWA web application built with plain HTML, CSS, JavaScript (ES modules), OSRM + Leaflet routing, and Supabase (PostgreSQL, Auth, Storage).

## Pages (13 Distinct HTML Pages)

1. `index.html`: Homepage with Warm Cream & Campus Crimson split hero, 4 category photo cards, preferred stores list, OSRM road-distance + Leaflet route preview card, and 4 clickable "How CampusCart works" step cards.
2. `register.html`: Student account registration (every new account starts as a Customer).
3. `login.html`: Sign in with safe relative redirect support.
4. `create-order.html`: Quantity-first shopping request form with dynamic item rows, required delivery address details, mandatory Google Maps link for off-campus zones, OSRM road-distance route preview, and server-side fee calculation via Supabase RPC.
5. `orders.html`: Customer order list (Loading, Empty, Error states, View Details, Pending order cancellation, and automatic 3-hour completion check for delivered orders).
6. `account.html`: Student profile editing and instant Personal Shopper Mode setup (1 bank name + 1 QR code upload).
7. `shopper-jobs.html`: Available Pending jobs board for active shoppers (hides private customer phone, notes, and off-campus map links until accepted; atomic `accept_order_atomic`).
8. `my-jobs.html`: Shopper's assigned jobs and confirmed earnings summary (strictly `Completed` + `Paid` jobs).
9. `order-details.html`: Shared detail page for Customer, Shopper, and Admin showing 6-step progress tracker, two-stop Google Maps navigation for shoppers, item availability / replacement approval, actual cost & receipt upload (or no-receipt note), private Shopper QR payment flow, payment confirmation, and order completion.
10. `admin.html`: Admin dashboard (Fee Settings, full Store CRUD, full College CRUD, User Activate/Deactivate, Orders monitor, and Messages inbox with reply/resolve controls).
11. `about.html`: Service model overview, user roles, and academic project information.
12. `contact.html`: In-app contact form for customers and shoppers saving directly to Supabase (`support_messages`), signed-in student inquiry history with admin replies, and policy FAQs (hidden from admin accounts).
13. `notifications.html`: In-app notification inbox with unread badge in header, Mark Read / Mark All Read, fed automatically by PostgreSQL triggers.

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
5. `supabase/migrations/005_store_images_bucket.sql`
6. `supabase/migrations/006_notifications_and_messages.sql`
7. `supabase/migrations/007_delivery_zones_scope.sql`
8. `supabase/migrations/008_offcampus_map_link.sql`
9. `supabase/migrations/009_auto_complete_delivered.sql`
10. `supabase/migrations/010_uthm_email_only.sql`

Step-by-step setup and Admin promotion instructions live in `docs/SUPABASE_SETUP.md`.

## Run Locally & Test

```bash
cd CampusCart
python3 -m http.server 8000
node tests/core.test.mjs
```
