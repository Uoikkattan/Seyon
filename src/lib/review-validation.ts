/** Pure validation for customer reviews; the database enforces the same limits. */
import { UUID_RE } from "@/lib/checkout-validation";

export interface ReviewInput {
  productId: string;
  rating: number;
  title: string | null;
  body: string;
}

export function parseReview(formData: FormData): { ok: true; review: ReviewInput } | { ok: false; error: string } {
  const text = (name: string) => String(formData.get(name) ?? "").replace(/\r\n/g, "\n").trim();
  const productId = text("productId");
  const rating = Number(text("rating"));
  const title = text("title");
  const body = text("body");
  if (!UUID_RE.test(productId)) return { ok: false, error: "This design cannot be reviewed." };
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { ok: false, error: "Choose a rating from 1 to 5." };
  if (title.length > 120) return { ok: false, error: "The title must be 120 characters or fewer." };
  if (body.length < 10 || body.length > 2000) return { ok: false, error: "Write between 10 and 2000 characters." };
  return { ok: true, review: { productId, rating, title: title || null, body } };
}

export function averageRating(ratings: number[]): number | null {
  if (ratings.length === 0) return null;
  return Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10;
}
