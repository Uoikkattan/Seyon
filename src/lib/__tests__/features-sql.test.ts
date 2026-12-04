/**
 * DATABASE tests (PGlite = real PostgreSQL engine, single connection, NOT Supabase) for
 * migrations 12 and 13: discounts, image ordering, review moderation, reference images,
 * private settings, admin read functions, e-mail outbox and order expiry logging.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test, { after, before } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const MIG = path.resolve(process.cwd(), "supabase/migrations");
const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const ADM = "00000000-0000-4000-8000-0000000000ad";
const P1 = "11111111-0000-4000-8000-000000000001";
const HIDDEN = "11111111-0000-4000-8000-000000000002";
const ENQ_IMG = "22222222-0000-4000-8000-000000000001.png";

let db: PGlite;
type R = { rows: Record<string, unknown>[]; error?: undefined } | { error: string; rows?: undefined };
type Role = "anon" | "authenticated" | "service_role";
async function run(role: Role, uid: string, sql: string, params: unknown[] = []): Promise<R> {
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
const ok = async (role: Role, uid: string, sql: string, params: unknown[] = []) => {
  const r = await run(role, uid, sql, params);
  assert.equal(r.error, undefined, r.error);
  return r.rows!;
};
const refused = async (role: Role, uid: string, sql: string, re: RegExp, params: unknown[] = []) => {
  const r = await run(role, uid, sql, params);
  assert.match(r.error ?? "(no error)", re);
};
const su = async (sql: string, params: unknown[] = []) => (await db.query<Record<string, unknown>>(sql, params)).rows;
const ADDRESS = JSON.stringify({ recipient_name: "Asha", phone: "+91 9876543210", line1: "1 St", city: "Chennai", state: "TN", postal_code: "600001", country: "India" });
const placeOrder = async (uid: string) => {
  const r = await ok("authenticated", uid, "select public.create_customer_order($1::jsonb,$2::jsonb,$3,null,$4) r", [
    JSON.stringify([{ product_id: P1, size: "M", color: "Wine", quantity: 1 }]), ADDRESS, "+91 9876543210", crypto.randomUUID(),
  ]);
  return String((r[0].r as { order_id: string }).order_id);
};
const capture = (orderId: string, pay: string) =>
  su(`insert into public.payments(order_id,provider_payment_id,amount_inr,status) values($1,$2,1000,'captured')`, [orderId, pay]);
const outbox = async (like: string) => su("select * from public.email_outbox where dedupe_key like $1 order by id", [like]);

before(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create schema storage;
    create table auth.users(id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}',
      encrypted_password text, email_confirmed_at timestamptz, last_sign_in_at timestamptz, banned_until timestamptz);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
    alter table storage.objects enable row level security;
    grant usage on schema public, auth, storage to anon, authenticated, service_role;
    grant select, insert, update, delete on storage.objects to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;`);
  for (const f of fs.readdirSync(MIG).sort()) await db.exec(fs.readFileSync(path.join(MIG, f), "utf8"));
  await db.exec(fs.readFileSync(path.resolve(process.cwd(), "supabase/seed.sql"), "utf8"));
  for (const [id, name, email] of [[A, "Asha Raman", "asha@example.test"], [B, "Bina Rao", "bina@example.test"], [ADM, "Studio Admin", "admin@example.test"]]) {
    await db.query("insert into auth.users(id,email,raw_user_meta_data,encrypted_password) values($1,$2,$3,'SECRET-HASH')", [id, email, JSON.stringify({ full_name: name })]);
  }
  await db.query("update public.profiles set role='admin' where id=$1", [ADM]);
  const cat = String((await su("select id from public.categories limit 1"))[0].id);
  for (const [id, slug, published] of [[P1, "one", true], [HIDDEN, "hidden", false]]) {
    await db.query(`insert into public.products(id,slug,reference_code,name,category_id,is_published,price_inr,stock_status,stock_quantity,sizes,colors)
      values($1,$2,$2,$2,$3,$4,1000,'in_stock',50,'{M}','[{"name":"Wine","hex":"#482B36"}]')`, [id, slug, cat, published]);
  }
});
after(async () => {
  await db.close();
});

test("[discount] the 'was' price must exceed the selling price; orders still charge price_inr", async () => {
  await refused("authenticated", ADM, "update public.products set compare_at_price_inr=900 where id=$1", /products_compare_at_check/, [P1]);
  await refused("authenticated", ADM, "update public.products set price_inr=null, compare_at_price_inr=1500 where id=$1", /products_compare_at_check/, [P1]);
  await ok("authenticated", ADM, "update public.products set compare_at_price_inr=1500 where id=$1", [P1]);
  const id = await placeOrder(A);
  assert.equal(Number((await su("select subtotal_inr from public.orders where id=$1", [id]))[0].subtotal_inr), 1000);
});

test("[images] reordering is admin-only, all-or-nothing", async () => {
  for (const n of [1, 2, 3]) {
    await su("insert into public.product_images(id,product_id,storage_path,sort_order) values($1,$2,$3,$4)", [`33333333-0000-4000-8000-00000000000${n}`, P1, `p/${n}.jpg`, n - 1]);
  }
  const ids = [3, 1, 2].map((n) => `33333333-0000-4000-8000-00000000000${n}`);
  await refused("authenticated", A, "select public.admin_reorder_product_images($1,$2)", /Not authorised/, [P1, ids]);
  await refused("anon", "", "select public.admin_reorder_product_images($1,$2)", /permission denied/, [P1, ids]);
  await refused("authenticated", ADM, "select public.admin_reorder_product_images($1,$2)", /does not match/, [P1, ids.slice(0, 2)]);
  await refused("authenticated", ADM, "select public.admin_reorder_product_images($1,$2)", /does not match/, [P1, [ids[0], ids[0], ids[1]]]);
  await ok("authenticated", ADM, "select public.admin_reorder_product_images($1,$2)", [P1, ids]);
  const order = (await su("select storage_path from public.product_images where product_id=$1 order by sort_order", [P1])).map((r) => r.storage_path);
  assert.deepEqual(order, ["p/3.jpg", "p/1.jpg", "p/2.jpg"]);
});

test("[reviews] customers cannot publish, spoof a badge or name, or review hidden products", async () => {
  const r = (await ok("authenticated", A, `insert into public.reviews(product_id,user_id,rating,title,body,moderation_status,author_name,verified_purchase)
    values($1,$2,5,'t','lovely','approved','Somebody Else',true) returning *`, [P1, A]))[0];
  assert.deepEqual([r.moderation_status, r.is_approved, r.author_name, r.verified_purchase], ["pending", false, "Asha", false]);
  await refused("authenticated", A, "insert into public.reviews(product_id,user_id,rating) values($1,$2,4)", /unique|duplicate/, [P1, A]);
  await refused("authenticated", B, "insert into public.reviews(product_id,user_id,rating) values($1,$2,4)", /not available/, [HIDDEN, B]);
  await refused("authenticated", B, "insert into public.reviews(product_id,user_id,rating) values($1,$2,4)", /row-level security/, [P1, A]);
  assert.equal((await ok("anon", "", "select id from public.reviews")).length, 0);
});

test("[reviews] only an admin approves; the text cannot be rewritten; editing re-queues it", async () => {
  const id = String((await su("select id from public.reviews where user_id=$1", [A]))[0].id);
  const self = await run("authenticated", A, "update public.reviews set moderation_status='approved', is_approved=true where id=$1 returning is_approved", [id]);
  assert.equal(self.rows?.[0]?.is_approved ?? false, false);
  assert.equal((await ok("authenticated", B, "update public.reviews set rating=1 where id=$1 returning id", [id])).length, 0);
  await refused("authenticated", ADM, "update public.reviews set body='rewritten' where id=$1", /not edit it/, [id]);
  await ok("authenticated", ADM, "update public.reviews set moderation_status='approved' where id=$1", [id]);
  const pub = await ok("anon", "", "select author_name, rating, body, is_approved from public.reviews");
  assert.deepEqual(pub, [{ author_name: "Asha", rating: 5, body: "lovely", is_approved: true }]);
  await refused("anon", "", "select user_id from public.reviews", /permission denied/);
  await refused("authenticated", A, "update public.reviews set product_id=$2 where id=$1", /cannot be moved/, [id, HIDDEN]);
  await ok("authenticated", A, "update public.reviews set body='changed my mind' where id=$1", [id]);
  assert.equal((await ok("anon", "", "select id from public.reviews")).length, 0);
  await ok("authenticated", ADM, "update public.reviews set moderation_status='rejected' where id=$1", [id]);
  assert.equal((await ok("anon", "", "select id from public.reviews")).length, 0);
});

test("[reference images] visitors cannot attach a stored path; only the server can", async () => {
  const insert = (extra: string, vals: string) =>
    `insert into public.custom_stitching_enquiries(full_name,whatsapp_number,clothing_category,design_description${extra}) values('N','919800000001','Blouse','a long enough description'${vals})`;
  await refused("anon", "", insert(",reference_image_path", `,'${ENQ_IMG}'`), /row-level security/);
  await ok("anon", "", insert("", ""));
  await ok("service_role", "", insert(",reference_image_path", `,'${ENQ_IMG}'`));
  await refused("service_role", "", insert(",reference_image_path", ",'../../etc/passwd'"), /custom_enq_reference_path_check/);
});

test("[reference images] the bucket is private: only admins can read its objects", async () => {
  const bucket = (await su("select public, file_size_limit from storage.buckets where id='custom-references'"))[0];
  assert.equal(bucket.public, false);
  await su("insert into storage.objects(bucket_id,name) values('custom-references',$1)", [ENQ_IMG]);
  const q = "select name from storage.objects where bucket_id='custom-references'";
  assert.equal((await ok("anon", "", q)).length, 0);
  assert.equal((await ok("authenticated", A, q)).length, 0);
  assert.equal((await ok("authenticated", ADM, q)).length, 1);
  await refused("anon", "", "insert into storage.objects(bucket_id,name) values('custom-references','x.png')", /row-level security/);
  await refused("authenticated", A, "insert into storage.objects(bucket_id,name) values('custom-references','x.png')", /row-level security/);
});

test("[settings] private rows are hidden from the public; only admins write", async () => {
  await ok("authenticated", ADM, "insert into public.site_settings(key,value,is_public) values('store','{\"name\":\"S\"}',true),('internal','{\"x\":1}',false)");
  assert.deepEqual((await ok("anon", "", "select key from public.site_settings")).map((r) => r.key), ["store"]);
  assert.deepEqual((await ok("authenticated", A, "select key from public.site_settings")).map((r) => r.key), ["store"]);
  assert.equal((await ok("authenticated", ADM, "select key from public.site_settings")).length, 2);
  await refused("authenticated", A, "insert into public.site_settings(key,value) values('x','{}')", /row-level security/);
  assert.equal((await ok("authenticated", A, "update public.site_settings set value='{}' returning id")).length, 0);
});

test("[admin functions] refused to anonymous visitors and customers", async () => {
  for (const sql of ["select * from public.admin_list_customers()", "select * from public.admin_search_orders()", "select public.admin_dashboard_stats()"]) {
    await refused("authenticated", A, sql, /Not authorised/);
    await refused("anon", "", sql, /permission denied/);
  }
});

test("[customers] directory lists customers only, searches safely and exposes no credentials", async () => {
  const all = await ok("authenticated", ADM, "select * from public.admin_list_customers()");
  assert.equal(all.length, 2);
  assert.equal(Number(all[0].total_count), 2);
  assert.ok(!JSON.stringify(all).includes("SECRET-HASH"));
  const one = await ok("authenticated", ADM, "select * from public.admin_list_customers($1)", ["bina@"]);
  assert.deepEqual(one.map((r) => r.id), [B]);
  assert.equal((await ok("authenticated", ADM, "select * from public.admin_list_customers($1)", ["%"])).length, 0);
  const paged = await ok("authenticated", ADM, "select * from public.admin_list_customers(null,1,1)");
  assert.equal(paged.length, 1);
  assert.equal((await ok("authenticated", ADM, "select * from public.admin_list_customers(null,25,0,$1)", [A])).length, 1);
});

test("[orders] search, status and payment filters, revenue and history", async () => {
  const paid = await placeOrder(B);
  await capture(paid, "pay_FILTER00000001");
  await su("update public.orders set status='confirmed' where id=$1", [paid]);
  const found = await ok("authenticated", ADM, "select * from public.admin_search_orders(null,null,'paid')");
  assert.deepEqual(found.map((r) => r.order_id), [paid]);
  assert.equal((await ok("authenticated", ADM, "select * from public.admin_search_orders('bina')")).length, 1);
  assert.ok((await ok("authenticated", ADM, "select * from public.admin_search_orders(null,'pending','unpaid')")).length >= 1);
  const stats = (await ok("authenticated", ADM, "select public.admin_dashboard_stats() s"))[0].s as Record<string, number>;
  assert.equal(Number(stats.revenue_inr), 1000);
  const history = await ok("authenticated", ADM, "select from_status, to_status from public.order_status_history where order_id=$1 order by id", [paid]);
  assert.deepEqual(history, [{ from_status: null, to_status: "pending" }, { from_status: "pending", to_status: "confirmed" }]);
  assert.equal((await ok("authenticated", B, "select * from public.order_status_history")).length, 0);
  await refused("authenticated", ADM, "delete from public.order_status_history", /permission denied/);

  // A cancelled paid order leaves revenue and appears as needing a refund.
  await ok("authenticated", ADM, "select public.admin_cancel_order($1)", [paid]);
  const after = (await ok("authenticated", ADM, "select public.admin_dashboard_stats() s"))[0].s as Record<string, number>;
  assert.equal(Number(after.revenue_inr), 0);
  assert.deepEqual((await ok("authenticated", ADM, "select order_id from public.admin_search_orders(null,null,'refund_required')")).map((r) => r.order_id), [paid]);
});

test("[email] each event is queued exactly once, even when it is repeated", async () => {
  const id = await placeOrder(A);
  assert.equal((await outbox(`order_received:${id}`)).length, 1);
  await su(`insert into public.payments(order_id,provider_payment_id,amount_inr,status) values($1,'pay_MAIL0000000001',1000,'authorized')`, [id]);
  assert.equal((await outbox(`payment_confirmed:${id}`)).length, 0);
  await su("update public.payments set status='captured' where provider_payment_id='pay_MAIL0000000001'");
  await su("update public.payments set status='captured' where provider_payment_id='pay_MAIL0000000001'");
  assert.equal((await outbox(`payment_confirmed:${id}`)).length, 1);
  await su("update public.orders set status='confirmed' where id=$1", [id]);
  await su("update public.orders set status='shipped' where id=$1", [id]);
  assert.equal((await outbox(`order_status:${id}:%`)).length, 1);
});

test("[email] no payment confirmation for money that must be refunded", async () => {
  const id = await placeOrder(A);
  await ok("authenticated", A, "select public.cancel_order_and_restore_stock($1)", [id]);
  await su(`insert into public.payments(order_id,provider_payment_id,amount_inr,status,requires_refund) values($1,'pay_LATE0000000001',1000,'captured',true)`, [id]);
  assert.equal((await outbox(`payment_confirmed:${id}`)).length, 0);
});

test("[email] contact acknowledgement: only for e-mail contacts, once a day, no sender text", async () => {
  const send = (contact: string) => ok("anon", "", "insert into public.contact_enquiries(name,contact,message) values('Spammer',$1,'BUY THINGS NOW please')", [contact]);
  await send("Victim@Example.test");
  await send("victim@example.test");
  await send("9876543210");
  const rows = await outbox("contact_received:%");
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0].payload, {});
});

test("[email] queue is unreadable and unwritable to the public; claiming and retry work", async () => {
  await refused("anon", "", "select * from public.email_outbox", /permission denied/);
  assert.equal((await ok("authenticated", A, "select * from public.email_outbox")).length, 0);
  await refused("authenticated", ADM, "insert into public.email_outbox(dedupe_key,template,recipient_email) values('x','contact_received','a@b.test')", /permission denied/);
  await refused("authenticated", ADM, "select * from public.claim_email_batch()", /permission denied/);
  const first = await ok("service_role", "", "select * from public.claim_email_batch(1)");
  assert.equal(first.length, 1);
  assert.match(String(first[0].to_email), /@/);
  const second = await ok("service_role", "", "select * from public.claim_email_batch(100)");
  assert.ok(second.every((r) => r.id !== first[0].id));
  await ok("service_role", "", "select public.finish_email($1,false,'boom')", [first[0].id]);
  const retry = (await su("select status, next_attempt_at > now() later, last_error from public.email_outbox where id=$1", [first[0].id]))[0];
  assert.deepEqual(retry, { status: "pending", later: true, last_error: "boom" });
  await ok("service_role", "", "select public.finish_email($1,true)", [second[0].id]);
  assert.equal((await su("select status from public.email_outbox where id=$1", [second[0].id]))[0].status, "sent");
});

test("[expiry] only old unpaid orders expire, runs are logged, repeat runs do nothing", async () => {
  const stale = await placeOrder(A);
  const paidOld = await placeOrder(B);
  await capture(paidOld, "pay_OLD00000000001");
  await su("update public.orders set created_at = now() - interval '3 hours' where id in ($1,$2)", [stale, paidOld]);
  await refused("authenticated", ADM, "select public.run_order_expiry()", /permission denied/);
  const first = (await ok("service_role", "", "select public.run_order_expiry(60,100) r"))[0].r as { ok: boolean; expired_count: number };
  assert.deepEqual([first.ok, first.expired_count], [true, 1]);
  assert.equal((await su("select status from public.orders where id=$1", [stale]))[0].status, "cancelled");
  assert.equal((await su("select status from public.orders where id=$1", [paidOld]))[0].status, "pending");
  const again = (await ok("service_role", "", "select public.run_order_expiry(60,100) r"))[0].r as { expired_count: number };
  assert.equal(again.expired_count, 0);
  const bad = (await ok("service_role", "", "select public.run_order_expiry(1,100) r"))[0].r as { ok: boolean };
  assert.equal(bad.ok, false);
  assert.deepEqual((await su("select ok from public.job_runs order by id")).map((r) => r.ok), [true, true, false]);
});

test("[notify] refund steps are queued once each, without the refund reference", async () => {
  const order = await placeOrder(A);
  await capture(order, "pay_RefundNotify001");
  await ok("authenticated", ADM, "select public.admin_cancel_order($1)", [order]);
  const pay = String((await su("select id from public.payments where order_id=$1", [order]))[0].id);
  assert.equal((await outbox(`refund_update:${pay}:%`)).length, 0);
  await ok("authenticated", ADM, "select public.admin_set_refund_status($1,'initiated','rfnd_NOTIFY1')", [pay]);
  await ok("authenticated", ADM, "select public.admin_set_refund_status($1,'completed','rfnd_NOTIFY1')", [pay]);
  const rows = await outbox(`refund_update:${pay}:%`);
  assert.deepEqual(rows.map((r) => (r.payload as { refund_status: string }).refund_status), ["initiated", "completed"]);
  assert.ok(rows.every((r) => r.recipient_user_id === A));
  assert.doesNotMatch(JSON.stringify(rows), /rfnd_NOTIFY1/);
});

test("[notify] custom enquiries acknowledge signed-in customers and alert the studio without form content", async () => {
  const send = (uid: string) =>
    ok(uid ? "authenticated" : "anon", uid, `insert into public.custom_stitching_enquiries(full_name,whatsapp_number,clothing_category,design_description,user_id)
      values('SECRET-NAME','919876543210','Blouse','a long enough description',${uid ? `'${uid}'` : "null"})`);
  await send("");
  assert.equal((await outbox("custom_received:%")).length, 0);
  assert.equal((await outbox("studio_new_custom:%")).length, 0, "no studio address saved yet");
  await ok("authenticated", ADM, `insert into public.site_settings(key,value) values('store','{"contactEmail":"studio@example.test"}')
    on conflict (key) do update set value = excluded.value`);
  await send(B);
  await send(B);
  const customer = await outbox("custom_received:%");
  assert.equal(customer.length, 1);
  assert.equal(customer[0].recipient_user_id, B);
  const studio = await outbox("studio_new_custom:%");
  assert.ok(studio.length >= 1 && studio.length <= 2, "at most one per clock hour");
  assert.equal(studio[0].recipient_email, "studio@example.test");
  assert.doesNotMatch(JSON.stringify([...customer, ...studio]), /SECRET-NAME|919876543210/);
});
