# SEYON — Database migration guide

Files live in `supabase/migrations/`. They are run by hand in the Supabase SQL Editor, one file at a time, in numeric order. **This repository never applies them to a remote database.**

**State on 4 December 2026:** the existing Supabase project has 01–05 only (read-only probe). 06–14 have been run only on local test databases. Apply to a staging project first. Applying to the existing project needs the owner's explicit approval and a backup.

## 1. Order

| File | Adds | Re-run safe | Rollback |
|---|---|---|---|
| 01 `schema` | base tables, sign-up trigger | no | none (empty project: recreate it) |
| 02 `rls` | row-level security | no | none |
| 03 `storage` | `product-images` bucket and policies | no | by hand |
| 04 `grants` | API role privileges | yes, **see warning** | by hand |
| 05 `admin_note_privacy` | `order_admin_notes`; moves and drops `orders.admin_note` | yes | by hand |
| 06 `create_order_rpc` | order creation, stock reservation, cancel | yes | by hand, only before real orders |
| 07 `razorpay_payments` | payment tables and functions | yes | never once payments exist |
| 08 `payment_lifecycle` | refunds, expiry function | yes | by hand |
| 09 `order_transition_guard` | allowed status changes | yes | drop trigger (re-opens stock leaks) |
| 10 `least_privilege` | removes unused privileges | yes | `supabase/rollback/…000010…` |
| 11 `enquiry_throttle` | enquiry flood limit | yes | drop its triggers and function |
| 12 `storefront_features` | discount column, image ordering, review moderation, private reference bucket, public/private settings, status history, admin list/search/statistics functions | yes | `supabase/rollback/…000012…` |
| 13 `notifications_and_jobs` | `email_outbox`, `job_runs`, queue triggers, job functions | yes | `supabase/rollback/…000013…` |
| 14 `notification_coverage` | refund and custom-stitching e-mail queueing | yes | `supabase/rollback/…000014…` |

> **Warning:** 04 grants broad privileges, including read access to every review column for anonymous visitors. If you ever re-run 04, immediately re-run 10 and 12.

## 2. Procedure

1. Confirm which project you are connected to (project ref in the dashboard address).
2. Take a backup (`docs/DEPLOYMENT.md` §6) if the project holds any real data.
3. Run `supabase/audit/privileges_readonly.sql` and save the output.
4. Run each missing file in order. Stop at the first error; do not skip ahead. The SQL Editor will not warn you if you skip a file.
5. New project only: run `supabase/seed.sql`.
6. Verify (section 4).

Upgrading the existing project means running **06, 07, 08, 09, 10, 11, 12, 13, 14**. This upgrade (01–05 with rows present, then up to 14) was simulated locally and preserved the rows.

### Staging execution plan (staging `wzyocvuhjmreuomxajhe`; not yet applied)

| Step | Action | Writes? | Stop if |
|---|---|---|---|
| 1 | Confirm the project ref is **not** the production one | no | it matches |
| 2 | Run the verification query (section 4) and `privileges_readonly.sql` | no | results are unexpected |
| 3 | Empty project: run 01–14, one file at a time. Partly migrated: run only the missing files, in order | **yes** | any error |
| 4 | Run `supabase/seed.sql` (four categories) | **yes** | any error |
| 5 | Verification query and bucket check | no | counts differ |
| 6 | Acceptance tests (`docs/STAGING_CHECKLIST.md` §6) | **yes**, test data only | any FAIL |

### All-in-one script for an empty staging project

`supabase/setup/staging_all_in_one.sql` holds 01–14 and the seed, unchanged, in **one transaction**. It refuses to run unless the project has no public tables, functions or policies, no SEYON buckets and no users; checks the counts below after every file; then checks triggers (30), indexes (61), buckets and the seed. Any failure keeps nothing. Paste the whole file into a new SQL Editor query on **staging** and run it once; it ends with one `SEYON staging setup complete` row. It cannot tell which project it is in, so confirm the dashboard address. Do not also run the files one by one. After changing a migration or the seed, rebuild it with `node scripts/build-staging-sql.mjs` (a test fails if it is stale). Tested on local PostgreSQL only.

