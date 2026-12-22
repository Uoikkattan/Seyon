import Link from "next/link";
import { ProductCard } from "@/components/catalog/ProductCard";
import { EditorialVisual } from "@/components/ui/EditorialVisual";
import type { CatalogCategory, CatalogProduct } from "@/data/catalog";
import { buildWhatsAppUrl, siteConfig } from "@/lib/site-config";
import { getSiteSettings } from "@/lib/settings-source";
import { getInstagramFeed } from "@/lib/instagram-feed";
import { InstagramFeed } from "@/components/home/InstagramFeed";

const collectionPhotography: Record<string, string> = {
  "designer-blouses": "/images/products/seyon-pink-gold-embroidered-blouse.jpeg",
  "embroidery-designs": "/images/products/seyon-turquoise-embroidered-saree.jpeg",
  "traditional-wear": "/images/products/seyon-purple-dash-kurta.jpeg",
  "custom-outfits": "/images/products/seyon-black-red-bow-dress.jpeg",
};

const whyChoosePillars = [
  {
    number: "01",
    title: "Personalised Sewing Lab Fit",
    description:
      "Every garment is patterned around individual measurements and posture rather than generic off-the-rack blocks.",
  },
  {
    number: "02",
    title: "Intricate Embroidery & Finish",
    description:
      "From delicate sleeve borders to back-panel motifs, embellishment placement is balanced carefully to your fabric.",
  },
  {
    number: "03",
    title: "Saree & Outfit Harmony",
    description:
      "Blouses and silhouettes are planned alongside your saree pallu, weave texture, and occasion lighting.",
  },
  {
    number: "04",
    title: "Calm, Guided Consultations",
    description:
      "Share reference inspirations, discuss neckline comfort, and refine every detail directly with our tailoring team.",
  },
] as const;

const customerShowcaseSlots = [
  {
    id: "cust-01",
    title: "Saree Blouse Fitting",
    note: "Reserved for verified SEYON client photography",
    motif: "blouse" as const,
  },
  {
    id: "cust-02",
    title: "Custom Festive Drape",
    note: "Reserved for verified SEYON client photography",
    motif: "traditional" as const,
  },
  {
    id: "cust-03",
    title: "Hand-Finished Embroidery",
    note: "Reserved for verified SEYON client photography",
    motif: "embroidery" as const,
  },
  {
    id: "cust-04",
    title: "Bespoke Dress Silhouette",
    note: "Reserved for verified SEYON client photography",
    motif: "custom" as const,
  },
] as const;

