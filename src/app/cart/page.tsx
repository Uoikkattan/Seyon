"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { verifyCartItemsAction } from "@/app/cart/actions";
import { EditorialVisual } from "@/components/ui/EditorialVisual";
import { WhatsAppAction } from "@/components/ui/WhatsAppAction";
import { useCart, type VerifiedProductUpdate } from "@/context/CartContext";
import type {
  CartItemStatus,
  VerifiedCartItemResult,
} from "@/lib/cart-verification";
import { buildCartWhatsAppMessage } from "@/lib/whatsapp";

interface PriceNotice {
  key: string;
  name: string;
  from: number | null;
  to: number | null;
  priceNote: string;
}

const STATUS_MESSAGES: Record<Exclude<CartItemStatus, "valid">, (r: VerifiedCartItemResult) => string> = {
  sample: () => "Sample showcase item — not available for online checkout. Please remove it to proceed.",
  unavailable: () => "This design is no longer published or available. Please remove it to proceed.",
  out_of_stock: () => "Currently out of stock. Please remove it to proceed.",
  insufficient_stock: (r) =>
    `Only ${r.availableQuantity ?? 0} left in stock. Please reduce quantity to proceed.`,
  invalid_variant: (r) =>
    r.variantMessage ||
    "Selected size or colour is no longer available for this design. Please remove it to proceed.",
  unpriced: () =>
    "Price confirmed upon consultation — not eligible for priced online checkout. Please remove it or enquire via Custom Stitching.",
  invalid_quantity: () => "Quantity must be a whole number between 1 and 99.",
};

function formatPriceLabel(price: number | null, fallback: string) {
  return price !== null ? `₹${price.toLocaleString("en-IN")}` : fallback;
}

