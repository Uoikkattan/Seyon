-- Rollback for 20260101000010_least_privilege.sql. Restores broad Supabase-style privileges.
-- Only use if migration 10 is shown to break something; it re-opens TRUNCATE to API roles.
-- Column-level and table grants from migrations 04-09 are unaffected by migration 10's revokes
-- except where listed there; re-run 04, 06, 07, 08 and 09 afterwards to restore them exactly.
grant truncate, references, trigger on all tables in schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
