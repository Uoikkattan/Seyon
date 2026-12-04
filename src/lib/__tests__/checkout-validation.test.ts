import assert from "node:assert/strict";
import test from "node:test";
import {
  computeVerifiedSubtotal,
  validateCheckoutAddress,
  validateCheckoutContact,
} from "../checkout-validation";

test("validates valid customer contact details", () => {
  const res = validateCheckoutContact({
    fullName: "Ananya Rao",
    email: "Ananya@Example.com",
    phone: "+91 9876543210",
    customerNote: "Call before delivery",
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.data.email, "ananya@example.com");
  }
});

test("rejects invalid contact email, phone, and short name", () => {
  assert.equal(
    validateCheckoutContact({
      fullName: "A",
      email: "a@b.com",
      phone: "+91 9876543210",
      customerNote: "",
    }).ok,
    false
  );
  assert.equal(
    validateCheckoutContact({
      fullName: "Ananya Rao",
      email: "not-an-email",
      phone: "+91 9876543210",
      customerNote: "",
    }).ok,
    false
  );
  assert.equal(
    validateCheckoutContact({
      fullName: "Ananya Rao",
      email: "a@b.com",
      phone: "123",
      customerNote: "",
    }).ok,
    false
  );
});

test("validates Indian 6-digit PIN codes and rejects invalid PINs", () => {
  const valid = validateCheckoutAddress({
    recipientName: "Ananya Rao",
    phone: "+91 9876543210",
    line1: "12 Silk Street",
    line2: "",
    city: "Chennai",
    state: "Tamil Nadu",
    postalCode: "600001",
    country: "India",
  });
  assert.equal(valid.ok, true);

  for (const badPin of ["000001", "60001", "6000001", "60000A", "abc"]) {
    const res = validateCheckoutAddress({
      recipientName: "Ananya Rao",
      phone: "+91 9876543210",
      line1: "12 Silk Street",
      line2: "",
      city: "Chennai",
      state: "Tamil Nadu",
      postalCode: badPin,
      country: "India",
    });
    assert.equal(res.ok, false, `Expected ${badPin} to be rejected`);
  }
});

test("computes server subtotal from verified prices and quantities", () => {
  const total = computeVerifiedSubtotal([
    { unitPriceInr: 4500, quantity: 2 },
    { unitPriceInr: 1200, quantity: 1 },
  ]);
  assert.equal(total, 10200);
});
