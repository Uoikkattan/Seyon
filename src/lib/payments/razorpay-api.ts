import { RZP_ORDER_ID_RE, RZP_PAYMENT_ID_RE } from "./crypto";

/**
 * Minimal Razorpay REST client (Orders + Fetch Payment) using HTTP Basic auth.
 * `fetch` is injectable so tests never touch the network. Errors deliberately
 * carry only an HTTP status and Razorpay's short error code — never headers,
 * credentials or response bodies.
 */

export class RazorpayApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = "RazorpayApiError";
    this.status = status;
    this.code = code;
  }
}

export interface RazorpayOrder {
  id: string;
  amount: number;
  currency: string;
  receipt: string | null;
  status: string;
}

export interface RazorpayPayment {
  id: string;
  order_id: string | null;
  amount: number;
  currency: string;
  status: string;
}

export interface RazorpayClient {
  createOrder(input: {
    amountPaise: number;
    receipt: string;
    notes?: Record<string, string>;
  }): Promise<RazorpayOrder>;
  fetchPayment(paymentId: string): Promise<RazorpayPayment>;
}

export function createRazorpayClient(opts: {
  keyId: string;
  keySecret: string;
  fetchImpl?: typeof fetch;
  baseUrl?: string;
  timeoutMs?: number;
}): RazorpayClient {
  const base = opts.baseUrl ?? "https://api.razorpay.com/v1";
  const doFetch = opts.fetchImpl ?? fetch;
  const auth = "Basic " + Buffer.from(`${opts.keyId}:${opts.keySecret}`).toString("base64");

  async function call(path: string, init: RequestInit): Promise<unknown> {
    let res: Response;
    try {
      res = await doFetch(`${base}${path}`, {
        ...init,
        headers: { Authorization: auth, "Content-Type": "application/json" },
        signal: AbortSignal.timeout(opts.timeoutMs ?? 10_000),
        cache: "no-store",
      });
    } catch {
      throw new RazorpayApiError("Could not reach Razorpay", 0, "network_error");
    }
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      /* non-JSON body */
    }
    if (!res.ok) {
      const code =
        typeof (body as { error?: { code?: unknown } })?.error?.code === "string"
          ? String((body as { error: { code: string } }).error.code).slice(0, 60)
          : "api_error";
      throw new RazorpayApiError("Razorpay request failed", res.status, code);
    }
    return body;
  }

  return {
    async createOrder({ amountPaise, receipt, notes }) {
      if (!Number.isSafeInteger(amountPaise) || amountPaise < 100) {
        throw new RazorpayApiError("Invalid amount", 0, "invalid_amount");
      }
      if (!receipt || receipt.length > 40) {
        throw new RazorpayApiError("Invalid receipt", 0, "invalid_receipt");
      }
      const body = (await call("/orders", {
        method: "POST",
        body: JSON.stringify({ amount: amountPaise, currency: "INR", receipt, notes: notes ?? {} }),
      })) as Partial<RazorpayOrder> | null;
      if (
        !body ||
        typeof body.id !== "string" ||
        !RZP_ORDER_ID_RE.test(body.id) ||
        body.amount !== amountPaise ||
        body.currency !== "INR"
      ) {
        throw new RazorpayApiError("Unexpected Razorpay order response", 502, "bad_response");
      }
      return {
        id: body.id,
        amount: body.amount,
        currency: body.currency,
        receipt: typeof body.receipt === "string" ? body.receipt : null,
        status: String(body.status ?? ""),
      };
    },

    async fetchPayment(paymentId) {
      if (!RZP_PAYMENT_ID_RE.test(paymentId)) {
        throw new RazorpayApiError("Invalid payment id", 0, "invalid_payment_id");
      }
      const body = (await call(`/payments/${paymentId}`, { method: "GET" })) as Partial<RazorpayPayment> | null;
      if (
        !body ||
        body.id !== paymentId ||
        typeof body.amount !== "number" ||
        typeof body.currency !== "string" ||
        typeof body.status !== "string"
      ) {
        throw new RazorpayApiError("Unexpected Razorpay payment response", 502, "bad_response");
      }
      return {
        id: body.id,
        order_id: typeof body.order_id === "string" ? body.order_id : null,
        amount: body.amount,
        currency: body.currency,
        status: body.status,
      };
    },
  };
}