export default function CartPage() {
  const {
    items,
    totalQuantity,
    pricedSubtotal,
    hasUnpricedItems,
    updateQuantity,
    removeItem,
    syncVerifiedItems,
    clearCart,
  } = useCart();

  const [verifiedSignature, setVerifiedSignature] = useState<string>("");
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [resultMap, setResultMap] = useState<Record<string, VerifiedCartItemResult>>({});
  const [priceNotices, setPriceNotices] = useState<PriceNotice[]>([]);
  const [retryToken, setRetryToken] = useState(0);

  const verificationSignature = useMemo(
    () =>
      items
        .map((i) => `${i.key}:${i.productId}:${i.quantity}:${i.priceInr ?? "null"}`)
        .join("|"),
    [items]
  );

  const verifying =
    items.length > 0 && verifiedSignature !== verificationSignature && !verifyError;
  const verifiedOk =
    items.length === 0 || (verifiedSignature === verificationSignature && !verifyError);

  useEffect(() => {
    let cancelled = false;
    if (items.length === 0) return;

    verifyCartItemsAction(
      items.map((i) => ({
        key: i.key,
        productId: i.productId,
        size: i.size,
        colorName: i.colorName,
        quantity: i.quantity,
        priceInr: i.priceInr,
      }))
    )
      .then((res) => {
        if (cancelled) return;
        if (!res.ok) {
          setVerifyError(
            res.error || "Could not verify your shopping bag with Supabase."
          );
          setResultMap({});
          return;
        }

        const nextMap: Record<string, VerifiedCartItemResult> = {};
        const updates: VerifiedProductUpdate[] = [];
        const notices: PriceNotice[] = [];

        for (const r of res.results) {
          nextMap[r.key] = r;
          if (
            (r.status === "valid" || r.status === "unpriced") &&
            r.name &&
            r.slug &&
            r.referenceCode
          ) {
            updates.push({
              productId: r.productId,
              name: r.name,
              slug: r.slug,
              referenceCode: r.referenceCode,
              priceInr: r.priceInr ?? null,
              priceNote: r.priceNote ?? "Price confirmed upon consultation",
            });
            if (r.priceChanged) {
              notices.push({
                key: r.key,
                name: r.name,
                from: r.previousPriceInr ?? null,
                to: r.priceInr ?? null,
                priceNote: r.priceNote ?? "Price confirmed upon consultation",
              });
            }
          }
        }

        setVerifyError(null);
        setResultMap(nextMap);
        setVerifiedSignature(verificationSignature);
        if (notices.length > 0) {
          setPriceNotices(notices);
        }
        if (updates.length > 0) {
          syncVerifiedItems(updates);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setVerifyError(
          "Could not verify product availability with Supabase right now. Please try again."
        );
      });

    return () => {
      cancelled = true;
    };
  }, [verificationSignature, retryToken, items, syncVerifiedItems]);

  const blockingIssuesCount = items.filter((item) => {
    const r = resultMap[item.key];
    return r && r.status !== "valid";
  }).length;

  const canCheckout =
    items.length > 0 &&
    !verifying &&
    verifiedOk &&
    !verifyError &&
    blockingIssuesCount === 0 &&
    items.every((item) => {
      const r = resultMap[item.key];
      return r?.status === "valid";
    });

  const cartWhatsAppMessage = useMemo(() => {
    if (!canCheckout) return null;
    const verifiedItems = items
      .map((item) => {
        const r = resultMap[item.key];
        if (!r || r.status !== "valid" || typeof r.priceInr !== "number") {
          return null;
        }
        return {
          name: r.name ?? item.name,
          referenceCode: r.referenceCode ?? item.referenceCode,
          size: item.size,
          colorName: item.colorName,
          quantity: item.quantity,
          unitPriceInr: r.priceInr,
          customizationNote: item.customizationNote,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (verifiedItems.length !== items.length) return null;
    const verifiedSubtotal = verifiedItems.reduce(
      (sum, it) => sum + it.unitPriceInr * it.quantity,
      0
    );
    return buildCartWhatsAppMessage({
      items: verifiedItems,
      subtotalInr: verifiedSubtotal,
    });
  }, [canCheckout, items, resultMap]);

  return (
    <div className="bg-ivory">
      <section className="border-b border-beige bg-ivory-soft py-12 sm:py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-wine">
            Shopping Bag
          </p>
          <h1 className="mt-2 font-serif text-4xl text-charcoal sm:text-5xl">
            Your Selected Silhouettes
          </h1>
          <p className="mt-3 text-sm text-charcoal-muted">
            Saved in your browser and verified against live SEYON studio
            availability and pricing.
          </p>
        </div>
      </section>

      <section className="py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {items.length === 0 ? (
            <div className="border border-beige bg-ivory-soft px-6 py-16 text-center space-y-5">
              <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-wine">
                Empty Bag
              </p>
              <h2 className="font-serif text-3xl text-charcoal">
                Your shopping bag is currently empty.
              </h2>
              <p className="mx-auto max-w-md text-sm text-charcoal-muted">
                Explore our curated collections or submit a custom stitching
                brief for a bespoke piece.
              </p>
              <div className="flex flex-col items-center justify-center gap-3 pt-2 sm:flex-row">
                <Link
                  href="/collections"
                  className="bg-wine px-7 py-3.5 text-xs font-medium uppercase tracking-[0.2em] text-ivory hover:bg-wine-deep"
                >
                  Continue Shopping
                </Link>
                <Link
                  href="/custom-stitching"
                  className="border border-charcoal/30 bg-white px-7 py-3.5 text-xs font-medium uppercase tracking-[0.2em] text-charcoal hover:border-wine hover:text-wine"
                >
                  Request Custom Stitching
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {verifyError && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-3 border border-wine/40 bg-white px-5 py-4 text-sm text-wine"
                >
                  <p>{verifyError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setVerifyError(null);
                      setRetryToken((t) => t + 1);
                    }}
                    className="border border-wine px-4 py-1.5 text-xs font-medium uppercase tracking-[0.16em] text-wine hover:bg-wine hover:text-ivory cursor-pointer"
                  >
                    Retry verification
                  </button>
                </div>
              )}

              {priceNotices.length > 0 && (
                <div
                  role="status"
                  className="border border-beige bg-ivory-soft px-5 py-4 text-sm text-charcoal space-y-1"
                >
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs font-medium uppercase tracking-[0.18em] text-wine">
                      Price Updated from Live Studio Catalogue
                    </p>
                    <button
                      type="button"
                      onClick={() => setPriceNotices([])}
                      className="text-xs text-charcoal-muted underline underline-offset-4 hover:text-wine cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                  <ul className="list-disc pl-5 text-xs text-charcoal-muted space-y-0.5">
                    {priceNotices.map((n) => (
                      <li key={n.key}>
                        <span className="font-medium text-charcoal">{n.name}</span>:{" "}
                        {formatPriceLabel(n.from, "Consultation")} &rarr;{" "}
                        {formatPriceLabel(n.to, n.priceNote)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
                {/* Cart Items List */}
                <div className="lg:col-span-8 space-y-4">
                  <div className="flex items-center justify-between border-b border-beige pb-3 text-xs text-charcoal-muted">
                    <span>
                      {totalQuantity} {totalQuantity === 1 ? "item" : "items"} in
                      bag{verifying ? " · Verifying availability…" : ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPriceNotices([]);
                        clearCart();
                      }}
                      className="uppercase tracking-[0.16em] text-wine hover:underline cursor-pointer"
                    >
                      Clear Bag
                    </button>
                  </div>

                  {items.map((item) => {
                    const verified = resultMap[item.key];
                    const hasIssue = verified && verified.status !== "valid";
                    const issueText =
                      hasIssue && verified.status !== "valid"
                        ? STATUS_MESSAGES[verified.status](verified)
                        : null;

                    return (
                      <article
                        key={item.key}
                        className={`grid grid-cols-1 gap-5 border bg-white p-5 sm:grid-cols-12 sm:items-center ${
                          hasIssue ? "border-wine/50" : "border-beige"
                        }`}
                      >
                        <div className="sm:col-span-3">
                          <Link href={`/products/${item.slug}`} className="block">
                            <EditorialVisual
                              src={item.imageUrl}
                              alt={item.name}
                              motif={item.motif}
                              label="Design"
                              aspectClass="aspect-[4/5]"
                              variant="beige"
                            />
                          </Link>
                        </div>

                        <div className="sm:col-span-9 flex flex-col justify-between gap-4">
                          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                            <div className="space-y-1">
                              <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-wine">
                                {item.categoryName} &bull; {item.referenceCode}
                              </p>
                              <Link
                                href={`/products/${item.slug}`}
                                className="font-serif text-2xl text-charcoal hover:text-wine transition-colors"
                              >
                                {item.name}
                              </Link>
                              <div className="flex flex-wrap items-center gap-3 text-xs text-charcoal-muted pt-1">
                                <span>Size: {item.size}</span>
                                <span>&bull;</span>
                                <span className="inline-flex items-center gap-1.5">
                                  <span
                                    style={{ backgroundColor: item.colorHex }}
                                    className="h-3 w-3 rounded-full border border-charcoal/25"
                                  />
                                  Colour: {item.colorName}
                                </span>
                              </div>
                              {item.customizationNote && (
                                <p className="text-xs text-charcoal-muted pt-1">
                                  Note: {item.customizationNote}
                                </p>
                              )}
                            </div>

                            <p className="text-sm font-medium text-charcoal shrink-0">
                              {item.priceInr !== null
                                ? `₹${(item.priceInr * item.quantity).toLocaleString("en-IN")}`
                                : item.priceNote}
                            </p>
                          </div>

                          {issueText && (
                            <p
                              role="alert"
                              className="border border-wine/30 bg-ivory-soft px-3 py-2 text-xs text-wine"
                            >
                              {issueText}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-beige/70 pt-3">
                            <div className="inline-flex items-center border border-beige bg-ivory-soft">
                              <button
                                type="button"
                                disabled={item.quantity <= 1}
                                onClick={() =>
                                  updateQuantity(item.key, item.quantity - 1)
                                }
                                aria-label={`Decrease quantity for ${item.name}`}
                                className="h-9 w-9 text-base text-charcoal hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                              >
                                &minus;
                              </button>
                              <span
                                aria-label={`Quantity for ${item.name}`}
                                className="w-10 text-center text-xs font-medium text-charcoal"
                              >
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                disabled={item.quantity >= 99}
                                onClick={() =>
                                  updateQuantity(item.key, item.quantity + 1)
                                }
                                aria-label={`Increase quantity for ${item.name}`}
                                className="h-9 w-9 text-base text-charcoal hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                              >
                                +
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => removeItem(item.key)}
                              className="text-xs font-medium uppercase tracking-[0.16em] text-charcoal-muted hover:text-wine underline underline-offset-4 cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {/* Order Summary Column */}
                <aside className="lg:col-span-4">
                  <div className="sticky top-28 border border-beige bg-ivory-soft p-6 space-y-5">
                    <h2 className="font-serif text-2xl text-charcoal border-b border-beige pb-3">
                      Bag Summary
                    </h2>

                    <div className="space-y-3 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="text-charcoal-muted">
                          Selected Pieces
                        </span>
                        <span className="font-medium text-charcoal">
                          {totalQuantity}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-4">
                        <span className="text-charcoal-muted">Subtotal</span>
                        <span className="font-medium text-charcoal text-right">
                          {pricedSubtotal > 0
                            ? `₹${pricedSubtotal.toLocaleString("en-IN")}${
                                hasUnpricedItems ? " + consultation items" : ""
                              }`
                            : "Confirmed on consultation"}
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-charcoal-muted">Delivery</span>
                        <span className="text-xs text-charcoal-muted">
                          Confirmed at checkout
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-4 border-t border-beige pt-3 text-base">
                        <span className="font-serif text-xl text-charcoal">
                          Total
                        </span>
                        <span className="font-medium text-wine text-right">
                          {pricedSubtotal > 0
                            ? `₹${pricedSubtotal.toLocaleString("en-IN")}${
                                hasUnpricedItems ? " + consultation quotes" : ""
                              }`
                            : "Upon Consultation"}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-3 pt-2">
                      {canCheckout ? (
                        <Link
                          href="/checkout"
                          className="flex w-full items-center justify-center bg-wine px-6 py-4 text-xs font-medium uppercase tracking-[0.22em] text-ivory transition-colors hover:bg-wine-deep"
                        >
                          Proceed to Checkout
                        </Link>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="w-full bg-beige px-6 py-4 text-xs font-medium uppercase tracking-[0.22em] text-charcoal-muted cursor-not-allowed"
                        >
                          {verifying ? "Verifying Bag…" : "Proceed to Checkout"}
                        </button>
                      )}

                      {!verifying && blockingIssuesCount > 0 && (
                        <p className="text-xs text-wine">
                          Remove or update {blockingIssuesCount} unavailable{" "}
                          {blockingIssuesCount === 1 ? "item" : "items"} above to
                          proceed to checkout.
                        </p>
                      )}

                      {cartWhatsAppMessage && (
                        <WhatsAppAction
                          message={cartWhatsAppMessage}
                          buttonLabel="Share Bag via WhatsApp"
                          actionNote="Opening WhatsApp shares your verified bag summary; sending is your action and does not place an order or reserve stock."
                        />
                      )}

                      <Link
                        href="/collections"
                        className="flex w-full items-center justify-center border border-charcoal/25 bg-white px-6 py-3.5 text-xs font-medium uppercase tracking-[0.2em] text-charcoal transition-colors hover:border-wine hover:text-wine"
                      >
                        Continue Shopping
                      </Link>
                    </div>
                  </div>
                </aside>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
