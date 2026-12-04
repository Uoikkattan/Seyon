export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface CartVerificationInput {
  key: string;
  productId: string;
  size: string;
  colorName: string;
  quantity: number;
  priceInr: number | null;
}

export type CartItemStatus =
  | "valid"
  | "sample"
  | "unavailable"
  | "out_of_stock"
  | "insufficient_stock"
  | "invalid_variant"
  | "unpriced"
  | "invalid_quantity";

export interface VerifiedCartItemResult {
  key: string;
  productId: string;
  status: CartItemStatus;
  name?: string;
  slug?: string;
  referenceCode?: string;
  priceInr?: number | null;
  priceNote?: string;
  previousPriceInr?: number | null;
  priceChanged?: boolean;
  availableQuantity?: number | null;
  variantMessage?: string;
}

export interface ProductDbRow {
  id: string;
  slug: string;
  reference_code: string;
  name: string;
  price_inr: number | string | null;
  price_note: string;
  stock_status: string;
  stock_quantity: number | null;
  sizes: string[] | null;
  colors: { name?: unknown; hex?: unknown }[] | null;
}

export function evaluateCartItem(
  item: CartVerificationInput,
  db: ProductDbRow | undefined
): VerifiedCartItemResult {
  if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99) {
    return { key: item.key, productId: item.productId, status: "invalid_quantity" };
  }
  if (!UUID_RE.test(item.productId)) {
    return { key: item.key, productId: item.productId, status: "sample" };
  }
  if (!db) {
    return { key: item.key, productId: item.productId, status: "unavailable" };
  }
  if (
    db.stock_status === "out_of_stock" ||
    (db.stock_quantity !== null && db.stock_quantity <= 0)
  ) {
    return {
      key: item.key,
      productId: item.productId,
      status: "out_of_stock",
      name: db.name,
      slug: db.slug,
      referenceCode: db.reference_code,
    };
  }
  if (
    db.stock_quantity !== null &&
    item.quantity > db.stock_quantity
  ) {
    return {
      key: item.key,
      productId: item.productId,
      status: "insufficient_stock",
      name: db.name,
      slug: db.slug,
      referenceCode: db.reference_code,
      availableQuantity: db.stock_quantity,
    };
  }

  const availableSizes = Array.isArray(db.sizes)
    ? db.sizes.filter((s): s is string => typeof s === "string" && s.length > 0)
    : [];
  if (availableSizes.length > 0 && !availableSizes.includes(item.size)) {
    return {
      key: item.key,
      productId: item.productId,
      status: "invalid_variant",
      name: db.name,
      slug: db.slug,
      referenceCode: db.reference_code,
      variantMessage: `Selected size "${item.size}" is no longer available for this design. Please remove it and choose an available size.`,
    };
  }

  const availableColorNames = Array.isArray(db.colors)
    ? db.colors
        .map((c) => (c && typeof c.name === "string" ? c.name : ""))
        .filter((name) => name.length > 0)
    : [];
  if (availableColorNames.length > 0 && !availableColorNames.includes(item.colorName)) {
    return {
      key: item.key,
      productId: item.productId,
      status: "invalid_variant",
      name: db.name,
      slug: db.slug,
      referenceCode: db.reference_code,
      variantMessage: `Selected colour "${item.colorName}" is no longer available for this design. Please remove it and choose an available colour.`,
    };
  }

  const dbPriceInr = db.price_inr === null ? null : Number(db.price_inr);
  const priceChanged = item.priceInr !== dbPriceInr;

  if (dbPriceInr === null) {
    return {
      key: item.key,
      productId: item.productId,
      status: "unpriced",
      name: db.name,
      slug: db.slug,
      referenceCode: db.reference_code,
      priceInr: null,
      priceNote: db.price_note,
      previousPriceInr: item.priceInr,
      priceChanged,
    };
  }

  return {
    key: item.key,
    productId: item.productId,
    status: "valid",
    name: db.name,
    slug: db.slug,
    referenceCode: db.reference_code,
    priceInr: dbPriceInr,
    priceNote: db.price_note,
    previousPriceInr: item.priceInr,
    priceChanged,
  };
}
