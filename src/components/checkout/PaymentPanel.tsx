"use client";

import { useRef, useState } from "react";
import { ghostBtn, primaryBtn } from "@/components/admin/ui";
import {
  createRazorpayOrderAction,
  verifyRazorpayPaymentAction,
} from "@/app/checkout/payment-actions";
import { formatInrFromPaise } from "@/lib/payments/amounts";

interface RazorpaySuccess {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}
interface RazorpayFailure {
  error?: { description?: string; reason?: string };
}
interface RazorpayInstance {
  open(): void;
  on(event: "payment.failed", cb: (r: RazorpayFailure) => void): void;
}
interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: { name?: string; email?: string; contact?: string };
  theme?: { color?: string };
  handler: (r: RazorpaySuccess) => void;
  modal?: { ondismiss?: () => void };
}
declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

const SCRIPT_SRC = "https://checkout.razorpay.com/v1/checkout.js";
let scriptPromise: Promise<void> | null = null;

function loadRazorpayScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if (window.Razorpay) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise<void>((resolve, reject) => {
      const el = document.createElement("script");
      el.src = SCRIPT_SRC;
      el.async = true;
      el.onload = () => (window.Razorpay ? resolve() : reject(new Error("Razorpay unavailable")));
      el.onerror = () => {
        scriptPromise = null; // allow retry
        reject(new Error("Could not load Razorpay Checkout"));
      };
      document.body.appendChild(el);
    });
  }
  return scriptPromise;
}

type Status =
  | "idle"
  | "unconfirmed"
  | "creating"
  | "checkout"
  | "verifying"
  | "paid"
  | "processing"
  | "failed"
  | "dismissed"
  | "error";

