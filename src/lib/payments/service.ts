import { inrToPaise } from "./amounts";
import {
  RZP_ORDER_ID_RE,
  RZP_PAYMENT_ID_RE,
  sha256Hex,
  verifyCheckoutSignature,
  verifyWebhookSignature,
} from "./crypto";
import type { RazorpayConfig } from "./config";
import { RazorpayApiError, type RazorpayClient } from "./razorpay-api";

/**
 * Payment orchestration. All I/O is injected (PaymentDeps) so the same code is
 * exercised by mock-based unit tests and wired to Supabase/Razorpay in
 * src/lib/payments/server-deps.ts. Nothing here trusts browser-supplied amounts
 * or payment status: amounts come from the database order, paid state only
 * from a verified signature + a server-side Razorpay lookup, or a verified webhook.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EVENT_ID_RE = /^[A-Za-z0-9_.:-]{1,100}$/;
export const MAX_WEBHOOK_BODY_BYTES = 256 * 1024;

export interface OwnedOrder {
  id: string;
  orderNumber: string;
  status: string;
  subtotalInr: number | string | null;
}

export interface RazorpayOrderRow {
  orderId: string;
  userId: string;
  razorpayOrderId: string;
  amountPaise: number;
  currency: string;
}

export interface ApplyResult {
  outcome: string;
  orderStatus?: string;
  paymentStatus?: string;
  requiresRefund?: boolean;
}

export interface PaymentDeps {
  config: RazorpayConfig;
  razorpay: RazorpayClient;
  db: {
    /** Order owned by this user (RLS-scoped). null when missing or not theirs. */
    getOwnedOrder(userId: string, orderId: string): Promise<OwnedOrder | null>;
    /** Razorpay order for an internal order, visible to this user only. */
    getRazorpayOrderForOrder(userId: string, orderId: string): Promise<RazorpayOrderRow | null>;
    getRazorpayOrderById(userId: string, razorpayOrderId: string): Promise<RazorpayOrderRow | null>;
    /** True when the order already has an authorized or captured payment. */
    hasSettledPayment(orderId: string): Promise<boolean>;
    registerRazorpayOrder(a: {
      orderId: string;
      userId: string;
      razorpayOrderId: string;
      receipt: string;
      amountPaise: number;
      currency: string;
    }): Promise<{ razorpayOrderId: string; amountPaise: number }>;
    applyPayment(a: {
      razorpayOrderId: string;
      paymentId: string;
      amountPaise: number;
      currency: string;
      status: "authorized" | "captured";
      expectedUserId: string;
    }): Promise<ApplyResult>;
    processWebhook(a: {
      eventId: string;
      eventType: string;
      payloadSha256: string;
      eventCreatedAt: string | null;
      razorpayOrderId: string;
      paymentId: string;
      amountPaise: number;
      currency: string;
      status: "authorized" | "captured" | "failed";
      failureCode: string | null;
    }): Promise<ApplyResult>;
  };
  log: (event: string, meta?: Record<string, string | number | boolean | null>) => void;
}

// ---------------------------------------------------------------- creation
export type CreatePaymentResult =
  | {
      ok: true;
      keyId: string;
      razorpayOrderId: string;
      amountPaise: number;
      currency: "INR";
      orderNumber: string;
    }
  | { ok: false; code: CreateFailureCode; message: string };

export type CreateFailureCode =
  | "invalid_request"
  | "order_not_found"
  | "order_not_payable"
  | "invalid_amount"
  | "payment_in_progress"
  | "razorpay_unavailable";

const fail = <C extends string>(code: C, message: string) => ({ ok: false as const, code, message });

