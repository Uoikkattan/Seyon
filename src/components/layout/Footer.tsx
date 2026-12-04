import Link from "next/link";
import { SeyonLogo } from "@/components/brand/SeyonLogo";
import {
  buildWhatsAppUrl,
  navigationLinks,
  observedCategories,
  siteConfig,
} from "@/lib/site-config";

export function Footer() {
  const whatsappUrl = buildWhatsAppUrl();

  return (
    <footer className="border-t border-beige bg-charcoal text-ivory">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <div className="grid grid-cols-1 gap-12 md:grid-cols-2 lg:grid-cols-12 lg:gap-10">
          {/* Brand Column */}
          <div className="lg:col-span-4 space-y-5">
            <SeyonLogo variant="light" size="md" href="/" />
            <p className="font-serif italic text-xl text-beige">
              &ldquo;{siteConfig.tagline}&rdquo;
            </p>
            <p className="max-w-sm text-sm leading-relaxed text-ivory/75">
              {siteConfig.businessIdentity}. Thoughtfully crafted designer blouses,
              intricate embroidery, traditional women&apos;s wear, and bespoke custom
              outfits tailored for your silhouette.
            </p>
            <div className="pt-1">
              <a
                href={siteConfig.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2.5 border border-beige/25 px-4 py-2 text-xs uppercase tracking-[0.18em] text-beige transition-colors hover:border-beige hover:bg-white/5 hover:text-white"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                  className="h-4 w-4"
                >
                  <rect
                    x="3.5"
                    y="3.5"
                    width="17"
                    height="17"
                    rx="4.5"
                    stroke="currentColor"
                    strokeWidth="1.4"
                  />
                  <circle
                    cx="12"
                    cy="12"
                    r="3.8"
                    stroke="currentColor"
                    strokeWidth="1.4"
                  />
                  <circle cx="17.2" cy="6.8" r="0.9" fill="currentColor" />
                </svg>
                <span>{siteConfig.instagramHandle}</span>
              </a>
            </div>
          </div>

          {/* Navigation Column */}
          <div className="lg:col-span-2 space-y-4">
            <h2 className="text-[11px] font-medium uppercase tracking-[0.24em] text-beige">
              Explore
            </h2>
            <ul className="space-y-2.5 text-sm text-ivory/80">
              {navigationLinks.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="transition-colors hover:text-beige"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Craft Categories Column */}
          <div className="lg:col-span-3 space-y-4">
            <h2 className="text-[11px] font-medium uppercase tracking-[0.24em] text-beige">
              Signature Craft
            </h2>
            <ul className="space-y-2.5 text-sm text-ivory/80">
              {observedCategories.map((cat) => (
                <li key={cat.href}>
                  <Link
                    href={cat.href}
                    className="transition-colors hover:text-beige"
                  >
                    {cat.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Studio & Direct Enquiries Column */}
          <div className="lg:col-span-3 space-y-4">
            <h2 className="text-[11px] font-medium uppercase tracking-[0.24em] text-beige">
              Sewing Lab Enquiries
            </h2>
            <div className="space-y-3 text-sm text-ivory/80">
              <div>
                <p className="text-[10px] uppercase tracking-[0.2em] text-beige/70">
                  WhatsApp Concierge
                </p>
                {whatsappUrl ? (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-block text-ivory underline decoration-beige/40 underline-offset-4 transition-colors hover:text-beige"
                  >
                    Message Sewing Lab on WhatsApp →
                  </a>
                ) : (
                  <p className="mt-1 text-xs text-ivory/60">
                    Configurable via studio WhatsApp number
                  </p>
                )}
              </div>

              {siteConfig.contactEmail && (
                <div>
                  <p className="text-[10px] uppercase tracking-[0.2em] text-beige/70">
                    Email
                  </p>
                  <a
                    href={`mailto:${siteConfig.contactEmail}`}
                    className="mt-1 inline-block text-ivory hover:text-beige transition-colors"
                  >
                    {siteConfig.contactEmail}
                  </a>
                </div>
              )}

              {siteConfig.businessAddress && (
                <div>
                  <p className="text-[10px] uppercase tracking-[0.2em] text-beige/70">
                    Studio
                  </p>
                  <p className="mt-1 text-ivory/80 leading-relaxed">
                    {siteConfig.businessAddress}
                  </p>
                </div>
              )}

              <div className="pt-2">
                <Link
                  href="/custom-stitching"
                  className="inline-flex items-center gap-2 border border-wine bg-wine px-4 py-2.5 text-[11px] font-medium uppercase tracking-[0.2em] text-ivory transition-colors hover:bg-wine-deep"
                >
                  <span>Request Custom Stitch</span>
                  <span aria-hidden="true">→</span>
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Hairline Bar */}
        <div className="mt-14 flex flex-col items-start justify-between gap-4 border-t border-ivory/10 pt-8 text-xs text-ivory/60 sm:flex-row sm:items-center">
          <p>
            &copy; 2026 {siteConfig.brandName}. All rights reserved.
          </p>
          <p className="tracking-[0.16em] uppercase text-[10px] text-beige/75">
            Bespoke Indian Women&apos;s Couture &bull; Sewing Lab
          </p>
        </div>
      </div>
    </footer>
  );
}
