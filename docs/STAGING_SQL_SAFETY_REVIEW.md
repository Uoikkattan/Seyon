# Safety review: `supabase/setup/staging_all_in_one.sql` (4 December 2026)

Reviewed file: 2928 lines, 132299 bytes, SHA-256 `010c6f2146e86486fd6701be77c1e29421e4cc8fcc3b8d0c714c922eeec7b73e`.
The script was **not executed on any Supabase project**. No database, MCP setting or Git remote was changed. Tests ran on local PostgreSQL only.

## Verdict

**Safe to run once, on the empty staging project, under the conditions below.** It has never run on real Supabase, so success there is expected but not proven. A failing statement or check is designed to leave nothing behind.

Conditions:

1. The dashboard address contains `wzyocvuhjmreuomxajhe`. **The file cannot check this.**
2. The editor holds only this script, **no text is selected**, and the editor role is the default `postgres` (no role impersonation). Running a selected part would run it without the surrounding transaction and could leave a partial database.
3. Expect a warning about destructive operations (explained under Risky operations). If a dialog offers to **enable RLS**, stop and send its wording; the script already enables RLS on all 19 tables.
4. Run it once. On an error, do not rerun and do not run single migrations; send the message. If a later query says the current transaction is aborted, run `rollback;`.

## Which project the script targets

It contains **no project reference at all**: neither staging nor production, no URL, no key or token, no `\connect`, `dblink`, foreign server or HTTP call (all searches returned 0). So the file cannot be shown to "target only staging". The target is whichever project's SQL Editor you paste it into. The guard refuses a project that has public tables, functions or policies, SEYON buckets or policies, or any user. Production has tables, so the guard would refuse there, but check the address anyway.

## Statement inventory (top level: 349 statements)

| Operation | Count | Notes |
|---|---|---|
| `begin` / `commit` / final `select` | 1 / 1 / 1 | one transaction |
| `do` blocks | 19 | empty-project guard, RLS guard (04), note move (05), 15 count checks, final check |
| `create table` | 19 | all in `public` |
| `create sequence` | 1 | order numbers |
| `create index` / `create unique index` | 25 / 3 | plus 33 from primary and unique keys = 61 |
| `create or replace function` | 35 | all in `public`; none existed before (guard) |
| `create trigger` | 30 | 29 on `public` tables, 1 on `auth.users` |
| `create policy` | 45 | 4 later replaced or removed: 35 on `public`, 6 on `storage.objects` |
| `alter table` | 36 | add columns and constraints, enable RLS |
| `alter default privileges` | 3 | schema `public` only |
| `insert` | 3 | two storage buckets, four categories |
| `update` | 2 | backfills on empty tables (0 rows) |
| `delete` / `truncate` / `drop table` / `drop schema` | **0** | |
| `drop policy` / `drop trigger` / `drop function` | 14 / 16 / 1 | see below |
| `grant` / `revoke` | 40 / 54 | on objects the script creates, and schema `public` |

`insert`, `update` and `delete` words inside function bodies only define behaviour; they do not run during setup. The one data statement inside a `do` block is in migration 05. Every statement of the higher-risk kinds is listed with its line number in the appendix.

## Safe operations

- All creations target new objects in an empty project.
- The two bucket inserts create `product-images` (public, 5 MB, JPEG/PNG/WebP/AVIF) and `custom-references` (private, 4 MB, JPEG/PNG/WebP). Supabase documents creating buckets with SQL.
- The seed adds four categories with `on conflict do nothing`. No products, users or customer data.
- Row Level Security ends up on all 19 tables. `payment_webhook_events` has no policy on purpose (service role only).
- After setup, anonymous visitors can execute only `is_admin` among callable functions, and can write only by submitting the two enquiry forms.
- All `security definer` functions fix their `search_path`.
- No extension is required beyond `plpgsql`.

## Risky operations

