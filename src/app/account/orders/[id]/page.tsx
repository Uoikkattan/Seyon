import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { cancelOrderAction } from "@/app/account/actions";
import { CancelOrderButton } from "@/components/account/CancelOrderButton";
import { ghostBtn, primaryBtn } from "@/components/admin/ui";
import { ORDER_DETAIL_SELECT, OrderDetails, type OrderDetail } from "@/components/orders/OrderDetails";
import { requireUser } from "@/lib/auth/dal";
import { UUID_RE } from "@/lib/checkout-validation";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Order Details", robots: { index: false, follow: false } };

async function OrderContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  if (!isSupabaseConfigured()) {
    return <p className="text-sm text-charcoal-muted">Orders are unavailable until Supabase is configured.</p>;
  }
  const user = await requireUser(`/account/orders/${id}`);
  const supabase = await createClient();
  // Scoped to the owner (and enforced again by RLS): anyone else's order is "not found".
  const { data: order, error } = await supabase
    .from("orders")
    .select(ORDER_DETAIL_SELECT)
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle<OrderDetail>();
  if (error) throw new Error("order lookup failed");
  if (!order) notFound();

  return (
    <div className="space-y-6">
      <OrderDetails order={order} />
      <div className="flex flex-wrap items-center gap-3">
        {order.status === "pending" && (
          <>
            <Link href={`/checkout/pay/${order.id}`} className={primaryBtn}>Pay now</Link>
            <form action={cancelOrderAction}>
              <input type="hidden" name="id" value={order.id} />
              <CancelOrderButton orderNumber={order.order_number} />
            </form>
          </>
        )}
        <Link href="/account" className={ghostBtn}>Back to My Account</Link>
      </div>
    </div>
  );
}

export default function AccountOrderPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="bg-ivory py-12 sm:py-16">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-wine">Your SEYON account</p>
        <h1 className="mb-8 mt-3 font-serif text-4xl text-charcoal">Order details</h1>
        <Suspense fallback={<p className="text-sm text-charcoal-muted">Loading your order…</p>}>
          <OrderContent params={params} />
        </Suspense>
      </div>
    </div>
  );
}
