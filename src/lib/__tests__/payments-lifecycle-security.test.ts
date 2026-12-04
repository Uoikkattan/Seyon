/** Static regression checks for the Phase E hardening (resume payment, refunds, expiry). */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");
const m08 = read("supabase/migrations/20260101000008_payment_lifecycle.sql");

test("[lifecycle] expiry function is service_role only and cannot be scheduled by clients", () => {
  assert.match(m08, /revoke all on function public\.expire_unpaid_orders\(integer, integer\) from public, anon, authenticated/);
  assert.match(m08, /grant execute on function public\.expire_unpaid_orders\(integer, integer\) to service_role/);
  assert.ok(!/grant execute on function public\.expire_unpaid_orders[^;]*(authenticated|anon)/.test(m08));
  assert.match(m08, /skip locked/i);
  assert.match(m08, /status in \('authorized', 'captured'\)/);
});

test("[lifecycle] migration 08 enables no scheduler by itself", () => {
  const code = m08.replace(/--.*$/gm, "");
  assert.ok(!/cron\.schedule|create extension/i.test(code), "scheduling must be an explicit operator action");
});

test("[lifecycle] all migration-08 security definer functions pin search_path and are not public", () => {
  for (const fn of ["_orders_flag_refund_on_cancel", "admin_set_refund_status", "expire_unpaid_orders"]) {
    const def = new RegExp(String.raw`create or replace function public\.${fn}\([\s\S]*?\$\$;`).exec(m08);
    assert.ok(def, fn);
    assert.match(def[0], /security definer/);
    assert.match(def[0], /set search_path = ''/);
  }
  assert.match(m08, /revoke all on function public\.admin_set_refund_status\(uuid, text, text\) from public, anon/);
  assert.ok(!/grant[^;]*to[^;]*\bpublic\b/i.test(m08.replace(/revoke[^;]*;/gi, "")));
});

test("[lifecycle] refund tracking only records; it never calls Razorpay or flips the payment to refunded", () => {
  assert.ok(!/status\s*=\s*'refunded'/.test(m08.replace(/--.*$/gm, "")));
  const actions = read("src/app/admin/actions.ts");
  const fn = actions.slice(actions.indexOf("export async function setRefundStatusAction"));
  assert.match(fn, /await requireAdmin\(\)/);
  assert.match(fn, /admin_set_refund_status/);
  assert.ok(!/fetch\(|createRazorpayClient|razorpay-api/.test(fn), "no outbound refund call");
  assert.ok(!/createRazorpayClient|razorpay-api/.test(actions), "admin actions never import the Razorpay client");
});

test("[lifecycle] app calls admin_set_refund_status with exactly the SQL parameter names", () => {
  const def = /function public\.admin_set_refund_status\(([\s\S]*?)\)\s*returns/.exec(m08);
  assert.ok(def);
  const sqlParams = [...def[1].matchAll(/(p_[a-z0-9_]+)\s/g)].map((x) => x[1]).sort();
  const actions = read("src/app/admin/actions.ts");
  const call = /rpc\("admin_set_refund_status",\s*\{([\s\S]*?)\}\)/.exec(actions);
  assert.ok(call);
  const appParams = [...call[1].matchAll(/(p_[a-z0-9_]+):/g)].map((x) => x[1]).sort();
  assert.deepEqual(appParams, sqlParams);
});

test("[resume] pay page authenticates, scopes the order to its owner, and only offers payment for pending orders", () => {
  const page = read("src/app/checkout/pay/[orderId]/page.tsx");
  assert.match(page, /requireUser\(/);
  assert.match(page, /\.eq\("user_id", user\.id\)/);
  assert.match(page, /UUID_RE\.test\(orderId\)\) notFound\(\)/);
  assert.match(page, /order\.status !== "pending"/);
  assert.ok(!/clearCart|useCart/.test(page + read("src/components/checkout/ResumePaymentClient.tsx")), "resuming must not touch the cart");
  assert.ok(!/create_customer_order|placeOrderAction/.test(page), "resuming must never create an order");
});

test("[resume] /checkout/pay/* is behind the login proxy and My Account links only pending orders", () => {
  assert.match(read("src/proxy.ts"), /pathname\.startsWith\("\/checkout\/"\)/);
  const account = read("src/app/account/page.tsx");
  const idx = account.indexOf("/checkout/pay/");
  assert.ok(idx > 0);
  assert.match(account.slice(Math.max(0, idx - 400), idx), /o\.status === "pending"/);
});

test("[panel] after an unconfirmed result only a re-check is offered (no second payment); refund-pending is terminal", () => {
  const panel = read("src/components/checkout/PaymentPanel.tsx");
  assert.match(panel, /"unconfirmed"/);
  assert.match(panel, /if \(pendingCallbackRef\.current\) return;/);
  assert.match(panel, /Check payment status/);
  assert.match(panel, /order_cancelled_refund_pending"[\s\S]{0,160}setTerminal\(true\)/);
});

test("[crypto] production crypto module no longer exports a signing helper", () => {
  const src = read("src/lib/payments/crypto.ts");
  assert.ok(!/signForTests|createHmac\([^)]*\)\.update\([^)]*\)\.digest\("hex"\);\s*}\s*$/m.test(src.split("export function verifyWebhookSignature")[1] ?? ""));
  assert.ok(!/export function sign/.test(src));
});

