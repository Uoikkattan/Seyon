/** INR <-> paise conversion without floating-point arithmetic. */

export const MIN_PAISE = 100; // Razorpay minimum: INR 1.00
export const MAX_PAISE = 50_000_000; // INR 5,00,000 safety ceiling per order

export type PaiseResult = { ok: true; paise: number } | { ok: false; error: string };

/**
 * Converts a rupee amount (number or numeric string as returned by Postgres
 * `numeric`) to integer paise by string arithmetic. Rejects zero, negatives,
 * more than two decimals, exponent notation, and amounts outside the allowed range.
 */
export function inrToPaise(value: number | string | null | undefined): PaiseResult {
  if (value === null || value === undefined) return { ok: false, error: "Amount is missing." };
  const text = typeof value === "number" ? (Number.isFinite(value) ? String(value) : "") : value.trim();
  const m = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(text);
  if (!m) return { ok: false, error: "Amount is not a valid rupee value." };
  const paise = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0") || "0");
  if (!Number.isSafeInteger(paise) || paise < MIN_PAISE) {
    return { ok: false, error: "Amount is below the minimum payable amount." };
  }
  if (paise > MAX_PAISE) {
    return { ok: false, error: "Amount exceeds the maximum payable amount." };
  }
  return { ok: true, paise };
}

export function paiseToInr(paise: number): number {
  return paise / 100;
}

export function formatInrFromPaise(paise: number): string {
  return `₹${paiseToInr(paise).toLocaleString("en-IN", {
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}
