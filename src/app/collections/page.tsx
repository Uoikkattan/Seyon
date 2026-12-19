import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CollectionsCatalog } from "@/components/catalog/CollectionsCatalog";
import { getCatalog } from "@/lib/catalog-source";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Collections",
  description:
    "Explore SEYON Threadline Designs collections: Designer Blouses, Embroidery Designs, Traditional Wear, and Custom Outfits.",
  alternates: siteConfig.siteUrl ? { canonical: "/collections" } : undefined,
  openGraph: {
    title: `Collections | ${siteConfig.brandName}`,
    description:
      "Explore SEYON Threadline Designs collections: Designer Blouses, Embroidery Designs, Traditional Wear, and Custom Outfits.",
  },
};

export default async function CollectionsPage() {
  const { products, categories, source, unavailable } = await getCatalog();
  return (
    <div className="bg-ivory">
      <section className="relative overflow-hidden border-b border-beige bg-ivory-soft py-14 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <nav aria-label="Breadcrumb" className="mb-5 flex gap-2 text-xs text-charcoal-muted">
            <Link href="/" className="hover:text-wine">Home</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page" className="font-medium text-charcoal">Collections</span>
          </nav>
          <p className="editorial-label">
            SEYON Collections
          </p>
          <h1 className="mt-3 max-w-3xl font-serif text-5xl leading-[.95] text-charcoal sm:text-7xl">
            Curated Silhouettes &amp; Stitching Craft
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-charcoal-muted sm:text-base">
            Browse our four signature Sewing Lab categories—Designer Blouses,
            Embroidery Designs, Traditional Wear, and Custom Outfits.
          </p>
        </div>
      </section>

      <Suspense
        fallback={
          <div className="mx-auto max-w-7xl px-4 py-16 text-sm text-charcoal-muted sm:px-6 lg:px-8">
            Loading collections...
          </div>
        }
      >
        <CollectionsCatalog
          products={products}
          categories={categories}
          isSample={source === "sample"}
          unavailable={unavailable === true}
        />
      </Suspense>
    </div>
  );
}
