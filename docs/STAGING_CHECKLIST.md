# SEYON — Staging deployment checklist (migrations 01–14)

Goal: prove the real customer, admin, checkout and payment workflows on a **separate, disposable Supabase project** with **Razorpay Test Mode**. Nothing in this checklist touches the existing "Seyon Threadline" project. Deployment readiness must not be claimed until section 6 has passed.

## 1. Preconditions

- [ ] A **new** Supabase project for staging (for example "seyon-staging"). Confirm its project ref differs from the existing one before running any SQL.
- [ ] Razorpay dashboard switched to **Test Mode**.
- [ ] A mail sender for Supabase Auth (custom SMTP). The built-in mailer is heavily rate limited and did not deliver in earlier testing.
- [ ] A public HTTPS address for the webhook: a staging deployment or a tunnel. Razorpay rejects localhost and ngrok addresses.

## 2. Environment (enter values yourself; never paste them into chat or commit them)

To run locally against staging **without editing `.env.local`**, copy `.env.staging.example` to `.env.development.local`. `npm run dev` gives it priority over `.env.local`.

> **Warning:** any variable you leave out of `.env.development.local` falls back to `.env.local`, which points at the existing project. Set **all** of the variables below. It applies to `npm run dev` only; `npm run build` / `npm start` do not read it.

| Variable | Value source | Secret |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | staging project settings | no |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | staging publishable key | no |
| `SUPABASE_SERVICE_ROLE_KEY` | staging secret key | **yes** |
| `NEXT_PUBLIC_SITE_URL` | staging address | no |
| `RAZORPAY_KEY_ID` / `NEXT_PUBLIC_RAZORPAY_KEY_ID` | test key id (`rzp_test_…`), identical | no |
| `RAZORPAY_KEY_SECRET` | test key secret | **yes** |
| `RAZORPAY_WEBHOOK_SECRET` | a new random value you also enter in Razorpay | **yes** |
| `EMAIL_PROVIDER_API_KEY` / `EMAIL_FROM` | staging key and verified sender | key **yes** |
| `CRON_SECRET` | a new random value, 16+ characters | **yes** |
| `ORDER_EXPIRY_MINUTES` | 15 for testing | no |

- [ ] On the first page load, confirm the site is talking to staging (for example, it shows no products you did not create there).

## 3. Migrations

Run each file in the staging **SQL Editor**, one at a time, in this order, then `supabase/seed.sql`. Stop at the first error.

Measured with `node scripts/verify-migrations.mjs` (in-memory PostgreSQL with Supabase pieces stubbed — not Supabase itself).

