import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/site-config";

export default function robots(): MetadataRoute.Robots {
  const sitemap = siteConfig.siteUrl ? `${siteConfig.siteUrl}/sitemap.xml` : undefined;
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/account", "/checkout", "/cart", "/login", "/register", "/forgot-password", "/reset-password", "/auth/", "/api/"],
      },
    ],
    ...(sitemap ? { sitemap } : {}),
  };
}
