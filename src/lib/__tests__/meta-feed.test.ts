/** Meta product feed: only real, complete products are listed, in Meta's formats. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { buildMetaFeed, FEED_COLUMNS, feedItem, type FeedRow } from "@/lib/meta-feed";
import { siteConfig } from "@/lib/site-config";

const options = { siteUrl: "https://shop.example", brand: "SEYON", imageUrl: (p: string) => `https://img.example/${p}` };
const row = (over: Partial<FeedRow> = {}): FeedRow => ({
  id: "11111111-2222-3333-4444-555555555555",
  slug: "test-blouse",
  name: "Test Blouse",
  short_description: "Short",
  description: "A test description.",
  price_inr: "1500",
  compare_at_price_inr: null,
  stock_status: "in_stock",
  stock_quantity: 3,
  categories: { name: "Designer Blouses" },
  product_images: [{ storage_path: "a/two.png", sort_order: 2 }, { storage_path: "a/one.jpg", sort_order: 1 }],
  ...over,
});
const item = (over: Partial<FeedRow> = {}) => {
  const result = feedItem(row(over), options);
  assert.ok("item" in result, JSON.stringify(result));
  return result.item;
};

test("meta feed: price, link, photos and availability use Meta's formats", () => {
  const out = item();
  assert.equal(out.price, "1500.00 INR");
  assert.equal(out.sale_price, "");
  assert.equal(out.link, "https://shop.example/products/test-blouse");
  assert.equal(out.image_link, "https://img.example/a/one.jpg");
  assert.equal(out.additional_image_link, "https://img.example/a/two.png");
  assert.equal(out.availability, "in stock");
  assert.equal(out.condition, "new");
});

test("meta feed: a discount becomes price plus a lower sale price", () => {
  const out = item({ compare_at_price_inr: 2000 });
  assert.equal(out.price, "2000.00 INR");
  assert.equal(out.sale_price, "1500.00 INR");
  assert.equal(item({ compare_at_price_inr: 1500 }).sale_price, "");
});

test("meta feed: sold-out and made-to-order availability", () => {
  assert.equal(item({ stock_status: "out_of_stock" }).availability, "out of stock");
  assert.equal(item({ stock_quantity: 0 }).availability, "out of stock");
  assert.equal(item({ stock_status: "made_to_order", stock_quantity: null }).availability, "in stock");
});

test("meta feed: incomplete products are left out, never filled in", () => {
  const reason = (over: Partial<FeedRow>) => {
    const result = feedItem(row(over), options);
    return "excluded" in result ? result.excluded : "listed";
  };
  assert.equal(reason({ stock_status: "by_consultation" }), "consultation");
  assert.equal(reason({ price_inr: null }), "no_price");
  assert.equal(reason({ price_inr: 0 }), "no_price");
  assert.equal(reason({ description: " ", short_description: "" }), "no_description");
  assert.equal(reason({ categories: null }), "no_category");
  assert.equal(reason({ product_images: [] }), "no_photo");
  assert.equal(reason({ product_images: [{ storage_path: "a/x.webp", sort_order: 1 }] }), "no_photo");
});

test("meta feed: CSV quoting, clean text and length limits", () => {
  const feed = buildMetaFeed(
    [row({ name: 'Blouse, "silk"', description: "<b>Soft</b>\nlining https://x.example/y" }), row({ price_inr: null })],
    options,
  );
  assert.equal(feed.included, 1);
  assert.equal(feed.excluded, 1);
  const [header, line] = feed.csv.trimEnd().split("\r\n");
  assert.equal(header, FEED_COLUMNS.join(","));
  assert.ok(line.includes('"Blouse, ""silk"""'));
  assert.ok(line.includes("Soft lining"));
  assert.ok(!line.includes("<b>") && !line.includes("x.example"));
  assert.equal(item({ name: "n".repeat(300) }).title.length, 200);
});

test("meta feed route: published database products only, and errors never produce an empty catalogue", () => {
  const route = fs.readFileSync(path.join(process.cwd(), "src/app/feeds/meta-catalog.csv/route.ts"), "utf8");
  assert.match(route, /\.eq\("is_published", true\)/);
  assert.match(route, /status: 503/);
  assert.doesNotMatch(route, /sampleProducts|getCatalog|SERVICE_ROLE|service-env/);
});

test("the official Instagram profile is the built-in default", () => {
  assert.equal(siteConfig.instagramHandle, "@seyon.threadline.designs");
  assert.equal(siteConfig.instagramUrl, "https://www.instagram.com/seyon.threadline.designs/");
});
