import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { evaluateCartItem, type ProductDbRow } from "../cart-verification";
import { computeVerifiedSubtotal } from "../checkout-validation";

const MIGRATION_PATH = path.resolve(
  process.cwd(),
  "supabase/migrations/20260101000006_create_order_rpc.sql"
);

const PRODUCT_ID = "11111111-1111-4111-8111-111111111111";
const DB_PRODUCT: ProductDbRow = {
  id: PRODUCT_ID,
  slug: "wine-embroidered-blouse",
  reference_code: "SEY-BL-02",
  name: "Deep Wine Embroidered Blouse",
  price_inr: 6200,
  price_note: "Includes lining",
  stock_status: "in_stock",
  stock_quantity: 5,
  sizes: ["S (34)", "M (36)"],
  colors: [{ name: "Deep Wine", hex: "#5A1E2B" }],
};

// --- Static SQL contract assertions ---

test("migration enforces auth.uid(), safe search_path, advisory lock, and restricted grants", () => {
  const sql = fs.readFileSync(MIGRATION_PATH, "utf8");
  assert.match(sql, /security definer/i);
  assert.match(sql, /set search_path = ''/i);
  assert.match(sql, /v_user_id := auth\.uid\(\)/i);
  assert.match(sql, /pg_advisory_xact_lock/i);
  assert.match(sql, /revoke all on function public\.create_customer_order.*from public/i);
  assert.match(sql, /revoke all on function public\.create_customer_order.*from anon/i);
  assert.match(sql, /grant execute on function public\.create_customer_order.*to authenticated/i);
  assert.match(sql, /revoke all on function public\.cancel_order_and_restore_stock.*from public/i);
  assert.match(sql, /revoke all on function public\.cancel_order_and_restore_stock.*from anon/i);
  assert.match(sql, /grant execute on function public\.cancel_order_and_restore_stock.*to authenticated/i);
});

test("migration enforces idempotency_key unique index, request_fingerprint mismatch rejection, and replay return", () => {
  const sql = fs.readFileSync(MIGRATION_PATH, "utf8");
  assert.match(sql, /add column if not exists idempotency_key uuid/i);
  assert.match(sql, /add column if not exists request_fingerprint text/i);
  assert.match(sql, /create unique index if not exists orders_user_idempotency_uidx\s+on public\.orders \(user_id, idempotency_key\)/i);
  assert.match(sql, /p_idempotency_key uuid default null/i);
  assert.match(sql, /v_existing_order\.request_fingerprint is distinct from v_fingerprint/i);
  assert.match(sql, /'idempotent_replay', true/i);
});

test("migration tracks auto_oos_restore_status without custom GUC or trigger, and keeps deterministic locking", () => {
  const sql = fs.readFileSync(MIGRATION_PATH, "utf8");
  assert.match(sql, /add column if not exists auto_oos_restore_status text/i);
  assert.doesNotMatch(sql, /seyon\.internal_stock_rpc/i);
  assert.doesNotMatch(sql, /products_clear_auto_oos/i);
  assert.doesNotMatch(sql, /clear_auto_oos_on_manual_update/i);
  assert.match(sql, /group by \(item->>'product_id'\)::uuid\s+order by \(item->>'product_id'\)::uuid/i);
  assert.match(sql, /v_has_active_oos_flip/i);
  assert.match(sql, /group by product_id\s+order by product_id/i);
});

