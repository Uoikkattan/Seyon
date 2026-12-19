/** Category slugs are managed in the database, so any slug string is valid. */
export type CategorySlug = string;

export type VisualMotif =
  | "blouse"
  | "embroidery"
  | "traditional"
  | "custom"
  | "studio"
  | "customer";

export interface CatalogCategory {
  id: string;
  slug: CategorySlug;
  name: string;
  tagline: string;
  description: string;
  motif: VisualMotif;
  featured: boolean;
}

export interface ProductImage {
  id: string;
  url: string | null;
  alt: string;
  caption: string;
  motif: VisualMotif;
  frameVariant: "primary" | "detail" | "silhouette";
}

export interface ProductColor {
  name: string;
  hex: string;
}

export interface CatalogProduct {
  id: string;
  slug: string;
  referenceCode: string;
  name: string;
  categorySlug: CategorySlug;
  categoryName: string;
  shortDescription: string;
  description: string;
  /** Keep null until genuine SEYON pricing is supplied in Phase C/Admin. */
  priceInr: number | null;
  priceNote: string;
  /** Original price, only when it is higher than priceInr. */
  compareAtPriceInr?: number | null;
  /** Display label. Sample data uses "(Sample)" labels; database data uses stock labels. */
  stockStatus: string;
  sizes: string[];
  colors: ProductColor[];
  customizationInfo: string;
  isFeatured: boolean;
  isLatest: boolean;
  /** true only for the built-in placeholder catalogue; false for database products. */
  isSample: boolean;
  images: ProductImage[];
}

export const catalogCategories: CatalogCategory[] = [
  {
    id: "cat-designer-blouses",
    slug: "designer-blouses",
    name: "Designer Blouses",
    tagline: "Saree-paired silhouettes & sculpted necklines",
    description:
      "Tailored designer blouses crafted to complement handloom, silk, and festive sarees with balanced drape and refined back detailing.",
    motif: "blouse",
    featured: true,
  },
  {
    id: "cat-embroidery-designs",
    slug: "embroidery-designs",
    name: "Embroidery Designs",
    tagline: "Fine needlework & heirloom thread accents",
    description:
      "Intricate embroidery layouts combining delicate floral vines, zari-inspired motifs, and subtle bead or thread textures.",
    motif: "embroidery",
    featured: true,
  },
  {
    id: "cat-traditional-wear",
    slug: "traditional-wear",
    name: "Traditional Wear",
    tagline: "Timeless Indian silhouettes with quiet grace",
    description:
      "Classic ethnic women's ensembles finished with crisp lining, thoughtful proportions, and enduring artisanal tailoring.",
    motif: "traditional",
    featured: true,
  },
  {
    id: "cat-custom-outfits",
    slug: "custom-outfits",
    name: "Custom Outfits",
    tagline: "Personalised Sewing Lab creations",
    description:
      "Bespoke dresses and made-to-measure women's outfits patterned individually around your measurements, fabric choice, and occasion.",
    motif: "custom",
    featured: true,
  },
];

/**
 * Sample Catalogue Data (Phase B Frontend Preview)
 * Replaceable 1-for-1 with Supabase PostgreSQL records in Phase C.
 * Note: Prices and stock counts are intentionally NOT fabricated.
 */
