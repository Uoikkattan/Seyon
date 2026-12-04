import type { MetadataRoute } from "next";
import { getCatalog } from "@/lib/catalog-source";
import { siteConfig } from "@/lib/site-config";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Without a configured canonical URL there is nothing truthful to list.
  const base = siteConfig.siteUrl;
  if (!base) return [];
  const staticRoutes = ["", "/collections", "/custom-stitching", "/about", "/contact"];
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
