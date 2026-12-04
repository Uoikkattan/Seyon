-- Atomic customer order creation, idempotency (with request fingerprint),
-- order-independent finite stock reservation, and exactly-once cancellation/expiry
-- stock restoration. Preserves existing RLS policies on public.orders and public.order_items.

-- 1. Idempotency key & request fingerprint on public.orders.
alter table public.orders
  add column if not exists idempotency_key uuid,
  add column if not exists request_fingerprint text;

create unique index if not exists orders_user_idempotency_uidx
  on public.orders (user_id, idempotency_key)
  where idempotency_key is not null;

-- 2. Track whether public.products was automatically marked out_of_stock by
-- reservation exhaustion (vs an explicit admin override).
alter table public.products
  add column if not exists auto_oos_restore_status text check (
    auto_oos_restore_status is null
    or auto_oos_restore_status in ('in_stock', 'low_stock')
  );

-- 3. Explicit reservation ledger linked to orders and order_items.
create table if not exists public.order_stock_reservations (
  id                      uuid primary key default gen_random_uuid(),
  order_id                uuid not null references public.orders(id) on delete cascade,
  order_item_id           uuid not null references public.order_items(id) on delete cascade,
  product_id              uuid not null references public.products(id) on delete cascade,
  quantity                integer not null check (quantity between 1 and 99),
  previous_stock_status   text check (
    previous_stock_status is null
    or previous_stock_status in ('in_stock','low_stock','made_to_order','by_consultation','out_of_stock')
  ),
  flipped_to_out_of_stock boolean not null default false,
  status                  text not null default 'reserved' check (status in ('reserved', 'restored')),
  restored_at             timestamptz,
  created_at              timestamptz not null default now(),
  unique (order_item_id)
);

alter table public.order_stock_reservations
  add column if not exists previous_stock_status text check (
    previous_stock_status is null
    or previous_stock_status in ('in_stock','low_stock','made_to_order','by_consultation','out_of_stock')
  ),
  add column if not exists flipped_to_out_of_stock boolean not null default false;

create index if not exists order_stock_reservations_order_idx
  on public.order_stock_reservations(order_id, status);

create index if not exists order_stock_reservations_product_active_idx
  on public.order_stock_reservations(product_id, status)
  where status = 'reserved' and flipped_to_out_of_stock = true;

alter table public.order_stock_reservations enable row level security;

drop policy if exists order_stock_reservations_admin_select on public.order_stock_reservations;
create policy order_stock_reservations_admin_select
  on public.order_stock_reservations
  for select to authenticated
  using ((select public.is_admin()));

grant select on public.order_stock_reservations to authenticated;
grant all on public.order_stock_reservations to service_role;

