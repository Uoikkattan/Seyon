-- Explicit table privileges for the Supabase Data API roles.
-- Newer Supabase projects do not auto-grant access on tables created via SQL,
-- so without this the API returns 42501 "permission denied for table ...".
--
-- A GRANT only lets a role *attempt* an operation. Row Level Security
-- (migration 02) still decides which rows are visible or changeable. Nothing
-- here enables, disables or alters RLS or any policy. Safe to run twice.

-- Safety guard: refuse to run if any public table lacks RLS, because these
-- grants would otherwise expose that table through the API.
do $$
declare t text;
begin
  for t in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
  loop
    raise exception 'RLS is not enabled on public.% - run migration 02 (rls) first', t;
  end loop;
end $$;

grant usage on schema public to anon, authenticated, service_role;

-- RLS policies call is_admin(), so every API role needs to execute it.
-- It is SECURITY DEFINER, read-only, and returns only whether the CALLER is an
-- admin (always false for anon).
grant execute on function public.is_admin() to anon, authenticated, service_role;

-- Public (anonymous) storefront reads. RLS limits these to active categories,
-- published products/images, approved reviews and site_settings rows.
grant select on public.categories, public.products, public.product_images,
                public.reviews, public.site_settings to anon;

-- Public enquiry forms: INSERT only. Anonymous users cannot read enquiries back.
grant insert on public.custom_stitching_enquiries, public.contact_enquiries to anon;

-- Signed-in users. RLS restricts these to the user's own rows, or to admins.
grant select, insert, update, delete on
  public.categories, public.products, public.product_images, public.site_settings,
  public.customer_addresses, public.reviews,
  public.custom_stitching_enquiries, public.contact_enquiries
  to authenticated;
grant select on public.profiles, public.orders, public.order_items, public.payments
  to authenticated;
grant update on public.orders to authenticated;   -- RLS: admins only

-- Defence in depth: customers may only edit these two profile columns
-- (the role column is also blocked by a trigger and by RLS).
revoke update on public.profiles from authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

-- Trusted server jobs only (never used by the browser; key stays server-side).
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
