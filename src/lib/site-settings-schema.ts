/**
 * Editable storefront settings (table public.site_settings). Pure: validation and
 * merging only, so it can be unit tested. Every value here is PUBLIC; nothing secret
 * may ever be added to this schema.
 */
import { siteConfig } from "./site-config";
import { sanitizePhoneDigits } from "./whatsapp";

export interface SiteSettings {
  storeName: string;
  tagline: string;
  /** Storage path inside the public product-images bucket, or "" for the built-in logo. */
  logoPath: string;
  contactEmail: string;
  contactPhone: string;
  whatsappNumber: string;
  businessAddress: string;
  instagramHandle: string;
  instagramUrl: string;
  facebookUrl: string;
  youtubeUrl: string;
  announcementEnabled: boolean;
  announcementText: string;
  promoEnabled: boolean;
  promoTitle: string;
  promoText: string;
  promoLinkLabel: string;
  promoLinkHref: string;
  showSampleCatalogue: boolean;
}

export const STORE_KEY = "store";
export const STOREFRONT_KEY = "storefront";
export const LOGO_PATH_RE = /^branding\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$/;

export const DEFAULT_SETTINGS: SiteSettings = {
  storeName: siteConfig.brandName,
  tagline: siteConfig.tagline,
  logoPath: "",
  contactEmail: siteConfig.contactEmail,
  contactPhone: "",
  whatsappNumber: siteConfig.whatsappNumber,
  businessAddress: siteConfig.businessAddress,
  instagramHandle: siteConfig.instagramHandle,
  instagramUrl: siteConfig.instagramUrl,
  facebookUrl: "",
  youtubeUrl: "",
  announcementEnabled: true,
  announcementText: siteConfig.announcementText,
  promoEnabled: false,
  promoTitle: "",
  promoText: "",
  promoLinkLabel: "",
  promoLinkHref: "",
  showSampleCatalogue: true,
};

type Kind = "text" | "email" | "phone" | "whatsapp" | "url" | "link" | "logo" | "bool";
export const FIELDS: Record<keyof SiteSettings, { group: "store" | "storefront"; kind: Kind; max: number; label: string }> = {
  storeName: { group: "store", kind: "text", max: 80, label: "Store name" },
  tagline: { group: "store", kind: "text", max: 120, label: "Tagline" },
  logoPath: { group: "store", kind: "logo", max: 120, label: "Logo" },
  contactEmail: { group: "store", kind: "email", max: 160, label: "Contact e-mail" },
  contactPhone: { group: "store", kind: "phone", max: 20, label: "Contact phone" },
  whatsappNumber: { group: "store", kind: "whatsapp", max: 20, label: "WhatsApp number" },
  businessAddress: { group: "store", kind: "text", max: 300, label: "Business address" },
  instagramHandle: { group: "store", kind: "text", max: 60, label: "Instagram handle" },
  instagramUrl: { group: "store", kind: "url", max: 200, label: "Instagram link" },
  facebookUrl: { group: "store", kind: "url", max: 200, label: "Facebook link" },
  youtubeUrl: { group: "store", kind: "url", max: 200, label: "YouTube link" },
  announcementEnabled: { group: "storefront", kind: "bool", max: 0, label: "Show announcement bar" },
  announcementText: { group: "storefront", kind: "text", max: 160, label: "Announcement text" },
  promoEnabled: { group: "storefront", kind: "bool", max: 0, label: "Show promotion on the home page" },
  promoTitle: { group: "storefront", kind: "text", max: 100, label: "Promotion title" },
  promoText: { group: "storefront", kind: "text", max: 300, label: "Promotion text" },
  promoLinkLabel: { group: "storefront", kind: "text", max: 40, label: "Promotion button label" },
  promoLinkHref: { group: "storefront", kind: "link", max: 200, label: "Promotion button link" },
  showSampleCatalogue: { group: "storefront", kind: "bool", max: 0, label: "Show sample designs while no products are published" },
};

const httpsUrl = (v: string) => {
  try {
    const u = new URL(v);
    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
};
/** A path on this site ("/collections?sort=newest") or an https address. */
const safeLink = (v: string) => (/^\/(?![/\\])[^\s\\]*$/.test(v) ? true : httpsUrl(v));

/** Public URL of an uploaded logo, or "" to use the built-in mark. */
export function logoUrl(logoPath: string): string {
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "").replace(/\/$/, "");
  return base && LOGO_PATH_RE.test(logoPath) ? `${base}/storage/v1/object/public/product-images/${logoPath}` : "";
}

/** Returns the cleaned value, or null when it is not acceptable. "" means "not set". */
export function cleanValue(key: keyof SiteSettings, raw: unknown): string | boolean | null {
  const f = FIELDS[key];
  if (f.kind === "bool") return typeof raw === "boolean" ? raw : null;
  if (typeof raw !== "string") return null;
  let v = raw.replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
  if (v === "") return "";
  if (v.length > f.max) return null;
  if (f.kind === "email") return /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(v) ? v : null;
  if (f.kind === "phone") return /^[0-9+() -]{6,20}$/.test(v) ? v : null;
  if (f.kind === "whatsapp") {
    v = sanitizePhoneDigits(v);
    return /^[1-9][0-9]{9,14}$/.test(v) ? v : null;
  }
  if (f.kind === "url") return httpsUrl(v) ? v : null;
  if (f.kind === "link") return safeLink(v) ? v : null;
  if (f.kind === "logo") return LOGO_PATH_RE.test(v) ? v : null;
  return v;
}

/** Database rows over defaults. Unknown keys and invalid values are ignored. */
export function mergeSettings(rows: { key: string; value: unknown }[]): SiteSettings {
  const out: Record<string, string | boolean> = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(FIELDS) as (keyof SiteSettings)[]) {
    const row = rows.find((r) => r.key === FIELDS[key].group);
    const value = row && typeof row.value === "object" && row.value ? (row.value as Record<string, unknown>)[key] : undefined;
    if (value === undefined) continue;
    const cleaned = cleanValue(key, value);
    if (cleaned === null) continue;
    // Required texts fall back to the default instead of rendering empty.
    if (cleaned === "" && (key === "storeName" || key === "tagline")) continue;
    out[key] = cleaned;
  }
  return out as unknown as SiteSettings;
}

export function parseSettingsForm(
  fd: FormData
): { ok: true; rows: { key: string; value: Record<string, string | boolean> }[] } | { ok: false; error: string } {
  const groups: Record<string, Record<string, string | boolean>> = { [STORE_KEY]: {}, [STOREFRONT_KEY]: {} };
  for (const key of Object.keys(FIELDS) as (keyof SiteSettings)[]) {
    const f = FIELDS[key];
    const raw = f.kind === "bool" ? fd.get(key) === "on" : String(fd.get(key) ?? "");
    const cleaned = cleanValue(key, raw);
    if (cleaned === null) return { ok: false, error: `${f.label} is not valid.` };
    if (cleaned === "" && (key === "storeName" || key === "tagline")) return { ok: false, error: `${f.label} is required.` };
    groups[f.group][key] = cleaned;
  }
  return { ok: true, rows: Object.entries(groups).map(([key, value]) => ({ key, value })) };
}