export const legacySampleProducts: CatalogProduct[] = [
  {
    id: "prod-sample-01",
    slug: "ivory-zari-border-saree-blouse",
    referenceCode: "SEY-BL-001 (Sample)",
    name: "Ivory Scalloped Saree Blouse",
    categorySlug: "designer-blouses",
    categoryName: "Designer Blouses",
    shortDescription:
      "Sample reference silhouette featuring a sweetheart neckline, structured princess seams, and delicate sleeve border finish.",
    description:
      "Designed as a sample preview for saree-paired designer blouses. Features clean princess-line tailoring, breathable cotton-silk lining, and an adaptable back neckline suitable for festive and bridal drapes.",
    priceInr: null,
    priceNote: "Price confirmed upon consultation (Sample)",
    stockStatus: "Made to Order (Sample)",
    sizes: ["XS (32)", "S (34)", "M (36)", "L (38)", "XL (40)", "Custom Fit"],
    colors: [
      { name: "Ivory Silk", hex: "#F7F2E9" },
      { name: "Deep Wine", hex: "#482B36" },
      { name: "Warm Beige", hex: "#E5D5C0" },
    ],
    customizationInfo:
      "Customisable neckline depth, sleeve length (elbow, cap, or full), padded or non-padded structure, and back tie or hook closure through our Sewing Lab.",
    isFeatured: true,
    isLatest: true,
    isSample: true,
    images: [
      {
        id: "img-01-a",
        url: null,
        alt: "Sample editorial frame for Ivory Scalloped Saree Blouse",
        caption: "Front Silhouette Frame (Sample Placeholder)",
        motif: "blouse",
        frameVariant: "primary",
      },
      {
        id: "img-01-b",
        url: null,
        alt: "Sample detail frame for sleeve border and seam finish",
        caption: "Seam & Sleeve Detail Frame (Sample Placeholder)",
        motif: "embroidery",
        frameVariant: "detail",
      },
      {
        id: "img-01-c",
        url: null,
        alt: "Sample back neckline study frame",
        caption: "Back Neckline Study (Sample Placeholder)",
        motif: "blouse",
        frameVariant: "silhouette",
      },
    ],
  },
  {
    id: "prod-sample-02",
    slug: "deep-wine-vine-embroidered-blouse",
    referenceCode: "SEY-BL-002 (Sample)",
    name: "Deep Wine Vine Embroidered Blouse",
    categorySlug: "designer-blouses",
    categoryName: "Designer Blouses",
    shortDescription:
      "Sample reference design pairing a deep wine base with botanical sleeve embroidery and tailored elbow sleeves.",
    description:
      "A sample boutique piece highlighting contrast threadwork along the sleeve cuff and collarbone. Crafted to elevate plain silk or tissue sarees with understated evening richness.",
    priceInr: null,
    priceNote: "Price confirmed upon consultation (Sample)",
    stockStatus: "Made to Order (Sample)",
    sizes: ["XS (32)", "S (34)", "M (36)", "L (38)", "Custom Fit"],
    colors: [
      { name: "Deep Wine", hex: "#482B36" },
      { name: "Charcoal", hex: "#242020" },
      { name: "Antique Ivory", hex: "#F7F2E9" },
    ],
    customizationInfo:
      "Embroidery density, motif placement, and saree-matching dye tones can be tailored to your saree fabric.",
    isFeatured: true,
    isLatest: true,
    isSample: true,
    images: [
      {
        id: "img-02-a",
        url: null,
        alt: "Sample editorial frame for Deep Wine Vine Embroidered Blouse",
        caption: "Editorial Drape Study (Sample Placeholder)",
        motif: "blouse",
        frameVariant: "primary",
      },
      {
        id: "img-02-b",
        url: null,
        alt: "Sample detail frame for botanical thread embroidery",
        caption: "Threadwork Close-up Frame (Sample Placeholder)",
        motif: "embroidery",
        frameVariant: "detail",
      },
    ],
  },
  {
    id: "prod-sample-03",
    slug: "botanical-aari-sleeve-embroidery-study",
    referenceCode: "SEY-EM-001 (Sample)",
    name: "Botanical Thread & Aari Sleeve Study",
    categorySlug: "embroidery-designs",
    categoryName: "Embroidery Designs",
    shortDescription:
      "Sample embroidery layout featuring delicate floral motifs, French knots, and fine metallic thread borders.",
    description:
      "Created to showcase how intricate hand-guided embroidery can be planned across blouse sleeves, yoke panels, or dupatta borders before stitching.",
    priceInr: null,
    priceNote: "Price confirmed upon consultation (Sample)",
    stockStatus: "By Consultation (Sample)",
    sizes: ["Custom Placement", "S (34)", "M (36)", "L (38)", "Custom Fit"],
    colors: [
      { name: "Warm Gold & Ivory", hex: "#E5D5C0" },
      { name: "Deep Wine Thread", hex: "#482B36" },
    ],
    customizationInfo:
      "Available for new custom-stitched garments or heirloom blouse panels; colour palette matched directly to your saree or fabric swatch.",
    isFeatured: true,
    isLatest: true,
    isSample: true,
    images: [
      {
        id: "img-03-a",
        url: null,
        alt: "Sample editorial frame for Botanical Thread & Aari Sleeve Study",
        caption: "Embroidery Motif Plate (Sample Placeholder)",
        motif: "embroidery",
        frameVariant: "primary",
      },
      {
        id: "img-03-b",
        url: null,
        alt: "Sample detail frame for border stitch density",
        caption: "Border Density Frame (Sample Placeholder)",
        motif: "embroidery",
        frameVariant: "detail",
      },
    ],
  },
  {
    id: "prod-sample-04",
    slug: "heirloom-back-keyhole-embroidery-motif",
    referenceCode: "SEY-EM-002 (Sample)",
    name: "Heirloom Keyhole Back Motif",
    categorySlug: "embroidery-designs",
    categoryName: "Embroidery Designs",
    shortDescription:
      "Sample back-panel embroidery composition framing a sculpted keyhole opening with tonal thread accents.",
    description:
      "A refined embroidery reference intended for bridal trousseaus and celebratory occasions, balancing negative space with fine hand-finished borders.",
    priceInr: null,
    priceNote: "Price confirmed upon consultation (Sample)",
    stockStatus: "By Consultation (Sample)",
    sizes: ["Custom Placement", "Custom Fit"],
    colors: [
      { name: "Ivory & Beige", hex: "#F7F2E9" },
      { name: "Deep Wine", hex: "#482B36" },
    ],
    customizationInfo:
      "Keyhole shape, tassel finish, and thread tone are personalised during your Sewing Lab measurement review.",
    isFeatured: false,
    isLatest: true,
    isSample: true,
    images: [
      {
        id: "img-04-a",
        url: null,
        alt: "Sample editorial frame for Heirloom Keyhole Back Motif",
        caption: "Back Panel Study (Sample Placeholder)",
        motif: "embroidery",
        frameVariant: "silhouette",
      },
    ],
  },
  {
    id: "prod-sample-05",
    slug: "pleated-anarkali-traditional-ensemble",
    referenceCode: "SEY-TR-001 (Sample)",
    name: "Kalidar Ivory & Wine Ensemble",
    categorySlug: "traditional-wear",
    categoryName: "Traditional Wear",
    shortDescription:
      "Sample traditional kalidar silhouette tailored with fluid flare, contrast wine piping, and full cotton lining.",
    description:
      "An editorial sample representing timeless traditional Indian silhouettes stitched with generous panel fall, neat inner finishing, and coordinated dupatta edging.",
    priceInr: null,
    priceNote: "Price confirmed upon consultation (Sample)",
    stockStatus: "Made to Order (Sample)",
    sizes: ["XS (32)", "S (34)", "M (36)", "L (38)", "XL (40)", "Custom Fit"],
    colors: [
      { name: "Ivory & Wine", hex: "#F7F2E9" },
      { name: "Beige Sand", hex: "#E5D5C0" },
    ],
    customizationInfo:
      "Length, flare volume, sleeve style, and neckline trim are custom-adjusted to your height and comfort preference.",
    isFeatured: true,
    isLatest: false,
    isSample: true,
    images: [
      {
        id: "img-05-a",
        url: null,
        alt: "Sample editorial frame for Kalidar Ivory & Wine Ensemble",
        caption: "Full Silhouette Frame (Sample Placeholder)",
        motif: "traditional",
        frameVariant: "primary",
      },
      {
        id: "img-05-b",
        url: null,
        alt: "Sample detail frame for hem piping",
        caption: "Panel & Piping Detail (Sample Placeholder)",
        motif: "traditional",
        frameVariant: "detail",
      },
    ],
  },
  {
    id: "prod-sample-06",
    slug: "classic-silk-kurta-set-tailoring",
    referenceCode: "SEY-TR-002 (Sample)",
    name: "Classic Straight-Cut Kurta Set",
    categorySlug: "traditional-wear",
    categoryName: "Traditional Wear",
    shortDescription:
      "Sample everyday-to-festive straight kurta silhouette with tailored side slits, concealed pockets, and ankle-length trouser.",
    description:
      "Thoughtfully proportioned traditional kurta tailoring designed for crisp posture, smooth drape, and breathable all-day wear.",
    priceInr: null,
    priceNote: "Price confirmed upon consultation (Sample)",
    stockStatus: "Made to Order (Sample)",
    sizes: ["S (34)", "M (36)", "L (38)", "XL (40)", "Custom Fit"],
    colors: [
      { name: "Warm Beige", hex: "#E5D5C0" },
      { name: "Charcoal", hex: "#242020" },
    ],
    customizationInfo:
      "Choose kurta length, collar or boat neckline, pocket inclusion, and straight or palazzo trouser cut.",
    isFeatured: false,
    isLatest: true,
    isSample: true,
    images: [
      {
        id: "img-06-a",
        url: null,
        alt: "Sample editorial frame for Classic Straight-Cut Kurta Set",
        caption: "Kurta Silhouette Frame (Sample Placeholder)",
        motif: "traditional",
        frameVariant: "primary",
      },
    ],
  },
  {
    id: "prod-sample-07",
    slug: "custom-draped-reception-midi-dress",
    referenceCode: "SEY-CO-001 (Sample)",
    name: "Custom Draped Silhouette Dress",
    categorySlug: "custom-outfits",
    categoryName: "Custom Outfits",
    shortDescription:
      "Sample made-to-measure contemporary dress shaped with softly pleated waist structure and fluid hem movement.",
    description:
      "A sample Sewing Lab silhouette demonstrating how contemporary women's dresses can be drafted from scratch—converting your chosen fabric or heirloom textile into an effortlessly tailored dress.",
    priceInr: null,
    priceNote: "Price confirmed upon consultation (Sample)",
    stockStatus: "Made to Order (Sample)",
    sizes: ["XS (32)", "S (34)", "M (36)", "L (38)", "XL (40)", "Custom Fit"],
    colors: [
      { name: "Deep Wine", hex: "#482B36" },
      { name: "Ivory Cream", hex: "#F7F2E9" },
    ],
    customizationInfo:
      "Drafted to your exact bust, waist, shoulder, and dress-length measurements; bring your own fabric or consult us on fabric yardage.",
    isFeatured: true,
    isLatest: true,
    isSample: true,
    images: [
      {
        id: "img-07-a",
        url: null,
        alt: "Sample editorial frame for Custom Draped Silhouette Dress",
        caption: "Custom Dress Frame (Sample Placeholder)",
        motif: "custom",
        frameVariant: "primary",
      },
      {
        id: "img-07-b",
        url: null,
        alt: "Sample detail frame for pleated bodice structure",
        caption: "Bodice Tailoring Frame (Sample Placeholder)",
        motif: "studio",
        frameVariant: "detail",
      },
    ],
  },
  {
    id: "prod-sample-08",
    slug: "bespoke-saree-conversion-gown-outfit",
    referenceCode: "SEY-CO-002 (Sample)",
    name: "Saree-to-Gown Custom Conversion",
    categorySlug: "custom-outfits",
    categoryName: "Custom Outfits",
    shortDescription:
      "Sample bespoke outfit service transforming treasured sarees into modern pleated gowns or indo-western silhouettes.",
    description:
      "Preserve the border and pallu character of a beloved saree in a newly tailored dress or gown. Each layout is mapped carefully before a single cut is made.",
    priceInr: null,
    priceNote: "Price confirmed upon consultation (Sample)",
    stockStatus: "By Consultation (Sample)",
    sizes: ["Custom Fit"],
    colors: [{ name: "Client Fabric Tone", hex: "#E5D5C0" }],
    customizationInfo:
      "Requires saree inspection or reference photos via our Custom Stitching page so border placement and lining weight can be planned.",
    isFeatured: false,
    isLatest: false,
    isSample: true,
    images: [
      {
        id: "img-08-a",
        url: null,
        alt: "Sample editorial frame for Saree-to-Gown Custom Conversion",
        caption: "Bespoke Conversion Study (Sample Placeholder)",
        motif: "custom",
        frameVariant: "silhouette",
      },
    ],
  },
];

