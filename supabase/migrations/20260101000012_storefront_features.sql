-- Storefront and admin features: discounts, image ordering, review moderation, private
-- custom-stitching reference images, public/private site settings, order status history and
-- admin read functions. Depends on 01-08. Additive and idempotent: no data is removed.
-- ROLLBACK: see docs/DATABASE_MIGRATION_GUIDE.md. NOT applied to any remote database.

-- ---------------------------------------------------------------- 1. discounts
-- price_inr stays the only amount ever charged. compare_at_price_inr is the higher
-- "was" price shown struck through; order functions never read it.
alter table public.products add column if not exists compare_at_price_inr numeric(10,2);
alter table public.products drop constraint if exists products_compare_at_check;
alter table public.products add constraint products_compare_at_check check (
  compare_at_price_inr is null or (price_inr is not null and compare_at_price_inr > price_inr)
);

-- ------------------------------------------------------------ 2. image order
create or replace function public.admin_reorder_product_images(p_product_id uuid, p_image_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total integer;
  v_match integer;
begin
  if not (select public.is_admin()) then
    raise exception 'Not authorised';
  end if;
  perform 1 from public.product_images where product_id = p_product_id for update;
  select count(*) into v_total from public.product_images where product_id = p_product_id;
  select count(distinct i.id) into v_match
    from public.product_images i
   where i.product_id = p_product_id and i.id = any (p_image_ids);
  if v_total = 0 or v_match <> v_total or coalesce(array_length(p_image_ids, 1), 0) <> v_total then
    raise exception 'The image list does not match this product';
  end if;
  update public.product_images i
     set sort_order = x.pos - 1
    from unnest(p_image_ids) with ordinality as x(id, pos)
   where i.id = x.id and i.product_id = p_product_id;
end;
$$;
revoke all on function public.admin_reorder_product_images(uuid, uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.admin_reorder_product_images(uuid, uuid[]) to authenticated;

-- ----------------------------------------------------------------- 3. reviews
alter table public.reviews
  add column if not exists moderation_status text not null default 'pending'
    check (moderation_status in ('pending', 'approved', 'rejected')),
  add column if not exists author_name text not null default ''
    check (char_length(author_name) <= 60),
  add column if not exists verified_purchase boolean not null default false,
  add column if not exists moderated_at timestamptz,
  add column if not exists moderated_by uuid references public.profiles(id) on delete set null;

update public.reviews set moderation_status = 'approved'
 where is_approved and moderation_status = 'pending';

create index if not exists reviews_moderation_idx on public.reviews (moderation_status, created_at desc);

-- Authorship, publication and the "verified purchase" badge are decided here, never by
-- the browser. Admins may moderate a review but may not rewrite someone else's words.
create or replace function public._reviews_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_admin boolean := (select public.is_admin());
  v_author boolean;
begin
  if tg_op = 'UPDATE' then
    if new.product_id is distinct from old.product_id or new.user_id is distinct from old.user_id then
      raise exception 'A review cannot be moved to another product or customer';
    end if;
  end if;

  v_author := v_uid is not null and new.user_id = v_uid;

  if v_uid is not null and v_admin and tg_op = 'UPDATE' and not v_author
     and (new.rating is distinct from old.rating or new.title is distinct from old.title
          or new.body is distinct from old.body or new.author_name is distinct from old.author_name
          or new.verified_purchase is distinct from old.verified_purchase) then
    raise exception 'Administrators can approve or reject a review, not edit it';
  end if;

  if v_uid is not null and (tg_op = 'INSERT' or not v_admin
       or (v_author and (new.rating is distinct from old.rating or new.title is distinct from old.title
                         or new.body is distinct from old.body))) then
    -- A customer wrote or changed the text: it goes back to the moderation queue.
    if tg_op = 'INSERT' and not exists (
         select 1 from public.products p where p.id = new.product_id and p.is_published) then
      raise exception 'This product is not available for review';
    end if;
    new.moderation_status := 'pending';
    new.is_approved := false;
    new.moderated_at := null;
    new.moderated_by := null;
    -- First name only: the public never sees a customer's full name.
    new.author_name := coalesce(
      (select left(split_part(btrim(coalesce(p.full_name, '')), ' ', 1), 60)
         from public.profiles p where p.id = new.user_id), '');
    new.verified_purchase := exists (
      select 1 from public.orders o
        join public.order_items i on i.order_id = o.id
       where o.user_id = new.user_id and i.product_id = new.product_id and o.status = 'delivered');
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.moderation_status is distinct from old.moderation_status then
      new.is_approved := new.moderation_status = 'approved';
      new.moderated_at := now();
      new.moderated_by := v_uid;
      new.verified_purchase := old.verified_purchase or exists (
        select 1 from public.orders o join public.order_items i on i.order_id = o.id
         where o.user_id = new.user_id and i.product_id = new.product_id and o.status = 'delivered');
    elsif new.is_approved is distinct from old.is_approved then
      new.moderation_status := case when new.is_approved then 'approved' else 'pending' end;
      new.moderated_at := now();
      new.moderated_by := v_uid;
    end if;
  else
    if new.is_approved then new.moderation_status := 'approved'; end if;
    new.is_approved := new.moderation_status = 'approved';
  end if;
  return new;
end;
$$;
revoke all on function public._reviews_guard() from public, anon, authenticated, service_role;

drop trigger if exists reviews_guard on public.reviews;
create trigger reviews_guard before insert or update on public.reviews
  for each row execute function public._reviews_guard();

-- Anonymous visitors get only the columns the storefront shows (no account ids).
revoke select on public.reviews from anon;
grant select (id, product_id, rating, title, body, author_name, verified_purchase, is_approved, created_at)
  on public.reviews to anon;

-- ------------------------------------------- 4. custom-stitching reference images
alter table public.custom_stitching_enquiries add column if not exists reference_image_path text;
alter table public.custom_stitching_enquiries drop constraint if exists custom_enq_reference_path_check;
alter table public.custom_stitching_enquiries add constraint custom_enq_reference_path_check check (
  reference_image_path is null
  or reference_image_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
);

-- Visitors may still submit enquiries directly, but can never point one at a stored file.
-- Only the server (service role), which validates and uploads the file, sets the path.
drop policy if exists custom_enq_insert on public.custom_stitching_enquiries;
create policy custom_enq_insert on public.custom_stitching_enquiries for insert to anon, authenticated
  with check (status = 'new' and admin_note is null and reference_image_path is null
              and (user_id is null or user_id = (select auth.uid())));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('custom-references', 'custom-references', false, 4194304,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists custom_refs_admin_read on storage.objects;
create policy custom_refs_admin_read on storage.objects for select to authenticated
  using (bucket_id = 'custom-references' and (select public.is_admin()));
drop policy if exists custom_refs_admin_delete on storage.objects;
create policy custom_refs_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'custom-references' and (select public.is_admin()));

-- ----------------------------------------------------------- 5. site settings
alter table public.site_settings add column if not exists is_public boolean not null default true;
drop policy if exists settings_public_read on public.site_settings;
create policy settings_public_read on public.site_settings for select to anon, authenticated
  using (is_public or (select public.is_admin()));

-- ---------------------------------------------------- 6. order status history
create table if not exists public.order_status_history (
  id          bigint generated always as identity primary key,
  order_id    uuid not null references public.orders(id) on delete cascade,
  from_status text,
  to_status   text not null,
  changed_by  uuid,
  created_at  timestamptz not null default now()
);
create index if not exists order_status_history_order_idx on public.order_status_history (order_id, id);
alter table public.order_status_history enable row level security;
revoke all on public.order_status_history from public, anon, authenticated;
grant select on public.order_status_history to authenticated;
grant all on public.order_status_history to service_role;
drop policy if exists order_status_history_admin_read on public.order_status_history;
create policy order_status_history_admin_read on public.order_status_history for select to authenticated
  using ((select public.is_admin()));

create or replace function public._orders_record_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.order_status_history (order_id, from_status, to_status, changed_by)
  values (new.id, case when tg_op = 'UPDATE' then old.status end, new.status, auth.uid());
  return null;
end;
$$;
revoke all on function public._orders_record_status() from public, anon, authenticated, service_role;
drop trigger if exists orders_record_status_insert on public.orders;
create trigger orders_record_status_insert after insert on public.orders
  for each row execute function public._orders_record_status();
drop trigger if exists orders_record_status_update on public.orders;
create trigger orders_record_status_update after update of status on public.orders
  for each row when (old.status is distinct from new.status)
  execute function public._orders_record_status();

-- ------------------------------------------------------ 7. admin read functions
-- Customer directory. Reads auth.users for the e-mail address and account state only;
-- password hashes and tokens are never selected.
create or replace function public.admin_list_customers(
  p_search text default null,
  p_limit  integer default 25,
  p_offset integer default 0,
  p_id     uuid default null
)
returns table (
  id uuid, email text, full_name text, phone text, created_at timestamptz,
  email_confirmed_at timestamptz, last_sign_in_at timestamptz, banned_until timestamptz,
  order_count bigint, paid_total_inr numeric, total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_q text := lower(btrim(coalesce(p_search, '')));
begin
  if not (select public.is_admin()) then
    raise exception 'Not authorised';
  end if;
  return query
    select p.id, u.email::text, p.full_name, p.phone, p.created_at,
           u.email_confirmed_at, u.last_sign_in_at, u.banned_until,
           (select count(*) from public.orders o where o.user_id = p.id),
           coalesce((select sum(pm.amount_inr) from public.payments pm
                       join public.orders o on o.id = pm.order_id
                      where o.user_id = p.id and pm.status = 'captured'
                        and not pm.requires_refund and o.status <> 'cancelled'), 0),
           count(*) over ()
      from public.profiles p
      join auth.users u on u.id = p.id
     where p.role = 'customer'
       and (p_id is null or p.id = p_id)
       and (v_q = ''
            or strpos(lower(coalesce(p.full_name, '')), v_q) > 0
            or strpos(lower(coalesce(u.email::text, '')), v_q) > 0
            or strpos(coalesce(p.phone, ''), v_q) > 0)
     order by p.created_at desc, p.id
     limit least(greatest(coalesce(p_limit, 25), 1), 100)
    offset greatest(coalesce(p_offset, 0), 0);
end;
$$;
revoke all on function public.admin_list_customers(text, integer, integer, uuid) from public, anon, authenticated, service_role;
grant execute on function public.admin_list_customers(text, integer, integer, uuid) to authenticated;

create or replace function public.admin_search_orders(
  p_search  text default null,
  p_status  text default null,
  p_payment text default null,
  p_limit   integer default 20,
  p_offset  integer default 0
)
returns table (order_id uuid, payment_state text, total_count bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_q text := lower(btrim(coalesce(p_search, '')));
begin
  if not (select public.is_admin()) then
    raise exception 'Not authorised';
  end if;
  return query
    with s as (
      select o.id, o.created_at, o.status, o.order_number, o.contact_phone, o.user_id,
             case
               when exists (select 1 from public.payments p where p.order_id = o.id
                             and p.requires_refund and p.refund_status <> 'completed') then 'refund_required'
               when exists (select 1 from public.payments p where p.order_id = o.id
                             and p.refund_status = 'completed') then 'refunded'
               when exists (select 1 from public.payments p where p.order_id = o.id
                             and p.status = 'captured') then 'paid'
               when exists (select 1 from public.payments p where p.order_id = o.id
                             and p.status = 'authorized') then 'authorized'
               when exists (select 1 from public.payments p where p.order_id = o.id
                             and p.status = 'failed') then 'failed'
               else 'unpaid'
             end as state
        from public.orders o
    )
    select s.id, s.state, count(*) over ()
      from s
      left join public.profiles pr on pr.id = s.user_id
     where (coalesce(p_status, '') = '' or s.status = p_status)
       and (coalesce(p_payment, '') = '' or s.state = p_payment)
       and (v_q = ''
            or strpos(lower(s.order_number), v_q) > 0
            or strpos(lower(coalesce(pr.full_name, '')), v_q) > 0
            or strpos(coalesce(s.contact_phone, ''), v_q) > 0
            or exists (select 1 from auth.users u where u.id = s.user_id
                        and strpos(lower(coalesce(u.email::text, '')), v_q) > 0))
     order by s.created_at desc, s.id
     limit least(greatest(coalesce(p_limit, 20), 1), 100)
    offset greatest(coalesce(p_offset, 0), 0);
end;
$$;
revoke all on function public.admin_search_orders(text, text, text, integer, integer) from public, anon, authenticated, service_role;
grant execute on function public.admin_search_orders(text, text, text, integer, integer) to authenticated;

-- Revenue counts only captured payments on orders that are neither cancelled nor
-- waiting for a refund.
create or replace function public.admin_dashboard_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'Not authorised';
  end if;
  return jsonb_build_object(
    'orders_total',     (select count(*) from public.orders),
    'orders_pending',   (select count(*) from public.orders where status = 'pending'),
    'orders_active',    (select count(*) from public.orders where status in ('confirmed','in_production','ready','shipped')),
    'orders_completed', (select count(*) from public.orders where status = 'delivered'),
    'orders_cancelled', (select count(*) from public.orders where status = 'cancelled'),
    'revenue_inr',      (select coalesce(sum(p.amount_inr), 0) from public.payments p
                           join public.orders o on o.id = p.order_id
                          where p.status = 'captured' and not p.requires_refund and o.status <> 'cancelled'),
    'refunds_open',     (select count(*) from public.payments where requires_refund and refund_status <> 'completed'),
    'customers',        (select count(*) from public.profiles where role = 'customer'),
    'products',         (select count(*) from public.products),
    'products_published', (select count(*) from public.products where is_published),
    'products_out_of_stock', (select count(*) from public.products where is_published
                                and (stock_status = 'out_of_stock' or stock_quantity = 0)),
    'reviews_pending',  (select count(*) from public.reviews where moderation_status = 'pending'),
    'custom_new',       (select count(*) from public.custom_stitching_enquiries where status = 'new'),
    'contact_new',      (select count(*) from public.contact_enquiries where status = 'new')
  );
end;
$$;
revoke all on function public.admin_dashboard_stats() from public, anon, authenticated, service_role;
grant execute on function public.admin_dashboard_stats() to authenticated;
