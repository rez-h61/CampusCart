-- CampusCart Milestone 1 Initial Schema
-- Safe to re-run: uses IF NOT EXISTS / CREATE OR REPLACE / ON CONFLICT DO NOTHING where appropriate.

create extension if not exists pgcrypto;

create sequence if not exists public.order_code_seq start with 101 increment by 1;

-- 1. Profiles (linked 1:1 with Supabase Auth users)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  phone text,
  default_college text,
  role text not null default 'customer' check (role in ('customer', 'admin')),
  is_shopper boolean not null default false,
  shopper_bank_name text,
  shopper_qr_path text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2. Stores (managed by Admin; sample_distance_km is explicitly illustrative)
create table if not exists public.stores (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  category text not null,
  address text not null,
  sample_distance_km numeric(5, 2) not null check (sample_distance_km >= 0),
  image_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 3. Fee Settings (single row id = 1, future orders only)
create table if not exists public.fee_settings (
  id int primary key default 1 check (id = 1),
  base_fee numeric(6, 2) not null default 4.00 check (base_fee >= 0),
  rate_per_km numeric(6, 2) not null default 0.80 check (rate_per_km >= 0),
  updated_at timestamptz not null default now()
);

-- 4. Orders (snapshots preserve fee rates and distance agreed at submission)
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_code text unique not null,
  customer_id uuid not null references public.profiles (id),
  shopper_id uuid references public.profiles (id),
  store_id uuid not null references public.stores (id),
  delivery_college text not null,
  delivery_notes text,
  distance_km numeric(5, 2) not null check (distance_km >= 0),
  base_fee_snapshot numeric(6, 2) not null check (base_fee_snapshot >= 0),
  rate_per_km_snapshot numeric(6, 2) not null check (rate_per_km_snapshot >= 0),
  shopping_fee numeric(6, 2) not null check (shopping_fee >= 0),
  actual_item_cost numeric(8, 2) check (actual_item_cost is null or actual_item_cost >= 0),
  order_status text not null default 'Pending' check (
    order_status in ('Pending', 'Accepted', 'Shopping', 'Delivering', 'Delivered', 'Completed', 'Cancelled')
  ),
  payment_status text not null default 'Unpaid' check (
    payment_status in ('Unpaid', 'CustomerMarkedPaid', 'Paid')
  ),
  cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. Order Items (quantity-first shopping list)
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  item_name text not null check (char_length(trim(item_name)) between 1 and 120),
  quantity numeric(8, 2) not null check (quantity > 0),
  unit text not null default 'unit' check (char_length(trim(unit)) between 1 and 30),
  brand_notes text check (brand_notes is null or char_length(brand_notes) <= 240),
  unavailable_action text not null default 'ask_replacement' check (
    unavailable_action in ('skip', 'ask_replacement')
  ),
  availability_status text not null default 'pending' check (
    availability_status in ('pending', 'purchased', 'unavailable', 'replaced')
  ),
  replacement_suggestion text,
  replacement_approved boolean,
  actual_cost numeric(8, 2) check (actual_cost is null or actual_cost >= 0)
);

-- 6. Receipts (uploaded evidence linked to private Storage bucket)
create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  uploaded_by uuid not null references public.profiles (id),
  storage_path text not null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_orders_customer_created on public.orders (customer_id, created_at desc);
create index if not exists idx_orders_status_shopper on public.orders (order_status, shopper_id);
create index if not exists idx_order_items_order_id on public.order_items (order_id);
create index if not exists idx_receipts_order_id on public.receipts (order_id);

-- Helper: trusted admin check
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
      and is_active = true
  );
$$;

-- Trigger: auto-create customer profile on auth signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, phone, default_college, role, is_shopper, is_active)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    nullif(trim(new.raw_user_meta_data ->> 'phone'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'default_college'), ''),
    'customer',
    false,
    true
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Trigger: prevent non-admins from escalating role or reactivating accounts
create or replace function public.protect_profile_privileged_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.role is distinct from old.role then
      raise exception 'Only admins can change account role.';
    end if;
    if new.is_active is distinct from old.is_active then
      raise exception 'Only admins can change account active status.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_privileged_fields on public.profiles;
create trigger trg_protect_profile_privileged_fields
  before update on public.profiles
  for each row execute function public.protect_profile_privileged_fields();

-- Trigger: keep orders.updated_at fresh
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_orders_updated_at on public.orders;
create trigger trg_orders_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

