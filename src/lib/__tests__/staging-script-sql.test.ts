/**
 * The all-in-one staging script, run on PGlite (real PostgreSQL engine, Supabase's auth and
 * storage parts stubbed; NOT Supabase).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8").replace(/\r\n/g, "\n");
const script = read("supabase/setup/staging_all_in_one.sql");

async function emptyProject() {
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
const count = async (db: PGlite, sql: string) => Number((await db.query<{ c: number }>(`select count(*)::int c from ${sql}`)).rows[0].c);
const state = async (db: PGlite) => ({
  tables: await count(db, "pg_tables where schemaname = 'public'"),
  policies: await count(db, "pg_policies"),
  buckets: await count(db, "storage.buckets"),
});
async function failure(db: PGlite, sql: string) {
  try {
    await db.exec(sql);
    return null;
  } catch (error) {
    await db.exec("rollback");
    return (error as Error).message;
  }
}

test("staging script: contains every migration and the seed unchanged, in order", () => {
  const files = fs.readdirSync(path.join(process.cwd(), "supabase/migrations")).sort().map((f) => `supabase/migrations/${f}`);
  let from = 0;
  for (const file of [...files, "supabase/seed.sql"]) {
    const at = script.indexOf(read(file).trimEnd(), from);
    assert.ok(at >= from, `${file} is missing, changed or out of order: run node scripts/build-staging-sql.mjs`);
    from = at + 1;
  }
  assert.doesNotMatch(script, /\btruncate\s+table\b|\bdrop\s+(table|schema|database)\b/i);
});

test("staging script: builds an empty project completely, then refuses to run again", async () => {
  const db = await emptyProject();
  await db.exec(script);
  const done = await state(db);
  assert.deepEqual(done, { tables: 19, policies: 41, buckets: 2 });
  assert.equal(await count(db, "public.categories"), 4);
  assert.match((await failure(db, script)) ?? "", /setup refused: this project is not empty/);
  assert.deepEqual(await state(db), done);
  await db.close();
});

test("staging script: a project with existing data is left untouched", async () => {
  const db = await emptyProject();
  await db.exec("create table public.keep_me(id int); insert into public.keep_me values (1)");
  assert.match((await failure(db, script)) ?? "", /setup refused/);
  assert.equal(await count(db, "public.keep_me"), 1);
  assert.equal((await state(db)).tables, 1);
  await db.close();
});

test("staging script: a late error or unexpected count saves nothing", async () => {
  const empty = { tables: 0, policies: 0, buckets: 0 };
  const broken = await emptyProject();
  assert.match((await failure(broken, script.replace("-- >>>>>>>>>> seed.sql", "select 1/0;\n-- >>>>>>>>>> seed.sql"))) ?? "", /division by zero/);
  assert.deepEqual(await state(broken), empty);
  const drifted = await emptyProject();
  const extra = script.replace("-- >>>>>>>>>> 20260101000009", "create table public.surprise(id int);\n\n-- >>>>>>>>>> 20260101000009");
  assert.notEqual(extra, script);
  assert.match((await failure(drifted, extra)) ?? "", /stopped after migration \d\d: expected/);
  assert.deepEqual(await state(drifted), empty);
  await broken.close();
  await drifted.close();
});
