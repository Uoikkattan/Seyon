# SEYON Threadline Designs: Final Release Audit (4 December 2026)

Branch `seyon-website`. **Verdict: NOT safe to deploy to production.** Nothing was deployed, pushed, migrated or seeded during this audit. No database was written. `.env.local` was not edited.

## 1. Completion: 72 % (34.5 of 48 items)

Method: every item counts 1. Done = 1, partly done = 0.5, not done or not verified = 0. This counts items, not effort or risk; the open items are the ones that decide whether the shop can take orders.

| Group | Items | Score |
|---|---|---|
| Storefront and account (code, tested locally) | audit; home; catalogue; product page; cart; navigation; customer isolation; auth pages; reviews | 9 / 9 |
| Admin (code, tested locally) | dashboard; products; categories; orders; customers; settings; enquiry lists; reference photos | 8 / 8 |
| Commerce and jobs (code, tested locally) | checkout; payment code; webhook and refunds; e-mail code; expiry job | 5 / 5 |
| Database and quality | migrations and rollbacks; migration verification; security review; tests; concurrency; lint, types, build; responsive; documents | 8 / 8 |
| Release preparation | Meta feed code; deployment checklists | 2 / 2 |
| Partial | browser testing (signed-out only on real staging); SEO and performance (no Lighthouse); policy pages (drafts) | 1.5 / 3 |
| External and live | staging settings; staging migrations; staging seed; real auth; real test payment; real e-mail; backup restore; hosting and scheduler; Meta Commerce connection; owner content and approved policies; live payments; production database upgrade; production deployment | 1 / 13 |
| **Total** | | **34.5 / 48** |

An earlier report said 79 % (32.5 / 41). The figure is lower because seven release items were added to the scope, not because anything regressed.

## 2. Completed features (implemented and tested locally)

"Tested locally" means automated tests, local PostgreSQL with Supabase parts stubbed, mock servers, or signed-out browsing. **None of the signed-in, upload, payment or e-mail flows has run against a real Supabase, Razorpay or e-mail account.**

- Storefront: home, collections with search, filters, sorting and paging, product pages, cart, 404 page.
- Account: register, sign in, sign out, password reset, profile, addresses, order history and detail.
- Checkout and payments (Razorpay **Test Mode only**): order creation with stock reservation, signature checks, webhook, expiry, refund tracking.
- Reviews with moderation; contact and custom-stitching enquiries; private reference photos.
- Admin: dashboard, products and images, categories, orders, customers (read-only), enquiries, reviews, site settings.
- E-mail outbox with templates, protected job endpoints, rate limits, security headers.
- Meta catalogue feed at `/feeds/meta-catalog.csv`.

## 3. Incomplete features and known limits

| Item | State |
|---|---|
| Real payments | **Impossible.** The code rejects live Razorpay keys on purpose |
| Privacy, terms, shipping, returns | Drafts with "Owner to confirm" markers |
| Products, photos, prices, contact details, address | Not provided; the shop shows labelled sample designs |
| Scheduled jobs | Endpoints exist; no scheduler is configured |
| Razorpay, e-mail, cron secrets | Empty in the local staging settings |
| Meta feed variants | Sizes and colours are not sent as separate items |
| Customer management | Read-only |
| Signed-out custom-stitching senders | Receive no e-mail |
| Rate limits | Per server instance; add host firewall rules |
| Content Security Policy | No `script-src` restriction |
| Approved reviews | Signed-in users can read the reviewer's account id |

## 4. Supabase staging migration status (`wzyocvuhjmreuomxajhe`)

**Not applied.** Read-only check during this audit: 0 tables or views exposed, 0 functions exposed, 0 storage buckets, 0 users.

- Supabase MCP: configured for staging with `read_only=true`; reports "Needs authentication". Terminal sign-in earlier failed with HTTP 422 (cause unknown).
- Prepared route: `supabase/setup/staging_all_in_one.sql` (migrations 01–14 and the seed, unchanged, one transaction, refuses a non-empty project, checks counts after each file). Tested on local PostgreSQL only.
- Rollback scripts exist for 10, 12, 13 and 14 only. See `DATABASE_MIGRATION_GUIDE.md`.

### Production (`krlvrbzhsqrncroagbrs`), anonymous read-only probe

Objects from 01 and 05 are present. Objects from 06, 07, 08, 12 and 13 are **missing**. The state of the other files cannot be determined anonymously. Visible: 4 categories, 0 products. **The current code must not be deployed against this database before it is upgraded.**

