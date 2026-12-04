import Link from "next/link";
import type { SiteSettings } from "@/lib/site-settings-schema";

/** Owner-written promotion from Admin → Settings. Renders nothing until one is switched on. */
export function PromotionBanner({ settings }: { settings: SiteSettings }) {
  if (!settings.promoEnabled || !settings.promoTitle) return null;
  const external = settings.promoLinkHref.startsWith("https://");
  const cta = "inline-block shrink-0 bg-wine px-6 py-3 text-xs font-medium uppercase tracking-[0.2em] text-ivory transition-colors hover:bg-wine-deep";
  return (
    <section aria-labelledby="promo-heading" className="border-b border-beige bg-ivory-soft">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-8 sm:flex-row sm:items-center sm:px-6 lg:px-8">
        <div>
          <h2 id="promo-heading" className="font-serif text-2xl text-charcoal sm:text-3xl">{settings.promoTitle}</h2>
          {settings.promoText && <p className="mt-1 max-w-2xl text-sm text-charcoal-muted">{settings.promoText}</p>}
        </div>
        {settings.promoLinkHref &&
          (external ? (
            <a href={settings.promoLinkHref} target="_blank" rel="noopener noreferrer" className={cta}>
              {settings.promoLinkLabel || "Learn more"}
            </a>
          ) : (
            <Link href={settings.promoLinkHref} className={cta}>
              {settings.promoLinkLabel || "Learn more"}
            </Link>
          ))}
      </div>
    </section>
  );
}
