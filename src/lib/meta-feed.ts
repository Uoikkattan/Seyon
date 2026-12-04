/**
 * Builds the CSV product feed that Meta Commerce Manager fetches (docs/META_CATALOG.md).
 * Only real, published, priced products with a usable photograph are listed; nothing is
 * filled in with placeholder data.
 */

export interface FeedRow {
  id: string;
  slug: string;
  name: string;
  short_description: string;
  description: string;
  price_inr: number | string | null;
  compare_at_price_inr: number | string | null;
  stock_status: string;
  stock_quantity: number | null;
  categories: { name: string } | null;
  product_images: { storage_path: string; sort_order: number }[];
}

export const FEED_COLUMNS = [
  "id", "title", "description", "availability", "condition", "price", "sale_price",
  "link", "image_link", "additional_image_link", "brand", "product_type",
] as const;

type FeedItem = Record<(typeof FEED_COLUMNS)[number], string>;

export type ExclusionReason = "consultation" | "no_price" | "no_description" | "no_category" | "no_photo";

/** Meta accepts JPEG and PNG; the shop also stores WebP and AVIF, which are left out. */
const FEED_IMAGE_RE = /\.(jpe?g|png)$/i;

const plainText = (value: string) =>
  value.replace(/<[^>]*>/g, " ").replace(/https?:\/\/\S+/gi, " ").replace(/\s+/g, " ").trim();

const money = (value: number) => `${value.toFixed(2)} INR`;

export function feedItem(
  row: FeedRow,
  options: { siteUrl: string; brand: string; imageUrl: (storagePath: string) => string },
): { item: FeedItem } | { excluded: ExclusionReason } {
  // "By consultation" pieces have no fixed price to advertise.
  if (row.stock_status === "by_consultation") return { excluded: "consultation" };
  const price = row.price_inr === null ? NaN : Number(row.price_inr);
  if (!(price > 0)) return { excluded: "no_price" };
  const description = plainText(row.description) || plainText(row.short_description);
  if (!description) return { excluded: "no_description" };
  if (!row.categories) return { excluded: "no_category" };
  const images = [...row.product_images]
    .sort((a, b) => a.sort_order - b.sort_order)
    .filter((image) => FEED_IMAGE_RE.test(image.storage_path))
    .map((image) => options.imageUrl(image.storage_path));
  if (images.length === 0) return { excluded: "no_photo" };

  const was = row.compare_at_price_inr === null ? 0 : Number(row.compare_at_price_inr);
  const soldOut = row.stock_status === "out_of_stock" || (row.stock_quantity !== null && row.stock_quantity <= 0);

  return {
    item: {
      id: row.id,
      title: plainText(row.name).slice(0, 200),
      description: description.slice(0, 9999),
      // Made-to-order pieces can be ordered at checkout, so they count as in stock.
      availability: soldOut ? "out of stock" : "in stock",
      condition: "new",
      price: money(was > price ? was : price),
      sale_price: was > price ? money(price) : "",
      link: `${options.siteUrl}/products/${encodeURIComponent(row.slug)}`,
      image_link: images[0],
      additional_image_link: images.slice(1, 11).join(","),
      brand: options.brand,
      product_type: row.categories.name,
    },
  };
}

const cell = (value: string) => (/[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

export function buildMetaFeed(rows: FeedRow[], options: Parameters<typeof feedItem>[1]) {
  const lines: string[] = [FEED_COLUMNS.join(",")];
  let excluded = 0;
  for (const row of rows) {
    const result = feedItem(row, options);
    if ("excluded" in result) excluded += 1;
    else lines.push(FEED_COLUMNS.map((column) => cell(result.item[column])).join(","));
  }
  return { csv: `${lines.join("\r\n")}\r\n`, included: lines.length - 1, excluded };
}
