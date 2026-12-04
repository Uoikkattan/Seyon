/**
 * Razorpay configuration validation. Pure (takes an env-like object) so it can
 * be unit tested. It only ever reports variable NAMES in problems, never values.
 * LIVE keys are refused: this integration is TEST MODE only.
 */

export interface RazorpayConfig {
  mode: "test";
  keyId: string;
  keySecret: string;
  publicKeyId: string;
  webhookSecret: string | null;
}

export type RazorpayConfigResult =
  | { ok: true; config: RazorpayConfig }
  | { ok: false; problems: string[] };

type EnvLike = Record<string, string | undefined>;

const TEST_KEY_RE = /^rzp_test_[A-Za-z0-9]{6,40}$/;

export function parseRazorpayConfig(
  env: EnvLike,
  options: { requireWebhookSecret?: boolean } = {}
): RazorpayConfigResult {
  const problems: string[] = [];
  const keyId = env.RAZORPAY_KEY_ID?.trim() ?? "";
  const keySecret = env.RAZORPAY_KEY_SECRET?.trim() ?? "";
  const publicKeyId = env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.trim() ?? "";
  const webhookSecret = env.RAZORPAY_WEBHOOK_SECRET?.trim() ?? "";

  if (!keyId) problems.push("RAZORPAY_KEY_ID is not set");
  else if (keyId.startsWith("rzp_live_")) {
    problems.push("RAZORPAY_KEY_ID is a LIVE key; only TEST keys (rzp_test_…) are permitted");
  } else if (!TEST_KEY_RE.test(keyId)) {
    problems.push("RAZORPAY_KEY_ID is not a valid Razorpay TEST key id");
  }

  if (!keySecret) problems.push("RAZORPAY_KEY_SECRET is not set");
  else if (keySecret.length < 10 || /\s/.test(keySecret)) {
    problems.push("RAZORPAY_KEY_SECRET looks invalid");
  }

  if (!publicKeyId) problems.push("NEXT_PUBLIC_RAZORPAY_KEY_ID is not set");
  else if (publicKeyId.startsWith("rzp_live_")) {
    problems.push("NEXT_PUBLIC_RAZORPAY_KEY_ID is a LIVE key; only TEST keys are permitted");
  } else if (keyId && publicKeyId !== keyId) {
    problems.push("NEXT_PUBLIC_RAZORPAY_KEY_ID must equal RAZORPAY_KEY_ID");
  }

  if (options.requireWebhookSecret) {
    if (!webhookSecret) problems.push("RAZORPAY_WEBHOOK_SECRET is not set");
    else if (webhookSecret.length < 8 || /\s/.test(webhookSecret)) {
      problems.push("RAZORPAY_WEBHOOK_SECRET looks invalid (Razorpay requires at least 8 characters)");
    }
  }

  if (problems.length > 0) return { ok: false, problems };
  return {
    ok: true,
    config: {
      mode: "test",
      keyId,
      keySecret,
      publicKeyId,
      webhookSecret: webhookSecret || null,
    },
  };
}
