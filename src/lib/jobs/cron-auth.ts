import { createHash, timingSafeEqual } from "node:crypto";

export const MIN_CRON_SECRET_LENGTH = 16;

export type CronCheck = "ok" | "not_configured" | "unauthorised";

/** `Authorization: Bearer <CRON_SECRET>`, compared in constant time. */
export function checkCronRequest(header: string | null, secret: string | undefined): CronCheck {
  const expected = secret?.trim() ?? "";
  if (expected.length < MIN_CRON_SECRET_LENGTH) return "not_configured";
  const given = header?.startsWith("Bearer ") ? header.slice(7) : "";
  const digest = (v: string) => createHash("sha256").update(v).digest();
  return given && timingSafeEqual(digest(given), digest(expected)) ? "ok" : "unauthorised";
}

/** Order expiry age in minutes; the database accepts 15 minutes to 7 days. */
export function expiryMinutes(raw: string | undefined): number {
  const n = Number(raw?.trim() || NaN);
  return Number.isInteger(n) && n >= 15 && n <= 10080 ? n : 60;
}
