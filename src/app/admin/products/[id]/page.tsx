import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { deleteProductAction } from "@/app/admin/actions";
import { dangerBtn, Flash, PageHeader } from "@/components/admin/ui";
import { ProductForm, type ProductFormValues } from "@/components/admin/ProductForm";
import { ProductImageManager } from "@/components/admin/ProductImageManager";
import { productImageUrl } from "@/lib/catalog-source";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Signed-in admin page, rendered per request (see admin/layout.tsx).
export const instant = false;

export default async function EditProductPage({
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
  const [{ data: product }, { data: categories }, { data: images }] = await Promise.all([
    supabase.from("products").select("*").eq("id", id).maybeSingle<ProductFormValues>(),
    supabase.from("categories").select("id, name").order("sort_order"),
    supabase
      .from("product_images")
      .select("id, storage_path, alt_text")
      .eq("product_id", id)
      .order("sort_order"),
  ]);
  if (!product) notFound();

  return (
    <>
      <PageHeader eyebrow="Catalogue" title={product.name} />
      <Flash saved={saved} error={error} />
      <ProductForm
        values={{ ...product, id }}
        categories={categories ?? []}
        photoEvidence={(images ?? []).map((image) => image.alt_text).filter(Boolean)}
      />

      <ProductImageManager
        productId={id}
        images={(images ?? []).map((i) => ({
          id: i.id,
          url: productImageUrl(i.storage_path),
          alt: i.alt_text || product.name,
        }))}
      />

      <section className="mt-10 border border-wine/30 bg-white p-6">
        <h2 className="font-serif text-xl text-charcoal">Delete product</h2>
        <p className="mt-1 text-xs text-charcoal-muted">
          Permanently removes this product and its images. Past orders keep their item details. This cannot be undone.
        </p>
        <form action={deleteProductAction} className="mt-4">
          <input type="hidden" name="id" value={id} />
          <label className="mb-3 flex items-center gap-2 text-sm text-charcoal">
            <input type="checkbox" required className="h-4 w-4 accent-[#482B36]" /> I understand this is permanent
          </label>
          <button type="submit" className={dangerBtn}>Delete product</button>
        </form>
      </section>
    </>
  );
}
