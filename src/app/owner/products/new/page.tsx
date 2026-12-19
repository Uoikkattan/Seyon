import { requireOwner } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { ownerSaveProductAction } from "@/app/owner/actions";
import { ProductForm, emptyProduct } from "@/components/admin/ProductForm";

export const instant = false;
export default async function NewOwnerProductPage() {
  await requireOwner();
  const { data: categories } = await (await createClient()).from("categories").select("id, name").order("sort_order");
  return <main><p className="text-[10px] uppercase tracking-[0.28em] text-wine">New release</p><h1 className="mt-2 font-serif text-4xl text-charcoal">Compose a product</h1><p className="mb-8 mt-3 text-sm text-charcoal-muted">Save as a draft while the details and imagery come together.</p>{categories?.length ? <ProductForm values={emptyProduct} categories={categories} action={ownerSaveProductAction} /> : <p className="border border-beige bg-white p-6 text-sm">Create a category in Admin first.</p>}</main>;
}
