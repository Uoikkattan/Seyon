"use server";

import { updateTag } from "next/cache";
import { getSessionUser } from "@/lib/auth/dal";
import { CATALOG_TAG } from "@/lib/catalog-source";
import { UUID_RE } from "@/lib/checkout-validation";
import { isMissingSchema } from "@/lib/listing";
import { TOO_MANY_REQUESTS, withinLimit } from "@/lib/request-limits";
import { parseReview } from "@/lib/review-validation";
import { createClient } from "@/lib/supabase/server";

export type ReviewActionState = { ok: boolean; message: string } | null;

const SIGN_IN = { ok: false, message: "Please sign in to write a review." };
const FAILED = { ok: false, message: "Your review could not be saved. Please try again." };

/**
 * Creates or replaces the signed-in customer's one review of a design. Publication,
 * the author name and the verified-purchase badge are set by the database.
 */
export async function submitReviewAction(_previous: ReviewActionState, formData: FormData): Promise<ReviewActionState> {
  const user = await getSessionUser();
  if (!user) return SIGN_IN;
  const parsed = parseReview(formData);
  if (!parsed.ok) return { ok: false, message: parsed.error };
  if (!(await withinLimit("review", user.id))) return { ok: false, message: TOO_MANY_REQUESTS };

  const { productId, rating, title, body } = parsed.review;
  const supabase = await createClient();
  const existing = await supabase.from("reviews").select("id").eq("product_id", productId).eq("user_id", user.id).maybeSingle();
  if (existing.error) return FAILED;
  const { data, error } = existing.data
    ? await supabase.from("reviews").update({ rating, title, body, is_approved: false }).eq("id", existing.data.id).select("id")
    : await supabase.from("reviews").insert({ product_id: productId, user_id: user.id, rating, title, body, is_approved: false }).select("id");
  if (error?.code === "23505") return { ok: false, message: "You have already reviewed this design. Reload the page to edit it." };
  if (error && isMissingSchema(error)) return { ok: false, message: "Reviews are not switched on yet." };
  if (error || !data?.length) return FAILED;
  updateTag(CATALOG_TAG);
  return { ok: true, message: "Thank you. Your review will appear once it has been approved." };
}

export async function deleteReviewAction(_previous: ReviewActionState, formData: FormData): Promise<ReviewActionState> {
  const user = await getSessionUser();
  if (!user) return SIGN_IN;
  const id = String(formData.get("id") ?? "");
  if (!UUID_RE.test(id)) return { ok: false, message: "Invalid review." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("reviews").delete().eq("id", id).eq("user_id", user.id).select("id");
  if (error || !data?.length) return { ok: false, message: "Your review could not be removed." };
  updateTag(CATALOG_TAG);
  return { ok: true, message: "Your review has been removed." };
}