-- 4. Atomic order creation & stock reservation RPC.
drop function if exists public.create_customer_order(jsonb, jsonb, text, text);
create or replace function public.create_customer_order(
  p_items jsonb,
  p_shipping_address jsonb,
  p_contact_phone text,
  p_customer_note text default null,
  p_idempotency_key uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_existing_order record;
  v_fingerprint text;
  v_phone text;
  v_note text;
  v_recipient_name text;
  v_addr_phone text;
  v_line1 text;
  v_line2 text;
  v_city text;
  v_state text;
  v_postal_code text;
  v_country text;
  v_customer_name text;
  v_customer_email text;
  v_clean_address jsonb;
  v_order_id uuid;
  v_order_number text;
  v_order_item_id uuid;
  v_subtotal numeric(12,2) := 0;
  v_item jsonb;
  v_product_id uuid;
  v_qty_text text;
  v_qty integer;
  v_size text;
  v_color text;
  v_prod record;
  v_agg record;
  v_new_qty integer;
  v_new_status text;
  v_flipped_to_oos boolean;
  v_next_auto_oos text;
begin
  -- Require authenticated customer with an existing profile.
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Authentication required to place an order';
  end if;

  if not exists (select 1 from public.profiles where id = v_user_id) then
    raise exception 'Customer profile not found';
  end if;

  -- Serialize concurrent order submissions for the same customer.
  perform pg_advisory_xact_lock(hashtext(v_user_id::text));

  -- Validate contact phone and optional customer note.
  v_phone := btrim(coalesce(p_contact_phone, ''));
  if v_phone !~ '^[0-9+() -]{6,20}$' then
    raise exception 'Invalid contact phone number';
  end if;

  v_note := nullif(btrim(coalesce(p_customer_note, '')), '');
  if v_note is not null and char_length(v_note) > 1000 then
    raise exception 'Customer note exceeds 1000 characters';
  end if;

  -- Validate delivery address JSONB and Indian PIN code.
  if p_shipping_address is null or jsonb_typeof(p_shipping_address) <> 'object' then
    raise exception 'Invalid delivery address';
  end if;

  v_recipient_name := btrim(coalesce(p_shipping_address->>'recipient_name', ''));
  v_addr_phone     := btrim(coalesce(p_shipping_address->>'phone', ''));
  v_line1          := btrim(coalesce(p_shipping_address->>'line1', ''));
  v_line2          := nullif(btrim(coalesce(p_shipping_address->>'line2', '')), '');
  v_city           := btrim(coalesce(p_shipping_address->>'city', ''));
  v_state          := btrim(coalesce(p_shipping_address->>'state', ''));
  v_postal_code    := btrim(coalesce(p_shipping_address->>'postal_code', ''));
  v_country        := coalesce(nullif(btrim(coalesce(p_shipping_address->>'country', '')), ''), 'India');
  v_customer_name  := nullif(btrim(coalesce(p_shipping_address->>'customer_name', '')), '');
  v_customer_email := nullif(btrim(coalesce(p_shipping_address->>'customer_email', '')), '');

  if char_length(v_recipient_name) < 1 or char_length(v_recipient_name) > 120 then
    raise exception 'Invalid recipient name';
  end if;
  if v_addr_phone !~ '^[0-9+() -]{6,20}$' then
    raise exception 'Invalid delivery phone number';
  end if;
  if char_length(v_line1) < 1 or char_length(v_line1) > 200 then
    raise exception 'Invalid delivery address line 1';
  end if;
  if v_line2 is not null and char_length(v_line2) > 200 then
    raise exception 'Invalid delivery address line 2';
  end if;
  if char_length(v_city) < 1 or char_length(v_city) > 80 then
    raise exception 'Invalid delivery city';
  end if;
  if char_length(v_state) < 1 or char_length(v_state) > 80 then
    raise exception 'Invalid delivery state';
  end if;
  if v_postal_code !~ '^[1-9][0-9]{5}$' then
    raise exception 'Invalid Indian PIN code';
  end if;
  if char_length(v_country) > 60 then
    raise exception 'Invalid delivery country';
  end if;

  v_clean_address := jsonb_strip_nulls(
    jsonb_build_object(
      'recipient_name', v_recipient_name,
      'phone', v_addr_phone,
      'line1', v_line1,
      'line2', v_line2,
      'city', v_city,
      'state', v_state,
      'postal_code', v_postal_code,
      'country', v_country,
      'customer_name', v_customer_name,
      'customer_email', v_customer_email
    )
  );

  -- Validate items array structure and per-item product_id / quantity.
  if p_items is null
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) < 1
     or jsonb_array_length(p_items) > 50 then
    raise exception 'Order must contain between 1 and 50 items';
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'Invalid order item entry';
    end if;
    begin
      v_product_id := (v_item->>'product_id')::uuid;
    exception when others then
      raise exception 'Invalid product ID';
    end;
    v_qty_text := btrim(coalesce(v_item->>'quantity', ''));
    if v_qty_text !~ '^[0-9]+$' then
      raise exception 'Invalid item quantity';
    end if;
    v_qty := v_qty_text::integer;
    if v_qty < 1 or v_qty > 99 then
      raise exception 'Item quantity must be between 1 and 99';
    end if;
  end loop;

  -- Compute deterministic request fingerprint for idempotency verification.
  v_fingerprint := md5(
    jsonb_build_object(
      'items', p_items,
      'address', v_clean_address,
      'phone', v_phone,
      'note', coalesce(v_note, '')
    )::text
  );

  -- Idempotency check: same key + same payload replays; same key + different payload rejects.
  if p_idempotency_key is not null then
    select id, order_number, subtotal_inr, request_fingerprint
      into v_existing_order
      from public.orders
     where user_id = v_user_id
       and idempotency_key = p_idempotency_key;

    if found then
      if v_existing_order.request_fingerprint is distinct from v_fingerprint then
        raise exception 'Idempotency key cannot be reused with a different checkout payload';
      end if;

      return jsonb_build_object(
        'order_id', v_existing_order.id,
        'order_number', v_existing_order.order_number,
        'subtotal_inr', v_existing_order.subtotal_inr,
        'idempotent_replay', true
      );
    end if;
  end if;

  -- Create the order header (rolled back atomically if any product/stock check fails).
  insert into public.orders (
    user_id,
    status,
    subtotal_inr,
    shipping_address,
    contact_phone,
    customer_note,
    idempotency_key,
    request_fingerprint
  )
  values (
    v_user_id,
    'pending',
    0,
    v_clean_address,
    v_phone,
    v_note,
    p_idempotency_key,
    v_fingerprint
  )
  returning id, order_number into v_order_id, v_order_number;

  -- Lock distinct products in deterministic ID order (prevents deadlocks),
  -- aggregate quantities per product across all lines, and reserve stock.
  for v_agg in
    select (item->>'product_id')::uuid as product_id,
           sum((btrim(item->>'quantity'))::integer)::integer as total_qty
      from jsonb_array_elements(p_items) as item
     group by (item->>'product_id')::uuid
     order by (item->>'product_id')::uuid
  loop
    select id, name, reference_code, price_inr, stock_status, stock_quantity, auto_oos_restore_status, sizes, colors
      into v_prod
      from public.products
     where id = v_agg.product_id
       and is_published = true
       for update;

    if not found then
      raise exception 'Product is unavailable or unpublished';
    end if;

    if v_prod.stock_status = 'out_of_stock'
       or (v_prod.stock_quantity is not null and v_prod.stock_quantity <= 0) then
      raise exception 'Product "%" is out of stock', v_prod.name;
    end if;

    v_flipped_to_oos := false;
    if v_prod.stock_quantity is not null then
      if v_agg.total_qty > v_prod.stock_quantity then
        raise exception 'Insufficient stock for "%"', v_prod.name;
      end if;

      v_new_qty := v_prod.stock_quantity - v_agg.total_qty;
      v_flipped_to_oos := (v_new_qty = 0 and v_prod.stock_status in ('in_stock', 'low_stock'));
      v_new_status := case
        when v_flipped_to_oos then 'out_of_stock'
        else v_prod.stock_status
      end;
      v_next_auto_oos := case
        when v_flipped_to_oos then v_prod.stock_status
        else v_prod.auto_oos_restore_status
      end;

      update public.products
         set stock_quantity = v_new_qty,
             stock_status = v_new_status,
             auto_oos_restore_status = v_next_auto_oos
       where id = v_prod.id;
    end if;

    for v_item in
      select value
        from jsonb_array_elements(p_items) as value
       where (value->>'product_id')::uuid = v_prod.id
    loop
      v_qty := (btrim(v_item->>'quantity'))::integer;

      if v_prod.price_inr is null or v_prod.price_inr < 0 then
        raise exception 'Product "%" requires consultation pricing', v_prod.name;
      end if;

      v_size := btrim(coalesce(v_item->>'size', ''));
      if coalesce(array_length(v_prod.sizes, 1), 0) > 0
         and not (v_size = any(v_prod.sizes)) then
        raise exception 'Selected size "%" is not available for "%"', v_size, v_prod.name;
      end if;

      v_color := btrim(coalesce(v_item->>'color', ''));
      if jsonb_array_length(v_prod.colors) > 0
         and not exists (
           select 1
             from jsonb_array_elements(v_prod.colors) as c
            where c->>'name' = v_color
         ) then
        raise exception 'Selected colour "%" is not available for "%"', v_color, v_prod.name;
      end if;

      insert into public.order_items (
        order_id,
        product_id,
        product_name,
        reference_code,
        size,
        color,
        quantity,
        unit_price_inr
      )
      values (
        v_order_id,
        v_prod.id,
        v_prod.name,
        v_prod.reference_code,
        nullif(v_size, ''),
        nullif(v_color, ''),
        v_qty,
        v_prod.price_inr
      )
      returning id into v_order_item_id;

      if v_prod.stock_quantity is not null then
        insert into public.order_stock_reservations (
          order_id,
          order_item_id,
          product_id,
          quantity,
          previous_stock_status,
          flipped_to_out_of_stock,
          status
        )
        values (
          v_order_id,
          v_order_item_id,
          v_prod.id,
          v_qty,
          v_prod.stock_status,
          v_flipped_to_oos,
          'reserved'
        );
      end if;

      v_subtotal := v_subtotal + (v_prod.price_inr * v_qty);
    end loop;
  end loop;

  update public.orders
     set subtotal_inr = v_subtotal
   where id = v_order_id;

  return jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'subtotal_inr', v_subtotal,
    'idempotent_replay', false
  );
