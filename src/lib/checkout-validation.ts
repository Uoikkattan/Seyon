export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const PHONE_RE = /^[0-9+() -]{6,20}$/;
export const INDIAN_PIN_RE = /^[1-9][0-9]{5}$/;
export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface CheckoutContactInput {
  fullName: string;
  email: string;
  phone: string;
  customerNote: string;
}

export interface CheckoutAddressInput {
  recipientName: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export function validateCheckoutContact(
  input: CheckoutContactInput
): { ok: true; data: CheckoutContactInput } | { ok: false; error: string } {
  const fullName = input.fullName.trim();
  const email = input.email.trim().toLowerCase();
  const phone = input.phone.trim();
  const customerNote = input.customerNote.trim();

  if (fullName.length < 2 || fullName.length > 120) {
    return { ok: false, error: "Please enter your full name (2–120 characters)." };
  }
  if (!EMAIL_RE.test(email) || email.length > 160) {
    return { ok: false, error: "Please enter a valid email address." };
  }
  if (!PHONE_RE.test(phone)) {
    return { ok: false, error: "Please enter a valid phone number." };
  }
  if (customerNote.length > 1000) {
    return { ok: false, error: "Order note must be 1000 characters or fewer." };
  }

  return {
    ok: true,
    data: { fullName, email, phone, customerNote },
  };
}

export function validateCheckoutAddress(
  input: CheckoutAddressInput
): { ok: true; data: CheckoutAddressInput } | { ok: false; error: string } {
  const recipientName = input.recipientName.trim();
  const phone = input.phone.trim();
  const line1 = input.line1.trim();
  const line2 = input.line2.trim();
  const city = input.city.trim();
  const state = input.state.trim();
  const postalCode = input.postalCode.trim();
  const country = input.country.trim() || "India";

  if (!recipientName || recipientName.length > 120) {
    return { ok: false, error: "Please enter a valid recipient name." };
  }
  if (!PHONE_RE.test(phone)) {
    return { ok: false, error: "Please enter a valid delivery phone number." };
  }
  if (!line1 || line1.length > 200) {
    return { ok: false, error: "Please enter delivery address line 1." };
  }
  if (line2.length > 200) {
    return { ok: false, error: "Address line 2 must be 200 characters or fewer." };
  }
  if (!city || city.length > 80) {
    return { ok: false, error: "Please enter your city." };
  }
  if (!state || state.length > 80) {
    return { ok: false, error: "Please enter your state." };
  }
  if (!INDIAN_PIN_RE.test(postalCode)) {
    return {
      ok: false,
      error: "Please enter a valid 6-digit Indian PIN code (e.g. 600001).",
    };
  }
  if (country.length > 60) {
    return { ok: false, error: "Country must be 60 characters or fewer." };
  }

  return {
    ok: true,
    data: {
      recipientName,
      phone,
      line1,
      line2,
      city,
      state,
      postalCode,
      country,
    },
  };
}

export function computeVerifiedSubtotal(
  items: { unitPriceInr: number; quantity: number }[]
): number {
  return items.reduce((sum, item) => sum + item.unitPriceInr * item.quantity, 0);
}
