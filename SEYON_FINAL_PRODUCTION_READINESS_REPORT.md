# SEYON THREADLINE DESIGNS — Final Production Readiness Report

**Audit date:** 4 December 2026 · **Scope:** repository `D:\Seyon` and read-only probes of the real Supabase project (probes dated 4 December)

**Version control (updated after the audit):** the audited code is commit `6373728` on the local branch `seyon-website`. A follow-up commit on the same branch adds the staging checklist, a migration verification script, a `.gitignore` fix and these corrections (see `git log`). The repository has **no remote**: nothing has been pushed.

## Final decision: **NOT READY TO DEPLOY**

The code builds, passes 325 automated tests, and the defects found in this audit are fixed. But on the real Supabase project **customers cannot place an order or pay**: migrations 06–10 are not applied, payment configuration is absent, the code refuses live payment keys, and registration, login and all signed-in and admin workflows have never been verified there.

Status key: **PASS** verified with evidence · **FIXED** corrected and retested · **FAIL** broken · **BLOCKED** needs external access or approval · **NOT TESTED** no actual verification.

## 1. Architecture

| Layer | Implementation |
|---|---|
| Web | Next.js 16.4.6 (App Router, Cache Components), React 19.3, TypeScript, Tailwind 4 |
| Auth | Supabase Auth via `@supabase/ssr`; `src/proxy.ts` (session refresh, early redirect); `src/lib/auth/dal.ts` (authorization, role read from the database) |
| Data | Supabase PostgreSQL, migrations `supabase/migrations/…01`–`…10`; RLS on every table; order, stock and payment logic in `SECURITY DEFINER` functions |
| Storage | `product-images` bucket (public read, admin write, 5 MB, image types only) |
| Payments | Razorpay **test mode only**: server actions, HMAC verification, webhook `POST /api/razorpay/webhook` |
| Routes | Public: `/`, `/about`, `/collections`, `/products/[slug]`, `/custom-stitching`, `/contact`, `/cart`, `/login`, `/register`. Signed in: `/account`, `/checkout`, `/checkout/pay/[orderId]`. Admin: `/admin` (products, categories, orders, enquiries) |

## 2–3. Features inspected and test status

"Local DB" means a real PostgreSQL engine on this computer (PGlite or PostgreSQL 19) with Supabase's `auth` and `storage` parts stubbed. It is **not** Supabase. "Mock" means fake Supabase and Razorpay servers.

### Customer
| Feature | Status | Evidence |
|---|---|---|
| Registration | NOT TESTED (end to end) | On 2 Dec a real sign-up created an unconfirmed user. No confirmation email arrived. |
| Login / logout / session | BLOCKED on real project | Needs a confirmed account. Redirect behaviour for signed-out visitors: PASS. |
| Password reset | FAIL (not implemented) | No page or action exists. |
| Profile and addresses | NOT TESTED in a real browser session | Local DB: ownership rules PASS. |
| Browsing, product pages, categories | PASS | Production build, crawl of 15 URLs, no broken links. The data shown is the **sample catalogue** (0 products published). |
| Product images from Storage | NOT TESTED | No images exist. |
| Search / category filtering | PASS (earlier browser session, sample data) | Sorting is not implemented. |
| Shopping cart | PASS / FIXED | Persists across pages; hydration mismatch fixed. |
| Checkout validation and order creation | **FAIL on real project** | `create_customer_order` and related objects do not exist there. Local DB: PASS. Mock browser journey: PASS. |
| Order history | NOT TESTED on real project | Local DB and mock: PASS. There is no separate order-detail page (only the payment page for pending orders). |
| Payment and payment status | BLOCKED | No keys, no service-role key, migrations absent. Mock and local DB: PASS. |
| Reviews and ratings | NOT TESTED (no user interface) | Table and access rules only. |
| Contact and custom-stitching enquiries | PASS (2 Dec, real project) | Both forms reported success. Reading the rows back needs an admin session. The reference image is **not stored**. |

### Admin
| Feature | Status | Evidence |
|---|---|---|
| Access restriction | PASS (signed out, real config) / PASS (customer, mock and local DB) | Never exercised with a real admin account. |
| Dashboard, product CRUD, category CRUD, image upload | NOT TESTED on real project | Local DB create, edit, image row, delete: PASS. |
| Order management and status changes, refunds record | NOT TESTED on real project | Local DB: PASS. |
| Enquiry management | NOT TESTED on real project | Local DB: PASS. |
| Customer management, site settings screen, order notes screen | NOT TESTED (not implemented) | |

