import { saveProductAction } from "@/app/admin/actions";
import { Field, fieldClass, primaryBtn } from "@/components/admin/ui";
import { ProductDescriptionField } from "@/components/admin/ProductDescriptionField";

export interface ProductFormValues {
  id?: string;
  name: string;
  slug: string;
  reference_code: string;
  category_id: string;
  short_description: string;
  description: string;
  price_inr: number | string | null;
  compare_at_price_inr?: number | string | null;
  price_note: string;
  stock_status: string;
  stock_quantity: number | null;
  sizes: string[];
  colors: { name: string; hex: string }[];
  customization_info: string;
  is_featured: boolean;
  is_latest: boolean;
  is_published: boolean;
}

export const emptyProduct: ProductFormValues = {
  name: "",
  slug: "",
  reference_code: "",
  category_id: "",
  short_description: "",
  description: "",
  price_inr: null,
  price_note: "Price confirmed upon consultation",
  stock_status: "made_to_order",
  stock_quantity: null,
  sizes: [],
  colors: [],
  customization_info: "",
  is_featured: false,
  is_latest: false,
  is_published: false,
};

const STOCK_OPTIONS = [
  ["in_stock", "In stock"],
  ["low_stock", "Low stock"],
  ["made_to_order", "Made to order"],
  ["by_consultation", "By consultation"],
  ["out_of_stock", "Out of stock"],
];

export function ProductForm({
  values,
  categories,
  action = saveProductAction,
  photoEvidence = [],
}: {
  values: ProductFormValues;
  categories: { id: string; name: string }[];
  action?: (formData: FormData) => void | Promise<void>;
  photoEvidence?: string[];
}) {
  const check = "h-4 w-4 accent-[#482B36]";
  return (
    <form id="product-form" action={action} className="space-y-6 border border-beige bg-white p-6">
      {values.id && <input type="hidden" name="id" value={values.id} />}

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Name" htmlFor="name">
          <input id="name" name="name" required maxLength={160} defaultValue={values.name} className={fieldClass} />
        </Field>
        <Field label="Reference code" htmlFor="referenceCode" hint="Unique, e.g. your own design code.">
          <input id="referenceCode" name="referenceCode" required maxLength={40} defaultValue={values.reference_code} className={fieldClass} />
        </Field>
        <Field label="URL slug" htmlFor="slug" hint="Lowercase-with-hyphens. Leave blank to generate from the name.">
          <input id="slug" name="slug" maxLength={100} defaultValue={values.slug} className={fieldClass} />
        </Field>
        <Field label="Category" htmlFor="categoryId">
          <select id="categoryId" name="categoryId" required defaultValue={values.category_id} className={fieldClass}>
            <option value="" disabled>Select a category</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </Field>
      </div>

      <Field label="Short description" htmlFor="shortDescription">
        <input id="shortDescription" name="shortDescription" maxLength={300} defaultValue={values.short_description} className={fieldClass} />
      </Field>
      <ProductDescriptionField initialValue={values.description} photoEvidence={photoEvidence} />

      {values.compare_at_price_inr != null && <input type="hidden" name="hadCompareAt" value="1" />}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Price (₹)" htmlFor="price" hint="Blank = price on consultation.">
          <input id="price" name="price" type="number" min={0} step="0.01" defaultValue={values.price_inr ?? ""} className={fieldClass} />
        </Field>
        <Field label="Original price (₹)" htmlFor="compareAtPrice" hint="Optional. Shown struck through as a discount; must be higher than the price.">
          <input id="compareAtPrice" name="compareAtPrice" type="number" min={0} step="0.01" defaultValue={values.compare_at_price_inr ?? ""} className={fieldClass} />
        </Field>
        <Field label="Price note" htmlFor="priceNote" hint="Shown when no price is set.">
          <input id="priceNote" name="priceNote" maxLength={120} defaultValue={values.price_note} className={fieldClass} />
        </Field>
        <Field label="Stock status" htmlFor="stockStatus">
          <select id="stockStatus" name="stockStatus" defaultValue={values.stock_status} className={fieldClass}>
            {STOCK_OPTIONS.map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </Field>
        <Field label="Stock quantity" htmlFor="stockQuantity" hint="Optional.">
          <input id="stockQuantity" name="stockQuantity" type="number" min={0} step={1} defaultValue={values.stock_quantity ?? ""} className={fieldClass} />
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Sizes" htmlFor="sizes" hint="Comma separated, e.g. S, M, L, Custom Fit">
          <input id="sizes" name="sizes" defaultValue={values.sizes.join(", ")} className={fieldClass} />
        </Field>
        <Field label="Colours" htmlFor="colors" hint="One per line: name then hex, e.g. Deep Wine #482B36">
          <textarea id="colors" name="colors" rows={3} defaultValue={values.colors.map((c) => `${c.name} ${c.hex}`).join("\n")} className={fieldClass} />
        </Field>
      </div>

      <Field label="Customisation information" htmlFor="customizationInfo">
        <textarea id="customizationInfo" name="customizationInfo" rows={3} maxLength={2000} defaultValue={values.customization_info} className={fieldClass} />
      </Field>

      <fieldset className="flex flex-wrap gap-6 text-sm text-charcoal">
        <legend className="sr-only">Visibility</legend>
        <label className="flex items-center gap-2"><input type="checkbox" name="isPublished" defaultChecked={values.is_published} className={check} /> Published (visible on the site)</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="isFeatured" defaultChecked={values.is_featured} className={check} /> Featured</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="isLatest" defaultChecked={values.is_latest} className={check} /> Latest design</label>
      </fieldset>

      <button type="submit" className={primaryBtn}>
        {values.id ? "Save changes" : "Create product"}
      </button>
    </form>
  );
}
