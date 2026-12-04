"use client";

import {
  useActionState,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { verifyCartItemsAction } from "@/app/cart/actions";
import {
  placeOrderAction,
  type PlaceOrderState,
} from "@/app/checkout/actions";
import type { CustomerAddress } from "@/components/account/AddressesSection";
import { Field, fieldClass, ghostBtn, primaryBtn } from "@/components/admin/ui";
import { PaymentPanel } from "@/components/checkout/PaymentPanel";
import { EditorialVisual } from "@/components/ui/EditorialVisual";
import { WhatsAppAction } from "@/components/ui/WhatsAppAction";
import { useCart, type VerifiedProductUpdate } from "@/context/CartContext";
import type { VerifiedCartItemResult } from "@/lib/cart-verification";
import { buildOrderWhatsAppMessage } from "@/lib/whatsapp";

interface CheckoutUser {
  id: string;
  email: string;
  fullName: string;
  phone: string;
}

const INITIAL_STATE: PlaceOrderState = { ok: false };
const IDEMPOTENCY_STORAGE_KEY = "seyon_checkout_idem_v1";
const UUID_V_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const memoryKeys = new Map<string, string>();
const subscribeNoop = () => () => {};

function readOrCreateIdempotencyKey(signature: string): string {
  // An empty bag (including the moment before the stored cart is read) must not
  // overwrite the key saved for a real bag.
  if (!signature) return "";
  try {
    const raw = sessionStorage.getItem(IDEMPOTENCY_STORAGE_KEY);
    const stored = raw ? (JSON.parse(raw) as { sig?: string; key?: string }) : null;
    if (stored?.sig === signature && stored.key && UUID_V_RE.test(stored.key)) {
      return stored.key;
    }
    const key = crypto.randomUUID();
    sessionStorage.setItem(IDEMPOTENCY_STORAGE_KEY, JSON.stringify({ sig: signature, key }));
    return key;
  } catch {
    // sessionStorage unavailable: stable per-signature key in memory
    let key = memoryKeys.get(signature);
    if (!key) {
      key = crypto.randomUUID();
      memoryKeys.set(signature, key);
    }
    return key;
  }
}

export function CheckoutClient({
  user,
  savedAddresses,
}: {
  user: CheckoutUser;
  savedAddresses: CustomerAddress[];
}) {
  const { items, totalQuantity, syncVerifiedItems, clearCart } = useCart();

  const defaultAddr =
    savedAddresses.find((a) => a.is_default)?.id ?? savedAddresses[0]?.id ?? "new";
  const [addressMode, setAddressMode] = useState<string>(defaultAddr);
  const [verifiedSignature, setVerifiedSignature] = useState<string>("");
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [resultMap, setResultMap] = useState<Record<string, VerifiedCartItemResult>>({});
  const [priceUpdates, setPriceUpdates] = useState<string[]>([]);
  const [retryToken, setRetryToken] = useState(0);

  const [state, formAction, pending] = useActionState(
    placeOrderAction,
    INITIAL_STATE
  );

  // Phase E: the cart is NOT cleared when the order is placed (payment is still
  // outstanding). It is cleared only after the server has verified the payment.
  const [paid, setPaid] = useState(false);
  const handlePaid = () => {
    try {
      sessionStorage.removeItem(IDEMPOTENCY_STORAGE_KEY);
    } catch {
      /* storage unavailable */
    }
    setPaid(true);
    clearCart();
  };
  const handleStartOver = () => {
    try {
      sessionStorage.removeItem(IDEMPOTENCY_STORAGE_KEY);
    } catch {
      /* storage unavailable */
    }
    window.location.reload();
  };

  const verificationSignature = useMemo(
    () =>
      items
        .map(
          (i) =>
            `${i.key}:${i.productId}:${i.size}:${i.colorName}:${i.quantity}:${i.priceInr ?? "null"}`
        )
        .join("|"),
    [items]
  );

  // One idempotency key per distinct bag, kept stable across reloads (sessionStorage)
  // so an unpaid pending order is replayed instead of duplicated. Read through
  // useSyncExternalStore so server render and hydration stay consistent.
  const idempotencyKey = useSyncExternalStore(
    subscribeNoop,
    () => readOrCreateIdempotencyKey(verificationSignature),
    () => ""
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
            res.error || "Could not verify product availability with Supabase."
          );
          setResultMap({});
          return;
        }

        const nextMap: Record<string, VerifiedCartItemResult> = {};
        const updates: VerifiedProductUpdate[] = [];
        const notices: string[] = [];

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
              const fromLabel =
                r.previousPriceInr !== null && r.previousPriceInr !== undefined
                  ? `₹${r.previousPriceInr.toLocaleString("en-IN")}`
                  : "Consultation";
              const toLabel =
                r.priceInr !== null && r.priceInr !== undefined
                  ? `₹${r.priceInr.toLocaleString("en-IN")}`
                  : r.priceNote ?? "Consultation";
              notices.push(`${r.name}: ${fromLabel} → ${toLabel}`);
            }
          }
        }

        setVerifyError(null);
        setResultMap(nextMap);
        setVerifiedSignature(verificationSignature);
        if (notices.length > 0) setPriceUpdates(notices);
        if (updates.length > 0) syncVerifiedItems(updates);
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

  const invalidItems = items.filter((item) => {
    const r = resultMap[item.key];
    return r && r.status !== "valid";
  });

  const verifiedSubtotal = items.reduce((sum, item) => {
    const r = resultMap[item.key];
    if (r?.status === "valid" && typeof r.priceInr === "number") {
      return sum + r.priceInr * item.quantity;
    }
    return sum;
  }, 0);

  const canSubmit =
    items.length > 0 &&
    !verifying &&
    verifiedOk &&
    !verifyError &&
    invalidItems.length === 0 &&
    items.every((item) => resultMap[item.key]?.status === "valid");

  const cartPayload = useMemo(
    () =>
      JSON.stringify(
        items.map((i) => ({
          key: i.key,
          productId: i.productId,
          size: i.size,
          colorName: i.colorName,
          customizationNote: i.customizationNote,
          quantity: i.quantity,
          priceInr: resultMap[i.key]?.priceInr ?? i.priceInr,
        }))
      ),
    [items, resultMap]
  );

  if (state.ok && state.order) {
    const { orderNumber, subtotalInr, summary } = state.order;
    const orderWhatsAppMessage = buildOrderWhatsAppMessage({
      orderNumber,
      customerName: summary.contact.fullName,
      contactPhone: summary.contact.phone,
      items: summary.items,
      subtotalInr,
      deliveryAddress: summary.address,
    });
    return (
      <section
        aria-label="Order confirmation"
        className="border border-beige bg-white p-6 sm:p-8 space-y-6"
      >
        <div className="border-b border-beige pb-5 space-y-2">
          <p className="text-[10px] font-medium uppercase tracking-[0.26em] text-wine">
            {paid ? "Payment Confirmed" : "Order Placed · Payment Pending"}
          </p>
          <h2 className="font-serif text-3xl text-charcoal">
            Thank you, {summary.contact.fullName}
          </h2>
          <p className="text-sm text-charcoal-muted">
            Your order{" "}
            <span className="font-medium text-charcoal">{orderNumber}</span> has
            been saved to your SEYON account with status{" "}
            <span className="font-medium text-charcoal">
              {paid ? "Confirmed" : "Pending"}
            </span>
            {paid ? "." : " until your payment is completed."}
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 text-sm">
          <div>
            <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-wine">
              Customer Contact
            </p>
            <p className="mt-1 font-medium text-charcoal">
              {summary.contact.fullName}
            </p>
            <p className="text-charcoal-muted">{summary.contact.email}</p>
            <p className="text-charcoal-muted">{summary.contact.phone}</p>
            {summary.contact.customerNote && (
              <p className="mt-1 text-xs text-charcoal-muted">
                Note: {summary.contact.customerNote}
              </p>
            )}
          </div>
          <div>
            <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-wine">
              Delivery Address
            </p>
            <p className="mt-1 font-medium text-charcoal">
              {summary.address.recipientName}
            </p>
            <p className="text-charcoal-muted">
              {summary.address.line1}
              {summary.address.line2 ? `, ${summary.address.line2}` : ""},{" "}
              {summary.address.city}, {summary.address.state}{" "}
              {summary.address.postalCode}, {summary.address.country}
            </p>
            <p className="text-charcoal-muted">{summary.address.phone}</p>
          </div>
        </div>

        <div className="border-t border-beige pt-4 space-y-3">
          <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-wine">
            Ordered Designs
          </p>
          <ul className="divide-y divide-beige text-sm">
            {summary.items.map((item) => (
              <li
                key={item.key}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div>
                  <p className="font-medium text-charcoal">{item.name}</p>
                  <p className="text-xs text-charcoal-muted">
                    {item.referenceCode} · Size: {item.size} · Colour:{" "}
                    {item.colorName} · Qty: {item.quantity}
                  </p>
                </div>
                <p className="font-medium text-charcoal">
                  ₹{item.lineTotalInr.toLocaleString("en-IN")}
                </p>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between border-t border-beige pt-3 text-base">
            <span className="font-serif text-xl text-charcoal">
              Order Subtotal
            </span>
            <span className="font-medium text-wine">
              ₹{subtotalInr.toLocaleString("en-IN")}
            </span>
          </div>
        </div>

        <PaymentPanel
          orderId={state.order.orderId}
          orderNumber={orderNumber}
          customer={{
            name: summary.contact.fullName,
            email: summary.contact.email,
            phone: summary.contact.phone,
          }}
          onPaid={handlePaid}
          onStartOver={handleStartOver}
        />

        <div className="border-t border-beige pt-4">
          <WhatsAppAction
            message={orderWhatsAppMessage}
            buttonLabel="Open Order Summary in WhatsApp"
            actionNote="Opening WhatsApp prepares your order summary; sending it is your action. Your order is already saved as Pending."
          />
        </div>

        <div className="flex flex-wrap gap-3 pt-2">
          <Link href="/account" className={primaryBtn}>
            View Orders in My Account
          </Link>
          <Link href="/collections" className={ghostBtn}>
            Continue Shopping
          </Link>
        </div>
      </section>
    );
  }

  if (items.length === 0) {
    return (
      <div className="border border-beige bg-ivory-soft px-6 py-16 text-center space-y-5">
        <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-wine">
          Empty Bag
        </p>
        <h2 className="font-serif text-3xl text-charcoal">
          Your shopping bag is currently empty.
        </h2>
        <p className="mx-auto max-w-md text-sm text-charcoal-muted">
          Add a design to your shopping bag before proceeding to checkout.
        </p>
        <div className="flex flex-col items-center justify-center gap-3 pt-2 sm:flex-row">
          <Link href="/collections" className={primaryBtn}>
            Explore Collections
          </Link>
          <Link href="/cart" className={ghostBtn}>
            View Shopping Bag
          </Link>
        </div>
      </div>
    );
  }

  return (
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
            className={ghostBtn}
          >
            Retry verification
          </button>
        </div>
      )}

      {priceUpdates.length > 0 && (
        <div
          role="status"
          className="border border-beige bg-ivory-soft px-5 py-4 text-sm text-charcoal space-y-1"
        >
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-wine">
            Updated Catalogue Prices
          </p>
          <p className="text-xs text-charcoal-muted">
            Please review these updated prices before confirming checkout:
          </p>
          <ul className="list-disc pl-5 text-xs text-charcoal-muted">
            {priceUpdates.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}

      {state.error && (
        <div
          role="alert"
          className="border border-wine/40 bg-white px-5 py-4 text-sm text-wine"
        >
          {state.error.includes("Idempotency key") ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p>
                You already have an unpaid pending order for this bag with
                different details. Cancel it from My Account, or start a new
                checkout.
              </p>
              <button type="button" onClick={handleStartOver} className={ghostBtn}>
                Start a new checkout
              </button>
            </div>
          ) : (
            state.error
          )}
        </div>
      )}

      <form action={formAction} className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        <input type="hidden" name="cartPayload" value={cartPayload} />
        <input type="hidden" name="idempotencyKey" value={idempotencyKey} />

        {/* Left: Customer Details & Delivery Address */}
        <div className="lg:col-span-7 space-y-8">
          <section className="border border-beige bg-white p-6 space-y-5">
            <h2 className="font-serif text-2xl text-charcoal border-b border-beige pb-3">
              1. Customer Details
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name" htmlFor="customerName">
                <input
                  id="customerName"
                  name="customerName"
                  required
                  minLength={2}
                  maxLength={120}
                  defaultValue={user.fullName}
                  className={fieldClass}
                />
              </Field>
              <Field label="Email address" htmlFor="customerEmail">
                <input
                  id="customerEmail"
                  name="customerEmail"
                  type="email"
                  required
                  maxLength={160}
                  defaultValue={user.email}
                  className={fieldClass}
                />
              </Field>
              <Field label="Phone number" htmlFor="customerPhone">
                <input
                  id="customerPhone"
                  name="customerPhone"
                  type="tel"
                  required
                  maxLength={20}
                  defaultValue={user.phone}
                  placeholder="+91 9876543210"
                  className={fieldClass}
                />
              </Field>
              <Field label="Order note (optional)" htmlFor="customerNote">
                <input
                  id="customerNote"
                  name="customerNote"
                  maxLength={1000}
                  placeholder="Delivery timing or styling note"
                  className={fieldClass}
                />
              </Field>
            </div>
          </section>

          <section className="border border-beige bg-white p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-beige pb-3">
              <h2 className="font-serif text-2xl text-charcoal">
                2. Delivery Address
              </h2>
              <Link
                href="/account"
                className="text-xs uppercase tracking-[0.16em] text-wine underline underline-offset-4"
              >
                Manage saved addresses
              </Link>
            </div>

            {savedAddresses.length > 0 && (
              <div className="space-y-3">
                <p className="text-xs text-charcoal-muted">
                  Select a saved address or enter a different delivery address
                  for this checkout:
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {savedAddresses.map((a) => (
                    <label
                      key={a.id}
                      className={`block cursor-pointer border p-4 text-sm transition-colors ${
                        addressMode === a.id
                          ? "border-wine bg-ivory-soft"
                          : "border-beige bg-white hover:border-wine/50"
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="radio"
                          name="addressMode"
                          value={a.id}
                          checked={addressMode === a.id}
                          onChange={() => setAddressMode(a.id)}
                          className="mt-1 accent-wine"
                        />
                        <div>
                          <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-wine">
                            {a.label}
                            {a.is_default ? " · Default" : ""}
                          </p>
                          <p className="mt-1 font-medium text-charcoal">
                            {a.recipient_name}
                          </p>
                          <p className="text-xs text-charcoal-muted">
                            {a.line1}
                            {a.line2 ? `, ${a.line2}` : ""}, {a.city}, {a.state}{" "}
                            {a.postal_code}, {a.country}
                          </p>
                          <p className="text-xs text-charcoal-muted">{a.phone}</p>
                        </div>
                      </div>
                    </label>
                  ))}

                  <label
                    className={`block cursor-pointer border p-4 text-sm transition-colors ${
                      addressMode === "new"
                        ? "border-wine bg-ivory-soft"
                        : "border-beige bg-white hover:border-wine/50"
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="radio"
                        name="addressMode"
                        value="new"
                        checked={addressMode === "new"}
                        onChange={() => setAddressMode("new")}
                        className="mt-1 accent-wine"
                      />
                      <div>
                        <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-wine">
                          New Address
                        </p>
                        <p className="mt-1 font-medium text-charcoal">
                          Enter a new delivery address
                        </p>
                        <p className="text-xs text-charcoal-muted">
                          Used for this checkout only (not saved to your
                          profile).
                        </p>
                      </div>
                    </div>
                  </label>
                </div>
              </div>
            )}

            {savedAddresses.length === 0 && (
              <input type="hidden" name="addressMode" value="new" />
            )}

            {addressMode === "new" && (
              <div className="grid gap-4 pt-2 sm:grid-cols-2">
                <Field label="Recipient name" htmlFor="recipientName">
                  <input
                    id="recipientName"
                    name="recipientName"
                    required
                    maxLength={120}
                    defaultValue={user.fullName}
                    className={fieldClass}
                  />
                </Field>
                <Field label="Delivery phone" htmlFor="recipientPhone">
                  <input
                    id="recipientPhone"
                    name="recipientPhone"
                    type="tel"
                    required
                    maxLength={20}
                    defaultValue={user.phone}
                    placeholder="+91 9876543210"
                    className={fieldClass}
                  />
                </Field>
                <Field label="Address line 1" htmlFor="line1">
                  <input
                    id="line1"
                    name="line1"
                    required
                    maxLength={200}
                    className={fieldClass}
                  />
                </Field>
                <Field label="Address line 2 (optional)" htmlFor="line2">
                  <input
                    id="line2"
                    name="line2"
                    maxLength={200}
                    className={fieldClass}
                  />
                </Field>
                <Field label="City" htmlFor="city">
                  <input
                    id="city"
                    name="city"
                    required
                    maxLength={80}
                    className={fieldClass}
                  />
                </Field>
                <Field label="State" htmlFor="state">
                  <input
                    id="state"
                    name="state"
                    required
                    maxLength={80}
                    className={fieldClass}
                  />
                </Field>
                <Field
                  label="PIN code"
                  htmlFor="postalCode"
                  hint="6-digit Indian PIN code (e.g. 600001)"
                >
                  <input
                    id="postalCode"
                    name="postalCode"
                    required
                    pattern="[1-9][0-9]{5}"
                    maxLength={6}
                    inputMode="numeric"
                    title="Enter a valid 6-digit Indian PIN code"
                    className={fieldClass}
                  />
                </Field>
                <Field label="Country" htmlFor="country">
                  <input
                    id="country"
                    name="country"
                    defaultValue="India"
                    maxLength={60}
                    className={fieldClass}
                  />
                </Field>
              </div>
            )}
          </section>
        </div>

        {/* Right: Order Summary */}
        <aside className="lg:col-span-5">
          <div className="sticky top-28 border border-beige bg-ivory-soft p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-beige pb-3">
              <h2 className="font-serif text-2xl text-charcoal">
                Order Summary
              </h2>
              <span className="text-xs text-charcoal-muted">
                {totalQuantity} {totalQuantity === 1 ? "piece" : "pieces"}
              </span>
            </div>

            <ul className="divide-y divide-beige">
              {items.map((item) => {
                const verified = resultMap[item.key];
                const isValid = verified?.status === "valid";
                const unitPrice =
                  isValid && typeof verified.priceInr === "number"
                    ? verified.priceInr
                    : null;

                return (
                  <li key={item.key} className="flex gap-4 py-4">
                    <div className="w-16 shrink-0">
                      <EditorialVisual
                        src={item.imageUrl}
                        alt={item.name}
                        motif={item.motif}
                        label="Design"
                        aspectClass="aspect-[4/5]"
                        variant="beige"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1 text-xs">
                      <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-wine">
                        {item.referenceCode}
                      </p>
                      <p className="font-serif text-base text-charcoal">
                        {verified?.name ?? item.name}
                      </p>
                      <p className="text-charcoal-muted">
                        Size: {item.size} · Colour: {item.colorName} · Qty:{" "}
                        {item.quantity}
                      </p>
                      {item.customizationNote && (
                        <p className="text-charcoal-muted">
                          Note: {item.customizationNote}
                        </p>
                      )}
                      <p className="font-medium text-charcoal pt-0.5">
                        {unitPrice !== null
                          ? `₹${unitPrice.toLocaleString("en-IN")} × ${item.quantity} = ₹${(
                              unitPrice * item.quantity
                            ).toLocaleString("en-IN")}`
                          : verified
                            ? "Unavailable for checkout"
                            : "Verifying price…"}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>

            {invalidItems.length > 0 && (
              <div
                role="alert"
                className="border border-wine/40 bg-white p-3 text-xs text-wine space-y-1"
              >
                <p className="font-medium">
                  {invalidItems.length}{" "}
                  {invalidItems.length === 1 ? "item" : "items"} in your bag
                  cannot proceed to checkout.
                </p>
                <Link
                  href="/cart"
                  className="inline-block underline underline-offset-4"
                >
                  Return to Shopping Bag to review
                </Link>
              </div>
            )}

            <div className="space-y-2 border-t border-beige pt-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-charcoal-muted">Verified Subtotal</span>
                <span className="font-medium text-charcoal">
                  {verifying
                    ? "Verifying…"
                    : `₹${verifiedSubtotal.toLocaleString("en-IN")}`}
                </span>
              </div>
              <div className="flex items-center justify-between text-base border-t border-beige pt-3">
                <span className="font-serif text-xl text-charcoal">Total</span>
                <span className="font-medium text-wine">
                  {verifying
                    ? "Verifying…"
                    : `₹${verifiedSubtotal.toLocaleString("en-IN")}`}
                </span>
              </div>
            </div>

            <p className="border border-beige bg-white p-3 text-xs leading-relaxed text-charcoal-muted">
              Prices and availability are verified against the live SEYON studio
              catalogue when you place your order.
            </p>

            <div className="space-y-3">
              <button
                type="submit"
                disabled={!canSubmit || pending}
                className="w-full bg-wine px-6 py-4 text-xs font-medium uppercase tracking-[0.22em] text-ivory transition-colors hover:bg-wine-deep disabled:bg-beige disabled:text-charcoal-muted disabled:cursor-not-allowed cursor-pointer"
              >
                {pending
                  ? "Placing Order…"
                  : verifying
                    ? "Verifying Bag…"
                    : "Place Order"}
              </button>

              <Link
                href="/cart"
                className="flex w-full items-center justify-center border border-charcoal/25 bg-white px-6 py-3 text-xs font-medium uppercase tracking-[0.2em] text-charcoal transition-colors hover:border-wine hover:text-wine"
              >
                Back to Shopping Bag
              </Link>
            </div>
          </div>
        </aside>
      </form>
    </div>
  );
}