| # | File | Needs | Adds / changes | Re-run | Rollback consideration |
|---|---|---|---|---|---|
| 01 | `…01_schema` | empty project | 12 tables, 4 functions, sign-up trigger, indexes | **No** (errors, changes nothing) | No script. On staging, delete the project and start again. |
| 02 | `…02_rls` | 01 | 29 row-level security policies | **No** | No script. Never leave tables without it. |
| 03 | `…03_storage` | 02 (`is_admin`) | `product-images` bucket, 4 storage policies | **No** | Remove policies and bucket by hand; deleting the bucket loses photos. |
| 04 | `…04_grants` | 01, 02 (refuses without RLS) | API role privileges | Yes | Privileges only; revoke by hand. Without it every read returns "permission denied". |
| 05 | `…05_admin_note_privacy` | 04 or earlier | `order_admin_notes`; **drops `orders.admin_note`** after copying notes; enquiry reads become admin-only | Yes | Reversing means re-adding the column and copying notes back. |
| 06 | `…06_create_order_rpc` | 01–02 | `order_stock_reservations`; `orders.idempotency_key`, `request_fingerprint`; `products.auto_oos_restore_status`; order, cancel and service-cancel functions | Yes | Only safe to drop before any order exists; the reservation table is the stock ledger. |
| 07 | `…07_razorpay_payments` | 06 (cancel behaviour) | `razorpay_orders`, `payment_webhook_events`; 8 columns on `payments`; payment functions | Yes | Never drop once payments exist (financial records). |
| 08 | `…08_payment_lifecycle` | 06, 07 | refund tracking columns, expiry function, refund-flag triggers | Yes | Dropping loses refund records. Expiry is inert unless scheduled. |
| 09 | `…09_order_transition_guard` | 06, 08 | status transition trigger, `admin_cancel_order` | Yes | Dropping trigger `orders_enforce_transition` disables the guard and re-opens stock leaks. The app's admin cancel needs this file. |
| 10 | `…10_least_privilege` | 01, 05, 06, 07 | removes unused API privileges and automatic grants on new objects | Yes | Tested script: `supabase/rollback/…10…rollback.sql` (re-opens `TRUNCATE`). |
| 11 | `…11_enquiry_throttle` | 01, 02 | flood limit on both enquiry tables (5 per contact per hour, 200 per 10 minutes) | Yes | Drop the two throttle triggers and `_throttle_enquiries()`; no data changes. |
| 12 | `…12_storefront_features` | 01–08 | discount column, image order, review moderation, private `custom-references` bucket, settings visibility, status history, 4 admin functions | Yes | `supabase/rollback/…12…rollback.sql` (keeps data). |
| 13 | `…13_notifications_and_jobs` | 01–08 | `email_outbox`, `job_runs`, queue triggers, job functions | Yes | `supabase/rollback/…13…rollback.sql` (keeps data). |
| 14 | `…14_notification_coverage` | 13 | refund and custom-stitching e-mail queueing | Yes | `supabase/rollback/…14…rollback.sql` (keeps data). |

Notes
- If 04 is ever re-run, re-run 10 and 12 afterwards.
- Numeric order is the supported order. On an **empty** staging project the brief gap between 04 and 05 exposes nothing.
- Skipping 03, 04, 08, 09, 10, 11, 12, 13 or 14 raises no SQL error in later files, so the SQL Editor will not warn you; the app would still be broken or unprotected. Do not skip any file, and run the verification query below.
- **For the existing project later (needs your approval, not part of staging):** it already has 01–05, so only 06–14 would be applied, after a backup. That upgrade was simulated with existing rows and preserved them. There is no tested database restore yet.

### Verify after migrating

- [ ] Run `supabase/audit/privileges_readonly.sql` and keep the output.
- [ ] Run this; expected result `19 | 35 | 35 | 6 | 0`:

```sql
select
  (select count(*) from pg_tables where schemaname = 'public') as public_tables,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')) as public_functions,
  (select count(*) from pg_policies where schemaname = 'public') as public_policies,
  (select count(*) from pg_policies where schemaname = 'storage' and (policyname like 'product_images%' or policyname like 'custom_refs%')) as storage_policies,
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity) as tables_without_rls;
```

- [ ] `select * from public.categories order by sort_order;` returns the four seeded categories.

## 4. Auth, accounts and services

- [ ] Authentication → URL Configuration: Site URL = staging address; add `<staging-address>/auth/confirm` (and `<staging-address>/**`) to Redirect URLs. `NEXT_PUBLIC_SITE_URL` must be the same address, or password reset stays switched off.
- [ ] Recommended email templates (Authentication → Email Templates) so links also work when opened on another device:
  - Confirm signup: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=signup`
  - Reset password: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery`
- [ ] Custom SMTP (Project Settings → Authentication → SMTP): host, port, user, password and sender address from your mail provider, entered only in the dashboard. A test confirmation email arrives.
- [ ] Register **customer A**, **customer B** and a **dedicated test admin** with addresses you control. Never promote a real customer.
- [ ] Promote only the test admin, by exact id, then check the list:
  ```sql
  update public.profiles set role = 'admin' where id = '<test-admin-user-id>';
  select id, role from public.profiles where role = 'admin';
  ```
- [ ] Razorpay Test Mode webhook → `https://<staging-address>/api/razorpay/webhook`, events `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`; auto-capture on.

## 5. Local checks before testing

`npm test` · `npm run lint` · `npx tsc --noEmit` · `npm run build` · `node scripts/verify-migrations.mjs`

