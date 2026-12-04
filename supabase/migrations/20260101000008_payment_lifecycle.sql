-- Phase E hardening: refund tracking, cancel-after-payment flagging, safe expiry of
-- unpaid orders. Depends on 06 (create_customer_order / cancel_order_and_restore_stock)
-- and 07 (razorpay_orders / payments columns). Idempotent: safe to run twice.
-- NOT applied to any remote database. Nothing here schedules anything.

-- ---------------------------------------------------------------------------
-- 1. Refund tracking on payments (manual workflow; nothing here issues a refund)
-- ---------------------------------------------------------------------------
alter table public.payments
  add column if not exists refund_status text not null default 'none'
    check (refund_status in ('none', 'required', 'initiated', 'completed')),
  add column if not exists refund_reference text
    check (refund_reference is null or char_length(refund_reference) between 1 and 100),
  add column if not exists refund_updated_by uuid references public.profiles(id) on delete set null,
  add column if not exists refund_updated_at timestamptz;

create unique index if not exists payments_refund_reference_uidx
  on public.payments (refund_reference) where refund_reference is not null;

-- Existing flagged rows (from migration 07) become 'required'.
update public.payments set refund_status = 'required'
 where requires_refund and refund_status = 'none';

-- Keep requires_refund monotonic and keep refund_status consistent with it.
create or replace function public._payments_refund_sync()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.requires_refund := old.requires_refund or new.requires_refund;
  end if;
  if new.requires_refund and new.refund_status = 'none' then
    new.refund_status := 'required';
  end if;
  return new;
end;
$$;

drop trigger if exists payments_refund_sync on public.payments;
create trigger payments_refund_sync
  before insert or update on public.payments
  for each row execute function public._payments_refund_sync();

-- ---------------------------------------------------------------------------
-- 2. Any cancellation of an order that has a captured payment flags a refund.
--    Covers the admin status dropdown on paid orders, which is a plain UPDATE.
-- ---------------------------------------------------------------------------
create or replace function public._orders_flag_refund_on_cancel()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.payments
     set requires_refund = true
   where order_id = new.id
     and status = 'captured'
     and refund_status <> 'completed';
  return new;
end;
$$;

revoke all on function public._orders_flag_refund_on_cancel() from public, anon, authenticated;
revoke all on function public._payments_refund_sync() from public, anon, authenticated;

drop trigger if exists orders_flag_refund_on_cancel on public.orders;
create trigger orders_flag_refund_on_cancel
  after update of status on public.orders
  for each row
  when (new.status = 'cancelled' and old.status is distinct from 'cancelled')
  execute function public._orders_flag_refund_on_cancel();

-- ---------------------------------------------------------------------------
-- 3. Admin refund tracking: forward-only, one transition each, reference required.
--    This RECORDS a refund that an admin performed manually in the Razorpay
--    dashboard. It never calls Razorpay and never claims completion on its own.
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_refund_status(
  p_payment_id uuid,
  p_status     text,
  p_reference  text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay record;
  v_ref text;
begin
  if not (select public.is_admin()) then
    raise exception 'Not authorised';
  end if;
  if p_status not in ('initiated', 'completed') then
    raise exception 'Invalid refund status';
  end if;

  v_ref := nullif(btrim(coalesce(p_reference, '')), '');
  if v_ref is null or char_length(v_ref) > 100 then
    raise exception 'A refund reference (e.g. the Razorpay refund id) is required';
  end if;

  select id, status, refund_status, requires_refund
    into v_pay
    from public.payments
   where id = p_payment_id
     for update;
  if not found then
    raise exception 'Payment not found';
  end if;
  if not v_pay.requires_refund then
    raise exception 'This payment is not flagged as requiring a refund';
  end if;

  if v_pay.refund_status = 'completed' then
    raise exception 'Refund already completed';
  end if;
  if v_pay.refund_status = p_status then
    raise exception 'Refund is already %', p_status;
  end if;
  if v_pay.refund_status = 'initiated' and p_status = 'initiated' then
    raise exception 'Refund already initiated';
  end if;

  update public.payments
     set refund_status = p_status,
         refund_reference = v_ref,
         refund_updated_by = auth.uid(),
         refund_updated_at = now()
   where id = v_pay.id;

  return jsonb_build_object('payment_id', v_pay.id, 'refund_status', p_status, 'refund_reference', v_ref);
end;
$$;

revoke all on function public.admin_set_refund_status(uuid, text, text) from public, anon;
grant execute on function public.admin_set_refund_status(uuid, text, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Expiry of unpaid orders (service role / scheduler only)
-- ---------------------------------------------------------------------------
create index if not exists orders_pending_created_idx
  on public.orders (created_at) where status = 'pending';

create or replace function public.expire_unpaid_orders(
  p_ttl_minutes integer default 60,
  p_limit       integer default 100
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id       uuid;
  v_ids      uuid[] := '{}';
  v_res      jsonb;
begin
  if p_ttl_minutes is null or p_ttl_minutes < 15 or p_ttl_minutes > 10080 then
    raise exception 'ttl must be between 15 and 10080 minutes';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 500 then
    raise exception 'limit must be between 1 and 500';
  end if;

  for v_id in
    select o.id
      from public.orders o
     where o.status = 'pending'
       and o.created_at < now() - make_interval(mins => p_ttl_minutes)
       and not exists (
         select 1 from public.payments p
          where p.order_id = o.id and p.status in ('authorized', 'captured')
       )
     order by o.created_at
     limit p_limit
       for update of o skip locked          -- never wait on an order a payment/cancel is handling
  loop
    -- Re-validate under the row lock: a payment may have been applied since the scan.
    if exists (select 1 from public.orders where id = v_id and status = 'pending')
       and not exists (
         select 1 from public.payments p
          where p.order_id = v_id and p.status in ('authorized', 'captured')
       ) then
      v_res := public._cancel_order_internal(v_id, 'expired', true);
      if coalesce((v_res->>'already_cancelled')::boolean, false) = false then
        v_ids := v_ids || v_id;
      end if;
    end if;
  end loop;

  return jsonb_build_object('expired_count', coalesce(array_length(v_ids, 1), 0), 'order_ids', to_jsonb(v_ids));
end;
$$;

revoke all on function public.expire_unpaid_orders(integer, integer) from public, anon, authenticated;
grant execute on function public.expire_unpaid_orders(integer, integer) to service_role;

-- Scheduling is intentionally NOT enabled here. After review, on a non-production
-- project with pg_cron available, an operator may run e.g.:
--   select cron.schedule('expire-unpaid-orders', '*/15 * * * *',
--                        $$select public.expire_unpaid_orders(60, 100)$$);