| Operation | Lines | Effect here |
|---|---|---|
| `alter table public.orders drop column admin_note` | 596 | The only removal of a column. It was created earlier in the same transaction and the table is empty. It moves to the admin-only `order_admin_notes` |
| `drop policy` (4 take effect, 10 do nothing) | 558, 559, 2305, 2327 | Replace policies this script created earlier with stricter ones |
| `drop trigger` (16), `drop function` (1), `drop constraint` (3 of 4) | various | Do nothing on an empty project; the fourth constraint drop (2783) replaces one made in migration 13 |
| Bucket inserts with `on conflict do update` | 439, 2310 | Would overwrite settings of a same-named bucket. The guard refuses if either exists |
| Trigger on `auth.users` and `handle_new_user()` | 56–64 | Runs on every sign-up; a fault in it would block registration. Test a sign-up afterwards |
| Foreign keys to `auth.users`, policies on `storage.objects` | various | Short locks on those tables until commit |
| `alter default privileges ... revoke` | 2052–2054 | **Lasting setting:** later objects created by `postgres` in `public` get no automatic access for `anon` or `authenticated` |
| `revoke` / `grant` | 416 onward | Define API access; a mistake would show as "permission denied" or excess access. Reviewed locally with stubbed roles |

Why the editor will probably warn: Supabase Studio's current source treats `drop`, `delete`, `truncate` and `drop column` as destructive. This script has `drop` statements, as listed above. `revoke` is not on that list. The exact dialog wording could not be read.

## Does it overwrite or delete existing data?

On an empty project there is none. If the project is not empty in the ways the guard checks, it raises before changing anything (tested: re-run refused; a project with an unrelated table left untouched). The guard does **not** look at views, types, sequences, other buckets or other storage policies; a clash with one of those would make a later statement fail and roll everything back.

## Transaction handling

Everything from `begin` to `commit` is one transaction; all statements used are transactional. Local results:

- A forced error placed before each of the 14 migrations, the seed, the final check and `commit` (17 points): **nothing left behind at all 17** (relations, functions, policies, triggers, buckets, default privileges, schema grants).
- Same on a local PostgreSQL server with the connection dropped without `rollback`: 0 tables.
- The final `select` runs after `commit`; it only reads.

## Comparison with the source files and order

All 15 sections (14 migrations and `seed.sql`) are **identical** to their files (line endings normalised) and in numeric order. Outside them there are only `begin`, the guard, the checks, `commit` and the result query. Dependencies resolve: the script runs start to finish on an empty database. Note: the comment in migration 05 says to apply it before 04; inside one transaction on an empty project the order creates no exposure. Function bodies are checked for syntax at creation, and their references only when called; the automated tests call them locally.

## Is `19 | 35 | 35 | 6 | 0` right?

Yes, as counts: tables, functions, `public` policies, SEYON storage policies, tables without RLS. Counting the statements without running them gives the same five numbers; triggers (30) and indexes (61) also agree.

Limits: counts do not prove column definitions, grants or function contents, and the per-file checkpoints were measured from local runs. After a successful run, `supabase/audit/state_readonly.sql` and `privileges_readonly.sql` plus real sign-up, upload and test-order checks are still needed.

## Supabase compatibility