## 6. Acceptance tests (record date, tester, PASS/FAIL, evidence)

### Customer
- [ ] C1 Register, confirm by email, sign in, sign out, sign in again; session survives a reload.
- [ ] C1b "Forgot your password?" sends an email; the link opens "Choose a new password"; the new password works and the old one does not.
- [ ] C1c An expired or reused email link shows "invalid or has expired".
- [ ] C2 Edit profile; add, edit, set default and delete an address.
- [ ] C3 Browse and filter published staging products; product images load.
- [ ] C4 Cart: add, change quantity, remove; survives a reload.
- [ ] C5 Contact and custom-stitching enquiries appear in the admin screens.
- [ ] C6 The sixth enquiry from one contact within an hour is politely refused.
- [ ] C7 Opening an order number in My Account shows items, address and payment.

### Admin
- [ ] A1 Signed-out visitor and customer A are both refused `/admin`.
- [ ] A2 Create and edit a category and a product; upload several images; set the primary; delete one; delete a product.
- [ ] A3 Non-image and over-5 MB uploads are refused.
- [ ] A4 Order list, status changes in the allowed order; a disallowed change (for example delivered → pending) is refused.
- [ ] A4b Open an order in Admin, save an internal note, confirm the customer cannot see it.
- [ ] A5 Cancel a paid order: stock returns once, payment shows "Refund required"; record initiated then completed with a test refund reference.

### Checkout and payment (Razorpay test methods only)
- [ ] P1 Place an order: correct items and total, status Pending, stock reduced once.
- [ ] P2 Successful test payment: order Confirmed, cart cleared, one captured payment.
- [ ] P3 Failed payment and closed window: order stays Pending, cart kept, retry works.
- [ ] P4 Reload during checkout does not create a second order.
- [ ] P5 "Pay now" from My Account pays an existing pending order.
- [ ] P6 Webhook delivered and marked successful in Razorpay; re-sending it changes nothing.
- [ ] P7 Close the browser immediately after paying: the webhook alone confirms the order.
- [ ] P8 Cancel a pending order, then complete the still-open payment: order stays cancelled, refund required.
- [ ] P9 Manually run `select public.run_order_expiry(15, 10);` against an old pending order: cancelled, stock restored once.

### Reviews, settings and customers
- [ ] F1 Customer A submits a review; it is not public until an admin approves it; rejecting hides it; editing returns it to pending.
- [ ] F2 "Verified purchase" appears only for a delivered order.
- [ ] F3 Settings changes appear on header, footer, contact and home pages; a `javascript:` link is refused.
- [ ] F4 Compare-at price shows a discount; a value not above the price is refused; checkout charges the price.
- [ ] F5 Image reorder, publish toggle, product search, order search and filters, status history, dashboard figures.
- [ ] F6 Customer list and detail; customer A cannot open them.

### Reference photos, e-mail and jobs
- [ ] J1 A JPEG, PNG or WebP photo under 4 MB reaches the admin screen; a larger or disguised file is refused; its storage address is not publicly readable.
- [ ] J2 Both job endpoints refuse a missing or wrong secret.
- [ ] J3 Order, payment, status and contact e-mails arrive once each, also after re-sending the webhook.
- [ ] J3b Recording a refund e-mails the customer; a custom-stitching enquiry notifies the studio address, and a signed-in sender once a day.
- [ ] J4 With the provider key removed, nothing is marked sent.
- [ ] J5 The scheduler is created and `job_runs` shows real runs; an old unpaid order expires, a paid one does not.

### Isolation
- [ ] I1 Customer B cannot see A's orders, addresses or payments (UI, and opening A's `/checkout/pay/<id>` shows not found).
- [ ] I2 The browser's network tools show no service-role key or Razorpay secret.

## 7. Exit criteria and cleanup

- Every box in section 6 is PASS, or a documented decision accepts the exception.
- A backup and restore has been rehearsed (`docs/DEPLOYMENT.md` §6).
- Remove staging test data, or delete the staging project. Delete `.env.development.local` when finished.
- Going to production is a separate, explicitly approved step. Live Razorpay keys are still rejected by the code.
