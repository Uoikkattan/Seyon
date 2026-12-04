# SEYON THREADLINE DESIGNS — Security Architecture

## 1. Secret Management
- `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` are **server-only** (`import "server-only"` in `src/lib/supabase/service-env.ts` and `src/lib/supabase/admin.ts`).
- Automated tests (`src/lib/__tests__/payments-security.test.ts`) verify that no client component or browser-exposed module references server-only secrets.
- `src/lib/payments/config.ts` rejects `rzp_live_...` keys while in Test Mode.

## 2. Authentication & Authorization
- `src/proxy.ts` performs optimistic session refresh and redirects unauthenticated users away from `/account`, `/checkout`, and `/admin`.
- Real authorization is enforced in `src/lib/auth/dal.ts` (`getSessionUser`, `requireUser`, `requireAdmin`), which verifies the JWT via `supabase.auth.getUser()` and reads `profiles.role` from the database.
- `safeNextPath` blocks open redirects (rejects `//`, backslashes, control characters and any URL that resolves off-origin).
- `profiles.role` is protected by both column-level `GRANT/REVOKE` (migration 04) and the `protect_profile_role` trigger (migration 01).

## 3. Database & Row Level Security (RLS)
- Every table in `public` has RLS enabled (migration 02 and later; verified by the database tests). Migration 10 removes `TRUNCATE`/`REFERENCES`/`TRIGGER` and unused privileges from the API roles.
- Customer tables (`customer_addresses`, `orders`, `order_items`, `payments`, `razorpay_orders`) restrict `SELECT` to `user_id = auth.uid()` or `is_admin()`.
- Internal admin notes live in `public.order_admin_notes` (admin-only RLS, migration 05).
- `payment_webhook_events` has RLS enabled with no client policies (`service_role` only).
- All `SECURITY DEFINER` functions set `search_path = ''`, avoid dynamic SQL (`EXECUTE`), and never authorize via spoofable session GUCs (`request.jwt.claim.*`, `current_user`).

## 4. Payment & Order Integrity
- Order totals are computed in PostgreSQL (`create_customer_order`) from `public.products.price_inr`; client-supplied prices are never trusted.
- Razorpay Checkout callbacks are verified with constant-time HMAC-SHA256 (`verifyCheckoutSignature`) AND a server-to-server Razorpay API lookup (`fetchPayment`) before `apply_razorpay_payment` confirms the order.
- Webhooks (`/api/razorpay/webhook`) enforce a 256 KB body limit (both `Content-Length` pre-check and byte-length check), verify `X-Razorpay-Signature` over the raw body before JSON parsing or DB access, and deduplicate by `X-Razorpay-Event-Id`.

## 5. HTTP Security Headers & Storage
- `next.config.ts` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`.
- `product-images` storage bucket enforces a 5 MB file limit, image MIME allowlist (`jpeg`, `png`, `webp`, `avif`), and admin-only write policies.
- `custom-references` is private (4 MB; JPEG, PNG, WebP). Only the server uploads, after checking the file's leading bytes; only admins read, through links that expire after 10 minutes. Browsers cannot attach a stored path to an enquiry.

## 6. Abuse limits
- In-memory per-instance limits on sign-in, registration, password reset and both enquiry forms (`src/lib/request-limits.ts`); best effort only.
- Database throttle on both public enquiry tables (migration 11), which also applies to direct API calls.
- Password reset links are built only from `NEXT_PUBLIC_SITE_URL`, never from request headers; the response does not reveal whether an account exists.

## 7. Reviews, settings, jobs and e-mail
- Review approval, author name and "verified purchase" are set by a database trigger; admins cannot rewrite a customer's text.
- Settings values are validated by type; links must be `https` or same-site.
- Admin list, search, statistics and reorder functions check `is_admin()` inside the database.
- `/api/cron/*` require a bearer secret of 16+ characters, compared in constant time.
- The contact acknowledgement contains nothing the sender typed and is limited to one per address per day.

## 8. Known Operational Limitations
- Signed-in users can read the account id attached to approved reviews (anonymous visitors cannot).
- The Content-Security-Policy does not restrict scripts (`script-src`).
- The 5 MB request body limit applies to every server action.
- In-app rate limits are per server instance.
- **Rate limiting**: Next.js / Vercel edge rate limiting (e.g., Vercel WAF or Upstash) is recommended in front of `/api/razorpay/webhook` and `/enquiries` in production.
- **Unpaid order expiry**: implemented (migrations 08 and 13, `/api/cron/expire-orders`) but not scheduled until an operator creates the schedule.
- **Refunds**: Manual refund tracking only (`admin_set_refund_status`); `refund.*` webhooks are acknowledged and ignored.
