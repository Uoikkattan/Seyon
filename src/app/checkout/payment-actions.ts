"use server";

import { requireUser } from "@/lib/auth/dal";
import { getPaymentDeps } from "@/lib/payments/server-deps";
import {
  createPaymentOrder,
  verifyCheckoutPayment,
  type CreatePaymentResult,
  type VerifyPaymentResult,
} from "@/lib/payments/service";

const UNAVAILABLE =
  "Online payment is not available right now. Please contact SEYON to complete your order.";

/**
 * Creates (or returns) the Razorpay order for the signed-in customer's own
 * pending order. The amount is read from the database order on the server; the
 * browser supplies only the order id.
 */
export async function createRazorpayOrderAction(orderId: string): Promise<CreatePaymentResult> {
  const user = await requireUser("/checkout");
  const built = await getPaymentDeps();
  if (!built.ok) {
    console.error(JSON.stringify({ evt: "payments.not_configured", problems: built.problems }));
    return { ok: false, code: "razorpay_unavailable", message: UNAVAILABLE };
  }
  return createPaymentOrder(built.deps, { userId: user.id, orderId: String(orderId ?? "") });
}

/**
 * Verifies the Checkout success callback on the server (HMAC signature + a
 * server-to-server Razorpay lookup) before anything is marked paid. The client's
 * own "success" is never trusted.
 */
export async function verifyRazorpayPaymentAction(input: {
  orderId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): Promise<VerifyPaymentResult> {
  const user = await requireUser("/checkout");
  const built = await getPaymentDeps();
  if (!built.ok) {
    console.error(JSON.stringify({ evt: "payments.not_configured", problems: built.problems }));
    return { ok: false, code: "verification_unavailable", message: UNAVAILABLE };
  }
  return verifyCheckoutPayment(built.deps, {
    userId: user.id,
    orderId: String(input?.orderId ?? ""),
    razorpayOrderId: String(input?.razorpayOrderId ?? ""),
    razorpayPaymentId: String(input?.razorpayPaymentId ?? ""),
    razorpaySignature: String(input?.razorpaySignature ?? ""),
  });
}
