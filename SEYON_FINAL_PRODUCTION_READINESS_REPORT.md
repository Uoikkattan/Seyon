# SEYON THREADLINE DESIGNS — Final Production Readiness Report

**Date:** 4 December 2026 · **Scope:** repository `D:\Seyon`, local test environments, and read-only probes of the real Supabase project.

## Final decision: **READY FOR GITHUB REVIEW**

The local release candidate is stable: every reproducible defect found is fixed and the full regression run passes. It is **not ready for production**. On the real Supabase project customers cannot order or pay (migrations 06–11 are not applied and payment configuration is absent), and no signed-in, admin or payment workflow has been verified against a real Supabase or Razorpay environment. A separate staging environment has been prepared on paper but does not exist yet.

Status key: **PASS** verified with evidence · **FIXED** corrected and retested · **FAIL** broken · **BLOCKED** needs external access or approval · **NOT TESTED** no actual verification.

Test environments, used in this report:
- **Local DB** — a real PostgreSQL engine on this computer (PGlite, or PostgreSQL 19 for concurrency) with Supabase's `auth` and `storage` parts stubbed. Not Supabase.
- **Mock** — fake Supabase and Razorpay servers on this computer. Not an integration test.
- **Real** — the existing Supabase project, read-only (plus two enquiries and one sign-up made on 2 December).

## 1. Branch and commits

| Item | Value |
|---|---|
| Branch | `seyon-website` (main line is `master`) |
| State at the start of this pass | clean tree at `03bb033` |
| Earlier commits (unchanged) | `75158c7` initial · `6373728` application · `03bb033` staging checklist |
| This pass | one new commit on top of `03bb033` (`git log`) |
| Remote | none — **nothing has been pushed or deployed** |

## 2. Architecture (unchanged)

| Layer | Implementation |
|---|---|
| Web | Next.js 16.4.6 (App Router, Cache Components), React 19.3, TypeScript, Tailwind 4 |
| Auth | Supabase Auth via `@supabase/ssr`; `src/proxy.ts`; `src/lib/auth/dal.ts` (role read from the database) |
| Data | Supabase PostgreSQL, migrations 01–11; RLS on every table; order, stock and payment logic in `SECURITY DEFINER` functions |
| Storage | `product-images` bucket (public read, admin write, 5 MB, image types only) |
| Payments | Razorpay **test mode only**: server actions, HMAC verification, webhook `POST /api/razorpay/webhook` |
| Routes | Public: `/`, `/about`, `/collections`, `/products/[slug]`, `/custom-stitching`, `/contact`, `/cart`, `/login`, `/register`, `/forgot-password`, `/reset-password`, `/auth/confirm`. Signed in: `/account`, `/account/orders/[id]`, `/checkout`, `/checkout/pay/[orderId]`. Admin: `/admin` (products, categories, orders, order detail, enquiries) |

## 3. Features inspected

| Feature | Local result | Real project |
|---|---|---|
| Public pages, navigation, product and category browsing | PASS | PASS with **sample catalogue** (0 products published) |
| Search and category filtering | PASS (earlier browser session) | NOT TESTED with real products |
| Sorting | NOT TESTED (not implemented) | — |
| Cart | PASS | PASS (browser only, sample data) |
| Registration | PASS (unit, local DB trigger) | NOT TESTED end to end (2 December: user created unconfirmed, no e-mail arrived) |
| Login, logout, session | PASS (mock, redirects) | BLOCKED (needs a confirmed account) |
| E-mail confirmation and password reset | FIXED — built; request, new-password and bad-link paths PASS on mock | NOT TESTED (needs SMTP and redirect URLs) |
| Profile and addresses | PASS (local DB ownership rules; page renders on mock) | NOT TESTED |
| Checkout and order creation | PASS (local DB, mock) | **FAIL** — database function absent |
| Order history and order detail | FIXED — detail page added; PASS on mock | NOT TESTED |
| Payment | PASS (local DB, mock) | BLOCKED |
| Contact and custom-stitching enquiries | PASS | Submission PASS (2 December). Reference image is **not stored** |
| Admin: products, categories, images, orders, notes, enquiries | PASS (local DB; pages on mock) | NOT TESTED (no admin account) |
| Reviews screens, site-settings screen, customer management | NOT TESTED (not implemented) | — |

