import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { deleteCategoryAction, saveCategoryAction } from "@/app/admin/actions";
import { dangerBtn, Field, fieldClass, Flash, ghostBtn, PageHeader, primaryBtn } from "@/components/admin/ui";

interface Cat {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  motif: string;
  sort_order: number;
  is_featured: boolean;
  is_active: boolean;
}

const MOTIFS = ["blouse", "embroidery", "traditional", "custom", "studio", "customer"];

function CategoryForm({ cat }: { cat?: Cat }) {
  const p = cat?.id ?? "new";
  return (
    <form action={saveCategoryAction} className="grid gap-4 sm:grid-cols-2">
      {cat && <input type="hidden" name="id" value={cat.id} />}
      <Field label="Name" htmlFor={`name-${p}`}>
        <input id={`name-${p}`} name="name" required maxLength={80} defaultValue={cat?.name} className={fieldClass} />
      </Field>
      <Field label="Slug" htmlFor={`slug-${p}`} hint="Blank = generated from name.">
        <input id={`slug-${p}`} name="slug" maxLength={80} defaultValue={cat?.slug} className={fieldClass} />
      </Field>
      <Field label="Tagline" htmlFor={`tag-${p}`}>
        <input id={`tag-${p}`} name="tagline" maxLength={160} defaultValue={cat?.tagline} className={fieldClass} />
      </Field>
      <Field label="Placeholder motif" htmlFor={`motif-${p}`}>
        <select id={`motif-${p}`} name="motif" defaultValue={cat?.motif ?? "custom"} className={fieldClass}>
          {MOTIFS.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
      </Field>
      <div className="sm:col-span-2">
        <Field label="Description" htmlFor={`desc-${p}`}>
          <textarea id={`desc-${p}`} name="description" rows={2} maxLength={1000} defaultValue={cat?.description} className={fieldClass} />
        </Field>
      </div>
      <Field label="Sort order" htmlFor={`sort-${p}`}>
        <input id={`sort-${p}`} name="sortOrder" type="number" step={1} defaultValue={cat?.sort_order ?? 0} className={fieldClass} />
      </Field>
      <div className="flex items-end gap-6 pb-2 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" name="isActive" defaultChecked={cat?.is_active ?? true} className="h-4 w-4 accent-[#482B36]" /> Active</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="isFeatured" defaultChecked={cat?.is_featured ?? false} className="h-4 w-4 accent-[#482B36]" /> Featured</label>
      </div>
      <div className="sm:col-span-2">
        <button type="submit" className={cat ? ghostBtn : primaryBtn}>{cat ? "Save category" : "Add category"}</button>
      </div>
    </form>
  );
}

// Signed-in admin page, rendered per request (see admin/layout.tsx).
export const instant = false;

export default async function AdminCategoriesPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requireAdmin();
  const { saved, error } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.from("categories").select("*").order("sort_order").returns<Cat[]>();

  return (
    <>
      <PageHeader eyebrow="Catalogue" title="Categories" />
      <Flash saved={saved} error={error} />

      <div className="space-y-6">
        {(data ?? []).map((cat) => (
          <details key={cat.id} className="border border-beige bg-white">
            <summary className="flex cursor-pointer items-center justify-between gap-4 px-5 py-4">
              <span className="font-serif text-xl text-charcoal">{cat.name}</span>
              <span className="text-xs text-charcoal-muted">/{cat.slug} · {cat.is_active ? "Active" : "Hidden"}</span>
            </summary>
            <div className="space-y-4 border-t border-beige p-5">
              <CategoryForm cat={cat} />
              <form action={deleteCategoryAction}>
                <input type="hidden" name="id" value={cat.id} />
                <button type="submit" className={dangerBtn}>Delete category</button>
              </form>
            </div>
          </details>
        ))}

        <section className="border border-beige bg-white p-5">
          <h2 className="mb-4 font-serif text-xl text-charcoal">Add category</h2>
          <CategoryForm />
        </section>
      </div>
    </>
  );
}
