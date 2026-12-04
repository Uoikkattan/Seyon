import Link from "next/link";
import { notFound } from "next/navigation";
import { saveOrderNoteAction, updateOrderStatusAction } from "@/app/admin/actions";
import { fieldClass, Flash, formatDate, ghostBtn, PageHeader, primaryBtn, statusLabel } from "@/components/admin/ui";
import type { CustomerRow } from "@/lib/customers";
import { ORDER_STATUSES } from "@/lib/listing";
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

  // History and the customer directory arrive with migration 12; the page works without them.
  const [{ data: history }, { data: owner }] = await Promise.all([
    supabase.from("order_status_history").select("from_status, to_status, created_at").eq("order_id", id).order("id"),
    supabase.from("orders").select("user_id, updated_at").eq("id", id).maybeSingle<{ user_id: string | null; updated_at: string }>(),
  ]);
  const customerRes = owner?.user_id ? await supabase.rpc("admin_list_customers", { p_id: owner.user_id, p_limit: 1 }) : null;
  const customer = (customerRes?.data as CustomerRow[] | null | undefined)?.[0];

  return (
    <>
      <PageHeader
        eyebrow="Sales"
        title={order.order_number}
        action={<Link href="/admin/orders" className={ghostBtn}>All orders</Link>}
      />
      <Flash saved={saved} error={error} />
      <OrderDetails order={order} />
      {customer && (
        <section className="mt-6 border border-beige bg-white p-6 text-sm">
          <h2 className="font-serif text-xl text-charcoal">Customer</h2>
          <p className="mt-2">
            <Link href={`/admin/customers/${customer.id}`} className="text-wine underline underline-offset-4">{customer.full_name || "Unnamed customer"}</Link>
          </p>
          <p className="break-all text-charcoal-muted">{customer.email}{customer.phone ? ` · ${customer.phone}` : ""}</p>
        </section>
      )}
      <section className="mt-6 border border-beige bg-white p-6 text-sm">
        <h2 className="font-serif text-xl text-charcoal">Status</h2>
        <form action={updateOrderStatusAction} className="mt-3 flex flex-wrap items-center gap-3">
          <input type="hidden" name="id" value={order.id} />
          <input type="hidden" name="back" value="detail" />
          <label htmlFor="status" className="sr-only">Order status</label>
          <select id="status" name="status" defaultValue={order.status} className={`${fieldClass} max-w-[220px]`}>
            {ORDER_STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
          </select>
          <button type="submit" className={ghostBtn}>Update status</button>
        </form>
        {owner?.updated_at && <p className="mt-3 text-xs text-charcoal-muted">Last updated {formatDate(owner.updated_at)}</p>}
        {history && history.length > 0 && (
          <ol className="mt-3 space-y-1 text-charcoal-muted">
            {history.map((h, i) => (
              <li key={i}>{formatDate(h.created_at)} — {h.from_status ? `${statusLabel(h.from_status)} → ` : "Placed as "}{statusLabel(h.to_status)}</li>
            ))}
          </ol>
        )}
      </section>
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
