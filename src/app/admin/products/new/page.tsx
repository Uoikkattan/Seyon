import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { Flash, PageHeader } from "@/components/admin/ui";
import { ProductForm, emptyProduct } from "@/components/admin/ProductForm";

// Signed-in admin page, rendered per request (see admin/layout.tsx).
export const instant = false;

export default async function NewProductPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requireAdmin();
  const { saved, error } = await searchParams;
  const supabase = await createClient();
  const { data: categories } = await supabase.from("categories").select("id, name").order("sort_order");

  return (
    <>
      <PageHeader eyebrow="Catalogue" title="Add product" />
      <Flash saved={saved} error={error} />
      {!categories?.length ? (
        <p className="text-sm text-charcoal-muted">Create a category first.</p>
      ) : (
        <>
          <ProductForm values={emptyProduct} categories={categories} />
          <p className="mt-4 text-xs text-charcoal-muted">You can upload images after the product is created.</p>
        </>
      )}
    </>
  );
}