/**
 * Genuine SEYON reference photography supplied for the local catalogue preview.
 * Descriptions intentionally stay limited to what is visible in the photographs.
 */
export const sampleProducts: CatalogProduct[] = [
  {
    id: "prod-photo-01",
    slug: "black-red-bow-check-dress",
    referenceCode: "SEY-PH-001 (Photo Preview)",
    name: "Black Check Dress with Red Bow",
    categorySlug: "custom-outfits",
    categoryName: "Custom Outfits",
    shortDescription: "A dark check-pattern dress with red patterned borders and a statement bow at the waist.",
    description: "The photograph shows a dark navy or black dress with a fine pale check pattern, short sleeves with red patterned cuffs, a large red bow at the waist, and a red patterned lower border.",
    priceInr: null,
    priceNote: "Price confirmed upon consultation (Photo Preview)",
    stockStatus: "By Consultation (Photo Preview)",
    sizes: ["Custom Fit"],
    colors: [{ name: "Black, Red & Coral", hex: "#241D24" }],
    customizationInfo: "Use the visible silhouette, bow placement, and border treatment as a consultation reference.",
    isFeatured: true,
    isLatest: true,
    isSample: true,
    images: [{ id: "photo-01", url: "/images/products/seyon-black-red-bow-dress.jpeg", alt: "Black check dress with a red bow and red patterned borders", caption: "Full Dress Reference", motif: "custom", frameVariant: "primary" }],
  },
  {
    id: "prod-photo-02",
    slug: "lime-paisley-keyhole-blouse",
    referenceCode: "SEY-PH-002 (Photo Preview)",
    name: "Lime Paisley Keyhole Blouse",
    categorySlug: "designer-blouses",
    categoryName: "Designer Blouses",
    shortDescription: "A lime blouse with repeating pale paisley motifs, puff sleeves, and a rounded keyhole neckline.",
    description: "The photograph shows a lime or yellow-green blouse covered in repeating pale paisley-like motifs. It has puff sleeves, a rounded neckline, and an oval keyhole opening below the neckline; a purple skirt is visible beneath it.",
    priceInr: null,
    priceNote: "Price confirmed upon consultation (Photo Preview)",
    stockStatus: "By Consultation (Photo Preview)",
    sizes: ["Custom Fit"],
    colors: [{ name: "Lime & Soft Silver", hex: "#B8B44D" }, { name: "Purple Pairing", hex: "#6B245E" }],
    customizationInfo: "Use the neckline opening, sleeve volume, and visible lime-purple pairing as a consultation reference.",
    isFeatured: true,
    isLatest: true,
    isSample: true,
    images: [{ id: "photo-02", url: "/images/products/seyon-lime-paisley-blouse.jpeg", alt: "Lime blouse with pale paisley motifs and an oval keyhole neckline", caption: "Blouse Front Reference", motif: "blouse", frameVariant: "primary" }],
  },
  {
    id: "prod-photo-03",
    slug: "botanical-aari-sleeve-embroidery-study",
    referenceCode: "SEY-PH-003 (Photo Preview)",
    name: "Turquoise Saree with Floral Border Study",
    categorySlug: "embroidery-designs",
    categoryName: "Embroidery Designs",
    shortDescription: "A turquoise drape with woven circular motifs, pink accents, and a silver floral embellished border.",
    description: "The photograph shows a turquoise saree and matching blouse sleeve with woven circular motifs. Silver floral embellishment, pink edging, and parallel linear embroidery frame the blouse and border; a pink-and-lilac checked textile appears behind the drape.",
    priceInr: null,
    priceNote: "Price confirmed upon consultation (Photo Preview)",
    stockStatus: "By Consultation (Photo Preview)",
    sizes: ["Custom Placement", "Custom Fit"],
    colors: [{ name: "Turquoise", hex: "#16A8B8" }, { name: "Pink & Silver", hex: "#D77B9E" }],
    customizationInfo: "Use the visible floral border, pink edging, and linear sleeve layout as a consultation reference.",
    isFeatured: true,
    isLatest: true,
    isSample: true,
    images: [{ id: "photo-03", url: "/images/products/seyon-turquoise-embroidered-saree.jpeg", alt: "Turquoise saree and blouse detail with silver floral border embroidery", caption: "Drape and Border Reference", motif: "embroidery", frameVariant: "primary" }],
  },
  {
    id: "prod-photo-04",
    slug: "pink-gold-lattice-embroidered-blouse",
    referenceCode: "SEY-PH-004 (Photo Preview)",
    name: "Pink Blouse with Gold Lattice Embroidery",
    categorySlug: "designer-blouses",
    categoryName: "Designer Blouses",
    shortDescription: "A vivid pink blouse with gold neckline, sleeve, side, and central diamond-lattice embroidery.",
    description: "The photograph shows a vivid pink short-sleeved blouse laid on grass. Gold embroidery traces the neckline and sleeve edges, runs vertically at the sides, and forms a central diamond lattice motif.",
    priceInr: null,
    priceNote: "Price confirmed upon consultation (Photo Preview)",
    stockStatus: "By Consultation (Photo Preview)",
    sizes: ["Custom Fit"],
    colors: [{ name: "Fuchsia Pink", hex: "#E52268" }, { name: "Gold", hex: "#D2A63D" }],
    customizationInfo: "Use the visible gold lattice placement and neckline border as a consultation reference.",
    isFeatured: true,
    isLatest: true,
    isSample: true,
    images: [{ id: "photo-04", url: "/images/products/seyon-pink-gold-embroidered-blouse.jpeg", alt: "Pink blouse with gold lattice embroidery at the neckline and centre", caption: "Embroidery Placement Reference", motif: "embroidery", frameVariant: "primary" }],
  },
  {
    id: "prod-photo-05",
    slug: "red-black-check-skirt-coordinated-look",
    referenceCode: "SEY-PH-005 (Photo Preview)",
    name: "Red Blouse and Black Check Skirt",
    categorySlug: "traditional-wear",
    categoryName: "Traditional Wear",
    shortDescription: "A red textured blouse paired with a dark checked skirt and a broad patterned lower border.",
    description: "The photograph shows a red short-sleeved blouse with a subtle grid texture, pink patterned sleeve cuffs and waistband, paired with a long dark checked skirt finished with a broad red and pink patterned hem.",
    priceInr: null,
    priceNote: "Price confirmed upon consultation (Photo Preview)",
    stockStatus: "By Consultation (Photo Preview)",
    sizes: ["Custom Fit"],
    colors: [{ name: "Red & Pink", hex: "#C92D3B" }, { name: "Black Check", hex: "#242328" }],
    customizationInfo: "Use the coordinated blouse, waistband, skirt check, and hem border as a consultation reference.",
    isFeatured: false,
    isLatest: true,
    isSample: true,
    images: [{ id: "photo-05", url: "/images/products/seyon-red-black-coordinated-look.jpeg", alt: "Red blouse paired with a long black checked skirt and patterned hem", caption: "Coordinated Outfit Reference", motif: "traditional", frameVariant: "primary" }],
  },
  {
    id: "prod-photo-06",
    slug: "purple-gold-dash-kurta-set",
    referenceCode: "SEY-PH-006 (Photo Preview)",
    name: "Purple Gold-Dash Kurta Set",
    categorySlug: "traditional-wear",
    categoryName: "Traditional Wear",
    shortDescription: "A purple straight kurta set with repeated small gold vertical dash motifs and matching trousers.",
    description: "The photograph shows a purple or magenta straight-cut kurta with repeated small gold vertical dash motifs, paired with matching purple trousers. The garment is shown on a wearer in an outdoor setting.",
    priceInr: null,
    priceNote: "Price confirmed upon consultation (Photo Preview)",
    stockStatus: "By Consultation (Photo Preview)",
    sizes: ["Custom Fit"],
    colors: [{ name: "Purple & Gold", hex: "#67215F" }],
    customizationInfo: "Use the straight silhouette, repeated dash motif, and matching trouser pairing as a consultation reference.",
    isFeatured: false,
    isLatest: true,
    isSample: true,
    images: [{ id: "photo-06", url: "/images/products/seyon-purple-dash-kurta.jpeg", alt: "Purple kurta set with repeated small gold vertical dash motifs", caption: "Kurta Set Reference", motif: "traditional", frameVariant: "primary" }],
  },
];

