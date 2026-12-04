import type { Metadata } from "next";
import { ContactForm } from "@/components/forms/ContactForm";
import { buildWhatsAppUrl, siteConfig } from "@/lib/site-config";
import { getSiteSettings } from "@/lib/settings-source";

export const metadata: Metadata = {
  title: "Contact Us",
  description:
    "Connect with SEYON Threadline Designs via Instagram, configurable WhatsApp concierge, or our studio enquiry form.",
  alternates: siteConfig.siteUrl ? { canonical: "/contact" } : undefined,
  openGraph: {
    title: `Contact Us | ${siteConfig.brandName}`,
    description:
      "Connect with SEYON Threadline Designs via Instagram, configurable WhatsApp concierge, or our studio enquiry form.",
  },
};

export default async function ContactPage() {
  const settings = await getSiteSettings();
  const whatsappUrl = buildWhatsAppUrl(undefined, settings.whatsappNumber);

  return (
    <div className="bg-ivory">
      <section className="border-b border-beige bg-ivory-soft py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-wine">
            Contact SEYON
          </p>
          <h1 className="mt-3 font-serif text-4xl text-charcoal sm:text-5xl">
            Connect With Our Sewing Lab
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-charcoal-muted sm:text-base">
            Have questions about blouse silhouettes, embroidery planning, or
            custom stitching timelines? Reach us via our official channels or
            leave a note below.
          </p>
        </div>
      </section>

      <section className="py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            {/* Left Direct Channels */}
            <aside className="lg:col-span-5 space-y-5">
              {/* Instagram Card */}
              <div className="border border-beige bg-white p-6 space-y-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-wine">
                  Instagram
                </p>
                <h2 className="font-serif text-2xl text-charcoal">
                  {settings.instagramHandle}
                </h2>
                <p className="text-xs leading-relaxed text-charcoal-muted">
                  Explore recent designer blouses, embroidery details, and
                  finished silhouettes on Instagram.
                </p>
                <a
                  href={settings.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block pt-1 text-xs font-medium uppercase tracking-[0.2em] text-wine underline underline-offset-4 hover:text-wine-deep"
                >
                  Open Instagram Profile ↗
                </a>
              </div>

              {/* WhatsApp Card */}
              <div className="border border-beige bg-white p-6 space-y-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-wine">
                  WhatsApp Concierge
                </p>
                <h2 className="font-serif text-2xl text-charcoal">
                  Direct Stitching Enquiries
                </h2>
                {whatsappUrl ? (
                  <>
                    <p className="text-xs leading-relaxed text-charcoal-muted">
                      Message our Sewing Lab directly on WhatsApp for design
                      consultations and order enquiries.
                    </p>
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 bg-wine px-5 py-3 text-xs font-medium uppercase tracking-[0.2em] text-ivory hover:bg-wine-deep"
                    >
                      Chat on WhatsApp ↗
                    </a>
                  </>
                ) : (
                  <p className="text-xs leading-relaxed text-charcoal-muted">
                    WhatsApp link activates automatically once{" "}
                    <code className="bg-ivory-soft px-1 py-0.5 text-charcoal">
                      NEXT_PUBLIC_WHATSAPP_NUMBER
                    </code>{" "}
                    is configured in environment variables.
                  </p>
                )}
              </div>

              {/* Configurable Email & Address */}
              <div className="border border-beige bg-ivory-soft p-6 space-y-4">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-wine">
                    Email
                  </p>
                  {settings.contactEmail ? (
                    <a
                      href={`mailto:${settings.contactEmail}`}
                      className="mt-1 inline-block break-all text-sm text-charcoal hover:text-wine"
                    >
                      {settings.contactEmail}
                    </a>
                  ) : (
                    <p className="mt-1 text-xs text-charcoal-muted">Not published yet. Please use the form.</p>
                  )}
                  {settings.contactPhone && (
                    <p className="mt-3 text-sm text-charcoal">
                      Phone: <a href={`tel:${settings.contactPhone.replace(/[^0-9+]/g, "")}`} className="hover:text-wine">{settings.contactPhone}</a>
                    </p>
                  )}
                </div>

                <div className="border-t border-beige pt-4">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-wine">
                    Business Address
                  </p>
                  {settings.businessAddress ? (
                    <p className="mt-1 text-sm leading-relaxed text-charcoal">{settings.businessAddress}</p>
                  ) : (
                    <p className="mt-1 text-xs text-charcoal-muted">Not published yet.</p>
                  )}
                </div>
              </div>
            </aside>

            {/* Right Contact Enquiry Form */}
            <div className="lg:col-span-7">
              <ContactForm />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
