import Link from "next/link";
import { requireOwner } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { ownerSetPublishedAction } from "@/app/owner/actions";
import { fieldClass, ghostBtn, primaryBtn } from "@/components/admin/ui";
import { productImageUrl } from "@/lib/catalog-source";

export const instant = false;
type Params = { q?: string; category?: string };
type Product = { id: string; name: string; reference_code: string; price_inr: number | string | null; stock_status: string; stock_quantity: number | null; is_published: boolean; is_featured: boolean; categories: { name: string } | null; product_images: { storage_path: string }[] };

export default async function OwnerProductsPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requireOwner();
  const params = await searchParams; const q = (params.q ?? "").slice(0, 80); const category = params.category ?? "all";
  const supabase = await createClient();
  const [{ data: products }, { data: categories }] = await Promise.all([
    supabase.from("products").select("id, name, reference_code, price_inr, stock_status, stock_quantity, is_published, is_featured, categories(name), product_images(storage_path)").order("created_at", { ascending: false }).returns<Product[]>(),
    supabase.from("categories").select("id, name").order("sort_order"),
  ]);
  const term = q.replace(/[,()*%\\"']/g, " ").trim().toLowerCase(); const all = products ?? [];
  const visible = all.filter((p) => (!term || `${p.name} ${p.reference_code}`.toLowerCase().includes(term)) && (category === "all" || p.categories?.name === category));
  const published = all.filter((p) => p.is_published).length;
  return <main>
    <div className="mb-8 flex flex-wrap items-end justify-between gap-5"><div><p className="text-[10px] uppercase tracking-[0.28em] text-wine">Catalogue / Command centre</p><h1 className="mt-2 font-serif text-4xl text-charcoal sm:text-5xl">Your collection, in focus.</h1><p className="mt-3 max-w-xl text-sm text-charcoal-muted">Shape the next SEYON release with an editorial eye. Draft quietly, publish when the story is ready.</p></div><Link href="/owner/products/new" className={primaryBtn}>Add product</Link></div>
    <section className="mb-8 grid gap-px border border-beige bg-beige sm:grid-cols-3">{[["Total products", all.length, "The full studio archive"], ["Published", published, "Live in the catalogue"], ["Drafts", all.length - published, "Private until ready"]].map(([label, value, note]) => <div key={String(label)} className="bg-white p-5"><p className="text-[10px] uppercase tracking-[0.22em] text-wine">{label}</p><p className="mt-2 font-serif text-4xl text-charcoal">{value}</p><p className="mt-1 text-xs text-charcoal-muted">{note}</p></div>)}</section>
    <form role="search" className="mb-6 flex flex-wrap gap-3"><input name="q" defaultValue={q} placeholder="Search name or reference" className={`${fieldClass} max-w-sm`} /><select name="category" defaultValue={category} className={`${fieldClass} max-w-xs`}><option value="all">All categories</option>{(categories ?? []).map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}</select><button className={ghostBtn}>Filter collection</button></form>
    <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{visible.map((p) => <article key={p.id} className="group overflow-hidden border border-beige bg-white transition-shadow hover:shadow-[0_18px_45px_rgba(72,43,54,0.08)]"><Link href={`/owner/products/${p.id}`} className="block"><div className="relative aspect-[4/3] bg-couture-weave">{p.product_images?.[0] ? <img src={productImageUrl(p.product_images[0].storage_path)} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]" /> : <div className="flex h-full items-center justify-center text-[10px] uppercase tracking-[0.24em] text-charcoal-muted">Add imagery</div>}<span className={`absolute left-3 top-3 px-2 py-1 text-[9px] uppercase tracking-[0.18em] ${p.is_published ? "bg-wine text-ivory" : "bg-white text-charcoal"}`}>{p.is_published ? "Published" : "Draft"}</span></div><div className="p-5"><div className="flex items-start justify-between gap-3"><div><p className="text-[10px] uppercase tracking-[0.18em] text-wine">{p.categories?.name ?? "Uncategorised"}</p><h2 className="mt-1 font-serif text-2xl text-charcoal">{p.name}</h2><p className="mt-1 text-xs text-charcoal-muted">{p.reference_code}</p></div><p className="text-sm text-charcoal">{p.price_inr == null ? "Consultation" : `₹${Number(p.price_inr).toLocaleString("en-IN")}`}</p></div><div className="mt-5 flex items-center justify-between border-t border-beige pt-3 text-xs text-charcoal-muted"><span>{p.stock_quantity == null ? p.stock_status.replaceAll("_", " ") : `${p.stock_quantity} in stock`}</span>{p.is_featured && <span className="text-wine">Featured</span>}</div></div></Link><div className="flex gap-2 border-t border-beige bg-ivory-soft p-3"><Link href={`/owner/products/${p.id}`} className={`${ghostBtn} flex-1 text-center`}>Edit</Link><form action={ownerSetPublishedAction} className="flex-1"><input type="hidden" name="id" value={p.id} /><input type="hidden" name="publish" value={p.is_published ? "0" : "1"} /><button className={`${p.is_published ? ghostBtn : primaryBtn} w-full`}>{p.is_published ? "Unpublish" : "Publish"}</button></form></div></article>)}</div>
    {visible.length === 0 && <p className="border border-dashed border-beige bg-white px-6 py-12 text-center text-sm text-charcoal-muted">No products match this view.</p>}
  </main>;
}
