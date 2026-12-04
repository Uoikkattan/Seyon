/**
 * DATABASE tests on PGlite (real PostgreSQL engine, single connection, NOT Supabase) with
 * SUPABASE-STYLE BROAD DEFAULT PRIVILEGES enabled before the migrations run: the worst case
 * a real project can present. Covers migration 10 (least privilege), its rollback, the
 * read-only audit file, and complete customer + admin journeys at the database level.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test, { after, before } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const SB = path.resolve(process.cwd(), "supabase");
const MIG = path.join(SB, "migrations");
const read = (p: string) => fs.readFileSync(p, "utf8");
const M10 = "20260101000010_least_privilege.sql";
const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const ADMIN = "00000000-0000-4000-8000-0000000000ff";

let db: PGlite;
type R = { rows: unknown[] } | { error: string };
type Actor = "anon" | "alice" | "bob" | "admin" | "service";
const WHO = {
  anon: ["anon", ""],
  alice: ["authenticated", A],
  bob: ["authenticated", B],
  admin: ["authenticated", ADMIN],
  service: ["service_role", ""],
} as const;

async function run(actor: Actor, sql: string, params: unknown[] = []): Promise<R> {
  const [role, uid] = WHO[actor];
  await db.exec("begin");
  try {
    await db.exec(`set local role ${role}`);
    await db.exec(`select set_config('request.jwt.claim.sub','${uid}',true)`);
    const r = await db.query(sql, params);
    await db.exec("commit");
    return { rows: r.rows };
  } catch (e) {
    await db.exec("rollback");
    return { error: (e as Error).message };
  }
}
const isErr = (r: R) => "error" in r;
const ok = (r: R) => {
  if ("error" in r) assert.fail(`unexpected DB error: ${r.error}`);
  return r.rows as Record<string, unknown>[];
};
const su = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as Record<string, unknown>[];
const privilege = async (role: string, table: string, priv: string) =>
  Boolean((await su("select has_table_privilege($1,$2,$3) v", [role, `public.${table}`, priv]))[0].v);
const tables = async () => (await su("select relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and relkind='r' order by 1")).map((r) => String(r.relname));

before(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create schema storage;
    create table auth.users(id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
    alter table storage.objects enable row level security;
    grant select,insert,update,delete on storage.objects to anon,authenticated;
    grant usage on schema public, auth, storage to anon, authenticated, service_role;
    -- Supabase-style broad defaults (worst case):
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;`);
  for (const f of fs.readdirSync(MIG).sort().filter((f) => f !== M10)) await db.exec(read(path.join(MIG, f)));
  await db.exec(read(path.join(SB, "seed.sql")));
});
after(async () => {
  await db.close();
});

test("[privileges] BEFORE migration 10, broad defaults leave anon able to TRUNCATE (RLS does not apply to it)", async () => {
  assert.equal(await privilege("anon", "contact_enquiries", "TRUNCATE"), true);
  await db.exec("begin; set local role anon");
  let truncated = true;
  try { await db.exec("truncate public.contact_enquiries"); } catch { truncated = false; }
  await db.exec("rollback");
  assert.equal(truncated, true, "evidence of the gap that migration 10 closes");
});

test("[privileges] migration 10 applies twice and removes TRUNCATE/REFERENCES/TRIGGER from API roles on every table", async () => {
  await db.exec(read(path.join(MIG, M10)));
  await db.exec(read(path.join(MIG, M10)));
  for (const t of await tables()) {
    for (const role of ["anon", "authenticated"]) {
      for (const p of ["TRUNCATE", "REFERENCES", "TRIGGER"]) assert.equal(await privilege(role, t, p), false, `${role} ${p} ${t}`);
    }
  }
});

test("[privileges] exact anon surface: catalogue reads and enquiry inserts only", async () => {
  const expected: Record<string, string> = {
    categories: "SELECT", products: "SELECT", product_images: "SELECT", site_settings: "SELECT",
    contact_enquiries: "INSERT", custom_stitching_enquiries: "INSERT",
  };
  for (const t of await tables()) {
    const held: string[] = [];
    for (const p of ["SELECT", "INSERT", "UPDATE", "DELETE"]) if (await privilege("anon", t, p)) held.push(p);
    assert.equal(held.join(","), expected[t] ?? "", t);
  }
  // Migration 12 narrows reviews to the columns the storefront shows: no account ids.
  const columns = await su("select attname from pg_attribute where attrelid = 'public.reviews'::regclass and attnum > 0 and not attisdropped and has_column_privilege('anon', attrelid, attnum, 'SELECT') order by 1");
  assert.deepEqual(columns.map((c) => c.attname), ["author_name", "body", "created_at", "id", "is_approved", "product_id", "rating", "title", "verified_purchase"]);
});

test("[privileges] authenticated cannot write server-managed tables; RLS stays on everywhere", async () => {
  for (const t of ["order_items", "payments", "razorpay_orders", "order_stock_reservations", "payment_webhook_events"]) {
    for (const p of ["INSERT", "UPDATE", "DELETE"]) assert.equal(await privilege("authenticated", t, p), false, `${p} ${t}`);
  }
  assert.equal(await privilege("authenticated", "orders", "INSERT"), false);
  assert.equal(await privilege("authenticated", "orders", "DELETE"), false);
  assert.equal(await privilege("authenticated", "profiles", "UPDATE"), false, "only column-level update");
  assert.deepEqual(await su("select relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and relkind in ('r','p') and not relrowsecurity"), []);
});

test("[privileges] future tables get no automatic API access", async () => {
  await db.exec("create table public.zz_future(id int)");
  for (const role of ["anon", "authenticated"]) for (const p of ["SELECT", "INSERT", "TRUNCATE"]) assert.equal(await privilege(role, "zz_future", p), false, `${role} ${p}`);
  await db.exec("drop table public.zz_future");
});

test("[privileges] every SECURITY DEFINER function pins search_path; anon can execute only is_admin()", async () => {
  const fns = await su(`select p.proname, p.prosecdef, p.proconfig::text cfg, has_function_privilege('anon', p.oid, 'EXECUTE') anon, p.prorettype = 'trigger'::regtype is_trigger
                        from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'`);
  for (const f of fns) if (f.prosecdef) assert.match(String(f.cfg), /search_path=/, String(f.proname));
  const anonCallable = fns.filter((f) => f.anon && !f.is_trigger).map((f) => f.proname);
  assert.deepEqual(anonCallable, ["is_admin"]);
});

// ------------------------------------------------------------------ complete journeys
test("[journey] customer: register → browse → order → verified payment → view → admin processes → customer sees status; others see nothing", async () => {
  // register (Supabase Auth inserts the user; our trigger creates a customer profile; role metadata is ignored)
  for (const [id, name] of [[A, "Alice"], [B, "Bob"], [ADMIN, "Root"]]) {
    await db.query("insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)", [id, `${name}@test.invalid`, JSON.stringify({ full_name: name, role: "admin" })]);
  }
  assert.equal((await su("select count(*)::int c from public.profiles where role='admin'"))[0].c, 0);
  await db.query("update public.profiles set role='admin' where id=$1", [ADMIN]);

  // admin creates a product with an image, publishes it, edits price and stock
  const cat = String(ok(await run("anon", "select id from public.categories where slug='designer-blouses'"))[0].id);
  const pid = String(ok(await run("admin", `insert into public.products(slug,reference_code,name,category_id,is_published,price_inr,stock_status,stock_quantity,sizes,colors)
      values('journey-blouse','J-1','Journey Blouse',$1,true,2500,'in_stock',5,'{M}','[{"name":"Wine","hex":"#482B36"}]') returning id`, [cat]))[0].id);
  ok(await run("admin", "insert into public.product_images(product_id,storage_path) values($1,$2) returning id", [pid, `${pid}/a.jpg`]));
  ok(await run("admin", "insert into storage.objects(bucket_id,name) values('product-images',$1) returning id", [`${pid}/a.jpg`]));
  ok(await run("admin", "update public.products set price_inr=2700 where id=$1 returning id", [pid]));

  // browse anonymously
  assert.equal(ok(await run("anon", "select name from public.products where slug='journey-blouse'")).length, 1);
  assert.equal(ok(await run("anon", "select 1 from public.product_images where product_id=$1", [pid])).length, 1);

  // address, profile, order
  ok(await run("alice", `insert into public.customer_addresses(user_id,recipient_name,phone,line1,city,state,postal_code,is_default) values($1,'Alice','+91 9876543210','1 St','Chennai','TN','600001',true) returning id`, [A]));
  ok(await run("alice", "update public.profiles set full_name='Alice K', phone='+91 9876543210' where id=$1 returning id", [A]));
  const order = ok(await run("alice", `select public.create_customer_order($1::jsonb,$2::jsonb,'+91 9876543210',null,gen_random_uuid()) r`, [
    JSON.stringify([{ product_id: pid, size: "M", color: "Wine", quantity: 2, price: 1 }]),
    JSON.stringify({ recipient_name: "Alice", phone: "+91 9876543210", line1: "1 St", city: "Chennai", state: "TN", postal_code: "600001" }),
  ]))[0].r as { order_id: string; subtotal_inr: string };
  assert.equal(Number(order.subtotal_inr), 5400, "database price, not the client's");
  const item = (await su("select quantity, unit_price_inr from public.order_items where order_id=$1", [order.order_id]))[0];
  assert.deepEqual([item.quantity, Number(item.unit_price_inr)], [2, 2700]);

  // payment (server only)
  ok(await run("service", "select public.register_razorpay_order($1,$2,'order_Journey000001','J',540000,'INR')", [order.order_id, A]));
  assert.ok(isErr(await run("alice", "select public.apply_razorpay_payment('order_Journey000001','pay_Journey00000001',540000,'INR','captured',$1)", [A])));
  ok(await run("service", "select public.apply_razorpay_payment('order_Journey000001','pay_Journey00000001',540000,'INR','captured',$1)", [A]));

  // customer views; admin processes; customer sees the new status
  assert.equal(ok(await run("alice", "select status from public.orders where id=$1", [order.order_id]))[0].status, "confirmed");
  assert.equal(ok(await run("alice", "select status from public.payments where order_id=$1", [order.order_id]))[0].status, "captured");
  assert.equal(ok(await run("admin", "select 1 from public.orders where id=$1", [order.order_id])).length, 1);
  for (const s of ["in_production", "ready", "shipped", "delivered"]) ok(await run("admin", "update public.orders set status=$2 where id=$1 returning id", [order.order_id, s]));
  assert.equal(ok(await run("alice", "select status from public.orders where id=$1", [order.order_id]))[0].status, "delivered");

  // another customer and anonymous see nothing private
  for (const t of ["orders", "order_items", "payments", "customer_addresses", "razorpay_orders"]) {
    assert.equal(ok(await run("bob", `select 1 from public.${t}`)).length, 0, `bob ${t}`);
    assert.ok(isErr(await run("anon", `select 1 from public.${t}`)), `anon ${t}`);
  }
  assert.equal(ok(await run("bob", "select id from public.profiles")).length, 1);
  assert.ok(isErr(await run("alice", "update public.profiles set role='admin' where id=$1", [A])));
  assert.ok(isErr(await run("alice", "update public.products set price_inr=1")) || ok(await run("alice", "update public.products set price_inr=1 returning 1")).length === 0);
  assert.ok(isErr(await run("alice", "update public.orders set status='delivered' returning 1")) || ok(await run("alice", "update public.orders set status='delivered' returning 1")).length === 0);

  // enquiries and a review
  ok(await run("anon", "insert into public.contact_enquiries(name,contact,message) values('N','n@test.invalid','Hello, a question please')"));
  ok(await run("anon", "insert into public.custom_stitching_enquiries(full_name,whatsapp_number,clothing_category,design_description) values('N','919876500000','Blouse','A boat neck blouse with border')"));
  assert.equal(ok(await run("admin", "select 1 from public.contact_enquiries")).length, 1);
  ok(await run("alice", "insert into public.reviews(product_id,user_id,rating) values($1,$2,5)", [pid, A]));

  // admin deletes the product; order history survives
  ok(await run("admin", "delete from storage.objects where name=$1 returning id", [`${pid}/a.jpg`]));
  ok(await run("admin", "delete from public.products where id=$1 returning id", [pid]));
  assert.equal((await su("select count(*)::int c from public.order_items where order_id=$1", [order.order_id]))[0].c, 1);
});

test("[journey] admin category CRUD and site settings, refused for customers", async () => {
  const id = String(ok(await run("admin", "insert into public.categories(slug,name) values('journey-cat','Journey') returning id"))[0].id);
  ok(await run("admin", "update public.categories set name='Journey 2' where id=$1 returning id", [id]));
  assert.ok(isErr(await run("alice", "insert into public.categories(slug,name) values('x-cat','X')")));
  ok(await run("admin", "delete from public.categories where id=$1 returning id", [id]));
  ok(await run("admin", "insert into public.site_settings(key,value) values('journey.key','{}') returning id"));
  assert.ok(isErr(await run("alice", "insert into public.site_settings(key,value) values('x.key','{}')")));
});

test("[audit] the read-only audit file runs and contains no write statements", async () => {
  const sql = read(path.join(SB, "audit", "privileges_readonly.sql"));
  const code = sql.replace(/--.*$/gm, "");
  assert.ok(!/\b(insert|update|delete|drop|alter|create|grant|revoke|truncate)\b\s/i.test(code.replace(/'[^']*'/g, "")));
  await db.exec(code);
});

test("[privileges] the documented rollback executes", async () => {
  await db.exec(read(path.join(SB, "rollback", "20260101000010_least_privilege_rollback.sql")));
  assert.equal(await privilege("anon", "products", "TRUNCATE"), true);
  await db.exec(read(path.join(MIG, M10)));
  assert.equal(await privilege("anon", "products", "TRUNCATE"), false);
});
