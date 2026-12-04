/**
 * Central WhatsApp Click-to-Chat (https://wa.me/) configuration and message builders.
 *
 * TO CONFIGURE YOUR REAL WHATSAPP BUSINESS NUMBER LATER:
 *   1. Recommended: Set `NEXT_PUBLIC_WHATSAPP_NUMBER` in `.env.local` (e.g. `919876543210` — international digits only, no `+` or spaces).
 *   2. Or replace `PLACEHOLDER_WHATSAPP_NUMBER` below only when ready for production.
 */
export const PLACEHOLDER_WHATSAPP_NUMBER = "910000000000";

const VALID_WHATSAPP_DIGITS_RE = /^[1-9][0-9]{9,14}$/;

export function sanitizePhoneDigits(raw: string): string {
  return raw.replace(/[^\d]/g, "");
}

export interface WhatsAppConfigStatus {
  /** Digits-only number (empty if unconfigured, or sanitized env value). */
  number: string;
  /** True only when a non-placeholder, valid 10–15 digit number is configured. */
  isValid: boolean;
  /** True when the business number has not been configured yet. */
  isPlaceholder: boolean;
  /** Human-readable warning when the real number is missing or invalid. */
  warning: string | null;
}

export function getWhatsAppConfig(
  rawOverride?: string
): WhatsAppConfigStatus {
  const raw = (
    rawOverride ??
    process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ??
    ""
  ).trim();
  const digits = sanitizePhoneDigits(raw);

  if (!digits || digits === PLACEHOLDER_WHATSAPP_NUMBER) {
    return {
      number: PLACEHOLDER_WHATSAPP_NUMBER,
      isValid: false,
      isPlaceholder: true,
      warning:
        "Placeholder WhatsApp configuration active. Set NEXT_PUBLIC_WHATSAPP_NUMBER in .env.local to enable live Click-to-Chat.",
    };
  }

  if (!VALID_WHATSAPP_DIGITS_RE.test(digits) || /^(\d)\1+$/.test(digits)) {
    return {
      number: digits,
      isValid: false,
      isPlaceholder: false,
      warning:
        "Configured NEXT_PUBLIC_WHATSAPP_NUMBER is invalid. Use 10–15 international digits without '+' or spaces (e.g. 919876543210).",
    };
  }

  return {
    number: digits,
    isValid: true,
    isPlaceholder: false,
    warning: null,
  };
}

export const WHATSAPP_DEFAULT_MESSAGE =
  process.env.NEXT_PUBLIC_WHATSAPP_DEFAULT_MESSAGE?.trim() ||
  "Hello SEYON Threadline Designs, I would like to enquire about your designs and custom stitching services.";

export function buildWhatsAppUrl(
  message?: string,
  rawNumberOverride?: string
): string | null {
  const cfg = getWhatsAppConfig(rawNumberOverride);
  if (!cfg.isValid) {
    return null;
  }
  const text = encodeURIComponent(message?.trim() || WHATSAPP_DEFAULT_MESSAGE);
  return `https://wa.me/${cfg.number}?text=${text}`;
}

export function buildProductWhatsAppMessage(params: {
  productName: string;
  referenceCode: string;
  selectedSize?: string;
  selectedColor?: string;
  enquiryNote?: string;
  productUrl?: string;
}): string {
  const lines = [
    "Hello SEYON Threadline Designs,",
    "I would like to enquire about:",
    `• Design: ${params.productName}`,
    `• Reference: ${params.referenceCode}`,
  ];
  if (params.selectedSize) {
    lines.push(`• Selected Size: ${params.selectedSize}`);
  }
  if (params.selectedColor) {
    lines.push(`• Selected Colour: ${params.selectedColor}`);
  }
  if (params.productUrl) {
    lines.push(`• Product Link: ${params.productUrl}`);
  }
  if (params.enquiryNote?.trim()) {
    lines.push(`• Enquiry: ${params.enquiryNote.trim()}`);
  } else {
    lines.push(
      "• Enquiry: Please share stitching availability, pricing, and delivery timeline."
    );
  }
  return lines.join("\n");
}

