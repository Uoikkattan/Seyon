# SEYON — Environment setup

Values go in `.env.local` (local), `.env.development.local` (local against staging) or the host's environment settings. All three files are ignored by git. Never put a value in source code, a commit, a chat or a screenshot.

## 1. Requirements

- Node.js 20 or newer, npm
- A Supabase project (use a **separate staging project** for testing)
- Razorpay account in **Test Mode**
- For e-mail: a Resend account with a verified sending domain, and custom SMTP in Supabase Auth

## 2. Install and run

```powershell
npm install
```

```powershell
npm run dev
```

Production-style run: `npm run build`, then `npm start`. The build needs outbound HTTPS to `fonts.googleapis.com`.

## 3. Variables

Templates: `.env.example` (local) and `.env.staging.example` (staging).

| Variable | Secret | Needed for | When missing |
|---|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | no | canonical links, sitemap, password reset, e-mail links | sitemap is empty, password reset is switched off |
| `NEXT_PUBLIC_SUPABASE_URL` | no | accounts, data, admin | sample catalogue only |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | no | same | same |
| `SUPABASE_SERVICE_ROLE_KEY` | **yes** | payments, webhook, reference photos, jobs | those features report that they are unavailable |
| `RAZORPAY_KEY_ID` | no | payments (`rzp_test_…` only) | payment unavailable |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | no | must equal `RAZORPAY_KEY_ID` | payment unavailable |
| `RAZORPAY_KEY_SECRET` | **yes** | payment verification | payment unavailable |
| `RAZORPAY_WEBHOOK_SECRET` | **yes** | webhook (8+ characters) | webhook rejected |
| `EMAIL_PROVIDER_API_KEY` | **yes** | order and enquiry e-mail | nothing is sent; messages stay queued |
| `EMAIL_FROM` | no | sender address on a verified domain | same |
| `CRON_SECRET` | **yes** | job endpoints (16+ characters) | job endpoints answer 503 |
| `ORDER_EXPIRY_MINUTES` | no | unpaid-order age, 15–10080 | 60 |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | no | default WhatsApp number | WhatsApp buttons fall back to the contact page |
| `NEXT_PUBLIC_WHATSAPP_DEFAULT_MESSAGE` | no | default greeting | built-in greeting |
| `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_BUSINESS_ADDRESS` | no | default contact details | hidden |
| `NEXT_PUBLIC_INSTAGRAM_HANDLE`, `NEXT_PUBLIC_INSTAGRAM_URL` | no | default social link | built-in account name |
| `NEXT_PUBLIC_ANNOUNCEMENT_TEXT` | no | default announcement | built-in text |
| `NEXT_PUBLIC_LOGO_SRC` | no | default logo | built-in wordmark |

Business details saved in **Admin → Settings** replace the `NEXT_PUBLIC_*` defaults (needs migration 12). `NEXT_PUBLIC_*` values are fixed at build time; rebuild after changing them.

`RAZORPAY_API_BASE_URL` exists for local mock testing only. It is ignored in production and for any non-localhost address.

Generate a cron secret:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## 4. Supabase

1. Apply the migrations in order (`docs/DATABASE_MIGRATION_GUIDE.md`).
2. Authentication → URL Configuration: Site URL = site address; add `<site>/auth/confirm` and `<site>/**` to Redirect URLs.
3. Authentication → SMTP: configure your own sender. Confirmation and password-reset e-mails are sent by Supabase, not by this application.
4. Register an account on the site, then promote it (SQL Editor): `update public.profiles set role = 'admin' where id = '<user id>';`

Storage buckets are created by the migrations: `product-images` (public, 5 MB) and `custom-references` (private, 4 MB).

## 5. Razorpay (Test Mode)

Webhook URL `https://<site>/api/razorpay/webhook`; events `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`; auto-capture on. See `docs/PAYMENTS.md`. Live keys are rejected by the code.

## 6. Transactional e-mail

Database triggers (migrations 13 and 14) queue: order received; payment confirmed; order status change (in production, ready, shipped, delivered, cancelled); refund started or completed, when an admin records it; a contact acknowledgement (only when the contact field is an e-mail address, at most one per address per day); a custom-stitching acknowledgement to a signed-in customer (one per day); and a custom-stitching notice to the contact e-mail saved in Admin → Settings (at most one per hour). Anonymous custom-stitching senders give only a WhatsApp number, so they get no e-mail. Nothing is sent until a scheduler calls the dispatch endpoint **and** `EMAIL_PROVIDER_API_KEY` and `EMAIL_FROM` are set.

- Failed sends are retried up to 5 times with growing delays, then marked `failed`.
- Messages unsent for 72 hours are marked `skipped`.
- Check the queue: `select status, count(*) from public.email_outbox group by 1;`

## Supabase MCP (optional)

If you connect the Supabase MCP server, point `project_ref` at the **staging** project, keep `read_only=true` and enable only the feature groups you need (for example `docs,database,debugging`). `read_only` should not be assumed to restrict every tool group. `.mcp.json` is git-ignored.

## 7. Scheduled jobs — NOT ACTIVE until you set them up

| Endpoint | Does | Suggested interval |
|---|---|---|
| `/api/cron/expire-orders` | cancels unpaid pending orders older than `ORDER_EXPIRY_MINUTES`, restores stock, logs to `job_runs` | every 15 minutes |
| `/api/cron/dispatch-emails` | sends up to 20 queued e-mails | every 5 minutes |

Both accept GET or POST with header `Authorization: Bearer <CRON_SECRET>`. Responses: 200 success, 401 wrong secret, 503 not configured, 500 or 502 failure (alert on these).

Manual run from PowerShell (reads the secret from your session; do not type it into a saved script):

```powershell
Invoke-RestMethod -Method Post -Uri "$env:SITE/api/cron/expire-orders" -Headers @{ Authorization = "Bearer $env:CRON_SECRET" }
```

Scheduler options:

- **Vercel Cron:** add a `crons` entry in `vercel.json` for each path and set `CRON_SECRET` in the project. Check your plan's minimum interval first.
- **Any external scheduler** that can send the header.
- **Supabase `pg_cron`** (expiry only, no web request): `select cron.schedule('expire-unpaid-orders', '*/15 * * * *', $$select public.run_order_expiry(60, 100)$$);`

After enabling, confirm it really runs: `select job, ok, detail, created_at from public.job_runs order by id desc limit 5;`
