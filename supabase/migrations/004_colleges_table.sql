-- CampusCart Milestone 5: Admin-managed Residential Colleges / Delivery Locations
-- Safe to re-run: preserves all existing profiles, stores, orders, receipts, and QR uploads.

create table if not exists public.colleges (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(trim(name)) between 1 and 120),
  lat numeric(9, 6),
  lng numeric(9, 6),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.colleges enable row level security;

drop policy if exists "colleges_select_active_or_admin" on public.colleges;
create policy "colleges_select_active_or_admin"
  on public.colleges for select
  using (is_active = true or public.is_admin());

drop policy if exists "colleges_admin_write" on public.colleges;
create policy "colleges_admin_write"
  on public.colleges for all
  using (public.is_admin())
  with check (public.is_admin());

-- Seed the 6 existing UTHM Parit Raja colleges with approximate coordinates
insert into public.colleges (name, lat, lng, is_active)
values
  ('Kolej Kediaman Tun Dr. Ismail', 1.862400, 103.090100, true),
  ('Kolej Kediaman Tun Fatimah', 1.863600, 103.088800, true),
  ('Kolej Kediaman Tun Syed Nasir', 1.861500, 103.092400, true),
  ('Kolej Kediaman Perwira', 1.868500, 103.081500, true),
  ('Kolej Kediaman Bestari', 1.866200, 103.077200, true),
  ('Off-Campus (Parit Raja)', 1.865500, 103.074800, true)
on conflict (name) do nothing;