test("[docs] the payments operations guide exists and covers refunds, expiry and webhooks", () => {
  const doc = read("docs/PAYMENTS.md");
  for (const needle of ["Manual refund workflow", "Expiry of unpaid orders", "Webhook", "Staging"]) {
    assert.ok(doc.includes(needle), needle);
  }
});

// ------------------------------------------------ order cancellation entry points (app side)
const m06 = read("supabase/migrations/20260101000006_create_order_rpc.sql");
const m09 = read("supabase/migrations/20260101000009_order_transition_guard.sql");

test("[cancel] admin status dropdown cancels only through admin_cancel_order (never a plain UPDATE)", () => {
  const actions = read("src/app/admin/actions.ts");
  const fn = actions.slice(actions.indexOf("export async function updateOrderStatusAction"), actions.indexOf("export async function updateEnquiryAction"));
  assert.match(fn, /await requireAdmin\(\)/);
  const cancelBranch = fn.slice(fn.indexOf('status === "cancelled"'), fn.indexOf('.from("orders").update'));
  assert.match(cancelBranch, /rpc\("admin_cancel_order"/);
  assert.match(cancelBranch, /go\(back, "saved"\)/, "the cancel branch must return before any plain update");
  assert.match(fn, /const back = str\(formData, "back"\) === "detail" \? `\/admin\/orders\/\$\{id\}` : "\/admin\/orders";/, "only two fixed return pages");
});

test("[cancel] app RPC argument names match the SQL signatures for every cancellation entry point", () => {
  const fns: [string, string, string][] = [
    ["cancel_order_and_restore_stock", m06, "src/app/account/actions.ts"],
    ["admin_cancel_order", m09, "src/app/admin/actions.ts"],
  ];
  for (const [fn, sql, appFile] of fns) {
    const def = new RegExp(String.raw`create or replace function public\.${fn}\(([\s\S]*?)\)\s*returns`).exec(sql);
    assert.ok(def, fn);
    const sqlParams = [...def[1].matchAll(/(p_[a-z0-9_]+)\s/g)].map((x) => x[1]).sort();
    const call = new RegExp(String.raw`rpc\("${fn}",\s*\{([\s\S]*?)\}\)`).exec(read(appFile));
    assert.ok(call, `${fn} call in ${appFile}`);
    assert.deepEqual([...call[1].matchAll(/(p_[a-z0-9_]+):/g)].map((x) => x[1]).sort(), sqlParams, fn);
  }
});

test("[cancel] SQL: one cancellation core; customer entry point authorises by auth.uid()/is_admin() only", () => {
  const pub = /create or replace function public\.cancel_order_and_restore_stock\([\s\S]*?\$\$;/.exec(m06);
  assert.ok(pub);
  assert.match(pub[0], /auth\.uid\(\)/);
  assert.match(pub[0], /is_admin\(\)/);
  assert.match(pub[0], /_cancel_order_internal\(p_order_id, p_reason, true\)/);
  assert.ok(!/current_setting|set_config|current_user/.test(pub[0]));
  assert.match(m06, /revoke all on function public\.cancel_order_and_restore_stock\(uuid, text\) from service_role/);
  const cores = m06.match(/create or replace function public\._cancel_order_internal/g) ?? [];
  assert.equal(cores.length, 1);
});

test("[cancel] expiry calls the internal core directly and never changes session settings", () => {
  const code = read("supabase/migrations/20260101000008_payment_lifecycle.sql").replace(/--.*$/gm, "");
  assert.match(code, /_cancel_order_internal\(v_id, 'expired', true\)/);
  assert.ok(!/set_config|current_setting/.test(code));
});

test("[transitions] guard: only forward moves, cancelled/delivered are terminal, reserved stock blocks plain cancellation", () => {
  const code = m09.replace(/--.*$/gm, "");
  assert.match(code, /when 'pending'\s+then new\.status in \('confirmed', 'cancelled'\)/);
  assert.match(code, /when 'shipped'\s+then new\.status in \('delivered'\)/);
  assert.match(code, /else false/);
  assert.match(code, /status = 'reserved'/);
  assert.match(code, /create trigger orders_enforce_transition[\s\S]*before update of status/);
  assert.ok(!/current_setting|set_config|current_user/.test(code));
  assert.match(code, /revoke all on function public\.admin_cancel_order\(uuid, text\) from public, anon, service_role/);
});
