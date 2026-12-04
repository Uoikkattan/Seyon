# SEYON payments — operations guide (Razorpay TEST mode)

Test mode only. `rzp_live_…` keys are rejected by the app. Nothing here is deployed or scheduled by the repository.

## Required environment (put values in `.env.local`, never in git or chat)

| Variable | Notes |
|---|---|
| `RAZORPAY_KEY_ID` | Test key id (`rzp_test_…`) |
| `RAZORPAY_KEY_SECRET` | Server-side only |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Must equal `RAZORPAY_KEY_ID` (public) |
| `RAZORPAY_WEBHOOK_SECRET` | Server-side only, ≥ 8 characters |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side only. Required: confirmation and webhooks run without a user session |

## Migrations (apply in order, on a non-production project first)

`…06_create_order_rpc` → `…07_razorpay_payments` → `…08_payment_lifecycle` → `…09_order_transition_guard`.
Migrations 01–05 must already be applied. None of 06–13 have been applied to any remote database by this repository. Later files: `docs/DATABASE_MIGRATION_GUIDE.md`.

## Payment flow in one paragraph

Place Order creates a `pending` order and reserves stock (06). *Pay now* creates (or reuses) one Razorpay order for that internal order using the **database** total. After Razorpay Checkout, the server verifies the HMAC signature and fetches the payment from Razorpay, then one database function marks the payment captured and the order `confirmed` under the order row lock. The webhook does the same independently and is deduplicated by event id. Stock is reserved once at order creation and is never changed by payment.

## Resuming payment

My Account → a pending order has **Pay now** (`/checkout/pay/<orderId>`). Only the owner can open it; only `pending` orders can be paid; the Razorpay order is reused; no new internal order is created and the cart is untouched.

## Expiry of unpaid orders

`public.expire_unpaid_orders(ttl_minutes default 60, limit default 100)` (service role only) cancels **pending** orders older than the TTL that have **no authorized or captured payment**, restoring stock exactly once through the same function customers use. Orders a payment or cancel is currently handling are skipped (`skip locked`). A payment that completes *after* expiry is recorded as captured, the order stays cancelled, and the payment is flagged for refund.

Not scheduled by default. Either call `POST /api/cron/expire-orders` from a scheduler (`docs/ENVIRONMENT_SETUP.md` §7) or, after review on a **non-production** project with `pg_cron` (migration 13 adds the logging wrapper):

```sql
select cron.schedule('expire-unpaid-orders', '*/15 * * * *', $$select public.run_order_expiry(60, 100)$$);
```

## Manual refund workflow (nothing is refunded automatically)

A payment is flagged **Refund required** when money was captured but the order is cancelled/expired, when a second payment lands on an already-paid order, or when a paid order is cancelled by an admin.

1. Admin → **Orders**. Flagged payments show *Refund required*.
2. In the Razorpay **Test Mode** dashboard, open the payment and issue the refund there.
3. Back in Admin → Orders, enter the Razorpay refund id (`rfnd_…`) and choose **Refund initiated**, then later **Refund completed** once Razorpay shows it processed.
4. The record is forward-only; the same refund reference cannot be reused; the payment's own status is never rewritten, and the app never claims a refund happened that an admin did not record.

`refund.*` webhooks are acknowledged and ignored; they do not change anything.

## Authorization model (read before touching the SQL)

* Who may call a function is decided by **GRANT/REVOKE** plus `auth.uid()` ownership checks and `is_admin()` (which reads `profiles.role`). **Never** by a session setting (`request.jwt.claim.*`, custom GUCs) or `current_user`: any session can call `set_config()`, so such checks are forgeable. An earlier version of the cancel function did this and was replaced; automated tests fail if any migration reintroduces it.
* One internal cancellation core (`_cancel_order_internal`, executable by nobody) sits behind three entry points: `cancel_order_and_restore_stock` (signed-in owner or admin, pending only), `service_cancel_order` (service role only), and `admin_cancel_order` (admin only, also cancels paid / in-production / ready orders). Expiry uses the core directly.
* Order status changes are guarded in the database (migration 09): forward moves only, `cancelled` and `delivered` are terminal, and a plain `UPDATE` cannot cancel an order that still holds reserved stock. Cancelling a paid order restores its reserved stock once and flags the payment for refund.
* **Platform boundary:** Supabase's login role (`authenticator`) is a member of `service_role`, so anything able to run **arbitrary SQL** inside a request could `SET ROLE service_role`; no function can defend against that. The boundary is that clients can only reach PostgREST (no SQL, and `set_config` is not exposed). Keep it that way: never add a function that executes caller-supplied SQL, and never expose `pg_catalog`.

## Webhook setup

Razorpay Dashboard (Test Mode) → Webhooks → URL `https://<public-host>/api/razorpay/webhook`, secret = `RAZORPAY_WEBHOOK_SECRET`, events `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`. Razorpay does not accept localhost or ngrok URLs, so use another tunnel for local testing. Keep **auto-capture** enabled (default); manual-capture accounts leave payments "authorized" and orders unconfirmed.

## Staging database

Create a separate, disposable Supabase project (never production) and run migrations 01–13 + `seed.sql` in its SQL editor. A real local PostgreSQL concurrency check (no Supabase) can be run with:

```powershell
npm i --prefix $env:TEMP\realpg embedded-postgres pg
$env:REALPG_MODULES="$env:TEMP\realpg"; node scripts/realpg-concurrency.mjs
```
