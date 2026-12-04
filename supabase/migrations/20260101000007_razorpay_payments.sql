-- Phase E: Razorpay (TEST mode) payment integration.
--
-- Extends the existing public.payments table (migration 01) instead of creating
-- a duplicate, and adds two new tables:
--   razorpay_orders         one Razorpay order per internal order (idempotency)
--   payment_webhook_events  one row per processed webhook event id (replay guard)
--
-- Order status is NOT redefined. A captured payment moves an order from the
-- existing 'pending' status to the existing 'confirmed' status, atomically, under
-- the same orders row lock that cancel_order_and_restore_stock (migration 06)
-- takes. Stock is reserved at order creation (06) and is never touched here, so
-- it cannot be deducted twice. A payment that arrives for an already-cancelled
-- order is recorded as captured with requires_refund = true; the order is NOT
-- reactivated (its stock was already restored).
--
-- All payment-writing functions are executable by service_role ONLY. Customers
-- can never mark anything paid through the Data API.
-- Idempotent: safe to run twice. Do not run against production until reviewed.

-- ---------------------------------------------------------------------------
-- 1. razorpay_orders
-- ---------------------------------------------------------------------------
create table if not exists public.razorpay_orders (
  id               uuid primary key default gen_random_uuid(),
  order_id         uuid not null unique references public.orders(id) on delete restrict,
  user_id          uuid not null references public.profiles(id) on delete restrict,
  razorpay_order_id text not null unique
                   check (razorpay_order_id ~ '^order_[A-Za-z0-9]{6,40}$'),
  receipt          text not null check (char_length(receipt) between 1 and 40),
  amount_paise     bigint not null check (amount_paise between 100 and 50000000),
  currency         text not null default 'INR' check (currency = 'INR'),
  status           text not null default 'created' check (status in ('created', 'paid')),
  idempotency_ref  text not null unique,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

drop trigger if exists razorpay_orders_updated on public.razorpay_orders;
create trigger razorpay_orders_updated before update on public.razorpay_orders
  for each row execute function public.set_updated_at();

create index if not exists razorpay_orders_user_idx on public.razorpay_orders(user_id);

alter table public.razorpay_orders enable row level security;

drop policy if exists razorpay_orders_select on public.razorpay_orders;
create policy razorpay_orders_select on public.razorpay_orders
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- ---------------------------------------------------------------------------
-- 2. payments: link to a Razorpay order, owner, exact paise, verification state
-- ---------------------------------------------------------------------------
alter table public.payments
  add column if not exists user_id uuid references public.profiles(id) on delete restrict,
  add column if not exists razorpay_order_id text references public.razorpay_orders(razorpay_order_id) on delete restrict,
  add column if not exists amount_paise bigint check (amount_paise is null or amount_paise > 0),
  add column if not exists signature_verified_at timestamptz,
  add column if not exists webhook_verified_at timestamptz,
  add column if not exists requires_refund boolean not null default false,
  add column if not exists failure_code text check (failure_code is null or char_length(failure_code) <= 100),
  add column if not exists last_event_id text;

create index if not exists payments_razorpay_order_idx on public.payments(razorpay_order_id);
create index if not exists payments_user_idx on public.payments(user_id);
create index if not exists payments_refund_idx on public.payments(requires_refund) where requires_refund;

alter table public.payments drop constraint if exists payments_razorpay_payment_id_format;
alter table public.payments add constraint payments_razorpay_payment_id_format
  check (provider <> 'razorpay' or provider_payment_id is null
         or provider_payment_id ~ '^pay_[A-Za-z0-9]{6,40}$');

-- ---------------------------------------------------------------------------
-- 3. payment_webhook_events (service role only; no client policies)
-- ---------------------------------------------------------------------------
create table if not exists public.payment_webhook_events (
  id                  uuid primary key default gen_random_uuid(),
  event_id            text not null unique check (char_length(event_id) between 1 and 100),
  event_type          text not null check (char_length(event_type) <= 100),
  razorpay_order_id   text,
  razorpay_payment_id text,
  payload_sha256      text not null check (payload_sha256 ~ '^[0-9a-f]{64}$'),
  outcome             text not null default 'processing',
  event_created_at    timestamptz,
  received_at         timestamptz not null default now(),
  processed_at        timestamptz
);

alter table public.payment_webhook_events enable row level security;
-- Intentionally no policies: only the service role (which bypasses RLS) reads or writes.

-- ---------------------------------------------------------------------------
-- 4. Privileges
-- ---------------------------------------------------------------------------
grant select on public.razorpay_orders to authenticated;
grant all on public.razorpay_orders to service_role;
grant all on public.payment_webhook_events to service_role;
revoke all on public.payment_webhook_events from anon, authenticated;
revoke all on public.razorpay_orders from anon;
-- payments: customers keep SELECT only (migration 04); nothing is granted for writes.

-- ---------------------------------------------------------------------------
-- 5. Internal state machine (not callable through the API)
-- ---------------------------------------------------------------------------
create or replace function public._rzp_apply_payment(
  p_razorpay_order_id text,
  p_payment_id        text,
  p_amount_paise      bigint,
  p_currency          text,
  p_status            text,   -- 'authorized' | 'captured' | 'failed'
  p_failure_code      text,
  p_source            text,   -- 'checkout' | 'webhook'
  p_event_id          text,
  p_expected_user_id  uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ro      record;
  v_order   record;
  v_pay     record;
  v_new     text;
  v_outcome text;
  v_refund  boolean;
begin
  if p_status not in ('authorized', 'captured', 'failed') then
    return jsonb_build_object('outcome', 'ignored_unknown_status');
  end if;
  if p_source not in ('checkout', 'webhook') then
    raise exception 'invalid source';
  end if;
  if p_payment_id is null or p_payment_id !~ '^pay_[A-Za-z0-9]{6,40}$' then
    return jsonb_build_object('outcome', 'rejected_malformed_payment_id');
  end if;

  select id, order_id, user_id, status, amount_paise, currency
    into v_ro
    from public.razorpay_orders
   where razorpay_order_id = p_razorpay_order_id;
  if not found then
    return jsonb_build_object('outcome', 'unknown_order');
  end if;

  -- Lock order of acquisition matches cancel_order_and_restore_stock: orders first.
  select id, status, user_id
    into v_order
    from public.orders
   where id = v_ro.order_id
     for update;

  select id, order_id, user_id, status, amount_paise, currency
    into v_ro
    from public.razorpay_orders
   where razorpay_order_id = p_razorpay_order_id
     for update;

  if p_expected_user_id is not null and v_ro.user_id is distinct from p_expected_user_id then
    return jsonb_build_object('outcome', 'rejected_owner_mismatch');
  end if;

  if p_currency is distinct from v_ro.currency or p_amount_paise is distinct from v_ro.amount_paise then
    return jsonb_build_object('outcome', 'rejected_amount_mismatch');
  end if;

  select * into v_pay
    from public.payments
   where provider = 'razorpay' and provider_payment_id = p_payment_id
     for update;

  if found then
    if v_pay.razorpay_order_id is distinct from p_razorpay_order_id then
      return jsonb_build_object('outcome', 'rejected_wrong_order');
    end if;
  else
    insert into public.payments (
      order_id, user_id, provider, provider_payment_id, razorpay_order_id,
      amount_inr, amount_paise, currency, status
    ) values (
      v_ro.order_id, v_ro.user_id, 'razorpay', p_payment_id, p_razorpay_order_id,
      p_amount_paise / 100.0, p_amount_paise, v_ro.currency, 'created'
    )
    returning * into v_pay;
  end if;

  v_new := v_pay.status;
  v_outcome := 'noop';
  v_refund := v_pay.requires_refund;

  if p_status = 'authorized' then
    if v_pay.status = 'created' then
      v_new := 'authorized';
      v_outcome := 'authorized';
    else
      v_outcome := 'ignored_out_of_order';
    end if;

  elsif p_status = 'failed' then
    if v_pay.status in ('created', 'authorized') then
      v_new := 'failed';
      v_outcome := 'failed';
    elsif v_pay.status = 'failed' then
      v_outcome := 'duplicate';
    else
      v_outcome := 'ignored_out_of_order';   -- never downgrade captured/refunded
    end if;

  else -- captured
    if v_pay.status = 'captured' then
      v_outcome := 'duplicate';
    elsif v_pay.status in ('created', 'authorized') then
      v_new := 'captured';
      if v_order.status = 'pending' and v_ro.status = 'created' then
        update public.orders set status = 'confirmed' where id = v_order.id;
        update public.razorpay_orders set status = 'paid' where id = v_ro.id;
        v_outcome := 'paid';
      elsif v_order.status = 'cancelled' then
        v_refund := true;
        v_outcome := 'captured_order_cancelled';
      elsif v_ro.status = 'paid' then
        v_refund := true;
        v_outcome := 'captured_duplicate_payment';
      else
        -- Order already progressed (e.g. confirmed by an admin) and not yet marked paid.
        update public.razorpay_orders set status = 'paid' where id = v_ro.id;
        v_outcome := 'paid_order_already_progressed';
      end if;
    else
      v_outcome := 'ignored_out_of_order';   -- failed/refunded never become captured
    end if;
  end if;

  update public.payments
     set status = v_new,
         requires_refund = v_refund,
         failure_code = case when v_new = 'failed'
                             then left(nullif(btrim(coalesce(p_failure_code, '')), ''), 100)
                             else failure_code end,
         signature_verified_at = case when p_source = 'checkout'
                                      then coalesce(signature_verified_at, now())
                                      else signature_verified_at end,
         webhook_verified_at = case when p_source = 'webhook'
                                    then coalesce(webhook_verified_at, now())
                                    else webhook_verified_at end,
         last_event_id = coalesce(p_event_id, last_event_id)
   where id = v_pay.id;

  return jsonb_build_object(
    'outcome', v_outcome,
    'order_id', v_ro.order_id,
    'payment_status', v_new,
    'requires_refund', v_refund,
    'order_status', (select status from public.orders where id = v_ro.order_id)
  );
end;
$$;

revoke all on function public._rzp_apply_payment(text, text, bigint, text, text, text, text, text, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. Service-role entry points
-- ---------------------------------------------------------------------------

-- Registers (or returns) the single Razorpay order for an internal order.
create or replace function public.register_razorpay_order(
  p_order_id          uuid,
  p_user_id           uuid,
  p_razorpay_order_id text,
  p_receipt           text,
  p_amount_paise      bigint,
  p_currency          text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order record;
  v_ro    record;
begin
  select id, user_id, status, subtotal_inr
    into v_order
    from public.orders
   where id = p_order_id
     for update;
  if not found then
    raise exception 'Order not found';
  end if;
  if v_order.user_id is distinct from p_user_id then
    raise exception 'Order does not belong to this customer';
  end if;
  if v_order.status <> 'pending' then
    raise exception 'Only pending orders can be paid';
  end if;
  if v_order.subtotal_inr is null
     or round(v_order.subtotal_inr * 100) <> p_amount_paise then
    raise exception 'Amount does not match the order total';
  end if;
  if p_currency is distinct from 'INR' then
    raise exception 'Unsupported currency';
  end if;

  select * into v_ro from public.razorpay_orders where order_id = p_order_id;
  if found then
    if v_ro.amount_paise <> p_amount_paise then
      raise exception 'Existing Razorpay order has a different amount';
    end if;
    return jsonb_build_object(
      'razorpay_order_id', v_ro.razorpay_order_id,
      'amount_paise', v_ro.amount_paise,
      'existing', true
    );
  end if;

  insert into public.razorpay_orders (
    order_id, user_id, razorpay_order_id, receipt, amount_paise, currency, idempotency_ref
  ) values (
    p_order_id, p_user_id, p_razorpay_order_id, p_receipt, p_amount_paise, p_currency,
    'rzp-order:' || p_order_id::text
  );

  return jsonb_build_object(
    'razorpay_order_id', p_razorpay_order_id,
    'amount_paise', p_amount_paise,
    'existing', false
  );
end;
$$;

-- Applies a server-verified checkout result (signature already verified by the app).
create or replace function public.apply_razorpay_payment(
  p_razorpay_order_id text,
  p_payment_id        text,
  p_amount_paise      bigint,
  p_currency          text,
  p_status            text,
  p_expected_user_id  uuid
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select public._rzp_apply_payment(
    p_razorpay_order_id, p_payment_id, p_amount_paise, p_currency,
    p_status, null, 'checkout', null, p_expected_user_id
  );
$$;

-- Records one webhook event exactly once and applies it in the same transaction.
-- If applying raises, the event row rolls back too, so Razorpay's retry reprocesses it.
create or replace function public.process_razorpay_webhook(
  p_event_id          text,
  p_event_type        text,
  p_payload_sha256    text,
  p_event_created_at  timestamptz,
  p_razorpay_order_id text,
  p_payment_id        text,
  p_amount_paise      bigint,
  p_currency          text,
  p_status            text,
  p_failure_code      text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inserted uuid;
  v_result   jsonb;
begin
  insert into public.payment_webhook_events (
    event_id, event_type, razorpay_order_id, razorpay_payment_id, payload_sha256, event_created_at
  ) values (
    p_event_id, p_event_type, p_razorpay_order_id, p_payment_id, p_payload_sha256, p_event_created_at
  )
  on conflict (event_id) do nothing
  returning id into v_inserted;

  if v_inserted is null then
    return jsonb_build_object('outcome', 'duplicate_event');
  end if;

  v_result := public._rzp_apply_payment(
    p_razorpay_order_id, p_payment_id, p_amount_paise, p_currency,
    p_status, p_failure_code, 'webhook', p_event_id, null
  );

  update public.payment_webhook_events
     set outcome = v_result->>'outcome', processed_at = now()
   where id = v_inserted;

  return v_result;
end;
$$;

revoke all on function public.register_razorpay_order(uuid, uuid, text, text, bigint, text) from public, anon, authenticated;
revoke all on function public.apply_razorpay_payment(text, text, bigint, text, text, uuid) from public, anon, authenticated;
revoke all on function public.process_razorpay_webhook(text, text, text, timestamptz, text, text, bigint, text, text, text) from public, anon, authenticated;

grant execute on function public.register_razorpay_order(uuid, uuid, text, text, bigint, text) to service_role;
grant execute on function public.apply_razorpay_payment(text, text, bigint, text, text, uuid) to service_role;
grant execute on function public.process_razorpay_webhook(text, text, text, timestamptz, text, text, bigint, text, text, text) to service_role;
