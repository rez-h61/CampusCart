-- CampusCart Migration 006: In-App Notifications & Support Messages
-- Safe to re-run: preserves all existing profiles, stores, colleges, orders, receipts, and QR uploads.

-- 1. Notifications table
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  body text not null,
  link_url text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_user_unread_created
  on public.notifications (user_id, is_read, created_at desc);

alter table public.notifications enable row level security;

drop policy if exists "notifications_select_own_or_admin" on public.notifications;
create policy "notifications_select_own_or_admin"
  on public.notifications for select
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "notifications_update_own_read" on public.notifications;
create policy "notifications_update_own_read"
  on public.notifications for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- 2. Support messages table (Contact & Help form saved directly in Supabase)
create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  sender_name text not null check (char_length(trim(sender_name)) between 1 and 100),
  sender_email text not null check (char_length(trim(sender_email)) between 3 and 160),
  topic text not null check (char_length(trim(topic)) between 1 and 60),
  message text not null check (char_length(trim(message)) between 5 and 1000),
  status text not null default 'Open' check (status in ('Open', 'Resolved')),
  admin_reply text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_support_messages_created
  on public.support_messages (created_at desc);

alter table public.support_messages enable row level security;

drop policy if exists "support_messages_insert_public" on public.support_messages;
create policy "support_messages_insert_public"
  on public.support_messages for insert
  to anon, authenticated
  with check (
    (user_id is null or user_id = auth.uid())
    and status = 'Open'
    and admin_reply is null
  );

drop policy if exists "support_messages_select_own_or_admin" on public.support_messages;
create policy "support_messages_select_own_or_admin"
  on public.support_messages for select
  using (
    (auth.uid() is not null and user_id = auth.uid())
    or public.is_admin()
  );

drop policy if exists "support_messages_update_admin" on public.support_messages;
create policy "support_messages_update_admin"
  on public.support_messages for update
  using (public.is_admin())
  with check (public.is_admin());

-- Keep support_messages.updated_at fresh
drop trigger if exists trg_support_messages_updated_at on public.support_messages;
create trigger trg_support_messages_updated_at
  before update on public.support_messages
  for each row execute function public.set_updated_at();

-- 3. Trigger: order status, cost, and payment notifications
create or replace function public.notify_order_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_link text := 'order-details.html?id=' || new.id::text;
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
      values (new.customer_id, 'Order delivered: ' || new.order_code, 'Check your items and click Order Received to complete the order.', v_link);
    elsif new.order_status = 'Completed' and new.shopper_id is not null then
      insert into public.notifications (user_id, title, body, link_url)
      values (new.shopper_id, 'Order completed: ' || new.order_code, 'The customer confirmed delivery for ' || new.order_code || '.', v_link);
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

-- 4. Trigger: item replacement suggestions & customer responses
create or replace function public.notify_item_replacement()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_link text;
begin
  select * into v_order from public.orders where id = new.order_id;
  if not found then
    return new;
  end if;
  v_link := 'order-details.html?id=' || v_order.id::text;

  if new.replacement_suggestion is not null
     and new.replacement_suggestion is distinct from old.replacement_suggestion then
    insert into public.notifications (user_id, title, body, link_url)
    values (
      v_order.customer_id,
      'Replacement suggested for ' || v_order.order_code,
      new.item_name || ' -> ' || new.replacement_suggestion || '. Please approve or reject.',
      v_link
    );
  end if;

  if old.replacement_approved is null
     and new.replacement_approved is not null
     and v_order.shopper_id is not null then
    insert into public.notifications (user_id, title, body, link_url)
    values (
      v_order.shopper_id,
      case when new.replacement_approved then 'Replacement approved: ' else 'Replacement rejected: ' end || v_order.order_code,
      new.item_name || case when new.replacement_approved then ' replacement approved by customer.' else ' was rejected; please skip this item.' end,
      v_link
    );
  end if;

  return new;
end;
$$;

drop trigger if exists trg_notify_item_replacement on public.order_items;
create trigger trg_notify_item_replacement
  after update on public.order_items
  for each row execute function public.notify_item_replacement();

-- 5. Trigger: admin reply / resolution on support messages
create or replace function public.notify_support_reply()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.user_id is not null and (
    new.admin_reply is distinct from old.admin_reply
    or (new.status = 'Resolved' and old.status <> 'Resolved')
  ) then
    insert into public.notifications (user_id, title, body, link_url)
    values (
      new.user_id,
      'Admin updated your inquiry: ' || new.topic,
      coalesce(nullif(trim(coalesce(new.admin_reply, '')), ''), 'Your support message was marked Resolved.'),
      'contact.html'
    );
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_support_reply on public.support_messages;
create trigger trg_notify_support_reply
  after update on public.support_messages
  for each row execute function public.notify_support_reply();
