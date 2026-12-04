import Link from "next/link";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { setPublishedAction } from "@/app/admin/actions";
import { LoadError, Pager } from "@/components/admin/ListControls";
import { EmptyRow, fieldClass, Flash, ghostBtn, PageHeader, primaryBtn } from "@/components/admin/ui";
import { one, pageCount, pageNumber, searchTerm, type Params } from "@/lib/listing";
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

const PAGE_SIZE = 25;

// Signed-in admin page, rendered per request (see admin/layout.tsx).
export const instant = false;

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const saved = one(params.saved) || undefined;
  const error = one(params.error) || undefined;
  const q = searchTerm(params.q);
  const page = pageNumber(params.page);
  const supabase = await createClient();
  let query = supabase
    .from("products")
    .select("id, name, slug, reference_code, price_inr, stock_status, is_published, categories(name)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  // Characters that have a meaning in a PostgREST filter are removed from the term.
  const term = q.replace(/[,()*%\\"']/g, " ").trim();
  if (term) query = query.or(`name.ilike.%${term}%,reference_code.ilike.%${term}%`);
  const res = await query.returns<Row[]>();
  const products = res.data ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Catalogue"
        title="Products"
        action={<Link href="/admin/products/new" className={primaryBtn}>Add product</Link>}
      />
      <Flash saved={saved} error={error} />
      <form role="search" className="mb-6 flex flex-wrap gap-3">
        <label htmlFor="q" className="sr-only">Search products</label>
        <input id="q" name="q" type="search" maxLength={80} defaultValue={q} placeholder="Name or reference code" className={`${fieldClass} max-w-sm`} />
        <button type="submit" className={ghostBtn}>Search</button>
      </form>
      {res.error ? (
        <LoadError />
      ) : products.length === 0 ? (
        <EmptyRow>
          {q || page > 1 ? "No products match." : "No products yet. Add and publish your first product."}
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
                  <td className="px-4 py-3">
                    <form action={setPublishedAction} className="flex items-center gap-2">
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="publish" value={p.is_published ? "0" : "1"} />
                      <span>{p.is_published ? "Published" : "Draft"}</span>
                      <button type="submit" className={ghostBtn} aria-label={`${p.is_published ? "Unpublish" : "Publish"} ${p.name}`}>
                        {p.is_published ? "Unpublish" : "Publish"}
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager path="/admin/products" query={{ q }} page={page} pages={pageCount(res.count ?? 0, PAGE_SIZE)} />
    </>
  );
}
