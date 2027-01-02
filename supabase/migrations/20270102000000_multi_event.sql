-- Several events at the same time (any number, not just two).
--
--   * Any number of events may be active. Each booth picks its own event in
--     Booth Setup -> Event and sends it with its sessions and voucher checks.
--   * A voucher made for an event only works at that event. A voucher with no
--     event works everywhere.
--   * The guest queue still serves one event at a time: the /q QR is one fixed
--     link. The index below keeps a second queue from being switched on.
--
-- Booth apps that do not send an event yet keep working as before while one
-- event is active.

drop index if exists public.events_single_active_idx;

create unique index if not exists events_single_queue_idx
  on public.events ((true))
  where is_active and queue_enabled;

-- Booth: the events it can be assigned to. Anon cannot read the events table,
-- so only id and name of active events are exposed.
create or replace function public.active_events()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    jsonb_agg(jsonb_build_object('id', id, 'name', name)
              order by starts_on desc nulls last, created_at desc),
    '[]'::jsonb)
  from public.events where is_active;
$$;

revoke all on function public.active_events() from public;
grant execute on function public.active_events() to anon, authenticated;

-- Which event a new session belongs to: the one the booth sent, else its
-- voucher's event, else the active event when there is exactly one. With
-- several active and no hint it stays unassigned rather than being guessed.
create or replace function public.assign_session_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- A booth still set to an event that was deleted must not lose the session.
  if new.event_id is not null
     and not exists (select 1 from public.events where id = new.event_id) then
    new.event_id := null;
  end if;
  if new.event_id is null and new.voucher_id is not null then
    select event_id into new.event_id from public.vouchers where id = new.voucher_id;
  end if;
  if new.event_id is null then
    select (array_agg(id))[1] into new.event_id
      from public.events where is_active having count(*) = 1;
  end if;
  return new;
end;
$$;

comment on column public.sessions.event_id is
  'Event this session belongs to (null = unassigned). Sent by the booth; see assign_session_event().';

-- Replaced, not overloaded: two versions would make a one-argument call ambiguous.
drop function if exists public.redeem_voucher(text);

create or replace function public.redeem_voucher(p_code text, p_event uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_id uuid;
  v_row public.vouchers%rowtype;
  v_reason text;
begin
  -- Throttle: too many wrong codes in the last minute -> refuse for a while.
  if (
    select count(*) from public.voucher_attempts
    where not ok and attempted_at > now() - interval '1 minute'
  ) >= 20 then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;

  update public.vouchers
     set redeemed_at = now()
   where code = v_code
     and redeemed_at is null
     and revoked_at is null
     and (expires_at is null or expires_at > now())
     and (p_event is null or event_id is null or event_id = p_event)
  returning id into v_id;

  if v_id is not null then
    insert into public.voucher_attempts (ok) values (true);
    return jsonb_build_object('ok', true, 'voucher_id', v_id);
  end if;

  select * into v_row from public.vouchers where code = v_code;
  v_reason := case
    when not found then 'invalid'
    when v_row.revoked_at is not null then 'invalid'
    when v_row.redeemed_at is not null then 'used'
    when v_row.expires_at is not null and v_row.expires_at <= now() then 'expired'
    else 'wrong_event'
  end;

  -- A real voucher at the wrong event is not a guess: it must not throttle
  -- the other booths.
  if v_reason <> 'wrong_event' then
    insert into public.voucher_attempts (ok) values (false);
  end if;
  -- Keep the log small.
  delete from public.voucher_attempts where attempted_at < now() - interval '1 day';

  return jsonb_build_object('ok', false, 'reason', v_reason);
end;
$$;

revoke all on function public.redeem_voucher(text, uuid) from public;
grant execute on function public.redeem_voucher(text, uuid) to anon, authenticated;

-- A booth at another event must not show (or advance) this event's queue.
drop function if exists public.queue_booth_state();

create or replace function public.queue_booth_state(p_event uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_event uuid := public.queue_event();
  v_head public.queue_tickets%rowtype;
  v_waiting integer;
begin
  if v_event is null or (p_event is not null and p_event <> v_event) then
    return jsonb_build_object('enabled', false);
  end if;
  v_head := public.queue_head(v_event);
  select count(*) into v_waiting from public.queue_tickets
   where event_id = v_event and status in ('waiting', 'serving');
  return jsonb_build_object(
    'enabled', true,
    'waiting', v_waiting,
    'head', case when v_head.id is null then null
                 else jsonb_build_object('id', v_head.id, 'number', v_head.number,
                                         'status', v_head.status, 'frame_id', v_head.frame_id) end
  );
end;
$$;

revoke all on function public.queue_booth_state(uuid) from public;
grant execute on function public.queue_booth_state(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