test("admin saveProductAction requires admin and unconditionally clears auto_oos_restore_status", () => {
  const adminActionsPath = path.resolve(
    process.cwd(),
    "src/app/admin/actions.ts"
  );
  const src = fs.readFileSync(adminActionsPath, "utf8");
  const saveFnMatch = src.match(
    /export async function saveProductAction[\s\S]*?^export async function deleteProductAction/m
  );
  assert.ok(saveFnMatch, "saveProductAction block not found");
  const saveFn = saveFnMatch[0];
  assert.match(saveFn, /await requireAdmin\(\)/);
  assert.match(saveFn, /auto_oos_restore_status:\s*null/);
  assert.doesNotMatch(saveFn, /formData\.get\(["']auto_oos_restore_status["']\)/);
});

test("migration computes subtotal in PostgreSQL from public.products and ignores client prices", () => {
  const sql = fs.readFileSync(MIGRATION_PATH, "utf8");
  assert.match(sql, /v_subtotal := v_subtotal \+ \(v_prod\.price_inr \* v_qty\)/i);
  assert.match(sql, /update public\.orders\s+set subtotal_inr = v_subtotal/i);
  assert.doesNotMatch(sql, /v_item->>'price/i);
  assert.doesNotMatch(sql, /v_item->>'unit_price/i);
});

test("server evaluation validates finite stock for both in_stock and low_stock, and preserves NULL stock", () => {
  assert.equal(
    evaluateCartItem(
      {
        key: `${PRODUCT_ID}__M (36)__Deep Wine__`,
        productId: PRODUCT_ID,
        size: "M (36)",
        colorName: "Deep Wine",
        quantity: 6,
        priceInr: 6200,
      },
      { ...DB_PRODUCT, stock_status: "in_stock", stock_quantity: 5 }
    ).status,
    "insufficient_stock"
  );

  assert.equal(
    evaluateCartItem(
      {
        key: `${PRODUCT_ID}__M (36)__Deep Wine__`,
        productId: PRODUCT_ID,
        size: "M (36)",
        colorName: "Deep Wine",
        quantity: 10,
        priceInr: 6200,
      },
      { ...DB_PRODUCT, stock_status: "made_to_order", stock_quantity: null }
    ).status,
    "valid"
  );
});

test("server evaluation detects price tampering and computes trusted subtotal", () => {
  const tampered = evaluateCartItem(
    {
      key: `${PRODUCT_ID}__M (36)__Deep Wine__`,
      productId: PRODUCT_ID,
      size: "M (36)",
      colorName: "Deep Wine",
      quantity: 2,
      priceInr: 1,
    },
    DB_PRODUCT
  );
  assert.equal(tampered.status, "valid");
  assert.equal(tampered.priceChanged, true);
  assert.equal(tampered.priceInr, 6200);
  assert.equal(
    computeVerifiedSubtotal([{ unitPriceInr: tampered.priceInr!, quantity: 2 }]),
    12400
  );
});

// --- Simulated state-machine tests mirroring 20260101000006_create_order_rpc.sql (NOT live PostgreSQL) ---

interface SimProduct {
  stock_quantity: number | null;
  stock_status: "in_stock" | "low_stock" | "made_to_order" | "by_consultation" | "out_of_stock";
  auto_oos_restore_status: "in_stock" | "low_stock" | null;
}
interface SimReservation {
  orderId: string;
  quantity: number;
  flipped_to_out_of_stock: boolean;
  status: "reserved" | "restored";
}
interface SimOrder {
  id: string;
  status: "pending" | "cancelled";
}

function createSimStore(initial: SimProduct) {
  const product: SimProduct = { ...initial };
  const orders = new Map<string, SimOrder>();
  const reservations: SimReservation[] = [];

  function reserve(orderId: string, lineQuantities: number[]) {
    const totalQty = lineQuantities.reduce((a, b) => a + b, 0);
    if (product.stock_status === "out_of_stock") throw new Error("out_of_stock");
    let flipped = false;
    if (product.stock_quantity !== null) {
      if (totalQty > product.stock_quantity) throw new Error("insufficient_stock");
      const newQty = product.stock_quantity - totalQty;
      flipped =
        newQty === 0 &&
        (product.stock_status === "in_stock" || product.stock_status === "low_stock");
      const nextAuto = flipped ? product.stock_status as "in_stock" | "low_stock" : product.auto_oos_restore_status;
      product.stock_quantity = newQty;
      product.stock_status = flipped ? "out_of_stock" : product.stock_status;
      product.auto_oos_restore_status = nextAuto;
    }
    orders.set(orderId, { id: orderId, status: "pending" });
    for (const q of lineQuantities) {
      if (product.stock_quantity !== null) {
        reservations.push({
          orderId,
          quantity: q,
          flipped_to_out_of_stock: flipped,
          status: "reserved",
        });
      }
    }
  }

  function adminSetStatus(
    newStatus: SimProduct["stock_status"],
    newQty: number | null = product.stock_quantity
  ) {
    // Mirrors saveProductAction unconditionally setting auto_oos_restore_status: null
    product.auto_oos_restore_status = null;
    product.stock_status = newStatus;
    product.stock_quantity = newQty;
  }

  function cancel(orderId: string) {
    const ord = orders.get(orderId);
    if (!ord) throw new Error("not_found");
    if (ord.status === "cancelled") return { alreadyCancelled: true };
    const claimed = reservations.filter((r) => r.orderId === orderId && r.status === "reserved");
    for (const r of claimed) r.status = "restored";
    const totalRestored = claimed.reduce((s, r) => s + r.quantity, 0);
    if (product.stock_quantity !== null && totalRestored > 0) {
      const newQty = product.stock_quantity + totalRestored;
      const hasActiveOosFlip = reservations.some(
        (r) => r.status === "reserved" && r.flipped_to_out_of_stock
      );
      product.stock_quantity = newQty;
      if (
        product.stock_status === "out_of_stock" &&
        product.auto_oos_restore_status !== null &&
        newQty > 0 &&
        !hasActiveOosFlip
      ) {
        product.stock_status = product.auto_oos_restore_status;
        product.auto_oos_restore_status = null;
      }
    }
    ord.status = "cancelled";
    return { alreadyCancelled: false };
  }

  return { product, reserve, adminSetStatus, cancel };
}

test("SIMULATED Test A & B: cancellation order is independent and restores (5, in_stock)", () => {
  const simA = createSimStore({ stock_quantity: 5, stock_status: "in_stock", auto_oos_restore_status: null });
  simA.reserve("ord-1", [2]);
  simA.reserve("ord-2", [3]);
  simA.cancel("ord-1");
  simA.cancel("ord-2");

  const simB = createSimStore({ stock_quantity: 5, stock_status: "in_stock", auto_oos_restore_status: null });
  simB.reserve("ord-1", [2]);
  simB.reserve("ord-2", [3]);
  simB.cancel("ord-2");
  simB.cancel("ord-1");

  assert.deepEqual(simA.product, { stock_quantity: 5, stock_status: "in_stock", auto_oos_restore_status: null });
  assert.deepEqual(simB.product, simA.product);
});

test("SIMULATED Test C: cancelling only Order 1 keeps (2, out_of_stock) while Order 2 is active", () => {
  const sim = createSimStore({ stock_quantity: 5, stock_status: "in_stock", auto_oos_restore_status: null });
  sim.reserve("ord-1", [2]);
  sim.reserve("ord-2", [3]);
  sim.cancel("ord-1");

  assert.equal(sim.product.stock_quantity, 2);
  assert.equal(sim.product.stock_status, "out_of_stock");
  assert.equal(sim.product.auto_oos_restore_status, "in_stock");
});

test("SIMULATED Test D: admin saves (changed or unchanged at 0/out_of_stock) clear metadata and survive cancellation", () => {
  // 1. Admin changes stock_status from in_stock to out_of_stock
  const sim = createSimStore({ stock_quantity: 5, stock_status: "in_stock", auto_oos_restore_status: null });
  sim.reserve("ord-1", [2]);
  sim.adminSetStatus("out_of_stock");
  sim.cancel("ord-1");
  assert.equal(sim.product.stock_quantity, 5);
  assert.equal(sim.product.stock_status, "out_of_stock");

  // 2. Admin saves unchanged (0, out_of_stock) after exhaustion -> clears auto_oos_restore_status
  const simUnchanged = createSimStore({ stock_quantity: 5, stock_status: "in_stock", auto_oos_restore_status: null });
  simUnchanged.reserve("ord-1", [2]);
  simUnchanged.reserve("ord-2", [3]);
  assert.equal(simUnchanged.product.auto_oos_restore_status, "in_stock");
  simUnchanged.adminSetStatus("out_of_stock", 0);
  assert.equal(simUnchanged.product.auto_oos_restore_status, null);
  simUnchanged.cancel("ord-2");
  simUnchanged.cancel("ord-1");
  assert.equal(simUnchanged.product.stock_quantity, 5);
  assert.equal(simUnchanged.product.stock_status, "out_of_stock");

  // 3. Admin changes stock_quantity while keeping out_of_stock -> clears auto_oos_restore_status
  const simQtyChange = createSimStore({ stock_quantity: 5, stock_status: "in_stock", auto_oos_restore_status: null });
  simQtyChange.reserve("ord-1", [2]);
  simQtyChange.reserve("ord-2", [3]);
  simQtyChange.adminSetStatus("out_of_stock", 4);
  assert.equal(simQtyChange.product.auto_oos_restore_status, null);
  simQtyChange.cancel("ord-2");
  simQtyChange.cancel("ord-1");
  assert.equal(simQtyChange.product.stock_quantity, 9);
  assert.equal(simQtyChange.product.stock_status, "out_of_stock");
});

test("SIMULATED Test E, F, G: multi-line aggregation, repeated cancel, and partial stock", () => {
  const sim = createSimStore({ stock_quantity: 5, stock_status: "in_stock", auto_oos_restore_status: null });
  sim.reserve("ord-multi", [1, 2]); // 3 units across 2 lines -> 2 left
  sim.reserve("ord-part", [1]);     // 1 unit -> 1 left (never hits 0)
  assert.equal(sim.product.stock_quantity, 1);

  assert.equal(sim.cancel("ord-multi").alreadyCancelled, false);
  assert.equal(sim.cancel("ord-multi").alreadyCancelled, true); // repeated cancel
  assert.equal(sim.product.stock_quantity, 4);

  sim.cancel("ord-part");
  assert.deepEqual(sim.product, { stock_quantity: 5, stock_status: "in_stock", auto_oos_restore_status: null });
});
