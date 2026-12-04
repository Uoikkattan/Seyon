/**
 * Static security checks over the real source files, plus MOCK-BASED tests of
 * the Razorpay REST client (the injected fetch means no network is used).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createRazorpayClient, RazorpayApiError } from "../payments/razorpay-api";

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = path.join(dir, e.name);
    if (e.isDirectory()) walk(rel, out);
    else if (/\.(ts|tsx)$/.test(e.name)) out.push(rel);
  }
  return out;
}
const SRC = walk("src");
const NON_TEST = SRC.filter((f) => !f.includes("__tests__"));
const clientFiles = NON_TEST.filter((f) => /^\s*["']use client["']/.test(read(f).trimStart().split("\n")[0] + "\n"));

test("[security] client components never import server payment modules or touch secrets", () => {
  assert.ok(clientFiles.length > 0);
  for (const f of clientFiles) {
    const src = read(f);
    assert.ok(!/payments\/(crypto|config|razorpay-api|server-deps|service)/.test(src), `${f} imports a server payment module`);
    assert.ok(!/RAZORPAY_KEY_SECRET|RAZORPAY_WEBHOOK_SECRET|SERVICE_ROLE|process\.env\.RAZORPAY/.test(src), `${f} references a secret`);
    assert.ok(!/supabase\/(admin|service-env|server|public)"/.test(src), `${f} imports a server-only Supabase module`);
  }
});

test("[security] no Razorpay key literals are hardcoded outside tests", () => {
  for (const f of NON_TEST) {
    assert.ok(!/rzp_(test|live)_[A-Za-z0-9]{8,}/.test(read(f)), `${f} contains a key-like literal`);
  }
});

test("[security] only NEXT_PUBLIC_RAZORPAY_KEY_ID may be public; no NEXT_PUBLIC secret names exist", () => {
  const all = NON_TEST.map(read).join("\n") + read(".env.example");
  assert.ok(!/NEXT_PUBLIC_RAZORPAY_(KEY_SECRET|WEBHOOK_SECRET)/.test(all));
  assert.ok(!/NEXT_PUBLIC_SUPABASE_SERVICE/.test(all));
});

test("[security] server-only modules are marked server-only", () => {
  for (const f of ["src/lib/payments/server-deps.ts", "src/lib/supabase/admin.ts", "src/lib/supabase/service-env.ts"]) {
    assert.match(read(f), /import "server-only"/, f);
  }
});

test("[security] payment server actions require an authenticated user and never read a client amount", () => {
  const src = read("src/app/checkout/payment-actions.ts");
  assert.equal((src.match(/await requireUser\(/g) ?? []).length, 2);
  assert.ok(!/amount|price|total|subtotal/i.test(src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "").replace(/"[^"\n]*"/g, "")),
    "payment actions must not accept or compute an amount from the client");
});

test("[security] webhook route verifies the raw body and does not use request.json()", () => {
  const src = read("src/app/api/razorpay/webhook/route.ts");
  assert.match(src, /request\.text\(\)/);
  assert.ok(!/request\.json\(\)/.test(src));
  assert.match(src, /x-razorpay-signature/);
  assert.match(src, /x-razorpay-event-id/);
});

test("[security] webhook verifies the signature before parsing JSON or touching the database", () => {
  const src = read("src/lib/payments/service.ts");
  const fn = src.slice(src.indexOf("export async function handleRazorpayWebhook"));
  const iSig = fn.indexOf("verifyWebhookSignature(");
  const iParse = fn.indexOf("JSON.parse(");
  const iDb = fn.indexOf("deps.db.");
  assert.ok(iSig > 0 && iSig < iParse && iSig < iDb);
});

test("[security] checkout signature comparison is constant-time and timing-safe helper is used", () => {
  const src = read("src/lib/payments/crypto.ts");
  assert.match(src, /timingSafeEqual/);
  assert.ok(!/signature\s*===|===\s*signature|expected\s*===/.test(src));
});

test("[security] migration 07: payment functions are service_role only; no client write grants/policies", () => {
  const sql = read("supabase/migrations/20260101000007_razorpay_payments.sql");
  for (const fn of ["register_razorpay_order", "apply_razorpay_payment", "process_razorpay_webhook", "_rzp_apply_payment"]) {
    assert.match(sql, new RegExp(`revoke all on function public\\.${fn}\\([^)]*\\) from public, anon, authenticated`), fn);
  }
  assert.ok(!/grant execute on function[^;]*to[^;]*(authenticated|anon|public)/i.test(sql));
  assert.ok(!/create policy[^;]*on public\.(payments|razorpay_orders|payment_webhook_events)[^;]*for (insert|update|delete|all)/i.test(sql));
  assert.ok(!/grant (insert|update|delete|all)[^;]*public\.(payments|razorpay_orders|payment_webhook_events)[^;]*to[^;]*authenticated/i.test(sql));
  assert.match(sql, /enable row level security/);
  assert.match(sql, /security definer/);
  assert.match(sql, /set search_path = ''/);
});

test("[security] migration 07 does not alter order status values or stock tables", () => {
  const sql = read("supabase/migrations/20260101000007_razorpay_payments.sql").replace(/--.*$/gm, "");
  assert.ok(!/orders_status_check|alter table public\.orders/i.test(sql));
  assert.ok(!/update public\.products|order_stock_reservations/i.test(sql));
});

test("[security] cart is cleared only after server-verified payment, never on order placement", () => {
  const src = read("src/components/checkout/CheckoutClient.tsx");
  const calls = src.match(/clearCart\(\)/g) ?? [];
  assert.equal(calls.length, 1);
  const idx = src.indexOf("clearCart()");
  assert.match(src.slice(Math.max(0, idx - 200), idx), /handlePaid/);
  assert.ok(!/useEffect\(\(\) => \{\s*if \(state\.ok && state\.order\) \{\s*clearCart/.test(src));
  const panel = read("src/components/checkout/PaymentPanel.tsx");
  assert.match(panel, /verified\.ok && verified\.state === "paid"[\s\S]{0,120}onPaid\(\)/);
});

test("[security] the browser never writes payment state (no client-side payments table access)", () => {
  for (const f of clientFiles) {
    assert.ok(!/from\(\s*["'](payments|razorpay_orders|orders)["']\s*\)/.test(read(f)), f);
    assert.ok(!/\.rpc\(\s*["'](apply_razorpay_payment|process_razorpay_webhook|register_razorpay_order)/.test(read(f)), f);
  }
});

test("[security] the dev-only Razorpay base URL override is restricted to localhost and disabled in production", () => {
  const src = read("src/lib/payments/server-deps.ts");
  assert.match(src, /NODE_ENV === "production"\) return undefined/);
  assert.match(src, /127\\.0\\.0\\.1\|localhost/);
  assert.ok(!/api\.razorpay\.com/.test(src), "the real API host stays the client default only");
});

test("[security] live mode cannot be enabled: config rejects live keys", () => {
  const src = read("src/lib/payments/config.ts");
  assert.match(src, /rzp_live_/);
  assert.match(src, /mode: "test"/);
});

// ----------------------------------------------- Razorpay REST client (mock fetch)
const KEY_ID = "rzp_test_AbCdEf123456";
const SECRET = "test_secret_value_1234567890";

function fakeFetch(handler: (url: string, init: RequestInit) => { status: number; body: unknown } | Error) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const r = handler(url, init);
    if (r instanceof Error) throw r;
    return new Response(JSON.stringify(r.body), { status: r.status, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
  return { fn, calls };
}

test("[mock] razorpay client: createOrder sends Basic auth, paise amount, INR and receipt", async () => {
  const f = fakeFetch((_u, init) => {
    const b = JSON.parse(String(init.body));
    return { status: 200, body: { id: "order_Created123456", amount: b.amount, currency: b.currency, receipt: b.receipt, status: "created" } };
  });
  const c = createRazorpayClient({ keyId: KEY_ID, keySecret: SECRET, fetchImpl: f.fn });
  const o = await c.createOrder({ amountPaise: 149900, receipt: "SEY-1001", notes: { internal_order_id: "x" } });
  assert.equal(o.id, "order_Created123456");
  assert.equal(f.calls[0].url, "https://api.razorpay.com/v1/orders");
  const headers = f.calls[0].init.headers as Record<string, string>;
  assert.equal(headers.Authorization, "Basic " + Buffer.from(`${KEY_ID}:${SECRET}`).toString("base64"));
  const sent = JSON.parse(String(f.calls[0].init.body));
  assert.deepEqual([sent.amount, sent.currency, sent.receipt], [149900, "INR", "SEY-1001"]);
});

test("[mock] razorpay client: rejects invalid inputs before any request", async () => {
  const f = fakeFetch(() => ({ status: 200, body: {} }));
  const c = createRazorpayClient({ keyId: KEY_ID, keySecret: SECRET, fetchImpl: f.fn });
  for (const amountPaise of [0, 99, -5, 1.5, NaN]) {
    await assert.rejects(() => c.createOrder({ amountPaise, receipt: "r" }), RazorpayApiError);
  }
  await assert.rejects(() => c.createOrder({ amountPaise: 1000, receipt: "x".repeat(41) }), RazorpayApiError);
  await assert.rejects(() => c.fetchPayment("../evil"), RazorpayApiError);
  assert.equal(f.calls.length, 0);
});

test("[mock] razorpay client: unexpected or tampered responses are rejected", async () => {
  for (const body of [{}, { id: "order_Created123456", amount: 5, currency: "INR" }, { id: "bad", amount: 1000, currency: "INR" }, { id: "order_Created123456", amount: 1000, currency: "USD" }]) {
    const f = fakeFetch(() => ({ status: 200, body }));
    const c = createRazorpayClient({ keyId: KEY_ID, keySecret: SECRET, fetchImpl: f.fn });
    await assert.rejects(() => c.createOrder({ amountPaise: 1000, receipt: "r" }), RazorpayApiError);
  }
});

test("[mock] razorpay client: API and network errors expose only a status and short code, never credentials", async () => {
  const f1 = fakeFetch(() => ({ status: 401, body: { error: { code: "BAD_REQUEST_ERROR", description: `secret ${SECRET} leaked?` } } }));
  const c1 = createRazorpayClient({ keyId: KEY_ID, keySecret: SECRET, fetchImpl: f1.fn });
  await assert.rejects(() => c1.createOrder({ amountPaise: 1000, receipt: "r" }), (e: unknown) => {
    assert.ok(e instanceof RazorpayApiError);
    assert.equal(e.status, 401);
    assert.equal(e.code, "BAD_REQUEST_ERROR");
    assert.ok(!JSON.stringify({ m: e.message, c: e.code }).includes(SECRET));
    return true;
  });
  const f2 = fakeFetch(() => new Error(`ECONNRESET ${SECRET}`));
  const c2 = createRazorpayClient({ keyId: KEY_ID, keySecret: SECRET, fetchImpl: f2.fn });
  await assert.rejects(() => c2.fetchPayment("pay_Abcdefghij1234"), (e: unknown) => {
    assert.ok(e instanceof RazorpayApiError && e.code === "network_error");
    assert.ok(!String((e as Error).message).includes(SECRET));
    return true;
  });
});

test("[mock] razorpay client: fetchPayment validates identity of the returned payment", async () => {
  const f = fakeFetch(() => ({ status: 200, body: { id: "pay_Different1234567", amount: 1000, currency: "INR", status: "captured", order_id: "order_Created123456" } }));
  const c = createRazorpayClient({ keyId: KEY_ID, keySecret: SECRET, fetchImpl: f.fn });
  await assert.rejects(() => c.fetchPayment("pay_Abcdefghij1234"), RazorpayApiError);
  const g = fakeFetch(() => ({ status: 200, body: { id: "pay_Abcdefghij1234", amount: 1000, currency: "INR", status: "captured", order_id: "order_Created123456" } }));
  const ok = await createRazorpayClient({ keyId: KEY_ID, keySecret: SECRET, fetchImpl: g.fn }).fetchPayment("pay_Abcdefghij1234");
  assert.deepEqual([ok.status, ok.amount, ok.order_id], ["captured", 1000, "order_Created123456"]);
});

// ------------------------------------------------ RPC contract (SQL vs application)
test("[contract] application RPC argument names match the SQL function signatures exactly", () => {
  const sql = read("supabase/migrations/20260101000007_razorpay_payments.sql");
  const app = read("src/lib/payments/server-deps.ts");
  for (const fn of ["register_razorpay_order", "apply_razorpay_payment", "process_razorpay_webhook"]) {
    const def = new RegExp(String.raw`create or replace function public\.${fn}\(([\s\S]*?)\)\s*returns`).exec(sql);
    assert.ok(def, `${fn} definition not found`);
    const sqlParams = [...def[1].matchAll(/(p_[a-z0-9_]+)\s/g)].map((m) => m[1]).sort();
    const call = new RegExp(String.raw`rpc\("${fn}",\s*\{([\s\S]*?)\}\)`).exec(app);
    assert.ok(call, `${fn} call not found`);
    const appParams = [...call[1].matchAll(/(p_[a-z0-9_]+):/g)].map((m) => m[1]).sort();
    assert.ok(sqlParams.length >= 5, `${fn}: SQL parameter list could not be parsed`);
    assert.deepEqual(appParams, sqlParams, fn);
  }
});
