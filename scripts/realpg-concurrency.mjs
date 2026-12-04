// REAL PostgreSQL multi-connection concurrency verification for the payment functions.
//
// Starts a throwaway local PostgreSQL (real Postgres binaries via `embedded-postgres`) on
// 127.0.0.1:54329 in a temp directory, applies migrations 01–13 from supabase/migrations
// (Supabase's own auth/storage pieces are stubbed), then runs many REAL concurrent
// connections against the payment/order/stock functions and checks invariants.
//
// This is NOT Supabase and NEVER touches any remote database. Nothing is installed into
// the project: run it with the packages installed elsewhere, e.g.
//   npm i --prefix <dir> embedded-postgres pg
//   set REALPG_MODULES=<dir>   (PowerShell: $env:REALPG_MODULES="<dir>")
//   node scripts/realpg-concurrency.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const modRoot = process.env.REALPG_MODULES ?? process.cwd();
const req = createRequire(path.join(path.resolve(modRoot), "noop.js"));
const { default: EmbeddedPostgres } = await import(pathToFileURL(req.resolve("embedded-postgres")).href);
const pg = req("pg");

const MIG = path.resolve("supabase/migrations");
const PORT = 54329;
const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const ADMIN = "00000000-0000-4000-8000-0000000000ff";
const PRODUCT = "11111111-0000-4000-8000-000000000001";
const INITIAL_STOCK = 1000;

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "seyon-realpg-"));
const server = new EmbeddedPostgres({ databaseDir: dataDir, user: "postgres", password: "pw", port: PORT, persistent: false, onLog: () => {}, onError: () => {} });

