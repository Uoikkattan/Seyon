import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { LoadError, NeedsMigration } from "@/components/admin/ListControls";
import { EmptyRow, formatDate, ghostBtn, PageHeader, statusLabel } from "@/components/admin/ui";
import { UUID_RE } from "@/lib/checkout-validation";
import { accountStatus, type CustomerRow } from "@/lib/customers";
import { isMissingSchema } from "@/lib/listing";

interface Address {
  id: string; label: string; recipient_name: string; phone: string; line1: string; line2: string | null;
  city: string; state: string; postal_code: string; country: string; is_default: boolean;
}
interface Order { id: string; order_number: string; status: string; subtotal_inr: number | string | null; created_at: string }

// Signed-in admin page, rendered per request (see admin/layout.tsx).
export const instant = false;

/** Read-only by design: roles and sign-in details cannot be changed from here. */
export default async function AdminCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_list_customers", { p_id: id, p_limit: 1 });
  if (error) return isMissingSchema(error) ? <NeedsMigration what="Customer management" /> : <LoadError />;
  const c = (data as CustomerRow[] | null)?.[0];
  if (!c) notFound();

  const [addressRes, orderRes] = await Promise.all([
    supabase.from("customer_addresses").select("*").eq("user_id", id).order("is_default", { ascending: false }).returns<Address[]>(),
    supabase.from("orders").select("id, order_number, status, subtotal_inr, created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(100).returns<Order[]>(),
  ]);
  const money = (v: number | string) => `₹${Number(v).toLocaleString("en-IN")}`;
  const facts = [
    ["E-mail", c.email ?? "—"],
    ["Phone", c.phone || "—"],
    ["Account status", accountStatus(c)],
    ["Registered", formatDate(c.created_at)],
    ["Last sign-in", c.last_sign_in_at ? formatDate(c.last_sign_in_at) : "Never"],
    ["Orders", String(Number(c.order_count))],
    ["Paid total", money(c.paid_total_inr)],
  ];

  return (
    <>
      <PageHeader eyebrow="Accounts" title={c.full_name || "Unnamed customer"} action={<Link href="/admin/customers" className={ghostBtn}>All customers</Link>} />
      <dl className="grid gap-4 border border-beige bg-white p-6 text-sm sm:grid-cols-2">
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt className="text-[10px] font-medium uppercase tracking-[0.2em] text-wine">{k}</dt>
            <dd className="mt-1 break-all text-charcoal">{v}</dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="orders-heading" className="mt-8">
        <h2 id="orders-heading" className="mb-3 font-serif text-2xl text-charcoal">Order history</h2>
        {orderRes.error ? <LoadError /> : (orderRes.data ?? []).length === 0 ? (
          <EmptyRow>No orders.</EmptyRow>
        ) : (
          <ul className="divide-y divide-beige border border-beige bg-white text-sm">
            {orderRes.data!.map((o) => (
              <li key={o.id} className="flex flex-wrap justify-between gap-3 px-5 py-3">
                <Link href={`/admin/orders/${o.id}`} className="font-medium underline underline-offset-4 hover:text-wine">{o.order_number}</Link>
                <span className="text-charcoal-muted">{statusLabel(o.status)} · {formatDate(o.created_at)}</span>
                <span>{o.subtotal_inr === null ? "To be confirmed" : money(o.subtotal_inr)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="addresses-heading" className="mt-8">
        <h2 id="addresses-heading" className="mb-3 font-serif text-2xl text-charcoal">Saved addresses</h2>
        {addressRes.error ? <LoadError /> : (addressRes.data ?? []).length === 0 ? (
          <EmptyRow>No saved addresses.</EmptyRow>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {addressRes.data!.map((a) => (
              <li key={a.id} className="border border-beige bg-white p-5 text-sm text-charcoal-muted">
                <p className="font-medium text-charcoal">{a.label}{a.is_default ? " · Default" : ""}</p>
                <p>{a.recipient_name}</p>
                <p>{[a.line1, a.line2, a.city, `${a.state} ${a.postal_code}`, a.country].filter(Boolean).join(", ")}</p>
                <p>{a.phone}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
