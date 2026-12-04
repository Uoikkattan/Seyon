import { connection } from "next/server";
import { productImageUrl } from "@/lib/catalog-source";
import { buildMetaFeed, type FeedRow } from "@/lib/meta-feed";
import { siteConfig } from "@/lib/site-config";
import { getSupabasePublicEnv } from "@/lib/supabase/env";
import { createPublicClient } from "@/lib/supabase/public";

const PAGE = 1000;
const MAX_PAGES = 20;

/**
 * Errors answer 503 rather than an empty file: an empty feed could make Meta remove
 * every product from the catalogue.
 */
const unavailable = (reason: string) =>
  new Response(reason, { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

/** Published products only, read with the anonymous key (row-level security applies). */
async function readRows(): Promise<FeedRow[] | null> {
  const supabase = createPublicClient();
  const rows: FeedRow[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { data, error } = await supabase
      .from("products")
      .select(
        "id, slug, name, short_description, description, price_inr, compare_at_price_inr, stock_status, stock_quantity, categories(name), product_images(storage_path, sort_order)",
      )
      .eq("is_published", true)
      .order("id")
      .range(page * PAGE, page * PAGE + PAGE - 1)
      .returns<FeedRow[]>();
    if (error || !data) return null;
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
  return null; // more products than the feed can list completely
}

export async function GET() {
  // Always answered at request time, so a failed read is never baked into the build.
  await connection();
  if (!siteConfig.siteUrl) return unavailable("The site address is not configured.");
  if (!getSupabasePublicEnv()) return unavailable("The product database is not configured.");

  let rows: FeedRow[] | null = null;
  try {
    rows = await readRows();
  } catch {
    rows = null;
  }
  if (!rows) {
    console.error("[meta-feed] product read failed");
    return unavailable("The product list could not be read.");
  }

  const feed = buildMetaFeed(rows, {
    siteUrl: siteConfig.siteUrl,
    brand: siteConfig.brandName,
    imageUrl: productImageUrl,
  });
  return new Response(feed.csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "X-Feed-Items": String(feed.included),
      "X-Feed-Excluded": String(feed.excluded),
    },
  });
}
