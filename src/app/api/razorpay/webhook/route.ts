import { NextResponse } from "next/server";
import { getPaymentDeps } from "@/lib/payments/server-deps";
import { handleRazorpayWebhook, MAX_WEBHOOK_BODY_BYTES } from "@/lib/payments/service";

/**
 * Razorpay webhook receiver. Authenticity comes solely from the
 * X-Razorpay-Signature HMAC over the RAW body; no cookies or sessions are used.
 * The signature is verified before the body is parsed or any database access.
 */
export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_WEBHOOK_BODY_BYTES) {
    return NextResponse.json({ ok: false, error: "payload_too_large" }, { status: 413 });
  }

  const rawBody = await request.text();

  const built = await getPaymentDeps({ requireWebhookSecret: true });
  if (!built.ok) {
    console.error(JSON.stringify({ evt: "payments.webhook.not_configured", problems: built.problems }));
    return NextResponse.json({ ok: false, error: "webhook_not_configured" }, { status: 503 });
  }

  const result = await handleRazorpayWebhook(built.deps, {
    rawBody,
    signatureHeader: request.headers.get("x-razorpay-signature"),
    eventIdHeader: request.headers.get("x-razorpay-event-id"),
  });
  return NextResponse.json(result.body, { status: result.status });
}
