import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ResumePaymentClient } from "@/components/checkout/ResumePaymentClient";
import { ghostBtn, primaryBtn } from "@/components/admin/ui";
import { requireUser } from "@/lib/auth/dal";
import { UUID_RE } from "@/lib/checkout-validation";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Complete Payment",
  robots: { index: false, follow: false },
};

interface OrderView {
  id: string;
  order_number: string;
  status: string;
  subtotal_inr: number | string | null;
  order_items: {
    product_name: string;
    size: string | null;
    color: string | null;
    quantity: number;
    unit_price_inr: number | string | null;
  }[];
}

async function PayContent({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  if (!UUID_RE.test(orderId)) notFound();
  if (!isSupabaseConfigured()) {
    return (
      <p className="border border-beige bg-ivory-soft px-4 py-3 text-sm text-charcoal-muted">
        Payment is unavailable until Supabase is configured.
      </p>
    );
  }

  const user = await requireUser(`/checkout/pay/${orderId}`);
  const supabase = await createClient();
  // RLS limits this to the signed-in customer's own orders; anything else is "not found".
  const { data: order } = await supabase
    .from("orders")
    .select("id, order_number, status, subtotal_inr, order_items(product_name, size, color, quantity, unit_price_inr)")
    .eq("id", orderId)
    .eq("user_id", user.id)
    .maybeSingle<OrderView>();
  if (!order) notFound();

  if (order.status !== "pending") {
    return (
      <div className="space-y-4 border border-beige bg-white p-6">
        <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-wine">
          Order {order.order_number}
        </p>
        <p className="text-sm text-charcoal">
          {order.status === "cancelled"
            ? "This order is cancelled and cannot be paid."
            : `Payment for this order has already been received. Its status is ${order.status.replace(/_/g, " ")}.`}
        </p>
        <div className="flex gap-3">
          <Link href="/account" className={primaryBtn}>Back to My Account</Link>
          <Link href="/collections" className={ghostBtn}>Continue Shopping</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="space-y-3 border border-beige bg-white p-6">
        <p className="text-[10px] font-medium uppercase tracking-[0.26em] text-wine">
          Order {order.order_number}
        </p>
        <ul className="divide-y divide-beige text-sm">
          {order.order_items.map((it, i) => (
            <li key={i} className="flex flex-wrap justify-between gap-2 py-2">
              <span>
                {it.quantity} × {it.product_name}
                {[it.size, it.color].filter(Boolean).length
                  ? ` (${[it.size, it.color].filter(Boolean).join(", ")})`
                  : ""}
              </span>
              {it.unit_price_inr !== null && (
                <span className="text-charcoal-muted">
                  ₹{(Number(it.unit_price_inr) * it.quantity).toLocaleString("en-IN")}
                </span>
              )}
            </li>
          ))}
        </ul>
        {order.subtotal_inr !== null && (
          <p className="flex justify-between border-t border-beige pt-3 font-serif text-xl text-charcoal">
            <span>Total</span>
            <span className="text-wine">₹{Number(order.subtotal_inr).toLocaleString("en-IN")}</span>
          </p>
        )}
      </section>

      <ResumePaymentClient
        orderId={order.id}
        orderNumber={order.order_number}
        customer={{ name: user.fullName, email: user.email, phone: user.phone }}
      />
    </div>
  );
}

export default function ResumePaymentPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  return (
    <div className="bg-ivory py-12 sm:py-16">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-wine">
          SEYON Checkout
        </p>
        <h1 className="mb-8 mt-3 font-serif text-4xl text-charcoal">Complete your payment</h1>
        <Suspense fallback={<p className="text-sm text-charcoal-muted">Loading order…</p>}>
          <PayContent params={params} />
        </Suspense>
      </div>
    </div>
  );
}
