-- E-mail outbox and scheduled-job log. Depends on 01-08.
-- Database triggers queue each notification exactly once (unique dedupe_key), so webhook
-- retries and repeated updates never create a second e-mail. Nothing here sends or
-- schedules anything: the application's protected job endpoints do (docs/ENVIRONMENT_SETUP.md).
-- Additive and idempotent. NOT applied to any remote database.

create table if not exists public.email_outbox (
  id                bigint generated always as identity primary key,
  dedupe_key        text not null unique,
  template          text not null check (template in
                      ('order_received', 'payment_confirmed', 'order_status', 'contact_received')),
  recipient_user_id uuid references auth.users(id) on delete cascade,
  recipient_email   text check (recipient_email is null or char_length(recipient_email) <= 200),
  payload           jsonb not null default '{}',
  status            text not null default 'pending' check (status in ('pending','sending','sent','failed','skipped')),
  attempts          integer not null default 0,
  last_error        text,
  next_attempt_at   timestamptz not null default now(),
  claimed_at        timestamptz,
  sent_at           timestamptz,
  created_at        timestamptz not null default now(),
  check (recipient_user_id is not null or recipient_email is not null)
);
create index if not exists email_outbox_due_idx on public.email_outbox (next_attempt_at)
  where status in ('pending', 'sending');

