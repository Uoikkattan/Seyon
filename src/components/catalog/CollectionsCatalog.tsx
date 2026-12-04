"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ProductCard } from "@/components/catalog/ProductCard";
import type {
  CatalogCategory,
  CatalogProduct,
  CategorySlug,
} from "@/data/catalog";

interface CollectionsCatalogProps {
  products: CatalogProduct[];
  categories: CatalogCategory[];
  isSample: boolean;
}

export function CollectionsCatalog({
  products: sampleProducts,
  categories: catalogCategories,
  isSample,
}: CollectionsCatalogProps) {
  const validSlugs = useMemo(
    () => new Set<string>(catalogCategories.map((c) => c.slug)),
    [catalogCategories]
  );
  const searchParams = useSearchParams();
  const router = useRouter();

  const urlCategory = searchParams.get("category") || "all";
  const activeCategory: "all" | CategorySlug | string =
    urlCategory === "all" || validSlugs.has(urlCategory) || urlCategory === "bridal-archive"
      ? urlCategory
      : "all";

  const [searchQuery, setSearchQuery] = useState("");
  const [availabilityFilter, setAvailabilityFilter] = useState<string>("all");

  const handleSelectCategory = (slug: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (slug === "all") {
      params.delete("category");
    } else {
      params.set("category", slug);
    }
    const qs = params.toString();
    router.replace(qs ? `/collections?${qs}` : "/collections", { scroll: false });
  };

  const resetFilters = () => {
    setSearchQuery("");
    setAvailabilityFilter("all");
    handleSelectCategory("all");
  };

  const currentCategoryInfo = useMemo(
    () => catalogCategories.find((cat) => cat.slug === activeCategory),
    [activeCategory, catalogCategories]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sampleProducts.filter((product) => {
      if (activeCategory !== "all" && product.categorySlug !== activeCategory) {
        return false;
      }
      if (
        availabilityFilter !== "all" &&
        product.stockStatus !== availabilityFilter
      ) {
        return false;
      }
      if (q) {
        const haystack =
          `${product.name} ${product.referenceCode} ${product.categoryName} ${product.shortDescription}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [activeCategory, availabilityFilter, searchQuery, sampleProducts]);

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
            Designs shown below are structured sample placeholders. Genuine
            SEYON product photography, confirmed pricing, and live inventory
            will be managed through the upcoming admin backend.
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
          <div className="sm:col-span-6">
            <label htmlFor="collection-search" className="sr-only">
              Search designs
            </label>
            <input
              id="collection-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by silhouette, category, or reference code..."
              className="w-full border border-beige bg-white px-4 py-2.5 text-sm text-charcoal placeholder:text-charcoal-muted/70 focus:border-wine focus:outline-none"
            />
          </div>

          <div className="sm:col-span-4">
            <label htmlFor="availability-filter" className="sr-only">
              Filter by stitching availability
            </label>
            <select
              id="availability-filter"
              value={availabilityFilter}
              onChange={(e) => setAvailabilityFilter(e.target.value)}
              className="w-full border border-beige bg-white px-4 py-2.5 text-sm text-charcoal focus:border-wine focus:outline-none"
            >
              <option value="all">All Stitching Modes</option>
              {Array.from(new Set(sampleProducts.map((p) => p.stockStatus))).map(
                (status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                )
              )}
            </select>
          </div>

          <div className="sm:col-span-2 flex sm:justify-end">
            <p className="text-xs uppercase tracking-[0.18em] text-charcoal-muted">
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
      {filteredProducts.length > 0 ? (
        <div className="mt-10 grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredProducts.map((product) => (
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
    </div>
  );
}