### Phase 8 journeys
| Step | Local DB | Mock browser | Real project |
|---|---|---|---|
| Register and log in | PASS (trigger and role rules) | session stubbed | BLOCKED |
| Browse, cart | PASS | PASS | PASS (sample data only) |
| Checkout creates correct order and items | PASS | PASS | **FAIL** |
| Payment verified server-side | PASS | PASS (stubbed Razorpay window) | BLOCKED |
| Customer sees order; admin processes; customer sees new status | PASS | partly | NOT TESTED |
| Customer cannot see another's data | PASS | — | NOT TESTED (anonymous denial: PASS) |
| Admin product create / edit / image / delete | PASS | — | NOT TESTED |

## 4–5. Database security, RLS and permissions

### Real Supabase project (read-only probes, today)
| Check | Result |
|---|---|
| Migrations 01–05 applied | PASS (objects present) |
| Migrations 06–10 applied | **FAIL** — `order_stock_reservations`, `razorpay_orders`, `payment_webhook_events` and the order functions are absent |
| Anonymous reads of `profiles`, `customer_addresses`, `orders`, `order_items`, `payments`, both enquiry tables, `order_admin_notes` | PASS (all denied, 42501) |
| Anonymous catalogue reads | PASS (4 categories; 0 products, images, reviews, settings) |
| Storage `product-images` | PASS (readable, empty) |
| Auth settings | Sign-up enabled, e-mail confirmation required, e-mail provider only |
| Default privileges, TRUNCATE/TRIGGER/REFERENCES, signed-in and admin policies | **BLOCKED** — cannot be read with the public key. Run `supabase/audit/privileges_readonly.sql`. |

### Intended state after migrations 01–10 (local DB)
| Table | anon | signed-in customer | admin | Status |
|---|---|---|---|---|
| profiles | none | read own; update name and phone only | read all | PASS |
| customer_addresses | none | full control of own | read all | PASS |
| categories, products, product_images | read active/published | read | manage | PASS |
| orders | none | read own | read, change status (guarded) | PASS |
| order_items, payments, razorpay_orders | none | read own | read | PASS (server writes only) |
| order_stock_reservations | none | none | read | PASS |
| order_admin_notes | none | none | manage | PASS |
| payment_webhook_events | none | none | none (server only) | PASS |
| reviews | read approved | own, unapproved | moderate | PASS |
| site_settings | read | read | manage | PASS — never store secrets here |
| contact_enquiries, custom_stitching_enquiries | insert only | insert | read and manage | PASS |

Also verified locally: RLS on every table, no views or partitioned tables, every `SECURITY DEFINER` function pins `search_path`, no dynamic SQL, no authorization from session settings, only `is_admin()` is callable anonymously (plus trigger functions that cannot be called through the API), role self-promotion blocked, order status transitions guarded, stock restored exactly once.

**Platform boundary:** on Supabase, anything able to run arbitrary SQL inside a request could `SET ROLE service_role`. The protection is that clients can only use the REST API. Never add a function that runs caller-supplied SQL.

## 6–9. Vulnerabilities, errors, root causes and fixes (this audit)

