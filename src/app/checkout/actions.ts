"use server";

import { requireUser } from "@/lib/auth/dal";
import { evaluateCartItem, type ProductDbRow } from "@/lib/cart-verification";
import {
  computeVerifiedSubtotal,
  UUID_RE,
  validateCheckoutAddress,
  validateCheckoutContact,
  type CheckoutAddressInput,
  type CheckoutContactInput,
} from "@/lib/checkout-validation";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createPublicClient } from "@/lib/supabase/public";
import { createClient } from "@/lib/supabase/server";

export interface VerifiedCheckoutItem {
  key: string;
  productId: string;
  name: string;
  referenceCode: string;
  size: string;
  colorName: string;
  customizationNote: string;
  quantity: number;
  unitPriceInr: number;
  lineTotalInr: number;
}

export interface VerifiedCheckoutSummary {
  contact: CheckoutContactInput;
  address: CheckoutAddressInput;
  addressSource: "saved" | "new";
  items: VerifiedCheckoutItem[];
  subtotalInr: number;
}

export interface PrepareCheckoutState {
  ok: boolean;
  error?: string;
  priceUpdated?: boolean;
  summary?: VerifiedCheckoutSummary;
}

export interface PlacedOrderResult {
  orderId: string;
  orderNumber: string;
  subtotalInr: number;
  summary: VerifiedCheckoutSummary;
}

export interface PlaceOrderState {
  ok: boolean;
  error?: string;
  priceUpdated?: boolean;
  order?: PlacedOrderResult;
}

interface SubmittedCartItem {
  key: string;
  productId: string;
  size: string;
  colorName: string;
  customizationNote: string;
  quantity: number;
  priceInr: number | null;
}

const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

async function validateAndPrepareCheckout(
  formData: FormData
): Promise<PrepareCheckoutState> {
  const user = await requireUser("/checkout");

  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: "Checkout is unavailable because Supabase is not configured.",
    };
  }

  const contactResult = validateCheckoutContact({
    fullName: s(formData, "customerName"),
    email: s(formData, "customerEmail"),
    phone: s(formData, "customerPhone"),
    customerNote: s(formData, "customerNote"),
  });
  if (!contactResult.ok) {
    return { ok: false, error: contactResult.error };
  }

  const addressMode = s(formData, "addressMode") || "new";
  let resolvedAddress: CheckoutAddressInput;
  let addressSource: "saved" | "new" = "new";

  if (addressMode !== "new") {
    if (!UUID_RE.test(addressMode)) {
      return { ok: false, error: "Invalid saved address selection." };
    }
    const supabaseUser = await createClient();
    const { data: addr, error: addrErr } = await supabaseUser
      .from("customer_addresses")
      .select("recipient_name, phone, line1, line2, city, state, postal_code, country")
      .eq("id", addressMode)
      .eq("user_id", user.id)
      .maybeSingle();

    if (addrErr || !addr) {
      return {
        ok: false,
        error: "Selected delivery address could not be found for your account.",
      };
    }

    const validatedSaved = validateCheckoutAddress({
      recipientName: addr.recipient_name,
      phone: addr.phone,
      line1: addr.line1,
      line2: addr.line2 ?? "",
      city: addr.city,
      state: addr.state,
      postalCode: addr.postal_code,
      country: addr.country,
    });
    if (!validatedSaved.ok) {
      return {
        ok: false,
        error: `Saved address needs attention: ${validatedSaved.error}`,
      };
    }
    resolvedAddress = validatedSaved.data;
    addressSource = "saved";
  } else {
    const validatedNew = validateCheckoutAddress({
      recipientName: s(formData, "recipientName"),
      phone: s(formData, "recipientPhone"),
      line1: s(formData, "line1"),
      line2: s(formData, "line2"),
      city: s(formData, "city"),
      state: s(formData, "state"),
      postalCode: s(formData, "postalCode"),
      country: s(formData, "country") || "India",
    });
    if (!validatedNew.ok) {
      return { ok: false, error: validatedNew.error };
    }
    resolvedAddress = validatedNew.data;
  }

  let submittedItems: SubmittedCartItem[] = [];
  try {
    const parsed = JSON.parse(s(formData, "cartPayload"));
    if (!Array.isArray(parsed) || parsed.length === 0 || parsed.length > 50) {
      return { ok: false, error: "Your shopping bag is empty or invalid." };
    }
    submittedItems = parsed.map((raw) => ({
      key: String(raw?.key ?? ""),
      productId: String(raw?.productId ?? ""),
      size: String(raw?.size ?? ""),
      colorName: String(raw?.colorName ?? ""),
      customizationNote: String(raw?.customizationNote ?? "").trim().slice(0, 500),
      quantity: Number(raw?.quantity),
      priceInr:
        raw?.priceInr === null || raw?.priceInr === undefined
          ? null
          : Number(raw.priceInr),
    }));
  } catch {
    return { ok: false, error: "Could not read your shopping bag items." };
  }

  const validUuids = Array.from(
    new Set(submittedItems.map((it) => it.productId).filter((id) => UUID_RE.test(id)))
  );
  if (validUuids.length === 0) {
    return {
      ok: false,
      error: "Only live published SEYON designs can be checked out.",
    };
  }

  const supabasePublic = createPublicClient();
  const { data: products, error: prodErr } = await supabasePublic
    .from("products")
    .select(
      "id, slug, reference_code, name, price_inr, price_note, stock_status, stock_quantity, sizes, colors"
    )
    .in("id", validUuids)
    .eq("is_published", true)
    .returns<ProductDbRow[]>();

  if (prodErr) {
    return {
      ok: false,
      error:
        "Could not verify product availability and pricing with Supabase. Please try again.",
    };
  }

  const productMap = new Map((products ?? []).map((p) => [p.id, p]));
  const verifiedItems: VerifiedCheckoutItem[] = [];
  let anyPriceChanged = false;

  for (const item of submittedItems) {
    const res = evaluateCartItem(item, productMap.get(item.productId));
    if (res.status !== "valid" || res.priceInr === null || res.priceInr === undefined) {
      const reason =
        res.status === "invalid_variant" && res.variantMessage
          ? res.variantMessage
          : res.status === "out_of_stock"
            ? `${res.name ?? "An item"} is currently out of stock.`
            : res.status === "insufficient_stock"
              ? `${res.name ?? "An item"} only has ${res.availableQuantity ?? 0} left in stock.`
              : res.status === "unpriced"
                ? `${res.name ?? "An item"} requires price confirmation upon consultation.`
                : res.status === "sample"
                  ? "Sample showcase items cannot be checked out online."
                  : res.status === "invalid_quantity"
                    ? "Each item quantity must be a whole number between 1 and 99."
                    : "One or more items in your bag are no longer available.";
      return { ok: false, error: reason };
    }

    if (res.priceChanged) {
      anyPriceChanged = true;
    }

    verifiedItems.push({
      key: item.key,
      productId: item.productId,
      name: res.name ?? "Design",
      referenceCode: res.referenceCode ?? "",
      size: item.size,
      colorName: item.colorName,
      customizationNote: item.customizationNote,
      quantity: item.quantity,
      unitPriceInr: res.priceInr,
      lineTotalInr: res.priceInr * item.quantity,
    });
  }

  if (anyPriceChanged) {
    return {
      ok: false,
      priceUpdated: true,
      error:
        "One or more product prices updated in our live studio catalogue. Please review the refreshed prices in your order summary and submit again.",
    };
  }

  const subtotalInr = computeVerifiedSubtotal(verifiedItems);

  return {
    ok: true,
    summary: {
      contact: contactResult.data,
      address: resolvedAddress,
      addressSource,
      items: verifiedItems,
      subtotalInr,
    },
  };
}

