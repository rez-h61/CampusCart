-- CampusCart Migration 009: Auto-Complete Delivered Orders After 3 Hours
-- Safe to re-run: preserves all existing profiles, stores, colleges, orders, receipts, and QR uploads.

-- 1. Track exact delivery timestamp on orders
alter table public.orders
  add column if not exists delivered_at timestamptz;

update public.orders
set delivered_at = coalesce(updated_at, created_at, now())
where order_status = 'Delivered'
  and delivered_at is null;

-- 2. Trigger: automatically stamp delivered_at whenever an order transitions to Delivered
create or replace function public.set_order_delivered_at()
returns trigger
language plpgsql
as $$
begin
  if new.order_status = 'Delivered' and old.order_status is distinct from 'Delivered' then
    new.delivered_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_orders_set_delivered_at on public.orders;
create trigger trg_orders_set_delivered_at
  before update on public.orders
  for each row execute function public.set_order_delivered_at();

-- 3. Trusted RPC: auto-complete orders left in Delivered status for 3 hours or more
create or replace function public.auto_complete_delivered_orders()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  perform set_config('app.auto_completing', '1', true);

  update public.orders
  set order_status = 'Completed'
  where order_status = 'Delivered'
    and coalesce(delivered_at, updated_at) <= now() - interval '3 hours';

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.auto_complete_delivered_orders() from public;
grant execute on function public.auto_complete_delivered_orders() to authenticated;

-- 4. Allow customer to mark late QR transfer paid even after 3-hour auto-completion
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
    and order_status in ('Shopping', 'Delivering', 'Delivered', 'Completed')
    and payment_status = 'Unpaid';

  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'Payment can only be marked after the shopper records the actual item cost.';
  end if;
end;
$$;

revoke all on function public.customer_mark_paid(uuid) from public;
grant execute on function public.customer_mark_paid(uuid) to authenticated;

-- 5. Update order notifications for 3-hour auto-completion
create or replace function public.notify_order_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_link text := 'order-details.html?id=' || new.id::text;
  v_is_auto boolean := current_setting('app.auto_completing', true) = '1';
begin
  -- Shopper accepted order
  if old.shopper_id is null and new.shopper_id is not null then
    insert into public.notifications (user_id, title, body, link_url)
    values (
      new.customer_id,
      'Shopper accepted ' || new.order_code,
      'A student shopper has accepted your request and will start shopping soon.',
      v_link
    );
  end if;

  -- Order status updates
  if new.order_status is distinct from old.order_status then
    if new.order_status = 'Shopping' then
      insert into public.notifications (user_id, title, body, link_url)
      values (new.customer_id, 'Shopping started for ' || new.order_code, 'Your shopper is buying your requested items now.', v_link);
    elsif new.order_status = 'Delivering' then
      insert into public.notifications (user_id, title, body, link_url)
      values (new.customer_id, 'On the way: ' || new.order_code, 'Your shopper has started delivering your order to ' || new.delivery_college || '.', v_link);
    elsif new.order_status = 'Delivered' then
      insert into public.notifications (user_id, title, body, link_url)
      values (
        new.customer_id,
        'Order delivered: ' || new.order_code,
        'Check your items and click Order Received. If no action is taken, this order will auto-complete in 3 hours.',
        v_link
      );
    elsif new.order_status = 'Completed' then
      if v_is_auto then
        insert into public.notifications (user_id, title, body, link_url)
        values (
          new.customer_id,
          'Order auto-completed: ' || new.order_code,
          'Your order was automatically marked Completed 3 hours after delivery.',
          v_link
        );
        if new.shopper_id is not null then
          insert into public.notifications (user_id, title, body, link_url)
          values (
            new.shopper_id,
            'Order auto-completed: ' || new.order_code,
            'Order ' || new.order_code || ' was automatically marked Completed 3 hours after delivery.',
            v_link
          );
        end if;
      elsif new.shopper_id is not null then
        insert into public.notifications (user_id, title, body, link_url)
        values (new.shopper_id, 'Order completed: ' || new.order_code, 'The customer confirmed delivery for ' || new.order_code || '.', v_link);
      end if;
    elsif new.order_status = 'Cancelled' then
      if auth.uid() = new.customer_id and new.shopper_id is not null then
        insert into public.notifications (user_id, title, body, link_url)
        values (new.shopper_id, 'Order cancelled: ' || new.order_code, coalesce(new.cancel_reason, 'Cancelled by customer.'), v_link);
      elsif auth.uid() = new.shopper_id then
        insert into public.notifications (user_id, title, body, link_url)
        values (new.customer_id, 'Order cancelled: ' || new.order_code, coalesce(new.cancel_reason, 'Cancelled by shopper.'), v_link);
      end if;
    end if;
  end if;

  -- Actual item cost / receipt recorded
  if new.actual_item_cost is not null and new.actual_item_cost is distinct from old.actual_item_cost then
    insert into public.notifications (user_id, title, body, link_url)
    values (
      new.customer_id,
      'Receipt & total ready for ' || new.order_code,
      'Actual item cost recorded (RM ' || to_char(new.actual_item_cost, 'FM999990.00') || '). Open the order to view receipt and pay via QR.',
      v_link
    );
  end if;

  -- Payment status updates
  if new.payment_status is distinct from old.payment_status then
    if new.payment_status = 'CustomerMarkedPaid' and new.shopper_id is not null then
      insert into public.notifications (user_id, title, body, link_url)
      values (
        new.shopper_id,
        'Customer marked payment sent for ' || new.order_code,
        'Verify the transfer in your bank app and click Confirm Payment Received.',
        v_link
      );
    elsif new.payment_status = 'Paid' then
      insert into public.notifications (user_id, title, body, link_url)
      values (
        new.customer_id,
        'Payment confirmed for ' || new.order_code,
        'Your shopper confirmed receiving your QR payment.',
        v_link
      );
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_notify_order_changes on public.orders;
create trigger trg_notify_order_changes
  after update on public.orders
  for each row execute function public.notify_order_changes();

-- 6. Optional pg_cron schedule (runs silently if pg_cron is not enabled on this Supabase project)
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin
      perform cron.unschedule('campuscart-auto-complete-delivered');
    exception when others then
      null;
    end;
    perform cron.schedule(
      'campuscart-auto-complete-delivered',
      '*/15 * * * *',
      'select public.auto_complete_delivered_orders();'
    );
  end if;
exception when others then
  null;
end;
$$;