export async function createPaymentOrder(
  deps: PaymentDeps,
  input: { userId: string; orderId: string }
): Promise<CreatePaymentResult> {
  const { userId, orderId } = input;
  if (!UUID_RE.test(userId) || !UUID_RE.test(orderId)) {
    return fail("invalid_request", "Invalid payment request.");
  }

  // Ownership: the lookup is scoped to this user, so another customer's order
  // is indistinguishable from a missing one (no IDOR oracle).
  const order = await deps.db.getOwnedOrder(userId, orderId);
  if (!order) return fail("order_not_found", "Order not found.");
  if (order.status !== "pending") {
    return fail("order_not_payable", "This order is no longer awaiting payment.");
  }

  const amount = inrToPaise(order.subtotalInr);
  if (!amount.ok) return fail("invalid_amount", amount.error);
  const amountPaise = amount.paise;

  if (await deps.db.hasSettledPayment(orderId)) {
    return fail("payment_in_progress", "A payment for this order is already being processed.");
  }

  const success = (razorpayOrderId: string): CreatePaymentResult => ({
    ok: true,
    keyId: deps.config.publicKeyId,
    razorpayOrderId,
    amountPaise,
    currency: "INR",
    orderNumber: order.orderNumber,
  });

  const existing = await deps.db.getRazorpayOrderForOrder(userId, orderId);
  if (existing) {
    if (existing.amountPaise !== amountPaise || existing.currency !== "INR") {
      return fail("invalid_amount", "The order total no longer matches the payment order.");
    }
    return success(existing.razorpayOrderId);
  }

  const receipt = order.orderNumber.slice(0, 40);
  let created;
  try {
    created = await deps.razorpay.createOrder({
      amountPaise,
      receipt,
      notes: { internal_order_id: order.id, order_number: order.orderNumber },
    });
  } catch (e) {
    // A concurrent request may have created it first (Razorpay rejects a duplicate receipt).
    const raced = await deps.db.getRazorpayOrderForOrder(userId, orderId);
    if (raced && raced.amountPaise === amountPaise) return success(raced.razorpayOrderId);
    deps.log("payment.create.razorpay_error", {
      status: e instanceof RazorpayApiError ? e.status : -1,
      code: e instanceof RazorpayApiError ? e.code : "unknown",
    });
    return fail("razorpay_unavailable", "Payments are temporarily unavailable. Please try again.");
  }

  const registered = await deps.db.registerRazorpayOrder({
    orderId,
    userId,
    razorpayOrderId: created.id,
    receipt,
    amountPaise,
    currency: "INR",
  });
  return success(registered.razorpayOrderId);
}

// ------------------------------------------------------- checkout verification
export type VerifyPaymentResult =
  | { ok: true; state: "paid" | "authorized"; orderNumber?: string }
  | { ok: false; code: VerifyFailureCode; message: string };

export type VerifyFailureCode =
  | "invalid_request"
  | "order_mismatch"
  | "invalid_signature"
  | "payment_failed"
  | "payment_incomplete"
  | "amount_mismatch"
  | "order_cancelled_refund_pending"
  | "verification_unavailable";

