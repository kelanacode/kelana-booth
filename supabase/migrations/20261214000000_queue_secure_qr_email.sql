-- Secure guest queue: every number is taken through a disposable QR shown on
-- the table tablet, and every guest leaves an email so the Worker can warn
-- them when 1-2 guests remain ahead.
--
-- The Worker (service role) signs and verifies the QR tokens. The database
-- only enforces single use: a token's nonce can be claimed by exactly one
-- phone, once. The old open `queue_take(device)` is removed, so the fixed QR
-- no longer hands out numbers.

alter table public.queue_tickets
  add column if not exists email text,
  add column if not exists notified_at timestamptz;

comment on column public.queue_tickets.email is
  'Guest email for the "your turn is near" message. Cleared by queue_purge_emails().';
comment on column public.queue_tickets.notified_at is
  'When the near-turn email was handed to the sender (null = not yet).';

create index if not exists queue_tickets_notify_idx
  on public.queue_tickets (event_id, status)
  where email is not null and notified_at is null;

-- One row per claimed QR token. No policies: only the service role reaches it.
create table if not exists public.queue_qr_claims (
  nonce text primary key,
  event_id uuid not null references public.events (id) on delete cascade,
  device_id text not null,
  claimed_at timestamptz not null default now(),
  ticket_id uuid references public.queue_tickets (id) on delete set null
);

alter table public.queue_qr_claims enable row level security;
revoke all on public.queue_qr_claims from anon, authenticated;

-- A skipped guest who rejoins is "near" again: warn them again.
create or replace function public.queue_tickets_reset_notified()
returns trigger
language plpgsql
as $$
begin
  if old.status = 'skipped' and new.status = 'waiting' then
    new.notified_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists queue_tickets_reset_notified on public.queue_tickets;
create trigger queue_tickets_reset_notified
  before update on public.queue_tickets
  for each row execute function public.queue_tickets_reset_notified();

