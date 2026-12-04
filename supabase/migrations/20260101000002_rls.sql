-- Row Level Security. Default-deny: a table with RLS on and no matching policy
-- is inaccessible. The browser only ever holds the anon key + the user's JWT.

alter table public.profiles                   enable row level security;
alter table public.categories                 enable row level security;
alter table public.products                   enable row level security;
alter table public.product_images             enable row level security;
alter table public.customer_addresses         enable row level security;
alter table public.orders                     enable row level security;
alter table public.order_items                enable row level security;
alter table public.payments                   enable row level security;
alter table public.custom_stitching_enquiries enable row level security;
alter table public.contact_enquiries          enable row level security;
alter table public.reviews                    enable row level security;
alter table public.site_settings              enable row level security;

-- profiles: own row (read/update; role locked by trigger), admins read all.
create policy profiles_select_own on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- no insert policy (trigger creates it); no delete policy (cascade from auth.users)

-- categories: public reads active; admin full control.
create policy categories_public_read on public.categories for select to anon, authenticated
  using (is_active or (select public.is_admin()));
create policy categories_admin_write on public.categories for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- products
create policy products_public_read on public.products for select to anon, authenticated
  using (is_published or (select public.is_admin()));
create policy products_admin_write on public.products for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy product_images_public_read on public.product_images for select to anon, authenticated
  using (exists (select 1 from public.products p where p.id = product_id and p.is_published)
         or (select public.is_admin()));
create policy product_images_admin_write on public.product_images for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- customer addresses: strictly own rows.
create policy addresses_own on public.customer_addresses for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy addresses_admin_read on public.customer_addresses for select to authenticated
  using ((select public.is_admin()));

-- orders / items / payments: customers read their own; only admins change them.
-- Order creation and payment writes will go through server-side code (service
-- role) in the checkout phase; no client insert policy exists.
create policy orders_select on public.orders for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy orders_admin_update on public.orders for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy order_items_select on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o
                 where o.id = order_id and (o.user_id = (select auth.uid()) or (select public.is_admin()))));

create policy payments_select on public.payments for select to authenticated
  using (exists (select 1 from public.orders o
                 where o.id = order_id and (o.user_id = (select auth.uid()) or (select public.is_admin()))));

-- enquiries: anyone may submit (status forced to 'new'); only admins manage;
-- signed-in submitters can read their own.
create policy custom_enq_insert on public.custom_stitching_enquiries for insert to anon, authenticated
  with check (status = 'new' and admin_note is null
              and (user_id is null or user_id = (select auth.uid())));
create policy custom_enq_select on public.custom_stitching_enquiries for select to authenticated
  using ((select public.is_admin()) or user_id = (select auth.uid()));
create policy custom_enq_admin_update on public.custom_stitching_enquiries for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy custom_enq_admin_delete on public.custom_stitching_enquiries for delete to authenticated
  using ((select public.is_admin()));

create policy contact_enq_insert on public.contact_enquiries for insert to anon, authenticated
  with check (status = 'new' and admin_note is null
              and (user_id is null or user_id = (select auth.uid())));
create policy contact_enq_select on public.contact_enquiries for select to authenticated
  using ((select public.is_admin()) or user_id = (select auth.uid()));
create policy contact_enq_admin_update on public.contact_enquiries for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy contact_enq_admin_delete on public.contact_enquiries for delete to authenticated
  using ((select public.is_admin()));

-- reviews: public sees approved; authors manage their own (always unapproved).
create policy reviews_public_read on public.reviews for select to anon, authenticated
  using (is_approved or user_id = (select auth.uid()) or (select public.is_admin()));
create policy reviews_insert_own on public.reviews for insert to authenticated
  with check (user_id = (select auth.uid()) and is_approved = false);
create policy reviews_update_own on public.reviews for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and is_approved = false);
create policy reviews_delete_own on public.reviews for delete to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy reviews_admin_update on public.reviews for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- site settings: public read, admin write.
create policy settings_public_read on public.site_settings for select to anon, authenticated using (true);
create policy settings_admin_write on public.site_settings for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Table privileges (belt and braces on top of RLS).
revoke all on public.payments from anon;
revoke all on public.orders, public.order_items, public.customer_addresses, public.profiles from anon;
