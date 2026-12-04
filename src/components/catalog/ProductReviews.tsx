import Link from "next/link";
import { Suspense } from "react";
import { ReviewForm, type OwnReview } from "@/components/catalog/ReviewForm";
import { getSessionUser } from "@/lib/auth/dal";
import { averageRating } from "@/lib/review-validation";
import type { ReviewList } from "@/lib/reviews-source";
import { createClient } from "@/lib/supabase/server";

/** Request-time part: depends on who is signed in. */
async function OwnReviewPanel({ productId, slug }: { productId: string; slug: string }) {
  const user = await getSessionUser();
  if (!user) {
    return (
      <p className="border border-beige bg-white p-5 text-sm text-charcoal-muted">
        <Link href={`/login?next=${encodeURIComponent(`/products/${slug}`)}`} className="text-wine underline underline-offset-4">Sign in</Link> to write a review.
      </p>
    );
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("reviews")
    .select("id, rating, title, body, moderation_status")
    .eq("product_id", productId)
    .eq("user_id", user.id)
    .maybeSingle<OwnReview>();
  if (error) return <p role="alert" className="text-sm text-wine">Your review could not be loaded.</p>;
  return <ReviewForm productId={productId} own={data} />;
}

export function ProductReviews({ productId, slug, list }: { productId: string; slug: string; list: ReviewList }) {
  if (list.state === "disabled") return null;
  const reviews = list.state === "ok" ? list.reviews : [];
  const average = averageRating(reviews.map((r) => r.rating));

  return (
    <section aria-labelledby="reviews-heading" className="mx-auto max-w-7xl border-t border-beige px-4 py-12 sm:px-6 lg:px-8">
      <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-wine">Customer Reviews</p>
      <h2 id="reviews-heading" className="mt-1 font-serif text-3xl text-charcoal">
        {average === null ? "Reviews" : `${average} of 5 from ${reviews.length} review${reviews.length === 1 ? "" : "s"}`}
      </h2>
      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7">
          {list.state === "error" ? (
            <p role="alert" className="text-sm text-wine">Reviews could not be loaded just now.</p>
          ) : reviews.length === 0 ? (
            <p className="text-sm text-charcoal-muted">There are no published reviews for this design yet.</p>
          ) : (
            <ul className="space-y-4">
              {reviews.map((r) => (
                <li key={r.id} className="border border-beige bg-white p-5">
                  <p className="text-xs text-charcoal-muted">
                    <span className="font-medium text-wine">{r.rating} of 5</span> · {r.author_name || "SEYON customer"}
                    {r.verified_purchase ? " · Verified purchase" : ""} · {new Date(r.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}
                  </p>
                  {r.title && <p className="mt-2 font-serif text-xl text-charcoal">{r.title}</p>}
                  {r.body && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-charcoal-muted">{r.body}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="lg:col-span-5">
          <Suspense fallback={<p className="text-sm text-charcoal-muted">Loading…</p>}>
            <OwnReviewPanel productId={productId} slug={slug} />
          </Suspense>
        </div>
      </div>
    </section>
  );
}
