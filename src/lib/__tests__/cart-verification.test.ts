import assert from "node:assert/strict";
import test from "node:test";
import { evaluateCartItem, type ProductDbRow } from "../cart-verification";

const VALID_UUID = "11111111-1111-4111-8111-111111111111";

const BASE_DB_PRODUCT: ProductDbRow = {
  id: VALID_UUID,
  slug: "ivory-zari-blouse",
  reference_code: "SEY-BL-01",
  name: "Ivory Zari Blouse",
  price_inr: 4500,
  price_note: "Includes custom stitching",
  stock_status: "made_to_order",
  stock_quantity: null,
  sizes: ["S (34)", "M (36)", "Custom Fit"],
  colors: [
    { name: "Studio Ivory", hex: "#F7F2E9" },
    { name: "Deep Wine", hex: "#5A1E2B" },
  ],
};

const BASE_INPUT = {
  key: `${VALID_UUID}__M (36)__Studio Ivory__`,
  productId: VALID_UUID,
  size: "M (36)",
  colorName: "Studio Ivory",
  quantity: 2,
  priceInr: 4500,
};

test("accepts valid product with matching size and color", () => {
  const res = evaluateCartItem(BASE_INPUT, BASE_DB_PRODUCT);
  assert.equal(res.status, "valid");
  assert.equal(res.priceInr, 4500);
  assert.equal(res.priceChanged, false);
});

test("uses DB price and flags stale client price", () => {
  const res = evaluateCartItem({ ...BASE_INPUT, priceInr: 100 }, BASE_DB_PRODUCT);
  assert.equal(res.status, "valid");
  assert.equal(res.priceInr, 4500);
  assert.equal(res.previousPriceInr, 100);
  assert.equal(res.priceChanged, true);
});

test("rejects discontinued or invalid size when sizes are defined", () => {
  const res = evaluateCartItem({ ...BASE_INPUT, size: "XXL (46)" }, BASE_DB_PRODUCT);
  assert.equal(res.status, "invalid_variant");
  assert.match(res.variantMessage ?? "", /Selected size "XXL \(46\)"/);
});

test("rejects discontinued or invalid color when colors are defined", () => {
  const res = evaluateCartItem({ ...BASE_INPUT, colorName: "Neon Green" }, BASE_DB_PRODUCT);
  assert.equal(res.status, "invalid_variant");
  assert.match(res.variantMessage ?? "", /Selected colour "Neon Green"/);
});

test("allows products with no defined size or color options", () => {
  const noVariantProduct: ProductDbRow = {
    ...BASE_DB_PRODUCT,
    sizes: [],
    colors: [],
  };
  const res = evaluateCartItem(
    { ...BASE_INPUT, size: "Custom Fit", colorName: "Studio Ivory" },
    noVariantProduct
  );
  assert.equal(res.status, "valid");
});

test("rejects out-of-stock, low-stock overflow, sample, unavailable, unpriced, and invalid quantities", () => {
  assert.equal(
    evaluateCartItem(BASE_INPUT, { ...BASE_DB_PRODUCT, stock_status: "out_of_stock" }).status,
    "out_of_stock"
  );
  assert.equal(
    evaluateCartItem(
      { ...BASE_INPUT, quantity: 5 },
      { ...BASE_DB_PRODUCT, stock_status: "low_stock", stock_quantity: 2 }
    ).status,
    "insufficient_stock"
  );
  assert.equal(
    evaluateCartItem({ ...BASE_INPUT, productId: "sey-bl-01" }, BASE_DB_PRODUCT).status,
    "sample"
  );
  assert.equal(evaluateCartItem(BASE_INPUT, undefined).status, "unavailable");
  assert.equal(
    evaluateCartItem(BASE_INPUT, { ...BASE_DB_PRODUCT, price_inr: null }).status,
    "unpriced"
  );
  assert.equal(evaluateCartItem({ ...BASE_INPUT, quantity: 0 }, BASE_DB_PRODUCT).status, "invalid_quantity");
  assert.equal(evaluateCartItem({ ...BASE_INPUT, quantity: 100 }, BASE_DB_PRODUCT).status, "invalid_quantity");
  assert.equal(evaluateCartItem({ ...BASE_INPUT, quantity: 1.5 }, BASE_DB_PRODUCT).status, "invalid_quantity");
});
