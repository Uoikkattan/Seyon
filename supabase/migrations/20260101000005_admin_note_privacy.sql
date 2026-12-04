-- Privacy fix: customers must never be able to read internal admin notes.
-- Safe to run twice. Independent of the grants migration (04): it carries its
-- own grants for the one new table, so either order works. Apply this BEFORE 04
-- so no note is ever readable by a customer, even briefly.

-- 1) Enquiries: customers only ever INSERT them (the app never lets them read
--    them back). Replace "own rows or admin" SELECT with admin-only SELECT.
drop policy if exists custom_enq_select       on public.custom_stitching_enquiries;
drop policy if exists contact_enq_select      on public.contact_enquiries;
drop policy if exists custom_enq_admin_select  on public.custom_stitching_enquiries;
drop policy if exists contact_enq_admin_select on public.contact_enquiries;

create policy custom_enq_admin_select on public.custom_stitching_enquiries
  for select to authenticated using ((select public.is_admin()));
create policy contact_enq_admin_select on public.contact_enquiries
  for select to authenticated using ((select public.is_admin()));

-- 2) Orders: customers must keep reading their own orders, so the internal note
--    moves out of public.orders into an admin-only table (RLS, admin-only).
create table if not exists public.order_admin_notes (
  order_id   uuid primary key references public.orders(id) on delete cascade,
  note       text not null check (char_length(note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists order_admin_notes_updated on public.order_admin_notes;
create trigger order_admin_notes_updated before update on public.order_admin_notes
  for each row execute function public.set_updated_at();

alter table public.order_admin_notes enable row level security;

drop policy if exists order_admin_notes_admin on public.order_admin_notes;
create policy order_admin_notes_admin on public.order_admin_notes
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Preserve any existing notes, then remove the customer-readable column.
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'orders' and column_name = 'admin_note') then
    insert into public.order_admin_notes (order_id, note)
      select id, admin_note from public.orders where admin_note is not null and admin_note <> ''
      on conflict (order_id) do nothing;
    alter table public.orders drop column admin_note;
  end if;
end $$;

-- Table privileges for the new table (RLS above restricts everything to admins).
grant select, insert, update, delete on public.order_admin_notes to authenticated;
grant all on public.order_admin_notes to service_role;
