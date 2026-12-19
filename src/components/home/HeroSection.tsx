import Link from "next/link";
import Image from "next/image";

const signatureCraftPillars = [
  { title: "Designer Blouses", detail: "Bespoke saree & festive pairings", href: "/collections?category=designer-blouses" },
  { title: "Intricate Embroidery", detail: "Delicate thread & heirloom detailing", href: "/collections?category=embroidery-designs" },
  { title: "Traditional Outfits", detail: "Graceful silhouettes rooted in craft", href: "/collections?category=traditional-wear" },
  { title: "Custom Dresses", detail: "Personalised made-to-measure tailoring", href: "/custom-stitching" },
] as const;

export function HeroSection() {
  return (
    <section aria-labelledby="hero-heading" className="relative overflow-hidden border-b border-beige bg-ivory">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-8 sm:px-6 sm:py-12 lg:grid-cols-[1.05fr_.95fr] lg:items-center lg:gap-16 lg:px-8 lg:py-16">
        <div className="max-w-5xl space-y-8 animate-seyon-fade-up">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="inline-block h-px w-10 bg-wine animate-seyon-thread" />
              <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-wine">Personalised stitching services</p>
            </div>
            <h1 id="hero-heading" className="font-serif text-balance text-5xl font-normal leading-[.94] tracking-[-0.025em] text-charcoal sm:text-6xl lg:text-[5.4rem]">
              Threads That Tell <span className="italic font-medium text-wine">Your Story.</span>
            </h1>
          </div>

          <p className="max-w-2xl text-base leading-relaxed text-charcoal-muted sm:text-lg">
            Crafted for women who value quiet luxury and an unhurried fit. From saree-paired designer blouses and intricate embroidery work to custom-stitched dresses and traditional ensembles—every seam is shaped around you.
          </p>

          <div className="flex flex-col gap-3.5 pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4 animate-seyon-fade-up-delay-1">
            <Link href="/custom-stitching" className="inline-flex items-center justify-center gap-3 whitespace-nowrap bg-wine px-6 py-4 text-xs font-medium uppercase tracking-[0.2em] text-ivory transition-all duration-300 hover:-translate-y-0.5 hover:bg-wine-deep focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-wine">
              <span>Book Consultation</span><span aria-hidden="true">→</span>
            </Link>
            <Link href="/collections" className="inline-flex items-center justify-center gap-3 whitespace-nowrap border border-charcoal/30 bg-ivory-soft px-6 py-4 text-xs font-medium uppercase tracking-[0.2em] text-charcoal transition-all duration-300 hover:border-wine hover:bg-white hover:text-wine focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-wine">
              Explore Collections
            </Link>
          </div>

          <div className="border-t border-beige pt-7 animate-seyon-fade-up-delay-2">
            <p className="mb-4 text-[10px] font-medium uppercase tracking-[0.26em] text-charcoal-muted">Signature craft focus</p>
            <div className="grid grid-cols-2 items-start gap-x-6 gap-y-4 sm:grid-cols-4">
              {signatureCraftPillars.map((pillar) => (
                <Link key={pillar.title} href={pillar.href} className="group block h-full space-y-1 transition-colors">
                  <span className="block min-h-[2.75rem] font-serif text-base font-medium leading-snug text-charcoal transition-colors group-hover:text-wine sm:min-h-[2.5rem]">{pillar.title}</span>
                  <span className="block text-xs leading-relaxed text-charcoal">{pillar.detail}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>

        <div className="relative hidden min-h-[520px] lg:block animate-seyon-fade-up-delay-1">
          <div className="absolute right-0 top-0 h-[78%] w-[78%] overflow-hidden border border-gold/40 bg-beige/30 p-2">
            <Image src="/images/products/seyon-pink-gold-embroidered-blouse.jpeg" alt="SEYON pink blouse with gold embroidery" fill priority sizes="(min-width: 1024px) 38vw" className="object-cover object-center" />
          </div>
          <div className="absolute bottom-0 left-0 w-[48%] border border-gold/50 bg-ivory p-2 shadow-[0_18px_45px_-30px_rgba(55,31,40,.6)]">
            <div className="relative aspect-[4/5] overflow-hidden">
              <Image src="/images/products/seyon-turquoise-embroidered-saree.jpeg" alt="SEYON turquoise saree detail" fill sizes="18vw" className="object-cover" />
            </div>
            <p className="px-2 py-3 text-[9px] uppercase tracking-[.2em] text-gold">The detail is the signature</p>
          </div>
          <span className="absolute right-4 top-1/2 h-px w-20 bg-gold" aria-hidden="true" />
          <span className="absolute right-0 top-[49%] text-[9px] uppercase tracking-[.24em] text-gold">Sewing Lab / 01</span>
        </div>
      </div>
    </section>
  );
}
