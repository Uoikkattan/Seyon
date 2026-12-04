import "server-only";

import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { SupabaseEnvError } from "@/lib/supabase/env";
import { requireSupabaseServiceEnv } from "@/lib/supabase/service-env";
import { parseRazorpayConfig } from "./config";
import { createRazorpayClient } from "./razorpay-api";
import type { ApplyResult, OwnedOrder, PaymentDeps, RazorpayOrderRow } from "./service";

/**
 * Test-only: lets local mock servers stand in for the real Razorpay API host. Honoured ONLY
 * outside production and ONLY for an http://localhost or 127.0.0.1 /v1 URL, so it
 * can never redirect real credentials to another host.
 */
function devApiBaseUrl(): string | undefined {
  const v = process.env.RAZORPAY_API_BASE_URL;
  if (!v || process.env.NODE_ENV === "production") return undefined;
  return /^http:\/\/(127\.0\.0\.1|localhost)(:\d{2,5})?\/v1$/.test(v) ? v : undefined;
}

/** Safe structured logging: event name + non-sensitive scalars only. */
function log(event: string, meta: Record<string, string | number | boolean | null> = {}) {
  console.info(JSON.stringify({ evt: `payments.${event}`, ...meta }));
}

interface RoRow {
  order_id: string;
  user_id: string;
  razorpay_order_id: string;
  amount_paise: number | string;
  currency: string;
}
const RO_COLS = "order_id, user_id, razorpay_order_id, amount_paise, currency";
const mapRo = (r: RoRow): RazorpayOrderRow => ({
  orderId: r.order_id,
  userId: r.user_id,
  razorpayOrderId: r.razorpay_order_id,
  amountPaise: Number(r.amount_paise),
  currency: r.currency,
});

function toApplyResult(data: unknown): ApplyResult {
  const d = (data ?? {}) as Record<string, unknown>;
  return {
    outcome: String(d.outcome ?? "unknown"),
    orderStatus: typeof d.order_status === "string" ? d.order_status : undefined,
    paymentStatus: typeof d.payment_status === "string" ? d.payment_status : undefined,
    requiresRefund: d.requires_refund === true,
  };
}

export type PaymentDepsResult =
  | { ok: true; deps: PaymentDeps }
  | { ok: false; problems: string[] };

/**
 * Builds real dependencies. Returns the NAMES of missing/invalid settings (never
 * values) when Razorpay or the Supabase service role is not configured, so callers
 * fail safely.
 */
export async function getPaymentDeps(
  options: { requireWebhookSecret?: boolean } = {}
): Promise<PaymentDepsResult> {
  const cfg = parseRazorpayConfig(process.env, options);
  const problems = cfg.ok ? [] : [...cfg.problems];
  if (!isSupabaseConfigured()) problems.push("Supabase is not configured");
  try {
    requireSupabaseServiceEnv();
  } catch (e) {
    if (e instanceof SupabaseEnvError) problems.push("SUPABASE_SERVICE_ROLE_KEY is not set");
    else throw e;
  }
  if (!cfg.ok || problems.length > 0) return { ok: false, problems };

  const { config } = cfg;
  const razorpay = createRazorpayClient({
    keyId: config.keyId,
    keySecret: config.keySecret,
    baseUrl: devApiBaseUrl(),
  });
  const userClientP = createClient(); // request-scoped (RLS applies)
  const service = createServiceClient(); // RPC execution only; service-role-only functions

  const deps: PaymentDeps = {
    config,
    razorpay,
    log,
    db: {
      async getOwnedOrder(userId, orderId): Promise<OwnedOrder | null> {
        const supabase = await userClientP;
        const { data, error } = await supabase
          .from("orders")
          .select("id, order_number, status, subtotal_inr")
          .eq("id", orderId)
          .eq("user_id", userId)
          .maybeSingle();
        if (error || !data) return null;
        return {
          id: data.id,
          orderNumber: data.order_number,
          status: data.status,
          subtotalInr: data.subtotal_inr,
        };
      },
      async getRazorpayOrderForOrder(userId, orderId) {
        const supabase = await userClientP;
        const { data } = await supabase
          .from("razorpay_orders")
          .select(RO_COLS)
          .eq("order_id", orderId)
          .eq("user_id", userId)
          .maybeSingle<RoRow>();
        return data ? mapRo(data) : null;
      },
      async getRazorpayOrderById(userId, razorpayOrderId) {
        const supabase = await userClientP;
        const { data } = await supabase
          .from("razorpay_orders")
          .select(RO_COLS)
          .eq("razorpay_order_id", razorpayOrderId)
          .eq("user_id", userId)
          .maybeSingle<RoRow>();
        return data ? mapRo(data) : null;
      },
      async hasSettledPayment(orderId) {
        const supabase = await userClientP;
        const { count } = await supabase
          .from("payments")
          .select("id", { count: "exact", head: true })
          .eq("order_id", orderId)
          .in("status", ["authorized", "captured"]);
        return (count ?? 0) > 0;
      },
      async registerRazorpayOrder(a) {
        const { data, error } = await service.rpc("register_razorpay_order", {
          p_order_id: a.orderId,
          p_user_id: a.userId,
          p_razorpay_order_id: a.razorpayOrderId,
          p_receipt: a.receipt,
          p_amount_paise: a.amountPaise,
          p_currency: a.currency,
        });
        if (error || !data) throw new Error("register_razorpay_order failed");
        const d = data as { razorpay_order_id: string; amount_paise: number | string };
        return { razorpayOrderId: d.razorpay_order_id, amountPaise: Number(d.amount_paise) };
      },
      async applyPayment(a) {
        const { data, error } = await service.rpc("apply_razorpay_payment", {
          p_razorpay_order_id: a.razorpayOrderId,
          p_payment_id: a.paymentId,
          p_amount_paise: a.amountPaise,
          p_currency: a.currency,
          p_status: a.status,
          p_expected_user_id: a.expectedUserId,
        });
        if (error) throw new Error("apply_razorpay_payment failed");
        return toApplyResult(data);
      },
      async processWebhook(a) {
        const { data, error } = await service.rpc("process_razorpay_webhook", {
          p_event_id: a.eventId,
          p_event_type: a.eventType,
          p_payload_sha256: a.payloadSha256,
          p_event_created_at: a.eventCreatedAt,
          p_razorpay_order_id: a.razorpayOrderId,
          p_payment_id: a.paymentId,
          p_amount_paise: a.amountPaise,
          p_currency: a.currency,
          p_status: a.status,
          p_failure_code: a.failureCode,
        });
        if (error) throw new Error("process_razorpay_webhook failed");
        return toApplyResult(data);
      },
    },
  };
  return { ok: true, deps };
}
