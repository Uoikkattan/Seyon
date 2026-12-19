import {
  buildCustomStitchingWhatsAppMessage,
  buildProductWhatsAppMessage,
  buildWhatsAppUrl,
  getWhatsAppConfig,
  sanitizePhoneDigits,
  WHATSAPP_DEFAULT_MESSAGE,
} from "@/lib/whatsapp";

export {
  buildCustomStitchingWhatsAppMessage,
  buildProductWhatsAppMessage,
  buildWhatsAppUrl,
  getWhatsAppConfig,
  sanitizePhoneDigits,
};

export const siteConfig = {
  brandName: "SEYON THREADLINE DESIGNS",
  shortName: "SEYON",
  tagline: "Threads That Tell Your Story.",
  businessIdentity: "Sewing Lab — Personalised Stitching Services",
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL?.trim() || "").replace(/\/$/, ""),
  announcementText:
    process.env.NEXT_PUBLIC_ANNOUNCEMENT_TEXT ||
    "Sewing Lab — Personalised Stitching & Bespoke Women's Couture",
  instagramHandle:
    process.env.NEXT_PUBLIC_INSTAGRAM_HANDLE || "@seyon.threadline.designs",
  instagramUrl:
    process.env.NEXT_PUBLIC_INSTAGRAM_URL ||
    "https://www.instagram.com/seyon.threadline.designs/",
  whatsappNumber: sanitizePhoneDigits(
    process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || ""
  ),
  whatsappDefaultMessage: WHATSAPP_DEFAULT_MESSAGE,
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || "",
  businessAddress: process.env.NEXT_PUBLIC_BUSINESS_ADDRESS?.trim() || "",
  logoSrc:
    process.env.NEXT_PUBLIC_LOGO_SRC?.trim() ||
    "/images/seyon-tailored-elegance-logo.png",
} as const;

export const navigationLinks = [
  { label: "Home", href: "/" },
  { label: "Collections", href: "/collections" },
  { label: "Style Studio", href: "/style-studio" },
  { label: "Custom Stitching", href: "/custom-stitching" },
  { label: "About Us", href: "/about" },
  { label: "Contact", href: "/contact" },
] as const;

export const observedCategories = [
  { label: "Designer Blouses", href: "/collections?category=designer-blouses" },
  { label: "Embroidery Designs", href: "/collections?category=embroidery-designs" },
  { label: "Traditional Wear", href: "/collections?category=traditional-wear" },
  { label: "Custom Outfits", href: "/collections?category=custom-outfits" },
] as const;