export async function verifyCheckoutPayment(
  deps: PaymentDeps,
  input: {
    userId: string;
    orderId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }
): Promise<VerifyPaymentResult> {
  const { userId, orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = input;
  if (
    !UUID_RE.test(userId) ||
    !UUID_RE.test(orderId) ||
    !RZP_ORDER_ID_RE.test(razorpayOrderId) ||
    !RZP_PAYMENT_ID_RE.test(razorpayPaymentId) ||
    typeof razorpaySignature !== "string" ||
    !/^[0-9a-fA-F]{64}$/.test(razorpaySignature)
  ) {
    return fail("invalid_request", "Invalid payment confirmation.");
  }

  // The Razorpay order id used for verification comes from OUR database row
  // (owned by this user and linked to this internal order), never from the browser alone.
  const ro = await deps.db.getRazorpayOrderById(userId, razorpayOrderId);
  if (!ro || ro.orderId !== orderId || ro.userId !== userId) {
    deps.log("payment.verify.order_mismatch");
    return fail("order_mismatch", "This payment does not belong to this order.");
  }

  const signatureOk = verifyCheckoutSignature({
    orderId: ro.razorpayOrderId,
    paymentId: razorpayPaymentId,
    signature: razorpaySignature,
    keySecret: deps.config.keySecret,
  });
  if (!signatureOk) {
    deps.log("payment.verify.bad_signature");
    return fail("invalid_signature", "We could not verify this payment.");
  }

  let payment;
  try {
    payment = await deps.razorpay.fetchPayment(razorpayPaymentId);
  } catch (e) {
    deps.log("payment.verify.fetch_error", {
      status: e instanceof RazorpayApiError ? e.status : -1,
    });
    return fail(
      "verification_unavailable",
      "We could not confirm your payment right now. If you were charged, it will be confirmed automatically shortly."
    );
  }

  if (
    payment.order_id !== ro.razorpayOrderId ||
    payment.amount !== ro.amountPaise ||
    payment.currency !== ro.currency
  ) {
    deps.log("payment.verify.amount_or_order_mismatch");
    return fail("amount_mismatch", "The payment details do not match this order.");
  }
  if (payment.status === "failed") return fail("payment_failed", "The payment failed. Please try again.");
  if (payment.status !== "captured" && payment.status !== "authorized") {
    return fail("payment_incomplete", "The payment has not completed yet.");
  }

  const result = await deps.db.applyPayment({
    razorpayOrderId: ro.razorpayOrderId,
    paymentId: razorpayPaymentId,
    amountPaise: ro.amountPaise,
    currency: ro.currency,
    status: payment.status,
    expectedUserId: userId,
  });
  deps.log("payment.verify.applied", { outcome: result.outcome });

  switch (result.outcome) {
    case "paid":
    case "paid_order_already_progressed":
    case "captured_duplicate_payment":
      return { ok: true, state: "paid" };
    case "duplicate":
      return result.paymentStatus === "captured"
        ? { ok: true, state: "paid" }
        : { ok: true, state: "authorized" };
    case "authorized":
      return { ok: true, state: "authorized" };
    case "captured_order_cancelled":
      return fail(
        "order_cancelled_refund_pending",
        "This order was cancelled before your payment completed. The payment will be refunded; please contact SEYON."
      );
    default:
      return fail("verification_unavailable", "We could not confirm your payment right now.");
  }
}

// ----------------------------------------------------------------- webhook
export interface WebhookResponse {
  status: number;
  body: { ok: boolean; outcome?: string; error?: string };
}

const WEBHOOK_STATUS: Record<string, "authorized" | "captured" | "failed"> = {
  "payment.authorized": "authorized",
  "payment.captured": "captured",
  "payment.failed": "failed",
  "order.paid": "captured",
};

const asObj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

export async function handleRazorpayWebhook(
  deps: PaymentDeps,
  input: {
    rawBody: string;
    signatureHeader: string | null;
    eventIdHeader: string | null;
  }
): Promise<WebhookResponse> {
  const { rawBody, signatureHeader, eventIdHeader } = input;

  if (Buffer.byteLength(rawBody, "utf8") > MAX_WEBHOOK_BODY_BYTES) {
    return { status: 413, body: { ok: false, error: "payload_too_large" } };
  }
  if (!deps.config.webhookSecret) {
    deps.log("webhook.not_configured");
    return { status: 503, body: { ok: false, error: "webhook_not_configured" } };
  }
  if (!signatureHeader) {
    return { status: 400, body: { ok: false, error: "missing_signature" } };
  }
  // Signature is verified over the exact raw body BEFORE any parsing or DB access.
  if (!verifyWebhookSignature(rawBody, signatureHeader, deps.config.webhookSecret)) {
    deps.log("webhook.bad_signature");
    return { status: 401, body: { ok: false, error: "invalid_signature" } };
  }
  if (!eventIdHeader || !EVENT_ID_RE.test(eventIdHeader)) {
    return { status: 400, body: { ok: false, error: "missing_event_id" } };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return { status: 400, body: { ok: false, error: "invalid_json" } };
  }
  const evt = asObj(parsed);
  const eventType = typeof evt?.event === "string" ? evt.event : "";
  const status = WEBHOOK_STATUS[eventType];
  if (!evt || !status) {
    // Authentic but irrelevant event (e.g. refund.*): acknowledge so Razorpay stops retrying.
    deps.log("webhook.ignored_event");
    return { status: 200, body: { ok: true, outcome: "ignored_event" } };
  }

  const payload = asObj(evt.payload);
  const pay = asObj(asObj(payload?.payment)?.entity);
  const paymentId = pay?.id;
  const rzpOrderId = pay?.order_id;
  const amount = pay?.amount;
  const currency = pay?.currency;
  if (
    typeof paymentId !== "string" ||
    !RZP_PAYMENT_ID_RE.test(paymentId) ||
    typeof rzpOrderId !== "string" ||
    !RZP_ORDER_ID_RE.test(rzpOrderId) ||
    typeof amount !== "number" ||
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    typeof currency !== "string"
  ) {
    deps.log("webhook.malformed_payload", { event: eventType });
    return { status: 200, body: { ok: true, outcome: "ignored_malformed" } };
  }

  // The payment entity's own status must agree with the event semantics.
  if (pay?.status !== status) {
    deps.log("webhook.status_inconsistent", { event: eventType });
    return { status: 200, body: { ok: true, outcome: "ignored_inconsistent_status" } };
  }

  if (eventType === "order.paid") {
    const ord = asObj(asObj(payload?.order)?.entity);
    if (!ord || ord.id !== rzpOrderId || ord.status !== "paid" || ord.amount_paid !== amount) {
      deps.log("webhook.order_paid_inconsistent");
      return { status: 200, body: { ok: true, outcome: "ignored_inconsistent_order" } };
    }
  }

  const createdAt =
    typeof evt.created_at === "number" && Number.isFinite(evt.created_at)
      ? new Date(evt.created_at * 1000).toISOString()
      : null;
  const failureCode =
    typeof pay?.error_code === "string" && pay.error_code.length > 0
      ? pay.error_code.slice(0, 100)
      : null;

  try {
    const result = await deps.db.processWebhook({
      eventId: eventIdHeader,
      eventType,
      payloadSha256: sha256Hex(rawBody),
      eventCreatedAt: createdAt,
      razorpayOrderId: rzpOrderId,
      paymentId,
      amountPaise: amount,
      currency,
      status,
      failureCode,
    });
    deps.log("webhook.processed", { event: eventType, outcome: result.outcome });
    return { status: 200, body: { ok: true, outcome: result.outcome } };
  } catch {
    // Transient/unexpected failure: non-2xx so Razorpay retries. The DB rolled back
    // the event row in the same transaction, so the retry is processed normally.
    deps.log("webhook.processing_error", { event: eventType });
    return { status: 500, body: { ok: false, error: "processing_error" } };
  }
}
