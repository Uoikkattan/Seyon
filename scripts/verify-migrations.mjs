// Measures migration order, dependencies, re-runnability, schema changes and the upgrade path
// from "01-05 already applied" on an in-memory PostgreSQL (PGlite). Supabase's auth/storage
// pieces are stubbed and broad Supabase-style default privileges are enabled. NOT Supabase;
// never connects to any remote database.
//   node scripts/verify-migrations.mjs
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";

const DIR = path.resolve("supabase/migrations");
const files = fs.readdirSync(DIR).sort();
const sql = (f) => fs.readFileSync(path.join(DIR, f), "utf8");
const num = (f) => f.slice(12, 14);

async function fresh() {
  const db = new PGlite();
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
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;`);
  return db;
}
async function apply(db, f) {
  try { await db.exec(sql(f)); return null; } catch (e) { try { await db.exec("rollback"); } catch {} return e.message.split("\n")[0]; }
}
const q = async (db, text) => (await db.query(text)).rows.map((r) => r.v);
const snapshot = async (db) => ({
  tables: await q(db, "select tablename v from pg_tables where schemaname='public'"),
  columns: await q(db, "select table_name||'.'||column_name v from information_schema.columns where table_schema='public'"),
  functions: await q(db, "select proname v from pg_proc p join pg_namespace n on n.oid=p.pronamespace where nspname='public'"),
  policies: await q(db, "select schemaname||'.'||tablename||':'||policyname v from pg_policies"),
  triggers: await q(db, "select c.relname||':'||t.tgname v from pg_trigger t join pg_class c on c.oid=t.tgrelid where not t.tgisinternal"),
  indexes: await q(db, "select indexname v from pg_indexes where schemaname='public' and indexname not like '%_pkey'"),
});
const privileges = async (db) =>
  (await q(db, "select grantee||' '||table_name||' '||privilege_type v from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated')")).sort().join("\n");

let problems = 0;
console.log("=== 1. Sequential apply, schema changes per migration, immediate re-run");
const db = await fresh();
let before = await snapshot(db);
for (const f of files) {
  const err = await apply(db, f);
  if (err) { console.log(`${num(f)} FAILED: ${err}`); problems++; break; }
  const after = await snapshot(db);
  console.log(`\n${num(f)} ${f}`);
  for (const k of Object.keys(after)) {
    const added = after[k].filter((x) => !before[k].includes(x)), removed = before[k].filter((x) => !after[k].includes(x));
    const newTables = after.tables.filter((t) => !before.tables.includes(t));
    const shown = k === "columns" ? added.filter((c) => !newTables.includes(c.split(".")[0])) : added;
    if (shown.length) console.log(`   + ${k} (${shown.length}): ${shown.sort().join(", ")}`);
    if (removed.length) console.log(`   - ${k} (${removed.length}): ${removed.sort().join(", ")}`);
  }
  before = after;
  const rerun = await apply(db, f);
  console.log(`   immediate re-run: ${rerun ? "NOT re-runnable (" + rerun.slice(0, 70) + ")" : "safe"}`);
}

console.log("\n=== 2. Hard dependencies: omit one migration, apply the rest in order");
for (const skip of files) {
  const d = await fresh();
  let broke = null;
  for (const f of files.filter((x) => x !== skip)) {
    const err = await apply(d, f);
    if (err) { broke = `${num(f)} fails: ${err.slice(0, 80)}`; break; }
  }
  console.log(` without ${num(skip)}: ${broke ?? "later migrations still apply (dependency is behavioural, not a SQL error)"}`);
}

console.log("\n=== 3. Upgrade path from the real project's state (01-05 applied, with data) to 14");
const u = await fresh();
for (const f of files.slice(0, 5)) await apply(u, f);
await u.exec(fs.readFileSync("supabase/seed.sql", "utf8"));
await u.exec(`insert into auth.users(id,raw_user_meta_data) values('00000000-0000-4000-8000-00000000000a','{"full_name":"Existing"}');
  insert into public.contact_enquiries(name,contact,message) values('[TEST]','t@test.invalid','existing enquiry row');
  insert into public.custom_stitching_enquiries(full_name,whatsapp_number,clothing_category,design_description) values('[TEST]','919876500000','Blouse','existing custom enquiry row');`);
const counts = async () => JSON.stringify((await u.query("select (select count(*) from profiles)::int p, (select count(*) from categories)::int c, (select count(*) from contact_enquiries)::int ce, (select count(*) from custom_stitching_enquiries)::int cs")).rows[0]);
const dataBefore = await counts();
for (const f of files.slice(5)) { const err = await apply(u, f); console.log(` apply ${num(f)} on top: ${err ? "FAILED " + err : "ok"}`); if (err) problems++; }
const dataAfter = await counts();
console.log(` existing rows preserved: ${dataBefore === dataAfter} ${dataAfter}`);
if (dataBefore !== dataAfter) problems++;

const final = await snapshot(u);
const got = {
  publicTables: final.tables.length,
  publicFunctions: final.functions.length,
  publicPolicies: final.policies.filter((p) => p.startsWith("public.")).length,
  storagePolicies: final.policies.filter((p) => p.startsWith("storage.")).length,
};
const want = { publicTables: 19, publicFunctions: 35, publicPolicies: 35, storagePolicies: 6 };
const countsOk = JSON.stringify(got) === JSON.stringify(want);
console.log(` final object counts: ${JSON.stringify(got)} ${countsOk ? "(as expected)" : "EXPECTED " + JSON.stringify(want)}`);
if (!countsOk) problems++;

console.log("\n=== 4. Re-running each migration on the finished database");
for (const f of files) {
  const p0 = await privileges(u);
  const err = await apply(u, f);
  const changed = !err && p0 !== (await privileges(u));
  console.log(` ${num(f)}: ${err ? "refused (" + err.slice(0, 60) + ") — nothing changed" : changed ? "runs, CHANGES table privileges (re-run 10 afterwards)" : "runs, table privileges unchanged"}`);
}

console.log("\n=== 5. Rollback script for 10");
const rb = await apply(u, "../rollback/20260101000010_least_privilege_rollback.sql");
const again = await apply(u, files.find((f) => num(f) === "10"));
console.log(` rollback: ${rb ?? "ok"} | re-apply 10: ${again ?? "ok"}`);
if (rb || again) problems++;

console.log("\n=== 6. Rollback scripts for 14, 13 and 12, then re-apply");
const rows = await counts();
for (const n of ["14", "13", "12"]) {
  const name = files.find((f) => num(f) === n).replace(".sql", "_rollback.sql");
  const err = await apply(u, "../rollback/" + name);
  console.log(` rollback ${n}: ${err ?? "ok"}`);
  if (err) problems++;
}
for (const n of ["12", "13", "14"]) {
  const err = await apply(u, files.find((f) => num(f) === n));
  console.log(` re-apply ${n}: ${err ?? "ok"}`);
  if (err) problems++;
}
const restored = (await snapshot(u)).functions.length === want.publicFunctions && rows === (await counts());
console.log(` functions restored and rows preserved: ${restored}`);
if (!restored) problems++;

console.log(`\nproblems: ${problems}`);
process.exit(problems ? 1 : 0);
