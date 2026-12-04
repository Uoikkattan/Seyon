# SEYON THREADLINE DESIGNS — Deployment Guide (Vercel + Supabase + Razorpay)

This guide covers deploying SEYON Threadline Designs to Vercel with Supabase and Razorpay **without exposing secrets**.

## 1. Prerequisites

- **Vercel** project connected to this repository (Node.js 20+, Next.js 16.4.6).
- **Supabase** project (separate staging project first; never test against production).
- **Razorpay** account (Test Mode keys `rzp_test_...`). **Live payments are not possible yet:** `src/lib/payments/config.ts` rejects live keys and there is no switch to enable them. Going live needs a deliberate, reviewed code change.

## 2. Environment Variables

Configure these in **Vercel → Project Settings → Environment Variables** (never commit `.env.local`):

| Variable | Visibility | Notes |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | Public | Canonical HTTPS site URL (e.g. `https://seyon.example.com`) |
| `NEXT_PUBLIC_ANNOUNCEMENT_TEXT` | Public | Top announcement bar copy |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | Public | Digits only, international format (e.g. `919876543210`). Leave empty to keep placeholder mode. |
| `NEXT_PUBLIC_WHATSAPP_DEFAULT_MESSAGE` | Public | Default WhatsApp greeting |
| `NEXT_PUBLIC_INSTAGRAM_HANDLE` | Public | Official Instagram handle |
| `NEXT_PUBLIC_INSTAGRAM_URL` | Public | Official Instagram URL |
| `NEXT_PUBLIC_CONTACT_EMAIL` | Public | Optional studio email |
| `NEXT_PUBLIC_BUSINESS_ADDRESS` | Public | Optional studio address |
| `NEXT_PUBLIC_LOGO_SRC` | Public | Optional `/images/...` logo path |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Supabase project URL (`https://<ref>.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Supabase anon/publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-only** | Never prefix with `NEXT_PUBLIC_`. Used for payment verification and webhooks. |
| `RAZORPAY_KEY_ID` | Server-only | `rzp_test_...` (must match `NEXT_PUBLIC_RAZORPAY_KEY_ID`) |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Public | `rzp_test_...` |
| `RAZORPAY_KEY_SECRET` | **Server-only** | Razorpay API secret |
| `RAZORPAY_WEBHOOK_SECRET` | **Server-only** | Minimum 8 characters; must match Razorpay webhook settings |
| `EMAIL_PROVIDER_API_KEY` | **Server-only** | Resend API key |
| `EMAIL_FROM` | Server-only | Verified sender address |
| `CRON_SECRET` | **Server-only** | 16+ characters; protects `/api/cron/*` |
| `ORDER_EXPIRY_MINUTES` | Server-only | Default 60 |

## 3. Supabase Setup

1. **Apply migrations 01–14 in exact numeric order** (details: `docs/DATABASE_MIGRATION_GUIDE.md`) in the Supabase SQL Editor (or via `supabase db push` against staging):
   - `20260101000001_schema.sql`
   - `20260101000002_rls.sql`
   - `20260101000003_storage.sql`
   - `20260101000004_grants.sql`
   - `20260101000005_admin_note_privacy.sql`
   - `20260101000006_create_order_rpc.sql`
   - `20260101000007_razorpay_payments.sql`
   - `20260101000008_payment_lifecycle.sql`
   - `20260101000009_order_transition_guard.sql`
   - `20260101000010_least_privilege.sql` (run `supabase/audit/privileges_readonly.sql` before and after; rollback in `supabase/rollback/`)
   - `20260101000011_enquiry_throttle.sql` (public enquiry flood limit)
   - `20260101000012_storefront_features.sql`
   - `20260101000013_notifications_and_jobs.sql`
   - `20260101000014_notification_coverage.sql`
2. **Seed categories** (optional for staging): run `supabase/seed.sql`.
3. **Authentication URLs** (Supabase Dashboard → Authentication → URL Configuration):
   - **Site URL**: `https://<your-domain>`
   - **Redirect URLs**: `https://<your-domain>/**`
4. **Storage**: Migration `03_storage.sql` creates the `product-images` public-read bucket with admin-only writes and a 5 MB / image MIME type limit.
5. **Admin user promotion**: Register normally via `/register`, then promote the user in the Supabase SQL Editor (never via client metadata):
   ```sql
   update public.profiles set role = 'admin' where id = '<user-uuid>';
   ```
6. **Scheduled jobs** are not active until you create them (`docs/ENVIRONMENT_SETUP.md` §7). `pg_cron` alternative for expiry, after review:
   ```sql
   select cron.schedule('expire-unpaid-orders', '*/15 * * * *', $$select public.run_order_expiry(60, 100)$$);
   ```

## 4. Razorpay Webhook Configuration

In Razorpay Dashboard (Test Mode) → **Account & Settings → Webhooks**:
- **Webhook URL**: `https://<your-domain>/api/razorpay/webhook`
- **Secret**: Same value as `RAZORPAY_WEBHOOK_SECRET`
- **Active Events**: `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`

## 5. Build & Verification Commands

```bash
npm test
npm run lint
npx tsc --noEmit
npm run build
```

Note: `next build` downloads `Cormorant Garamond` and `Plus Jakarta Sans` via `next/font/google`, so the build environment (including Vercel) requires outbound HTTPS access to `fonts.googleapis.com`.

## 6. Backups and Restore (NOT YET TESTED)

No backup or restore has been exercised for this project. Before launch:

1. In Supabase → **Database → Backups**, confirm which backups your plan includes (free projects may include none) and enable Point-in-Time Recovery if the plan offers it.
2. Take a logical backup from a machine with the PostgreSQL client tools, using the connection string from the dashboard (never paste it into chat or commit it):
   `pg_dump --format=custom --no-owner --file=seyon.dump "<connection string>"`
3. Storage objects (product photos) are **not** part of a database dump; copy the `product-images` bucket separately.
4. **Rehearse a restore** into a new, empty, non-production project (`pg_restore --no-owner --dbname="<staging connection string>" seyon.dump`), then compare row counts for `profiles`, `products`, `orders`, `order_items`, `payments` and run `supabase/audit/privileges_readonly.sql`.
5. Record the date and result. Until a rehearsal succeeds, treat restore as unproven.

## 7. Pre-launch checklist

- [ ] Source code committed to version control and pushed to a private repository.
- [ ] Migrations applied on staging, verified, then applied to production after a backup.
- [ ] All environment variables set in the host, including `NEXT_PUBLIC_SITE_URL`.
- [ ] Custom SMTP configured in Supabase Auth (the built-in mailer is heavily rate limited).
- [ ] At least one real product published (otherwise the storefront shows sample placeholders).
- [ ] Administrator account promoted; `select id, role from public.profiles where role = 'admin'` lists only intended ids.
- [ ] Edge rate limiting (host firewall) in addition to the built-in per-instance limits and the database enquiry throttle.
- [ ] Unpaid-order expiry scheduled, or a manual routine agreed.
- [ ] Test enquiries and test users removed.