export function BrandIntroductionSection() {
  return (
    <section
      aria-labelledby="brand-intro-heading"
      className="border-b border-beige bg-ivory-soft py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-5 space-y-4">
            <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-wine">
              01 &mdash; Brand Introduction
            </p>
            <h2
              id="brand-intro-heading"
              className="font-serif text-3xl leading-tight text-charcoal sm:text-4xl lg:text-[2.65rem]"
            >
              Where careful tailoring meets personal expression.
            </h2>
          </div>

          <div className="lg:col-span-7 space-y-5 lg:border-l lg:border-beige lg:pl-12">
            <p className="text-base leading-relaxed text-charcoal-muted sm:text-lg">
              <strong className="font-medium text-charcoal">
                {siteConfig.brandName}
              </strong>{" "}
              is a women&apos;s custom stitching and fashion design Sewing Lab
              built around unhurried craftsmanship. Rather than mass-produced
              sizing, each blouse, embroidered panel, traditional outfit, and
              custom dress is shaped thoughtfully to feel effortless when worn.
            </p>
            <div className="flex flex-wrap items-center gap-6 pt-1">
              <Link
                href="/about"
                className="text-xs font-medium uppercase tracking-[0.2em] text-wine underline underline-offset-4 transition-colors hover:text-wine-deep"
              >
                Read Our Story &amp; Philosophy →
              </Link>
              <Link
                href="/custom-stitching"
                className="text-xs font-medium uppercase tracking-[0.2em] text-charcoal transition-colors hover:text-wine"
              >
                Start a Custom Request
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function StyleStudioPromoSection() {
  return (
    <section aria-labelledby="style-studio-promo-heading" className="border-b border-beige bg-wine text-ivory">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_auto] lg:items-end lg:px-8 lg:py-20">
        <div className="max-w-2xl space-y-4">
          <p className="text-[10px] font-medium uppercase tracking-[0.28em] text-beige">A personal edit / SEYON Style Studio</p>
          <h2 id="style-studio-promo-heading" className="font-serif text-4xl leading-tight sm:text-6xl">A style that speaks you.</h2>
          <p className="max-w-lg text-sm leading-relaxed text-ivory/70 sm:text-base">Explore your preferences and discover a SEYON look that feels personal, then bring your direction to the Sewing Lab.</p>
        </div>
        <Link href="/style-studio" className="inline-flex w-fit items-center border border-beige/70 px-6 py-3 text-xs font-medium uppercase tracking-[0.2em] text-ivory transition-colors hover:bg-ivory hover:text-wine">Enter Style Studio →</Link>
      </div>
    </section>
  );
}

export function FeaturedCollectionsSection({
  catalogCategories,
}: {
  catalogCategories: CatalogCategory[];
}) {
  return (
    <section
      aria-labelledby="featured-collections-heading"
      className="border-b border-beige bg-ivory py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="space-y-3">
            <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-wine">
              Explore SEYON
            </p>
            <h2
              id="featured-collections-heading"
              className="font-serif text-3xl text-charcoal sm:text-4xl"
            >
              Discover the collection
            </h2>
          </div>

          <Link
            href="/collections"
            className="text-xs font-medium uppercase tracking-[0.2em] text-wine underline underline-offset-4 hover:text-wine-deep"
          >
            View All Collections →
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-2 border-y border-beige sm:grid-cols-4">
          {catalogCategories.map((category, index) => (
            <Link key={`index-${category.id}`} href={`/collections?category=${category.slug}`} className="group border-r border-beige px-3 py-4 last:border-r-0 sm:px-5">
              <span className="text-[10px] tracking-[0.2em] text-gold">0{index + 1}</span>
              <span className="mt-2 block font-serif text-lg text-charcoal transition-colors group-hover:text-wine">{category.name}</span>
            </Link>
          ))}
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {catalogCategories.map((category, index) => (
            <Link
              key={category.id}
              href={`/collections?category=${category.slug}`}
              style={{ animationDelay: `${index * 100}ms` }}
              className="animate-seyon-fade-up group flex flex-col border border-beige bg-white transition-all duration-500 hover:-translate-y-1 hover:border-wine/45"
            >
              <EditorialVisual
                src={collectionPhotography[category.slug]}
                alt={`${category.name} collection reference photograph`}
                motif={category.motif}
                aspectClass="aspect-[4/5]"
                variant="beige"
              />
              <div className="flex flex-1 flex-col justify-between gap-3 p-5">
                <div className="space-y-1.5">
                  <h3 className="font-serif text-2xl text-charcoal transition-colors group-hover:text-wine">
                    {category.name}
                  </h3>
                  <p className="text-xs leading-relaxed text-charcoal-muted">
                    {category.tagline}
                  </p>
                </div>
                <span className="pt-2 text-[10px] font-medium uppercase tracking-[0.22em] text-wine">
                  Explore Category →
                </span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

export function LatestDesignsSection({
  sampleProducts,
  isSample,
}: {
  sampleProducts: CatalogProduct[];
  isSample: boolean;
}) {
  const latestFlagged = sampleProducts.filter((p) => p.isLatest);
  const latestProducts = (latestFlagged.length ? latestFlagged : sampleProducts).slice(0, 4);

  return (
    <section
      aria-labelledby="latest-designs-heading"
      className="border-b border-beige bg-ivory-soft py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="space-y-3">
            <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-wine">
              New arrivals
            </p>
            <h2
              id="latest-designs-heading"
              className="font-serif text-3xl text-charcoal sm:text-4xl"
            >
              {isSample ? "Recent studio silhouettes" : "Fresh from the Sewing Lab"}
            </h2>
            {isSample && (
              <p className="max-w-2xl text-sm text-charcoal-muted">
                Sample reference designs illustrating our catalogue layout. Real
                SEYON photographs and confirmed pricing will replace sample items
                directly through the studio catalogue.
              </p>
            )}
          </div>

          <Link
            href="/collections"
            className="shrink-0 text-xs font-medium uppercase tracking-[0.2em] text-wine underline underline-offset-4 hover:text-wine-deep"
          >
            Browse Full Catalogue →
          </Link>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {latestProducts.map((product, index) => (
            <div key={product.id} style={{ animationDelay: `${index * 100}ms` }} className="animate-seyon-fade-up">
              <ProductCard product={product} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function PopularCategoriesSection({
  catalogCategories,
  sampleProducts,
  isSample,
}: {
  catalogCategories: CatalogCategory[];
  sampleProducts: CatalogProduct[];
  isSample: boolean;
}) {
  return (
    <section
      aria-labelledby="popular-categories-heading"
      className="border-b border-beige bg-ivory py-14 sm:py-16"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-wine">
              04 &mdash; Popular Categories
            </p>
            <h2
              id="popular-categories-heading"
              className="mt-2 font-serif text-3xl text-charcoal"
            >
              Crafted Across Four Signatures
            </h2>
          </div>
          <p className="text-xs uppercase tracking-[0.18em] text-charcoal-muted">
            Select a category to filter
          </p>
        </div>

        <div className="grid grid-cols-1 divide-y divide-beige border border-beige bg-white md:grid-cols-2 md:divide-y-0 md:divide-x lg:grid-cols-4">
          {catalogCategories.map((cat, idx) => {
            const count = sampleProducts.filter(
              (p) => p.categorySlug === cat.slug
            ).length;
            return (
              <Link
                key={cat.id}
                href={`/collections?category=${cat.slug}`}
                className="group flex flex-col justify-between gap-4 p-6 transition-colors hover:bg-ivory-soft"
              >
                <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-[0.22em] text-charcoal-muted">
                  <span>0{idx + 1}</span>
                  <span>{count} {isSample ? "Sample Studies" : count === 1 ? "Design" : "Designs"}</span>
                </div>
                <div className="space-y-2">
                  <h3 className="font-serif text-2xl text-charcoal group-hover:text-wine transition-colors">
                    {cat.name}
                  </h3>
                  <p className="text-xs leading-relaxed text-charcoal-muted">
                    {cat.description}
                  </p>
                </div>
                <span className="text-[11px] font-medium uppercase tracking-[0.2em] text-wine">
                  View Designs →
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function FeaturedProductGallerySection({
  sampleProducts,
  isSample,
}: {
  sampleProducts: CatalogProduct[];
  isSample: boolean;
}) {
  const featuredFlagged = sampleProducts.filter((p) => p.isFeatured);
  const featured = (featuredFlagged.length ? featuredFlagged : sampleProducts).slice(0, 3);

  return (
    <section
      aria-labelledby="featured-gallery-heading"
      className="border-b border-beige bg-ivory-soft py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl space-y-3">
          <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-wine">
            05 &mdash; Featured Product Gallery
          </p>
          <h2
            id="featured-gallery-heading"
            className="font-serif text-3xl text-charcoal sm:text-4xl"
          >
            Editorial Silhouette Highlights
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {featured[0] && (
            <Link
              href={`/products/${featured[0].slug}`}
              className="group lg:col-span-6 flex flex-col border border-beige bg-white overflow-hidden"
            >
              <EditorialVisual
                src={featured[0].images[0]?.url}
                alt={featured[0].name}
                motif={featured[0].images[0]?.motif || "blouse"}
                label={isSample ? "Featured Spotlight (Sample)" : "Featured Spotlight"}
                aspectClass="aspect-[4/4.2]"
                variant="ivory"
              />
              <div className="flex items-center justify-between gap-4 border-t border-beige p-6">
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-wine">
                    {featured[0].categoryName}
                  </p>
                  <h3 className="mt-1 font-sans text-xl font-semibold tracking-[-0.02em] text-charcoal group-hover:text-wine transition-colors sm:text-2xl">
                    {featured[0].name}
                  </h3>
                </div>
                <span className="shrink-0 text-xs font-medium uppercase tracking-[0.18em] text-wine">
                  Inspect →
                </span>
              </div>
            </Link>
          )}

          <div className="lg:col-span-6 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-1">
            {featured.slice(1).map((product) => (
              <Link
                key={product.id}
                href={`/products/${product.slug}`}
                className="group grid grid-cols-1 border border-beige bg-white sm:grid-cols-12 overflow-hidden"
              >
                <div className="sm:col-span-5">
                  <EditorialVisual
                    src={product.images[0]?.url}
                    alt={product.name}
                    motif={product.images[0]?.motif || "embroidery"}
                    label={isSample ? "Sample" : "SEYON"}
                    aspectClass="aspect-[4/4.3] h-full"
                    variant="beige"
                  />
                </div>
                <div className="sm:col-span-7 flex flex-col justify-between gap-4 p-6">
                  <div className="space-y-2">
                    <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-wine">
                      {product.categoryName}
                    </p>
                    <h3 className="font-sans text-xl font-semibold tracking-[-0.02em] text-charcoal group-hover:text-wine transition-colors sm:text-2xl">
                      {product.name}
                    </h3>
                    <p className="text-xs leading-relaxed text-charcoal-muted">
                      {product.shortDescription}
                    </p>
                  </div>
                  <span className="text-[11px] font-medium uppercase tracking-[0.2em] text-wine">
                    View Details →
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export function AboutAndWhyChooseSection() {
  return (
    <section
      aria-labelledby="about-seyon-heading"
      className="border-b border-beige bg-ivory py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-16">
        {/* About SEYON */}
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-5">
            <EditorialVisual
              alt="SEYON Sewing Lab craftsmanship frame"
              motif="studio"
              label="SEYON Sewing Lab"
              aspectClass="aspect-[4/4.5]"
              variant="ivory"
            />
          </div>
          <div className="lg:col-span-7 space-y-6 lg:pl-6">
            <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-wine">
              06 &mdash; About SEYON
            </p>
            <h2
              id="about-seyon-heading"
              className="font-serif text-3xl leading-tight text-charcoal sm:text-4xl lg:text-[2.7rem]"
            >
              Personalised stitching rooted in Indian craft and modern poise.
            </h2>
            <p className="text-base leading-relaxed text-charcoal-muted">
              At SEYON Threadline Designs, every garment begins with listening—to
              your fabric, the drape of your saree, and the occasion you are
              dressing for. Our Sewing Lab bridges traditional Indian tailoring
              sensibilities with clean, contemporary lines.
            </p>
            <div className="flex flex-wrap gap-4 pt-1">
              <Link
                href="/about"
                className="inline-flex items-center bg-charcoal px-6 py-3.5 text-xs font-medium uppercase tracking-[0.2em] text-ivory transition-colors hover:bg-wine"
              >
                Explore About SEYON
              </Link>
              <Link
                href="/collections"
                className="inline-flex items-center border border-beige-muted bg-white px-6 py-3.5 text-xs font-medium uppercase tracking-[0.2em] text-charcoal transition-colors hover:border-wine hover:text-wine"
              >
                View Silhouettes
              </Link>
            </div>
          </div>
        </div>

        {/* Why Choose SEYON */}
        <div className="border-t border-beige pt-14">
          <div className="mb-10 space-y-2">
            <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-wine">
              07 &mdash; Why Choose SEYON
            </p>
            <h3 className="font-serif text-3xl text-charcoal">
              The Sewing Lab Standard
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {whyChoosePillars.map((pillar) => (
              <div
                key={pillar.number}
                className="border border-beige bg-ivory-soft p-6 space-y-3"
              >
                <span className="font-serif text-2xl italic text-wine">
                  {pillar.number}
                </span>
                <h4 className="font-serif text-xl text-charcoal">
                  {pillar.title}
                </h4>
                <p className="text-xs leading-relaxed text-charcoal-muted">
                  {pillar.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export function CustomStitchingPromoSection() {
  return (
    <section
      aria-labelledby="custom-stitching-promo-heading"
      className="bg-wine text-ivory py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-6">
            <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-beige">
              08 &mdash; Bespoke Sewing Lab Service
            </p>
            <h2
              id="custom-stitching-promo-heading"
              className="font-serif text-4xl leading-tight text-ivory sm:text-5xl"
            >
              Have a saree, fabric, or dream silhouette in mind?
            </h2>
            <p className="max-w-2xl text-sm leading-relaxed text-beige/85 sm:text-base">
              Share your inspiration photo, preferred neckline or embroidery
              notes, measurements, and target event date. Our Sewing Lab shapes
              custom blouses, traditional ensembles, and made-to-measure dresses
              tailored uniquely to you.
            </p>
            <div className="flex flex-wrap gap-4 pt-2">
              <Link
                href="/custom-stitching"
                className="inline-flex items-center gap-2 bg-ivory px-7 py-4 text-xs font-medium uppercase tracking-[0.22em] text-wine transition-colors hover:bg-beige"
              >
                <span>Submit Custom Stitching Request</span>
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="border border-beige/25 bg-wine-deep/60 p-7 space-y-4">
              <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-beige">
                What You Can Customise
              </p>
              <ul className="space-y-3 text-sm text-ivory/90">
                <li className="flex items-start gap-3">
                  <span className="text-beige">01.</span>
                  <span>Saree-paired designer blouses &amp; bridal sleeve detail</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-beige">02.</span>
                  <span>Custom-stitched dresses &amp; saree-to-gown conversions</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-beige">03.</span>
                  <span>Intricate embroidery motif &amp; colour-palette planning</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-beige">04.</span>
                  <span>Personalised measurements &amp; comfort adjustments</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export async function CustomerAndInstagramGallerySection() {
  const settings = await getSiteSettings();
  const instagram = await getInstagramFeed();
  return (
    <section
      aria-labelledby="community-gallery-heading"
      className="border-b border-beige bg-ivory py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-16">
        {/* Customer Gallery */}
        <div>
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="space-y-2">
              <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-wine">
                09 &mdash; Customer Gallery
              </p>
              <h2
                id="community-gallery-heading"
                className="font-serif text-3xl text-charcoal sm:text-4xl"
              >
                Finished Client Silhouettes
              </h2>
            </div>
            <p className="text-xs text-charcoal-muted">
              Genuine client photographs and testimonials will appear here once
              supplied.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {customerShowcaseSlots.map((slot) => (
              <div
                key={slot.id}
                className="group border border-beige bg-white p-3 space-y-3"
              >
                <EditorialVisual
                  alt={slot.title}
                  motif={slot.motif}
                  label="Client Gallery Slot"
                  aspectClass="aspect-[4/5]"
                  variant="ivory"
                />
                <div className="px-1 pb-1">
                  <p className="font-serif text-lg text-charcoal">{slot.title}</p>
                  <p className="text-[11px] text-charcoal-muted">{slot.note}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Instagram Showcase */}
        <div className="border-t border-beige pt-14">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="space-y-2">
              <p className="text-[11px] font-medium uppercase tracking-[0.26em] text-wine">
                10 &mdash; On Instagram
              </p>
              <h3 className="font-serif text-3xl text-charcoal">
                Follow {settings.instagramHandle}
              </h3>
            </div>
            <a
              href={settings.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 border border-wine px-5 py-2.5 text-xs font-medium uppercase tracking-[0.2em] text-wine transition-colors hover:bg-wine hover:text-ivory"
            >
              <span>Visit Instagram Profile</span>
              <span aria-hidden="true">↗</span>
            </a>
          </div>

          <div className="mt-8">
            <InstagramFeed initial={instagram} />
          </div>
        </div>
      </div>
    </section>
  );
}

export async function ContactCtaSection() {
  const settings = await getSiteSettings();
  const whatsappUrl = buildWhatsAppUrl(undefined, settings.whatsappNumber);

  return (
    <section
      aria-labelledby="contact-cta-heading"
      className="bg-ivory-soft py-16 sm:py-20"
    >
      <div className="mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8 space-y-6">
        <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-wine">
          11 &mdash; Studio Enquiries
        </p>
        <h2
          id="contact-cta-heading"
          className="font-serif text-3xl text-charcoal sm:text-4xl lg:text-5xl"
        >
          Let&apos;s bring your next outfit to life.
        </h2>
        <p className="mx-auto max-w-2xl text-sm leading-relaxed text-charcoal-muted sm:text-base">
          Reach out to discuss custom blouse designs, embroidery pairings,
          measurements, or bespoke outfit timelines with SEYON Threadline
          Designs.
        </p>
        <div className="flex flex-col items-center justify-center gap-3.5 pt-2 sm:flex-row">
          <Link
            href="/contact"
            className="inline-flex items-center justify-center bg-wine px-7 py-3.5 text-xs font-medium uppercase tracking-[0.22em] text-ivory transition-colors hover:bg-wine-deep"
          >
            Contact Sewing Lab
          </Link>
          {whatsappUrl ? (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center border border-charcoal/30 bg-white px-7 py-3.5 text-xs font-medium uppercase tracking-[0.22em] text-charcoal transition-colors hover:border-wine hover:text-wine"
            >
              Chat on WhatsApp ↗
            </a>
          ) : (
            <a
              href={settings.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center border border-charcoal/30 bg-white px-7 py-3.5 text-xs font-medium uppercase tracking-[0.22em] text-charcoal transition-colors hover:border-wine hover:text-wine"
            >
              Message on Instagram ↗
            </a>
          )}
        </div>
      </div>
    </section>
  );
}
