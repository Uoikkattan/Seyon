import Link from "next/link";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/admin/ui";

// Signed-in admin page, rendered per request (see admin/layout.tsx).
export const instant = false;

export default async function AdminOverviewPage() {
  await requireAdmin();
  const supabase = await createClient();
  const count = async (table: string, filter?: (q: any) => any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    let q = supabase.from(table).select("id", { count: "exact", head: true });
    if (filter) q = filter(q);
    const { count: c } = await q;
    return c ?? 0;
  };

  const [products, published, orders, pendingOrders, customEnq, contactEnq, customers] =
    await Promise.all([
      count("products"),
      count("products", (q) => q.eq("is_published", true)),
      count("orders"),
      count("orders", (q) => q.eq("status", "pending")),
      count("custom_stitching_enquiries", (q) => q.eq("status", "new")),
      count("contact_enquiries", (q) => q.eq("status", "new")),
      count("profiles", (q) => q.eq("role", "customer")),
    ]);

  const cards = [
    { label: "Products", value: products, sub: `${published} published`, href: "/admin/products" },
    { label: "Orders", value: orders, sub: `${pendingOrders} pending`, href: "/admin/orders" },
    { label: "New custom enquiries", value: customEnq, sub: "awaiting reply", href: "/admin/enquiries/custom-stitching" },
    { label: "New contact messages", value: contactEnq, sub: "awaiting reply", href: "/admin/enquiries/contact" },
    { label: "Customers", value: customers, sub: "registered accounts", href: "/admin" },
  ];

  return (
    <>
      <PageHeader eyebrow="Studio dashboard" title="Overview" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((c) => (
          <Link key={c.label} href={c.href} className="border border-beige bg-white p-6 transition-colors hover:border-wine">
            <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-wine">{c.label}</p>
            <p className="mt-3 font-serif text-5xl text-charcoal">{c.value}</p>
            <p className="mt-1 text-xs text-charcoal-muted">{c.sub}</p>
          </Link>
        ))}
      </div>
      <p className="mt-8 text-xs text-charcoal-muted">
        Customer orders and Razorpay test-mode payments appear under Orders.
      </p>
    </>
  );
}
