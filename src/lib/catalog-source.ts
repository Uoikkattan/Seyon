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

export const CATALOG_TAG = "catalog";

export interface Catalog {
  products: CatalogProduct[];
  categories: CatalogCategory[];
  /** "database" = live Supabase data. "sample" = built-in placeholder catalogue. */
  source: "database" | "sample";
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

/**
 * Public catalogue. Reads published products from Supabase with the anonymous,
 * cookie-less client (RLS-limited). Falls back to the built-in sample
 * catalogue when Supabase is not configured, the query fails, or the database
 * has no published products yet — so the storefront never breaks.
 * Cached; admin actions call updateTag(CATALOG_TAG).
 */
export async function getCatalog(): Promise<Catalog> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("minutes");

  if (!getSupabasePublicEnv()) return SAMPLE;

  try {
    const supabase = createPublicClient();
    const [catRes, prodRes] = await Promise.all([
      supabase
        .from("categories")
        .select("id, slug, name, tagline, description, motif, is_featured")
        .eq("is_active", true)
        .order("sort_order"),
      supabase
        .from("products")
        .select(
          "id, slug, reference_code, name, short_description, description, price_inr, price_note, stock_status, stock_quantity, sizes, colors, customization_info, is_featured, is_latest, categories(id, slug, name, tagline, description, motif, is_featured), product_images(id, storage_path, alt_text, caption, sort_order)"
        )
        .eq("is_published", true)
        .order("created_at", { ascending: false })
        .returns<ProductRow[]>(),
    ]);

    if (catRes.error || prodRes.error || !prodRes.data) {
      console.error("[catalog] Supabase read failed, using sample catalogue");
      return SAMPLE;
    }
    const products = prodRes.data
      .map(mapProduct)
      .filter((p): p is CatalogProduct => p !== null);
    if (products.length === 0) return SAMPLE;

    const categories: CatalogCategory[] = (catRes.data as CategoryRow[]).map((c) => ({
      id: c.id,
      slug: c.slug as CategorySlug,
      name: c.name,
      tagline: c.tagline,
      description: c.description,
      motif: c.motif,
      featured: c.is_featured,
    }));
    return { products, categories, source: "database" };
  } catch (error) {
    console.error("[catalog] Supabase error, using sample catalogue", error);
    return SAMPLE;
  }
}