create table if not exists public.job_runs (
  id         bigint generated always as identity primary key,
  job        text not null check (char_length(job) <= 60),
  ok         boolean not null,
  detail     jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists job_runs_job_idx on public.job_runs (job, id desc);

alter table public.email_outbox enable row level security;
alter table public.job_runs enable row level security;
revoke all on public.email_outbox, public.job_runs from public, anon, authenticated;
grant select on public.email_outbox, public.job_runs to authenticated;
grant all on public.email_outbox, public.job_runs to service_role;
drop policy if exists email_outbox_admin_read on public.email_outbox;
create policy email_outbox_admin_read on public.email_outbox for select to authenticated
  using ((select public.is_admin()));
drop policy if exists job_runs_admin_read on public.job_runs;
create policy job_runs_admin_read on public.job_runs for select to authenticated
  using ((select public.is_admin()));

-- ------------------------------------------------------------------ queueing
-- A queueing problem must never roll back an order or a payment.
create or replace function public._enqueue_email(
  p_key text, p_template text, p_user uuid, p_email text, p_payload jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user is null and p_email is null then return; end if;
  insert into public.email_outbox (dedupe_key, template, recipient_user_id, recipient_email, payload)
  values (p_key, p_template, p_user, p_email, coalesce(p_payload, '{}'))
  on conflict (dedupe_key) do nothing;
exception when others then
  raise warning 'email queueing failed for %: %', p_template, sqlerrm;
end;
$$;
revoke all on function public._enqueue_email(text, text, uuid, text, jsonb) from public, anon, authenticated, service_role;

create or replace function public._orders_queue_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_number text;
begin
  if tg_op = 'INSERT' then
    perform public._enqueue_email('order_received:' || new.id, 'order_received', new.user_id, null,
      jsonb_build_object('order_id', new.id, 'order_number', new.order_number));
  elsif new.status in ('in_production', 'ready', 'shipped', 'delivered', 'cancelled') then
    perform public._enqueue_email('order_status:' || new.id || ':' || new.status, 'order_status', new.user_id, null,
      jsonb_build_object('order_id', new.id, 'order_number', new.order_number, 'status', new.status));
  end if;
  return null;
end;
$$;
revoke all on function public._orders_queue_email() from public, anon, authenticated, service_role;
drop trigger if exists orders_queue_email_insert on public.orders;
create trigger orders_queue_email_insert after insert on public.orders
  for each row execute function public._orders_queue_email();
drop trigger if exists orders_queue_email_update on public.orders;
create trigger orders_queue_email_update after update of status on public.orders
  for each row when (old.status is distinct from new.status)
  execute function public._orders_queue_email();

create or replace function public._payments_queue_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order record;
begin
  -- A capture that must be refunded (cancelled or already-paid order) is not a "confirmation".
  if new.status <> 'captured' or new.requires_refund then return null; end if;
  if tg_op = 'UPDATE' and old.status = 'captured' then return null; end if;
  select id, order_number, user_id, status into v_order from public.orders where id = new.order_id;
  if not found or v_order.status = 'cancelled' then return null; end if;
  perform public._enqueue_email('payment_confirmed:' || v_order.id, 'payment_confirmed', v_order.user_id, null,
    jsonb_build_object('order_id', v_order.id, 'order_number', v_order.order_number, 'amount_inr', new.amount_inr));
  return null;
end;
$$;
revoke all on function public._payments_queue_email() from public, anon, authenticated, service_role;
drop trigger if exists payments_queue_email on public.payments;
create trigger payments_queue_email after insert or update of status on public.payments
  for each row execute function public._payments_queue_email();

-- Acknowledgement for contact messages that give an e-mail address. The message carries
-- nothing the sender typed, and one address receives at most one per day, so the public
-- form cannot be used to relay content to someone else.
create or replace function public._contact_queue_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(new.contact));
begin
  if v_email ~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' then
    perform public._enqueue_email(
      'contact_received:' || v_email || ':' || to_char(now() at time zone 'utc', 'YYYY-MM-DD'),
      'contact_received', null, v_email, '{}');
  end if;
  return null;
end;
$$;
revoke all on function public._contact_queue_email() from public, anon, authenticated, service_role;
drop trigger if exists contact_queue_email on public.contact_enquiries;
create trigger contact_queue_email after insert on public.contact_enquiries
  for each row execute function public._contact_queue_email();

-- ------------------------------------------------------------------ sending
create or replace function public.claim_email_batch(p_limit integer default 20)
returns table (id bigint, template text, to_email text, payload jsonb, attempts integer)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  -- Stale notices would confuse customers (for example after switching e-mail on late).
  update public.email_outbox set status = 'skipped', last_error = 'expired before sending'
   where status = 'pending' and created_at < now() - interval '72 hours';

  return query
    with due as (
      select e.id from public.email_outbox e
       where e.next_attempt_at <= now()
         and (e.status = 'pending' or (e.status = 'sending' and e.claimed_at < now() - interval '10 minutes'))
       order by e.id
       limit least(greatest(coalesce(p_limit, 20), 1), 100)
       for update skip locked
    ), claimed as (
      update public.email_outbox e
         set status = 'sending', claimed_at = now(), attempts = e.attempts + 1
        from due
       where e.id = due.id
      returning e.id, e.template, e.recipient_user_id, e.recipient_email, e.payload, e.attempts
    )
    select c.id, c.template,
           coalesce(c.recipient_email, (select u.email::text from auth.users u where u.id = c.recipient_user_id)),
           c.payload, c.attempts
      from claimed c
     order by c.id;
end;
$$;
revoke all on function public.claim_email_batch(integer) from public, anon, authenticated, service_role;
grant execute on function public.claim_email_batch(integer) to service_role;

create or replace function public.finish_email(p_id bigint, p_ok boolean, p_error text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.email_outbox
     set status = case when p_ok then 'sent' when attempts >= 5 then 'failed' else 'pending' end,
         sent_at = case when p_ok then now() end,
         last_error = case when p_ok then null else left(coalesce(p_error, 'unknown error'), 300) end,
         next_attempt_at = case when p_ok then next_attempt_at else now() + make_interval(mins => 5 * attempts * attempts) end
   where id = p_id and status = 'sending';
end;
$$;
revoke all on function public.finish_email(bigint, boolean, text) from public, anon, authenticated, service_role;
grant execute on function public.finish_email(bigint, boolean, text) to service_role;

-- ------------------------------------------------------------- order expiry
-- Wraps expire_unpaid_orders (migration 08) and records every run, including failures.
create or replace function public.run_order_expiry(p_ttl_minutes integer default 60, p_limit integer default 100)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_res jsonb;
begin
  begin
    v_res := public.expire_unpaid_orders(p_ttl_minutes, p_limit);
  exception when others then
    insert into public.job_runs (job, ok, detail)
    values ('expire_unpaid_orders', false, jsonb_build_object('error', left(sqlerrm, 300)));
    return jsonb_build_object('ok', false);
  end;
  insert into public.job_runs (job, ok, detail) values ('expire_unpaid_orders', true, v_res);
  return v_res || jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.run_order_expiry(integer, integer) from public, anon, authenticated, service_role;
grant execute on function public.run_order_expiry(integer, integer) to service_role;