export function PaymentPanel({
  orderId,
  orderNumber,
  customer,
  onPaid,
  onStartOver,
}: {
  orderId: string;
  orderNumber: string;
  customer: { name: string; email: string; phone: string };
  /** Called only after the SERVER has verified the payment. */
  onPaid: () => void;
  onStartOver: () => void;
}) {
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState<string>("");
  const [amountLabel, setAmountLabel] = useState<string>("");
  const [terminal, setTerminal] = useState(false);
  const statusRef = useRef<Status>("idle");
  const busyRef = useRef(false); // hard lock against double clicks / duplicate submissions
  const pendingCallbackRef = useRef<RazorpaySuccess | null>(null);

  function update(next: Status, msg = "") {
    statusRef.current = next;
    setStatus(next);
    setMessage(msg);
  }

  /** Server-side verification of a Checkout success callback. Safe to repeat (idempotent). */
  async function confirmPayment(resp: RazorpaySuccess) {
    update("verifying");
    try {
      const verified = await verifyRazorpayPaymentAction({
        orderId,
        razorpayOrderId: resp.razorpay_order_id,
        razorpayPaymentId: resp.razorpay_payment_id,
        razorpaySignature: resp.razorpay_signature,
      });
      if (verified.ok && verified.state === "paid") {
        pendingCallbackRef.current = null;
        update("paid");
        onPaid(); // cart is cleared only now, after server-side verification
      } else if (verified.ok) {
        // Authorized but not yet captured: not confirmed, keep the cart and block re-payment.
        pendingCallbackRef.current = null;
        setTerminal(true);
        update(
          "processing",
          "Your payment was received and is awaiting confirmation. Please check My Account shortly — do not pay again."
        );
      } else if (verified.code === "verification_unavailable") {
        // Money may have been taken: never offer a second payment, only a re-check.
        pendingCallbackRef.current = resp;
        update("unconfirmed", verified.message);
      } else if (verified.code === "order_cancelled_refund_pending") {
        pendingCallbackRef.current = null;
        setTerminal(true);
        update("error", verified.message);
      } else {
        update("error", verified.message);
      }
    } catch {
      pendingCallbackRef.current = resp;
      update(
        "unconfirmed",
        "We could not confirm your payment right now. If money was deducted, it will be confirmed automatically — please check the status again shortly. Do not pay again."
      );
    } finally {
      busyRef.current = false;
    }
  }

  async function recheckPayment() {
    const resp = pendingCallbackRef.current;
    if (!resp || busyRef.current) return;
    busyRef.current = true;
    await confirmPayment(resp);
  }

  async function startPayment() {
    if (pendingCallbackRef.current) return; // an unconfirmed payment exists: re-check, don't pay again
    if (busyRef.current) return;
    busyRef.current = true;
    update("creating");
    try {
      const created = await createRazorpayOrderAction(orderId);
      if (!created.ok) {
        const dead = created.code === "order_not_payable" || created.code === "order_not_found";
        setTerminal(dead);
        update("error", created.message);
        busyRef.current = false;
        return;
      }
      setAmountLabel(formatInrFromPaise(created.amountPaise));

      try {
        await loadRazorpayScript();
      } catch {
        update("error", "Could not load the secure payment window. Please check your connection and try again.");
        busyRef.current = false;
        return;
      }
      const Razorpay = window.Razorpay;
      if (!Razorpay) {
        update("error", "Payment window is unavailable. Please try again.");
        busyRef.current = false;
        return;
      }

      const contact = customer.phone.replace(/[\s()-]/g, "");
      const rzp = new Razorpay({
        key: created.keyId,
        amount: created.amountPaise,
        currency: created.currency,
        name: "SEYON THREADLINE DESIGNS",
        description: `Order ${created.orderNumber}`,
        order_id: created.razorpayOrderId,
        prefill: {
          name: customer.name,
          email: customer.email,
          ...(/^\+?[0-9]{10,13}$/.test(contact) ? { contact } : {}),
        },
        theme: { color: "#482B36" },
        handler: (resp) => {
          void confirmPayment(resp);
        },
        modal: {
          ondismiss: () => {
            const s = statusRef.current;
            if (s === "verifying" || s === "paid" || s === "processing" || s === "unconfirmed") return;
            update("dismissed", "Payment window closed. Your order is saved and still awaiting payment.");
            busyRef.current = false;
          },
        },
      });
      rzp.on("payment.failed", (r) => {
        update(
          "failed",
          r?.error?.description
            ? `Payment failed: ${r.error.description}. You can try again.`
            : "Payment failed. You can try again."
        );
        busyRef.current = false;
      });
      update("checkout");
      rzp.open();
    } catch {
      update("error", "Something went wrong starting the payment. Please try again.");
      busyRef.current = false;
    }
  }

  if (status === "paid") {
    return (
      <div role="status" className="border border-wine/35 bg-ivory-soft p-5 space-y-1">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-wine">
          Payment Confirmed
        </p>
        <p className="text-sm text-charcoal">
          Thank you — your payment for order {orderNumber} was verified and your order is now
          confirmed.
        </p>
      </div>
    );
  }

  const inFlight = status === "creating" || status === "checkout" || status === "verifying";
  return (
    <section aria-label="Payment" className="space-y-3 border border-beige bg-ivory-soft p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-wine">
          Secure Payment · Razorpay
        </p>
        <span className="border border-wine/30 bg-white px-2 py-0.5 text-[10px] uppercase tracking-[0.16em] text-wine">
          Test mode
        </span>
      </div>
      <p className="text-xs text-charcoal-muted">
        Test mode: use Razorpay test payment methods only. No real money is charged.
        {amountLabel ? ` Amount: ${amountLabel}.` : ""}
      </p>

      {message && (
        <p
          role={status === "error" || status === "failed" ? "alert" : "status"}
          className={`text-sm ${status === "error" || status === "failed" ? "text-wine" : "text-charcoal"}`}
        >
          {message}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        {status === "unconfirmed" ? (
          <button type="button" onClick={recheckPayment} className={primaryBtn}>
            Check payment status
          </button>
        ) : terminal ? (
          status === "processing" ? null : (
            <button type="button" onClick={onStartOver} className={ghostBtn}>
              Start a new checkout
            </button>
          )
        ) : (
          <button
            type="button"
            onClick={startPayment}
            disabled={inFlight}
            className={`${primaryBtn} disabled:cursor-not-allowed disabled:opacity-60`}
          >
            {status === "creating"
              ? "Preparing payment…"
              : status === "verifying"
                ? "Confirming payment…"
                : status === "checkout"
                  ? "Payment window open…"
                  : status === "failed" || status === "dismissed" || status === "error"
                    ? "Try payment again"
                    : "Pay now"}
          </button>
        )}
      </div>
    </section>
  );
}
