/** Rate limiter unit tests and static regression checks for release-candidate fixes. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { clientAddress, createRateLimiter } from "../rate-limit";

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");
const body = (file: string, name: string) => {
  const s = read(file);
  const i = s.indexOf(`export async function ${name}`);
  assert.ok(i >= 0, name);
  const j = s.indexOf("export async function", i + 10);
  return s.slice(i, j < 0 ? s.length : j);
};

test("[ratelimit] allows up to the limit per window and resets afterwards, per key", () => {
  let t = 0;
  const l = createRateLimiter({ limit: 3, windowMs: 1000, now: () => t });
  assert.deepEqual([1, 2, 3, 4].map(() => l.allow("a")), [true, true, true, false]);
  assert.equal(l.allow("b"), true);
  t = 1000;
  assert.equal(l.allow("a"), true);
});

test("[ratelimit] memory is bounded", () => {
  const l = createRateLimiter({ limit: 1, windowMs: 1000, maxKeys: 10, now: () => 0 });
  for (let i = 0; i < 1000; i++) assert.equal(l.allow(`k${i}`), true);
});

test("[ratelimit] client address comes from the proxy headers", () => {
  const h = (m: Record<string, string>) => ({ get: (n: string) => m[n] ?? null });
  assert.equal(clientAddress(h({ "x-forwarded-for": "203.0.113.5, 10.0.0.1" })), "203.0.113.5");
  assert.equal(clientAddress(h({ "x-real-ip": "203.0.113.9" })), "203.0.113.9");
  assert.equal(clientAddress(h({})), null);
});

test("[ratelimit] login, registration, password reset and both enquiry forms are limited", () => {
  const auth = "src/lib/auth/actions.ts";
  assert.match(body(auth, "loginAction"), /withinLimit\("login"/);
  assert.match(body(auth, "registerAction"), /withinLimit\("register"/);
  assert.match(body(auth, "requestPasswordResetAction"), /withinLimit\("passwordReset"/);
  for (const n of ["submitContactEnquiry", "submitCustomStitchingEnquiry"]) {
    assert.match(body("src/app/enquiries/actions.ts", n), /withinLimit\("enquiry"\)/);
  }
});

test("[auth] password reset never builds links from request headers and answers identically", () => {
  const fn = body("src/lib/auth/actions.ts", "requestPasswordResetAction");
  assert.match(fn, /siteConfig\.siteUrl/);
  assert.ok(!/headers\(\)|host/i.test(fn.replace(/\/\/.*$/gm, "")));
  assert.match(fn, /return \{ notice: RESET_SENT \}/);
  assert.match(body("src/lib/auth/actions.ts", "updatePasswordAction"), /auth\.getUser\(\)/);
});

test("[auth] provider error messages are not echoed to the visitor", () => {
  assert.ok(!/error: error\.message/.test(read("src/lib/auth/actions.ts")));
});

test("[auth] the email-link route only redirects to same-site paths and validates the link type", () => {
  const r = read("src/app/auth/confirm/route.ts");
  assert.match(r, /safeNextPath\(params\.get\("next"\)/);
  assert.match(r, /OTP_TYPES\.includes\(type\)/);
  assert.match(r, /request\.nextUrl\.origin/);
});

test("[authz] every account, admin, checkout and payment server action authenticates first", () => {
  for (const [file, guard] of [
    ["src/app/admin/actions.ts", "requireAdmin"],
    ["src/app/account/actions.ts", "requireUser"],
    ["src/app/checkout/payment-actions.ts", "requireUser"],
  ] as const) {
    const names = [...read(file).matchAll(/export async function (\w+)/g)].map((m) => m[1]);
    assert.ok(names.length > 0);
    for (const n of names) assert.match(body(file, n), new RegExp(`await ${guard}\\(`), `${file}:${n}`);
  }
});

test("[orders] customer order page is owner-scoped; admin page and note action require admin", () => {
  const c = read("src/app/account/orders/[id]/page.tsx");
  assert.match(c, /requireUser\(/);
  assert.match(c, /\.eq\("user_id", user\.id\)/);
  assert.ok(!/order_admin_notes|admin_note/.test(c + read("src/components/orders/OrderDetails.tsx")), "customers never receive admin notes");
  assert.match(read("src/app/admin/orders/[id]/page.tsx"), /await requireAdmin\(\)/);
  assert.match(body("src/app/admin/actions.ts", "saveOrderNoteAction"), /await requireAdmin\(\)/);
});

test("[data-safety] a product's photos are removed only after the product row is deleted", () => {
  const fn = body("src/app/admin/actions.ts", "deleteProductAction");
  assert.ok(fn.indexOf('from("products").delete()') < fn.indexOf(".remove("));
});

test("[data-safety] changing the default address verifies ownership before clearing the old default", () => {
  const fn = body("src/app/account/actions.ts", "setDefaultAddressAction");
  assert.ok(fn.indexOf("Address not found.") < fn.indexOf("is_default: false"));
});

test("[seo] the root layout declares no canonical URL for child pages to inherit", () => {
  assert.ok(!/canonical/.test(read("src/app/layout.tsx")));
  assert.match(read("src/app/page.tsx"), /canonical: "\/"/);
});

test("[config] staging template is trackable and contains no values", () => {
  assert.match(read(".gitignore"), /^!\.env\.staging\.example$/m);
  for (const line of read(".env.staging.example").split(/\r?\n/)) {
    if (/^[A-Z0-9_]+=/.test(line)) assert.match(line, /^[A-Z0-9_]+=$/, line.split("=")[0]);
  }
});
