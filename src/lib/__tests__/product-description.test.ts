import test from "node:test";
import assert from "node:assert/strict";
import { buildProductDescription } from "@/lib/product-description";

test("product description drafts only use supplied catalogue facts", () => {
  const description = buildProductDescription({
    name: "Pink Lattice Blouse",
    category: "Designer Blouses",
    shortDescription: "A vivid pink blouse with gold lattice embroidery.",
    colors: ["Fuchsia Pink", "Gold"],
    sizes: ["Custom Fit"],
    photoEvidence: ["Gold neckline and sleeve embroidery visible in supplied photograph"],
  });

  assert.match(description, /Pink Lattice Blouse/);
  assert.match(description, /gold lattice embroidery/);
  assert.match(description, /Fuchsia Pink/);
  assert.doesNotMatch(description, /silk|cotton|linen|handcrafted/i);
});