const results = [];
const check = (name, cond, detail = "") => {
  results.push({ name, ok: !!cond, detail });
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`);
};

const conn = async () => {
  const c = new pg.Client({ host: "127.0.0.1", port: PORT, user: "postgres", password: "pw", database: "postgres" });
  await c.connect();
  return c;
};

/** Runs one statement on its OWN new connection, as the given role, in its own transaction. */
async function run(role, uid, sql, params = []) {
  const c = await conn();
  try {
    await c.query("begin");
    await c.query(`set local role ${role}`);
    await c.query("select set_config('request.jwt.claim.sub',$1,true), set_config('request.jwt.claim.role',$2,true)", [uid ?? "", role]);
    const r = await c.query(sql, params);
    await c.query("commit");
    return { ok: true, rows: r.rows };
  } catch (e) {
    try { await c.query("rollback"); } catch {}
    return { ok: false, error: e.message, code: e.code };
  } finally {
    await c.end();
  }
}
const sysq = async (sql, params = []) => {
  const c = await conn();
  try { return (await c.query(sql, params)).rows; } finally { await c.end(); }
};

let seq = 0;
async function newOrder(user, qty = 1) {
  const r = await run("authenticated", user,
    "select public.create_customer_order($1::jsonb,$2::jsonb,'+91 9876543210',null,gen_random_uuid()) r",
    [
      JSON.stringify([{ product_id: PRODUCT, size: "M", color: "Wine", quantity: qty }]),
      JSON.stringify({ recipient_name: "T", phone: "+91 9876543210", line1: "1 St", city: "Chennai", state: "TN", postal_code: "600001", country: "India" }),
    ]);
  if (!r.ok) throw new Error("order creation failed: " + r.error);
  const o = r.rows[0].r;
  const paise = Math.round(Number(o.subtotal_inr) * 100);
  const rz = `order_Conc${String(++seq).padStart(10, "0")}`;
  const reg = await run("service_role", null, "select public.register_razorpay_order($1,$2,$3,'SEY-C',$4,'INR') r", [o.order_id, user, rz, paise]);
  if (!reg.ok) throw new Error("register failed: " + reg.error);
  return { orderId: o.order_id, paise, rz, user, qty };
}
let payN = 1000;
const payId = () => `pay_ConcPay${String(++payN).padStart(10, "0")}`;
const apply = (o, pay, status = "captured") =>
  run("service_role", null, "select public.apply_razorpay_payment($1,$2,$3,'INR',$4,$5) r", [o.rz, pay, o.paise, status, o.user]);
const cancel = (o) => run("authenticated", o.user, "select public.cancel_order_and_restore_stock($1,'cancelled') r", [o.orderId]);
const adminCancel = (o) => run("authenticated", ADMIN, "select public.admin_cancel_order($1,'cancelled') r", [o.orderId]);
const expire = () => run("service_role", null, "select public.expire_unpaid_orders(60,500) r");
const hook = (ev, o, pay) =>
  run("service_role", null, "select public.process_razorpay_webhook($1,'payment.captured',$2,null,$3,$4,$5,'INR','captured',null) r", [ev, "a".repeat(64), o.rz, pay, o.paise]);
const age = (o, h = 3) => sysq("update public.orders set created_at = now() - make_interval(hours => $2) where id=$1", [o.orderId, h]);
const jitter = (f, max = 30) => new Promise((res) => setTimeout(res, Math.random() * max)).then(f);
const outcome = (r) => (r.ok ? r.rows[0].r.outcome : `ERR:${r.error}`);
const count = (arr, v) => arr.filter((x) => x === v).length;

async function invariants(label) {
  const [stock] = await sysq("select stock_quantity s from public.products where id=$1", [PRODUCT]);
  const [res] = await sysq("select coalesce(sum(quantity),0)::int q from public.order_stock_reservations where status='reserved' and product_id=$1", [PRODUCT]);
  check(`${label}: stock invariant (initial − current = still reserved)`, INITIAL_STOCK - stock.s === res.q, `stock=${stock.s} reserved=${res.q}`);
  const [a] = await sysq(`select count(*)::int c from public.orders o where o.status='confirmed' and not exists (select 1 from public.payments p where p.order_id=o.id and p.status='captured')`);
  check(`${label}: no confirmed order without a captured payment`, a.c === 0, `violations=${a.c}`);
  const [b] = await sysq(`select count(*)::int c from public.orders o join public.order_stock_reservations r on r.order_id=o.id where o.status='cancelled' and r.status='reserved'`);
  check(`${label}: no cancelled order still holds reserved stock`, b.c === 0, `violations=${b.c}`);
  const [c] = await sysq(`select count(*)::int c from public.orders o join public.payments p on p.order_id=o.id where o.status='cancelled' and p.status='captured' and not p.requires_refund`);
  check(`${label}: every captured payment on a cancelled order is flagged for refund`, c.c === 0, `violations=${c.c}`);
  const [d] = await sysq(`select count(*)::int c from public.orders o join public.payments p on p.order_id=o.id where o.status='pending' and p.status='captured'`);
  check(`${label}: no pending order has a captured payment`, d.c === 0, `violations=${d.c}`);
  const [e] = await sysq(`select count(*)::int c from (select order_id from public.payments where status='captured' and not requires_refund group by order_id having count(*)>1) x`);
  check(`${label}: at most one non-refund captured payment per order`, e.c === 0, `violations=${e.c}`);
}

try {
  console.log("Starting local PostgreSQL …");
  await server.initialise();
  await server.start();
  const [{ version }] = await sysq("select version()");
  console.log(version.slice(0, 70), "\n");

  await sysq(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create schema storage;
    create table auth.users(id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
    alter table storage.objects enable row level security;
    grant select,insert,update,delete on storage.objects to anon,authenticated;
    revoke all on schema public from public; grant usage on schema auth,storage to anon,authenticated;`);
  for (const f of fs.readdirSync(MIG).sort()) await sysq(fs.readFileSync(path.join(MIG, f), "utf8"));
  await sysq(fs.readFileSync("supabase/seed.sql", "utf8"));
  check("migrations 01–13 apply in order on real PostgreSQL", true);
  await sysq("select 1 from (select 1) x"); // keep connection helpers warm
  for (const id of [A, B, ADMIN]) await sysq("insert into auth.users(id) values($1)", [id]);
  await sysq("update public.profiles set role='admin' where id=$1", [ADMIN]);
  const [{ id: cat }] = await sysq("select id from public.categories limit 1");
  await sysq(`insert into public.products(id,slug,reference_code,name,category_id,is_published,price_inr,stock_status,stock_quantity,sizes,colors)
              values($1,'wine-blouse','WB-1','Wine Blouse',$2,true,6200,'in_stock',$3,'{M,L}','[{"name":"Wine","hex":"#482B36"}]')`, [PRODUCT, cat, INITIAL_STOCK]);

  // ---- S1: one payment id, many concurrent identical callbacks
  {
    const o = await newOrder(A);
    const id = payId();
    const rs = await Promise.all(Array.from({ length: 25 }, () => apply(o, id)));
    const outs = rs.map(outcome);
    check("S1 25 concurrent identical captured callbacks → exactly one 'paid', rest 'duplicate'", count(outs, "paid") === 1 && count(outs, "duplicate") === 24, JSON.stringify({ paid: count(outs, "paid"), dup: count(outs, "duplicate"), other: outs.filter((x) => !["paid", "duplicate"].includes(x)) }));
    const [{ c }] = await sysq("select count(*)::int c from public.payments where provider_payment_id=$1", [id]);
    check("S1 exactly one payment row", c === 1);
  }

  // ---- S2: five DIFFERENT payments racing on one order
  {
    const o = await newOrder(A);
    const ids = Array.from({ length: 6 }, payId);
    const outs = (await Promise.all(ids.map((id) => apply(o, id)))).map(outcome);
    check("S2 six different concurrent payments on one order → exactly one 'paid', five flagged duplicates", count(outs, "paid") === 1 && count(outs, "captured_duplicate_payment") === 5, JSON.stringify(outs));
    const [{ c }] = await sysq("select count(*)::int c from public.payments where razorpay_order_id=$1 and requires_refund", [o.rz]);
    check("S2 the five extra payments are flagged requires_refund", c === 5, `flagged=${c}`);
  }

  // ---- S3: capture vs customer cancel, many rounds
  {
    let captureWon = 0, cancelWon = 0, bad = [];
    for (let i = 0; i < 60; i++) {
      const o = await newOrder(A, 1 + (i % 3));
      const [rp, rc] = await Promise.all([jitter(() => apply(o, payId())), jitter(() => cancel(o))]);
      const st = (await sysq("select status from public.orders where id=$1", [o.orderId]))[0].status;
      if (st === "confirmed" && outcome(rp) === "paid" && !rc.ok) captureWon++;
      else if (st === "cancelled" && outcome(rp) === "captured_order_cancelled" && rc.ok) cancelWon++;
      else bad.push({ st, pay: outcome(rp), cancel: rc.ok ? "ok" : rc.error });
    }
    check("S3 capture vs cancel race (60 jittered rounds): every round ends in exactly one consistent outcome", bad.length === 0, `captureWon=${captureWon} cancelWon=${cancelWon} inconsistent=${JSON.stringify(bad.slice(0, 2))}`);
    console.log(`INFO  S3 both orderings exercised: ${captureWon > 0 && cancelWon > 0}`);
    await invariants("after S3");
  }

  // ---- S4: capture vs expiry, many rounds
  {
    let captureWon = 0, expiryWon = 0, bad = [];
    for (let i = 0; i < 60; i++) {
      const o = await newOrder(B, 1 + (i % 2));
      await age(o, 3);
      const [rp, re] = await Promise.all([jitter(() => apply(o, payId())), jitter(() => expire())]);
      const st = (await sysq("select status from public.orders where id=$1", [o.orderId]))[0].status;
      const expired = re.ok && re.rows[0].r.order_ids.includes(o.orderId);
      if (st === "confirmed" && outcome(rp) === "paid" && !expired) captureWon++;
      else if (st === "cancelled" && outcome(rp) === "captured_order_cancelled" && expired) expiryWon++;
      else bad.push({ st, pay: outcome(rp), expired, expErr: re.ok ? null : re.error });
    }
    check("S4 capture vs expiry race (60 jittered rounds): every round ends in exactly one consistent outcome", bad.length === 0, `captureWon=${captureWon} expiryWon=${expiryWon} inconsistent=${JSON.stringify(bad.slice(0, 2))}`);
    console.log(`INFO  S4 both orderings exercised: ${captureWon > 0 && expiryWon > 0}`);
    await invariants("after S4");
  }

  // ---- S5: duplicate webhook event id
  {
    const o = await newOrder(A);
    const id = payId();
    const outs = (await Promise.all(Array.from({ length: 20 }, () => hook("evt_conc_dup_1", o, id)))).map(outcome);
    check("S5 20 concurrent deliveries of one webhook event → one processed, rest 'duplicate_event'", count(outs, "paid") === 1 && count(outs, "duplicate_event") === 19, JSON.stringify({ paid: count(outs, "paid"), dupEvt: count(outs, "duplicate_event"), other: outs.filter((x) => !["paid", "duplicate_event"].includes(x)) }));
    const [{ c }] = await sysq("select count(*)::int c from public.payment_webhook_events where event_id='evt_conc_dup_1'");
    check("S5 exactly one webhook event row", c === 1);
  }

  // ---- S5b: same payment delivered under TWO event ids (payment.captured + order.paid)
  {
    const o = await newOrder(A);
    const id = payId();
    const outs = (await Promise.all([hook("evt_conc_two_a", o, id), hook("evt_conc_two_b", o, id), apply(o, id)])).map(outcome);
    check("S5b one payment via two webhook events + checkout verify concurrently → exactly one 'paid'", count(outs, "paid") === 1 && count(outs, "duplicate") === 2, JSON.stringify(outs));
  }

  // ---- S6: concurrent registration of the Razorpay order for one internal order
  {
    const { orderId, paise } = await (async () => {
      const r = await run("authenticated", A, "select public.create_customer_order($1::jsonb,$2::jsonb,'+91 9876543210',null,gen_random_uuid()) r",
        [JSON.stringify([{ product_id: PRODUCT, size: "M", color: "Wine", quantity: 1 }]), JSON.stringify({ recipient_name: "T", phone: "+91 9876543210", line1: "1 St", city: "C", state: "TN", postal_code: "600001" })]);
      return { orderId: r.rows[0].r.order_id, paise: Math.round(Number(r.rows[0].r.subtotal_inr) * 100) };
    })();
    const rs = await Promise.all(Array.from({ length: 10 }, (_, i) =>
      run("service_role", null, "select public.register_razorpay_order($1,$2,$3,'SEY-C',$4,'INR') r", [orderId, A, `order_RegRace${String(i).padStart(8, "0")}`, paise])));
    const ids = new Set(rs.filter((r) => r.ok).map((r) => r.rows[0].r.razorpay_order_id));
    const [{ c }] = await sysq("select count(*)::int c from public.razorpay_orders where order_id=$1", [orderId]);
    check("S6 10 concurrent registrations → exactly one row and every caller sees the same Razorpay order", c === 1 && ids.size === 1 && rs.every((r) => r.ok), `rows=${c} distinctIds=${ids.size} errors=${rs.filter((r) => !r.ok).length}`);
  }

  // ---- S7: concurrent cancels of the same order restore stock once
  {
    const o = await newOrder(A, 4);
    const before = (await sysq("select stock_quantity s from public.products where id=$1", [PRODUCT]))[0].s;
    const rs = await Promise.all(Array.from({ length: 8 }, () => cancel(o)));
    const after = (await sysq("select stock_quantity s from public.products where id=$1", [PRODUCT]))[0].s;
    check("S7 8 concurrent customer cancels → stock restored exactly once (+4)", after - before === 4 && rs.every((r) => r.ok), `delta=${after - before}`);
  }

  // ---- S8: concurrent expiry runs
  {
    const orders = [];
    for (let i = 0; i < 12; i++) orders.push(await newOrder(i % 2 ? A : B, 2));
    for (const o of orders) await age(o, 5);
    const before = (await sysq("select stock_quantity s from public.products where id=$1", [PRODUCT]))[0].s;
    const rs = await Promise.all(Array.from({ length: 4 }, () => expire()));
    const after = (await sysq("select stock_quantity s from public.products where id=$1", [PRODUCT]))[0].s;
    const total = rs.filter((r) => r.ok).reduce((n, r) => n + r.rows[0].r.expired_count, 0);
    check("S8 4 concurrent expiry runs over 12 old orders → each order expired exactly once and stock restored once (+24)", after - before === 24 && total === 12 && rs.every((r) => r.ok), `delta=${after - before} expiredTotal=${total} errors=${rs.filter((r) => !r.ok).map((r) => r.error)}`);
  }

  // ---- S9: mixed chaos, deadlock hunt
  {
    const orders = [];
    for (let i = 0; i < 24; i++) orders.push(await newOrder(i % 2 ? A : B, 1 + (i % 3)));
    for (const o of orders.filter((_, i) => i % 3 === 0)) await age(o, 4);
    const ops = [];
    for (const o of orders) {
      ops.push(() => apply(o, payId()));
      ops.push(() => apply(o, payId(), "authorized"));
      ops.push(() => cancel(o));
      ops.push(() => adminCancel(o));
      ops.push(() => hook(`evt_chaos_${o.rz}`, o, payId()));
      ops.push(() => hook(`evt_chaos_${o.rz}`, o, payId())); // duplicate event id
      ops.push(() => expire());
    }
    for (let i = ops.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ops[i], ops[j]] = [ops[j], ops[i]]; }
    const rs = [];
    for (let i = 0; i < ops.length; i += 24) rs.push(...(await Promise.all(ops.slice(i, i + 24).map((f) => f()))));
    const deadlocks = rs.filter((r) => !r.ok && (r.code === "40P01" || /deadlock/i.test(r.error ?? "")));
    const serial = rs.filter((r) => !r.ok && r.code === "40001");
    const unexpected = rs.filter((r) => !r.ok && !/Only pending|Order not found|already|Not authorised/.test(r.error ?? "") && r.code !== "40P01" && r.code !== "40001");
    check(`S9 ${ops.length} mixed concurrent operations: no deadlocks`, deadlocks.length === 0, `deadlocks=${deadlocks.length}`);
    check("S9 no serialization failures or unexpected errors", serial.length === 0 && unexpected.length === 0, `serial=${serial.length} unexpected=${JSON.stringify(unexpected.slice(0, 2).map((r) => r.error))}`);
    await invariants("after S9 chaos");
  }

  // ---- S10: capture vs ADMIN cancel (works on pending AND paid orders) - final state must be identical either way
  {
    let bad = [];
    for (let i = 0; i < 30; i++) {
      const o = await newOrder(i % 2 ? A : B, 1 + (i % 3));
      const before = (await sysq("select stock_quantity s from public.products where id=$1", [PRODUCT]))[0].s;
      const id = payId();
      const [rp, rc] = await Promise.all([jitter(() => apply(o, id)), jitter(() => adminCancel(o))]);
      const [ord] = await sysq("select status from public.orders where id=$1", [o.orderId]);
      const [pay] = await sysq("select status, requires_refund, refund_status from public.payments where provider_payment_id=$1", [id]);
      const [resv] = await sysq("select string_agg(status, ',') s from public.order_stock_reservations where order_id=$1", [o.orderId]);
      const after = (await sysq("select stock_quantity s from public.products where id=$1", [PRODUCT]))[0].s;
      const ok = ord.status === "cancelled" && pay?.status === "captured" && pay.requires_refund === true && pay.refund_status === "required" && resv.s === "restored" && after === before + o.qty && rc.ok;
      if (!ok) bad.push({ ord: ord.status, pay, resv: resv.s, delta: after - before, cancel: rc.ok ? "ok" : rc.error, pay2: outcome(rp) });
    }
    check("S10 capture vs admin-cancel (30 rounds): always cancelled + payment captured + refund flagged + stock restored exactly once", bad.length === 0, JSON.stringify(bad.slice(0, 2)));
    await invariants("after S10");
  }

  // ---- S11: plain-UPDATE bypass attempts are refused even with other transactions active
  {
    const o = await newOrder(A, 2);
    const stockBefore = (await sysq("select stock_quantity s from public.products where id=$1", [PRODUCT]))[0].s;
    const attempts = await Promise.all([
      run("authenticated", ADMIN, "update public.orders set status='cancelled' where id=$1", [o.orderId]),
      run("authenticated", ADMIN, "update public.orders set status='shipped' where id=$1", [o.orderId]),
      run("authenticated", A, "update public.orders set status='confirmed' where id=$1 returning id", [o.orderId]),
    ]);
    const st = (await sysq("select status from public.orders where id=$1", [o.orderId]))[0].status;
    const stockAfter = (await sysq("select stock_quantity s from public.products where id=$1", [PRODUCT]))[0].s;
    check("S11 direct UPDATE cancel / skip-ahead / self-confirm attempts are all refused; order and stock unchanged",
      !attempts[0].ok && !attempts[1].ok && (!attempts[2].ok || attempts[2].rows.length === 0) && st === "pending" && stockBefore === stockAfter,
      JSON.stringify(attempts.map((a) => (a.ok ? `rows=${a.rows.length}` : a.error.slice(0, 40)))));
  }

  // ---- S12: forged session SETTINGS (set_config) never grant privileged access
  {
    const o = await newOrder(A, 1);
    const spoofRun = async (role, uid, sql, params = []) => {
      const c = await conn();
      try {
        await c.query("begin");
        await c.query(`set local role ${role}`);
        await c.query("select set_config('request.jwt.claim.sub',$1,true)", [uid ?? ""]);
        await c.query("select set_config('request.jwt.claim.role','service_role',true), set_config('request.jwt.claims',$1,true), set_config('seyon.internal_stock_rpc','on',true)", [JSON.stringify({ role: "service_role" })]);
        const r = await c.query(sql, params);
        await c.query("commit");
        return { ok: true, rows: r.rows };
      } catch (e) { try { await c.query("rollback"); } catch {} return { ok: false, error: e.message }; }
      finally { await c.end(); }
    };
    const targets = [
      ["cancel A's order as B", "authenticated", B, "select public.cancel_order_and_restore_stock($1,'x')", [o.orderId]],
      ["service_cancel_order", "authenticated", B, "select public.service_cancel_order($1,'x')", [o.orderId]],
      ["admin_cancel_order", "authenticated", B, "select public.admin_cancel_order($1,'x')", [o.orderId]],
      ["expire_unpaid_orders", "authenticated", B, "select public.expire_unpaid_orders(60,5)", []],
      ["apply_razorpay_payment", "authenticated", B, "select public.apply_razorpay_payment($1,$2,$3,'INR','captured',$4)", [o.rz, payId(), o.paise, o.user]],
      ["admin_set_refund_status", "authenticated", B, "select public.admin_set_refund_status($1,'completed','rfnd_x')", [A]],
      ["_cancel_order_internal", "authenticated", B, "select public._cancel_order_internal($1,'x',true)", [o.orderId]],
      ["anon: cancel", "anon", null, "select public.cancel_order_and_restore_stock($1,'x')", [o.orderId]],
      ["anon: service_cancel_order", "anon", null, "select public.service_cancel_order($1,'x')", [o.orderId]],
    ];
    const outs = [];
    for (const [name, role, uid, sql, params] of targets) outs.push([name, await spoofRun(role, uid, sql, params)]);
    const leaked = outs.filter(([, x]) => x.ok);
    const st = (await sysq("select status from public.orders where id=$1", [o.orderId]))[0].status;
    check("S12 forged claim/GUC settings: every privileged call is still refused; order untouched", leaked.length === 0 && st === "pending", `leaked=${JSON.stringify(leaked.map(([n]) => n))}`);
  }

  // ---- INFO (not a defence claim): Supabase's login-role topology
  {
    await sysq("create role authenticator_probe login noinherit password 'pw'; grant anon, authenticated, service_role to authenticator_probe;");
    const probe = new pg.Client({ host: "127.0.0.1", port: PORT, user: "authenticator_probe", password: "pw", database: "postgres" });
    await probe.connect();
    await probe.query("begin");
    await probe.query("set local role authenticated");
    const can = await probe.query("set local role service_role").then(() => true).catch(() => false);
    await probe.query("rollback");
    await probe.end();
    console.log(`INFO  Supabase-style login topology (authenticator is a member of anon/authenticated/service_role): arbitrary SQL inside an 'authenticated' request ${can ? "CAN" : "cannot"} SET ROLE service_role. No database check can stop arbitrary SQL execution; PostgREST not exposing it is the boundary.`);
  }

  // ---- S13: concurrent checkout with ONE idempotency key creates one order
  {
    const stockBefore = (await sysq("select stock_quantity s from public.products where id=$1", [PRODUCT]))[0].s;
    const key = "77777777-0000-4000-8000-000000000001";
    const place = () => run("authenticated", A, "select public.create_customer_order($1::jsonb,$2::jsonb,'+91 9876543210',null,$3) r",
      [JSON.stringify([{ product_id: PRODUCT, size: "M", color: "Wine", quantity: 2 }]), JSON.stringify({ recipient_name: "T", phone: "+91 9876543210", line1: "1 St", city: "C", state: "TN", postal_code: "600001" }), key]);
    const rs = await Promise.all(Array.from({ length: 25 }, place));
    const ids = new Set(rs.filter((r) => r.ok).map((r) => r.rows[0].r.order_id));
    const stockAfter = (await sysq("select stock_quantity s from public.products where id=$1", [PRODUCT]))[0].s;
    const [{ c }] = await sysq("select count(*)::int c from public.orders where idempotency_key=$1", [key]);
    check("S13 25 concurrent submissions with one idempotency key: one order, stock deducted once", rs.every((r) => r.ok) && ids.size === 1 && c === 1 && stockBefore - stockAfter === 2, `orders=${c} distinct=${ids.size} deducted=${stockBefore - stockAfter} errors=${rs.filter((r) => !r.ok).length}`);
  }

  // ---- S14: many customers race for the last few pieces: never oversold
  {
    const scarce = "22222222-0000-4000-8000-000000000002";
    const [{ id: cat }] = await sysq("select id from public.categories limit 1");
    await sysq(`insert into public.products(id,slug,reference_code,name,category_id,is_published,price_inr,stock_status,stock_quantity,sizes,colors)
                values($1,'scarce','SC-1','Scarce',$2,true,100,'in_stock',5,'{M}','[{"name":"Wine","hex":"#482B36"}]')`, [scarce, cat]);
    const place = (i) => run("authenticated", i % 2 ? A : B, "select public.create_customer_order($1::jsonb,$2::jsonb,'+91 9876543210',null,gen_random_uuid()) r",
      [JSON.stringify([{ product_id: scarce, size: "M", color: "Wine", quantity: 1 }]), JSON.stringify({ recipient_name: "T", phone: "+91 9876543210", line1: "1 St", city: "C", state: "TN", postal_code: "600001" })]);
    const rs = await Promise.all(Array.from({ length: 30 }, (_, i) => place(i)));
    const won = rs.filter((r) => r.ok).length;
    const [p] = await sysq("select stock_quantity s, stock_status st from public.products where id=$1", [scarce]);
    check("S14 30 concurrent buyers for 5 pieces: exactly 5 succeed, stock 0, marked out of stock", won === 5 && p.s === 0 && p.st === "out_of_stock" && rs.filter((r) => !r.ok).every((r) => /out of stock|Insufficient stock/.test(r.error)), `succeeded=${won} stock=${p.s} status=${p.st}`);
  }

  // ---- S15: several e-mail dispatchers at once never claim the same message
  {
    await sysq("update auth.users set email = 'user-' || left(id::text, 36) || '@test.invalid'");
    const [{ c: due }] = await sysq("select count(*)::int c from public.email_outbox where status='pending' and next_attempt_at <= now()");
    const rs = await Promise.all(Array.from({ length: 12 }, () => run("service_role", null, "select id from public.claim_email_batch(100)")));
    const ids = rs.flatMap((r) => (r.ok ? r.rows.map((x) => String(x.id)) : []));
    check("S15 12 concurrent e-mail claims: no message claimed twice", rs.every((r) => r.ok) && due > 0 && new Set(ids).size === ids.length && ids.length === Math.min(due, 1200), `due=${due} claimed=${ids.length} distinct=${new Set(ids).size}`);
    const [{ c: dup }] = await sysq("select count(*)::int c from (select dedupe_key from public.email_outbox group by dedupe_key having count(*) > 1) x");
    check("S15 repeated payment callbacks and webhooks queued each notice once", dup === 0, `duplicates=${dup}`);
  }

  // ---- S16: overlapping scheduler runs expire each unpaid order once
  {
    const orders = [];
    for (let i = 0; i < 10; i++) {
      const o = await newOrder(A, 2);
      await age(o, 3);
      orders.push(o.orderId);
    }
    const rs = await Promise.all(Array.from({ length: 8 }, () => run("service_role", null, "select public.run_order_expiry(60, 500) r")));
    const expired = rs.flatMap((r) => (r.ok ? r.rows[0].r.order_ids ?? [] : []));
    const mine = expired.filter((id) => orders.includes(id));
    check("S16 8 overlapping expiry runs: every aged order expired exactly once", rs.every((r) => r.ok && r.rows[0].r.ok) && mine.length === 10 && new Set(mine).size === 10, `expired=${mine.length} distinct=${new Set(mine).size}`);
    const [{ c }] = await sysq("select count(*)::int c from public.job_runs where job='expire_unpaid_orders' and ok");
    check("S16 every run is recorded", c >= 8, `recorded=${c}`);
  }

  // ---- S17: one customer, many simultaneous review submissions
  {
    const rs = await Promise.all(Array.from({ length: 15 }, () => run("authenticated", B, "insert into public.reviews(product_id,user_id,rating,body,is_approved) values($1,$2,5,'Concurrent review text',false)", [PRODUCT, B])));
    const [{ c }] = await sysq("select count(*)::int c from public.reviews where product_id=$1 and user_id=$2", [PRODUCT, B]);
    check("S17 15 concurrent reviews by one customer: exactly one stored", c === 1 && rs.filter((r) => r.ok).length === 1 && rs.filter((r) => !r.ok).every((r) => r.code === "23505"), `stored=${c}`);
  }

  await invariants("final");
} catch (e) {
  console.error("HARNESS ERROR:", e.message);
  results.push({ name: "harness", ok: false, detail: e.message });
} finally {
  try { await server.stop(); } catch {}
  fs.rmSync(dataDir, { recursive: true, force: true });
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
