import Link from "next/link";
import { notFound } from "next/navigation";
import { saveOrderNoteAction } from "@/app/admin/actions";
import { fieldClass, Flash, ghostBtn, PageHeader, primaryBtn } from "@/components/admin/ui";
import { ORDER_DETAIL_SELECT, OrderDetails, type OrderDetail } from "@/components/orders/OrderDetails";
import { requireAdmin } from "@/lib/auth/dal";
import { UUID_RE } from "@/lib/checkout-validation";
import { createClient } from "@/lib/supabase/server";

// Signed-in admin page, rendered per request (see admin/layout.tsx).
export const instant = false;

export default async function AdminOrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const { saved, error } = await searchParams;
  if (!UUID_RE.test(id)) notFound();

  const supabase = await createClient();
  const [{ data: order, error: orderError }, { data: note }] = await Promise.all([
    supabase.from("orders").select(ORDER_DETAIL_SELECT).eq("id", id).maybeSingle<OrderDetail>(),
    supabase.from("order_admin_notes").select("note").eq("order_id", id).maybeSingle<{ note: string }>(),
  ]);
  if (orderError) throw new Error("order lookup failed");
  if (!order) notFound();

  return (
    <>
      <PageHeader
        eyebrow="Sales"
        title={order.order_number}
        action={<Link href="/admin/orders" className={ghostBtn}>All orders</Link>}
      />
      <Flash saved={saved} error={error} />
      <OrderDetails order={order} />
      <section className="mt-6 border border-beige bg-white p-6">
        <h2 className="font-serif text-xl text-charcoal">Internal note</h2>
        <p className="mt-1 text-xs text-charcoal-muted">Visible to administrators only. Leave empty to remove it.</p>
        <form action={saveOrderNoteAction} className="mt-3 space-y-3">
          <input type="hidden" name="orderId" value={order.id} />
          <label htmlFor="note" className="sr-only">Internal note</label>
          <textarea id="note" name="note" rows={4} maxLength={2000} defaultValue={note?.note ?? ""} className={fieldClass} />
          <button type="submit" className={primaryBtn}>Save note</button>
        </form>
      </section>
    </>
  );
}
