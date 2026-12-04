import type { Metadata } from "next";
import { HeroSection } from "@/components/home/HeroSection";
import {
  AboutAndWhyChooseSection,
  BrandIntroductionSection,
  ContactCtaSection,
  CustomerAndInstagramGallerySection,
  CustomStitchingPromoSection,
  FeaturedCollectionsSection,
  FeaturedProductGallerySection,
  LatestDesignsSection,
  PopularCategoriesSection,
} from "@/components/home/HomeSections";
import { getCatalog } from "@/lib/catalog-source";
import { siteConfig } from "@/lib/site-config";
import { serializeJsonLd } from "@/lib/json-ld";

export const metadata: Metadata = {
  alternates: siteConfig.siteUrl ? { canonical: "/" } : undefined,
};

export default async function HomePage() {
  const { products, categories, source } = await getCatalog();
  const isSample = source === "sample";
  const orgJsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: siteConfig.brandName,
    slogan: siteConfig.tagline,
    description:
      "Women's custom stitching, designer blouses, intricate embroidery, and traditional outfits.",
    ...(siteConfig.siteUrl ? { url: siteConfig.siteUrl } : {}),
    sameAs: [siteConfig.instagramUrl],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(orgJsonLd) }}
      />
      <HeroSection />
      <BrandIntroductionSection />
      <FeaturedCollectionsSection catalogCategories={categories} />
      <LatestDesignsSection sampleProducts={products} isSample={isSample} />
      <PopularCategoriesSection
        catalogCategories={categories}
        sampleProducts={products}
        isSample={isSample}
      />
      <FeaturedProductGallerySection sampleProducts={products} isSample={isSample} />
      <AboutAndWhyChooseSection />
      <CustomStitchingPromoSection />
      <CustomerAndInstagramGallerySection />
      <ContactCtaSection />
    </>
  );
}