### Checkpoints for an empty project

Run the section 4 query after each file. The five numbers are: tables in `public` | functions in `public` (extension functions excluded) | row-level security policies on `public` tables | the project's storage policies | `public` tables **without** row-level security (must be 0 from 02 on).

| After | Expected | After | Expected |
|---|---|---|---|
| 01 | `12 | 4 | 0 | 0 | 12` (run 02 at once) | 08 | `16 | 17 | 32 | 4 | 0` |
| 02 | `12 | 4 | 29 | 0 | 0` | 09 | `16 | 19 | 32 | 4 | 0` |
| 03 | `12 | 4 | 29 | 4 | 0` | 10 | `16 | 19 | 32 | 4 | 0` |
| 04 | `12 | 4 | 29 | 4 | 0` | 11 | `16 | 20 | 32 | 4 | 0` |
| 05 | `13 | 4 | 30 | 4 | 0` | 12 | `17 | 26 | 33 | 6 | 0` |
| 06 | `14 | 9 | 31 | 4 | 0` | 13 | `19 | 33 | 35 | 6 | 0` |
| 07 | `16 | 13 | 32 | 4 | 0` | 14 | `19 | 35 | 35 | 6 | 0` |

These were measured on a local PostgreSQL with Supabase parts stubbed. A real project may already contain an extra object in `public`; if a number differs, name the extra or missing object before going on.

Final local inventory: 209 columns, 19 primary keys, 25 foreign keys, 14 unique and 84 check constraints, 61 indexes, 30 triggers (including the sign-up trigger). Eight foreign key columns have no leading index (`contact_enquiries.user_id`, `custom_stitching_enquiries.user_id`, `email_outbox.recipient_user_id`, `order_items.product_id`, `payments.refund_updated_by`, `products.created_by`, `reviews.moderated_by`, `reviews.user_id`); this is not an error at the current size.

## 3. What 12, 13 and 14 change in existing data and access

- Existing approved reviews are marked `moderation_status = 'approved'`. No rows are deleted.
- Anonymous visitors lose access to reviewer account ids (column-level read).
- Direct enquiry inserts can no longer set a reference-image path.
- Site settings gain `is_public` (existing rows stay public).
- Only orders created or changed after 12 appear in status history.
- Only events after 13 queue e-mail; nothing is back-filled.
- 14 widens the allowed e-mail types and adds two triggers. The studio notice needs a contact e-mail saved in Admin → Settings.

## 4. Verification query

Expected after 01–14: `19 | 35 | 35 | 6 | 0`.

```sql
select
  (select count(*) from pg_tables where schemaname = 'public') as public_tables,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')) as public_functions,
  (select count(*) from pg_policies where schemaname = 'public') as public_policies,
  (select count(*) from pg_policies where schemaname = 'storage'
    and (policyname like 'product_images%' or policyname like 'custom_refs%')) as storage_policies,
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity) as tables_without_rls;
```

Also: `select id, public, file_size_limit from storage.buckets order by id;` must show `custom-references` as **not** public.

## 5. Rollback of 12, 13 and 14

Run 14's rollback first, then 13's, then 12's. They remove triggers and functions only. Tables, columns, buckets, rows, files and the tighter access rules are kept, so no data is lost and access is never widened. The matching admin screens then show a "needs migration" notice or an error. Re-apply 12, 13 and 14 to restore. The current application expects them; rolling back the database does not require rolling back the code, but the new features stop working.

## 6. Behaviour without 06–14

The application starts and the public pages work. Checkout and payment fail with a message, and the new admin screens report that a migration is needed.

## 7. Local checks (no Supabase involved)

```powershell
node scripts/verify-migrations.mjs
```

```powershell
npm i --prefix $env:TEMP\realpg embedded-postgres pg
```

```powershell
$env:REALPG_MODULES="$env:TEMP\realpg"; node scripts/realpg-concurrency.mjs
```
