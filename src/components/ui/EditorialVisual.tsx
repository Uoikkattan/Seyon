import Image from "next/image";
import type { VisualMotif } from "@/data/catalog";

interface EditorialVisualProps {
  src?: string | null;
  alt: string;
  motif: VisualMotif;
  label?: string;
  aspectClass?: string;
  variant?: "ivory" | "beige" | "wine";
  className?: string;
}

/**
 * Replaceable Photography Frame.
 * Renders an optimized Next.js <Image> when genuine SEYON photography (`src`)
 * is provided, or an understated couture line-art frame clearly marked as a
 * sample placeholder until owner photography is uploaded.
 */
export function EditorialVisual({
  src,
  alt,
  motif,
  label = "Sample Placeholder Frame",
  aspectClass = "aspect-[4/5]",
  variant = "beige",
  className = "",
}: EditorialVisualProps) {
  if (src) {
    return (
      <div
        className={`relative overflow-hidden bg-ivory-soft ${aspectClass} ${className}`}
      >
        <Image
          src={src}
          alt={alt}
          fill
          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
          className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  const surfaceStyles = {
    ivory: "bg-ivory-soft text-wine border-beige",
    beige: "bg-beige/45 text-wine border-beige-muted/70",
    wine: "bg-wine text-beige border-wine-deep",
  }[variant];

  return (
    <div
      role="img"
      aria-label={alt}
      className={`relative overflow-hidden border bg-couture-weave flex flex-col items-center justify-between p-5 text-center transition-transform duration-700 ease-out group-hover:scale-[1.02] ${surfaceStyles} ${aspectClass} ${className}`}
    >
      <span
        className={`self-start border px-2.5 py-1 text-[9px] font-medium uppercase tracking-[0.2em] ${
          variant === "wine"
            ? "border-beige/30 bg-wine-deep/60 text-beige"
            : "border-wine/20 bg-ivory/90 text-wine"
        }`}
      >
        {label}
      </span>

      <div className="my-auto flex items-center justify-center py-3">
        <MotifArtwork motif={motif} />
      </div>

      <span
        className={`text-[10px] uppercase tracking-[0.2em] ${
          variant === "wine" ? "text-beige/75" : "text-charcoal-muted"
        }`}
      >
        SEYON Photography Slot
      </span>
    </div>
  );
}

function MotifArtwork({ motif }: { motif: VisualMotif }) {
  switch (motif) {
    case "blouse":
      return (
        <svg
          viewBox="0 0 120 120"
          fill="none"
          aria-hidden="true"
          className="h-24 w-24 opacity-80"
        >
          <path
            d="M36 28C46 38 53 42 60 42C67 42 74 38 84 28L98 42L88 56L82 52V90H38V52L32 56L22 42L36 28Z"
            stroke="currentColor"
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          <path
            d="M46 42C49 56 49 72 46 90M74 42C71 56 71 72 74 90"
            stroke="currentColor"
            strokeWidth="0.85"
            strokeDasharray="2.5 2.5"
          />
          <circle cx="60" cy="60" r="1.8" fill="currentColor" />
        </svg>
      );
    case "embroidery":
      return (
        <svg
          viewBox="0 0 120 120"
          fill="none"
          aria-hidden="true"
          className="h-24 w-24 opacity-80"
        >
          <circle
            cx="60"
            cy="60"
            r="36"
            stroke="currentColor"
            strokeWidth="1"
            strokeOpacity="0.55"
          />
          <circle
            cx="60"
            cy="60"
            r="28"
            stroke="currentColor"
            strokeWidth="0.85"
            strokeDasharray="2.5 3"
          />
          <path
            d="M60 36C66 47 66 54 60 60C54 54 54 47 60 36ZM60 84C66 73 66 66 60 60C54 66 54 73 60 84ZM36 60C47 54 54 54 60 60C54 66 47 66 36 60ZM84 60C73 54 66 54 60 60C66 66 73 66 84 60Z"
            stroke="currentColor"
            strokeWidth="1.05"
          />
          <circle cx="60" cy="60" r="2.5" fill="currentColor" />
        </svg>
      );
    case "traditional":
      return (
        <svg
          viewBox="0 0 120 120"
          fill="none"
          aria-hidden="true"
          className="h-24 w-24 opacity-80"
        >
          <path
            d="M48 22C54 29 66 29 72 22L77 44L92 94H28L43 44L48 22Z"
            stroke="currentColor"
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          <path
            d="M43 44H77M51 44L41 94M60 44V94M69 44L79 94"
            stroke="currentColor"
            strokeWidth="0.8"
            strokeOpacity="0.7"
          />
          <path
            d="M31 86H89"
            stroke="currentColor"
            strokeWidth="0.9"
            strokeDasharray="2 2.5"
          />
        </svg>
      );
    case "custom":
      return (
        <svg
          viewBox="0 0 120 120"
          fill="none"
          aria-hidden="true"
          className="h-24 w-24 opacity-80"
        >
          <path
            d="M60 20V98M42 28C50 38 70 38 78 28L72 52L82 94H38L48 52L42 28Z"
            stroke="currentColor"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <path
            d="M44 52H76"
            stroke="currentColor"
            strokeWidth="0.85"
            strokeDasharray="2 2"
          />
          <path
            d="M28 84L92 32"
            stroke="currentColor"
            strokeWidth="0.85"
            strokeOpacity="0.65"
          />
          <circle cx="93" cy="31" r="1.8" fill="currentColor" />
        </svg>
      );
    case "studio":
    case "customer":
    default:
      return (
        <svg
          viewBox="0 0 120 120"
          fill="none"
          aria-hidden="true"
          className="h-24 w-24 opacity-80"
        >
          <path
            d="M60 18C38 18 26 36 26 60V98H94V60C94 36 82 18 60 18Z"
            stroke="currentColor"
            strokeWidth="1.05"
          />
          <path
            d="M60 28C44 28 35 42 35 60V89H85V60C85 42 76 28 60 28Z"
            stroke="currentColor"
            strokeWidth="0.8"
            strokeDasharray="2.5 3"
          />
          <circle cx="60" cy="58" r="3" stroke="currentColor" strokeWidth="1.1" />
        </svg>
      );
  }
}
