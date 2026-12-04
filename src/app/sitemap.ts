import type { MetadataRoute } from "next";
import { getCatalog } from "@/lib/catalog-source";
import { POLICIES_ARE_DRAFT, policyLinks } from "@/lib/legal";
import { siteConfig } from "@/lib/site-config";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Without a configured canonical URL there is nothing truthful to list.
  const base = siteConfig.siteUrl;
  if (!base) return [];
  const staticRoutes = [
    "", "/collections", "/custom-stitching", "/about", "/contact",
    // Draft policies stay out of search engines until the owner approves them.
    ...(POLICIES_ARE_DRAFT ? [] : policyLinks.map((link) => link.href)),
  ];
  const catalog = await getCatalog();
  // Placeholder "sample" designs must never be submitted to search engines.
  const products = catalog.source === "database" ? catalog.products : [];

  return [
    ...staticRoutes.map((route) => ({
      url: `${base}${route}`,
      changeFrequency: "weekly" as const,
      priority: route === "" ? 1 : 0.8,
    })),
    ...products.map((product) => ({
      url: `${base}/products/${product.slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
  ];
}
