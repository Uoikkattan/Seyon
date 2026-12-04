import assert from "node:assert/strict";
import test from "node:test";
import { inrToPaise, formatInrFromPaise, MAX_PAISE } from "../payments/amounts";
import { parseRazorpayConfig } from "../payments/config";
import { verifyCheckoutSignature, verifyWebhookSignature } from "../payments/crypto";
import { signForTests } from "./helpers";

const KEY_ID = "rzp_test_AbCdEf123456";
const KEY_SECRET = "test_secret_value_1234567890";
const WH_SECRET = "webhook_secret_abcdef";
const VALID_ENV = {
  RAZORPAY_KEY_ID: KEY_ID,
  RAZORPAY_KEY_SECRET: KEY_SECRET,
  RAZORPAY_WEBHOOK_SECRET: WH_SECRET,
  NEXT_PUBLIC_RAZORPAY_KEY_ID: KEY_ID,
};
const ORDER = "order_TestOrder12345";
const PAY = "pay_TestPayment123";

// ------------------------------------------------------------- configuration
test("config: valid TEST configuration is accepted and reports test mode", () => {
  const r = parseRazorpayConfig(VALID_ENV, { requireWebhookSecret: true });
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.config.mode, "test");
    assert.equal(r.config.publicKeyId, KEY_ID);
  }
});

test("config: missing key id is reported by NAME only", () => {
  const r = parseRazorpayConfig({ ...VALID_ENV, RAZORPAY_KEY_ID: undefined });
  assert.ok(!r.ok);
  if (!r.ok) assert.ok(r.problems.some((p) => p.includes("RAZORPAY_KEY_ID is not set")));
});

test("config: missing secret fails safely", () => {
  const r = parseRazorpayConfig({ ...VALID_ENV, RAZORPAY_KEY_SECRET: "" });
  assert.ok(!r.ok);
});

test("config: missing public key id fails", () => {
  const r = parseRazorpayConfig({ ...VALID_ENV, NEXT_PUBLIC_RAZORPAY_KEY_ID: undefined });
  assert.ok(!r.ok);
});

test("config: public key must equal server key id", () => {
  const r = parseRazorpayConfig({ ...VALID_ENV, NEXT_PUBLIC_RAZORPAY_KEY_ID: "rzp_test_Different12345" });
  assert.ok(!r.ok);
});

test("config: LIVE keys are refused (live mode disabled)", () => {
  const r = parseRazorpayConfig({
    ...VALID_ENV,
    RAZORPAY_KEY_ID: "rzp_live_AbCdEf123456",
    NEXT_PUBLIC_RAZORPAY_KEY_ID: "rzp_live_AbCdEf123456",
  });
  assert.ok(!r.ok);
  if (!r.ok) assert.ok(r.problems.some((p) => /LIVE/.test(p)));
});

test("config: invalid key format is rejected", () => {
  assert.ok(!parseRazorpayConfig({ ...VALID_ENV, RAZORPAY_KEY_ID: "nonsense", NEXT_PUBLIC_RAZORPAY_KEY_ID: "nonsense" }).ok);
});

test("config: webhook secret required only when asked", () => {
  const env = { ...VALID_ENV, RAZORPAY_WEBHOOK_SECRET: undefined };
  assert.ok(parseRazorpayConfig(env).ok);
  assert.ok(!parseRazorpayConfig(env, { requireWebhookSecret: true }).ok);
  assert.ok(!parseRazorpayConfig({ ...VALID_ENV, RAZORPAY_WEBHOOK_SECRET: "short" }, { requireWebhookSecret: true }).ok);
});

test("config: problems never contain secret values", () => {
  const r = parseRazorpayConfig({ ...VALID_ENV, RAZORPAY_KEY_ID: "bad", NEXT_PUBLIC_RAZORPAY_KEY_ID: "bad2" }, { requireWebhookSecret: true });
  const dump = JSON.stringify(r);
  for (const secret of [KEY_SECRET, WH_SECRET]) assert.ok(!dump.includes(secret));
});

// ------------------------------------------------------------------- amounts
test("amounts: INR to paise is exact (no float error)", () => {
  assert.deepEqual(inrToPaise(1499), { ok: true, paise: 149900 });
  assert.deepEqual(inrToPaise("1499.50"), { ok: true, paise: 149950 });
  assert.deepEqual(inrToPaise("1499.5"), { ok: true, paise: 149950 });
  assert.deepEqual(inrToPaise(19.99), { ok: true, paise: 1999 });
  assert.deepEqual(inrToPaise(0.29 + 0.01 + 1), { ok: true, paise: 130 });
  assert.deepEqual(inrToPaise("6200.00"), { ok: true, paise: 620000 });
});

