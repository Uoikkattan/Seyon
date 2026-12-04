/** Pure helpers for paged, searchable lists (admin screens and the catalogue). */

export const PAYMENT_STATES = ["unpaid", "authorized", "paid", "failed", "refund_required", "refunded"] as const;
export const ORDER_STATUSES = ["pending", "confirmed", "in_production", "ready", "shipped", "delivered", "cancelled"] as const;
export const REVIEW_STATES = ["pending", "approved", "rejected"] as const;

export type Params = Record<string, string | string[] | undefined>;

export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
export const searchTerm = (v: string | string[] | undefined) => one(v).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 80);
export const choice = <T extends string>(v: string | string[] | undefined, allowed: readonly T[]): T | "" => {
  const s = one(v);
  return (allowed as readonly string[]).includes(s) ? (s as T) : "";
};
export function pageNumber(v: string | string[] | undefined): number {
  const n = Number(one(v) || "1");
  return Number.isInteger(n) && n >= 1 && n <= 10_000 ? n : 1;
}
export const pageCount = (total: number, size: number) => Math.max(1, Math.ceil(total / size));

/** Builds "path?a=b" from the non-empty entries; page 1 is left out. */
export function withQuery(path: string, query: Record<string, string | number | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === "" || (k === "page" && Number(v) <= 1)) continue;
    q.set(k, String(v));
  }
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}

/** True when the database has not had the newer migrations applied. */
export function isMissingSchema(error: { code?: string } | null | undefined): boolean {
  return !!error?.code && ["PGRST202", "PGRST204", "PGRST205", "42P01", "42703", "42883"].includes(error.code);
}
