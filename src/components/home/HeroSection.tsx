import Link from "next/link";
import Image from "next/image";
import { EditorialHeroMedia } from "@/components/home/EditorialHeroMedia";

const occasionLinks = [
  { number: "01", label: "New arrivals", detail: "Fresh from the Sewing Lab", href: "/collections", image: "/images/products/seyon-pink-gold-embroidered-blouse.jpeg" },
  { number: "02", label: "Designer blouses", detail: "Made for your drape", href: "/collections?category=designer-blouses", image: "/images/products/seyon-turquoise-embroidered-saree.jpeg" },
  { number: "03", label: "Traditional wear", detail: "Rooted in craft", href: "/collections?category=traditional-wear", image: "/images/products/seyon-purple-dash-kurta.jpeg" },
  { number: "04", label: "Custom silhouettes", detail: "Made to measure", href: "/custom-stitching", image: "/images/products/seyon-black-red-bow-dress.jpeg" },
] as const;

export function HeroSection() {
  return (
    <>
      <section aria-labelledby="hero-heading" className="border-b border-beige bg-ivory">
        <div className="mx-auto grid max-w-[1440px] lg:grid-cols-[1.12fr_.88fr]">
          <div className="relative min-h-[560px] overflow-hidden border-b border-beige lg:min-h-[720px] lg:border-b-0 lg:border-r">
            <EditorialHeroMedia />
            <div className="absolute inset-0 bg-gradient-to-t from-wine/70 via-wine/10 to-transparent" />
            <div className="absolute bottom-7 left-6 right-6 flex items-end justify-between text-ivory sm:bottom-10 sm:left-10 sm:right-10">
              <div><p className="mb-2 text-[10px] uppercase tracking-[0.28em] text-beige">The new SEYON edit</p><p className="font-serif text-2xl italic sm:text-3xl">Details that stay with you.</p></div>
              <span className="hidden border-l border-beige/60 pl-4 text-[10px] uppercase tracking-[0.2em] sm:block">01 / 04</span>
            </div>
          </div>
          <div className="animate-seyon-fade-up flex flex-col justify-center px-6 py-16 sm:px-10 lg:px-14 lg:py-20 xl:px-20">
            <p className="mb-5 text-[10px] font-medium uppercase tracking-[0.3em] text-wine">Sewing Lab · Personalised stitching</p>
            <h1 id="hero-heading" className="max-w-xl font-serif text-5xl font-normal leading-[.95] tracking-[-0.035em] text-charcoal sm:text-6xl lg:text-[5.8rem]">Threads that tell <em className="text-wine">your story.</em></h1>
            <p className="mt-7 max-w-lg text-base leading-relaxed text-charcoal-muted sm:text-lg">Designer blouses, intricate embroidery and made-to-measure silhouettes, thoughtfully shaped around you and the moments you are dressing for.</p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link href="/collections" className="inline-flex items-center gap-4 bg-wine px-6 py-4 text-[10px] font-medium uppercase tracking-[0.22em] text-ivory transition-colors hover:bg-wine-deep">Shop the collection <span aria-hidden="true" className="text-base">→</span></Link>
              <Link href="/custom-stitching" className="inline-flex items-center border-b border-wine pb-2 text-[10px] font-medium uppercase tracking-[0.22em] text-wine hover:text-wine-deep">Custom tailoring</Link>
            </div>
            <div className="mt-14 grid grid-cols-3 border-t border-beige pt-5 text-[10px] uppercase tracking-[0.18em] text-charcoal-muted"><span>Handcrafted<br /><strong className="font-medium text-charcoal">designs</strong></span><span>Made to<br /><strong className="font-medium text-charcoal">measure</strong></span><span>Delivered<br /><strong className="font-medium text-charcoal">across India</strong></span></div>
          </div>
        </div>
      </section>
      <section aria-labelledby="occasion-heading" className="border-b border-beige bg-ivory-soft py-16 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 flex flex-col justify-between gap-5 sm:flex-row sm:items-end"><div><p className="text-[10px] font-medium uppercase tracking-[0.28em] text-wine">Shop by occasion</p><h2 id="occasion-heading" className="mt-3 font-serif text-4xl leading-none text-charcoal sm:text-5xl">Find your <em className="text-wine">moment.</em></h2></div><p className="max-w-sm text-sm leading-relaxed text-charcoal-muted">From everyday elegance to your next celebration, begin with the feeling and find the piece.</p></div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-5">{occasionLinks.map((item, index) => <Link key={item.number} href={item.href} style={{ animationDelay: `${index * 120}ms` }} className="animate-seyon-fade-up group relative aspect-[3/4] overflow-hidden bg-beige"><Image src={item.image} alt={item.label} fill sizes="(min-width: 640px) 25vw, 50vw" className="object-cover transition-transform duration-700 group-hover:scale-105" /><div className="absolute inset-0 bg-gradient-to-t from-wine/80 via-wine/10 to-transparent" /><div className="absolute bottom-4 left-4 right-4 text-ivory sm:bottom-6 sm:left-6 sm:right-6"><span className="text-[10px] tracking-[0.18em] text-beige">{item.number}</span><h3 className="mt-2 font-serif text-xl leading-tight sm:text-2xl">{item.label}</h3><p className="mt-1 text-[10px] uppercase tracking-[0.14em] text-ivory/70">{item.detail}</p><span className="mt-4 block text-lg transition-transform group-hover:translate-x-1">→</span></div></Link>)}</div>
        </div>
      </section>
    </>
  );
}
