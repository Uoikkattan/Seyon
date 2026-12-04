# SEYON Threadline Designs

Online storefront and admin panel for a women's custom stitching and fashion design business.
Next.js (App Router), TypeScript, Supabase and Razorpay (**Test Mode only**).

**Status:** not production ready. See `SEYON_FINAL_PRODUCTION_READINESS_REPORT.md`.

## Requirements

Node.js 20 or newer, npm, a Supabase project for staging, and (for payments and e-mail) Razorpay Test Mode and Resend accounts.

## Local development

```bash
npm install
```

```bash
npm run dev
```

`npm run dev` reads `.env.development.local` before `.env.local`; keep **staging** values in the first so development never touches the live project. `npm run build` and `npm start` do **not** read `.env.development.local`. Start from `.env.example` or `.env.staging.example`, and never commit a filled-in copy.

## Checks

```bash
npm test
```

```bash
npm run lint
```

```bash
npx tsc --noEmit
```

```bash
npm run build
```

```bash
node scripts/verify-migrations.mjs
```

## Guides

| Task | Document |
|---|---|
| Environment variables, e-mail, scheduled jobs | `docs/ENVIRONMENT_SETUP.md` |
| Staging setup and acceptance tests | `docs/STAGING_CHECKLIST.md` |
| Migrations, seed data, rollback | `docs/DATABASE_MIGRATION_GUIDE.md` |
| First administrator and daily admin work | `docs/ENVIRONMENT_SETUP.md` §4, `docs/ADMIN_USER_GUIDE.md` |
| Payments and testing them | `docs/PAYMENTS.md` |
| Deployment, backup and recovery | `docs/DEPLOYMENT.md`, `docs/PRODUCTION_DEPLOYMENT_CHECKLIST.md` |
| Security design | `docs/SECURITY.md` |
| Instagram / Meta product catalogue | `docs/META_CATALOG.md` |
| Release audit, blockers and next steps | `docs/FINAL_RELEASE_AUDIT.md` |
| Test results | `docs/TESTING_REPORT.md` |

## Before launch

The pages `/privacy`, `/terms`, `/shipping` and `/returns` are **drafts**. Replace every highlighted "Owner to confirm" item, have the wording reviewed, then set `POLICIES_ARE_DRAFT` to `false` in `src/lib/legal.ts`. Add real products, photographs and contact details (Admin → Settings).
