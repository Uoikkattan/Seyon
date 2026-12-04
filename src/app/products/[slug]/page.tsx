import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ProductDetailClient } from "@/components/catalog/ProductDetailClient";
import { ProductReviews } from "@/components/catalog/ProductReviews";
import { getProductBySlug, getRelatedProducts } from "@/data/catalog";
import { getCatalog } from "@/lib/catalog-source";
import { averageRating } from "@/lib/review-validation";
import { getApprovedReviews, type ReviewList } from "@/lib/reviews-source";
import { siteConfig } from "@/lib/site-config";
import { serializeJsonLd } from "@/lib/json-ld";

export async function generateStaticParams() {
  const { products } = await getCatalog();
  // Cache Components needs at least one entry; an empty shop renders "not found" for it.
  return products.length ? products.map((product) => ({ slug: product.slug })) : [{ slug: "unavailable" }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { products } = await getCatalog();
  const product = getProductBySlug(slug, products);

  if (!product) {
    return {
      title: "Design Not Found",
    };
  }

  const primaryImage = product.images.find((img) => img.url)?.url;

  return {
    title: `${product.name} (${product.categoryName})`,
    description: product.shortDescription,
    alternates: siteConfig.siteUrl ? { canonical: `/products/${product.slug}` } : undefined,
    openGraph: {
      title: `${product.name} | ${siteConfig.brandName}`,
      description: product.shortDescription,
      type: "website",
      ...(primaryImage ? { images: [{ url: primaryImage, alt: product.name }] } : {}),
    },
  };
}

async function ProductDetailContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { products } = await getCatalog();
  const product = getProductBySlug(slug, products);

  if (!product) {
    notFound();
  }

  const relatedProducts = getRelatedProducts(product, 3, products);
  const primaryImage = product.images.find((img) => img.url)?.url;
  const reviews: ReviewList = product.isSample ? { state: "disabled" } : await getApprovedReviews(product.id);
  const ratings = reviews.state === "ok" ? reviews.reviews.map((r) => r.rating) : [];
  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    sku: product.referenceCode,
    description: product.shortDescription || product.description,
    category: product.categoryName,
    brand: {
      "@type": "Brand",
      name: siteConfig.brandName,
    },
    ...(primaryImage ? { image: [primaryImage] } : {}),
    // Only genuine, approved reviews are ever described to search engines.
    ...(ratings.length ? { aggregateRating: { "@type": "AggregateRating", ratingValue: averageRating(ratings), reviewCount: ratings.length } } : {}),
    ...(product.priceInr !== null
      ? {
          offers: {
            "@type": "Offer",
            priceCurrency: "INR",
            price: product.priceInr,
            availability: product.stockStatus.toLowerCase().includes("out of stock")
              ? "https://schema.org/OutOfStock"
              : "https://schema.org/InStock",
          },
        }
      : {}),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(productJsonLd) }}
      />
      <ProductDetailClient key={product.id} product={product} relatedProducts={relatedProducts} />
      <ProductReviews productId={product.id} slug={product.slug} list={reviews} />
    </>
  );
}

export default function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-16 text-sm text-charcoal-muted sm:px-6 lg:px-8">
          Loading design details…
        </div>
      }
    >
      <ProductDetailContent params={params} />
    </Suspense>
  );
}