## 5. Seed status

Staging: **not seeded.** Production: not touched.

## 6. Database verification

| Check | Where | Result |
|---|---|---|
| Migrations 01–14, rollbacks, re-apply (`scripts/verify-migrations.mjs`) | local PGlite | 0 problems |
| All-in-one script: success, re-run refused, forced error keeps nothing | local PostgreSQL server | passed |
| Order, payment and stock concurrency | local PostgreSQL server | 55 passed, 0 failed |
| Expected final state: tables / functions / public policies / storage policies / tables without RLS | local | 19 / 35 / 35 / 6 / 0 |
| Tables, keys, indexes, policies, triggers, buckets, seed on staging | real Supabase | **NOT VERIFIED** (staging is empty) |

## 7. Test results (run during this audit)

| Check | Passed | Failed | Skipped |
|---|---|---|---|
| `npm test` (unit, integration, database, migration) | 416 | 0 | 0 |
| Concurrency | 55 | 0 | 0 |
| ESLint | clean | 0 | n/a |
| TypeScript (`tsc --noEmit`) | clean | 0 | n/a |
| Production build with staging public settings | 50 / 50 pages | 0 | n/a |
| `npm audit` (all and production-only) | 0 vulnerabilities | n/a | n/a |
| Bundle scan (44 static, 1107 server files) for secret keys, staging secret, production ref | 0 findings | n/a | n/a |
| Git history scan (306 blobs) and working tree scan (206 files) | 0 findings outside 3 fake test fixtures | n/a | n/a |

Route and API checks against the staging build: 19 internal links, none broken; 7 protected routes redirect signed-out visitors to sign-in; 4 unsafe `next=` values rejected; webhook without configuration returns 503, GET returns 405; both job endpoints return 503 while unconfigured; the feed returns 503 on empty staging. With mock product data the feed returned 200 with 1 item and 1 correctly excluded, and 503 when the product read failed. An unknown product address shows the not-found page with status 200.

Browser check on the local dev server: 14 pages at 375 and 1280 pixels, no horizontal overflow, one H1 each, no image without `alt`, no unlabelled field. The mobile menu opens. Console errors "Supabase read failed" are expected while staging is empty.

**Not tested:** real sign-up, sign-in and reset e-mails; uploads; Razorpay test payment; e-mail delivery; signed-in browser flows against a real database; tablet width in this run; Lighthouse; full accessibility audit; penetration test; backup and restore.

## 8. Security findings

- No secret found in Git history, the working tree or the built bundle.
- `.env*` (except the two empty templates), `.mcp.json`, database dumps and backups are ignored. This audit added `*.sqlite`, `*.sqlite3`, `*.db`, `supabase/.temp/` and `supabase/.branches/`.
- The GitHub repository is **public**. Make it private unless that is intended.
- Staging secret key: earlier, staging values were briefly saved into `.env.local` (since restored). If the app was built or run on another machine or host during that window, rotate the **staging secret key**. Nothing indicates the production secret was exposed. No key was rotated.
- Remaining hardening: see the limits in section 3.
- Production holds two "[TEST]" enquiries and an unconfirmed test user; left in place.

## 9. Environment configuration (no values shown)

| File | Used by | State |
|---|---|---|
| `.env.local` | `npm run dev`, `build`, `start` | **Production** address and publishable key only |
| `.env.development.local` | `npm run dev` only (overrides `.env.local`) | Staging address, publishable key, secret key, `http://localhost:3000`. Razorpay, WhatsApp, contact, address, e-mail and cron values empty |
| `.env.example`, `.env.staging.example` | templates | committed, no secrets |

Checks passed: staging file has no production reference; publishable key differs from production; no secret key in a `NEXT_PUBLIC_` variable.

**Warning:** a plain `npm run build` or `npm start` on this computer reads `.env.local`, which is production. The build in this audit injected staging public values instead. `RAZORPAY_API_BASE_URL` is a test-only override, ignored in production and limited to localhost; do not set it on a host.

## 10. Deployment readiness: NOT READY

Target (from `DEPLOYMENT.md`): Vercel with Supabase and Razorpay. No host is configured in this repository (no `vercel.json` or `.vercel`). Whether a host is connected to the GitHub repository is unknown; if one is, a push may deploy automatically, so check before pushing.

### Host settings

Framework Next.js; install `npm ci`; build `npm run build`; Node.js 20.9 or newer (tests were run on Node 24). The build needs outbound access to `fonts.googleapis.com`.

