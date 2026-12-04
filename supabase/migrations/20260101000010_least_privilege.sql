-- Least-privilege hardening for the Supabase API roles (anon, authenticated).
--
-- WHY: Supabase projects commonly ship broad DEFAULT PRIVILEGES that give anon/authenticated
-- TRUNCATE, REFERENCES, TRIGGER (and sometimes full DML) on every table created in public.
-- TRUNCATE is NOT subject to Row Level Security. The app needs none of these.
--
-- AFFECTS: nothing the application does. Every operation the app performs (listed per role
-- below) keeps its grant; Row Level Security remains the row-level control.
-- REVERSIBLE: see supabase/rollback/20260101000010_least_privilege_rollback.sql.
-- Idempotent. Review supabase/audit/privileges_readonly.sql output before and after.
-- NOT applied to any remote database by this repository.

-- 1. Never needed by an API role.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;

-- 2. anon: reads the public catalogue and submits enquiries. Nothing else.
revoke insert, update, delete on
  public.categories, public.products, public.product_images, public.reviews, public.site_settings
  from anon;
revoke select, update, delete on
  public.custom_stitching_enquiries, public.contact_enquiries
  from anon;
revoke all on
  public.profiles, public.customer_addresses, public.orders, public.order_items, public.payments,
  public.razorpay_orders, public.payment_webhook_events, public.order_admin_notes,
  public.order_stock_reservations
  from anon;

-- 3. authenticated: no direct writes to server-managed tables.
revoke insert, delete on public.orders from authenticated;
revoke insert, update, delete on
  public.order_items, public.payments, public.razorpay_orders, public.order_stock_reservations
  from authenticated;
revoke all on public.payment_webhook_events from authenticated;
revoke insert, delete, update on public.profiles from authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

-- 4. Sequences and trigger functions are internal.
revoke all on all sequences in schema public from anon, authenticated;
revoke all on function public.set_updated_at() from anon, authenticated;
revoke all on function public.handle_new_user() from anon, authenticated;
revoke all on function public.protect_profile_role() from anon, authenticated;

-- 5. Future objects created by this role in public get no automatic API access.
--    (New tables/functions must grant explicitly. PostgreSQL still grants EXECUTE on new
--    functions to PUBLIC by default, so every new function must also revoke it, as all
--    existing migrations do.)
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
