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
  StyleStudioPromoSection,
} from "@/components/home/HomeSections";
import { PromotionBanner } from "@/components/home/PromotionBanner";
import { getCatalog } from "@/lib/catalog-source";
import { getSiteSettings } from "@/lib/settings-source";
import { siteConfig } from "@/lib/site-config";
import { serializeJsonLd } from "@/lib/json-ld";

export const metadata: Metadata = {
  alternates: siteConfig.siteUrl ? { canonical: "/" } : undefined,
};

export default async function HomePage() {
  const { products, categories, source } = await getCatalog();
  const settings = await getSiteSettings();
  const isSample = source === "sample";
  const showProducts = products.length > 0 && (!isSample || settings.showSampleCatalogue);
  const orgJsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: settings.storeName,
    slogan: settings.tagline,
    description:
      "Women's custom stitching, designer blouses, intricate embroidery, and traditional outfits.",
    ...(siteConfig.siteUrl ? { url: siteConfig.siteUrl } : {}),
    sameAs: [settings.instagramUrl, settings.facebookUrl, settings.youtubeUrl].filter(Boolean),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(orgJsonLd) }}
      />
      <HeroSection />
      <PromotionBanner settings={settings} />
      <BrandIntroductionSection />
      <StyleStudioPromoSection />
      <FeaturedCollectionsSection catalogCategories={categories} />
      {showProducts && <LatestDesignsSection sampleProducts={products} isSample={isSample} />}
      <PopularCategoriesSection
        catalogCategories={categories}
        sampleProducts={products}
        isSample={isSample}
      />
      {showProducts && <FeaturedProductGallerySection sampleProducts={products} isSample={isSample} />}
      <AboutAndWhyChooseSection />
      <CustomStitchingPromoSection />
      <CustomerAndInstagramGallerySection />
      <ContactCtaSection />
    </>
  );
}
