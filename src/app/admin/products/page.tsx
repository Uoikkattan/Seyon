import Link from "next/link";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { EmptyRow, Flash, PageHeader, primaryBtn } from "@/components/admin/ui";
import { STOCK_LABELS } from "@/lib/catalog-source";

interface Row {
  id: string;
  name: string;
  slug: string;
  reference_code: string;
  price_inr: number | null;
  stock_status: string;
  is_published: boolean;
  categories: { name: string } | null;
}

// Signed-in admin page, rendered per request (see admin/layout.tsx).
export const instant = false;

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requireAdmin();
  const { saved, error } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase
    .from("products")
    .select("id, name, slug, reference_code, price_inr, stock_status, is_published, categories(name)")
    .order("created_at", { ascending: false })
    .returns<Row[]>();
  const products = data ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Catalogue"
        title="Products"
        action={<Link href="/admin/products/new" className={primaryBtn}>Add product</Link>}
      />
      <Flash saved={saved} error={error} />
      {products.length === 0 ? (
        <EmptyRow>
          No products yet. The storefront is showing the built-in sample
          catalogue until you publish your first product.
        </EmptyRow>
      ) : (
        <div className="overflow-x-auto border border-beige bg-white">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-beige text-[10px] uppercase tracking-[0.2em] text-charcoal-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Product</th>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium">Price</th>
                <th className="px-4 py-3 font-medium">Stock</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id} className="border-b border-beige/60 last:border-0 hover:bg-ivory-soft">
                  <td className="px-4 py-3">
                    <Link href={`/admin/products/${p.id}`} className="font-medium text-wine underline-offset-4 hover:underline">
                      {p.name}
                    </Link>
                    <div className="text-xs text-charcoal-muted">{p.reference_code}</div>
                  </td>
                  <td className="px-4 py-3">{p.categories?.name ?? "—"}</td>
                  <td className="px-4 py-3">{p.price_inr === null ? "On consultation" : `₹${Number(p.price_inr).toLocaleString("en-IN")}`}</td>
                  <td className="px-4 py-3">{STOCK_LABELS[p.stock_status] ?? p.stock_status}</td>
                  <td className="px-4 py-3">{p.is_published ? "Published" : "Draft"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
