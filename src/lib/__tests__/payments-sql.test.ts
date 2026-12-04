/**
 * DATABASE tests against a real PostgreSQL engine (PGlite = Postgres compiled to
 * WASM, running in-process). Migrations 01–07 are executed from the actual
 * files. Only Supabase's own pieces are stubbed (roles, auth.uid(), auth.users,
 * storage tables).
 *
 * What this is NOT: it is not Supabase, not the production project, and PGlite
 * is single-connection, so true multi-session lock contention cannot be
 * exercised here. Serialization is guaranteed by the row locks in the SQL
 * (orders FOR UPDATE first, same as cancel_order_and_restore_stock), which this
 * suite checks only logically. A controlled multi-session run on real Supabase/
 * Postgres remains a pending manual verification (D6).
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
const RZP1 = "order_RzpOrderAAAA01";
const RZP2 = "order_RzpOrderBBBB02";
const P1 = "pay_PaymentAAAAAA01";
const P2 = "pay_PaymentBBBBBB02";
const P3 = "pay_PaymentCCCCCC03";

let db: PGlite;

async function as<T = Record<string, unknown>>(
  role: "anon" | "authenticated" | "service_role",
  uid: string | null,
  sql: string,
  params: unknown[] = []
): Promise<{ rows: T[] } | { error: string }> {
  await db.exec("begin");
  try {
    await db.exec(`set local role ${role}`);
    await db.exec(`select set_config('request.jwt.claim.sub','${uid ?? ""}',true)`);
    await db.exec(`select set_config('request.jwt.claim.role','${role}',true)`);
    const r = await db.query<T>(sql, params);
    await db.exec("commit");
    return { rows: r.rows };
  } catch (e) {
    await db.exec("rollback");
    return { error: (e as Error).message };
  }
}
const ok = (r: { rows: unknown[] } | { error: string }) => {
  if ("error" in r) assert.fail(`unexpected DB error: ${r.error}`);
  return r.rows;
};
const denied = (r: { rows: unknown[] } | { error: string }) => "error" in r || r.rows.length === 0;

async function su<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  return (await db.query<T>(sql, params)).rows;
}

async function newOrder(user: string, qty = 2): Promise<{ orderId: string; paise: number }> {
  const r = await as<{ create_customer_order: { order_id: string; subtotal_inr: string } }>(
    "authenticated",
    user,
    `select public.create_customer_order($1::jsonb,$2::jsonb,'+91 9876543210',null,gen_random_uuid())`,
    [
      JSON.stringify([{ product_id: PRODUCT, size: "M", color: "Wine", quantity: qty }]),
      JSON.stringify({ recipient_name: "Test", phone: "+91 9876543210", line1: "1 Test St", city: "Chennai", state: "TN", postal_code: "600001", country: "India" }),
    ]
  );
  const row = ok(r)[0] as { create_customer_order: { order_id: string; subtotal_inr: string } };
  return { orderId: row.create_customer_order.order_id, paise: Math.round(Number(row.create_customer_order.subtotal_inr) * 100) };
}
const register = (orderId: string, user: string, rzp: string, paise: number) =>
  as("service_role", null, `select public.register_razorpay_order($1,$2,$3,'SEY-TEST',$4,'INR') r`, [orderId, user, rzp, paise]);
const apply = (rzp: string, pay: string, paise: number, status: string, user: string | null = null, cur = "INR") =>
  as<{ r: { outcome: string; order_status?: string; payment_status?: string; requires_refund?: boolean } }>(
    "service_role", null, `select public.apply_razorpay_payment($1,$2,$3,$4,$5,$6) r`, [rzp, pay, paise, cur, status, user]);
const hook = (eventId: string, type: string, rzp: string, pay: string, paise: number, status: string, cur = "INR") =>
  as<{ r: { outcome: string } }>(
    "service_role", null,
    `select public.process_razorpay_webhook($1,$2,$3,null,$4,$5,$6,$7,$8,null) r`,
    [eventId, type, "a".repeat(64), rzp, pay, paise, cur, status]);
const orderStatus = async (id: string) => (await su<{ status: string }>("select status from public.orders where id=$1", [id]))[0].status;
const stock = async () => (await su<{ stock_quantity: number }>("select stock_quantity from public.products where id=$1", [PRODUCT]))[0].stock_quantity;
const pay = async (id: string) => (await su<Record<string, unknown>>("select * from public.payments where provider_payment_id=$1", [id]))[0];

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
  const cat = (await su<{ id: string }>("select id from public.categories limit 1"))[0].id;
  await db.query(
    `insert into public.products(id,slug,reference_code,name,category_id,is_published,price_inr,stock_status,stock_quantity,sizes,colors)
     values($1,'wine-blouse','WB-1','Wine Blouse',$2,true,6200,'in_stock',20,'{M,L}','[{"name":"Wine","hex":"#482B36"}]')`,
    [PRODUCT, cat]
  );
});
after(async () => {
  await db.close();
});

test("[sql] migration 07 is idempotent (second run succeeds) and RLS covers every table", async () => {
  await db.exec(fs.readFileSync(path.join(MIG, "20260101000007_razorpay_payments.sql"), "utf8"));
  const noRls = await su("select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p') and not c.relrowsecurity");
  assert.deepEqual(noRls, []);
});

test("[sql] payment functions are executable by service_role ONLY", async () => {
  for (const role of ["anon", "authenticated"] as const) {
    for (const call of [
      `select public.register_razorpay_order('${A}','${A}','${RZP1}','r',100,'INR')`,
      `select public.apply_razorpay_payment('${RZP1}','${P1}',100,'INR','captured',null)`,
      `select public.process_razorpay_webhook('e','payment.captured','${"a".repeat(64)}',null,'${RZP1}','${P1}',100,'INR','captured',null)`,
      `select public._rzp_apply_payment('${RZP1}','${P1}',100,'INR','captured',null,'webhook','e',null)`,
    ]) {
      const r = await as(role, A, call);
      assert.ok("error" in r && /permission denied/i.test(r.error), `${role}: ${call.slice(0, 40)}`);
    }
  }
});

test("[sql] clients cannot write payment tables or webhook events, nor read others' data", async () => {
  for (const role of ["anon", "authenticated"] as const) {
    for (const sql of [
      `insert into public.payments(order_id,amount_inr) values('${A}',1)`,
      `update public.payments set status='captured'`,
      `delete from public.payments`,
      `insert into public.razorpay_orders(order_id,user_id,razorpay_order_id,receipt,amount_paise,idempotency_ref) values('${A}','${A}','${RZP1}','r',100,'x')`,
      `update public.razorpay_orders set status='paid'`,
      `select * from public.payment_webhook_events`,
      `insert into public.payment_webhook_events(event_id,event_type,payload_sha256) values('e','t','${"a".repeat(64)}')`,
    ]) {
      assert.ok(denied(await as(role, A, sql)), `${role}: ${sql.slice(0, 50)}`);
    }
  }
});

test("[sql] register: owner only, pending only, amount must equal the order total", async () => {
  const { orderId, paise } = await newOrder(A);
  assert.equal(paise, 1240000); // 2 × ₹6,200
  assert.ok("error" in (await register(orderId, B, RZP1, paise)), "other customer");
  assert.ok("error" in (await register(orderId, A, RZP1, paise - 100)), "wrong amount");
  assert.ok("error" in (await register(orderId, A, RZP1, 1)), "tiny amount");
  assert.ok("error" in (await register("22222222-2222-4222-8222-222222222222", A, RZP1, paise)), "unknown order");
  const good = ok(await register(orderId, A, RZP1, paise))[0] as { r: { existing: boolean; razorpay_order_id: string } };
  assert.equal(good.r.existing, false);
  // duplicate request returns the same Razorpay order (idempotent), no second row
  const again = ok(await register(orderId, A, RZP2, paise))[0] as { r: { existing: boolean; razorpay_order_id: string } };
  assert.deepEqual([again.r.existing, again.r.razorpay_order_id], [true, RZP1]);
  assert.equal((await su("select 1 from public.razorpay_orders where order_id=$1", [orderId])).length, 1);
  // cancelled order cannot be registered
  const o2 = await newOrder(A, 1);
  ok(await as("authenticated", A, `select public.cancel_order_and_restore_stock($1,'cancelled')`, [o2.orderId]));
  assert.ok("error" in (await register(o2.orderId, A, "order_RzpOrderCCCC03", o2.paise)));
});

test("[sql] customers see only their own razorpay_orders and payments", async () => {
  const mine = await as("authenticated", A, "select * from public.razorpay_orders");
  const theirs = await as("authenticated", B, "select * from public.razorpay_orders");
  assert.ok(ok(mine).length >= 1);
  assert.equal(ok(theirs).length, 0);
});

test("[sql] successful payment: order pending→confirmed atomically, stock untouched, verification recorded", async () => {
  const before = await stock();
  const o = (await su<{ order_id: string; amount_paise: string }>("select order_id, amount_paise from public.razorpay_orders where razorpay_order_id=$1", [RZP1]))[0];
  assert.equal(await orderStatus(o.order_id), "pending");
  const res = ok(await apply(RZP1, P1, Number(o.amount_paise), "captured", A))[0] as { r: { outcome: string; order_status: string } };
  assert.equal(res.r.outcome, "paid");
  assert.equal(res.r.order_status, "confirmed");
  assert.equal(await orderStatus(o.order_id), "confirmed");
  assert.equal(await stock(), before, "payment must not deduct stock again");
  const p = await pay(P1);
  assert.equal(p.status, "captured");
  assert.equal(p.user_id, A);
  assert.equal(Number(p.amount_paise), 1240000);
  assert.ok(p.signature_verified_at && !p.webhook_verified_at);
  assert.equal((await su<{ status: string }>("select status from public.razorpay_orders where razorpay_order_id=$1", [RZP1]))[0].status, "paid");
});

test("[sql] duplicate success callback is idempotent (no double update)", async () => {
  const again = ok(await apply(RZP1, P1, 1240000, "captured", A))[0] as { r: { outcome: string } };
  assert.equal(again.r.outcome, "duplicate");
  assert.equal((await su("select 1 from public.payments where provider_payment_id=$1", [P1])).length, 1);
});

test("[sql] confirmed order can no longer be cancelled by the D3 RPC (rule preserved)", async () => {
  const o = (await su<{ order_id: string }>("select order_id from public.razorpay_orders where razorpay_order_id=$1", [RZP1]))[0];
  const r = await as("authenticated", A, `select public.cancel_order_and_restore_stock($1,'cancelled')`, [o.order_id]);
  assert.ok("error" in r && /Only pending orders/.test(r.error));
});

test("[sql] a second, different payment on an already-paid order is flagged for refund, order untouched", async () => {
  const o = (await su<{ order_id: string }>("select order_id from public.razorpay_orders where razorpay_order_id=$1", [RZP1]))[0];
  const r = ok(await apply(RZP1, P2, 1240000, "captured", A))[0] as { r: { outcome: string; requires_refund: boolean } };
  assert.equal(r.r.outcome, "captured_duplicate_payment");
  assert.equal(r.r.requires_refund, true);
  assert.equal(await orderStatus(o.order_id), "confirmed");
});

test("[sql] owner / amount / currency / wrong-order mismatches are rejected with no state change", async () => {
  const { orderId, paise } = await newOrder(B);
  ok(await register(orderId, B, RZP2, paise));
  const snapshot = async () => JSON.stringify([await orderStatus(orderId), (await su("select count(*)::int c from public.payments where razorpay_order_id=$1", [RZP2]))[0]]);
  const base = await snapshot();
  const out = async (r: ReturnType<typeof apply>) => ((ok(await r)[0] as { r: { outcome: string } }).r.outcome);
  assert.equal(await out(apply(RZP2, P3, paise, "captured", A)), "rejected_owner_mismatch");
  assert.equal(await out(apply(RZP2, P3, paise - 1, "captured", B)), "rejected_amount_mismatch");
  assert.equal(await out(apply(RZP2, P3, paise + 1, "captured", B)), "rejected_amount_mismatch");
  assert.equal(await out(apply(RZP2, P3, paise, "captured", B, "USD")), "rejected_amount_mismatch");
  assert.equal(await out(apply("order_DoesNotExist01", P3, paise, "captured", B)), "unknown_order");
  assert.equal(await out(apply(RZP2, "pay_x", paise, "captured", B)), "rejected_malformed_payment_id");
  assert.equal(await out(apply(RZP2, P3, paise, "weird", B)), "ignored_unknown_status");
  // P1 is already linked to RZP1: it cannot be re-attached to another order
  assert.equal(await out(apply(RZP2, P1, paise, "captured", B)), "rejected_wrong_order");
  assert.equal(await snapshot(), base);
  assert.equal(await orderStatus(orderId), "pending");
});

test("[sql] failed payment never marks paid; a later successful attempt on the same order does; late 'failed' cannot downgrade", async () => {
  const { orderId, paise } = await newOrder(A, 1);
  const rz = "order_RzpOrderFAIL001";
  ok(await register(orderId, A, rz, paise));
  const f = ok(await apply(rz, "pay_FailedPayment0001", paise, "failed", A))[0] as { r: { outcome: string; payment_status: string } };
  assert.deepEqual([f.r.outcome, f.r.payment_status], ["failed", "failed"]);
  assert.equal(await orderStatus(orderId), "pending");
  // retry on the same Razorpay order
  const good = ok(await apply(rz, "pay_RetryPayment00002", paise, "captured", A))[0] as { r: { outcome: string } };
  assert.equal(good.r.outcome, "paid");
  assert.equal(await orderStatus(orderId), "confirmed");
  // delayed failure event for the paid payment id must not downgrade it
  const late = ok(await apply(rz, "pay_RetryPayment00002", paise, "failed", A))[0] as { r: { outcome: string; payment_status: string } };
  assert.deepEqual([late.r.outcome, late.r.payment_status], ["ignored_out_of_order", "captured"]);
  // a failed payment id can never later become captured
  const cap = ok(await apply(rz, "pay_FailedPayment0001", paise, "captured", A))[0] as { r: { outcome: string } };
  assert.equal(cap.r.outcome, "ignored_out_of_order");
  assert.equal((await pay("pay_FailedPayment0001")).status, "failed");
});

test("[sql] authorized does not confirm an order; captured afterwards does; authorized after captured is ignored (out of order)", async () => {
  const { orderId, paise } = await newOrder(A, 1);
  const rz = "order_RzpOrderAUTH001";
  ok(await register(orderId, A, rz, paise));
  const a = ok(await apply(rz, "pay_AuthorizedPay0001", paise, "authorized", A))[0] as { r: { outcome: string } };
  assert.equal(a.r.outcome, "authorized");
  assert.equal(await orderStatus(orderId), "pending");
  assert.equal(ok(await apply(rz, "pay_AuthorizedPay0001", paise, "captured", A)).length, 1);
  assert.equal(await orderStatus(orderId), "confirmed");
  const late = ok(await apply(rz, "pay_AuthorizedPay0001", paise, "authorized", A))[0] as { r: { outcome: string; payment_status: string } };
  assert.deepEqual([late.r.outcome, late.r.payment_status], ["ignored_out_of_order", "captured"]);
});

test("[sql] payment after cancellation: recorded as captured + refund required, order stays cancelled, stock not re-deducted", async () => {
  const { orderId, paise } = await newOrder(A, 3);
  const rz = "order_RzpOrderCANC001";
  ok(await register(orderId, A, rz, paise));
  const stockBeforeCancel = await stock();
  ok(await as("authenticated", A, `select public.cancel_order_and_restore_stock($1,'cancelled')`, [orderId]));
  const restored = await stock();
  assert.equal(restored, stockBeforeCancel + 3);
  const r = ok(await apply(rz, "pay_LatePaymentAAAA01", paise, "captured", A))[0] as { r: { outcome: string; requires_refund: boolean; order_status: string } };
  assert.deepEqual([r.r.outcome, r.r.requires_refund, r.r.order_status], ["captured_order_cancelled", true, "cancelled"]);
  assert.equal(await orderStatus(orderId), "cancelled");
  assert.equal(await stock(), restored, "stock must not change on a late payment");
  assert.equal((await pay("pay_LatePaymentAAAA01")).requires_refund, true);
});

test("[sql] webhook: exactly-once per event id; unknown orders and mismatches are recorded without state change", async () => {
  const { orderId, paise } = await newOrder(A, 1);
  const rz = "order_RzpOrderHOOK001";
  ok(await register(orderId, A, rz, paise));
  const first = ok(await hook("evt_hook_1", "payment.captured", rz, "pay_HookPayment000001", paise, "captured"))[0] as { r: { outcome: string } };
  assert.equal(first.r.outcome, "paid");
  assert.equal(await orderStatus(orderId), "confirmed");
  const dup = ok(await hook("evt_hook_1", "payment.captured", rz, "pay_HookPayment000001", paise, "captured"))[0] as { r: { outcome: string } };
  assert.equal(dup.r.outcome, "duplicate_event");
  const p = await pay("pay_HookPayment000001");
  assert.ok(p.webhook_verified_at && !p.signature_verified_at);
  // a later checkout verification of the same payment upgrades verification, no duplicate
  const chk = ok(await apply(rz, "pay_HookPayment000001", paise, "captured", A))[0] as { r: { outcome: string } };
  assert.equal(chk.r.outcome, "duplicate");
  assert.ok((await pay("pay_HookPayment000001")).signature_verified_at);
  // unknown order + amount mismatch recorded, no payments created
  assert.equal((ok(await hook("evt_hook_2", "payment.captured", "order_Nonexistent0001", "pay_HookPayment000002", paise, "captured"))[0] as { r: { outcome: string } }).r.outcome, "unknown_order");
  const { orderId: o2, paise: p2 } = await newOrder(A, 1);
  ok(await register(o2, A, "order_RzpOrderHOOK002", p2));
  assert.equal((ok(await hook("evt_hook_3", "payment.captured", "order_RzpOrderHOOK002", "pay_HookPayment000003", p2 + 50, "captured"))[0] as { r: { outcome: string } }).r.outcome, "rejected_amount_mismatch");
  assert.equal(await orderStatus(o2), "pending");
  assert.equal((await su("select 1 from public.payments where provider_payment_id='pay_HookPayment000003'")).length, 0);
  const rec = await su<{ outcome: string }>("select outcome from public.payment_webhook_events where event_id in ('evt_hook_2','evt_hook_3') order by event_id");
  assert.deepEqual(rec.map((r) => r.outcome), ["unknown_order", "rejected_amount_mismatch"]);
});

test("[sql] webhook: a processing failure rolls the event row back so the retry is reprocessed", async () => {
  const before = (await su<{ c: number }>("select count(*)::int c from public.payment_webhook_events"))[0].c;
  const r = await as("service_role", null,
    `select public.process_razorpay_webhook('evt_rollback','${"x".repeat(150)}','${"a".repeat(64)}',null,'order_RzpOrderHOOK001','pay_HookPayment000001',1,'INR','captured',null)`);
  assert.ok("error" in r, "constraint violation should raise");
  const after = (await su<{ c: number }>("select count(*)::int c from public.payment_webhook_events"))[0].c;
  assert.equal(after, before);
  assert.equal((await su("select 1 from public.payment_webhook_events where event_id='evt_rollback'")).length, 0);
});

test("[sql] webhook: out-of-order authorized event after capture is recorded and ignored", async () => {
  const r = ok(await hook("evt_hook_late_auth", "payment.authorized", "order_RzpOrderHOOK001", "pay_HookPayment000001", 620000, "authorized"))[0] as { r: { outcome: string } };
  // amount differs from this order's total in this test => rejected; use the right amount below
  assert.ok(["rejected_amount_mismatch", "ignored_out_of_order"].includes(r.r.outcome));
  const row = (await su<{ amount_paise: string }>("select amount_paise from public.razorpay_orders where razorpay_order_id='order_RzpOrderHOOK001'"))[0];
  const r2 = ok(await hook("evt_hook_late_auth2", "payment.authorized", "order_RzpOrderHOOK001", "pay_HookPayment000001", Number(row.amount_paise), "authorized"))[0] as { r: { outcome: string } };
  assert.equal(r2.r.outcome, "ignored_out_of_order");
  assert.equal((await pay("pay_HookPayment000001")).status, "captured");
});

test("[sql] database constraints: malformed ids, currency, amount bounds", async () => {
  const bad = async (sql: string) => assert.ok("error" in (await as("service_role", null, sql)), sql.slice(0, 70));
  await bad(`insert into public.razorpay_orders(order_id,user_id,razorpay_order_id,receipt,amount_paise,idempotency_ref) select id,user_id,'bad_id','r',100,'k1' from public.orders limit 1`);
  await bad(`insert into public.razorpay_orders(order_id,user_id,razorpay_order_id,receipt,amount_paise,currency,idempotency_ref) select id,user_id,'order_ValidFormat001','r',100,'USD','k2' from public.orders limit 1`);
  await bad(`insert into public.razorpay_orders(order_id,user_id,razorpay_order_id,receipt,amount_paise,idempotency_ref) select id,user_id,'order_ValidFormat002','r',50,'k3' from public.orders limit 1`);
  await bad(`insert into public.payments(order_id,provider,provider_payment_id,amount_inr) select id,'razorpay','not_a_payment_id',1 from public.orders limit 1`);
});

test("[sql] one payment id maps to exactly one payment row (unique) and one Razorpay order maps to one internal order", async () => {
  assert.ok("error" in (await as("service_role", null,
    `insert into public.payments(order_id,provider,provider_payment_id,amount_inr) select order_id,'razorpay','${P1}',1 from public.razorpay_orders limit 1`)));
  assert.ok("error" in (await as("service_role", null,
    `insert into public.razorpay_orders(order_id,user_id,razorpay_order_id,receipt,amount_paise,idempotency_ref) select order_id,user_id,'${RZP1}','r',100,'dup' from public.razorpay_orders limit 1`)));
});

test("[sql] payment RPCs preserve D3 stock accounting across the whole flow", async () => {
  // total reserved (not restored) quantity must equal initial stock − current stock
  const reserved = (await su<{ q: string }>("select coalesce(sum(quantity),0) q from public.order_stock_reservations where status='reserved'"))[0].q;
  assert.equal(20 - (await stock()), Number(reserved));
});
