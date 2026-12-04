-- Refund and custom-stitching e-mail notifications. Depends on 13.
-- Queues rows in email_outbox only; nothing here sends or schedules anything.
-- Additive and idempotent. NOT applied to any remote database.

alter table public.email_outbox drop constraint if exists email_outbox_template_check;
alter table public.email_outbox add constraint email_outbox_template_check check (
  template in ('order_received', 'payment_confirmed', 'order_status', 'contact_received',
               'refund_update', 'custom_received', 'studio_new_custom')
);

-- Tells the customer when an administrator records a refund as initiated or completed.
-- The refund reference is not included.
create or replace function public._refund_queue_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order record;
begin
  select id, order_number, user_id into v_order from public.orders where id = new.order_id;
  if not found then return null; end if;
  perform public._enqueue_email('refund_update:' || new.id || ':' || new.refund_status, 'refund_update', v_order.user_id, null,
    jsonb_build_object('order_id', v_order.id, 'order_number', v_order.order_number, 'refund_status', new.refund_status));
  return null;
end;
$$;
revoke all on function public._refund_queue_email() from public, anon, authenticated, service_role;
drop trigger if exists payments_refund_queue_email on public.payments;
create trigger payments_refund_queue_email after update of refund_status on public.payments
  for each row when (old.refund_status is distinct from new.refund_status
                     and new.refund_status in ('initiated', 'completed'))
  execute function public._refund_queue_email();

-- A signed-in customer gets one acknowledgement per day at their account address. The
-- studio gets at most one notice per hour at the contact e-mail saved in site settings.
-- Neither message carries anything typed into the public form.
create or replace function public._custom_queue_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_studio text;
begin
  if new.user_id is not null then
    perform public._enqueue_email(
      'custom_received:' || new.user_id || ':' || to_char(now() at time zone 'utc', 'YYYY-MM-DD'),
      'custom_received', new.user_id, null, '{}');
  end if;
  select lower(btrim(s.value ->> 'contactEmail')) into v_studio
    from public.site_settings s where s.key = 'store';
  if v_studio ~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' then
    perform public._enqueue_email(
      'studio_new_custom:' || to_char(now() at time zone 'utc', 'YYYY-MM-DD-HH24'),
      'studio_new_custom', null, v_studio, '{}');
  end if;
  return null;
exception when others then
  -- A notification problem must never lose the enquiry itself.
  raise warning 'custom enquiry e-mail queueing failed: %', sqlerrm;
  return null;
end;
$$;
revoke all on function public._custom_queue_email() from public, anon, authenticated, service_role;
drop trigger if exists custom_queue_email on public.custom_stitching_enquiries;
create trigger custom_queue_email after insert on public.custom_stitching_enquiries
  for each row execute function public._custom_queue_email();
