-- Flood protection for the two public enquiry tables.
--
-- WHY: anonymous visitors may INSERT enquiries directly through the Supabase API with the
-- public key, so an application-level limit alone can be bypassed.
-- AFFECTS: only enquiry submission. Limits: 5 per contact per hour, 200 per table per
-- 10 minutes. Reads, admin updates and existing rows are unaffected.
-- ROLLBACK: drop the two triggers and public._throttle_enquiries() (no data changes).
-- Idempotent. NOT applied to any remote database by this repository.

create index if not exists contact_enq_contact_idx
  on public.contact_enquiries (lower(contact), created_at desc);
create index if not exists custom_enq_contact_idx
  on public.custom_stitching_enquiries (whatsapp_number, created_at desc);

create or replace function public._throttle_enquiries()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_recent_same  integer;
  v_recent_total integer;
begin
  -- Never trust a client-supplied timestamp: back-dating would evade the window.
  new.created_at := now();
  new.updated_at := now();

  if tg_table_name = 'contact_enquiries' then
    perform pg_advisory_xact_lock(hashtext('contact:' || lower(new.contact)));
    select count(*) into v_recent_same from public.contact_enquiries
     where lower(contact) = lower(new.contact) and created_at > now() - interval '1 hour';
    select count(*) into v_recent_total from public.contact_enquiries
     where created_at > now() - interval '10 minutes';
  else
    perform pg_advisory_xact_lock(hashtext('custom:' || new.whatsapp_number));
    select count(*) into v_recent_same from public.custom_stitching_enquiries
     where whatsapp_number = new.whatsapp_number and created_at > now() - interval '1 hour';
    select count(*) into v_recent_total from public.custom_stitching_enquiries
     where created_at > now() - interval '10 minutes';
  end if;

  if v_recent_same >= 5 or v_recent_total >= 200 then
    raise exception 'Too many enquiries. Please try again later.';
  end if;
  return new;
end;
$$;

revoke all on function public._throttle_enquiries() from public, anon, authenticated, service_role;

drop trigger if exists contact_enquiries_throttle on public.contact_enquiries;
create trigger contact_enquiries_throttle before insert on public.contact_enquiries
  for each row execute function public._throttle_enquiries();

drop trigger if exists custom_enquiries_throttle on public.custom_stitching_enquiries;
create trigger custom_enquiries_throttle before insert on public.custom_stitching_enquiries
  for each row execute function public._throttle_enquiries();
