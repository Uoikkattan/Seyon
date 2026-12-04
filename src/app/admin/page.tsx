import Link from "next/link";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { LoadError, NeedsMigration } from "@/components/admin/ListControls";
import { EmptyRow, formatDate, PageHeader, statusLabel } from "@/components/admin/ui";
import { isMissingSchema } from "@/lib/listing";

interface Stats {
  orders_total: number; orders_pending: number; orders_active: number; orders_completed: number; orders_cancelled: number;
  revenue_inr: number | string; refunds_open: number; customers: number; products: number; products_published: number;
  products_out_of_stock: number; reviews_pending: number; custom_new: number; contact_new: number;
}
interface Recent { id: string; order_number: string; status: string; subtotal_inr: number | string | null; created_at: string }

// Signed-in admin page, rendered per request (see admin/layout.tsx).
export const instant = false;

export default async function AdminOverviewPage() {
  await requireAdmin();
  const supabase = await createClient();
  const [statsRes, recentRes, expiryRes, emailRes] = await Promise.all([
    supabase.rpc("admin_dashboard_stats"),
    supabase.from("orders").select("id, order_number, status, subtotal_inr, created_at").order("created_at", { ascending: false }).limit(6).returns<Recent[]>(),
    supabase.from("job_runs").select("ok, created_at, detail").eq("job", "expire_unpaid_orders").order("id", { ascending: false }).limit(1),
    supabase.from("email_outbox").select("id", { count: "exact", head: true }).eq("status", "failed"),
  ]);
  const s = statsRes.data as Stats | null;
  const money = (v: number | string) => `₹${Number(v).toLocaleString("en-IN")}`;
  const cards = s && [
    { label: "Revenue (paid orders)", value: money(s.revenue_inr), sub: "captured, not cancelled or refunding", href: "/admin/orders?payment=paid" },
    { label: "Orders", value: s.orders_total, sub: `${s.orders_pending} pending · ${s.orders_active} in progress`, href: "/admin/orders" },
    { label: "Completed orders", value: s.orders_completed, sub: `${s.orders_cancelled} cancelled`, href: "/admin/orders?status=delivered" },
    { label: "Refunds to handle", value: s.refunds_open, sub: "record them under Orders", href: "/admin/orders?payment=refund_required" },
    { label: "Customers", value: s.customers, sub: "registered accounts", href: "/admin/customers" },
    { label: "Products", value: s.products, sub: `${s.products_published} published · ${s.products_out_of_stock} out of stock`, href: "/admin/products" },
    { label: "Reviews waiting", value: s.reviews_pending, sub: "need approval", href: "/admin/reviews" },
    { label: "New custom enquiries", value: s.custom_new, sub: "awaiting reply", href: "/admin/enquiries/custom-stitching" },
    { label: "New contact messages", value: s.contact_new, sub: "awaiting reply", href: "/admin/enquiries/contact" },
  ];
  const lastExpiry = expiryRes.data?.[0] as { ok: boolean; created_at: string } | undefined;
  const recent = recentRes.data ?? [];

  return (
    <>
      <PageHeader eyebrow="Studio dashboard" title="Overview" />
      {!cards ? (
        isMissingSchema(statsRes.error) ? <NeedsMigration what="The dashboard" /> : <LoadError />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {cards.map((c) => (
            <Link key={c.label} href={c.href} className="border border-beige bg-white p-5 transition-colors hover:border-wine">
              <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-wine">{c.label}</p>
              <p className="mt-3 break-words font-serif text-4xl text-charcoal">{c.value}</p>
              <p className="mt-1 text-xs text-charcoal-muted">{c.sub}</p>
            </Link>
          ))}
        </div>
      )}

      <section aria-labelledby="recent-heading" className="mt-10">
        <h2 id="recent-heading" className="mb-4 font-serif text-2xl text-charcoal">Recent orders</h2>
        {recent.length === 0 ? (
          <EmptyRow>No orders yet.</EmptyRow>
        ) : (
          <ul className="divide-y divide-beige border border-beige bg-white text-sm">
            {recent.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <Link href={`/admin/orders/${o.id}`} className="font-medium text-charcoal underline underline-offset-4 hover:text-wine">{o.order_number}</Link>
                <span className="text-charcoal-muted">{statusLabel(o.status)} · {formatDate(o.created_at)}</span>
                <span className="text-charcoal">{o.subtotal_inr === null ? "To be confirmed" : money(o.subtotal_inr)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {!expiryRes.error && !emailRes.error && (
        <section aria-labelledby="ops-heading" className="mt-10 border border-beige bg-white p-5 text-sm text-charcoal-muted">
          <h2 id="ops-heading" className="font-serif text-xl text-charcoal">Background jobs</h2>
          <p className="mt-2">
            Unpaid-order expiry:{" "}
            {lastExpiry ? `last run ${formatDate(lastExpiry.created_at)} (${lastExpiry.ok ? "succeeded" : "FAILED"})` : "has never run — a scheduler has not been connected."}
          </p>
          <p className="mt-1">E-mails that could not be delivered: {emailRes.count ?? 0}</p>
        </section>
      )}
    </>
  );
}
