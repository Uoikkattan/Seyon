"use client";

import { useActionState } from "react";
import { deleteReviewAction, submitReviewAction } from "@/app/reviews/actions";

export interface OwnReview {
  id: string;
  rating: number;
  title: string | null;
  body: string | null;
  moderation_status: string;
}

const field = "w-full border border-beige bg-white px-3.5 py-2.5 text-sm text-charcoal focus:border-wine focus:outline-none";
const label = "mb-1.5 block text-[10px] font-medium uppercase tracking-[0.2em] text-charcoal";
const STATUS: Record<string, string> = {
  pending: "Waiting for approval — only you can see it.",
  approved: "Published. Editing it sends it back for approval.",
  rejected: "Not published. You can edit it and send it again.",
};

export function ReviewForm({ productId, own }: { productId: string; own: OwnReview | null }) {
  const [state, submit, saving] = useActionState(submitReviewAction, null);
  const [removal, remove, removing] = useActionState(deleteReviewAction, null);

  return (
    <div className="border border-beige bg-white p-5 sm:p-6">
      <h3 className="font-serif text-2xl text-charcoal">{own ? "Your review" : "Write a review"}</h3>
      {own && <p className="mt-1 text-xs text-charcoal-muted">{STATUS[own.moderation_status] ?? ""}</p>}
      <form key={own?.id ?? "new"} action={submit} className="mt-4 space-y-4">
        <input type="hidden" name="productId" value={productId} />
        <div>
          <label htmlFor="review-rating" className={label}>Rating</label>
          <select id="review-rating" name="rating" required defaultValue={own?.rating ?? ""} className={field}>
            <option value="" disabled>Choose…</option>
            {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} of 5</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="review-title" className={label}>Title (optional)</label>
          <input id="review-title" name="title" maxLength={120} defaultValue={own?.title ?? ""} className={field} />
        </div>
        <div>
          <label htmlFor="review-body" className={label}>Your review</label>
          <textarea id="review-body" name="body" required minLength={10} maxLength={2000} rows={4} defaultValue={own?.body ?? ""} className={field} />
        </div>
        <p className="text-xs text-charcoal-muted">Your first name is shown with an approved review.</p>
        <button type="submit" disabled={saving} className="bg-wine px-6 py-3 text-xs font-medium uppercase tracking-[0.2em] text-ivory hover:bg-wine-deep disabled:opacity-60">
          {saving ? "Sending…" : own ? "Update review" : "Send review"}
        </button>
      </form>
      {own && (
        <form action={remove} className="mt-3">
          <input type="hidden" name="id" value={own.id} />
          <button type="submit" disabled={removing} className="text-xs text-wine underline underline-offset-4 disabled:opacity-60">Remove my review</button>
        </form>
      )}
      {[state, removal].map((s, i) => s && (
        <p key={i} role={s.ok ? "status" : "alert"} className="mt-3 text-sm text-wine">{s.message}</p>
      ))}
    </div>
  );
}