-- Trusted RPC: create order with server-calculated shopping fee
create or replace function public.create_order_with_items(
  p_store_id uuid,
  p_delivery_college text,
  p_delivery_notes text,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_active boolean;
  v_store public.stores%rowtype;
  v_fees public.fee_settings%rowtype;
  v_shopping_fee numeric(6, 2);
  v_order_id uuid;
  v_order_code text;
  v_item jsonb;
  v_item_name text;
  v_qty numeric(8, 2);
  v_unit text;
  v_notes text;
  v_action text;
  v_count int := 0;
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;

  select is_active into v_active from public.profiles where id = v_user_id;
  if v_active is not true then
    raise exception 'Your account is not active.';
  end if;

  if nullif(trim(coalesce(p_delivery_college, '')), '') is null then
    raise exception 'Delivery college is required.';
  end if;

  select * into v_store
  from public.stores
  where id = p_store_id and is_active = true;
  if not found then
    raise exception 'Selected store is unavailable.';
  end if;

  select * into v_fees from public.fee_settings where id = 1;
  if not found then
    raise exception 'Fee settings are not configured.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one item to your shopping list.';
  end if;

  v_shopping_fee := round(v_fees.base_fee + (v_store.sample_distance_km * v_fees.rate_per_km), 2);
  v_order_code := 'CC-' || nextval('public.order_code_seq')::text;

  insert into public.orders (
    order_code,
    customer_id,
    store_id,
    delivery_college,
    delivery_notes,
    distance_km,
    base_fee_snapshot,
    rate_per_km_snapshot,
    shopping_fee,
    order_status,
    payment_status
  )
  values (
    v_order_code,
    v_user_id,
    v_store.id,
    trim(p_delivery_college),
    nullif(trim(coalesce(p_delivery_notes, '')), ''),
    v_store.sample_distance_km,
    v_fees.base_fee,
    v_fees.rate_per_km,
    v_shopping_fee,
    'Pending',
    'Unpaid'
  )
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_item_name := trim(coalesce(v_item ->> 'item_name', ''));
    if char_length(v_item_name) < 1 or char_length(v_item_name) > 120 then
      raise exception 'Each item name must be between 1 and 120 characters.';
    end if;

    begin
      v_qty := (v_item ->> 'quantity')::numeric(8, 2);
    exception when others then
      raise exception 'Item quantity must be a valid number.';
    end;

    if v_qty is null or v_qty <= 0 then
      raise exception 'Item quantity must be greater than zero.';
    end if;

    v_unit := coalesce(nullif(trim(v_item ->> 'unit'), ''), 'unit');
    v_notes := nullif(trim(coalesce(v_item ->> 'brand_notes', '')), '');
    v_action := coalesce(nullif(trim(v_item ->> 'unavailable_action'), ''), 'ask_replacement');

    if v_action not in ('skip', 'ask_replacement') then
      raise exception 'Invalid unavailable-item action.';
    end if;

    insert into public.order_items (
      order_id,
      item_name,
      quantity,
      unit,
      brand_notes,
      unavailable_action
    )
    values (
      v_order_id,
      v_item_name,
      v_qty,
      v_unit,
      v_notes,
      v_action
    );

    v_count := v_count + 1;
  end loop;

  if v_count = 0 then
    raise exception 'Add at least one item to your shopping list.';
  end if;

  return jsonb_build_object(
    'id', v_order_id,
    'order_code', v_order_code,
    'shopping_fee', v_shopping_fee
  );
end;
$$;

-- Trusted RPC: customer cancels own Pending order
create or replace function public.cancel_pending_order(
  p_order_id uuid,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_rows int;
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;

  update public.orders
  set
    order_status = 'Cancelled',
    cancel_reason = coalesce(nullif(trim(coalesce(p_reason, '')), ''), 'Cancelled by customer before shopper acceptance')
  where id = p_order_id
    and customer_id = v_user_id
    and order_status = 'Pending';

  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'Only your own Pending orders can be cancelled.';
  end if;
end;
$$;

-- Trusted RPC: atomic shopper acceptance (ready for Milestone 2 jobs board)
create or replace function public.accept_order_atomic(
  p_order_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_is_shopper boolean;
  v_is_active boolean;
  v_rows int;
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;

  select is_shopper, is_active
  into v_is_shopper, v_is_active
  from public.profiles
  where id = v_user_id;

  if v_is_active is not true or v_is_shopper is not true then
    raise exception 'Activate Shopper mode before accepting jobs.';
  end if;

  update public.orders
  set
    shopper_id = v_user_id,
    order_status = 'Accepted'
  where id = p_order_id
    and order_status = 'Pending'
    and shopper_id is null
    and customer_id <> v_user_id;

  get diagnostics v_rows = row_count;
  return v_rows = 1;
end;
$$;

revoke all on function public.create_order_with_items(uuid, text, text, jsonb) from public;
grant execute on function public.create_order_with_items(uuid, text, text, jsonb) to authenticated;

revoke all on function public.cancel_pending_order(uuid, text) from public;
grant execute on function public.cancel_pending_order(uuid, text) to authenticated;

revoke all on function public.accept_order_atomic(uuid) from public;
grant execute on function public.accept_order_atomic(uuid) to authenticated;

-- Row Level Security
alter table public.profiles enable row level security;
alter table public.stores enable row level security;
alter table public.fee_settings enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.receipts enable row level security;

-- profiles policies
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  using (
    id = auth.uid()
    or public.is_admin()
    or exists (
      select 1 from public.orders o
      where (o.customer_id = auth.uid() and o.shopper_id = profiles.id)
         or (o.shopper_id = auth.uid() and o.customer_id = profiles.id)
    )
  );

drop policy if exists "profiles_update_own_or_admin" on public.profiles;
create policy "profiles_update_own_or_admin"
  on public.profiles for update
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- stores policies (public read for active preview; admin writes)
drop policy if exists "stores_select_active_or_admin" on public.stores;
create policy "stores_select_active_or_admin"
  on public.stores for select
  using (is_active = true or public.is_admin());

drop policy if exists "stores_admin_write" on public.stores;
create policy "stores_admin_write"
  on public.stores for all
  using (public.is_admin())
  with check (public.is_admin());

-- fee_settings policies (public read for estimate; admin writes)
drop policy if exists "fee_settings_select_all" on public.fee_settings;
create policy "fee_settings_select_all"
  on public.fee_settings for select
  using (true);

drop policy if exists "fee_settings_admin_write" on public.fee_settings;
create policy "fee_settings_admin_write"
  on public.fee_settings for all
  using (public.is_admin())
  with check (public.is_admin());

-- orders policies (insert/cancel/accept happen via trusted RPCs above)
drop policy if exists "orders_select_related" on public.orders;
create policy "orders_select_related"
  on public.orders for select
  using (
    customer_id = auth.uid()
    or shopper_id = auth.uid()
    or public.is_admin()
  );

drop policy if exists "orders_admin_update" on public.orders;
create policy "orders_admin_update"
  on public.orders for update
  using (public.is_admin())
  with check (public.is_admin());

-- order_items policies
drop policy if exists "order_items_select_related" on public.order_items;
create policy "order_items_select_related"
  on public.order_items for select
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id
        and (o.customer_id = auth.uid() or o.shopper_id = auth.uid() or public.is_admin())
    )
  );

drop policy if exists "order_items_customer_update_pending" on public.order_items;
create policy "order_items_customer_update_pending"
  on public.order_items for update
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id
        and (
          (o.customer_id = auth.uid() and o.order_status = 'Pending')
          or o.shopper_id = auth.uid()
          or public.is_admin()
        )
    )
  )
  with check (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id
        and (
          (o.customer_id = auth.uid() and o.order_status = 'Pending')
          or o.shopper_id = auth.uid()
          or public.is_admin()
        )
    )
  );

