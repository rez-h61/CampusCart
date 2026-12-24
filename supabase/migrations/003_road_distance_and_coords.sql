-- CampusCart Milestone 4: Store Coordinates & Bounded Road-Distance RPC
-- Safe to re-run: preserves all existing profiles, orders, receipts, and QR uploads.

alter table public.stores
  add column if not exists lat numeric(9, 6),
  add column if not exists lng numeric(9, 6);

-- Approximate UTHM Parit Raja campus and nearby coordinates
update public.stores set lat = 1.858600, lng = 103.084600 where name = 'Mini Mart Siswa' and (lat is null or lng is null);
update public.stores set lat = 1.864800, lng = 103.073500 where name = '99 Speedmart' and (lat is null or lng is null);
update public.stores set lat = 1.856200, lng = 103.086100 where name = 'Campus Stationery' and (lat is null or lng is null);
update public.stores set lat = 1.859900, lng = 103.085300 where name = 'Koperasi UTHM' and (lat is null or lng is null);

-- Replace 4-arg overload cleanly so RPC resolution is unambiguous
drop function if exists public.create_order_with_items(uuid, text, text, jsonb);

create or replace function public.create_order_with_items(
  p_store_id uuid,
  p_delivery_college text,
  p_delivery_notes text,
  p_items jsonb,
  p_distance_km numeric default null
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
  v_distance_km numeric(5, 2);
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

  -- shortcut: trusts bounded OSRM road km (0.1..30 km) from client; move OSRM fetch into a Supabase Edge Function for commercial production
  if p_distance_km is not null and p_distance_km >= 0.10 and p_distance_km <= 30.00 then
    v_distance_km := round(p_distance_km, 2);
  else
    v_distance_km := v_store.sample_distance_km;
  end if;

  v_shopping_fee := round(v_fees.base_fee + (v_distance_km * v_fees.rate_per_km), 2);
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
    v_distance_km,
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
    'distance_km', v_distance_km,
    'shopping_fee', v_shopping_fee
  );
end;
$$;

revoke all on function public.create_order_with_items(uuid, text, text, jsonb, numeric) from public;
grant execute on function public.create_order_with_items(uuid, text, text, jsonb, numeric) to authenticated;