test("amounts: zero, negative, malformed, NaN, null and exponent forms are rejected", () => {
  for (const bad of [0, "0", "0.00", -1, "-5", "abc", "", NaN, Infinity, null, undefined, "1e3", "12.345", "0.5"]) {
    assert.equal(inrToPaise(bad as never).ok, false, `should reject ${String(bad)}`);
  }
});

test("amounts: unreasonably large amounts are rejected", () => {
  assert.equal(inrToPaise(MAX_PAISE / 100).ok, true);
  assert.equal(inrToPaise(MAX_PAISE / 100 + 1).ok, false);
  assert.equal(inrToPaise("9999999999").ok, false);
});

test("amounts: display formatting", () => {
  assert.equal(formatInrFromPaise(149900), "₹1,499");
  assert.equal(formatInrFromPaise(149950), "₹1,499.50");
});

// ----------------------------------------------------------- checkout signature
const goodSig = signForTests(KEY_SECRET, `${ORDER}|${PAY}`);

test("signature: valid checkout signature verifies", () => {
  assert.equal(verifyCheckoutSignature({ orderId: ORDER, paymentId: PAY, signature: goodSig, keySecret: KEY_SECRET }), true);
});

test("signature: invalid signature is rejected", () => {
  const bad = "0".repeat(64);
  assert.equal(verifyCheckoutSignature({ orderId: ORDER, paymentId: PAY, signature: bad, keySecret: KEY_SECRET }), false);
});

test("signature: wrong order id is rejected", () => {
  assert.equal(verifyCheckoutSignature({ orderId: "order_OtherOrder9999", paymentId: PAY, signature: goodSig, keySecret: KEY_SECRET }), false);
});

test("signature: wrong payment id is rejected", () => {
  assert.equal(verifyCheckoutSignature({ orderId: ORDER, paymentId: "pay_OtherPayment999", signature: goodSig, keySecret: KEY_SECRET }), false);
});

test("signature: wrong secret is rejected", () => {
  assert.equal(verifyCheckoutSignature({ orderId: ORDER, paymentId: PAY, signature: goodSig, keySecret: "another_secret_value_1" }), false);
});

test("signature: malformed or missing signatures are rejected without throwing", () => {
  for (const sig of ["", "xyz", goodSig.slice(0, 62), goodSig + "00", "g".repeat(64), undefined, null, 123]) {
    assert.equal(
      verifyCheckoutSignature({ orderId: ORDER, paymentId: PAY, signature: sig as never, keySecret: KEY_SECRET }),
      false
    );
  }
});

test("signature: malformed ids are rejected", () => {
  assert.equal(verifyCheckoutSignature({ orderId: "x|y", paymentId: PAY, signature: goodSig, keySecret: KEY_SECRET }), false);
  assert.equal(verifyCheckoutSignature({ orderId: ORDER, paymentId: "pay_", signature: goodSig, keySecret: KEY_SECRET }), false);
});

test("signature: uppercase hex of a valid signature still verifies (case-insensitive hex)", () => {
  assert.equal(verifyCheckoutSignature({ orderId: ORDER, paymentId: PAY, signature: goodSig.toUpperCase(), keySecret: KEY_SECRET }), true);
});

// ------------------------------------------------------------ webhook signature
const body = JSON.stringify({ event: "payment.captured", payload: {} });

test("webhook signature: valid over raw body", () => {
  assert.equal(verifyWebhookSignature(body, signForTests(WH_SECRET, body), WH_SECRET), true);
});

test("webhook signature: tampered body, wrong secret, missing or malformed header are rejected", () => {
  const sig = signForTests(WH_SECRET, body);
  assert.equal(verifyWebhookSignature(body + " ", sig, WH_SECRET), false);
  assert.equal(verifyWebhookSignature(body, sig, "other_webhook_secret"), false);
  assert.equal(verifyWebhookSignature(body, null, WH_SECRET), false);
  assert.equal(verifyWebhookSignature(body, "", WH_SECRET), false);
  assert.equal(verifyWebhookSignature(body, "nothex", WH_SECRET), false);
  assert.equal(verifyWebhookSignature(body, sig, ""), false);
});

test("webhook signature: the API key secret is NOT accepted as the webhook secret", () => {
  assert.equal(verifyWebhookSignature(body, signForTests(KEY_SECRET, body), WH_SECRET), false);
});
