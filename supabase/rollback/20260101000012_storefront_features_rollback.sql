-- Rollback for 20260101000012: removes its triggers and admin functions.
-- Added columns, order_status_history, the private custom-references bucket and every
-- stored row or file are KEPT. The tighter access rules it introduced are also kept, so
-- rolling back never widens access. Re-apply 12 to restore.
-- Afterwards, new reviews are no longer processed for moderation and the admin dashboard,
-- customer list, order search and image ordering show "needs migration" or fail safely.
begin;
drop trigger if exists reviews_guard on public.reviews;
drop trigger if exists orders_record_status_insert on public.orders;
drop trigger if exists orders_record_status_update on public.orders;
drop function if exists public._reviews_guard();
drop function if exists public._orders_record_status();
drop function if exists public.admin_reorder_product_images(uuid, uuid[]);
drop function if exists public.admin_list_customers(text, integer, integer, uuid);
drop function if exists public.admin_search_orders(text, text, text, integer, integer);
drop function if exists public.admin_dashboard_stats();
commit;
