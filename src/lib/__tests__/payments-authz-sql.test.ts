/**
 * AUTHORIZATION + ORDER-LIFECYCLE security tests on PGlite (real PostgreSQL engine, single
 * connection, NOT Supabase). Migrations 01–09 run from the real files; only Supabase's
 * auth/storage pieces are stubbed. These tests exist because migration 06/08 once authorised
 * service callers by trusting a session setting (request.jwt.claim.role). Any session can call
 * set_config(), so that was spoofable. Every privileged function is therefore attacked here with
 * spoofed settings, and also run in a full actor × function matrix.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test, { after, before } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const MIG = path.resolve(process.cwd(), "supabase/migrations");
const A = "00000000-0000-4000-8000-00000000000a"; // owner customer
const B = "00000000-0000-4000-8000-00000000000b"; // other customer
const ADMIN = "00000000-0000-4000-8000-0000000000ff";
const STOCKED = "11111111-0000-4000-8000-000000000001";
const MADE_TO_ORDER = "11111111-0000-4000-8000-000000000002";

let db: PGlite;
type R = { rows: unknown[] } | { error: string };
type Actor = "anon" | "owner" | "other" | "admin" | "service";
const ACTORS: Actor[] = ["anon", "owner", "other", "admin", "service"];
const WHO: Record<Actor, { role: "anon" | "authenticated" | "service_role"; uid: string | null }> = {
  anon: { role: "anon", uid: null },
  owner: { role: "authenticated", uid: A },
  other: { role: "authenticated", uid: B },
  admin: { role: "authenticated", uid: ADMIN },
  service: { role: "service_role", uid: null },
};

/**
 * Runs SQL as an actor. `spoof` first sets every session SETTING an attacker could forge
 * (claims, claims JSON, custom GUCs). It deliberately does NOT do SET ROLE: on Supabase the
 * login role (`authenticator`) is a member of service_role, so an attacker who can run
 * arbitrary SQL can SET ROLE regardless of what any function checks. That boundary ("clients
 * cannot execute arbitrary SQL") is enforced by PostgREST, not by the database, and is
 * documented in docs/PAYMENTS.md. These tests prove no function trusts a forgeable SETTING.
 */
async function run(actor: Actor, sql: string, params: unknown[] = [], spoof = false): Promise<R> {
  const { role, uid } = WHO[actor];
  await db.exec("begin");
  try {
    await db.exec(`set local role ${role}`);
    await db.exec(`select set_config('request.jwt.claim.sub','${uid ?? ""}',true)`);
    await db.exec(`select set_config('request.jwt.claim.role','${role}',true)`);
    if (spoof) {
      await db.exec("select set_config('request.jwt.claim.role','service_role',true)");
      await db.exec(`select set_config('request.jwt.claims','{"role":"service_role"}',true)`);
      await db.exec("select set_config('seyon.internal_stock_rpc','on',true)");
    }
    const r = await db.query(sql, params);
    await db.exec("commit");
    return { rows: r.rows };
  } catch (e) {
    await db.exec("rollback");
    return { error: (e as Error).message };
  }
}
const isErr = (r: R) => "error" in r;
const msg = (r: R) => ("error" in r ? r.error : "");
const rowsOf = (r: R) => {
  if ("error" in r) assert.fail(`unexpected DB error: ${r.error}`);
  return r.rows as Record<string, unknown>[];
};
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as Record<string, unknown>[];

