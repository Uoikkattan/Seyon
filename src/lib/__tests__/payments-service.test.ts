/**
 * MOCK-BASED tests. Razorpay and the database are replaced by in-memory fakes,
 * so these verify the application logic (validation, ownership, signature
 * handling, webhook parsing, status mapping) — NOT real Postgres behaviour and
 * NOT real Razorpay. Real database semantics are covered in payments-sql.test.ts.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { parseRazorpayConfig } from "../payments/config";
import { signForTests } from "./helpers";
import { RazorpayApiError } from "../payments/razorpay-api";
import {
  createPaymentOrder,
  handleRazorpayWebhook,
  verifyCheckoutPayment,
  type ApplyResult,
  type PaymentDeps,
  type RazorpayOrderRow,
} from "../payments/service";

const KEY_ID = "rzp_test_AbCdEf123456";
const KEY_SECRET = "test_secret_value_1234567890";
const WH_SECRET = "webhook_secret_abcdef";
const parsed = parseRazorpayConfig(
  {
    RAZORPAY_KEY_ID: KEY_ID,
    RAZORPAY_KEY_SECRET: KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET: WH_SECRET,
    NEXT_PUBLIC_RAZORPAY_KEY_ID: KEY_ID,
  },
  { requireWebhookSecret: true }
);
if (!parsed.ok) throw new Error("fixture config invalid");
const CONFIG = parsed.config;

const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ORDER_A = "11111111-1111-4111-8111-111111111111";
const RZP_ORDER = "order_TestOrder12345";
const PAY = "pay_TestPayment123";

interface World {
  orders: Map<string, { id: string; userId: string; orderNumber: string; status: string; subtotalInr: number | string | null }>;
  ros: Map<string, RazorpayOrderRow>; // by internal order id
  settled: Set<string>; // internal order ids with authorized/captured payment
  createOrderCalls: number;
  fetchResult: { id: string; order_id: string | null; amount: number; currency: string; status: string } | Error;
  createOrderError: Error | null;
  applyCalls: Parameters<PaymentDeps["db"]["applyPayment"]>[0][];
  applyResult: ApplyResult;
  webhookCalls: Parameters<PaymentDeps["db"]["processWebhook"]>[0][];
  webhookResult: ApplyResult | Error;
  logs: string[];
}

function makeWorld(): World {
  return {
    orders: new Map([[ORDER_A, { id: ORDER_A, userId: USER_A, orderNumber: "SEY-1001", status: "pending", subtotalInr: "12400.00" }]]),
    ros: new Map(),
    settled: new Set(),
    createOrderCalls: 0,
    fetchResult: { id: PAY, order_id: RZP_ORDER, amount: 1240000, currency: "INR", status: "captured" },
    createOrderError: null,
    applyCalls: [],
    applyResult: { outcome: "paid", paymentStatus: "captured", orderStatus: "confirmed" },
    webhookCalls: [],
    webhookResult: { outcome: "paid" },
    logs: [],
  };
}

function makeDeps(w: World): PaymentDeps {
  return {
    config: CONFIG,
    log: (e, m) => w.logs.push(e + JSON.stringify(m ?? {})),
    razorpay: {
      async createOrder({ amountPaise, receipt }) {
        w.createOrderCalls++;
        if (w.createOrderError) throw w.createOrderError;
        return { id: RZP_ORDER, amount: amountPaise, currency: "INR", receipt, status: "created" };
      },
      async fetchPayment() {
        if (w.fetchResult instanceof Error) throw w.fetchResult;
        return w.fetchResult;
      },
    },
    db: {
      async getOwnedOrder(userId, orderId) {
        const o = w.orders.get(orderId);
        return o && o.userId === userId ? { id: o.id, orderNumber: o.orderNumber, status: o.status, subtotalInr: o.subtotalInr } : null;
      },
      async getRazorpayOrderForOrder(userId, orderId) {
        const r = w.ros.get(orderId);
        return r && r.userId === userId ? r : null;
      },
      async getRazorpayOrderById(userId, rzpId) {
        return [...w.ros.values()].find((r) => r.razorpayOrderId === rzpId && r.userId === userId) ?? null;
      },
      async hasSettledPayment(orderId) {
        return w.settled.has(orderId);
      },
      async registerRazorpayOrder(a) {
        const existing = w.ros.get(a.orderId);
        if (existing) return { razorpayOrderId: existing.razorpayOrderId, amountPaise: existing.amountPaise };
        w.ros.set(a.orderId, { orderId: a.orderId, userId: a.userId, razorpayOrderId: a.razorpayOrderId, amountPaise: a.amountPaise, currency: a.currency });
        return { razorpayOrderId: a.razorpayOrderId, amountPaise: a.amountPaise };
      },
      async applyPayment(a) {
        w.applyCalls.push(a);
        return w.applyResult;
      },
      async processWebhook(a) {
        w.webhookCalls.push(a);
        if (w.webhookResult instanceof Error) throw w.webhookResult;
        return w.webhookResult;
      },
    },
  };
}

// ============================================================ payment creation
test("[mock] create: authenticated owner gets a Razorpay order for the DB amount", async () => {
  const w = makeWorld();
  const r = await createPaymentOrder(makeDeps(w), { userId: USER_A, orderId: ORDER_A });
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.amountPaise, 1240000); // ₹12,400.00 from the DATABASE subtotal
    assert.equal(r.currency, "INR");
    assert.equal(r.keyId, KEY_ID);
    assert.equal(r.razorpayOrderId, RZP_ORDER);
  }
  assert.equal(w.ros.get(ORDER_A)?.amountPaise, 1240000);
});

test("[mock] create: no browser-supplied amount is accepted (API takes only userId + orderId)", async () => {
  const w = makeWorld();
  const r = await createPaymentOrder(makeDeps(w), { userId: USER_A, orderId: ORDER_A, amount: 1, amountPaise: 100 } as never);
  assert.ok(r.ok && r.amountPaise === 1240000);
});

test("[mock] create: another customer's order is indistinguishable from missing (no IDOR), Razorpay never called", async () => {
  const w = makeWorld();
  const r = await createPaymentOrder(makeDeps(w), { userId: USER_B, orderId: ORDER_A });
  assert.ok(!r.ok && r.code === "order_not_found");
  assert.equal(w.createOrderCalls, 0);
});

test("[mock] create: malformed ids are rejected", async () => {
  const w = makeWorld();
  assert.ok(!(await createPaymentOrder(makeDeps(w), { userId: USER_A, orderId: "not-a-uuid" })).ok);
  assert.ok(!(await createPaymentOrder(makeDeps(w), { userId: "", orderId: ORDER_A })).ok);
  assert.equal(w.createOrderCalls, 0);
});

test("[mock] create: zero, negative, null and over-limit order totals are rejected", async () => {
  for (const bad of [0, "0.00", -50, null, "abc", 9_999_999]) {
    const w = makeWorld();
    w.orders.get(ORDER_A)!.subtotalInr = bad as never;
    const r = await createPaymentOrder(makeDeps(w), { userId: USER_A, orderId: ORDER_A });
    assert.ok(!r.ok && r.code === "invalid_amount", `total ${String(bad)}`);
    assert.equal(w.createOrderCalls, 0);
  }
});

test("[mock] create: non-pending (cancelled/confirmed) orders cannot be paid", async () => {
  for (const status of ["cancelled", "confirmed", "shipped"]) {
    const w = makeWorld();
    w.orders.get(ORDER_A)!.status = status;
    const r = await createPaymentOrder(makeDeps(w), { userId: USER_A, orderId: ORDER_A });
    assert.ok(!r.ok && r.code === "order_not_payable", status);
    assert.equal(w.createOrderCalls, 0);
  }
});

test("[mock] create: duplicate request reuses the same Razorpay order (created once)", async () => {
  const w = makeWorld();
  const d = makeDeps(w);
  const a = await createPaymentOrder(d, { userId: USER_A, orderId: ORDER_A });
  const b = await createPaymentOrder(d, { userId: USER_A, orderId: ORDER_A });
  assert.ok(a.ok && b.ok && a.razorpayOrderId === b.razorpayOrderId);
  assert.equal(w.createOrderCalls, 1);
});

test("[mock] create: price change after payment order exists is detected, not silently re-priced", async () => {
  const w = makeWorld();
  const d = makeDeps(w);
  await createPaymentOrder(d, { userId: USER_A, orderId: ORDER_A });
  w.orders.get(ORDER_A)!.subtotalInr = "15000.00";
  const r = await createPaymentOrder(d, { userId: USER_A, orderId: ORDER_A });
  assert.ok(!r.ok && r.code === "invalid_amount");
});

test("[mock] create: an order with an authorized/captured payment cannot start another payment", async () => {
  const w = makeWorld();
  w.settled.add(ORDER_A);
  const r = await createPaymentOrder(makeDeps(w), { userId: USER_A, orderId: ORDER_A });
  assert.ok(!r.ok && r.code === "payment_in_progress");
  assert.equal(w.createOrderCalls, 0);
});

test("[mock] create: Razorpay failure returns a generic message with no secrets", async () => {
  const w = makeWorld();
  w.createOrderError = new RazorpayApiError("Razorpay request failed", 500, "SERVER_ERROR");
  const r = await createPaymentOrder(makeDeps(w), { userId: USER_A, orderId: ORDER_A });
  assert.ok(!r.ok && r.code === "razorpay_unavailable");
  const dump = JSON.stringify(r) + w.logs.join("");
  assert.ok(!dump.includes(KEY_SECRET) && !dump.includes(WH_SECRET));
});

test("[mock] create: concurrent duplicate (Razorpay duplicate-receipt error) falls back to the row created first", async () => {
  const w = makeWorld();
  w.createOrderError = new RazorpayApiError("Razorpay request failed", 400, "BAD_REQUEST_ERROR");
  const d = makeDeps(w);
  // the "other request" registers its order while ours is failing
  const origGet = d.db.getRazorpayOrderForOrder;
  let calls = 0;
  d.db.getRazorpayOrderForOrder = async (u, o) => {
    calls++;
    if (calls === 2) w.ros.set(ORDER_A, { orderId: ORDER_A, userId: USER_A, razorpayOrderId: RZP_ORDER, amountPaise: 1240000, currency: "INR" });
    return origGet(u, o);
  };
  const r = await createPaymentOrder(d, { userId: USER_A, orderId: ORDER_A });
  assert.ok(r.ok && r.razorpayOrderId === RZP_ORDER);
});

// ======================================================== checkout verification
function withRo(w: World) {
  w.ros.set(ORDER_A, { orderId: ORDER_A, userId: USER_A, razorpayOrderId: RZP_ORDER, amountPaise: 1240000, currency: "INR" });
}
const sig = (order = RZP_ORDER, pay = PAY) => signForTests(KEY_SECRET, `${order}|${pay}`);
const verifyInput = (over: Partial<Parameters<typeof verifyCheckoutPayment>[1]> = {}) => ({
  userId: USER_A,
  orderId: ORDER_A,
  razorpayOrderId: RZP_ORDER,
  razorpayPaymentId: PAY,
  razorpaySignature: sig(),
  ...over,
});

test("[mock] verify: valid signature + matching Razorpay payment marks paid via the DB function", async () => {
  const w = makeWorld();
  withRo(w);
  const r = await verifyCheckoutPayment(makeDeps(w), verifyInput());
  assert.deepEqual(r, { ok: true, state: "paid" });
  assert.equal(w.applyCalls.length, 1);
  assert.equal(w.applyCalls[0].status, "captured");
  assert.equal(w.applyCalls[0].amountPaise, 1240000);
  assert.equal(w.applyCalls[0].expectedUserId, USER_A);
});

test("[mock] verify: invalid signature is rejected and nothing is written", async () => {
  const w = makeWorld();
  withRo(w);
  const r = await verifyCheckoutPayment(makeDeps(w), verifyInput({ razorpaySignature: "0".repeat(64) }));
  assert.ok(!r.ok && r.code === "invalid_signature");
  assert.equal(w.applyCalls.length, 0);
});

test("[mock] verify: missing / malformed signature is rejected", async () => {
  const w = makeWorld();
  withRo(w);
  for (const s of ["", "abc", "z".repeat(64), undefined]) {
    const r = await verifyCheckoutPayment(makeDeps(w), verifyInput({ razorpaySignature: s as never }));
    assert.ok(!r.ok && r.code === "invalid_request");
  }
  assert.equal(w.applyCalls.length, 0);
});

test("[mock] verify: signature for a different payment id is rejected", async () => {
  const w = makeWorld();
  withRo(w);
  const r = await verifyCheckoutPayment(makeDeps(w), verifyInput({ razorpayPaymentId: "pay_Another1234567", razorpaySignature: sig(RZP_ORDER, PAY) }));
  assert.ok(!r.ok && r.code === "invalid_signature");
  assert.equal(w.applyCalls.length, 0);
});

test("[mock] verify: wrong Razorpay order id (not linked to this order) is rejected", async () => {
  const w = makeWorld();
  withRo(w);
  const other = "order_OtherOrder99999";
  const r = await verifyCheckoutPayment(makeDeps(w), verifyInput({ razorpayOrderId: other, razorpaySignature: sig(other) }));
  assert.ok(!r.ok && r.code === "order_mismatch");
  assert.equal(w.applyCalls.length, 0);
});

test("[mock] verify: a payment for order A cannot be attached to a different internal order", async () => {
  const w = makeWorld();
  withRo(w);
  const r = await verifyCheckoutPayment(makeDeps(w), verifyInput({ orderId: "22222222-2222-4222-8222-222222222222" }));
  assert.ok(!r.ok && r.code === "order_mismatch");
});

test("[mock] verify: another customer cannot verify (ownership mismatch)", async () => {
  const w = makeWorld();
  withRo(w);
  const r = await verifyCheckoutPayment(makeDeps(w), verifyInput({ userId: USER_B }));
  assert.ok(!r.ok && r.code === "order_mismatch");
  assert.equal(w.applyCalls.length, 0);
});

test("[mock] verify: replaying the same callback is idempotent (success, no error)", async () => {
  const w = makeWorld();
  withRo(w);
  const d = makeDeps(w);
  const first = await verifyCheckoutPayment(d, verifyInput());
  w.applyResult = { outcome: "duplicate", paymentStatus: "captured", orderStatus: "confirmed" };
  const second = await verifyCheckoutPayment(d, verifyInput());
  assert.deepEqual(first, { ok: true, state: "paid" });
  assert.deepEqual(second, { ok: true, state: "paid" });
});

test("[mock] verify: Razorpay amount/currency/order mismatch is refused", async () => {
  for (const bad of [
    { amount: 100 },
    { currency: "USD" },
    { order_id: "order_Unrelated12345" },
    { order_id: null },
  ]) {
    const w = makeWorld();
    withRo(w);
    w.fetchResult = { id: PAY, order_id: RZP_ORDER, amount: 1240000, currency: "INR", status: "captured", ...bad };
    const r = await verifyCheckoutPayment(makeDeps(w), verifyInput());
    assert.ok(!r.ok && r.code === "amount_mismatch", JSON.stringify(bad));
    assert.equal(w.applyCalls.length, 0);
  }
});

test("[mock] verify: failed and incomplete payments never mark an order paid", async () => {
  for (const [status, code] of [["failed", "payment_failed"], ["created", "payment_incomplete"]] as const) {
    const w = makeWorld();
    withRo(w);
    w.fetchResult = { id: PAY, order_id: RZP_ORDER, amount: 1240000, currency: "INR", status };
    const r = await verifyCheckoutPayment(makeDeps(w), verifyInput());
    assert.ok(!r.ok && r.code === code);
    assert.equal(w.applyCalls.length, 0);
  }
});

test("[mock] verify: authorized (not captured) is reported as awaiting confirmation, not paid", async () => {
  const w = makeWorld();
  withRo(w);
  w.fetchResult = { id: PAY, order_id: RZP_ORDER, amount: 1240000, currency: "INR", status: "authorized" };
  w.applyResult = { outcome: "authorized", paymentStatus: "authorized" };
  const r = await verifyCheckoutPayment(makeDeps(w), verifyInput());
  assert.deepEqual(r, { ok: true, state: "authorized" });
  assert.equal(w.applyCalls[0].status, "authorized");
});

test("[mock] verify: late payment on a cancelled order is surfaced as refund-pending, not success", async () => {
  const w = makeWorld();
  withRo(w);
  w.applyResult = { outcome: "captured_order_cancelled", requiresRefund: true };
  const r = await verifyCheckoutPayment(makeDeps(w), verifyInput());
  assert.ok(!r.ok && r.code === "order_cancelled_refund_pending");
});

test("[mock] verify: Razorpay lookup failure is reported as temporary, nothing is marked paid", async () => {
  const w = makeWorld();
  withRo(w);
  w.fetchResult = new RazorpayApiError("x", 0, "network_error");
  const r = await verifyCheckoutPayment(makeDeps(w), verifyInput());
  assert.ok(!r.ok && r.code === "verification_unavailable");
  assert.equal(w.applyCalls.length, 0);
});

// ================================================================== webhook
function wh(event: string, paymentStatus: string, over: Record<string, unknown> = {}, extraPayload: Record<string, unknown> = {}) {
  return JSON.stringify({
    entity: "event",
    account_id: "acc_Test",
    event,
    contains: ["payment"],
    payload: {
      payment: { entity: { id: PAY, entity: "payment", amount: 1240000, currency: "INR", status: paymentStatus, order_id: RZP_ORDER, ...over } },
      ...extraPayload,
    },
    created_at: 1_780_000_000,
  });
}
const send = (w: World, raw: string, headers: { sig?: string | null; id?: string | null } = {}) =>
  handleRazorpayWebhook(makeDeps(w), {
    rawBody: raw,
    signatureHeader: headers.sig === undefined ? signForTests(WH_SECRET, raw) : headers.sig,
    eventIdHeader: headers.id === undefined ? "evt_0001" : headers.id,
  });

test("[mock] webhook: valid payment.captured is processed with server-validated fields", async () => {
  const w = makeWorld();
  const r = await send(w, wh("payment.captured", "captured"));
  assert.equal(r.status, 200);
  assert.equal(r.body.outcome, "paid");
  assert.equal(w.webhookCalls.length, 1);
  const c = w.webhookCalls[0];
  assert.deepEqual([c.status, c.amountPaise, c.currency, c.razorpayOrderId, c.paymentId, c.eventId], ["captured", 1240000, "INR", RZP_ORDER, PAY, "evt_0001"]);
  assert.match(c.payloadSha256, /^[0-9a-f]{64}$/);
});

test("[mock] webhook: invalid signature => 401 and no database access", async () => {
  const w = makeWorld();
  const r = await send(w, wh("payment.captured", "captured"), { sig: "0".repeat(64) });
  assert.equal(r.status, 401);
  assert.equal(w.webhookCalls.length, 0);
});

test("[mock] webhook: signature made with the wrong secret is rejected (forgery)", async () => {
  const w = makeWorld();
  const raw = wh("payment.captured", "captured");
  const r = await send(w, raw, { sig: signForTests(KEY_SECRET, raw) });
  assert.equal(r.status, 401);
  assert.equal(w.webhookCalls.length, 0);
});

test("[mock] webhook: missing signature header => 400, no database access", async () => {
  const w = makeWorld();
  const r = await send(w, wh("payment.captured", "captured"), { sig: null });
  assert.equal(r.status, 400);
  assert.equal(w.webhookCalls.length, 0);
});

test("[mock] webhook: body altered after signing is rejected", async () => {
  const w = makeWorld();
  const raw = wh("payment.captured", "captured");
  const r = await handleRazorpayWebhook(makeDeps(w), {
    rawBody: raw.replace("1240000", "100"),
    signatureHeader: signForTests(WH_SECRET, raw),
    eventIdHeader: "evt_0001",
  });
  assert.equal(r.status, 401);
  assert.equal(w.webhookCalls.length, 0);
});

test("[mock] webhook: missing or malformed event id => 400", async () => {
  const w = makeWorld();
  assert.equal((await send(w, wh("payment.captured", "captured"), { id: null })).status, 400);
  assert.equal((await send(w, wh("payment.captured", "captured"), { id: "bad id!" })).status, 400);
  assert.equal(w.webhookCalls.length, 0);
});

test("[mock] webhook: duplicate event is acknowledged without reprocessing side effects", async () => {
  const w = makeWorld();
  w.webhookResult = { outcome: "duplicate_event" };
  const r = await send(w, wh("payment.captured", "captured"));
  assert.equal(r.status, 200);
  assert.equal(r.body.outcome, "duplicate_event");
});

test("[mock] webhook: unknown / irrelevant authentic events are acknowledged and ignored", async () => {
  const w = makeWorld();
  const r = await send(w, JSON.stringify({ entity: "event", event: "refund.processed", payload: {} }));
  assert.equal(r.status, 200);
  assert.equal(r.body.outcome, "ignored_event");
  assert.equal(w.webhookCalls.length, 0);
});

test("[mock] webhook: delayed / out-of-order events are passed to the database state machine", async () => {
  const w = makeWorld();
  w.webhookResult = { outcome: "ignored_out_of_order" };
  const r = await send(w, wh("payment.authorized", "authorized"));
  assert.equal(r.status, 200);
  assert.equal(r.body.outcome, "ignored_out_of_order");
  assert.equal(w.webhookCalls[0].status, "authorized");
});

test("[mock] webhook: payment.failed is forwarded with its error code and never as paid", async () => {
  const w = makeWorld();
  w.webhookResult = { outcome: "failed" };
  const r = await send(w, wh("payment.failed", "failed", { error_code: "BAD_REQUEST_ERROR" }));
  assert.equal(r.status, 200);
  assert.equal(w.webhookCalls[0].status, "failed");
  assert.equal(w.webhookCalls[0].failureCode, "BAD_REQUEST_ERROR");
});

test("[mock] webhook: order.paid is treated as a captured payment and cross-checked", async () => {
  const w = makeWorld();
  const orderEntity = { id: RZP_ORDER, entity: "order", amount: 1240000, amount_paid: 1240000, status: "paid" };
  const r = await send(w, wh("order.paid", "captured", {}, { order: { entity: orderEntity } }));
  assert.equal(r.status, 200);
  assert.equal(w.webhookCalls[0].status, "captured");
  // inconsistent order entity => ignored
  const w2 = makeWorld();
  const bad = await send(w2, wh("order.paid", "captured", {}, { order: { entity: { ...orderEntity, amount_paid: 5 } } }));
  assert.equal(bad.body.outcome, "ignored_inconsistent_order");
  assert.equal(w2.webhookCalls.length, 0);
});

test("[mock] webhook: invalid amounts are never sent to the database", async () => {
  for (const amount of [-1, 0, 12.5, "1240000", null]) {
    const w = makeWorld();
    const r = await send(w, wh("payment.captured", "captured", { amount }));
    assert.equal(r.body.outcome, "ignored_malformed", String(amount));
    assert.equal(w.webhookCalls.length, 0);
  }
});

test("[mock] webhook: wrong currency / wrong order association reach the DB, which rejects them", async () => {
  const w = makeWorld();
  w.webhookResult = { outcome: "rejected_amount_mismatch" };
  const r = await send(w, wh("payment.captured", "captured", { currency: "USD" }));
  assert.equal(r.status, 200);
  assert.equal(w.webhookCalls[0].currency, "USD");
  const w2 = makeWorld();
  w2.webhookResult = { outcome: "unknown_order" };
  const r2 = await send(w2, wh("payment.captured", "captured", { order_id: "order_Unrelated12345" }));
  assert.equal(r2.body.outcome, "unknown_order");
});

test("[mock] webhook: malformed identifiers are ignored before any database access", async () => {
  const w = makeWorld();
  const r = await send(w, wh("payment.captured", "captured", { id: "../../etc/passwd", order_id: "x" }));
  assert.equal(r.body.outcome, "ignored_malformed");
  assert.equal(w.webhookCalls.length, 0);
});

test("[mock] webhook: payment entity status contradicting the event is ignored", async () => {
  const w = makeWorld();
  const r = await send(w, wh("payment.captured", "failed"));
  assert.equal(r.body.outcome, "ignored_inconsistent_status");
  assert.equal(w.webhookCalls.length, 0);
});

test("[mock] webhook: invalid JSON (with valid signature) => 400", async () => {
  const w = makeWorld();
  const r = await send(w, "{not json");
  assert.equal(r.status, 400);
});

test("[mock] webhook: database failure => 500 so Razorpay retries", async () => {
  const w = makeWorld();
  w.webhookResult = new Error("db down");
  const r = await send(w, wh("payment.captured", "captured"));
  assert.equal(r.status, 500);
});

test("[mock] webhook: oversized body => 413; unconfigured secret => 503", async () => {
  const w = makeWorld();
  assert.equal((await send(w, "x".repeat(300 * 1024))).status, 413);
  const d = makeDeps(w);
  d.config = { ...CONFIG, webhookSecret: null };
  const r = await handleRazorpayWebhook(d, { rawBody: "{}", signatureHeader: "a".repeat(64), eventIdHeader: "e1" });
  assert.equal(r.status, 503);
});

test("[mock] logging never includes secrets, signatures or raw bodies", async () => {
  const w = makeWorld();
  withRo(w);
  await verifyCheckoutPayment(makeDeps(w), verifyInput({ razorpaySignature: "0".repeat(64) }));
  await send(w, wh("payment.captured", "captured"), { sig: "f".repeat(64) });
  const logs = w.logs.join("\n");
  for (const s of [KEY_SECRET, WH_SECRET, "0".repeat(64), "f".repeat(64), "payload"]) assert.ok(!logs.includes(s));
});
