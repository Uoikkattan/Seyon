-- Read-only state audit for a SEYON Supabase project. One SELECT; changes nothing.
-- Run in the SQL Editor of the STAGING project and compare with docs/DATABASE_MIGRATION_GUIDE.md.
-- On an empty project every "public" line is 0 and the name lists read "none".
select item, value from (
  select 1 as n, 'public tables' as item,
    (select count(*)::text from pg_tables where schemaname = 'public') as value
  union all select 2, 'public table names',
    (select coalesce(string_agg(tablename, ', ' order by tablename), 'none') from pg_tables where schemaname = 'public')
  union all select 3, 'public views',
    (select count(*)::text from pg_views where schemaname = 'public')
  union all select 4, 'public functions (extensions excluded)',
    (select count(*)::text from pg_proc p join pg_namespace s on s.oid = p.pronamespace
      where s.nspname = 'public'
        and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e'))
  union all select 5, 'public function names',
    (select coalesce(string_agg(p.proname, ', ' order by p.proname), 'none')
       from pg_proc p join pg_namespace s on s.oid = p.pronamespace
      where s.nspname = 'public'
        and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e'))
  union all select 6, 'public types (enums)',
    (select coalesce(string_agg(t.typname, ', ' order by t.typname), 'none')
       from pg_type t join pg_namespace s on s.oid = t.typnamespace
      where s.nspname = 'public' and t.typtype = 'e')
  union all select 7, 'public policies',
    (select count(*)::text from pg_policies where schemaname = 'public')
  union all select 8, 'public tables without RLS',
    (select count(*)::text from pg_class c join pg_namespace s on s.oid = c.relnamespace
      where s.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity)
  union all select 9, 'storage policies (all)',
    (select coalesce(string_agg(policyname, ', ' order by policyname), 'none') from pg_policies where schemaname = 'storage')
  union all select 10, 'storage buckets',
    (select coalesce(string_agg(id || case when public then ' (public)' else ' (private)' end, ', ' order by id), 'none')
       from storage.buckets)
  union all select 11, 'triggers on public tables and auth.users',
    (select coalesce(string_agg(s.nspname || '.' || c.relname || '.' || t.tgname, ', ' order by 1), 'none')
       from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace s on s.oid = c.relnamespace
      where not t.tgisinternal and (s.nspname = 'public' or (s.nspname = 'auth' and c.relname = 'users')))
  union all select 12, 'auth users',
    (select count(*)::text from auth.users)
  union all select 13, 'Supabase CLI migration history table',
    coalesce(to_regclass('supabase_migrations.schema_migrations')::text, 'none')
) audit
order by n;
