-- CampusCart Migration 002: Shopper & Admin RPCs
-- Safe to re-run: preserves existing profiles, stores, orders, and QR uploads.

-- 1. List available Pending jobs for active shoppers (omits private phone & delivery_notes)
create or replace function public.list_available_jobs()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_is_shopper boolean;
  v_is_active boolean;
  v_jobs jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;

  select is_shopper, is_active
  into v_is_shopper, v_is_active
  from public.profiles
  where id = v_user_id;

  if v_is_active is not true or v_is_shopper is not true then
    raise exception 'Activate Shopper mode to browse available jobs.';
  end if;

  select coalesce(jsonb_agg(job_row order by job_row ->> 'created_at' desc), '[]'::jsonb)
  into v_jobs
  from (
    select jsonb_build_object(
      'id', o.id,
      'order_code', o.order_code,
      'delivery_college', o.delivery_college,
      'distance_km', o.distance_km,
      'shopping_fee', o.shopping_fee,
      'created_at', o.created_at,
      'store_name', s.name,
      'store_category', s.category,
      'items', coalesce((
        select jsonb_agg(jsonb_build_object(
          'item_name', oi.item_name,
          'quantity', oi.quantity,
          'unit', oi.unit,
          'brand_notes', oi.brand_notes,
          'unavailable_action', oi.unavailable_action
        ) order by oi.id)
        from public.order_items oi
        where oi.order_id = o.id
      ), '[]'::jsonb)
    ) as job_row
    from public.orders o
    join public.stores s on s.id = o.store_id
    where o.order_status = 'Pending'
      and o.shopper_id is null
      and o.customer_id <> v_user_id
  ) sub;

  return v_jobs;
end;
$$;

