import Link from "next/link";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { setRefundStatusAction, updateOrderStatusAction } from "@/app/admin/actions";
import { LoadError, Pager } from "@/components/admin/ListControls";
import { EmptyRow, fieldClass, Flash, formatDate, ghostBtn, PageHeader, primaryBtn, statusLabel } from "@/components/admin/ui";
import { choice, isMissingSchema, ORDER_STATUSES, pageCount, pageNumber, PAYMENT_STATES, searchTerm, type Params } from "@/lib/listing";

const STATUSES = ORDER_STATUSES;
const PAGE_SIZE = 20;

interface OrderRow {
  id: string;
  order_number: string;
  status: string;
  subtotal_inr: number | null;
  contact_phone: string | null;
  created_at: string;
  profiles: { full_name: string | null } | null;
  order_items: { product_name: string; quantity: number; size: string | null; color: string | null }[];
}

// Signed-in admin page, rendered per request (see admin/layout.tsx).
export const instant = false;

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const saved = typeof params.saved === "string" ? params.saved : undefined;
  const error = typeof params.error === "string" ? params.error : undefined;
  const q = searchTerm(params.q);
  const status = choice(params.status, ORDER_STATUSES);
  const payment = choice(params.payment, PAYMENT_STATES);
  const page = pageNumber(params.page);
  const supabase = await createClient();

  // Search and filtering happen in the database (migration 12). Without it the newest
  // orders are still listed, unfiltered.
  const search = await supabase.rpc("admin_search_orders", {
    p_search: q || null,
    p_status: status || null,
    p_payment: payment || null,
    p_limit: PAGE_SIZE,
    p_offset: (page - 1) * PAGE_SIZE,
  });
  const matches = (search.data ?? []) as { order_id: string; payment_state: string; total_count: number | string }[];
  const filterable = !isMissingSchema(search.error);
  const total = Number(matches[0]?.total_count ?? 0);
  let list = supabase
    .from("orders")
    .select("id, order_number, status, subtotal_inr, contact_phone, created_at, profiles(full_name), order_items(product_name, quantity, size, color)")
    .order("created_at", { ascending: false });
  list = filterable ? list.in("id", matches.map((m) => m.order_id)) : list.limit(PAGE_SIZE);
  const listRes = filterable && matches.length === 0 ? null : await list.returns<OrderRow[]>();
  const loadFailed = (filterable && search.error) || listRes?.error;
  const orders = listRes?.data ?? [];
  const paymentState = new Map(matches.map((m) => [m.order_id, m.payment_state]));
  const query = { q, status, payment };

  // Payments are fetched separately so this page keeps working before the
  // Razorpay migration (000007) has been applied (the query then errors and is ignored).
  interface PaymentRow {
    id: string;
    order_id: string;
    status: string;
    amount_inr: number | string;
    provider_payment_id: string | null;
    requires_refund?: boolean;
    refund_status?: string;
    refund_reference?: string | null;
  }
  const paymentsByOrder = new Map<string, PaymentRow[]>();
  if (orders.length > 0) {
    const ids = orders.map((o) => o.id);
    // Tiered select so the page works before migrations 07 / 08 are applied.
    const tiers = [
      "id, order_id, status, amount_inr, provider_payment_id, requires_refund, refund_status, refund_reference",
      "id, order_id, status, amount_inr, provider_payment_id, requires_refund",
      "id, order_id, status, amount_inr, provider_payment_id",
    ];
    let pays: PaymentRow[] | null = null;
    for (const cols of tiers) {
      const res = await supabase.from("payments").select(cols).in("order_id", ids).returns<PaymentRow[]>();
      if (!res.error) {
        pays = res.data;
        break;
      }
    }
    {
      for (const p of pays ?? []) {
        paymentsByOrder.set(p.order_id, [...(paymentsByOrder.get(p.order_id) ?? []), p]);
      }
    }
  }

  return (
    <>
      <PageHeader eyebrow="Sales" title="Orders" />
      <Flash saved={saved} error={error} />
      {filterable ? (
        <form role="search" className="mb-6 grid gap-3 border border-beige bg-white p-4 sm:grid-cols-[1fr_180px_180px_auto] sm:items-end">
          <div>
            <label htmlFor="q" className="sr-only">Search orders</label>
            <input id="q" name="q" type="search" maxLength={80} defaultValue={q} placeholder="Order number, name, e-mail or phone" className={fieldClass} />
          </div>
          <div>
            <label htmlFor="status" className="sr-only">Order status filter</label>
            <select id="status" name="status" defaultValue={status} className={fieldClass}>
              <option value="">All statuses</option>
              {STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="payment" className="sr-only">Payment filter</label>
            <select id="payment" name="payment" defaultValue={payment} className={fieldClass}>
              <option value="">All payments</option>
              {PAYMENT_STATES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
            </select>
          </div>
          <button type="submit" className={primaryBtn}>Apply</button>
        </form>
      ) : (
        <p className="mb-6 text-xs text-charcoal-muted">Search and filters need database migration 12. Showing the newest {PAGE_SIZE} orders.</p>
      )}
      {loadFailed ? (
        <LoadError />
      ) : orders.length === 0 ? (
        <EmptyRow>
          {q || status || payment || page > 1 ? "No orders match these filters." : "No orders yet. Customer orders placed through checkout will appear here."}
        </EmptyRow>
      ) : (
        <ul className="space-y-4">
          {orders.map((o) => (
            <li key={o.id} className="border border-beige bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-serif text-xl text-charcoal">
                    <Link href={`/admin/orders/${o.id}`} className="underline-offset-4 hover:text-wine hover:underline">
                      {o.order_number}
                    </Link>
                  </p>
                  <p className="text-xs text-charcoal-muted">
                    {paymentState.has(o.id) ? `${statusLabel(paymentState.get(o.id)!)} · ` : ""}
                    {o.profiles?.full_name || "Customer"} · {formatDate(o.created_at)}
                    {o.contact_phone ? ` · ${o.contact_phone}` : ""}
                  </p>
                </div>
                <p className="text-sm text-charcoal">
                  {o.subtotal_inr === null ? "Total to be confirmed" : `₹${Number(o.subtotal_inr).toLocaleString("en-IN")}`}
                </p>
              </div>
              <ul className="mt-3 text-sm text-charcoal-muted">
                {o.order_items.map((it, i) => (
                  <li key={i}>
                    {it.quantity} × {it.product_name}
                    {[it.size, it.color].filter(Boolean).length ? ` (${[it.size, it.color].filter(Boolean).join(", ")})` : ""}
                  </li>
                ))}
              </ul>
              {(paymentsByOrder.get(o.id) ?? []).length > 0 && (
                <ul className="mt-3 space-y-1 border-t border-beige pt-3 text-xs text-charcoal-muted">
                  {(paymentsByOrder.get(o.id) ?? []).map((p) => (
                    <li key={p.id}>
                      Payment {p.provider_payment_id ?? ""} · {statusLabel(p.status)} · ₹
                      {Number(p.amount_inr).toLocaleString("en-IN")}
                      {p.requires_refund && (
                        <span className="ml-2 font-medium text-wine">
                          {p.refund_status === "completed"
                            ? `Refund recorded as completed (ref ${p.refund_reference ?? "—"})`
                            : p.refund_status === "initiated"
                              ? `Refund initiated (ref ${p.refund_reference ?? "—"}) — confirm completion in Razorpay`
                              : "Refund required (order was cancelled or already paid)"}
                        </span>
                      )}
                      {p.requires_refund && p.refund_status !== "completed" && p.refund_status !== undefined && (
                        <form action={setRefundStatusAction} className="mt-2 flex flex-wrap items-center gap-2">
                          <input type="hidden" name="paymentId" value={p.id} />
                          <label htmlFor={`rs-${p.id}`} className="sr-only">Refund status</label>
                          <select id={`rs-${p.id}`} name="refundStatus" defaultValue={p.refund_status === "initiated" ? "completed" : "initiated"} className={`${fieldClass} max-w-[180px]`}>
                            {p.refund_status !== "initiated" && <option value="initiated">Refund initiated</option>}
                            <option value="completed">Refund completed</option>
                          </select>
                          <label htmlFor={`rr-${p.id}`} className="sr-only">Razorpay refund reference</label>
                          <input id={`rr-${p.id}`} name="refundReference" required maxLength={100} placeholder="Razorpay refund id (rfnd_…)" className={`${fieldClass} max-w-[240px]`} />
                          <button type="submit" className={ghostBtn}>Record</button>
                        </form>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <form action={updateOrderStatusAction} className="mt-4 flex flex-wrap items-center gap-3">
                <input type="hidden" name="id" value={o.id} />
                <label htmlFor={`status-${o.id}`} className="sr-only">Order status</label>
                <select id={`status-${o.id}`} name="status" defaultValue={o.status} className={`${fieldClass} max-w-[220px]`}>
                  {STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
                </select>
                <button type="submit" className={ghostBtn}>Update status</button>
              </form>
            </li>
          ))}
        </ul>
      )}
      {filterable && <Pager path="/admin/orders" query={query} page={page} pages={pageCount(total, PAGE_SIZE)} />}
    </>
  );
}
