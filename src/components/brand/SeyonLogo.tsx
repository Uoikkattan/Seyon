import Image from "next/image";
import Link from "next/link";
import { siteConfig } from "@/lib/site-config";

interface SeyonLogoProps {
  variant?: "dark" | "light";
  size?: "sm" | "md" | "lg";
  showSubtitle?: boolean;
  logoSrc?: string;
  name?: string;
  href?: string;
  className?: string;
}

/**
 * Replaceable SEYON Brand Logo component.
 * Set NEXT_PUBLIC_LOGO_SRC in .env.local to override the built-in logo
 * or pass `logoSrc` to render the owner-supplied logo image.
 * Falls back to the supplied SEYON Tailored Elegance logo, then the bespoke
 * editorial monogram & wordmark if no image is configured.
 */
export function SeyonLogo({
  variant = "dark",
  size = "md",
  showSubtitle = true,
  logoSrc,
  name = siteConfig.brandName,
  href = "/",
  className = "",
}: SeyonLogoProps) {
  const resolvedLogoSrc = logoSrc || siteConfig.logoSrc;
  const isLight = variant === "light";

  const sizeStyles = {
    sm: {
      crest: "h-7 w-7",
      title: "text-xl tracking-[0.26em]",
      subtitle: "text-[9px] tracking-[0.34em]",
      logoSize: 48,
    },
    md: {
      crest: "h-9 w-9",
      title: "text-2xl sm:text-[1.75rem] tracking-[0.28em]",
      subtitle: "text-[9px] sm:text-[10px] tracking-[0.36em]",
      logoSize: 64,
    },
    lg: {
      crest: "h-11 w-11",
      title: "text-3xl sm:text-4xl tracking-[0.3em]",
      subtitle: "text-[10px] sm:text-[11px] tracking-[0.38em]",
      logoSize: 88,
    },
  }[size];

  const content = resolvedLogoSrc ? (
    <span className="inline-flex items-center gap-3">
      <Image
        src={resolvedLogoSrc}
        alt={name}
        width={sizeStyles.logoSize}
        height={sizeStyles.logoSize}
        className="h-auto w-auto max-w-[88px] rounded-full border border-beige/60 bg-ivory object-cover shadow-sm"
        priority
      />
    </span>
  ) : (
    <span className="inline-flex items-center gap-3 group">
      {/* Bespoke needle-and-thread emblem */}
      <svg
        viewBox="0 0 40 40"
        fill="none"
        aria-hidden="true"
        className={`${sizeStyles.crest} shrink-0 transition-transform duration-500 ease-out group-hover:scale-[1.03] ${
          isLight ? "text-beige" : "text-wine"
        }`}
      >
        <circle
          cx="20"
          cy="20"
          r="18.25"
          stroke="currentColor"
          strokeWidth="1"
          strokeOpacity="0.45"
        />
        <circle
          cx="20"
          cy="20"
          r="15"
          stroke="currentColor"
          strokeWidth="0.75"
          strokeDasharray="2 2.5"
          strokeOpacity="0.65"
        />
        {/* Stylised couture S-thread curve */}
        <path
          d="M25.2 13.4C24.1 11.9 22.1 11.2 19.9 11.4C16.7 11.7 14.8 13.7 15.2 16.1C15.6 18.6 18.4 19.4 20.6 20.1C23.1 20.9 25.3 22 25.1 24.8C24.9 27.4 22.4 28.9 19.4 28.8C17.1 28.7 15.3 27.6 14.4 26"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinecap="round"
        />
        {/* Fine diagonal needle silhouette */}
        <path
          d="M11.5 28.5L28.5 11.5"
          stroke="currentColor"
          strokeWidth="0.9"
          strokeLinecap="round"
          strokeOpacity="0.75"
        />
        <circle cx="28.7" cy="11.3" r="1.1" fill="currentColor" />
      </svg>

      <span className="flex flex-col items-start leading-none">
        <span
          className={`font-serif font-semibold uppercase transition-colors duration-300 ${sizeStyles.title} ${
            isLight ? "text-ivory" : "text-charcoal"
          }`}
        >
          SEYON
        </span>
        {showSubtitle && (
          <span
            className={`mt-1 font-sans font-medium uppercase ${sizeStyles.subtitle} ${
              isLight ? "text-beige/85" : "text-wine"
            }`}
          >
            Threadline Designs
          </span>
        )}
      </span>
    </span>
  );

  if (!href) {
    return <span className={className}>{content}</span>;
  }

  return (
    <Link
      href={href}
      aria-label={`${name} — Home`}
      className={`inline-flex items-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-wine ${className}`}
    >
      {content}
    </Link>
  );
}
