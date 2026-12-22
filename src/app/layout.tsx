import type { Metadata } from "next";
import { Suspense } from "react";
import { Cormorant_Garamond, Manrope } from "next/font/google";
import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { FloatingWhatsAppButton } from "@/components/ui/FloatingWhatsAppButton";
import { ScrollToTopButton } from "@/components/ui/ScrollToTopButton";
import { CartProvider } from "@/context/CartContext";
import { SettingsProvider } from "@/context/SettingsContext";
import { siteConfig } from "@/lib/site-config";
import { getSiteSettings } from "@/lib/settings-source";
import "./globals.css";

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-cormorant",
  display: "swap",
});

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-manrope",
  display: "swap",
});

const metadataBase = (() => {
  if (!siteConfig.siteUrl) return undefined;
  try {
    return new URL(siteConfig.siteUrl);
  } catch {
    return undefined;
  }
})();

export const metadata: Metadata = {
  metadataBase,
  title: {
    default: `${siteConfig.brandName} | ${siteConfig.tagline}`,
    template: `%s | ${siteConfig.brandName}`,
  },
  description:
    "SEYON Threadline Designs — Sewing Lab for personalised women's custom stitching, designer blouses, intricate embroidery, and traditional outfits.",
  openGraph: {
    title: `${siteConfig.brandName} — ${siteConfig.tagline}`,
    description:
      "Bespoke women's custom stitching, designer blouses, intricate embroidery work, and traditional outfits tailored to your story.",
    type: "website",
    locale: "en_IN",
    siteName: siteConfig.brandName,
    ...(metadataBase ? { url: metadataBase.toString() } : {}),
  },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const settings = await getSiteSettings();
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${cormorant.variable} ${manrope.variable} h-full`}
    >
      <body className="min-h-full flex flex-col bg-ivory text-charcoal font-sans antialiased">
        <SettingsProvider value={settings}>
        <CartProvider>
          <AnnouncementBar />
          {/* Header reads usePathname(); Suspense lets dynamic routes ([id]) prerender a shell. */}
          <Suspense fallback={<div className="h-24 border-b border-beige bg-ivory-soft" aria-hidden="true" />}>
            <Header />
          </Suspense>
          <main className="flex-1">{children}</main>
          <Footer />
          <FloatingWhatsAppButton />
          <ScrollToTopButton />
        </CartProvider>
        </SettingsProvider>
      </body>
    </html>
  );
}
