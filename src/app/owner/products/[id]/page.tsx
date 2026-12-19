import { notFound } from "next/navigation";
import Link from "next/link";
import { requireOwner } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { ownerDeleteProductAction, ownerDeleteProductImageAction, ownerMakePrimaryImageAction, ownerMoveImageAction, ownerRegisterProductImageAction, ownerSaveProductAction } from "@/app/owner/actions";
import { ProductForm, type ProductFormValues } from "@/components/admin/ProductForm";
import { ProductImageManager } from "@/components/admin/ProductImageManager";
import { dangerBtn, ghostBtn } from "@/components/admin/ui";
import { productImageUrl } from "@/lib/catalog-source";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const instant = false;
export default async function OwnerProductPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOwner(); const { id } = await params; if (!UUID_RE.test(id)) notFound();
  const supabase = await createClient();
  const [{ data: product }, { data: categories }, { data: images }] = await Promise.all([
    supabase.from("products").select("*").eq("id", id).maybeSingle<ProductFormValues>(),
    supabase.from("categories").select("id, name").order("sort_order"),
    supabase.from("product_images").select("id, storage_path, alt_text").eq("product_id", id).order("sort_order"),
  ]);
  if (!product) notFound();
  return <main><div className="mb-8 flex flex-wrap items-end justify-between gap-4"><div><p className="text-[10px] uppercase tracking-[0.28em] text-wine">Edit / {product.is_published ? "Published" : "Draft"}</p><h1 className="mt-2 font-serif text-4xl text-charcoal">{product.name}</h1></div><Link href="/owner/products" className={ghostBtn}>Back to products</Link></div><ProductForm values={{ ...product, id }} categories={categories ?? []} action={ownerSaveProductAction} /><ProductImageManager productId={id} images={(images ?? []).map((i) => ({ id: i.id, url: productImageUrl(i.storage_path), alt: i.alt_text || product.name }))} actions={{ deleteProductImageAction: ownerDeleteProductImageAction, makePrimaryImageAction: ownerMakePrimaryImageAction, moveImageAction: ownerMoveImageAction, registerProductImageAction: ownerRegisterProductImageAction }} /><section className="mt-10 border border-wine/30 bg-white p-6"><h2 className="font-serif text-xl text-charcoal">Archive or delete</h2><p className="mt-1 text-xs text-charcoal-muted">Unpublish to archive this release privately. Permanent deletion removes its product images too.</p><form action={ownerDeleteProductAction} className="mt-4"><input type="hidden" name="id" value={id} /><label className="mr-3 inline-flex items-center gap-2 text-xs"><input required type="checkbox" /> Confirm permanent deletion</label><button className={dangerBtn}>Delete product</button></form></section></main>;
}
