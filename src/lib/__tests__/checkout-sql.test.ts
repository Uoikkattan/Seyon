/**
 * DATABASE tests (PGlite = real PostgreSQL engine, single connection, NOT Supabase) for the
 * real create_customer_order function and the enquiry throttle (migration 11).
 * Concurrency is covered by scripts/realpg-concurrency.mjs.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test, { after, before } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const MIG = path.resolve(process.cwd(), "supabase/migrations");
const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const P = (n: number) => `11111111-0000-4000-8000-00000000000${n}`;
const STOCKED = P(1), UNPUBLISHED = P(2), UNPRICED = P(3), SOLD_OUT = P(4);

let db: PGlite;
type R = { rows: Record<string, unknown>[] } | { error: string };
async function run(role: "anon" | "authenticated", uid: string, sql: string, params: unknown[] = []): Promise<R> {
  await db.exec("begin");
  try {
    await db.exec(`set local role ${role}`);
    await db.exec(`select set_config('request.jwt.claim.sub','${uid}',true)`);
    const r = await db.query<Record<string, unknown>>(sql, params);
    await db.exec("commit");
    return { rows: r.rows };
  } catch (e) {
    await db.exec("rollback");
    return { error: (e as Error).message };
  }
}
const su = async (sql: string, params: unknown[] = []) => (await db.query<Record<string, unknown>>(sql, params)).rows;
const ADDRESS = { recipient_name: "Asha", phone: "+91 9876543210", line1: "1 St", city: "Chennai", state: "TN", postal_code: "600001", country: "India" };
const item = (over: Record<string, unknown> = {}) => ({ product_id: STOCKED, size: "M", color: "Wine", quantity: 1, ...over });
const order = (items: unknown, o: { uid?: string; key?: string | null; address?: unknown; phone?: string } = {}) =>
  run("authenticated", o.uid ?? A, "select public.create_customer_order($1::jsonb,$2::jsonb,$3,null,$4) r", [
    JSON.stringify(items), JSON.stringify(o.address ?? ADDRESS), o.phone ?? "+91 9876543210",
    o.key === undefined ? crypto.randomUUID() : o.key,
  ]);
const totals = async () =>
  JSON.stringify((await su(`select (select count(*)::int from public.orders) o, (select count(*)::int from public.order_items) i,
    (select stock_quantity from public.products where id='${STOCKED}') s`))[0]);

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
    revoke all on schema public from public; grant usage on schema auth,storage to anon,authenticated;`);
  for (const f of fs.readdirSync(MIG).sort()) await db.exec(fs.readFileSync(path.join(MIG, f), "utf8"));
  await db.exec(fs.readFileSync(path.resolve(process.cwd(), "supabase/seed.sql"), "utf8"));
  for (const id of [A, B]) await db.query("insert into auth.users(id) values($1)", [id]);
  const cat = String((await su("select id from public.categories limit 1"))[0].id);
  const add = (id: string, slug: string, published: boolean, price: number | null, status: string, qty: number | null) =>
    db.query(`insert into public.products(id,slug,reference_code,name,category_id,is_published,price_inr,stock_status,stock_quantity,sizes,colors)
      values($1,$2,$2,$2,$3,$4,$5,$6,$7,'{M,L}','[{"name":"Wine","hex":"#482B36"}]')`, [id, slug, cat, published, price, status, qty]);
  await add(STOCKED, "stocked", true, 1000, "in_stock", 10);
  await add(UNPUBLISHED, "unpublished", false, 1000, "in_stock", 10);
  await add(UNPRICED, "unpriced", true, null, "in_stock", 10);
  await add(SOLD_OUT, "sold-out", true, 1000, "out_of_stock", 0);
});
after(async () => {
  await db.close();
});

const rejected: [string, unknown, Record<string, unknown>?][] = [
  ["empty cart", []],
  ["not an array", { a: 1 }],
  ["51 lines", Array.from({ length: 51 }, () => item())],
  ["quantity 0", [item({ quantity: 0 })]],
  ["quantity 100", [item({ quantity: 100 })]],
  ["negative quantity", [item({ quantity: -1 })]],
  ["fractional quantity", [item({ quantity: 1.5 })]],
  ["text quantity", [item({ quantity: "two" })]],
  ["exponent quantity", [item({ quantity: "1e1" })]],
  ["missing quantity", [item({ quantity: undefined })]],
  ["malformed product id", [item({ product_id: "abc" })]],
  ["unknown product", [item({ product_id: "99999999-0000-4000-8000-000000000009" })]],
  ["unpublished product", [item({ product_id: UNPUBLISHED })]],
  ["product without a price", [item({ product_id: UNPRICED })]],
  ["sold out product", [item({ product_id: SOLD_OUT })]],
  ["more than in stock", [item({ quantity: 11 })]],
  ["more than in stock across two lines", [item({ quantity: 6 }), item({ quantity: 6, size: "L" })]],
  ["unknown size", [item({ size: "XXL" })]],
  ["unknown colour", [item({ color: "Neon" })]],
  ["second line invalid rolls back the first", [item(), item({ product_id: UNPUBLISHED })]],
  ["bad PIN code", [item()], { address: { ...ADDRESS, postal_code: "000000" } }],
  ["missing recipient", [item()], { address: { ...ADDRESS, recipient_name: "" } }],
  ["bad phone", [item()], { phone: "call me" }],
];
for (const [name, items, opts] of rejected) {
  test(`[checkout] rejected and nothing changes: ${name}`, async () => {
    const before = await totals();
    const r = await order(items, opts as never);
    assert.ok("error" in r, `expected refusal for ${name}`);
    assert.equal(await totals(), before);
  });
}

test("[checkout] client-supplied prices, totals, status and owner are ignored", async () => {
  const r = await order([item({ quantity: 2, price: 1, unit_price_inr: 1, price_inr: 1 })], {
    address: { ...ADDRESS, user_id: B, status: "delivered", subtotal_inr: 1 },
  });
  assert.ok("rows" in r);
  const id = (r as { rows: Record<string, unknown>[] }).rows[0].r as { order_id: string; subtotal_inr: number };
  const row = (await su("select user_id, status, subtotal_inr from public.orders where id=$1", [id.order_id]))[0];
  assert.deepEqual([row.user_id, row.status, Number(row.subtotal_inr)], [A, "pending", 2000]);
});

test("[checkout] anonymous callers cannot create orders", async () => {
  const r = await run("anon", "", "select public.create_customer_order('[]'::jsonb,'{}'::jsonb,'x',null,null)");
  assert.ok("error" in r && /permission denied/i.test(r.error));
});

test("[checkout] same idempotency key replays one order; a different payload under that key is refused; keys are per customer", async () => {
  const key = crypto.randomUUID();
  const first = await order([item()], { key });
  const before = await totals();
  const again = await order([item()], { key });
  assert.ok("rows" in first && "rows" in again);
  const a = (first as { rows: Record<string, unknown>[] }).rows[0].r as { order_id: string };
  const b = (again as { rows: Record<string, unknown>[] }).rows[0].r as { order_id: string; idempotent_replay: boolean };
  assert.deepEqual([b.order_id, b.idempotent_replay], [a.order_id, true]);
  assert.equal(await totals(), before, "replay must not create rows or deduct stock");
  const changed = await order([item({ quantity: 2 })], { key });
  assert.ok("error" in changed && /Idempotency key/.test(changed.error));
  const other = await order([item()], { key, uid: B });
  assert.ok("rows" in other);
  assert.notEqual(((other as { rows: Record<string, unknown>[] }).rows[0].r as { order_id: string }).order_id, a.order_id);
});

// ----------------------------------------------------------- enquiry throttle (11)
const contact = (who: string, created?: string) =>
  run("anon", "", `insert into public.contact_enquiries(name,contact,message${created ? ",created_at" : ""}) values('N',$1,'Hello there, a question'${created ? ",$2" : ""})`, created ? [who, created] : [who]);
const custom = (n: string) =>
  run("anon", "", "insert into public.custom_stitching_enquiries(full_name,whatsapp_number,clothing_category,design_description) values('N',$1,'Blouse','A boat neck blouse with border')", [n]);

test("[throttle] five enquiries per contact per hour, case-insensitive; other visitors unaffected", async () => {
  for (let i = 0; i < 5; i++) assert.ok("rows" in (await contact("flood@test.invalid")));
  const sixth = await contact("FLOOD@test.invalid");
  assert.ok("error" in sixth && /Too many enquiries/.test(sixth.error));
  assert.ok("rows" in (await contact("someone.else@test.invalid")));
  for (let i = 0; i < 5; i++) assert.ok("rows" in (await custom("919876500001")));
  assert.ok("error" in (await custom("919876500001")));
  assert.ok("rows" in (await custom("919876500002")));
});

test("[throttle] a back-dated client timestamp cannot evade the window", async () => {
  const r = await contact("flood@test.invalid", "2000-01-01T00:00:00Z");
  assert.ok("error" in r);
});

test("[throttle] a global ceiling limits a flood that rotates contacts, and older rows stop counting", async () => {
  await db.exec("alter table public.contact_enquiries disable trigger contact_enquiries_throttle");
  await db.exec(`insert into public.contact_enquiries(name,contact,message) select 'N','bulk'||g||'@test.invalid','Hello there, a question' from generate_series(1,200) g`);
  await db.exec("alter table public.contact_enquiries enable trigger contact_enquiries_throttle");
  assert.ok("error" in (await contact("fresh@test.invalid")));
  await db.exec("update public.contact_enquiries set created_at = now() - interval '2 hours'");
  assert.ok("rows" in (await contact("fresh@test.invalid")));
  assert.ok("rows" in (await contact("flood@test.invalid")));
});
