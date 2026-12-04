import "server-only";

import { headers } from "next/headers";
import { clientAddress, createRateLimiter } from "./rate-limit";

const MINUTE = 60_000;
const rules = {
  login: { limit: 10, windowMs: 5 * MINUTE },
  register: { limit: 5, windowMs: 60 * MINUTE },
  passwordReset: { limit: 3, windowMs: 15 * MINUTE },
  enquiry: { limit: 5, windowMs: 10 * MINUTE },
  review: { limit: 10, windowMs: 60 * MINUTE },
} as const;

const limiters = Object.fromEntries(
  Object.entries(rules).map(([name, r]) => [
    name,
    { perClient: createRateLimiter(r), unknown: createRateLimiter({ ...r, limit: r.limit * 20 }) },
  ])
) as Record<keyof typeof rules, { perClient: ReturnType<typeof createRateLimiter>; unknown: ReturnType<typeof createRateLimiter> }>;

export const TOO_MANY_REQUESTS = "Too many attempts. Please wait a few minutes and try again.";

/**
 * True when this request is within the limit. Without a client address (no proxy in
 * front) all visitors share one bucket, so that bucket is deliberately much larger.
 */
export async function withinLimit(rule: keyof typeof rules, extraKey = ""): Promise<boolean> {
  const address = clientAddress(await headers());
  const bucket = limiters[rule];
  return address ? bucket.perClient.allow(`${address}|${extraKey}`) : bucket.unknown.allow(extraKey);
}