| # | Severity | Problem | Root cause | Fix | Status |
|---|---|---|---|---|---|
| 1 | High | Open redirect: `/login?next=%2F%09%2Fevil.example` sent users off-site after sign-in | `safeNextPath` allowed tab and newline, which browsers strip | Reject control characters and backslashes, verify same origin (`lib/auth/safe-next.ts`) | FIXED (unit tests and running server) |
| 2 | Medium | Script injection through structured data: a product name containing `</script>` ran as HTML | `JSON.stringify` used inside `dangerouslySetInnerHTML` | `serializeJsonLd` escapes `< > &` and line separators | FIXED |
| 3 | Medium (unconfirmed on real project) | Broad Supabase default privileges would let API roles hold `TRUNCATE`, which RLS does not govern | No explicit revocation | Migration 10, rollback and read-only audit; tested against simulated broad defaults | FIXED in code · **not applied** |
| 4 | Low | Cart hydration error on every page with items | Late-hydrating subtrees saw the stored cart while the server rendered an empty one | `useCart` serves the server snapshot until its own subtree hydrates | FIXED (no hydration errors; mock checkout re-run) |
| 5 | Low | Dev error `Date.now()` while prerendering on signed-in pages | Auth client read the clock before the request was marked dynamic | `await connection()` in the server client | FIXED |
| 6 | Low | Sitemap invented the domain `seyonthreadline.example` and listed sample products | Fallback values | Empty without `NEXT_PUBLIC_SITE_URL`; database products only | FIXED |
| 7 | Low | `.env.example` could not be committed | `.env*` ignore rule | Added `!.env.example` | FIXED |
| 8 | Low | No branded 404 or error screen | Files missing | `not-found.tsx`, `error.tsx` | FIXED (404 verified; error screen not triggered in a browser) |
| 9 | Hardening | No content security or HSTS header; framework banner shown | Config | Narrow CSP, HSTS, banner off | FIXED (headers verified; real Razorpay window not tested with this CSP) |
| 10 | Doc | Deployment guide implied live keys could be enabled | Inaccurate text | Corrected; backup and pre-launch sections added | FIXED |

Earlier phases (already fixed and still covered by tests): spoofable service-role check in order cancellation, customers able to read internal notes, missing API grants, paid-order cancellation without refund flag.

Other checks: SQL injection (query builder and parameterised functions) PASS by review · CSRF (Next.js server-action origin check) PASS by design, not separately attacked · IDOR PASS in local DB tests · secrets in browser bundle PASS · hardcoded keys outside test fixtures: none · logs contain no secrets PASS by review and tests · upload restrictions PASS at bucket level locally.

## 10–11. Tests and build (actual results, final run)

| Command / check | Result |
|---|---|
| `npm test` | **325 passed, 0 failed, 0 skipped** |
| Composition | 27 earlier regression · 43 mock service · 24 payment logic · 19 + 24 + 134 + 10 local-DB (payments, lifecycle, authorization matrix, privileges and journeys) · 20 + 15 static security · 9 hardening |
| `npm run lint` | PASS |
| `npx tsc --noEmit` | PASS |
| `npm run build` | PASS (34 pages generated) |
| `npm audit` / `npm ls` | 0 vulnerabilities / tree valid |
| `node scripts/realpg-concurrency.mjs` (real local PostgreSQL, concurrent connections, migrations 01–10) | 48 passed, 0 failed |
| Production server crawl | 15 URLs, no broken links; protected routes redirect; webhook returns 503 unconfigured and 405 on GET |
| Accessibility basics and mobile (10 public pages at 375 px and 1280 px) | PASS: no horizontal overflow, one `h1`, labelled controls, alt text, no duplicate ids. This is **not** a full WCAG or screen-reader audit. |
| Server log during production crawl | no errors |
| Bundle and source secret scan | PASS |
| Backup and restore | **NOT TESTED** (no `pg_dump` available; procedure documented only) |
| Real Razorpay payment, webhook delivery | NOT TESTED |
| HTTPS, domain, hosting configuration | NOT TESTED |

## 12. Remaining issues

### Critical (block launch)
1. Migrations 06–10 are not applied to the real project, so ordering does not work.
2. `SUPABASE_SERVICE_ROLE_KEY` and all four Razorpay variables are absent.
3. Live payments are impossible by design: `rzp_live_` keys are rejected and there is no enable switch. Taking real money needs a reviewed code change after test-mode verification.

### High
4. Signed-in customer and admin workflows have never been verified on real Supabase.
5. E-mail delivery: confirmation is required and the built-in mailer did not deliver and hit its rate limit. Custom SMTP is needed.
6. No password reset.
7. The storefront shows **sample placeholder designs** because no products are published; photography, contact details and WhatsApp number are not configured.
8. The code is committed **only on this computer** (branch `seyon-website`, no remote), so there is no off-machine copy and no source for a hosting platform to deploy from.
9. No tested backup or restore.

### Medium
10. No rate limiting on enquiry forms, sign-in (beyond Supabase) or the webhook.
11. Unpaid orders hold stock until expiry is scheduled (not enabled).
12. No auth callback route: confirming e-mail leaves the customer signed out.
13. `NEXT_PUBLIC_SITE_URL` unset (empty sitemap).
14. Custom-stitching reference image is not stored.
15. No screens for reviews, customer management, site settings or order notes; refunds are manual.