export function buildCustomStitchingWhatsAppMessage(params: {
  fullName?: string;
  whatsappNumber?: string;
  clothingCategory?: string;
  preferredSize?: string;
  preferredColor?: string;
  measurements?: string;
  deliveryDate?: string;
  designDescription?: string;
}): string {
  const lines = [
    "Hello SEYON Sewing Lab,",
    "I would like to request a custom stitching consultation:",
  ];
  if (params.fullName?.trim()) lines.push(`• Name: ${params.fullName.trim()}`);
  if (params.whatsappNumber?.trim()) {
    lines.push(`• WhatsApp: ${params.whatsappNumber.trim()}`);
  }
  if (params.clothingCategory?.trim()) {
    lines.push(`• Category: ${params.clothingCategory.trim()}`);
  }
  if (params.preferredSize?.trim()) {
    lines.push(`• Preferred Size: ${params.preferredSize.trim()}`);
  }
  if (params.preferredColor?.trim()) {
    lines.push(`• Preferred Colour: ${params.preferredColor.trim()}`);
  }
  if (params.measurements?.trim()) {
    lines.push(`• Measurements: ${params.measurements.trim()}`);
  }
  if (params.deliveryDate?.trim()) {
    lines.push(`• Required Delivery Date: ${params.deliveryDate.trim()}`);
  }
  if (params.designDescription?.trim()) {
    lines.push(`• Design Notes: ${params.designDescription.trim()}`);
  }
  return lines.join("\n");
}

export interface CartWhatsAppItem {
  name: string;
  referenceCode: string;
  size: string;
  colorName: string;
  quantity: number;
  unitPriceInr: number;
  customizationNote?: string;
}

export function buildCartWhatsAppMessage(params: {
  items: CartWhatsAppItem[];
  subtotalInr: number;
}): string {
  const lines = [
    "Hello SEYON Threadline Designs,",
    "I would like to share my shopping bag selection:",
    "",
  ];
  params.items.forEach((item, idx) => {
    const lineTotal = item.unitPriceInr * item.quantity;
    lines.push(
      `${idx + 1}. ${item.name} (${item.referenceCode}) — Size: ${item.size}, Colour: ${item.colorName}, Qty: ${item.quantity} × ₹${item.unitPriceInr.toLocaleString("en-IN")} = ₹${lineTotal.toLocaleString("en-IN")}`
    );
    if (item.customizationNote?.trim()) {
      lines.push(`   Note: ${item.customizationNote.trim()}`);
    }
  });
  lines.push("");
  lines.push(
    `Verified Subtotal: ₹${params.subtotalInr.toLocaleString("en-IN")}`
  );
  lines.push("Please confirm availability and next steps.");
  return lines.join("\n");
}

export function buildOrderWhatsAppMessage(params: {
  orderNumber: string;
  customerName: string;
  contactPhone: string;
  items: {
    name: string;
    referenceCode: string;
    size: string;
    colorName: string;
    quantity: number;
    lineTotalInr: number;
  }[];
  subtotalInr: number;
  deliveryAddress: {
    recipientName: string;
    line1: string;
    line2?: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
}): string {
  const addrParts = [
    params.deliveryAddress.line1,
    params.deliveryAddress.line2,
    params.deliveryAddress.city,
    `${params.deliveryAddress.state} ${params.deliveryAddress.postalCode}`,
    params.deliveryAddress.country,
  ].filter(Boolean);

  const lines = [
    "Hello SEYON Threadline Designs,",
    `I have placed order ${params.orderNumber}:`,
    "",
  ];
  params.items.forEach((item, idx) => {
    lines.push(
      `${idx + 1}. ${item.name} (${item.referenceCode}) — Size: ${item.size}, Colour: ${item.colorName}, Qty: ${item.quantity} (₹${item.lineTotalInr.toLocaleString("en-IN")})`
    );
  });
  lines.push("");
  lines.push(`Order Subtotal: ₹${params.subtotalInr.toLocaleString("en-IN")}`);
  lines.push(`Customer: ${params.customerName} (${params.contactPhone})`);
  lines.push(
    `Delivery: ${params.deliveryAddress.recipientName}, ${addrParts.join(", ")}`
  );
  return lines.join("\n");
}
