import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCartWhatsAppMessage,
  buildCustomStitchingWhatsAppMessage,
  buildOrderWhatsAppMessage,
  buildProductWhatsAppMessage,
  buildWhatsAppUrl,
  getWhatsAppConfig,
  PLACEHOLDER_WHATSAPP_NUMBER,
} from "../whatsapp";

test("placeholder and empty WhatsApp numbers return warning and null URL", () => {
  for (const val of ["", PLACEHOLDER_WHATSAPP_NUMBER]) {
    const cfg = getWhatsAppConfig(val);
    assert.equal(cfg.isValid, false);
    assert.equal(cfg.isPlaceholder, true);
    assert.ok(cfg.warning);
    assert.equal(buildWhatsAppUrl("Hello", val), null);
  }
});

test("invalid phone numbers are rejected safely", () => {
  for (const bad of ["12345", "000000000000", "9999999999", "abc"]) {
    const cfg = getWhatsAppConfig(bad);
    assert.equal(cfg.isValid, false);
    assert.equal(buildWhatsAppUrl("Hello", bad), null);
  }
});

test("valid international WhatsApp number generates wa.me URL with encoded special characters", () => {
  const url = buildWhatsAppUrl(
    "Hello SEYON! Size: M (36) & Colour: Wine #1 — ₹4,500 + 100%",
    "+91 98765 43210"
  );
  assert.ok(url);
  assert.ok(url.startsWith("https://wa.me/919876543210?text="));
  const encoded = url.split("?text=")[1];
  assert.equal(
    decodeURIComponent(encoded),
    "Hello SEYON! Size: M (36) & Colour: Wine #1 — ₹4,500 + 100%"
  );
});

test("product message includes design, reference, variants, and product URL", () => {
  const msg = buildProductWhatsAppMessage({
    productName: "Ivory Zari Blouse",
    referenceCode: "SEY-BL-01",
    selectedSize: "M (36)",
    selectedColor: "Studio Ivory",
    productUrl: "https://seyon.example/products/ivory-zari-blouse",
  });
  assert.match(msg, /Ivory Zari Blouse/);
  assert.match(msg, /SEY-BL-01/);
  assert.match(msg, /M \(36\)/);
  assert.match(msg, /Studio Ivory/);
  assert.match(msg, /https:\/\/seyon\.example\/products\/ivory-zari-blouse/);
});

test("custom stitching message includes validated customer requirements", () => {
  const msg = buildCustomStitchingWhatsAppMessage({
    fullName: "Ananya Rao",
    whatsappNumber: "919876543210",
    clothingCategory: "Designer Blouse",
    preferredSize: "Custom Measurements",
    measurements: "Bust 34, Waist 28",
    deliveryDate: "2026-12-20",
    designDescription: "Scalloped back neckline with antique zari.",
  });
  assert.match(msg, /Ananya Rao/);
  assert.match(msg, /919876543210/);
  assert.match(msg, /Bust 34, Waist 28/);
});

test("cart and order messages format server-verified totals without admin secrets", () => {
  const cartMsg = buildCartWhatsAppMessage({
    items: [
      {
        name: "Ivory Blouse",
        referenceCode: "SEY-BL-01",
        size: "M (36)",
        colorName: "Ivory",
        quantity: 2,
        unitPriceInr: 4500,
      },
    ],
    subtotalInr: 9000,
  });
  assert.match(cartMsg, /9,000/);

  const orderMsg = buildOrderWhatsAppMessage({
    orderNumber: "SEY-1001",
    customerName: "Ananya Rao",
    contactPhone: "+91 9876543210",
    items: [
      {
        name: "Ivory Blouse",
        referenceCode: "SEY-BL-01",
        size: "M (36)",
        colorName: "Ivory",
        quantity: 2,
        lineTotalInr: 9000,
      },
    ],
    subtotalInr: 9000,
    deliveryAddress: {
      recipientName: "Ananya Rao",
      line1: "12 Silk Street",
      city: "Chennai",
      state: "Tamil Nadu",
      postalCode: "600001",
      country: "India",
    },
  });
  assert.match(orderMsg, /SEY-1001/);
  assert.match(orderMsg, /Chennai/);
  assert.doesNotMatch(orderMsg, /admin_note|idempotency/i);
});
