"use server";

import {
  evaluateCartItem,
  UUID_RE,
  type CartVerificationInput,
  type ProductDbRow,
  type VerifiedCartItemResult,
} from "@/lib/cart-verification";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createPublicClient } from "@/lib/supabase/public";

export interface VerifyCartResponse {
  ok: boolean;
  error?: string;
  results: VerifiedCartItemResult[];
}

export async function verifyCartItemsAction(
  items: CartVerificationInput[]
): Promise<VerifyCartResponse> {
  if (!Array.isArray(items)) {
    return { ok: false, error: "Invalid cart payload.", results: [] };
  }
  if (items.length === 0) {
    return { ok: true, results: [] };
  }
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: "Live product verification is unavailable because Supabase is not configured.",
      results: [],
    };
  }

  const validUuids = Array.from(
    new Set(items.map((it) => it.productId).filter((id) => UUID_RE.test(id)))
  );

  const productMap = new Map<string, ProductDbRow>();
  if (validUuids.length > 0) {
    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from("products")
      .select(
        "id, slug, reference_code, name, price_inr, price_note, stock_status, stock_quantity, sizes, colors"
      )
      .in("id", validUuids)
      .eq("is_published", true)
      .returns<ProductDbRow[]>();

    if (error) {
      return {
        ok: false,
        error: "Could not verify product availability and pricing with Supabase. Please try again.",
        results: [],
      };
    }

    for (const row of data ?? []) {
      productMap.set(row.id, row);
    }
  }

  const results = items.map((item) => evaluateCartItem(item, productMap.get(item.productId)));
  return { ok: true, results };
}
