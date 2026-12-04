# SEYON — Testing report (4 December 2026)

Statuses: **PASS**, **FAIL**, **BLOCKED**, **NOT TESTED**.

Environments:
- **Local DB** — real PostgreSQL engines on one computer (PGlite; embedded PostgreSQL for concurrency) with Supabase `auth` and `storage` stubbed. Not Supabase.
- **Mock** — fake Supabase and Razorpay servers on the same computer. Proves the application's behaviour, not the integration.
- **Real** — the existing Supabase project, anonymous read-only probe.

## 1. Automated checks

| Check | Result |
|---|---|
| `npm test` | PASS — 416 passed, 0 failed, 0 skipped (367 before the feature pass; policy-page, Meta feed and all-in-one staging script tests added last) |
| `npm run lint` | PASS |
| `npx tsc --noEmit` | PASS |
| `npm run build` | PASS — 50 pages generated, with the staging public settings |
| `npm audit` (production and full) | PASS — 0 vulnerabilities |
| `node scripts/verify-migrations.mjs` | PASS — 0 problems: 01–14 apply in order; 19 tables, 35 functions, 35 public and 6 storage policies; upgrade from 01–05 with rows preserves them; rollbacks of 10, 12, 13, 14 and re-apply |
| `node scripts/realpg-concurrency.mjs` | PASS — 55 passed, 0 failed (includes concurrent e-mail claiming, 8 overlapping expiry runs, concurrent reviews) |

Two earlier assertions were updated because behaviour changed on purpose: the order-status form can now return to the order page (the test limits it to two fixed destinations), and anonymous access to reviews is now column-level (the test lists the allowed columns). No test was removed or skipped; no lint or type rule was disabled.

These tests use local or fake services; none is a real integration test.

Migration 14 and its two e-mail types were added after the browser sessions below; they are covered by database and template tests only.

## 2. Browser testing (Mock)

| Journey | Result |
|---|---|
| Collections: search, availability filter, price sort, pagination, back button, empty state, reset, breadcrumb | PASS |
| Product: discount, approved review shown, pending hidden, rating markup only from approved reviews | PASS |
| Buy Now → sign in → checkout with saved address | PASS |
| Customer review submission shows as pending | PASS |
| Customer refused `/admin` | PASS |
| Admin: dashboard, review approval, settings save and `javascript:` link refusal | PASS |
| Admin: order detail, history, status change; product search, publish toggle, image reorder, invalid discount refused | PASS |
| Admin: customer list and detail | PASS |
| Admin: custom enquiry with signed photo and WhatsApp link; contact messages filter and paging (23 rows) | PASS |
| Reference photo: 3.5 MB accepted and stored privately; disguised SVG refused | PASS |
| Mobile menu search | PASS |
| Database without new migrations: admin screens show a migration notice | PASS |
| Job endpoints: no or wrong secret 401; expiry 200; e-mail without provider 503 | PASS |

Console errors seen: development hot-reload websocket messages, the deliberate 401/503 requests, and one early image load rejected because the mock storage is not HTTPS (the mock was then changed to send no public images).

## 3. Responsive (Mock)

| Check | Result |
|---|---|
| 25 pages at 375, 768, 1280, 1440 px (100 checks): overflow, one `h1`, labelled controls, images | PASS (sign-in and register redirect when already signed in) |
| 22 pages at 1024 px | PASS after fixing a 36 px header overflow found here |
| Contact messages at 375 px, added last | PASS |

## 4. Production-mode smoke test (local `next start`, real public configuration)

PASS: no broken links; protected routes redirect; unsafe `next=` values rejected; no server error lines. Unknown page returns 404. An unknown **product** address shows the not-found page with status 200. Sitemap is empty because no site URL is configured.

### Repeated against staging public settings (staging database still empty)

PASS: production build; crawl of 19 internal URLs with no broken links; anonymous access to account, checkout and admin redirects to sign-in; unsafe `next=` values rejected; unconfigured webhook returns 503; no server error lines. The four policy pages show the draft notice, are `noindex` and are absent from the sitemap; footer links work at 375 px without horizontal overflow; no console errors. The catalogue reads fail on the empty database and the labelled sample designs are shown. No secret key or production reference is in the build output. Nothing was registered, submitted or written.

## 5. Security

| Check | Result |
|---|---|
| Secret scan of git history and working tree | PASS — only fake keys inside payment test fixtures |
| No secret variable names in the browser bundle | PASS |
| Every admin page and admin action calls `requireAdmin` (automated) | PASS |
| Database isolation, grants, review and settings rules (Local DB) | PASS |
| External penetration test | NOT TESTED |

## 6. Not proven

| Area | Status |
|---|---|
| Real registration, e-mail confirmation, sign-in, password reset | BLOCKED |
| Migrations 01–14 and seed on staging; signed-in policies on real Supabase | BLOCKED (Supabase MCP not loaded and still read-only) |
| Real Razorpay test payment and webhook | BLOCKED |
| Real e-mail delivery (provider never called) | BLOCKED |
| Real storage uploads and signed links | BLOCKED |
| Scheduled jobs actually running | NOT TESTED (no scheduler exists) |
| Backup and restore | NOT TESTED |
| Hosting, HTTPS, domain | NOT TESTED |
| Lighthouse, field performance, screen reader, full WCAG audit | NOT TESTED |
| Physical devices and browsers other than the built-in Chromium pane | NOT TESTED |

Acceptance steps for the blocked items: `docs/STAGING_CHECKLIST.md` §6.
