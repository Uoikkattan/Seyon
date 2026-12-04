/** True for ASCII control characters (including tab and newlines) and the backslash. */
function hasUnsafeCharacter(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code < 32 || code === 127 || code === 92) return true;
  }
  return false;
}

/**
 * Only allow same-site relative redirect targets (blocks open redirects).
 *
 * Browsers silently strip tab/newline characters from URLs and treat a backslash
 * like "/", so "/<TAB>/evil.example" would otherwise navigate off-site. Any such
 * character is rejected, and the result is confirmed to stay on the same origin
 * using the same URL parsing rules browsers use.
 */
export function safeNextPath(next: unknown, fallback = "/account"): string {
  if (typeof next !== "string" || next.length > 2000) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || hasUnsafeCharacter(next)) return fallback;
  try {
    const base = "https://same-origin.invalid";
    if (new URL(next, base).origin !== base) return fallback;
  } catch {
    return fallback;
  }
  return next;
}
