/**
 * DATABASE tests (PGlite = real PostgreSQL engine in WASM, single connection; NOT Supabase)
 * for migration 08: refund tracking, cancel-after-payment flagging, unpaid-order expiry,
 * and the full payment state-transition matrix. Migrations 01–08 run from the real files;
 * only Supabase's auth/storage pieces are stubbed. Multi-connection concurrency is covered
 * separately by scripts/realpg-concurrency.mjs against a real local PostgreSQL.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test, { after, before } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const MIG = path.resolve(process.cwd(), "supabase/migrations");
const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const ADMIN = "00000000-0000-4000-8000-0000000000ff";
const PRODUCT = "11111111-0000-4000-8000-000000000001";
const INITIAL_STOCK = 100;

let db: PGlite;
type R = { rows: unknown[] } | { error: string };

async function as(role: "anon" | "authenticated" | "service_role", uid: string | null, sql: string, params: unknown[] = []): Promise<R> {
  await db.exec("begin");
  try {
    await db.exec(`set local role ${role}`);
    await db.exec(`select set_config('request.jwt.claim.sub','${uid ?? ""}',true)`);
    await db.exec(`select set_config('request.jwt.claim.role','${role}',true)`);
    const r = await db.query(sql, params);
    await db.exec("commit");
    return { rows: r.rows };
  } catch (e) {
    await db.exec("rollback");
    return { error: (e as Error).message };
  }
}
const rowsOf = (r: R) => {
  if ("error" in r) assert.fail(`unexpected DB error: ${r.error}`);
  return r.rows as Record<string, unknown>[];
};
const isErr = (r: R) => "error" in r;
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as Record<string, unknown>[];

async function newOrder(user: string, qty: number) {
  const r = rowsOf(await as("authenticated", user,
    `select public.create_customer_order($1::jsonb,$2::jsonb,'+91 9876543210',null,gen_random_uuid()) r`,
    [
      JSON.stringify([{ product_id: PRODUCT, size: "M", color: "Wine", quantity: qty }]),
      JSON.stringify({ recipient_name: "T", phone: "+91 9876543210", line1: "1 St", city: "Chennai", state: "TN", postal_code: "600001", country: "India" }),
    ]))[0].r as { order_id: string; subtotal_inr: string };
  return { orderId: r.order_id, paise: Math.round(Number(r.subtotal_inr) * 100) };
}
let seq = 0;
async function freshPending(qty = 1, user = A) {
  const { orderId, paise } = await newOrder(user, qty);
  const rz = `order_Matrix${String(++seq).padStart(8, "0")}`;
  rowsOf(await as("service_role", null, `select public.register_razorpay_order($1,$2,$3,'SEY-T',$4,'INR') r`, [orderId, user, rz, paise]));
  return { orderId, paise, rz, user };
}
let payCounter = 100;
const newPayId = () => `pay_MatrixPay${String(++payCounter).padStart(8, "0")}`;
const apply = async (rz: string, pay: string, paise: number, status: string, user: string | null, cur = "INR") =>
  (rowsOf(await as("service_role", null, `select public.apply_razorpay_payment($1,$2,$3,$4,$5,$6) r`, [rz, pay, paise, cur, status, user]))[0].r as { outcome: string });
const hook = async (eventId: string, rz: string, pay: string, paise: number, status: string, cur = "INR") =>
  (rowsOf(await as("service_role", null,
    `select public.process_razorpay_webhook($1,'payment.captured',$2,null,$3,$4,$5,$6,$7,null) r`,
    [eventId, "a".repeat(64), rz, pay, paise, cur, status]))[0].r as { outcome: string });
const orderStatus = async (id: string) => String((await su("select status from public.orders where id=$1", [id]))[0].status);
const stock = async () => Number((await su("select stock_quantity from public.products where id=$1", [PRODUCT]))[0].stock_quantity);
const payRow = async (id: string) => (await su("select * from public.payments where provider_payment_id=$1", [id]))[0];
const asAdmin = (sql: string, params: unknown[] = []) => as("authenticated", ADMIN, sql, params);
const age = (orderId: string, hours: number) =>
  db.query("update public.orders set created_at = now() - make_interval(hours => $2) where id=$1", [orderId, hours]);

before(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create schema storage;
    create table auth.users(id uuid primary key default gen_random_uuid(), raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
    alter table storage.objects enable row level security;
    grant select,insert,update,delete on storage.objects to anon,authenticated;
    revoke all on schema public from public; grant usage on schema auth,storage to anon,authenticated;`);
  for (const f of fs.readdirSync(MIG).sort()) await db.exec(fs.readFileSync(path.join(MIG, f), "utf8"));
  await db.exec(fs.readFileSync(path.resolve(process.cwd(), "supabase/seed.sql"), "utf8"));
  for (const id of [A, B, ADMIN]) await db.query("insert into auth.users(id) values($1)", [id]);
  await db.query("update public.profiles set role='admin' where id=$1", [ADMIN]);
  const cat = String((await su("select id from public.categories limit 1"))[0].id);
  await db.query(
    `insert into public.products(id,slug,reference_code,name,category_id,is_published,price_inr,stock_status,stock_quantity,sizes,colors)
     values($1,'wine-blouse','WB-1','Wine Blouse',$2,true,6200,'in_stock',$3,'{M,L}','[{"name":"Wine","hex":"#482B36"}]')`,
    [PRODUCT, cat, INITIAL_STOCK]
  );
});
after(async () => {
  await db.close();
});

test("[pglite/08] migration 08 is idempotent and keeps RLS on every table", async () => {
  await db.exec(fs.readFileSync(path.join(MIG, "20260101000008_payment_lifecycle.sql"), "utf8"));
  assert.deepEqual(await su("select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p') and not c.relrowsecurity"), []);
});

test("[pglite/08] lifecycle functions: execute permissions and input bounds", async () => {
  for (const role of ["anon", "authenticated"] as const) {
    const r = await as(role, A, "select public.expire_unpaid_orders(60,10)");
    assert.ok(isErr(r) && /permission denied/i.test((r as { error: string }).error), `${role} must not run expiry`);
  }
  assert.ok(isErr(await as("anon", null, `select public.admin_set_refund_status('${A}','initiated','x')`)));
  const cust = await as("authenticated", A, `select public.admin_set_refund_status('${A}','initiated','rfnd_x')`);
  assert.ok(isErr(cust) && /Not authorised/.test((cust as { error: string }).error));
  assert.ok(isErr(await as("service_role", null, "select public.expire_unpaid_orders(5,10)")), "ttl lower bound");
  assert.ok(isErr(await as("service_role", null, "select public.expire_unpaid_orders(60,0)")), "limit lower bound");
  assert.ok(isErr(await as("service_role", null, "select public.expire_unpaid_orders(60,501)")), "limit upper bound");
});

// ------------------------------------------------------- state transition matrix
type Step = [event: "authorized" | "captured" | "failed", pay: number, expect: string];
const matrix: { name: string; steps: Step[]; finalPay: Record<number, string>; order: string; refund?: boolean }[] = [
  { name: "1  pending → authorized", steps: [["authorized", 1, "authorized"]], finalPay: { 1: "authorized" }, order: "pending" },
  { name: "2  authorized → captured", steps: [["authorized", 1, "authorized"], ["captured", 1, "paid"]], finalPay: { 1: "captured" }, order: "confirmed" },
  { name: "3  pending → failed", steps: [["failed", 1, "failed"]], finalPay: { 1: "failed" }, order: "pending" },
  { name: "4  failed → later valid successful payment", steps: [["failed", 1, "failed"], ["captured", 2, "paid"]], finalPay: { 1: "failed", 2: "captured" }, order: "confirmed" },
  { name: "5  captured → duplicate captured event", steps: [["captured", 1, "paid"], ["captured", 1, "duplicate"]], finalPay: { 1: "captured" }, order: "confirmed" },
  { name: "6  captured → delayed failed event (no overwrite)", steps: [["captured", 1, "paid"], ["failed", 1, "ignored_out_of_order"]], finalPay: { 1: "captured" }, order: "confirmed" },
  { name: "8  paid order → second payment attempt (refund flagged)", steps: [["captured", 1, "paid"], ["captured", 2, "captured_duplicate_payment"]], finalPay: { 1: "captured", 2: "captured" }, order: "confirmed", refund: true },
  { name: "x  captured → late authorized (out of order)", steps: [["captured", 1, "paid"], ["authorized", 1, "ignored_out_of_order"]], finalPay: { 1: "captured" }, order: "confirmed" },
  { name: "x  failed payment id can never become captured", steps: [["failed", 1, "failed"], ["captured", 1, "ignored_out_of_order"]], finalPay: { 1: "failed" }, order: "pending" },
];
for (const m of matrix) {
  test(`[pglite/08 matrix] ${m.name}`, async () => {
    const f = await freshPending(1);
    const ids = new Map<number, string>();
    const idOf = (n: number) => ids.get(n) ?? ids.set(n, newPayId()).get(n)!;
    for (const [ev, n, expect] of m.steps) {
      assert.equal((await apply(f.rz, idOf(n), f.paise, ev, f.user)).outcome, expect, `${ev} #${n}`);
    }
    for (const [n, st] of Object.entries(m.finalPay)) assert.equal((await payRow(idOf(Number(n)))).status, st, `payment #${n}`);
    assert.equal(await orderStatus(f.orderId), m.order);
    const flagged = (await su("select bool_or(requires_refund) r from public.payments where razorpay_order_id=$1", [f.rz]))[0].r;
    assert.equal(Boolean(flagged), Boolean(m.refund));
  });
}

test("[pglite/08 matrix] 7  cancelled order → late captured: refund flagged, order stays cancelled, stock not re-deducted", async () => {
  const f = await freshPending(2);
  const before = await stock();
  rowsOf(await as("authenticated", A, `select public.cancel_order_and_restore_stock($1,'cancelled')`, [f.orderId]));
  const restored = await stock();
  assert.equal(restored, before + 2);
  const id = newPayId();
  assert.equal((await apply(f.rz, id, f.paise, "captured", A)).outcome, "captured_order_cancelled");
  assert.equal(await orderStatus(f.orderId), "cancelled");
  assert.equal(await stock(), restored);
  const row = await payRow(id);
  assert.deepEqual([row.requires_refund, row.refund_status, row.status], [true, "required", "captured"]);
});

test("[pglite/08 matrix] 9 duplicate webhook event · 11/12 amount & currency mismatch · 13 wrong order association", async () => {
  const f = await freshPending(1);
  const id = newPayId();
  assert.equal((await hook(`evt_m_${id}`, f.rz, id, f.paise, "captured")).outcome, "paid");
  assert.equal((await hook(`evt_m_${id}`, f.rz, id, f.paise, "captured")).outcome, "duplicate_event");
  const g = await freshPending(1, B);
  assert.equal((await hook("evt_m_amt", g.rz, newPayId(), g.paise - 1, "captured")).outcome, "rejected_amount_mismatch");
  assert.equal((await hook("evt_m_cur", g.rz, newPayId(), g.paise, "captured", "USD")).outcome, "rejected_amount_mismatch");
  assert.equal(await orderStatus(g.orderId), "pending");
  assert.equal((await apply(g.rz, id, g.paise, "captured", B)).outcome, "rejected_wrong_order");
  assert.equal((await apply(g.rz, newPayId(), g.paise, "captured", A)).outcome, "rejected_owner_mismatch");
  assert.equal(await orderStatus(g.orderId), "pending");
});

// ----------------------------------------------- cancel-after-payment + refund tracking
let paidThenCancelledPayId = "";
test("[pglite/08] cancelling a PAID order via admin_cancel_order flags the payment for refund and restores stock once", async () => {
  const f = await freshPending(2);
  paidThenCancelledPayId = newPayId();
  await apply(f.rz, paidThenCancelledPayId, f.paise, "captured", f.user);
  assert.equal((await payRow(paidThenCancelledPayId)).requires_refund, false);
  const stockBefore = await stock();
  const res = rowsOf(await asAdmin(`select public.admin_cancel_order($1,'cancelled') r`, [f.orderId]))[0].r as { restored_items: number; already_cancelled: boolean };
  assert.deepEqual([res.restored_items, res.already_cancelled], [1, false]);
  assert.equal(await stock(), stockBefore + 2, "stock restored once");
  const row = await payRow(paidThenCancelledPayId);
  assert.deepEqual([row.requires_refund, row.refund_status, row.status], [true, "required", "captured"]);
  assert.equal(await orderStatus(f.orderId), "cancelled");
  const again = rowsOf(await asAdmin(`select public.admin_cancel_order($1,'cancelled') r`, [f.orderId]))[0].r as { already_cancelled: boolean; restored_items: number };
  assert.deepEqual([again.already_cancelled, again.restored_items], [true, 0]);
  assert.equal(await stock(), stockBefore + 2, "second cancel must not restore again");
});

test("[pglite/08] a plain UPDATE can no longer cancel a paid order (it would leak reserved stock and skip the refund flag)", async () => {
  const f = await freshPending(1);
  await apply(f.rz, newPayId(), f.paise, "captured", f.user);
  const r = await asAdmin(`update public.orders set status='cancelled' where id=$1 returning id`, [f.orderId]);
  assert.ok(isErr(r) && /Cancel this order with/.test((r as { error: string }).error));
  assert.equal(await orderStatus(f.orderId), "confirmed");
});

test("[pglite/08] requires_refund can never be switched back off", async () => {
  await db.query("update public.payments set requires_refund=false where provider_payment_id=$1", [paidThenCancelledPayId]);
  assert.equal((await payRow(paidThenCancelledPayId)).requires_refund, true);
});

test("[pglite/08] refund tracking: admin-only, forward-only, reference required, no duplicates; never fakes a Razorpay refund", async () => {
  const pid = String((await payRow(paidThenCancelledPayId)).id);
  const call = (status: string, ref: string | null) => asAdmin(`select public.admin_set_refund_status($1,$2,$3)`, [pid, status, ref]);
  assert.ok(isErr(await call("initiated", null)), "reference required");
  assert.ok(isErr(await call("initiated", "  ")), "blank reference rejected");
  assert.ok(isErr(await call("refunded", "rfnd_1")), "unknown status");
  rowsOf(await call("initiated", "rfnd_Matrix00000001"));
  assert.equal((await payRow(paidThenCancelledPayId)).refund_status, "initiated");
  assert.ok(isErr(await call("initiated", "rfnd_Matrix00000002")), "initiated twice");
  rowsOf(await call("completed", "rfnd_Matrix00000001"));
  const done = await payRow(paidThenCancelledPayId);
  assert.equal(done.refund_status, "completed");
  assert.equal(done.status, "captured", "a manual record never flips the payment status to refunded");
  assert.equal(done.refund_updated_by, ADMIN);
  assert.ok(isErr(await call("completed", "rfnd_Matrix00000001")), "completed twice");
  assert.ok(isErr(await call("initiated", "rfnd_Matrix00000003")), "no going backwards");
  const unflagged = String((await su("select id from public.payments where requires_refund=false limit 1"))[0].id);
  assert.ok(isErr(await asAdmin(`select public.admin_set_refund_status($1,'initiated','rfnd_Matrix00000004')`, [unflagged])), "unflagged payment");
  const other = (await su("select id from public.payments where requires_refund and refund_status='required' limit 1"))[0];
  assert.ok(other, "another flagged payment exists from the matrix tests");
  assert.ok(isErr(await asAdmin(`select public.admin_set_refund_status($1,'initiated','rfnd_Matrix00000001')`, [String(other.id)])), "reference reused on another payment");
});

test("[pglite/08] customers can read their own refund state but cannot change it or see others'", async () => {
  const mine = rowsOf(await as("authenticated", A, "select refund_status from public.payments where requires_refund"));
  assert.ok(mine.length >= 1);
  const upd = await as("authenticated", A, "update public.payments set refund_status='completed' returning 1");
  assert.ok(isErr(upd) || (upd as { rows: unknown[] }).rows.length === 0);
  const theirs = rowsOf(await as("authenticated", B, "select 1 from public.payments where provider_payment_id=$1", [paidThenCancelledPayId]));
  assert.equal(theirs.length, 0);
});

// --------------------------------------------------------------------------- expiry
const reservationStates = async (orderId: string) =>
  String((await su("select string_agg(status, ',') s from public.order_stock_reservations where order_id=$1", [orderId]))[0].s);

test("[pglite/08 expiry] expires only old, unpaid, pending orders; restores stock exactly once; idempotent", async () => {
  const old = await freshPending(3);
  const recent = await freshPending(1);
  const before = await stock();
  await age(old.orderId, 3);
  const r1 = rowsOf(await as("service_role", null, "select public.expire_unpaid_orders(60,100) r"))[0].r as { order_ids: string[] };
  assert.ok(r1.order_ids.includes(old.orderId));
  assert.ok(!r1.order_ids.includes(recent.orderId));
  assert.equal(await orderStatus(old.orderId), "cancelled");
  assert.equal(await orderStatus(recent.orderId), "pending");
  assert.equal(await stock(), before + 3);
  assert.equal(await reservationStates(old.orderId), "restored");
  const r2 = rowsOf(await as("service_role", null, "select public.expire_unpaid_orders(60,100) r"))[0].r as { order_ids: string[] };
  assert.ok(!r2.order_ids.includes(old.orderId));
  assert.equal(await stock(), before + 3, "second run must not restore again");
});

test("[pglite/08 expiry] orders with an authorized or captured payment are protected from expiry", async () => {
  const auth = await freshPending(1);
  await apply(auth.rz, newPayId(), auth.paise, "authorized", auth.user);
  await age(auth.orderId, 5);
  const paid = await freshPending(1);
  await apply(paid.rz, newPayId(), paid.paise, "captured", paid.user);
  await age(paid.orderId, 5);
  const before = await stock();
  const r = rowsOf(await as("service_role", null, "select public.expire_unpaid_orders(60,100) r"))[0].r as { order_ids: string[] };
  assert.ok(!r.order_ids.includes(auth.orderId) && !r.order_ids.includes(paid.orderId));
  assert.equal(await orderStatus(auth.orderId), "pending");
  assert.equal(await orderStatus(paid.orderId), "confirmed");
  assert.equal(await stock(), before);
});

test("[pglite/08 expiry] late payment after expiry is recorded, flagged for refund, and stock is not deducted again", async () => {
  const f = await freshPending(2);
  await age(f.orderId, 4);
  rowsOf(await as("service_role", null, "select public.expire_unpaid_orders(60,100)"));
  assert.equal(await orderStatus(f.orderId), "cancelled");
  const restored = await stock();
  const id = newPayId();
  assert.equal((await apply(f.rz, id, f.paise, "captured", f.user)).outcome, "captured_order_cancelled");
  assert.equal(await orderStatus(f.orderId), "cancelled");
  assert.equal(await stock(), restored);
  const row = await payRow(id);
  assert.deepEqual([row.requires_refund, row.refund_status], [true, "required"]);
});

test("[pglite/08 expiry] customer cancel and expiry give the same stock result; expired orders cannot get a payment order", async () => {
  const a = await freshPending(2);
  const b = await freshPending(2);
  const s0 = await stock();
  rowsOf(await as("authenticated", A, `select public.cancel_order_and_restore_stock($1,'cancelled')`, [a.orderId]));
  const afterCancel = await stock();
  await age(b.orderId, 3);
  rowsOf(await as("service_role", null, "select public.expire_unpaid_orders(60,100)"));
  assert.equal(afterCancel - s0, 2);
  assert.equal((await stock()) - afterCancel, 2);
  assert.ok(isErr(await as("service_role", null, `select public.register_razorpay_order($1,$2,'order_ExpiredReg0001','r',$3,'INR')`, [b.orderId, b.user, b.paise])));
});

test("[pglite/08 expiry] expiry neither reads nor changes any session setting", async () => {
  await db.exec("begin");
  try {
    await db.exec("select set_config('request.jwt.claim.role','authenticated',true)");
    await db.query("select public.expire_unpaid_orders(60,1)");
    const v = ((await db.query("select current_setting('request.jwt.claim.role', true) v")).rows[0] as { v: string }).v;
    assert.equal(v, "authenticated");
  } finally {
    await db.exec("rollback");
  }
});

test("[pglite/08] stock accounting invariant: initial stock − current stock = quantity still reserved", async () => {
  const reserved = Number((await su("select coalesce(sum(quantity),0) q from public.order_stock_reservations where status='reserved'"))[0].q);
  assert.equal(INITIAL_STOCK - (await stock()), reserved);
});