| Point | Evidence | Status |
|---|---|---|
| Trigger on `auth.users` | Shown in Supabase's user-data guide; listed as still allowed in the [2025 schema restrictions](https://github.com/orgs/supabase/discussions/34270) | Supported |
| Policies on `storage.objects` by `postgres` (not the owner) | Same discussion allows policies there; `supautils.policy_grants` in [supabase/postgres](https://raw.githubusercontent.com/supabase/postgres/develop/ansible/files/postgresql_config/supautils.conf.j2) lists the table for `postgres`. Some users report "must be owner" errors, in a local setup | Expected to work; not proven for this project. `drop policy if exists` there is not separately documented |
| Bucket creation by SQL | [Creating buckets](https://supabase.com/docs/guides/storage/buckets/creating-buckets) | Supported (another page recommends the Storage API for operations) |
| `alter default privileges` in `public` | [Securing your API](https://supabase.com/docs/guides/api/securing-your-api) shows `postgres` doing this | Supported |
| Restricted actions (new tables, functions or indexes in `auth`/`storage`) | none in the script | OK |
| SQL Editor and `begin`/`commit` | [Studio source](https://raw.githubusercontent.com/supabase/supabase/master/apps/studio/data/sql/utils.ts): no `limit` added to multi-statement scripts; no transaction wrapping found | Likely fine; not documented |
| SQL Editor RLS helper | Studio source appends `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` for created tables lacking it | Should not trigger. If appended after the script it is harmless but would hide the success row |
| PostgreSQL version | **Local tests ran on PostgreSQL 19.** The staging project's version was not checked and is likely older | Gap. Only long-standing features are used, as far as review shows |
| Auth and storage objects locally | stubbed | Gap |

Minor advisor-type findings: three trigger functions keep the default `PUBLIC` execute right (PostgreSQL does not allow calling trigger functions directly); `payment_webhook_events` has RLS without policies.

## Missing operations (not in the script)

- No record in Supabase's migration history. A later `supabase db push` would try to apply the files again; mark them as applied first.
- No administrator account, products, site settings or real content.
- No Auth settings (Site URL, redirect URLs, SMTP) and no scheduled jobs.
- No indexes for eight foreign key columns (acceptable at this size).
- No undo for a successful run: rollback scripts exist only for 10, 12, 13 and 14.
- No check of the project identity (not possible inside the file).

## Staging state at review time (read-only)

API check with the staging key: 0 tables or views exposed, 0 functions exposed, 0 buckets, 0 users. This does not show triggers or policies; your earlier SQL audit showed none.

## Appendix: higher-risk top-level statements

Line numbers refer to the reviewed file. Statements are shortened; the file is the authority. The `do` block at line 589 also contains the `insert` into `order_admin_notes` and the `drop column`.

```text
316 alter table public.profiles enable row level security
317 alter table public.categories enable row level security
318 alter table public.products enable row level security
319 alter table public.product_images enable row level security
320 alter table public.customer_addresses enable row level security
321 alter table public.orders enable row level security
322 alter table public.order_items enable row level security
323 alter table public.payments enable row level security
324 alter table public.custom_stitching_enquiries enable row level security
325 alter table public.contact_enquiries enable row level security
326 alter table public.reviews enable row level security
327 alter table public.site_settings enable row level security
416 revoke all on public.payments from anon
417 revoke all on public.orders, public.order_items, public.customer_addresses, public.profiles from anon
439 insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('product-images', 'product-images', true, 5242880, array['image/jpeg','image/p
447 create policy product_images_storage_read on storage.objects for select to anon, authenticated using (bucket_id = 'product-images')
449 create policy product_images_storage_insert on storage.objects for insert to authenticated with check (bucket_id = 'product-images' and (select public.is_admin()))
451 create policy product_images_storage_update on storage.objects for update to authenticated using (bucket_id = 'product-images' and (select public.is_admin()))
453 create policy product_images_storage_delete on storage.objects for delete to authenticated using (bucket_id = 'product-images' and (select public.is_admin()))
498 grant usage on schema public to anon, authenticated, service_role
503 grant execute on function public.is_admin() to anon, authenticated, service_role
507 grant select on public.categories, public.products, public.product_images, public.reviews, public.site_settings to anon
511 grant insert on public.custom_stitching_enquiries, public.contact_enquiries to anon
514 grant select, insert, update, delete on public.categories, public.products, public.product_images, public.site_settings, public.customer_addresses, public.reviews, public
519 grant select on public.profiles, public.orders, public.order_items, public.payments to authenticated
521 grant update on public.orders to authenticated
525 revoke update on public.profiles from authenticated
526 grant update (full_name, phone) on public.profiles to authenticated
529 grant all on all tables in schema public to service_role
530 grant usage, select on all sequences in schema public to service_role
558 drop policy if exists custom_enq_select on public.custom_stitching_enquiries
559 drop policy if exists contact_enq_select on public.contact_enquiries
560 drop policy if exists custom_enq_admin_select on public.custom_stitching_enquiries
561 drop policy if exists contact_enq_admin_select on public.contact_enquiries
577 drop trigger if exists order_admin_notes_updated on public.order_admin_notes
581 alter table public.order_admin_notes enable row level security
583 drop policy if exists order_admin_notes_admin on public.order_admin_notes
601 grant select, insert, update, delete on public.order_admin_notes to authenticated
602 grant all on public.order_admin_notes to service_role
628 alter table public.orders add column if not exists idempotency_key uuid, add column if not exists request_fingerprint text
638 alter table public.products add column if not exists auto_oos_restore_status text check ( auto_oos_restore_status is null or auto_oos_restore_status in ('in_stock', 'low_
662 alter table public.order_stock_reservations add column if not exists previous_stock_status text check ( previous_stock_status is null or previous_stock_status in ('in_sto
676 alter table public.order_stock_reservations enable row level security
678 drop policy if exists order_stock_reservations_admin_select on public.order_stock_reservations
684 grant select on public.order_stock_reservations to authenticated
685 grant all on public.order_stock_reservations to service_role
688 drop function if exists public.create_customer_order(jsonb, jsonb, text, text)
1034 revoke all on function public.create_customer_order(jsonb, jsonb, text, text, uuid) from public
1035 revoke all on function public.create_customer_order(jsonb, jsonb, text, text, uuid) from anon
1036 grant execute on function public.create_customer_order(jsonb, jsonb, text, text, uuid) to authenticated
1037 grant execute on function public.create_customer_order(jsonb, jsonb, text, text, uuid) to service_role
1180 revoke all on function public._restore_order_reservations(uuid) from public, anon, authenticated, service_role
1181 revoke all on function public._cancel_order_internal(uuid, text, boolean) from public, anon, authenticated, service_role
1216 revoke all on function public.cancel_order_and_restore_stock(uuid, text) from public
1217 revoke all on function public.cancel_order_and_restore_stock(uuid, text) from anon
1218 revoke all on function public.cancel_order_and_restore_stock(uuid, text) from service_role
1219 grant execute on function public.cancel_order_and_restore_stock(uuid, text) to authenticated
1234 revoke all on function public.service_cancel_order(uuid, text) from public, anon, authenticated
1235 grant execute on function public.service_cancel_order(uuid, text) to service_role
1293 drop trigger if exists razorpay_orders_updated on public.razorpay_orders
1299 alter table public.razorpay_orders enable row level security
1301 drop policy if exists razorpay_orders_select on public.razorpay_orders
1309 alter table public.payments add column if not exists user_id uuid references public.profiles(id) on delete restrict, add column if not exists razorpay_order_id text refer
1323 alter table public.payments drop constraint if exists payments_razorpay_payment_id_format
1324 alter table public.payments add constraint payments_razorpay_payment_id_format check (provider <> 'razorpay' or provider_payment_id is null or provider_payment_id ~ '^pay
1344 alter table public.payment_webhook_events enable row level security
1350 grant select on public.razorpay_orders to authenticated
1351 grant all on public.razorpay_orders to service_role
1352 grant all on public.payment_webhook_events to service_role
1353 revoke all on public.payment_webhook_events from anon, authenticated
1354 revoke all on public.razorpay_orders from anon
1515 revoke all on function public._rzp_apply_payment(text, text, bigint, text, text, text, text, text, uuid) from public, anon, authenticated
1656 revoke all on function public.register_razorpay_order(uuid, uuid, text, text, bigint, text) from public, anon, authenticated
1657 revoke all on function public.apply_razorpay_payment(text, text, bigint, text, text, uuid) from public, anon, authenticated
1658 revoke all on function public.process_razorpay_webhook(text, text, text, timestamptz, text, text, bigint, text, text, text) from public, anon, authenticated
1660 grant execute on function public.register_razorpay_order(uuid, uuid, text, text, bigint, text) to service_role
1661 grant execute on function public.apply_razorpay_payment(text, text, bigint, text, text, uuid) to service_role
1662 grant execute on function public.process_razorpay_webhook(text, text, text, timestamptz, text, text, bigint, text, text, text) to service_role
1691 alter table public.payments add column if not exists refund_status text not null default 'none' check (refund_status in ('none', 'required', 'initiated', 'completed')), a
1703 update public.payments set refund_status = 'required' where requires_refund and refund_status = 'none'
1723 drop trigger if exists payments_refund_sync on public.payments
1748 revoke all on function public._orders_flag_refund_on_cancel() from public, anon, authenticated
1749 revoke all on function public._payments_refund_sync() from public, anon, authenticated
1751 drop trigger if exists orders_flag_refund_on_cancel on public.orders
1822 revoke all on function public.admin_set_refund_status(uuid, text, text) from public, anon
1823 grant execute on function public.admin_set_refund_status(uuid, text, text) to authenticated, service_role
1882 revoke all on function public.expire_unpaid_orders(integer, integer) from public, anon, authenticated
1883 grant execute on function public.expire_unpaid_orders(integer, integer) to service_role
1954 revoke all on function public._orders_enforce_transition() from public, anon, authenticated, service_role
1956 drop trigger if exists orders_enforce_transition on public.orders
1983 revoke all on function public.admin_cancel_order(uuid, text) from public, anon, service_role
1984 grant execute on function public.admin_cancel_order(uuid, text) to authenticated
2018 revoke truncate, references, trigger on all tables in schema public from anon, authenticated
2021 revoke insert, update, delete on public.categories, public.products, public.product_images, public.reviews, public.site_settings from anon
2024 revoke select, update, delete on public.custom_stitching_enquiries, public.contact_enquiries from anon
2027 revoke all on public.profiles, public.customer_addresses, public.orders, public.order_items, public.payments, public.razorpay_orders, public.payment_webhook_events, publi
2034 revoke insert, delete on public.orders from authenticated
2035 revoke insert, update, delete on public.order_items, public.payments, public.razorpay_orders, public.order_stock_reservations from authenticated
2038 revoke all on public.payment_webhook_events from authenticated
2039 revoke insert, delete, update on public.profiles from authenticated
2040 grant update (full_name, phone) on public.profiles to authenticated
2043 revoke all on all sequences in schema public from anon, authenticated
2044 revoke all on function public.set_updated_at() from anon, authenticated
2045 revoke all on function public.handle_new_user() from anon, authenticated
2046 revoke all on function public.protect_profile_role() from anon, authenticated
2052 alter default privileges in schema public revoke all on tables from anon, authenticated
2053 alter default privileges in schema public revoke all on sequences from anon, authenticated
2054 alter default privileges in schema public revoke execute on functions from anon, authenticated
2124 revoke all on function public._throttle_enquiries() from public, anon, authenticated, service_role
2126 drop trigger if exists contact_enquiries_throttle on public.contact_enquiries
2130 drop trigger if exists custom_enquiries_throttle on public.custom_stitching_enquiries
2161 alter table public.products add column if not exists compare_at_price_inr numeric(10,2)
2162 alter table public.products drop constraint if exists products_compare_at_check
2163 alter table public.products add constraint products_compare_at_check check ( compare_at_price_inr is null or (price_inr is not null and compare_at_price_inr > price_inr) 
2195 revoke all on function public.admin_reorder_product_images(uuid, uuid[]) from public, anon, authenticated, service_role
2196 grant execute on function public.admin_reorder_product_images(uuid, uuid[]) to authenticated
2199 alter table public.reviews add column if not exists moderation_status text not null default 'pending' check (moderation_status in ('pending', 'approved', 'rejected')), ad
2208 update public.reviews set moderation_status = 'approved' where is_approved and moderation_status = 'pending'
2284 revoke all on function public._reviews_guard() from public, anon, authenticated, service_role
2286 drop trigger if exists reviews_guard on public.reviews
2291 revoke select on public.reviews from anon
2292 grant select (id, product_id, rating, title, body, author_name, verified_purchase, is_approved, created_at) on public.reviews to anon
2296 alter table public.custom_stitching_enquiries add column if not exists reference_image_path text
2297 alter table public.custom_stitching_enquiries drop constraint if exists custom_enq_reference_path_check
2298 alter table public.custom_stitching_enquiries add constraint custom_enq_reference_path_check check ( reference_image_path is null or reference_image_path ~ '^[0-9a-f]{8}-
2305 drop policy if exists custom_enq_insert on public.custom_stitching_enquiries
2310 insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('custom-references', 'custom-references', false, 4194304, array['image/jpeg', 
2318 drop policy if exists custom_refs_admin_read on storage.objects
2319 create policy custom_refs_admin_read on storage.objects for select to authenticated using (bucket_id = 'custom-references' and (select public.is_admin()))
2321 drop policy if exists custom_refs_admin_delete on storage.objects
2322 create policy custom_refs_admin_delete on storage.objects for delete to authenticated using (bucket_id = 'custom-references' and (select public.is_admin()))
2326 alter table public.site_settings add column if not exists is_public boolean not null default true
2327 drop policy if exists settings_public_read on public.site_settings
2341 alter table public.order_status_history enable row level security
2342 revoke all on public.order_status_history from public, anon, authenticated
2343 grant select on public.order_status_history to authenticated
2344 grant all on public.order_status_history to service_role
2345 drop policy if exists order_status_history_admin_read on public.order_status_history
2361 revoke all on function public._orders_record_status() from public, anon, authenticated, service_role
2362 drop trigger if exists orders_record_status_insert on public.orders
2365 drop trigger if exists orders_record_status_update on public.orders
2418 revoke all on function public.admin_list_customers(text, integer, integer, uuid) from public, anon, authenticated, service_role
2419 grant execute on function public.admin_list_customers(text, integer, integer, uuid) to authenticated
2475 revoke all on function public.admin_search_orders(text, text, text, integer, integer) from public, anon, authenticated, service_role
2476 grant execute on function public.admin_search_orders(text, text, text, integer, integer) to authenticated
2512 revoke all on function public.admin_dashboard_stats() from public, anon, authenticated, service_role
2513 grant execute on function public.admin_dashboard_stats() to authenticated
2569 alter table public.email_outbox enable row level security
2570 alter table public.job_runs enable row level security
2571 revoke all on public.email_outbox, public.job_runs from public, anon, authenticated
2572 grant select on public.email_outbox, public.job_runs to authenticated
2573 grant all on public.email_outbox, public.job_runs to service_role
2574 drop policy if exists email_outbox_admin_read on public.email_outbox
2577 drop policy if exists job_runs_admin_read on public.job_runs
2600 revoke all on function public._enqueue_email(text, text, uuid, text, jsonb) from public, anon, authenticated, service_role
2621 revoke all on function public._orders_queue_email() from public, anon, authenticated, service_role
2622 drop trigger if exists orders_queue_email_insert on public.orders
2625 drop trigger if exists orders_queue_email_update on public.orders
2649 revoke all on function public._payments_queue_email() from public, anon, authenticated, service_role
2650 drop trigger if exists payments_queue_email on public.payments
2674 revoke all on function public._contact_queue_email() from public, anon, authenticated, service_role
2675 drop trigger if exists contact_queue_email on public.contact_enquiries
2714 revoke all on function public.claim_email_batch(integer) from public, anon, authenticated, service_role
2715 grant execute on function public.claim_email_batch(integer) to service_role
2732 revoke all on function public.finish_email(bigint, boolean, text) from public, anon, authenticated, service_role
2733 grant execute on function public.finish_email(bigint, boolean, text) to service_role
2757 revoke all on function public.run_order_expiry(integer, integer) from public, anon, authenticated, service_role
2758 grant execute on function public.run_order_expiry(integer, integer) to service_role
2783 alter table public.email_outbox drop constraint if exists email_outbox_template_check
2784 alter table public.email_outbox add constraint email_outbox_template_check check ( template in ('order_received', 'payment_confirmed', 'order_status', 'contact_received',
2807 revoke all on function public._refund_queue_email() from public, anon, authenticated, service_role
2808 drop trigger if exists payments_refund_queue_email on public.payments
2845 revoke all on function public._custom_queue_email() from public, anon, authenticated, service_role
2846 drop trigger if exists custom_queue_email on public.custom_stitching_enquiries
2871 insert into public.categories (slug, name, tagline, description, motif, sort_order, is_featured) values ('designer-blouses','Designer Blouses','Saree-paired silhouettes &
2917 select 'SEYON staging setup complete' as status, concat_ws(' | ', (select count(*) from pg_tables where schemaname = 'public'), (select count(*) from pg_proc p join pg_na
```