### Production variables (set in the host; never copy staging values)

| Variable | Needed for |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | final HTTPS address; rebuild after changing |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | database and auth (public) |
| `SUPABASE_SERVICE_ROLE_KEY` | payments, webhook, jobs (server only) |
| `RAZORPAY_KEY_ID`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | payments; **test keys only are accepted** |
| `EMAIL_PROVIDER_API_KEY`, `EMAIL_FROM` | order and enquiry e-mails (Resend) |
| `CRON_SECRET` (16+ characters), `ORDER_EXPIRY_MINUTES` | scheduled jobs |
| `NEXT_PUBLIC_WHATSAPP_NUMBER`, `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_BUSINESS_ADDRESS`, other brand values | genuine owner details |

### Checklist

- [ ] **Supabase production:** backup of database and both buckets; restore rehearsed; privileges audit saved; missing migrations applied in order; verification `19 | 35 | 35 | 6 | 0`; admin list reviewed.
- [ ] **Authentication:** Site URL `https://<domain>`; Redirect URLs `https://<domain>/**` (covers `/auth/confirm`); custom SMTP; confirmation and reset e-mails arrive.
- [ ] **Origins:** serve the site and its forms from one domain, matching `NEXT_PUBLIC_SITE_URL`.
- [ ] **Razorpay:** test webhook at `https://<domain>/api/razorpay/webhook` with events `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`. Live use needs account activation **and a reviewed code change**.
- [ ] **E-mail:** sending domain verified (SPF, DKIM).
- [ ] **Jobs:** `/api/cron/expire-orders` about every 15 minutes and `/api/cron/dispatch-emails` about every 5, with `Authorization: Bearer <CRON_SECRET>`; check your host plan allows that interval.
- [ ] **Domain and HTTPS:** DNS points to the host, certificate valid; the app sends HSTS including subdomains, so confirm every subdomain can serve HTTPS.
- [ ] **After deploy:** smoke test; `/robots.txt` and `/sitemap.xml` show the real domain; Lighthouse; real phone check.
- [ ] **Meta feed:** `https://<domain>/feeds/meta-catalog.csv` returns 200.

### Rollback

Application: redeploy the previous build. Database: only the scripts in `supabase/rollback/` (order 14, 13, 12; the script for 10 widens access, so read the guide first); otherwise restore the backup. Stop schedulers before any restore. Never drop payment tables.

## 11. Instagram catalogue readiness (`@seyon.threadline.designs`)

Feed code and tests: ready. **Instagram Shopping: not active and not connected.** The feed cannot be used until there is a public HTTPS site, a migrated database and real published products with price, description, category and a JPEG or PNG photo. Manual steps, rules and limits: `META_CATALOG.md`. Meta eligibility and approval, including availability for India, are not confirmed.

## 12. Task status and remaining blockers

| Task | Status | Blocker or approval needed |
|---|---|---|
| Local code, tests, build, scans, documents | Complete | none |
| Staging migrations and seed | **Blocked** | you run the script, or MCP sign-in works and you authorise staging writes |
| Staging verification and acceptance tests | Blocked | migrations; test Razorpay, e-mail and cron values |
| Real content and approved policies | Incomplete | owner information and legal review |
| Live payments | Blocked | Razorpay activation and a code change you approve |
| Commit and push to GitHub | Approved after this audit | pushed to branch `seyon-website`; no deployment |
| Hosting, domain, production database | Needs approval | all of the above |
| Meta Commerce connection | Blocked | live site, then manual steps in your Meta account |

## 13. Exact next steps for you

1. Copy the staging script:

   ```powershell
   Get-Content -LiteralPath D:\Seyon\supabase\setup\staging_all_in_one.sql -Raw -Encoding utf8 | Set-Clipboard
   ```

2. Open <https://supabase.com/dashboard/project/wzyocvuhjmreuomxajhe/sql/new>, confirm the address contains `wzyocvuhjmreuomxajhe`, paste, run **once**.
3. Success is one row: `SEYON staging setup complete`, `19 | 35 | 35 | 6 | 0`, two buckets, 4 categories. If there is an error, do not run it again; send the message.
4. Then read-only verification, an admin account, and the acceptance tests in `STAGING_CHECKLIST.md` §6, with Razorpay test, e-mail and cron values entered by you in `.env.development.local`.
5. Provide real products, photos, contact details and policy decisions.
6. Then a preview deployment connected to **staging** can be considered.
7. Production (backup, migrations, deployment, domain, live payments) only after staging passes, each with your approval.