drop policy if exists "order_items_customer_delete_pending" on public.order_items;
create policy "order_items_customer_delete_pending"
  on public.order_items for delete
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id
        and ((o.customer_id = auth.uid() and o.order_status = 'Pending') or public.is_admin())
    )
  );

-- receipts policies
drop policy if exists "receipts_select_related" on public.receipts;
create policy "receipts_select_related"
  on public.receipts for select
  using (
    exists (
      select 1 from public.orders o
      where o.id = receipts.order_id
        and (o.customer_id = auth.uid() or o.shopper_id = auth.uid() or public.is_admin())
    )
  );

drop policy if exists "receipts_insert_shopper_or_admin" on public.receipts;
create policy "receipts_insert_shopper_or_admin"
  on public.receipts for insert
  with check (
    uploaded_by = auth.uid()
    and exists (
      select 1 from public.orders o
      where o.id = receipts.order_id
        and (o.shopper_id = auth.uid() or public.is_admin())
    )
  );

-- Private Storage buckets (max 2MB, images only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('shopper-qr', 'shopper-qr', false, 2097152, array['image/png', 'image/jpeg', 'image/webp']),
  ('order-receipts', 'order-receipts', false, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

-- Storage RLS for shopper-qr: owner manages own folder; assigned customer or admin can read
drop policy if exists "shopper_qr_insert_own" on storage.objects;
create policy "shopper_qr_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'shopper-qr'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "shopper_qr_update_own" on storage.objects;
create policy "shopper_qr_update_own"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'shopper-qr'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "shopper_qr_delete_own" on storage.objects;
create policy "shopper_qr_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'shopper-qr'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "shopper_qr_select_own_or_assigned" on storage.objects;
create policy "shopper_qr_select_own_or_assigned"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'shopper-qr'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
      or exists (
        select 1 from public.orders o
        where o.customer_id = auth.uid()
          and o.shopper_id::text = (storage.foldername(name))[1]
      )
    )
  );

-- Seed default fee settings (illustrative prototype values only)
insert into public.fee_settings (id, base_fee, rate_per_km)
values (1, 4.00, 0.80)
on conflict (id) do nothing;

-- Seed 4 sample stores (distances are clearly labeled sample road distances)
insert into public.stores (name, category, address, sample_distance_km, image_url, is_active)
values
  ('Mini Mart Siswa', 'Campus Store', 'Jalan Universiti, Parit Raja', 2.40, 'assets/images/store-minimart.svg', true),
  ('99 Speedmart', 'Off-Campus Grocery', 'Taman Universiti, Parit Raja', 5.00, 'assets/images/store-speedmart.svg', true),
  ('Campus Stationery', 'Student Center', 'Student Activity Centre, UTHM', 1.20, 'assets/images/store-stationery.svg', true),
  ('Koperasi UTHM', 'Campus Co-op', 'Blok G, UTHM Parit Raja', 1.50, 'assets/images/store-koperasi.svg', true)
on conflict (name) do nothing;