-- 2. Assigned shopper updates item availability / proposes replacement
create or replace function public.update_item_availability(
  p_item_id uuid,
  p_status text,
  p_replacement text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_rows int;
  v_clean_replacement text := nullif(trim(coalesce(p_replacement, '')), '');
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;

  if p_status not in ('pending', 'purchased', 'unavailable', 'replaced') then
    raise exception 'Invalid item availability status.';
  end if;

  update public.order_items oi
  set
    availability_status = p_status,
    replacement_suggestion = case
      when p_status = 'unavailable' then v_clean_replacement
      when p_status = 'purchased' then null
      else oi.replacement_suggestion
    end,
    replacement_approved = case
      when p_status = 'unavailable' and v_clean_replacement is not null then null
      when p_status = 'purchased' then null
      else oi.replacement_approved
    end
  from public.orders o
  where oi.id = p_item_id
    and oi.order_id = o.id
    and o.shopper_id = v_user_id
    and o.order_status in ('Accepted', 'Shopping');

  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'Cannot update this item. Check job assignment and order status.';
  end if;
end;
$$;

-- 3. Owning customer approves or rejects a shopper's replacement suggestion
create or replace function public.respond_to_replacement(
  p_item_id uuid,
  p_approved boolean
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

  update public.order_items oi
  set
    replacement_approved = p_approved,
    availability_status = case when p_approved then 'replaced' else 'unavailable' end
  from public.orders o
  where oi.id = p_item_id
    and oi.order_id = o.id
    and o.customer_id = v_user_id
    and o.order_status in ('Accepted', 'Shopping')
    and oi.replacement_suggestion is not null;

  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'No pending replacement found for this item.';
  end if;
end;
$$;

-- 4. Assigned shopper records actual item cost and receipt image OR no-receipt note
create or replace function public.record_purchase_and_receipt(
  p_order_id uuid,
  p_actual_item_cost numeric,
  p_storage_path text default null,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_path text := trim(coalesce(p_storage_path, ''));
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_rows int;
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;

  if p_actual_item_cost is null or p_actual_item_cost < 0 then
    raise exception 'Actual item cost must be zero or greater.';
  end if;

  if v_path = '' and v_note is null then
    raise exception 'Upload a receipt image or add a no-receipt explanation note.';
  end if;

  update public.orders
  set actual_item_cost = round(p_actual_item_cost, 2)
  where id = p_order_id
    and shopper_id = v_user_id
    and order_status in ('Accepted', 'Shopping', 'Delivering');

  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'Cannot record cost for this order.';
  end if;

  insert into public.receipts (order_id, uploaded_by, storage_path, note)
  values (p_order_id, v_user_id, v_path, v_note);
end;
$$;

-- 5. Strict shopper order status transitions
create or replace function public.update_order_status_shopper(
  p_order_id uuid,
  p_new_status text,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_order public.orders%rowtype;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  if v_user_id is null then
    raise exception 'Authentication required.';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id and shopper_id = v_user_id;

  if not found then
    raise exception 'Assigned order not found.';
  end if;

  if p_new_status = 'Shopping' and v_order.order_status = 'Accepted' then
    update public.orders set order_status = 'Shopping' where id = p_order_id;
  elsif p_new_status = 'Delivering' and v_order.order_status = 'Shopping' then
    if v_order.actual_item_cost is null then
      raise exception 'Record the actual item cost and receipt before starting delivery.';
    end if;
    update public.orders set order_status = 'Delivering' where id = p_order_id;
  elsif p_new_status = 'Delivered' and v_order.order_status = 'Delivering' then
    update public.orders set order_status = 'Delivered' where id = p_order_id;
  elsif p_new_status = 'Cancelled' and v_order.order_status in ('Accepted', 'Shopping') then
    if v_reason is null then
      raise exception 'Please provide a cancellation reason (e.g. store closed).';
    end if;
    update public.orders
    set order_status = 'Cancelled', cancel_reason = v_reason
    where id = p_order_id;
  else
    raise exception 'Invalid status transition from % to %.', v_order.order_status, p_new_status;
  end if;
end;
$$;

-- 6. Customer marks QR payment sent
create or replace function public.customer_mark_paid(p_order_id uuid)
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
  set payment_status = 'CustomerMarkedPaid'
  where id = p_order_id
    and customer_id = v_user_id
    and actual_item_cost is not null
    and order_status in ('Shopping', 'Delivering', 'Delivered')
    and payment_status = 'Unpaid';

  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'Payment can only be marked after the shopper records the actual item cost.';
  end if;
end;
$$;

-- 7. Assigned shopper confirms QR payment received in bank account
create or replace function public.shopper_confirm_payment(p_order_id uuid)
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
  set payment_status = 'Paid'
  where id = p_order_id
    and shopper_id = v_user_id
    and actual_item_cost is not null
    and payment_status in ('Unpaid', 'CustomerMarkedPaid');

  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'Cannot confirm payment for this order yet.';
  end if;
end;
$$;

-- 8. Customer confirms order received (completes order)
create or replace function public.customer_confirm_received(p_order_id uuid)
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
  set order_status = 'Completed'
  where id = p_order_id
    and customer_id = v_user_id
    and order_status = 'Delivered';

  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'You can confirm receipt only after the shopper marks the order Delivered.';
  end if;
end;
$$;

-- Grant execute strictly to authenticated users
revoke all on function public.list_available_jobs() from public;
grant execute on function public.list_available_jobs() to authenticated;

revoke all on function public.update_item_availability(uuid, text, text) from public;
grant execute on function public.update_item_availability(uuid, text, text) to authenticated;

revoke all on function public.respond_to_replacement(uuid, boolean) from public;
grant execute on function public.respond_to_replacement(uuid, boolean) to authenticated;

revoke all on function public.record_purchase_and_receipt(uuid, numeric, text, text) from public;
grant execute on function public.record_purchase_and_receipt(uuid, numeric, text, text) to authenticated;

revoke all on function public.update_order_status_shopper(uuid, text, text) from public;
grant execute on function public.update_order_status_shopper(uuid, text, text) to authenticated;

revoke all on function public.customer_mark_paid(uuid) from public;
grant execute on function public.customer_mark_paid(uuid) to authenticated;

revoke all on function public.shopper_confirm_payment(uuid) from public;
grant execute on function public.shopper_confirm_payment(uuid) to authenticated;

revoke all on function public.customer_confirm_received(uuid) from public;
grant execute on function public.customer_confirm_received(uuid) to authenticated;

-- 9. Storage RLS for private order-receipts bucket
drop policy if exists "order_receipts_insert_own" on storage.objects;
create policy "order_receipts_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'order-receipts'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "order_receipts_update_own" on storage.objects;
create policy "order_receipts_update_own"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'order-receipts'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "order_receipts_delete_own" on storage.objects;
create policy "order_receipts_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'order-receipts'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "order_receipts_select_related" on storage.objects;
create policy "order_receipts_select_related"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'order-receipts'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
      or exists (
        select 1
        from public.receipts r
        join public.orders o on o.id = r.order_id
        where r.storage_path = storage.objects.name
          and o.customer_id = auth.uid()
      )
    )
  );
