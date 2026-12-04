import { formatDate, statusLabel } from "@/components/admin/ui";

export interface OrderDetail {
  id: string;
  order_number: string;
  status: string;
  subtotal_inr: number | string | null;
  shipping_address: Record<string, string> | null;
  contact_phone: string | null;
  customer_note: string | null;
  created_at: string;
  order_items: {
    product_name: string;
    reference_code: string | null;
    size: string | null;
    color: string | null;
    quantity: number;
    unit_price_inr: number | string | null;
  }[];
  payments: { status: string; amount_inr: number | string; provider_payment_id: string | null; created_at: string }[];
}

/** Columns used by both the customer and the admin order pages. */
export const ORDER_DETAIL_SELECT =
  "id, order_number, status, subtotal_inr, shipping_address, contact_phone, customer_note, created_at, " +
  "order_items(product_name, reference_code, size, color, quantity, unit_price_inr), " +
  "payments(status, amount_inr, provider_payment_id, created_at)";

const rupees = (v: number | string | null) =>
  v === null ? "To be confirmed" : `₹${Number(v).toLocaleString("en-IN")}`;

export function OrderDetails({ order }: { order: OrderDetail }) {
  const a = order.shipping_address ?? {};
  const address = [a.line1, a.line2, a.city, [a.state, a.postal_code].filter(Boolean).join(" "), a.country]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="space-y-6">
      <section className="border border-beige bg-white p-6">
        <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-wine">{order.order_number}</p>
        <p className="mt-1 font-serif text-2xl text-charcoal">{statusLabel(order.status)}</p>
        <p className="text-xs text-charcoal-muted">Placed {formatDate(order.created_at)}</p>
        <ul className="mt-4 divide-y divide-beige text-sm">
          {order.order_items.map((it, i) => (
            <li key={i} className="flex flex-wrap justify-between gap-2 py-3">
              <span>
                {it.quantity} × {it.product_name}
                <span className="block text-xs text-charcoal-muted">
                  {[it.reference_code, it.size, it.color].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span>{it.unit_price_inr === null ? "" : rupees(Number(it.unit_price_inr) * it.quantity)}</span>
            </li>
          ))}
        </ul>
        <p className="flex justify-between border-t border-beige pt-3 font-serif text-xl text-charcoal">
          <span>Total</span>
          <span className="text-wine">{rupees(order.subtotal_inr)}</span>
        </p>
      </section>

      <section className="grid gap-6 border border-beige bg-white p-6 text-sm sm:grid-cols-2">
        <div>
          <h2 className="text-[10px] font-medium uppercase tracking-[0.2em] text-wine">Delivery address</h2>
          <p className="mt-1 font-medium text-charcoal">{a.recipient_name ?? "—"}</p>
          <p className="text-charcoal-muted">{address || "—"}</p>
          <p className="text-charcoal-muted">{a.phone ?? order.contact_phone ?? ""}</p>
          {order.customer_note && <p className="mt-2 text-xs text-charcoal-muted">Note: {order.customer_note}</p>}
        </div>
        <div>
          <h2 className="text-[10px] font-medium uppercase tracking-[0.2em] text-wine">Payment</h2>
          {order.payments.length === 0 ? (
            <p className="mt-1 text-charcoal-muted">No payment recorded.</p>
          ) : (
            <ul className="mt-1 space-y-1">
              {order.payments.map((p, i) => (
                <li key={p.provider_payment_id ?? i} className="text-charcoal">
                  {statusLabel(p.status)} · {rupees(p.amount_inr)}
                  <span className="block break-all text-xs text-charcoal-muted">{p.provider_payment_id}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
