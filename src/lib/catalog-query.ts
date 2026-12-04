/** Pure filtering, sorting and paging for the collections page. */
import type { CatalogProduct } from "@/data/catalog";

export const COLLECTION_PAGE_SIZE = 12;

export const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
] as const;

export type SortKey = (typeof SORT_OPTIONS)[number]["value"];

export function sortKey(value: string | null | undefined): SortKey {
  return SORT_OPTIONS.find((o) => o.value === value)?.value ?? "newest";
}

/** "Low Stock (3 left)" and "Low Stock" are the same availability. */
export function availabilityOf(stockStatus: string): string {
  return stockStatus.replace(/ \(\d+ left\)$/, "");
}

export function filterProducts(
  products: CatalogProduct[],
  filter: { query?: string; category?: string; availability?: string }
): CatalogProduct[] {
  const words = (filter.query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const category = filter.category ?? "all";
  const availability = filter.availability ?? "all";
  return products.filter((p) => {
    if (category !== "all" && p.categorySlug !== category) return false;
    if (availability !== "all" && availabilityOf(p.stockStatus) !== availability) return false;
    if (words.length === 0) return true;
    const haystack = `${p.name} ${p.referenceCode} ${p.categoryName} ${p.shortDescription}`.toLowerCase();
    return words.every((w) => haystack.includes(w));
  });
}

/** The catalogue arrives newest first. Designs without a price always sort last. */
export function sortProducts(products: CatalogProduct[], key: SortKey): CatalogProduct[] {
  if (key === "newest") return products;
  const direction = key === "price-asc" ? 1 : -1;
  return [...products].sort((a, b) => {
    if (a.priceInr === null || b.priceInr === null) {
      return Number(a.priceInr === null) - Number(b.priceInr === null);
    }
    return (a.priceInr - b.priceInr) * direction;
  });
}

export function paginate<T>(items: T[], requested: number, size = COLLECTION_PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const page = Number.isInteger(requested) ? Math.min(Math.max(requested, 1), pages) : 1;
  return { page, pages, items: items.slice((page - 1) * size, page * size) };
}
