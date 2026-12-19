import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import {
  catalogCategories,
  sampleProducts,
  type CatalogCategory,
  type CatalogProduct,
  type CategorySlug,
  type VisualMotif,
} from "@/data/catalog";
import { getSupabasePublicEnv } from "@/lib/supabase/env";
import { createPublicClient } from "@/lib/supabase/public";
import { isMissingSchema } from "@/lib/listing";
import { getSiteSettings } from "@/lib/settings-source";

export const CATALOG_TAG = "catalog";

export interface Catalog {
  products: CatalogProduct[];
  categories: CatalogCategory[];
  /** "database" = live Supabase data. "sample" = built-in placeholder catalogue. */
  source: "database" | "sample";
  /** true when the database could not be read and samples are switched off. */
  unavailable?: boolean;
}

export const STOCK_LABELS: Record<string, string> = {
  in_stock: "In Stock",
  low_stock: "Low Stock",
  made_to_order: "Made to Order",
  by_consultation: "By Consultation",
  out_of_stock: "Out of Stock",
};

const SAMPLE: Catalog = {
  products: sampleProducts,
  categories: catalogCategories,
  source: "sample",
};

interface CategoryRow {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  motif: VisualMotif;
  is_featured: boolean;
}
interface ImageRow {
  id: string;
  storage_path: string;
  alt_text: string;
  caption: string;
  sort_order: number;
}
interface ProductRow {
  id: string;
  slug: string;
  reference_code: string;
  name: string;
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
  categories: CategoryRow | null;
  product_images: ImageRow[];
}

export function productImageUrl(storagePath: string): string {
  const env = getSupabasePublicEnv();
  const base = env ? env.url.replace(/\/$/, "") : "";
  return `${base}/storage/v1/object/public/product-images/${storagePath
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
}

function mapProduct(row: ProductRow): CatalogProduct | null {
  if (!row.categories) return null;
  const motif = row.categories.motif;
  const images = [...row.product_images]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((img, index) => ({
      id: img.id,
      url: productImageUrl(img.storage_path),
      alt: img.alt_text || row.name,
      caption: img.caption || row.name,
      motif,
      frameVariant: (index === 0 ? "primary" : "detail") as "primary" | "detail",
    }));

  let stockLabel = STOCK_LABELS[row.stock_status] ?? row.stock_status;
  if (row.stock_status === "low_stock" && row.stock_quantity !== null) {
    stockLabel = `Low Stock (${row.stock_quantity} left)`;
  }

  return {
    id: row.id,
    slug: row.slug,
    referenceCode: row.reference_code,
    name: row.name,
    categorySlug: row.categories.slug as CategorySlug,
    categoryName: row.categories.name,
    shortDescription: row.short_description,
    description: row.description,
    priceInr: row.price_inr === null ? null : Number(row.price_inr),
    priceNote: row.price_note,
    compareAtPriceInr: row.compare_at_price_inr == null ? null : Number(row.compare_at_price_inr),
    stockStatus: stockLabel,
    sizes: row.sizes,
    colors: row.colors,
    customizationInfo: row.customization_info,
    isFeatured: row.is_featured,
    isLatest: row.is_latest,
    isSample: false,
    images:
      images.length > 0
        ? images
        : [
            {
              id: `${row.id}-placeholder`,
              url: null,
              alt: row.name,
              caption: "Photography coming soon",
              motif,
              frameVariant: "primary",
            },
          ],
  };
}

const PRODUCT_COLUMNS =
  "id, slug, reference_code, name, short_description, description, price_inr, price_note, stock_status, stock_quantity, sizes, colors, customization_info, is_featured, is_latest, categories(id, slug, name, tagline, description, motif, is_featured), product_images(id, storage_path, alt_text, caption, sort_order)";

async function readProducts(supabase: ReturnType<typeof createPublicClient>) {
  const query = (columns: string) =>
    supabase.from("products").select(columns).eq("is_published", true).order("created_at", { ascending: false }).returns<ProductRow[]>();
  const full = await query(`compare_at_price_inr, ${PRODUCT_COLUMNS}`);
  // Before migration 12 the discount column does not exist; the catalogue still loads.
  return full.error && isMissingSchema(full.error) ? query(PRODUCT_COLUMNS) : full;
}

/**
 * Public catalogue. Reads published products from Supabase with the anonymous,
 * cookie-less client (RLS-limited). Falls back to the built-in sample
 * catalogue when Supabase is not configured, the query fails, or the database
 * has no published products yet — so the storefront never breaks. When the admin
 * switches sample designs off, an empty (or unavailable) catalogue is shown instead.
 * Cached; admin actions call updateTag(CATALOG_TAG).
 */
export async function getCatalog(): Promise<Catalog> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("minutes");

  const { showSampleCatalogue } = await getSiteSettings();
  const fallback = (categories: CatalogCategory[] | null): Catalog =>
    showSampleCatalogue
      ? SAMPLE
      : { products: [], categories: categories ?? catalogCategories, source: "database", unavailable: categories === null };

  if (!getSupabasePublicEnv()) return fallback(catalogCategories);

  try {
    const supabase = createPublicClient();
    const [catRes, prodRes] = await Promise.all([
      supabase
        .from("categories")
        .select("id, slug, name, tagline, description, motif, is_featured")
        .eq("is_active", true)
        .order("sort_order"),
      readProducts(supabase),
    ]);

    if (catRes.error || prodRes.error || !prodRes.data) {
      console.warn("[catalog] Supabase read failed; using the configured catalogue fallback");
      return fallback(null);
    }
    const products = prodRes.data
      .map(mapProduct)
      .filter((p): p is CatalogProduct => p !== null);
    const categories: CatalogCategory[] = (catRes.data as CategoryRow[]).map((c) => ({
      id: c.id,
      slug: c.slug as CategorySlug,
      name: c.name,
      tagline: c.tagline,
      description: c.description,
      motif: c.motif,
      featured: c.is_featured,
    }));
    if (products.length === 0) return fallback(categories);
    return { products, categories, source: "database" };
  } catch (error) {
    console.warn("[catalog] Supabase error; using the configured catalogue fallback", error instanceof Error ? error.message : "unknown error");
    return fallback(null);
  }
}