### Low
16. Unknown product slugs return a "soft" 404 (status 200 with the 404 page).
17. Test data remains on the real project: two `[TEST]` enquiries and one unconfirmed test user.
18. Cancelling a paid order restores stock automatically; check physically used materials by hand.
19. Development-only note from Next's instant-navigation validator when a non-admin is redirected from `/admin`.

## 13. Required manual actions (in order)

1. Create a private remote repository and push `seyon-website` (done locally: committed; not pushed).
2. Create a **separate staging** Supabase project and follow `docs/STAGING_CHECKLIST.md` (migrations 01–10, `seed.sql`, verification queries, acceptance tests).
3. Put staging values and Razorpay **test** keys in `.env.local` yourself; configure the webhook (see `docs/PAYMENTS.md`).
4. Set up custom SMTP and the Auth URL settings.
5. Create a test customer and a dedicated test admin; run the Phase 8 journeys, including upload, refund recording and cross-customer checks.
6. Take a backup and rehearse a restore (`docs/DEPLOYMENT.md` §6).
7. Decide on password reset, rate limiting and expiry scheduling.
8. Only then: back up production, apply 06–10, publish real products, remove test data, and make the reviewed live-payment change.

## 14. Deployment configuration checklist

See `docs/DEPLOYMENT.md` §2 (variables) and §7 (pre-launch checklist).

| Item | Status |
|---|---|
| Supabase URL and publishable key locally | PASS |
| Service-role key, Razorpay variables | BLOCKED (absent) |
| Site URL, WhatsApp number | BLOCKED (absent) |
| Auth redirect URLs, SMTP | NOT TESTED |
| CORS / allowed origins | NOT TESTED on a host (server actions are same-origin; no custom CORS) |
| Storage bucket and policies | PASS present on real project; policies for signed-in roles NOT TESTED there |
| Error pages | FIXED |

## 15. Changes in this audit

**New:** `supabase/migrations/20260101000010_least_privilege.sql` (not applied), `supabase/rollback/…10…rollback.sql`, `supabase/audit/privileges_readonly.sql`, `src/lib/auth/safe-next.ts`, `src/lib/json-ld.ts`, `src/app/not-found.tsx`, `src/app/error.tsx`, `src/lib/__tests__/production-hardening.test.ts`, `src/lib/__tests__/production-privileges-sql.test.ts`, this report.

**Modified:** `src/lib/auth/dal.ts`, `src/lib/supabase/server.ts`, `src/context/CartContext.tsx`, `src/components/checkout/CheckoutClient.tsx`, `src/app/page.tsx`, `src/app/products/[slug]/page.tsx`, `src/app/sitemap.ts`, `next.config.ts`, `.gitignore`, `docs/DEPLOYMENT.md`, `docs/SECURITY.md`, `scripts/realpg-concurrency.mjs`.

**Migration 10, why and impact:** removes `TRUNCATE`, `REFERENCES`, `TRIGGER` and unused privileges from API roles and stops new objects being exposed automatically. No application operation depends on what it removes (customer and admin journeys pass after it under simulated broad defaults). Reversible with the rollback file. Future migrations must grant explicitly.

**Safety:** no production data was modified or deleted, nothing was deployed, no payment or refund was made, `.env.local` was not changed, and no secret values were printed.

## Is SEYON ready for production deployment?

**No — NOT READY TO DEPLOY.** It is ready for the next step: a verification run on a separate staging project.

---

## Addendum: follow-up after commit 6373728

| Item | Result |
|---|---|
| Changes found after `6373728` before this follow-up | none (clean tree, no stashes) |
| Secret scan of every blob in all commits | PASS: no findings outside three fake test-fixture keys |
| `.gitignore` | FIXED: database dumps and credential files were **not** ignored, although the deployment guide produces `seyon.dump` |
| Migrations 01-10 order, schema changes, re-runs, upgrade from 01-05 with data, rollback of 10 | PASS on in-memory PostgreSQL (`scripts/verify-migrations.mjs`); not run on Supabase |
| Re-run safety | 01-03 refuse a second run and change nothing; 04-10 are safe to re-run |
| Staging checklist | `docs/STAGING_CHECKLIST.md` |

The final decision is unchanged: **NOT READY TO DEPLOY** until the staging acceptance tests have passed on a real staging project.
