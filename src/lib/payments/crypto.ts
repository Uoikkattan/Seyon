import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const RZP_ORDER_ID_RE = /^order_[A-Za-z0-9]{6,40}$/;
export const RZP_PAYMENT_ID_RE = /^pay_[A-Za-z0-9]{6,40}$/;
const HEX_SHA256_RE = /^[0-9a-f]{64}$/i;

function hmacHex(secret: string, message: string | Buffer): string {
  return createHmac("sha256", secret).update(message).digest("hex");
}

function safeEqualHex(expectedHex: string, providedHex: string): boolean {
  if (!HEX_SHA256_RE.test(providedHex)) return false;
  const a = Buffer.from(expectedHex, "hex");
  const b = Buffer.from(providedHex, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export function sha256Hex(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

/**
 * Standard Checkout success signature (Razorpay docs):
 *   hmac_sha256(razorpay_order_id + "|" + razorpay_payment_id, key_secret)
 * `orderId` MUST be the Razorpay order id stored on the server, not a value
 * taken from the browser. Constant-time comparison; malformed input => false.
 */
export function verifyCheckoutSignature(input: {
  orderId: string;
  paymentId: string;
  signature: string;
  keySecret: string;
}): boolean {
  const { orderId, paymentId, signature, keySecret } = input;
  if (!keySecret || !RZP_ORDER_ID_RE.test(orderId) || !RZP_PAYMENT_ID_RE.test(paymentId)) {
    return false;
  }
  if (typeof signature !== "string") return false;
  return safeEqualHex(hmacHex(keySecret, `${orderId}|${paymentId}`), signature);
}

/**
 * Webhook signature (Razorpay docs): hmac_sha256(raw request body, webhook secret),
 * compared with the X-Razorpay-Signature header. The body must be the exact raw bytes.
 */
export function verifyWebhookSignature(
  rawBody: string | Buffer,
  signatureHeader: string | null | undefined,
  webhookSecret: string
): boolean {
  if (!webhookSecret || !signatureHeader || typeof signatureHeader !== "string") return false;
  return safeEqualHex(hmacHex(webhookSecret, rawBody), signatureHeader.trim());
}
