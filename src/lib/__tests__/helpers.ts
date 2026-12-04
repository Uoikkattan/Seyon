import { createHmac } from "node:crypto";

/** Test-only: produce an HMAC-SHA256 hex signature the way Razorpay does. */
export function signForTests(secret: string, message: string | Buffer): string {
  return createHmac("sha256", secret).update(message).digest("hex");
}