-- Step 1 (phone opened the QR): reserve the token for this device. A phone
-- that already holds a number is told so without burning the token.
create or replace function public.queue_qr_claim(p_nonce text, p_device text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event uuid := public.queue_event();
  v_device text := left(coalesce(p_device, ''), 80);
  v_nonce text := left(coalesce(p_nonce, ''), 80);
  v_row public.queue_tickets%rowtype;
  v_claim public.queue_qr_claims%rowtype;
begin
  if v_event is null then
    return jsonb_build_object('ok', false, 'reason', 'disabled');
  end if;
  if length(v_device) < 8 or length(v_nonce) < 8 then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  select * into v_row from public.queue_tickets
   where event_id = v_event and device_id = v_device and status in ('waiting', 'serving')
   limit 1;
  if found then
    return jsonb_build_object('ok', true, 'ticket_id', v_row.id, 'number', v_row.number);
  end if;

  delete from public.queue_qr_claims where claimed_at < now() - interval '2 days';

  insert into public.queue_qr_claims (nonce, event_id, device_id)
  values (v_nonce, v_event, v_device)
  on conflict (nonce) do nothing;

  select * into v_claim from public.queue_qr_claims where nonce = v_nonce;
  if v_claim.device_id is distinct from v_device then
    return jsonb_build_object('ok', false, 'reason', 'qr_used');
  end if;
  if v_claim.ticket_id is not null then
    return jsonb_build_object('ok', false, 'reason', 'qr_used');
  end if;
  return jsonb_build_object('ok', true, 'claimed', true);
end;
$$;

-- Has this token been claimed? The tablet polls it to rotate right away.
create or replace function public.queue_qr_used(p_nonce text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.queue_qr_claims where nonce = left(coalesce(p_nonce, ''), 80));
$$;

-- Step 2 (phone submitted its email): turn the claimed token into a number.
drop function if exists public.queue_take(text);

create or replace function public.queue_take(p_device text, p_email text, p_nonce text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event uuid := public.queue_event();
  v_device text := left(coalesce(p_device, ''), 80);
  v_nonce text := left(coalesce(p_nonce, ''), 80);
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_row public.queue_tickets%rowtype;
  v_claim public.queue_qr_claims%rowtype;
  v_number integer;
  v_key double precision;
begin
  if v_event is null then
    return jsonb_build_object('ok', false, 'reason', 'disabled');
  end if;
  if length(v_device) < 8 then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  select * into v_row from public.queue_tickets
   where event_id = v_event and device_id = v_device and status in ('waiting', 'serving')
   limit 1;
  if found then
    return jsonb_build_object('ok', true, 'ticket_id', v_row.id, 'number', v_row.number);
  end if;

  if length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    return jsonb_build_object('ok', false, 'reason', 'invalid_email');
  end if;

  -- The token must have been claimed by this very phone, recently, and not
  -- turned into a number yet.
  select * into v_claim from public.queue_qr_claims
   where nonce = v_nonce and event_id = v_event and device_id = v_device
   for update;
  if not found or v_claim.ticket_id is not null or v_claim.claimed_at < now() - interval '10 minutes' then
    return jsonb_build_object('ok', false, 'reason', 'qr_required');
  end if;

  if (
    select count(*) from public.queue_tickets
     where event_id = v_event and created_at > now() - interval '1 minute'
  ) >= 60 then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;

  perform pg_advisory_xact_lock(hashtext('queue:' || v_event::text));

  select coalesce(max(number), 0) + 1, coalesce(max(sort_key), 0) + 1
    into v_number, v_key
    from public.queue_tickets where event_id = v_event;

  insert into public.queue_tickets (event_id, number, sort_key, device_id, email)
  values (v_event, v_number, v_key, v_device, v_email)
  returning * into v_row;

  update public.queue_qr_claims set ticket_id = v_row.id where nonce = v_nonce;

  return jsonb_build_object('ok', true, 'ticket_id', v_row.id, 'number', v_row.number);
end;
$$;

-- Cron: hand out the guests who now have p_max_ahead or fewer guests in front
-- of them, marking them as notified in the same statement (no double sends).
create or replace function public.queue_notify_due(p_max_ahead integer default 2)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event uuid := public.queue_event();
  v_out jsonb;
begin
  if v_event is null then
    return '[]'::jsonb;
  end if;

  with due as (
    select t.id,
           (select count(*) from public.queue_tickets o
             where o.event_id = t.event_id
               and o.status in ('waiting', 'serving')
               and o.sort_key < t.sort_key) as ahead
      from public.queue_tickets t
     where t.event_id = v_event
       and t.status = 'waiting'
       and t.email is not null
       and t.notified_at is null
  ), picked as (
    update public.queue_tickets t
       set notified_at = now()
      from due
     where t.id = due.id and due.ahead <= p_max_ahead
    returning t.id, t.number, t.email, due.ahead
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', id, 'number', number, 'email', email, 'ahead', ahead)), '[]'::jsonb)
    into v_out from picked;
  return v_out;
end;
$$;

-- Cron: a send that failed is retried on the next run.
create or replace function public.queue_notify_release(p_ids uuid[])
returns void
language sql
security definer
set search_path = public
as $$
  update public.queue_tickets set notified_at = null where id = any(p_ids);
$$;

-- Cron: emails are only needed while a guest is in line.
create or replace function public.queue_purge_emails()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  update public.queue_tickets
     set email = null
   where email is not null
     and (
       (status in ('done', 'skipped') and coalesce(done_at, skipped_at, created_at) < now() - interval '6 hours')
       or created_at < now() - interval '3 days'
     );
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.queue_tickets_reset_notified() from public;
revoke all on function public.queue_qr_claim(text, text) from public, anon, authenticated;
revoke all on function public.queue_qr_used(text) from public, anon, authenticated;
revoke all on function public.queue_take(text, text, text) from public, anon, authenticated;
revoke all on function public.queue_notify_due(integer) from public, anon, authenticated;
revoke all on function public.queue_notify_release(uuid[]) from public, anon, authenticated;
revoke all on function public.queue_purge_emails() from public, anon, authenticated;

grant execute on function public.queue_qr_claim(text, text) to service_role;
grant execute on function public.queue_qr_used(text) to service_role;
grant execute on function public.queue_take(text, text, text) to service_role;
grant execute on function public.queue_notify_due(integer) to service_role;
grant execute on function public.queue_notify_release(uuid[]) to service_role;
grant execute on function public.queue_purge_emails() to service_role;
