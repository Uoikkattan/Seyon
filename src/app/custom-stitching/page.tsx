import type { Metadata } from "next";
import { CustomStitchingForm } from "@/components/forms/CustomStitchingForm";
import { siteConfig } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Custom Stitching",
  description:
    "Submit a personalised custom stitching request to SEYON Threadline Designs Sewing Lab for designer blouses, embroidery, traditional wear, or bespoke outfits.",
  alternates: siteConfig.siteUrl ? { canonical: "/custom-stitching" } : undefined,
  openGraph: {
    title: `Custom Stitching | ${siteConfig.brandName}`,
    description:
      "Submit a personalised custom stitching request to SEYON Threadline Designs Sewing Lab for designer blouses, embroidery, traditional wear, or bespoke outfits.",
  },
};

const stitchingSteps = [
  {
    step: "01",
    title: "Share Your Inspiration",
    detail:
      "Describe your saree pairing, neckline preference, or outfit silhouette and optionally attach a reference photo.",
  },
  {
    step: "02",
    title: "Measurement & Fabric Review",
    detail:
      "Our Sewing Lab confirms your measurements, fabric yardage, embroidery placement, and delivery timeline.",
  },
  {
    step: "03",
    title: "Personalised Tailoring",
    detail:
      "Each seam, lining, and finish is crafted individually to balance poise and all-day comfort.",
  },
] as const;

export default function CustomStitchingPage() {
  return (
    <div className="bg-ivory">
      <section className="border-b border-beige bg-ivory-soft py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-wine">
            {siteConfig.businessIdentity}
          </p>
          <h1 className="mt-3 font-serif text-4xl text-charcoal sm:text-5xl">
            Discover Custom Stitching
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-charcoal-muted sm:text-base">
            Commission a saree-paired designer blouse, intricate embroidery
            work, or a made-to-measure dress shaped around your measurements and
            event calendar.
          </p>
        </div>
      </section>

      <section className="py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            {/* Left Process Guide */}
            <aside className="lg:col-span-4 space-y-6">
              <div className="border border-beige bg-ivory-soft p-6 space-y-5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-wine">
                  How Sewing Lab Works
                </p>
                <div className="space-y-5">
                  {stitchingSteps.map((item) => (
                    <div key={item.step} className="space-y-1">
                      <p className="font-serif text-xl text-charcoal">
                        <span className="italic text-wine mr-2">
                          {item.step}.
                        </span>
                        {item.title}
                      </p>
                      <p className="text-xs leading-relaxed text-charcoal-muted">
                        {item.detail}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border border-beige bg-white p-6 space-y-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-wine">
                  WhatsApp Support
                </p>
                <p className="text-xs leading-relaxed text-charcoal-muted">
                  Prefer discussing measurements directly? Use the WhatsApp
                  button inside the form or the floating concierge button once
                  configured.
                </p>
              </div>
            </aside>

            {/* Right Custom Stitching Form */}
            <div className="lg:col-span-8">
              <CustomStitchingForm />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
