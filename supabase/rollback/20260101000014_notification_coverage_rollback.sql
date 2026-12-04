-- Rollback for 20260101000014: stops queueing refund and custom-stitching e-mails.
-- Queued rows and the wider template constraint are KEPT, so no data is lost.
-- Run this before the rollback for 13. Re-apply 14 to restore.
begin;
drop trigger if exists payments_refund_queue_email on public.payments;
drop trigger if exists custom_queue_email on public.custom_stitching_enquiries;
drop function if exists public._refund_queue_email();
drop function if exists public._custom_queue_email();
commit;