end;
$$;

revoke all on function public.create_customer_order(jsonb, jsonb, text, text, uuid) from public;
revoke all on function public.create_customer_order(jsonb, jsonb, text, text, uuid) from anon;
grant execute on function public.create_customer_order(jsonb, jsonb, text, text, uuid) to authenticated;
grant execute on function public.create_customer_order(jsonb, jsonb, text, text, uuid) to service_role;

-- 5. Exactly-once, order-independent cancellation / expiry stock restoration.
--
-- AUTHORIZATION DESIGN: who may cancel is decided by (a) the PRIVILEGE system
-- (GRANT/REVOKE EXECUTE per entry point) and (b) auth.uid() ownership checks inside the
-- customer entry point. It is NEVER decided by a session/GUC setting such as
-- request.jwt.claim.role or current_user: any session can call set_config(), so such a
-- check can be spoofed. There is exactly one core implementation; entry points differ only
-- in who may execute them.

-- 5a. Restores every still-reserved reservation of an order exactly once (internal helper).
create or replace function public._restore_order_reservations(p_order_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_res record;
  v_prod record;
  v_restored_items integer := 0;
  v_new_qty integer;
  v_has_active_oos_flip boolean;
  v_restored_status text;
  v_next_auto_oos text;
begin
  for v_res in
    with claimed as (
      update public.order_stock_reservations
         set status = 'restored',
             restored_at = now()
       where order_id = p_order_id
         and status = 'reserved'
      returning product_id, quantity
    )
    select product_id,
           sum(quantity)::integer as total_qty
      from claimed
     group by product_id
     order by product_id
  loop
    v_restored_items := v_restored_items + 1;

    select id, stock_status, stock_quantity, auto_oos_restore_status
      into v_prod
      from public.products
     where id = v_res.product_id
       for update;

    if found and v_prod.stock_quantity is not null then
      v_new_qty := v_prod.stock_quantity + v_res.total_qty;

      select exists (
        select 1
          from public.order_stock_reservations r
         where r.product_id = v_prod.id
           and r.status = 'reserved'
           and r.flipped_to_out_of_stock = true
      ) into v_has_active_oos_flip;

      if v_prod.stock_status = 'out_of_stock'
         and v_prod.auto_oos_restore_status is not null
         and v_new_qty > 0
         and not v_has_active_oos_flip then
        v_restored_status := v_prod.auto_oos_restore_status;
        v_next_auto_oos   := null;
      else
        v_restored_status := v_prod.stock_status;
        v_next_auto_oos   := v_prod.auto_oos_restore_status;
      end if;

      update public.products
         set stock_quantity = v_new_qty,
             stock_status = v_restored_status,
             auto_oos_restore_status = v_next_auto_oos
       where id = v_prod.id;
    end if;
  end loop;

  return v_restored_items;
end;
$$;

-- 5b. The single cancellation core. NO authorization here: it is not executable by any API
-- role, only by the SECURITY DEFINER entry points below (which authorize their callers).
create or replace function public._cancel_order_internal(
  p_order_id     uuid,
  p_reason       text,
  p_pending_only boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order record;
  v_restored integer;
begin
  select id, status
    into v_order
    from public.orders
   where id = p_order_id
     for update;

  if not found then
    raise exception 'Order not found';
  end if;

  if v_order.status = 'cancelled' then
    return jsonb_build_object(
      'order_id', v_order.id,
      'status', 'cancelled',
      'restored_items', 0,
      'already_cancelled', true
    );
  end if;

  if p_pending_only then
    if v_order.status <> 'pending' then
      raise exception 'Only pending orders can be cancelled and restored';
    end if;
  elsif v_order.status not in ('pending', 'confirmed', 'in_production', 'ready') then
    raise exception 'This order can no longer be cancelled';
  end if;

  v_restored := public._restore_order_reservations(v_order.id);

  update public.orders
     set status = 'cancelled'
   where id = v_order.id;

  return jsonb_build_object(
    'order_id', v_order.id,
    'status', 'cancelled',
    'restored_items', v_restored,
    'already_cancelled', false,
    'reason', coalesce(nullif(btrim(p_reason), ''), 'cancelled')
  );
end;
$$;

revoke all on function public._restore_order_reservations(uuid) from public, anon, authenticated, service_role;
revoke all on function public._cancel_order_internal(uuid, text, boolean) from public, anon, authenticated, service_role;

-- 5c. Customer / admin entry point (signature unchanged). Requires a signed-in user who
-- owns the order or is an admin. Pending orders only.
create or replace function public.cancel_order_and_restore_stock(
  p_order_id uuid,
  p_reason text default 'cancelled'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_owner uuid;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select user_id into v_owner from public.orders where id = p_order_id;
  if not found then
    raise exception 'Order not found';
  end if;

  if not (select public.is_admin()) and v_owner is distinct from v_user_id then
    raise exception 'Not authorised to cancel this order';
  end if;

  return public._cancel_order_internal(p_order_id, p_reason, true);
end;
$$;

revoke all on function public.cancel_order_and_restore_stock(uuid, text) from public;
revoke all on function public.cancel_order_and_restore_stock(uuid, text) from anon;
revoke all on function public.cancel_order_and_restore_stock(uuid, text) from service_role;
grant execute on function public.cancel_order_and_restore_stock(uuid, text) to authenticated;

-- 5d. Trusted server-side cancellation (service role only, enforced by GRANT).
create or replace function public.service_cancel_order(
  p_order_id uuid,
  p_reason text default 'cancelled'
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select public._cancel_order_internal(p_order_id, p_reason, true);
$$;

revoke all on function public.service_cancel_order(uuid, text) from public, anon, authenticated;
grant execute on function public.service_cancel_order(uuid, text) to service_role;
