import Link from "next/link";
import { siteConfig } from "@/lib/site-config";
import { getSiteSettings } from "@/lib/settings-source";

const signatureCraftPillars = [
  {
    title: "Designer Blouses",
    detail: "Bespoke saree & festive pairings",
    href: "/collections?category=designer-blouses",
  },
  {
    title: "Intricate Embroidery",
    detail: "Delicate thread & heirloom detailing",
    href: "/collections?category=embroidery-designs",
  },
  {
    title: "Traditional Outfits",
    detail: "Graceful silhouettes rooted in craft",
    href: "/collections?category=traditional-wear",
  },
  {
    title: "Custom Dresses",
    detail: "Personalised Sewing Lab tailoring",
    href: "/custom-stitching",
  },
] as const;

export async function HeroSection() {
  const settings = await getSiteSettings();
  return (
    <section
      aria-labelledby="hero-heading"
      className="relative overflow-hidden bg-ivory border-b border-beige"
    >
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8 lg:py-14">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-12">
          {/* Editorial Copy Column */}
          <div className="lg:col-span-6 space-y-8 animate-seyon-fade-up">
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <span className="inline-block h-px w-10 bg-wine animate-seyon-thread" />
                <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-wine">
                  {siteConfig.businessIdentity}
                </p>
              </div>

              <h1
                id="hero-heading"
                className="font-serif text-5xl font-normal leading-[1.04] tracking-[-0.015em] text-charcoal sm:text-6xl lg:text-[4.35rem]"
              >
                Threads That Tell{" "}
                <span className="italic font-medium text-wine">
                  Your Story.
                </span>
              </h1>
            </div>

            <p className="max-w-xl text-base leading-relaxed text-charcoal-muted sm:text-lg">
              Crafted in our Sewing Lab for women who value quiet luxury and an
              unhurried fit. From saree-paired designer blouses and intricate
              embroidery work to custom-stitched dresses and traditional
              ensembles—every seam is shaped around you.
            </p>

            {/* Primary & Secondary CTAs */}
            <div className="flex flex-col gap-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4 pt-1 animate-seyon-fade-up-delay-1">
              <Link
                href="/collections"
                className="inline-flex items-center justify-center gap-3 whitespace-nowrap bg-wine px-6 py-4 text-xs font-medium uppercase tracking-[0.2em] text-ivory transition-all duration-300 hover:bg-wine-deep hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-wine"
              >
                <span>Explore Collections</span>
                <span aria-hidden="true">→</span>
              </Link>

              <Link
                href="/custom-stitching"
                className="inline-flex items-center justify-center gap-3 whitespace-nowrap border border-charcoal/30 bg-ivory-soft px-6 py-4 text-xs font-medium uppercase tracking-[0.2em] text-charcoal transition-all duration-300 hover:border-wine hover:bg-white hover:text-wine focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-wine"
              >
                <span>Discover Custom Stitching</span>
              </Link>
            </div>

            {/* Observed Craft Categories Strip */}
            <div className="border-t border-beige pt-7 animate-seyon-fade-up-delay-2">
              <p className="text-[10px] font-medium uppercase tracking-[0.26em] text-charcoal-muted mb-4">
                Signature Sewing Lab Focus
              </p>
              <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
                {signatureCraftPillars.map((pillar) => (
                  <Link
                    key={pillar.title}
                    href={pillar.href}
                    className="group block space-y-1 transition-colors"
                  >
                    <span className="block font-serif text-base font-medium text-charcoal group-hover:text-wine transition-colors">
                      {pillar.title}
                    </span>
                    <span className="block text-[11px] leading-snug text-charcoal-muted">
                      {pillar.detail}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          </div>

          {/* Editorial Lookbook Frame Column (Replaceable Placeholder Composition) */}
          <div className="lg:col-span-6 animate-seyon-fade-up-delay-1">
            <div className="relative mx-auto max-w-lg lg:ml-auto lg:mr-0">
              {/* Decorative offset architectural frame */}
              <div
                aria-hidden="true"
                className="absolute -inset-3 sm:-inset-4 border border-beige-muted/80 pointer-events-none"
              />

              {/* Main Arch Lookbook Frame */}
              <div className="relative overflow-hidden border border-beige bg-ivory-soft p-5 sm:p-6">
                <div className="relative aspect-[4/4.2] w-full overflow-hidden rounded-t-[13rem] border border-beige-muted/70 bg-beige/45 bg-couture-weave flex flex-col items-center justify-between px-6 py-8 text-center">
                  {/* Top atelier tag */}
                  <span className="inline-flex items-center gap-2 border border-wine/20 bg-ivory/90 px-3.5 py-1 text-[10px] font-medium uppercase tracking-[0.24em] text-wine">
                    <span className="h-1.5 w-1.5 rounded-full bg-wine" />
                    Editorial Lookbook Placeholder
                  </span>

                  {/* Bespoke Couture Line-Art Motif (Non-product illustration) */}
                  <div className="my-auto flex flex-col items-center space-y-5 px-4">
                    <svg
                      viewBox="0 0 180 210"
                      fill="none"
                      aria-hidden="true"
                      className="h-44 w-36 sm:h-52 sm:w-44 text-wine/80"
                    >
                      {/* Delicate botanical & threadwork arch motif */}
                      <path
                        d="M90 16C52 16 26 48 26 92V192H154V92C154 48 128 16 90 16Z"
                        stroke="currentColor"
                        strokeWidth="1"
                        strokeOpacity="0.4"
                      />
                      <path
                        d="M90 28C59 28 38 55 38 92V180H142V92C142 55 121 28 90 28Z"
                        stroke="currentColor"
                        strokeWidth="0.75"
                        strokeDasharray="3 4"
                        strokeOpacity="0.55"
                      />
                      {/* Flowing silk pallu / bodice silhouette lines */}
                      <path
                        d="M66 64C76 74 84 79 90 79C96 79 104 74 114 64"
                        stroke="currentColor"
                        strokeWidth="1.25"
                        strokeLinecap="round"
                      />
                      <path
                        d="M62 66C57 96 68 128 90 156C112 128 123 96 118 66"
                        stroke="currentColor"
                        strokeWidth="1.1"
                        strokeLinecap="round"
                      />
                      <path
                        d="M72 88C84 102 98 118 116 144"
                        stroke="currentColor"
                        strokeWidth="0.9"
                        strokeOpacity="0.7"
                        strokeLinecap="round"
                      />
                      {/* Embroidery stitch star points */}
                      <circle cx="90" cy="52" r="2.2" fill="currentColor" />
                      <circle cx="90" cy="112" r="1.6" fill="currentColor" fillOpacity="0.7" />
                      <path
                        d="M90 105V119M83 112H97"
                        stroke="currentColor"
                        strokeWidth="0.9"
                        strokeOpacity="0.7"
                      />
                    </svg>

                    <div className="space-y-2 max-w-xs">
                      <p className="font-serif text-2xl text-charcoal">
                        Personalised Couture &amp; Craft
                      </p>
                      <p className="text-xs leading-relaxed text-charcoal-muted">
                        Replaceable lookbook frame reserved for genuine SEYON
                        studio &amp; customer outfit photography.
                      </p>
                    </div>
                  </div>

                  {/* Bottom Instagram reference */}
                  <a
                    href={settings.instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[10px] font-medium uppercase tracking-[0.24em] text-charcoal/80 hover:text-wine transition-colors"
                  >
                    Showcase on {settings.instagramHandle} →
                  </a>
                </div>

                {/* Floating Atelier Note Card */}
                <div className="mt-5 flex flex-col gap-3 border-t border-beige pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-wine">
                      Personalised Stitching
                    </p>
                    <p className="font-serif text-lg text-charcoal">
                      Made-to-measure blouses, saree pairings &amp; silhouettes
                    </p>
                  </div>
                  <Link
                    href="/custom-stitching"
                    className="shrink-0 text-[11px] font-medium uppercase tracking-[0.18em] text-wine underline underline-offset-4 hover:text-wine-deep"
                  >
                    Book Consultation
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
