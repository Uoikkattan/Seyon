"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ProductCard } from "@/components/catalog/ProductCard";
import type {
  CatalogCategory,
  CatalogProduct,
  CategorySlug,
} from "@/data/catalog";
import { availabilityOf, filterProducts, paginate, SORT_OPTIONS, sortKey, sortProducts } from "@/lib/catalog-query";

interface CollectionsCatalogProps {
  products: CatalogProduct[];
  categories: CatalogCategory[];
  isSample: boolean;
  unavailable?: boolean;
}

export function CollectionsCatalog({
  products: sampleProducts,
  categories: catalogCategories,
  isSample,
  unavailable = false,
}: CollectionsCatalogProps) {
  const validSlugs = useMemo(
    () => new Set<string>(catalogCategories.map((c) => c.slug)),
    [catalogCategories]
  );
  const searchParams = useSearchParams();

  const urlCategory = searchParams.get("category") || "all";
  const activeCategory: "all" | CategorySlug | string =
    urlCategory === "all" || validSlugs.has(urlCategory) || urlCategory === "bridal-archive"
      ? urlCategory
      : "all";

  // The address bar holds every filter, so searches can be shared and the header search works.
  const searchQuery = searchParams.get("q") ?? "";
  const availabilityFilter = searchParams.get("availability") || "all";
  const sort = sortKey(searchParams.get("sort"));

  const hrefWith = (changes: Record<string, string>) => {
    const params = new URLSearchParams(searchParams.toString());
    if (!("page" in changes)) params.delete("page");
    for (const [name, value] of Object.entries(changes)) {
      if (value === "" || value === "all" || (name === "sort" && value === "newest") || (name === "page" && value === "1")) params.delete(name);
      else params.set(name, value);
    }
    const qs = params.toString();
    return qs ? `/collections?${qs}` : "/collections";
  };
  const setFilter = (changes: Record<string, string>) => window.history.replaceState(null, "", hrefWith(changes));
  const handleSelectCategory = (slug: string) => setFilter({ category: slug });
  const resetFilters = () => window.history.replaceState(null, "", "/collections");

  const currentCategoryInfo = useMemo(
    () => catalogCategories.find((cat) => cat.slug === activeCategory),
    [activeCategory, catalogCategories]
  );

  const filteredProducts = useMemo(
    () =>
      sortProducts(
        filterProducts(sampleProducts, { query: searchQuery, category: activeCategory, availability: availabilityFilter }),
        sort
      ),
    [activeCategory, availabilityFilter, searchQuery, sampleProducts, sort]
  );
  const paged = paginate(filteredProducts, Number(searchParams.get("page") ?? 1));
  const goToPage = (page: number) => {
    window.history.pushState(null, "", hrefWith({ page: String(page) }));
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
      {/* Sample Notice Banner */}
      {isSample && (
      <div className="mb-8 flex flex-col justify-between gap-3 border border-beige bg-ivory-soft px-5 py-4 sm:flex-row sm:items-center">
        <div className="space-y-0.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-wine">
            Sample Catalogue Preview
          </p>
          <p className="text-xs text-charcoal-muted">
            Designs shown below are sample placeholders for illustration, not
            products on sale. Pricing is confirmed during consultation.
          </p>
        </div>
        <Link
          href="/custom-stitching"
          className="shrink-0 text-[11px] font-medium uppercase tracking-[0.2em] text-wine underline underline-offset-4 hover:text-wine-deep"
        >
          Request Custom Design →
        </Link>
      </div>
      )}

      {/* Category Filter Tabs & Search Controls */}
      <div className="flex flex-col gap-6 border-b border-beige pb-8">
        <div
          role="tablist"
          aria-label="Filter collections by category"
          className="flex flex-wrap items-center gap-2.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === "all"}
            onClick={() => handleSelectCategory("all")}
            className={`px-4 py-2.5 text-[11px] font-medium uppercase tracking-[0.18em] transition-colors cursor-pointer ${
              activeCategory === "all"
                ? "bg-wine text-ivory"
                : "border border-beige bg-white text-charcoal hover:border-wine hover:text-wine"
            }`}
          >
            All Designs ({sampleProducts.length})
          </button>

          {catalogCategories.map((cat) => {
            const count = sampleProducts.filter(
              (p) => p.categorySlug === cat.slug
            ).length;
            const selected = activeCategory === cat.slug;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => handleSelectCategory(cat.slug)}
                className={`px-4 py-2.5 text-[11px] font-medium uppercase tracking-[0.18em] transition-colors cursor-pointer ${
                  selected
                    ? "bg-wine text-ivory"
                    : "border border-beige bg-white text-charcoal hover:border-wine hover:text-wine"
                }`}
              >
                {cat.name} ({count})
              </button>
            );
          })}
        </div>

        {/* Search & Secondary Filter Row */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 sm:items-center">
          <div className="sm:col-span-5">
            <label htmlFor="collection-search" className="sr-only">
              Search designs
            </label>
            <input
              id="collection-search"
              type="search"
              value={searchQuery}
              maxLength={80}
              onChange={(e) => setFilter({ q: e.target.value })}
              placeholder="Search by silhouette, category, or reference code..."
              className="w-full border border-beige bg-white px-4 py-2.5 text-sm text-charcoal placeholder:text-charcoal-muted/70 focus:border-wine focus:outline-none"
            />
          </div>

          <div className="sm:col-span-3">
            <label htmlFor="availability-filter" className="sr-only">
              Filter by stitching availability
            </label>
            <select
              id="availability-filter"
              value={availabilityFilter}
              onChange={(e) => setFilter({ availability: e.target.value })}
              className="w-full border border-beige bg-white px-4 py-2.5 text-sm text-charcoal focus:border-wine focus:outline-none"
            >
              <option value="all">All Stitching Modes</option>
              {Array.from(new Set(sampleProducts.map((p) => availabilityOf(p.stockStatus)))).map(
                (status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                )
              )}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="sort-order" className="sr-only">
              Sort designs
            </label>
            <select
              id="sort-order"
              value={sort}
              onChange={(e) => setFilter({ sort: e.target.value })}
              className="w-full border border-beige bg-white px-3 py-2.5 text-sm text-charcoal focus:border-wine focus:outline-none"
            >
              {SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2 flex sm:justify-end">
            <p aria-live="polite" className="text-xs uppercase tracking-[0.18em] text-charcoal-muted">
              {filteredProducts.length}{" "}
              {filteredProducts.length === 1 ? "Design" : "Designs"}
            </p>
          </div>
        </div>
      </div>

      {/* Category Contextual Header */}
      {currentCategoryInfo && (
        <div className="mt-8 border-l-2 border-wine pl-5">
          <h2 className="font-serif text-2xl text-charcoal sm:text-3xl">
            {currentCategoryInfo.name}
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-charcoal-muted">
            {currentCategoryInfo.description}
          </p>
        </div>
      )}

      {/* Product Grid or Empty State */}
      {unavailable ? (
        <div role="alert" className="mt-12 border border-beige bg-ivory-soft px-6 py-16 text-center">
          <h3 className="font-serif text-3xl text-charcoal">The collection could not be loaded.</h3>
          <p className="mt-3 text-sm text-charcoal-muted">Please try again in a few minutes.</p>
        </div>
      ) : filteredProducts.length > 0 ? (
        <div className="mt-10 grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {paged.items.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <div className="mt-12 border border-beige bg-ivory-soft px-6 py-16 text-center">
          <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-wine">
            No Matching Designs
          </p>
          <h3 className="mt-3 font-serif text-3xl text-charcoal">
            This category or filter currently has no listed designs.
          </h3>
          <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-charcoal-muted">
            Try clearing your search filters, or send us your inspiration image
            directly so our Sewing Lab can craft a custom piece for you.
          </p>
          <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={resetFilters}
              className="bg-wine px-6 py-3 text-xs font-medium uppercase tracking-[0.2em] text-ivory transition-colors hover:bg-wine-deep cursor-pointer"
            >
              Reset Filters
            </button>
            <Link
              href="/custom-stitching"
              className="border border-charcoal/30 bg-white px-6 py-3 text-xs font-medium uppercase tracking-[0.2em] text-charcoal transition-colors hover:border-wine hover:text-wine"
            >
              Request Custom Stitching
            </Link>
          </div>
        </div>
      )}

      {!unavailable && paged.pages > 1 && (
        <nav aria-label="Pages" className="mt-10 flex items-center justify-center gap-4 text-xs uppercase tracking-[0.18em]">
          <button type="button" disabled={paged.page <= 1} onClick={() => goToPage(paged.page - 1)} className="border border-beige bg-white px-4 py-2.5 text-charcoal hover:border-wine disabled:opacity-40">
            Previous
          </button>
          <span className="text-charcoal-muted">Page {paged.page} of {paged.pages}</span>
          <button type="button" disabled={paged.page >= paged.pages} onClick={() => goToPage(paged.page + 1)} className="border border-beige bg-white px-4 py-2.5 text-charcoal hover:border-wine disabled:opacity-40">
            Next
          </button>
        </nav>
      )}
    </div>
  );
}
