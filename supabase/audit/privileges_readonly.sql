-- READ-ONLY audit queries for the Supabase SQL Editor. They change nothing and return no
-- secrets. Run before and after applying migrations; share the results if something differs.

-- 1. Every public table must have RLS enabled.
select relname as table_name, relkind, relrowsecurity as rls_enabled
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and relkind in ('r','p','v','m')
order by 1;

-- 2. Privileges held by the API roles. After migration 10 there must be no TRUNCATE,
--    REFERENCES or TRIGGER rows.
select grantee, table_name, string_agg(privilege_type, ', ' order by privilege_type) as privileges
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon','authenticated')
group by 1, 2 order by 1, 2;

-- 3. Default privileges for future objects.
select pg_get_userbyid(defaclrole) as owner, n.nspname as schema, defaclobjtype as type, defaclacl::text as acl
from pg_default_acl d left join pg_namespace n on n.oid = d.defaclnamespace
order by 1, 2, 3;

-- 4. Functions: security mode, search_path, and who may execute them.
select p.proname,
       p.prosecdef as security_definer,
       p.proconfig as settings,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_can_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_can_execute
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' order by 1;

-- 5. Row Level Security policies (public and storage).
select schemaname, tablename, policyname, cmd, roles::text
from pg_policies where schemaname in ('public','storage') order by 1, 2, 3;

-- 6. Storage buckets.
select id, public, file_size_limit, allowed_mime_types from storage.buckets order by id;

-- 7. Who is an administrator (ids and roles only).
select id, role from public.profiles where role = 'admin';