export async function prepareCheckoutAction(
  _prev: PrepareCheckoutState,
  formData: FormData
): Promise<PrepareCheckoutState> {
  return validateAndPrepareCheckout(formData);
}

interface CreateOrderRpcResult {
  order_id: string;
  order_number: string;
  subtotal_inr: number | string;
}

export async function placeOrderAction(
  _prev: PlaceOrderState,
  formData: FormData
): Promise<PlaceOrderState> {
  const idempotencyKey = s(formData, "idempotencyKey");
  if (!UUID_RE.test(idempotencyKey)) {
    return {
      ok: false,
      error: "Invalid checkout session token. Please refresh and try again.",
    };
  }

  const prepared = await validateAndPrepareCheckout(formData);
  if (!prepared.ok || !prepared.summary) {
    return {
      ok: false,
      error: prepared.error,
      priceUpdated: prepared.priceUpdated,
    };
  }

  const { summary } = prepared;
  const supabaseUser = await createClient();

  const rpcItems = summary.items.map((item) => ({
    product_id: item.productId,
    size: item.size,
    color: item.colorName,
    quantity: item.quantity,
  }));

  const rpcAddress = {
    recipient_name: summary.address.recipientName,
    phone: summary.address.phone,
    line1: summary.address.line1,
    line2: summary.address.line2 || null,
    city: summary.address.city,
    state: summary.address.state,
    postal_code: summary.address.postalCode,
    country: summary.address.country,
    customer_name: summary.contact.fullName,
    customer_email: summary.contact.email,
  };

  const { data, error } = await supabaseUser.rpc("create_customer_order", {
    p_items: rpcItems,
    p_shipping_address: rpcAddress,
    p_contact_phone: summary.contact.phone,
    p_customer_note: summary.contact.customerNote || null,
    p_idempotency_key: idempotencyKey,
  });

  if (error || !data) {
    const message = error?.message?.includes("Could not find the function")
      ? "Order creation RPC is not yet applied in Supabase. Please apply migration 20260101000006_create_order_rpc.sql first."
      : error?.message || "Could not place your order. Please try again.";
    return { ok: false, error: message };
  }

  const rpc = data as CreateOrderRpcResult;
  if (!rpc.order_id || !rpc.order_number) {
    return {
      ok: false,
      error: "Order could not be confirmed by the database. Please check My Account before retrying.",
    };
  }

  const trustedSubtotal = Number(rpc.subtotal_inr);

  return {
    ok: true,
    order: {
      orderId: rpc.order_id,
      orderNumber: rpc.order_number,
      subtotalInr: Number.isFinite(trustedSubtotal)
        ? trustedSubtotal
        : summary.subtotalInr,
      summary: {
        ...summary,
        subtotalInr: Number.isFinite(trustedSubtotal)
          ? trustedSubtotal
          : summary.subtotalInr,
      },
    },
  };
}
