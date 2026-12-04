/** Regression tests for defects found in the production-readiness audit. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { safeNextPath } from "../auth/safe-next";
import { serializeJsonLd } from "../json-ld";

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");
const ch = (n: number) => String.fromCharCode(n);

test("[redirect] control characters and backslashes cannot turn a relative path into an off-site redirect", () => {
  for (const evil of [
    "/" + ch(9) + "/evil.example",
    "/" + ch(10) + "/evil.example",
    "/" + ch(13) + "/evil.example",
    "/" + ch(0) + "/evil.example",
    "/" + ch(92) + "evil.example",
    "//evil.example",
    "https://evil.example",
    "javascript:alert(1)",
    "evil.example",
    "",
  ]) {
    assert.equal(safeNextPath(evil), "/account", JSON.stringify(evil));
  }
});

test("[redirect] legitimate same-site paths are preserved and every result stays on our origin", () => {
  for (const ok of ["/account", "/checkout", "/checkout/pay/33333333-0000-4000-8000-000000000001", "/admin/products?saved=1", "/collections#top"]) {
    assert.equal(safeNextPath(ok), ok);
    assert.equal(new URL(safeNextPath(ok), "https://seyon.test").origin, "https://seyon.test");
  }
  assert.equal(safeNextPath(undefined), "/account");
  assert.equal(safeNextPath(["/a"]), "/account");
});

test("[xss] JSON-LD cannot break out of its <script> tag and stays valid JSON", () => {
  const hostile = { name: "x</script><script>alert(1)</script>", note: "a & b " + ch(0x2028) + " c <!--" };
  const out = serializeJsonLd(hostile);
  for (const bad of ["<", ">", "&", ch(0x2028)]) assert.ok(!out.includes(bad), `raw character ${bad.charCodeAt(0)}`);
  assert.deepEqual(JSON.parse(out), hostile);
});

test("[xss] every dangerouslySetInnerHTML in the app uses the safe JSON-LD serialiser", () => {
  const walk = (d: string): string[] =>
    fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(path.join(d, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(d, e.name)] : []
    );
  let uses = 0;
  for (const f of walk("src").filter((x) => !x.includes("__tests__"))) {
    for (const m of read(f).matchAll(/dangerouslySetInnerHTML=\{\{\s*__html:\s*([A-Za-z0-9_]+)\(/g)) {
      uses++;
      assert.equal(m[1], "serializeJsonLd", f);
    }
    assert.ok(!/__html:\s*JSON\.stringify/.test(read(f)), f);
  }
  assert.ok(uses >= 2);
});

test("[seo] the sitemap never invents a domain and never lists sample products", () => {
  const src = read("src/app/sitemap.ts");
  assert.ok(!/\.example"/.test(src));
  assert.match(src, /if \(!base\) return \[\]/);
  assert.match(src, /source === "database"/);
});

test("[config] security headers are set and the framework banner is disabled", () => {
  const cfg = read("next.config.ts");
  for (const needle of ["X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy", "Content-Security-Policy", "Strict-Transport-Security", "frame-ancestors 'self'", "poweredByHeader: false"]) {
    assert.ok(cfg.includes(needle), needle);
  }
});

test("[config] env template is trackable while real env files stay ignored", () => {
  const gi = read(".gitignore");
  assert.match(gi, /^\.env\*$/m);
  assert.match(gi, /^!\.env\.example$/m);
  const template = read(".env.example");
  for (const line of template.split(/\r?\n/)) {
    const m = /^(SUPABASE_SERVICE_ROLE_KEY|RAZORPAY_KEY_SECRET|RAZORPAY_WEBHOOK_SECRET)=(.*)$/.exec(line);
    if (m) assert.equal(m[2].trim(), "", `${m[1]} must be empty in the committed template`);
    assert.ok(!/eyJ[A-Za-z0-9_-]{20,}|sb_secret_|rzp_(live|test)_[A-Za-z0-9]{8,}/.test(line), "no key-like values in the template");
  }
});

test("[ux] custom 404 and error boundaries exist and the error page never prints error details", () => {
  assert.ok(fs.existsSync(path.join(ROOT, "src/app/not-found.tsx")));
  const err = read("src/app/error.tsx");
  assert.match(err, /"use client"/);
  assert.match(err, /retry\(\)/);
  assert.ok(!/error\.message|\.stack/.test(err));
});

test("[hydration] cart consumers render the server snapshot until their own subtree has hydrated", () => {
  const cart = read("src/context/CartContext.tsx");
  const hook = cart.slice(cart.indexOf("export function useCart"));
  assert.match(hook, /useSyncExternalStore\(/);
  assert.match(hook, /hydrated/);
  assert.match(read("src/components/checkout/CheckoutClient.tsx"), /if \(!signature\) return "";/);
});
