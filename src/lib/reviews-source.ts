import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { CATALOG_TAG } from "@/lib/catalog-source";
import { getSupabasePublicEnv } from "@/lib/supabase/env";
import { createPublicClient } from "@/lib/supabase/public";
import { isMissingSchema } from "@/lib/listing";

export interface PublicReview {
  id: string;
  rating: number;
  title: string | null;
  body: string | null;
  author_name: string;
  verified_purchase: boolean;
  created_at: string;
}

export type ReviewList =
  | { state: "ok"; reviews: PublicReview[] }
  | { state: "disabled" }
  | { state: "error" };

/**
 * Approved reviews only, read with the anonymous client (which is granted only these
 * columns). Moderation actions call updateTag(CATALOG_TAG).
 */
export async function getApprovedReviews(productId: string): Promise<ReviewList> {
  "use cache";
  cacheTag(CATALOG_TAG);
  cacheLife("minutes");

  if (!getSupabasePublicEnv()) return { state: "disabled" };
  try {
    const { data, error } = await createPublicClient()
      .from("reviews")
      .select("id, rating, title, body, author_name, verified_purchase, created_at")
      .eq("product_id", productId)
      .eq("is_approved", true)
      .order("created_at", { ascending: false })
      .limit(100)
      .returns<PublicReview[]>();
    if (error) return isMissingSchema(error) ? { state: "disabled" } : { state: "error" };
    return { state: "ok", reviews: data ?? [] };
  } catch {
    return { state: "error" };
  }
}
