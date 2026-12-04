# SEYON — Production deployment checklist

**Do not start until every item in `docs/STAGING_CHECKLIST.md` §6 is PASS.** Each step below needs the owner's approval. Nothing here has been done yet.

## 1. Decisions and content (owner)

- [ ] Genuine business name, e-mail, phone, WhatsApp number and address.
- [ ] Real product photographs, descriptions, prices and stock.
- [ ] Approve the privacy, terms, shipping and returns drafts: fill every "Owner to confirm" item, get legal review, then set `POLICIES_ARE_DRAFT` to `false` in `src/lib/legal.ts`.
- [ ] GST / invoicing approach.
- [ ] Repository visibility: it is currently public on GitHub; make it private unless that is intended.
- [ ] Live payments: the code **rejects live Razorpay keys**. Enabling them is a separate reviewed code change after Razorpay account activation.

## 2. Database

- [ ] Backup of the production database **and** both storage buckets.
- [ ] A restore of that backup rehearsed into a non-production project (`docs/DEPLOYMENT.md` §6).
- [ ] Run `supabase/audit/privileges_readonly.sql`; save output.
- [ ] Apply missing migrations in order (`docs/DATABASE_MIGRATION_GUIDE.md`; the existing project needs 06–14).
- [ ] Verification query returns `19 | 35 | 35 | 6 | 0`.
- [ ] Remove "[TEST]" enquiries and test accounts (owner decides which).
- [ ] Admin list contains only intended people.

## 3. Hosting

- [ ] Environment variables set in the host (`docs/ENVIRONMENT_SETUP.md`), none copied from staging except where intended.
- [ ] `NEXT_PUBLIC_SITE_URL` is the final HTTPS address; build after setting it.
- [ ] Domain and TLS working.
- [ ] Edge rate limiting or firewall in front of sign-in, enquiry and webhook routes.
- [ ] Error and log monitoring with an owner who reads it.

## 4. Services

- [ ] Supabase Auth Site URL, Redirect URLs and custom SMTP; a confirmation and a reset e-mail arrive.
- [ ] E-mail provider domain verified (SPF, DKIM); one test order produces its e-mails.
- [ ] Both scheduled jobs created; `job_runs` shows successful runs; failures alert someone.
- [ ] Razorpay webhook registered and delivering.

## 5. Release

- [ ] `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build` pass on the release commit.
- [ ] Deploy that commit.
- [ ] Smoke test: home, collections, product, register, sign in, order with test payment, admin order view, enquiry.
- [ ] `/robots.txt` and `/sitemap.xml` show the real domain.
- [ ] Run Lighthouse on home, collections and a product page; record the scores.
- [ ] Check the pages on a real phone.

## 6. Rollback

- Application: redeploy the previous build.
- Database: only the scripts in `supabase/rollback/`; otherwise restore the backup. Never drop payment tables.
- Stop the schedulers before any database restore.
