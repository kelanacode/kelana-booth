-- "Mulai di booth": staff scan a voucher in the POS and the booth starts that
-- guest's session by itself.
--
-- Booths are not signed in, and the booth page is public, so an admin adds each
-- booth in the POS and types its one-time code at the booth. The booth then holds
-- a secret key, and asks every few seconds whether a guest is waiting for it.
-- The voucher is used up only when the booth takes the call, in the same step.
create table public.booths (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  key uuid unique,
  pair_code text unique,
  pair_until timestamptz,
  event_id uuid references public.events (id) on delete set null,
  idle boolean not null default false,
  seen_at timestamptz,
  call_id uuid,
  call_code text,
  call_event uuid,
  call_at timestamptz,
  -- what redeem_voucher answered; null = the booth has not taken the call
  call_result jsonb,
  -- the booth said the session is on screen
  call_done boolean not null default false,
  created_at timestamptz not null default now()
);
-- No policies: only the functions below read or write it.
alter table public.booths enable row level security;
revoke all on public.booths from anon, authenticated;

-- A call waits this long for the booth, and a booth counts as connected this long.
create function public.booth_call_open(b public.booths) returns boolean language sql stable set search_path = '' as $$
  select coalesce(b.call_id is not null and (
    (b.call_result is null and b.call_at > now() - interval '15 seconds')
    or (b.call_result ->> 'ok' = 'true' and not b.call_done and b.call_at > now() - interval '2 minutes')), false)
$$;
revoke execute on function public.booth_call_open(public.booths) from public, anon, authenticated;

-- ---- POS ------------------------------------------------------------------
create function public.pos_booths(p_event uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.can_use_event(p_event) then raise exception 'event_not_assigned' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name,
      'here', b.event_id is not distinct from p_event,
      'event', (select e.name from public.events e where e.id = b.event_id),
      'state', case when b.key is null then 'unpaired' when b.seen_at is null or b.seen_at < now() - interval '15 seconds' then 'offline'
                    when b.idle and not public.booth_call_open(b) then 'ready' else 'busy' end) order by b.name, b.created_at), '[]')
    from public.booths b where b.event_id = p_event or public.is_admin());
end $$;

create function public.pos_add_booth(p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_code text := '';
  v_bytes bytea := decode(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'hex');
  n int;
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  if btrim(coalesce(p_name, '')) = '' then raise exception 'bad_booth_name'; end if;
  if (select count(*) from public.booths) >= 50 then raise exception 'too_many_booths'; end if;
  -- bytes 6 and 8 of a uuid are not fully random
  foreach n in array array[0, 1, 2, 3, 4, 5, 10, 11] loop
    v_code := v_code || substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', get_byte(v_bytes, n) % 31 + 1, 1);
  end loop;
  insert into public.booths (name, pair_code, pair_until) values (left(btrim(p_name), 40), v_code, now() + interval '15 minutes');
  return jsonb_build_object('code', v_code);
end $$;

create function public.pos_remove_booth(p_booth uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  delete from public.booths where id = p_booth;
end $$;

create function public.pos_start_at_booth(p_booth uuid, p_event uuid, p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  b public.booths;
  v jsonb;
  v_call uuid := gen_random_uuid();
begin
  v := public.pos_check_voucher(p_event, p_code); -- also checks the account
  if v ->> 'status' <> 'ok' then raise exception 'voucher_not_ok'; end if;
  select * into b from public.booths where id = p_booth for update;
  if not found or b.key is null or b.seen_at is null or b.seen_at < now() - interval '15 seconds' then raise exception 'booth_offline'; end if;
  if b.event_id is distinct from p_event then raise exception 'booth_other_event'; end if;
  if not b.idle or public.booth_call_open(b) then raise exception 'booth_busy'; end if;
  -- The same guest sent to two booths: the first one to take it gets the voucher.
  if exists (select 1 from public.booths x where x.id <> b.id and x.call_code = v ->> 'code' and public.booth_call_open(x)) then raise exception 'booth_busy'; end if;
  update public.booths set call_id = v_call, call_code = v ->> 'code', call_event = p_event, call_at = now(), call_result = null, call_done = false where id = b.id;
  return v_call;
end $$;

create function public.pos_booth_call(p_booth uuid, p_call uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare b public.booths;
begin
  select * into b from public.booths where id = p_booth and call_id = p_call;
  if not found then return jsonb_build_object('state', 'missed'); end if;
  if not public.can_use_event(b.call_event) then raise exception 'event_not_assigned' using errcode = '42501'; end if;
  return case when b.call_result is null then jsonb_build_object('state', case when public.booth_call_open(b) then 'waiting' else 'missed' end)
    when b.call_result ->> 'ok' = 'true' then jsonb_build_object('state', 'started')
    else jsonb_build_object('state', 'refused', 'reason', b.call_result ->> 'reason') end;
end $$;

-- ---- Booth ----------------------------------------------------------------
create function public.booth_pair(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b public.booths;
begin
  update public.booths set key = gen_random_uuid(), pair_code = null, pair_until = null
   where pair_code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) and pair_until > now()
  returning * into b;
  if not found then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'key', b.key, 'name', b.name);
end $$;

-- "I am here": what the booth is doing, and whether a guest is waiting for it.
create function public.booth_hello(p_key uuid, p_event uuid, p_idle boolean, p_done uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b public.booths;
begin
  update public.booths set seen_at = now(), idle = coalesce(p_idle, false),
    event_id = (select e.id from public.events e where e.id = p_event),
    call_done = call_done or coalesce(call_id = p_done, false)
   where key = p_key returning * into b;
  if not found then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'name', b.name,
    'call', case when b.idle and public.booth_call_open(b) and b.call_event = b.event_id then b.call_id end);
end $$;

-- Takes the call and uses the voucher, as one step. Asking again for the same
-- call gives the same answer, so a lost reply does not lose the voucher.
create function public.booth_take(p_key uuid, p_call uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b public.booths; r jsonb;
begin
  select * into b from public.booths where key = p_key and call_id = p_call for update;
  if not found or not (public.booth_call_open(b) or b.call_result is not null) then return jsonb_build_object('ok', false, 'reason', 'missed'); end if;
  if b.call_result is not null then return b.call_result; end if;
  r := public.redeem_voucher(b.call_code, b.call_event);
  update public.booths set call_result = r where id = b.id;
  return r;
end $$;

revoke execute on function public.pos_booths(uuid), public.pos_add_booth(text), public.pos_remove_booth(uuid), public.pos_start_at_booth(uuid, uuid, text), public.pos_booth_call(uuid, uuid) from public, anon;
grant execute on function public.pos_booths(uuid), public.pos_add_booth(text), public.pos_remove_booth(uuid), public.pos_start_at_booth(uuid, uuid, text), public.pos_booth_call(uuid, uuid) to authenticated;
revoke execute on function public.booth_pair(text), public.booth_hello(uuid, uuid, boolean, uuid), public.booth_take(uuid, uuid) from public;
grant execute on function public.booth_pair(text), public.booth_hello(uuid, uuid, boolean, uuid), public.booth_take(uuid, uuid) to anon, authenticated;

notify pgrst, 'reload schema';