## 4–7. Errors found, root causes, fixes

### This pass

| # | Severity | Problem | Root cause | Fix | Status |
|---|---|---|---|---|---|
| 1 | High | A customer who forgot a password had no way back in | Not built | Forgot and reset pages, server actions; reset link built only from `NEXT_PUBLIC_SITE_URL`; reply does not reveal whether an account exists | FIXED (unit, mock) |
| 2 | High | E-mail confirmation links had nowhere to land | No callback route | `/auth/confirm` handles both link styles; safe redirect target; bad links explained | FIXED (bad link verified on running server; real e-mail NOT TESTED) |
| 3 | Medium | Sign-in, registration and enquiry forms could be flooded; enquiry tables also through the public API | No limits | Per-instance limits in the app; database throttle (**migration 11**) | FIXED (unit, local DB) · migration **not applied** |
| 4 | Medium | Registration showed the provider's raw error text | Message passed through | Generic messages; clear "confirm your e-mail" message at sign-in | FIXED |
| 5 | Medium | Deleting a product removed its photos even if the database delete then failed | Wrong order of operations | Delete the row first, then the files | FIXED |
| 6 | Low | "Set default address" with an unknown id cleared the current default; deleting nothing reported success | Result not checked | Verify ownership first; check affected rows | FIXED |
| 7 | Low (SEO) | Every page declared the home page as its canonical address | Canonical set in the root layout | Moved to the home page | FIXED |
| 8 | Gap | No order detail for customers or admins; internal order notes had no screen | Not built | Two detail pages and an admin-only note form | FIXED (mock) |
| 9 | Low (dev only) | Development errors on every admin page ("data accessed outside Suspense") | Admin pages are rendered per request behind sign-in but were validated for instant navigation | Documented opt-out `instant = false` on the admin layout and pages; loading state added | FIXED (dev log: 0 errors over 16 requests) |
| 10 | Low | Test runs printed Node module-type warnings | Test resolver did not declare TypeScript files as modules | Declared in `scripts/test-resolve-hooks.mjs` (the warning's cause, not suppression) | FIXED |
| 11 | Tooling | No safe template for staging settings | — | `.env.staging.example` (empty values) | FIXED |

### Earlier passes (committed, still covered by tests)

Open redirect after sign-in; script injection through product structured data; spoofable service check in order cancellation; internal notes readable by customers; missing database grants; paid-order cancellation without a refund flag; broad default database privileges (migration 10, **not applied** remotely); cart hydration error; invented sitemap domain; database dumps not ignored by git; missing 404/error screens and security headers.

## 6. Files changed in this pass

**New:** `supabase/migrations/20260101000011_enquiry_throttle.sql`, `src/lib/rate-limit.ts`, `src/lib/request-limits.ts`, `src/app/auth/confirm/route.ts`, `src/app/forgot-password/page.tsx`, `src/app/reset-password/page.tsx`, `src/components/auth/PasswordForms.tsx`, `src/components/orders/OrderDetails.tsx`, `src/app/account/orders/[id]/page.tsx`, `src/app/admin/orders/[id]/page.tsx`, `src/app/admin/loading.tsx`, `.env.staging.example`, `src/lib/__tests__/checkout-sql.test.ts`, `src/lib/__tests__/release-hardening.test.ts`.

**Modified:** `src/lib/auth/actions.ts`, `src/components/auth/AuthForm.tsx`, `src/app/login/page.tsx`, `src/proxy.ts`, `src/app/robots.ts`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/enquiries/actions.ts`, `src/app/account/actions.ts`, `src/app/account/page.tsx`, `src/app/admin/actions.ts`, admin layout and pages, `scripts/verify-migrations.mjs`, `scripts/realpg-concurrency.mjs`, `scripts/test-resolve-hooks.mjs`, `.gitignore`, `docs/DEPLOYMENT.md`, `docs/SECURITY.md`, `docs/STAGING_CHECKLIST.md`, this report.

## 8–9. Tests executed and actual results (final run)

| Check | Result |
|---|---|
| `npm test` | **367 passed, 0 failed, 0 skipped** (325 earlier + 42 new) |
| `npm run lint` | PASS |
| `npx tsc --noEmit` | PASS |
| `npm run build` | PASS (39 pages) |
| `npm audit` | 0 vulnerabilities. `npm ls` reports two extraneous optional packages in local `node_modules`; package files are unchanged |
| `node scripts/verify-migrations.mjs` | PASS, 0 problems (Local DB) |
| `node scripts/realpg-concurrency.mjs` (migrations 01–11, concurrent connections) | **50 passed, 0 failed** (Local DB) |
| Production server crawl (real public configuration) | 15 URLs, no broken links; protected routes redirect; unknown page 404; webhook 503 unconfigured and 405 on GET; unsafe `next=` values rejected; no server errors |
| Public pages at 375, 768, 1280, 1440 px (13 pages, 52 checks) | PASS: no horizontal overflow, one `h1`, labelled controls, alt text, no failed resources |
| Signed-in, admin and cart pages at the same four widths (mock data) | PASS: no overflow, one visible `h1`, labelled controls. Lists held little or no data |
| Mock browser journey: password reset, customer order detail, another order id (404), admin note | PASS |
| Secret scan of all files in git history | PASS: only three fake keys inside test fixtures |
| Backup and restore | **NOT TESTED** (no `pg_dump` here) |
| Real Razorpay payment or webhook; real e-mail; HTTPS and hosting | **NOT TESTED** |

No test was removed, skipped or weakened, and no lint or type rule was disabled.

## 10. Database verification

### Local DB (migrations 01–11)
PASS: applies in order; 16 tables, 20 functions, 32 public and 4 storage policies, no table without RLS; upgrade from the real project's state (01–05 with data) preserves rows; 01–03 refuse a second run and change nothing, 04–11 are re-runnable; rollback of 10 works.

### Real project (read-only, this pass)
| Check | Result |
|---|---|
| Migrations 01–05 | PASS (objects present) |
| Migrations 06–11 | **FAIL** — order, payment tables and functions absent. Not applied, by instruction |
| Anonymous access to private tables | PASS (all denied, 42501) |
| Anonymous catalogue | 4 categories; 0 products, images, reviews, settings |
| Storage bucket | readable, empty |
| Auth settings | sign-up on, e-mail confirmation required, e-mail only |
| Signed-in and admin policies, default privileges | **BLOCKED** (needs the SQL editor: `supabase/audit/privileges_readonly.sql`) |

## 11. Security findings

- PASS (local): RLS on every table; customers isolated from each other's profiles, addresses, orders and payments; role self-promotion blocked; order status transitions guarded; every `SECURITY DEFINER` function pins `search_path`; no secrets in the browser bundle or git history.
- PASS by review and design, not separately attacked: SQL injection, CSRF (Next.js server-action origin check).
- Limitation: application rate limits are per server instance and trust the forwarded address header. Add host-level limiting. The database throttle has a global ceiling, so a determined flood can temporarily block honest enquiries.
- Platform boundary: anything able to run arbitrary SQL inside a request could assume the service role. Never add a function that runs caller-supplied SQL.
- The Content-Security-Policy is deliberately narrow and has not been exercised with the real Razorpay window.

## 12. Checkout

Local DB: the server computes prices from the database (a manipulated browser price has no effect), rejects empty, unpublished, out-of-stock and invalid lines without side effects, creates one order per idempotency key even under 25 simultaneous submissions, and sells exactly the available stock to 30 competing buyers. Mock journey: PASS. **Real project: FAIL** until migrations 06–11 are applied.

## 13. Razorpay

Local DB and mock: signature and webhook verification, amount checks, duplicate and out-of-order events, cancellation races and refund flags PASS. `rzp_live_` keys are rejected; there is no switch to enable live payments. Real test-mode payment and webhook delivery: **BLOCKED / NOT TESTED**. Refunds are recorded manually. Unpaid orders hold stock until the expiry function is scheduled (not scheduled).

## 14. Admin

Signed-out and customer access refused (running server and mock). Product, category, image, order and enquiry rules PASS on Local DB; pages render on mock. **Never exercised with a real admin account**; real image upload NOT TESTED.

## 15. Customer verification

Real registration, e-mail confirmation, login, password reset, profile, address, order and isolation checks are **NOT TESTED / BLOCKED**. The acceptance steps are in `docs/STAGING_CHECKLIST.md` §6.

## 16. Performance and accessibility

Basic checks PASS (headings, labels, alt text, overflow at four widths, visible keyboard focus; no low-contrast text found on public pages). Local lab timings on public pages: first byte about 50–320 ms, DOMContentLoaded about 80–610 ms. This is **not** a Lighthouse, field-performance, screen-reader or full WCAG audit. Real product photography will change the performance picture.

## 17. Remaining issues

**Blocking launch**
1. Migrations 06–11 not applied to the real project.
2. Service-role key and Razorpay variables absent; site URL and WhatsApp number not set.
3. Live payments impossible by design; enabling them needs a reviewed code change after staging passes.

**High**
4. No signed-in, admin or payment workflow verified on real infrastructure.
5. E-mail delivery needs custom SMTP.
6. Storefront shows sample placeholder designs; real photography and contact details are missing.
7. Code exists only on this computer until pushed.
8. No rehearsed backup or restore.

**Medium / low**
9. Expiry of unpaid orders not scheduled.
10. Custom-stitching reference image not stored.
11. No screens for reviews, customer management or site settings; no sorting.
12. Unknown product addresses show the not-found page with status 200.
13. Test data remains on the real project (two `[TEST]` enquiries, one unconfirmed test user), kept at your request.
14. Cancelling a paid order restores stock automatically; check physically used materials by hand.

## 18. Blocked external requirements (yours to provide)

A GitHub repository · a separate staging Supabase project · custom SMTP · Razorpay test keys and webhook secret · a public HTTPS staging address · test customer and admin accounts · business content (products, photos, contacts) · approval before any change to the existing Supabase project.

## 19. Deployment checklist

1. Review and push `seyon-website` to a private repository.
2. Create staging and follow `docs/STAGING_CHECKLIST.md` (copy `.env.staging.example` to `.env.development.local`; migrations 01–11; seed; auth URLs; SMTP; webhook; accounts).
3. Pass every acceptance test in its §6.
4. Rehearse backup and restore (`docs/DEPLOYMENT.md` §6).
5. Add host-level rate limiting and decide on expiry scheduling.
6. With approval: back up production, apply 06–11, publish real products, remove test data.
7. Make the reviewed live-payment change, then complete `docs/DEPLOYMENT.md` §7.

## 20. Final readiness decision

| Question | Answer |
|---|---|
| Ready for your review and GitHub push? | **Yes** |
| Ready to start staging verification? | Code and instructions are ready; the staging services do not exist yet (**BLOCKED**) |
| Ready for production? | **No** |

**Decision: READY FOR GITHUB REVIEW.**

**Safety record:** the existing Supabase project was only read; nothing was deployed or pushed; no payment or refund was made; `.env.local` was not changed; no secret values were printed; earlier commits were not altered.