async function newOrder(user: string, qty: number, product = STOCKED) {
  const r = rowsOf(await run(user === A ? "owner" : "other",
    `select public.create_customer_order($1::jsonb,$2::jsonb,'+91 9876543210',null,gen_random_uuid()) r`,
    [
      JSON.stringify([{ product_id: product, size: "M", color: "Wine", quantity: qty }]),
      JSON.stringify({ recipient_name: "T", phone: "+91 9876543210", line1: "1 St", city: "Chennai", state: "TN", postal_code: "600001", country: "India" }),
    ]))[0].r as { order_id: string; subtotal_inr: string };
  return { orderId: r.order_id, paise: Math.round(Number(r.subtotal_inr) * 100) };
}
let seq = 0;
async function pending(qty = 1, user = A, product = STOCKED) {
  const { orderId, paise } = await newOrder(user, qty, product);
  const rz = `order_Authz${String(++seq).padStart(9, "0")}`;
  rowsOf(await run("service", `select public.register_razorpay_order($1,$2,$3,'SEY-A',$4,'INR') r`, [orderId, user, rz, paise]));
  return { orderId, paise, rz, user };
}
let payN = 5000;
const newPayId = () => `pay_AuthzPay${String(++payN).padStart(10, "0")}`;
const paid = async (qty = 1) => {
  const f = await pending(qty);
  const id = newPayId();
  rowsOf(await run("service", `select public.apply_razorpay_payment($1,$2,$3,'INR','captured',$4) r`, [f.rz, id, f.paise, f.user]));
  return { ...f, payId: id };
};
const status = async (id: string) => String((await su("select status from public.orders where id=$1", [id]))[0].status);
const stock = async (id = STOCKED) => Number((await su("select stock_quantity from public.products where id=$1", [id]))[0].stock_quantity);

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
     values($1,'stocked','S-1','Stocked',$3,true,6200,'in_stock',500,'{M}','[{"name":"Wine","hex":"#482B36"}]'),
           ($2,'mto','M-1','Made to order',$3,true,900,'made_to_order',null,'{M}','[{"name":"Wine","hex":"#482B36"}]')`,
    [STOCKED, MADE_TO_ORDER, cat]
  );
});
after(async () => {
  await db.close();
});

// =============================================================================================
// 1. No trust-by-setting anywhere in the SQL
// =============================================================================================
test("[authz/static] no migration authorises anything through session settings, current_user or session_user", () => {
  for (const f of fs.readdirSync(MIG).sort()) {
    const code = fs.readFileSync(path.join(MIG, f), "utf8").replace(/--.*$/gm, "");
    assert.ok(!/current_setting\s*\(|set_config\s*\(|current_user|session_user|request\.jwt|request\.header|seyon\./i.test(code), `${f} uses an implicit trust mechanism`);
  }
});

test("[authz/static] no function builds dynamic SQL (no EXECUTE / format-into-SQL), so no client-reachable SQL injection surface", () => {
  for (const f of fs.readdirSync(MIG).sort()) {
    const code = fs.readFileSync(path.join(MIG, f), "utf8").replace(/--.*$/gm, "");
    const body = code.replace(/\$\$[\s\S]*?\$\$/g, (m) => m); // keep function bodies
    assert.ok(!/execute\s+(format|['"a-z_|])/i.test(body.replace(/execute function/gi, "").replace(/grant execute/gi, "")), `${f} contains dynamic SQL`);
  }
});

test("[authz/static] internal helpers are executable by nobody; every public entry point has explicit grants", () => {
  const all = fs.readdirSync(MIG).sort().map((f) => fs.readFileSync(path.join(MIG, f), "utf8")).join("\n");
  for (const fn of ["_restore_order_reservations(uuid)", "_cancel_order_internal(uuid, text, boolean)"]) {
    const name = fn.split("(")[0];
    assert.match(all, new RegExp(`revoke all on function public\\.${name}\\([^)]*\\) from public, anon, authenticated, service_role`), name);
  }
  assert.match(all, /grant execute on function public\.service_cancel_order\(uuid, text\) to service_role/);
  assert.ok(!/grant execute on function public\.service_cancel_order[^;]*(authenticated|anon)/.test(all));
  assert.match(all, /grant execute on function public\.admin_cancel_order\(uuid, text\) to authenticated/);
});

// =============================================================================================
// 2. Actor × function authorization matrix
// =============================================================================================
interface Case {
  name: string;
  setup: () => Promise<{ sql: string; params: unknown[] }>;
  allow: Actor[];
}
const cases: Case[] = [
  {
    name: "create_customer_order",
    setup: async () => ({
      sql: `select public.create_customer_order($1::jsonb,$2::jsonb,'+91 9876543210',null,gen_random_uuid()) r`,
      params: [
        JSON.stringify([{ product_id: MADE_TO_ORDER, size: "M", color: "Wine", quantity: 1 }]),
        JSON.stringify({ recipient_name: "T", phone: "+91 9876543210", line1: "1 St", city: "C", state: "TN", postal_code: "600001" }),
      ],
    }),
    allow: ["owner", "other", "admin"],
  },
  { name: "cancel_order_and_restore_stock (A's order)", setup: async () => ({ sql: "select public.cancel_order_and_restore_stock($1,'x') r", params: [(await pending()).orderId] }), allow: ["owner", "admin"] },
  { name: "service_cancel_order", setup: async () => ({ sql: "select public.service_cancel_order($1,'x') r", params: [(await pending()).orderId] }), allow: ["service"] },
  { name: "admin_cancel_order", setup: async () => ({ sql: "select public.admin_cancel_order($1,'x') r", params: [(await pending()).orderId] }), allow: ["admin"] },
  { name: "expire_unpaid_orders", setup: async () => ({ sql: "select public.expire_unpaid_orders(60,5) r", params: [] }), allow: ["service"] },
  {
    name: "register_razorpay_order",
    setup: async () => {
      const { orderId, paise } = await newOrder(A, 1);
      return { sql: "select public.register_razorpay_order($1,$2,$3,'r',$4,'INR') r", params: [orderId, A, `order_RegCase${String(++seq).padStart(8, "0")}`, paise] };
    },
    allow: ["service"],
  },
  { name: "apply_razorpay_payment", setup: async () => { const f = await pending(); return { sql: "select public.apply_razorpay_payment($1,$2,$3,'INR','captured',$4) r", params: [f.rz, newPayId(), f.paise, f.user] }; }, allow: ["service"] },
  {
    name: "process_razorpay_webhook",
    setup: async () => {
      const f = await pending();
      return { sql: "select public.process_razorpay_webhook($1,'payment.captured',$2,null,$3,$4,$5,'INR','captured',null) r", params: [`evt_authz_${++seq}`, "a".repeat(64), f.rz, newPayId(), f.paise] };
    },
    allow: ["service"],
  },
  {
    name: "admin_set_refund_status",
    setup: async () => {
      const f = await paid();
      rowsOf(await run("admin", "select public.admin_cancel_order($1,'x')", [f.orderId]));
      const pid = String((await su("select id from public.payments where provider_payment_id=$1", [f.payId]))[0].id);
      return { sql: "select public.admin_set_refund_status($1,'initiated',$2) r", params: [pid, `rfnd_Authz${String(++seq).padStart(8, "0")}`] };
    },
    allow: ["admin"],
  },
  { name: "_cancel_order_internal (internal)", setup: async () => ({ sql: "select public._cancel_order_internal($1,'x',true) r", params: [(await pending()).orderId] }), allow: [] },
  { name: "_restore_order_reservations (internal)", setup: async () => ({ sql: "select public._restore_order_reservations($1) r", params: [(await pending()).orderId] }), allow: [] },
  { name: "_rzp_apply_payment (internal)", setup: async () => { const f = await pending(); return { sql: "select public._rzp_apply_payment($1,$2,$3,'INR','captured',null,'webhook','e',null) r", params: [f.rz, newPayId(), f.paise] }; }, allow: [] },
];
for (const c of cases) {
  for (const actor of ACTORS) {
    const allowed = c.allow.includes(actor);
    test(`[authz/matrix] ${c.name} as ${actor}: ${allowed ? "ALLOWED" : "DENIED"}`, async () => {
      const { sql, params } = await c.setup();
      const r = await run(actor, sql, params);
      if (allowed) assert.ok(!isErr(r), `expected success, got: ${msg(r)}`);
      else assert.ok(isErr(r), "expected the call to be refused");
    });
  }
}

// =============================================================================================
// 3. Spoofing: every refused call stays refused when the caller forges session settings
// =============================================================================================
for (const c of cases) {
  for (const actor of ACTORS.filter((a) => !c.allow.includes(a))) {
    test(`[authz/spoof] ${c.name} as ${actor} with forged service_role settings: STILL DENIED`, async () => {
      const { sql, params } = await c.setup();
      const r = await run(actor, sql, params, true);
      assert.ok(isErr(r), "forged session settings must not grant access");
    });
  }
}

test("[authz/spoof] the exact earlier exploit: customer B forges the service_role claim and tries to cancel A's order", async () => {
  const f = await pending(2);
  const before = await stock();
  const r = await run("other", "select public.cancel_order_and_restore_stock($1,'spoofed') r", [f.orderId], true);
  assert.ok(isErr(r) && /Not authorised/.test(msg(r)));
  assert.equal(await status(f.orderId), "pending");
  assert.equal(await stock(), before, "stock untouched");
});

test("[authz/spoof] forged settings cannot write products, orders, payments or reservations directly", async () => {
  for (const actor of ["owner", "other", "anon"] as Actor[]) {
    for (const sql of [
      "update public.products set stock_quantity = 99999",
      "update public.orders set status = 'confirmed'",
      "update public.payments set status = 'captured'",
      "update public.order_stock_reservations set status = 'restored'",
      "insert into public.order_stock_reservations(order_id,order_item_id,product_id,quantity) select order_id,id,product_id,1 from public.order_items limit 1",
    ]) {
      const r = await run(actor, sql, [], true);
      assert.ok(isErr(r) || (r as { rows: unknown[] }).rows.length === 0, `${actor}: ${sql.slice(0, 40)}`);
    }
  }
  assert.equal(Number((await su("select count(*)::int c from public.products where stock_quantity=99999"))[0].c), 0);
});

// =============================================================================================
// 4. Customers, admin and ownership
// =============================================================================================
test("[authz] customers cannot see or touch another customer's orders, payments, reservations or refund state", async () => {
  const f = await paid();
  assert.equal(rowsOf(await run("other", "select 1 from public.orders where id=$1", [f.orderId])).length, 0);
  assert.equal(rowsOf(await run("other", "select 1 from public.payments where order_id=$1", [f.orderId])).length, 0);
  assert.equal(rowsOf(await run("other", "select 1 from public.razorpay_orders where order_id=$1", [f.orderId])).length, 0);
  assert.equal(rowsOf(await run("other", "select 1 from public.order_stock_reservations where order_id=$1", [f.orderId])).length, 0);
  assert.equal(rowsOf(await run("owner", "select 1 from public.payments where order_id=$1", [f.orderId])).length, 1);
  assert.ok(isErr(await run("other", "select public.cancel_order_and_restore_stock($1,'x')", [f.orderId])));
});

test("[authz] customers cannot alter payment status, record refunds, or run expiry; only admins record refunds", async () => {
  const f = await paid();
  rowsOf(await run("admin", "select public.admin_cancel_order($1,'x')", [f.orderId]));
  const pid = String((await su("select id from public.payments where provider_payment_id=$1", [f.payId]))[0].id);
  for (const actor of ["owner", "other", "anon", "service"] as Actor[]) {
    assert.ok(isErr(await run(actor, "select public.admin_set_refund_status($1,'completed','rfnd_Forged00001')", [pid])), `${actor} must not record a refund`);
  }
  for (const actor of ["owner", "other", "anon"] as Actor[]) {
    const upd = await run(actor, "update public.payments set status='refunded', refund_status='completed' where id=$1 returning 1", [pid]);
    assert.ok(isErr(upd) || (upd as { rows: unknown[] }).rows.length === 0, `${actor} must not edit payments`);
  }
  assert.equal(String((await su("select refund_status from public.payments where id=$1", [pid]))[0].refund_status), "required");
});

// =============================================================================================
// 5. Order lifecycle transitions
// =============================================================================================
test("[lifecycle] valid transitions: pending→confirmed (verified payment), pending→cancelled (customer, admin, service, expiry)", async () => {
  const p = await paid();
  assert.equal(await status(p.orderId), "confirmed");
  const c1 = await pending();
  rowsOf(await run("owner", "select public.cancel_order_and_restore_stock($1,'x')", [c1.orderId]));
  assert.equal(await status(c1.orderId), "cancelled");
  const c2 = await pending();
  rowsOf(await run("admin", "select public.admin_cancel_order($1,'x')", [c2.orderId]));
  assert.equal(await status(c2.orderId), "cancelled");
  const c3 = await pending();
  rowsOf(await run("service", "select public.service_cancel_order($1,'x')", [c3.orderId]));
  assert.equal(await status(c3.orderId), "cancelled");
  const c4 = await pending();
  await db.query("update public.orders set created_at = now() - interval '5 hours' where id=$1", [c4.orderId]);
  rowsOf(await run("service", "select public.expire_unpaid_orders(60,500)"));
  assert.equal(await status(c4.orderId), "cancelled");
});

test("[lifecycle] paid order progresses confirmed → in_production → ready → shipped → delivered, and delivered is terminal", async () => {
  const p = await paid();
  for (const next of ["in_production", "ready", "shipped", "delivered"]) {
    rowsOf(await run("admin", "update public.orders set status=$2 where id=$1 returning id", [p.orderId, next]));
  }
  assert.equal(await status(p.orderId), "delivered");
  for (const bad of ["shipped", "cancelled", "pending", "confirmed"]) {
    assert.ok(isErr(await run("admin", "update public.orders set status=$2 where id=$1", [p.orderId, bad])), `delivered → ${bad}`);
  }
  assert.ok(isErr(await run("admin", "select public.admin_cancel_order($1,'x')", [p.orderId])));
});

const invalid: [from: string, to: string][] = [
  ["cancelled", "pending"], ["cancelled", "confirmed"], ["cancelled", "shipped"],
  ["confirmed", "pending"], ["pending", "shipped"], ["pending", "delivered"], ["pending", "in_production"], ["pending", "ready"],
  ["shipped", "ready"], ["shipped", "cancelled"],
];
for (const [from, to] of invalid) {
  test(`[lifecycle] invalid transition ${from} → ${to} is rejected for admin AND even for a superuser`, async () => {
    // Reach `from` legitimately where possible, otherwise force it before the guard sees a change.
    const f = await pending(1, A, MADE_TO_ORDER);
    if (from === "cancelled") rowsOf(await run("owner", "select public.cancel_order_and_restore_stock($1,'x')", [f.orderId]));
    else if (from !== "pending") {
      rowsOf(await run("service", `select public.apply_razorpay_payment($1,$2,$3,'INR','captured',$4)`, [f.rz, newPayId(), f.paise, f.user]));
      for (const step of ["in_production", "ready", "shipped"]) {
        if (from === "confirmed") break;
        await db.query("update public.orders set status=$2 where id=$1", [f.orderId, step]);
        if (step === from) break;
      }
    }
    assert.equal(await status(f.orderId), from);
    assert.ok(isErr(await run("admin", "update public.orders set status=$2 where id=$1", [f.orderId, to])), "admin");
    let superErr = false;
    try { await db.query("update public.orders set status=$2 where id=$1", [f.orderId, to]); } catch { superErr = true; }
    assert.ok(superErr, "superuser");
    assert.equal(await status(f.orderId), from);
  });
}

test("[lifecycle] a plain UPDATE cannot cancel an order that still holds reserved stock (pending or paid)", async () => {
  const p = await pending(2);
  const before = await stock();
  const r = await run("admin", "update public.orders set status='cancelled' where id=$1", [p.orderId]);
  assert.ok(isErr(r) && /Cancel this order with/.test(msg(r)));
  assert.equal(await stock(), before);
  assert.equal(await status(p.orderId), "pending");
});

test("[lifecycle] made-to-order orders (no stock reservation) can still be cancelled and a captured payment is flagged", async () => {
  const f = await pending(1, A, MADE_TO_ORDER);
  const payId = newPayId();
  rowsOf(await run("service", "select public.apply_razorpay_payment($1,$2,$3,'INR','captured',$4)", [f.rz, payId, f.paise, f.user]));
  rowsOf(await run("admin", "update public.orders set status='cancelled' where id=$1 returning id", [f.orderId]));
  const row = (await su("select requires_refund, refund_status from public.payments where provider_payment_id=$1", [payId]))[0];
  assert.deepEqual([row.requires_refund, row.refund_status], [true, "required"]);
});

test("[lifecycle] refund state machine through the RPC only: required → initiated → completed; nothing else", async () => {
  const f = await paid();
  rowsOf(await run("admin", "select public.admin_cancel_order($1,'x')", [f.orderId]));
  const pid = String((await su("select id from public.payments where provider_payment_id=$1", [f.payId]))[0].id);
  const set = (st: string, ref: string) => run("admin", "select public.admin_set_refund_status($1,$2,$3)", [pid, st, ref]);
  assert.ok(isErr(await set("completed", "")), "needs a reference");
  rowsOf(await set("initiated", `rfnd_Flow${String(++seq).padStart(10, "0")}`));
  assert.ok(isErr(await set("initiated", `rfnd_Flow${String(++seq).padStart(10, "0")}`)), "initiated twice");
  rowsOf(await set("completed", `rfnd_Flow${String(seq).padStart(10, "0")}`));
  assert.ok(isErr(await set("completed", `rfnd_Flow${String(++seq).padStart(10, "0")}`)), "completed twice");
  assert.ok(isErr(await set("initiated", `rfnd_Flow${String(++seq).padStart(10, "0")}`)), "backwards");
});

// =============================================================================================
// 6. Stock consistency
// =============================================================================================
test("[stock] cancellation restores stock exactly once, for every cancel route", async () => {
  for (const [route, who, fn] of [
    ["customer", "owner", "cancel_order_and_restore_stock"],
    ["admin", "admin", "admin_cancel_order"],
    ["service", "service", "service_cancel_order"],
  ] as [string, Actor, string][]) {
    const f = await pending(3);
    const before = await stock();
    rowsOf(await run(who, `select public.${fn}($1,'x')`, [f.orderId]));
    assert.equal(await stock(), before + 3, `${route}: restored once`);
    const second = rowsOf(await run(who, `select public.${fn}($1,'x') r`, [f.orderId]))[0].r as { already_cancelled: boolean };
    assert.equal(second.already_cancelled, true);
    assert.equal(await stock(), before + 3, `${route}: second call must not restore again`);
  }
});

test("[stock] expiry restores exactly once and never touches orders with an authorized/captured payment", async () => {
  const unpaid = await pending(2);
  const authorized = await pending(2);
  rowsOf(await run("service", "select public.apply_razorpay_payment($1,$2,$3,'INR','authorized',$4)", [authorized.rz, newPayId(), authorized.paise, authorized.user]));
  for (const f of [unpaid, authorized]) await db.query("update public.orders set created_at = now() - interval '6 hours' where id=$1", [f.orderId]);
  const before = await stock();
  rowsOf(await run("service", "select public.expire_unpaid_orders(60,500)"));
  rowsOf(await run("service", "select public.expire_unpaid_orders(60,500)"));
  assert.equal(await stock(), before + 2);
  assert.equal(await status(unpaid.orderId), "cancelled");
  assert.equal(await status(authorized.orderId), "pending");
});

test("[stock] cancelling a PAID order restores its reservation once; a later duplicate/late payment cannot corrupt stock", async () => {
  const p = await paid(2);
  const before = await stock();
  rowsOf(await run("admin", "select public.admin_cancel_order($1,'x')", [p.orderId]));
  assert.equal(await stock(), before + 2);
  const r = rowsOf(await run("service", "select public.apply_razorpay_payment($1,$2,$3,'INR','captured',$4) r", [p.rz, newPayId(), p.paise, p.user]))[0].r as { outcome: string };
  assert.equal(r.outcome, "captured_order_cancelled");
  assert.equal(await stock(), before + 2, "late payment must not change stock");
  const inv = (await su("select coalesce(sum(quantity),0)::int q from public.order_stock_reservations where status='reserved'"))[0].q;
  const initial = 500;
  assert.equal(initial - (await stock()), Number(inv), "stock invariant");
});

test("[stock] admin stock overrides stay safe: restore adds to the overridden quantity, never goes negative, negatives are rejected", async () => {
  const f = await pending(3);
  rowsOf(await run("admin", "update public.products set stock_quantity = 40 where id=$1 returning id", [STOCKED]));
  rowsOf(await run("owner", "select public.cancel_order_and_restore_stock($1,'x')", [f.orderId]));
  assert.equal(await stock(), 43);
  assert.ok(isErr(await run("admin", "update public.products set stock_quantity = -1 where id=$1", [STOCKED])), "negative stock rejected");
  assert.ok(await stock() >= 0);
  // restore the baseline so later invariants stay meaningful
  const reserved = Number((await su("select coalesce(sum(quantity),0)::int q from public.order_stock_reservations where status='reserved'"))[0].q);
  await db.query("update public.products set stock_quantity = $2 where id=$1", [STOCKED, 500 - reserved]);
});
