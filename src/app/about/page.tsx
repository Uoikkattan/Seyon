import type { Metadata } from "next";
import Link from "next/link";
import { EditorialVisual } from "@/components/ui/EditorialVisual";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "About Us",
  description:
    "Discover SEYON Threadline Designs — our Sewing Lab philosophy, personalised stitching services, attention to detail, and bespoke women's fashion craft.",
  alternates: siteConfig.siteUrl ? { canonical: "/about" } : undefined,
  openGraph: {
    title: `About Us | ${siteConfig.brandName}`,
    description:
      "Discover SEYON Threadline Designs — our Sewing Lab philosophy, personalised stitching services, and bespoke women's fashion craft.",
  },
};

const philosophyPillars = [
  {
    title: "Tailored Around the Wearer",
    description:
      "Every woman's posture, shoulder slope, and movement are unique. Our Sewing Lab starts with individual fit rather than forced standard sizing.",
  },
  {
    title: "Quiet Attention to Detail",
    description:
      "From breathable cotton-silk linings and neat inner seams to balanced necklines and sleeve borders, the inside of a garment matters as much as its surface.",
  },
  {
    title: "Traditional Roots, Contemporary Ease",
    description:
      "We honour classic Indian saree blouses, festive embroidery, and ethnic silhouettes while shaping proportions for modern comfort and effortless wearability.",
  },
  {
    title: "Collaborative Design Process",
    description:
      "Whether bringing a cherished saree, a sketch, or an inspiration image, you are part of the conversation from fabric layout to final fitting.",
  },
] as const;

export default function AboutPage() {
  return (
    <div className="bg-ivory">
      {/* Editorial Intro Banner */}
      <section className="border-b border-beige bg-ivory-soft py-14 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-5">
            <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-wine">
              About SEYON &mdash; {siteConfig.businessIdentity}
            </p>
            <h1 className="font-serif text-4xl leading-tight text-charcoal sm:text-5xl lg:text-6xl">
              &ldquo;{siteConfig.tagline}&rdquo;
            </h1>
            <p className="text-base leading-relaxed text-charcoal-muted sm:text-lg">
              SEYON Threadline Designs is a women&apos;s custom stitching and
              fashion design atelier dedicated to personalised tailoring,
              designer saree blouses, intricate embroidery, and bespoke outfits
              crafted with patience and precision.
            </p>
          </div>
        </div>
      </section>

      {/* Brand Story & Visual */}
      <section className="border-b border-beige py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5">
              <EditorialVisual
                alt="SEYON Sewing Lab bespoke tailoring frame"
                motif="studio"
                label="Sewing Lab Atelier"
                aspectClass="aspect-[4/5]"
                variant="beige"
              />
            </div>

            <div className="lg:col-span-7 space-y-6 lg:pl-6">
              <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-wine">
                Our Design Philosophy
              </p>
              <h2 className="font-serif text-3xl text-charcoal sm:text-4xl">
                A Sewing Lab built for clothing that truly belongs to you.
              </h2>
              <div className="space-y-4 text-sm leading-relaxed text-charcoal-muted sm:text-base">
                <p>
                  An unforgettable Indian outfit is rarely about excess—it lives
                  in the clean curve of a blouse neckline, the weight of an
                  embroidered border against silk, and the ease with which a
                  custom dress moves through a celebration.
                </p>
                <p>
                  As a dedicated Sewing Lab for personalised stitching services,
                  we focus on thoughtful pattern making, careful fabric pairing,
                  and attentive finishing across designer blouses, intricate
                  embroidery work, traditional wear, and custom-stitched women&apos;s
                  outfits.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Craft Pillars */}
      <section className="border-b border-beige bg-ivory-soft py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl space-y-3">
            <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-wine">
              Craft &amp; Values
            </p>
            <h2 className="font-serif text-3xl text-charcoal sm:text-4xl">
              How Every Garment Is Approached
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
            {philosophyPillars.map((pillar, idx) => (
              <div
                key={pillar.title}
                className="border border-beige bg-white p-7 space-y-3"
              >
                <span className="font-serif text-2xl italic text-wine">
                  0{idx + 1}
                </span>
                <h3 className="font-serif text-2xl text-charcoal">
                  {pillar.title}
                </h3>
                <p className="text-sm leading-relaxed text-charcoal-muted">
                  {pillar.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Personalised Stitching Services CTA */}
      <section className="bg-wine text-ivory py-16 sm:py-20">
        <div className="mx-auto max-w-5xl px-4 text-center sm:px-6 lg:px-8 space-y-6">
          <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-beige">
            Personalised Stitching Services
          </p>
          <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl">
            From saree blouses to custom-draped dresses, tailored to your fit.
          </h2>
          <p className="mx-auto max-w-2xl text-sm leading-relaxed text-beige/85 sm:text-base">
            Explore our sample design references or submit a custom stitching
            brief with your fabric inspiration and preferred delivery timeline.
          </p>
          <div className="flex flex-col items-center justify-center gap-4 pt-2 sm:flex-row">
            <Link
              href="/custom-stitching"
              className="inline-flex items-center justify-center bg-ivory px-7 py-3.5 text-xs font-medium uppercase tracking-[0.22em] text-wine transition-colors hover:bg-beige"
            >
              Request Custom Stitching
            </Link>
            <Link
              href="/collections"
              className="inline-flex items-center justify-center border border-beige/40 px-7 py-3.5 text-xs font-medium uppercase tracking-[0.22em] text-ivory transition-colors hover:bg-white/10"
            >
              Explore Collections
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
