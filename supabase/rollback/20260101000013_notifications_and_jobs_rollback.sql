-- Rollback for 20260101000013: stops e-mail queueing and removes the job functions.
-- The email_outbox and job_runs tables and their rows are KEPT. Re-apply 13 to restore.
begin;
drop trigger if exists orders_queue_email_insert on public.orders;
drop trigger if exists orders_queue_email_update on public.orders;
drop trigger if exists payments_queue_email on public.payments;
drop trigger if exists contact_queue_email on public.contact_enquiries;
drop function if exists public._orders_queue_email();
drop function if exists public._payments_queue_email();
drop function if exists public._contact_queue_email();
drop function if exists public._enqueue_email(text, text, uuid, text, jsonb);
drop function if exists public.claim_email_batch(integer);
drop function if exists public.finish_email(bigint, boolean, text);
drop function if exists public.run_order_expiry(integer, integer);
commit;
