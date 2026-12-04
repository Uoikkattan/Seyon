-- Order status transition guard + explicit admin cancellation.
-- Depends on 06 (order_stock_reservations, _cancel_order_internal) and 08 (refund flag trigger).
-- Idempotent. NOT applied to any remote database.
--
-- Why: the admin UPDATE policy on public.orders lets an admin write ANY status through the
-- Data API. Without a guard that could (a) reopen a cancelled order whose stock was already
-- restored, (b) cancel a pending order without restoring its reserved stock, or (c) cancel a
-- paid order without restoring stock or flagging the refund. The guard makes those impossible
-- for every caller, including direct SQL, without relying on any session setting.

create or replace function public._orders_enforce_transition()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ok boolean;
begin
  v_ok := case old.status
    when 'pending'       then new.status in ('confirmed', 'cancelled')
    when 'confirmed'     then new.status in ('in_production', 'ready', 'shipped', 'delivered', 'cancelled')
    when 'in_production' then new.status in ('ready', 'shipped', 'delivered', 'cancelled')
    when 'ready'         then new.status in ('shipped', 'delivered', 'cancelled')
    when 'shipped'       then new.status in ('delivered')
    else false                                   -- 'delivered' and 'cancelled' are terminal
  end;

  if not v_ok then
    raise exception 'Invalid order status transition: % -> %', old.status, new.status;
  end if;

  -- Cancelling while stock is still reserved would leak that stock. The cancellation
  -- functions restore the reservations BEFORE they set this status, so they pass.
  if new.status = 'cancelled' and exists (
    select 1 from public.order_stock_reservations r
     where r.order_id = new.id and r.status = 'reserved'
  ) then
    raise exception 'Cancel this order with cancel_order_and_restore_stock or admin_cancel_order so reserved stock is restored';
  end if;

  return new;
end;
$$;

revoke all on function public._orders_enforce_transition() from public, anon, authenticated, service_role;

drop trigger if exists orders_enforce_transition on public.orders;
create trigger orders_enforce_transition
  before update of status on public.orders
  for each row
  when (old.status is distinct from new.status)
  execute function public._orders_enforce_transition();

-- Admin cancellation of an order in any cancellable state (pending / confirmed / in_production /
-- ready). Restores reserved stock exactly once; the migration-08 trigger flags any captured
-- payment for refund. Admin only (is_admin() reads profiles.role, never a client value).
create or replace function public.admin_cancel_order(
  p_order_id uuid,
  p_reason   text default 'cancelled'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'Not authorised';
  end if;
  return public._cancel_order_internal(p_order_id, p_reason, false);
end;
$$;

revoke all on function public.admin_cancel_order(uuid, text) from public, anon, service_role;
grant execute on function public.admin_cancel_order(uuid, text) to authenticated;
