# Supabase Setup Guide

Follow these steps to connect **CampusCart** to a Supabase PostgreSQL project.

## 1. Create a Supabase Project
1. Open `https://supabase.com/dashboard` and select **New project**.
2. Name the project `CampusCart` and set a strong database password.
3. Choose **Southeast Asia (Singapore)** as the region for low latency in Malaysia.
4. Wait 1 to 2 minutes for provisioning to finish.

## 2. Run Database Migrations
Open **SQL Editor** -> **New query** in Supabase, then run each file from `supabase/migrations/` in order:

1. `001_initial_schema.sql`: Creates core tables (`profiles`, `stores`, `fee_settings`, `orders`, `order_items`, `receipts`), RLS policies, base RPCs, private Storage buckets (`shopper-qr`, `order-receipts`), and seed data.
2. `002_shopper_and_admin_rpcs.sql`: Adds shopper job listing, replacement approval, receipt recording, status transition, and payment confirmation RPCs plus `order-receipts` Storage policies.
3. `003_road_distance_and_coords.sql`: Adds store `lat`/`lng` columns and bounded OSRM road-distance support in `create_order_with_items`.
4. `004_colleges_table.sql`: Creates the admin-managed `colleges` table seeded with UTHM Parit Raja locations.
5. `005_store_images_bucket.sql`: Creates the public `store-images` bucket for admin-uploaded store photos (optional if using the 8 preset icons).
6. `006_notifications_and_messages.sql`: Adds `notifications` and `support_messages` tables with automatic database triggers.
7. `007_delivery_zones_scope.sql`: Replaces the generic off-campus entry with specific Parit Raja student housing zones and requires delivery address details (3 to 300 characters).
8. `008_offcampus_map_link.sql`: Adds `delivery_map_url` to `orders` and requires a valid Google Maps link (`https://...`) for off-campus requests.
9. `009_auto_complete_delivered.sql`: Adds `delivered_at`, `auto_complete_delivered_orders()` (3-hour auto-completion), late QR payment support, updated notification triggers, and optional `pg_cron` scheduling.
10. `010_uthm_email_only.sql`: Restricts new account registrations to `@student.uthm.edu.my` and `@uthm.edu.my` email domains while leaving existing accounts untouched.

## 3. Authentication Settings (for Testing)
1. Go to **Authentication** -> **Providers** -> **Email**.
2. For quick classroom testing, you can disable **Confirm email** so newly registered accounts can sign in immediately.
3. Leave it enabled if you want email verification active.

## 4. Configure `js/config.js`
1. Go to **Project Settings** -> **API** (or **API Keys**) in Supabase.
2. Copy the **Project URL** and **anon public** (or **publishable**) key into `js/config.js`:

```js
export const SUPABASE_URL = 'https://your-project-ref.supabase.co';
export const SUPABASE_ANON_KEY = 'your-publishable-or-anon-key';
```

> **Security note:** Never place a `service_role` or secret key in `js/config.js` or commit it to GitHub.

## 5. Promote an Admin Account
New student sign-ups always receive `role = 'customer'`. To grant admin access to a specific account, run this in **SQL Editor**:

```sql
update public.profiles
set role = 'admin'
where id = (select id from auth.users where email = 'admin@student.uthm.edu.my');
```

Replace the email with the target registered account, then refresh the site to reveal the **Admin** dashboard link (`admin.html`).

## 6. Run Locally and Test
From inside the `CampusCart` directory:

```bash
python3 -m http.server 8000
node tests/core.test.mjs
```

Open `http://localhost:8000` in your browser. Use two separate accounts (normal window and Incognito) to verify Row Level Security isolation between customers and shoppers.