export function getProductBySlug(
  slug: string,
  products: CatalogProduct[] = sampleProducts
): CatalogProduct | undefined {
  return products.find((product) => product.slug === slug);
}

export function getRelatedProducts(
  product: CatalogProduct,
  limit = 3,
  products: CatalogProduct[] = sampleProducts
): CatalogProduct[] {
  const sameCategory = products.filter(
    (item) => item.slug !== product.slug && item.categorySlug === product.categorySlug
  );
  const others = products.filter(
    (item) => item.slug !== product.slug && item.categorySlug !== product.categorySlug
  );
  return [...sameCategory, ...others].slice(0, limit);
}

/** The saving to advertise, or null. Never shown unless both prices are real. */
export function productDiscount(product: Pick<CatalogProduct, "priceInr" | "compareAtPriceInr">) {
  const { priceInr, compareAtPriceInr } = product;
  if (priceInr === null || !compareAtPriceInr || compareAtPriceInr <= priceInr) return null;
  const percent = Math.floor(((compareAtPriceInr - priceInr) / compareAtPriceInr) * 100);
  return { original: `₹${compareAtPriceInr.toLocaleString("en-IN")}`, percent };
}

export function formatProductPrice(product: Pick<CatalogProduct, "priceInr" | "priceNote">): string {
  if (product.priceInr !== null) {
    return `₹${product.priceInr.toLocaleString("en-IN")}`;
  }
  return product.priceNote;
}
