-- Frames per event, and a frame picked before the session.
--
-- An event can have its own frames. Without any, guests see every frame that is
-- shown in general (frame_templates.enabled), as before. A guest with a paid
-- pre-order picks a frame for each voucher; the booth gets it when it scans one.

create table public.event_frames (
  event_id uuid not null references public.events (id) on delete cascade,
  frame_id text not null references public.frame_templates (id) on delete cascade,
  primary key (event_id, frame_id)
);
comment on table public.event_frames is 'Frames guests see at an event. No rows = every enabled frame.';
alter table public.event_frames enable row level security;
-- The frames themselves are public too. Written by set_event_frames only.
create policy event_frames_read on public.event_frames for select to anon, authenticated using (true);
revoke all on public.event_frames from anon, authenticated;
grant select on public.event_frames to anon, authenticated;

-- A frame chosen for the event is shown even if it is hidden in general: that is
-- how a client's frame stays out of the other events.
create function public.frames_for_event(p_event uuid) returns setof public.frame_templates
language sql stable set search_path = '' as $$
  select f.* from public.frame_templates f
  where case when exists (select 1 from public.event_frames where event_id = p_event)
    then exists (select 1 from public.event_frames e where e.event_id = p_event and e.frame_id = f.id)
    else f.enabled end
  order by f.sort_order, f.name, f.id;
$$;
revoke execute on function public.frames_for_event(uuid) from public;
grant execute on function public.frames_for_event(uuid) to anon, authenticated;

create function public.set_event_frames(p_event uuid, p_frames text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_allowed' using errcode = '42501'; end if;
  delete from public.event_frames where event_id = p_event and not (frame_id = any (coalesce(p_frames, '{}')));
  insert into public.event_frames (event_id, frame_id)
  select p_event, f.id from public.frame_templates f where f.id = any (p_frames)
  on conflict do nothing;
end $$;
revoke execute on function public.set_event_frames(uuid, text[]) from public, anon;
grant execute on function public.set_event_frames(uuid, text[]) to authenticated;

alter table public.vouchers add column frame_id text references public.frame_templates (id) on delete set null;
comment on column public.vouchers.frame_id is 'Frame the guest picked before the session (null = pick at the booth).';

-- The frames a guest may choose from. Empty when there is nothing to choose: one
-- frame, or the booth always takes the default.
create function public.po_frames(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with f as (
    select x.id, x.name, x.preview_url, row_number() over () as n
    from public.pos_orders o cross join lateral public.frames_for_event(o.event_id) x
    where o.id = p_id and o.status = 'paid'
  )
  select case when (select count(*) from f) < 2
      or exists (select 1 from public.booth_settings b join f on f.id = b.default_frame_id where b.id = 'default' and b.auto_select_frame)
    then '[]'::jsonb
    else (select jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'preview_url', f.preview_url) order by f.n) from f) end;
$$;

create or replace function public.po_order_json(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', o.id, 'code', o.code, 'name', o.name, 'slot_at', o.slot_at, 'slot_end', o.slot_end, 'slot_name', o.slot_name, 'items', o.items, 'total', o.total,
    'email', o.email, 'email_sent', o.email_sent_at is not null, 'status', case when s.voided_at is not null then 'cancelled'
                   when o.status = 'unpaid' and o.expires_at <= now() then 'expired' else o.status end,
    'expires_at', o.expires_at, 'event', e.name, 'event_key', e.slug,
    'can_pick_frame', o.status = 'paid' and s.voided_at is null and jsonb_array_length(public.po_frames(o.id)) > 0,
    'vouchers', case when s.id is null or s.voided_at is not null then '[]'::jsonb else (
      select coalesce(jsonb_agg(jsonb_build_object('code', v.code, 'redeemed_at', v.redeemed_at, 'revoked_at', v.revoked_at,
        'session_no', v.session_no, 'extra_prints', v.extra_prints,
        'frame_id', (select f.id from public.frames_for_event(o.event_id) f where f.id = v.frame_id)) order by v.session_no, v.code), '[]')
      from public.vouchers v where v.sale_id = s.id) end)
  from public.pos_orders o join public.events e on e.id = o.event_id
  left join public.pos_sales s on s.id = o.sale_id
  where o.id = p_id;
$$;

-- The order's id is the guest's key, as for the order page itself.
create function public.po_pick_frame(p_id uuid, p_code text, p_frame text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from jsonb_array_elements(public.po_frames(p_id)) f where f ->> 'id' = p_frame) then
    raise exception 'frame_gone';
  end if;
  update public.vouchers v set frame_id = p_frame
  from public.pos_orders o join public.pos_sales s on s.id = o.sale_id
  where o.id = p_id and o.status = 'paid' and s.voided_at is null
    and v.sale_id = s.id and v.code = p_code and v.redeemed_at is null and v.revoked_at is null;
  if not found then raise exception 'voucher_used'; end if;
  return public.po_order_json(p_id);
end $$;
revoke execute on function public.po_frames(uuid), public.po_pick_frame(uuid, text, text) from public;
grant execute on function public.po_frames(uuid), public.po_pick_frame(uuid, text, text) to anon, authenticated;

-- Tells the booth the frame too, unless the event no longer has it.
create or replace function public.redeem_voucher(p_code text, p_event uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_id uuid;
  v_extra smallint;
  v_frame text;
  v_event uuid;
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
  returning id, extra_prints, frame_id, coalesce(event_id, p_event) into v_id, v_extra, v_frame, v_event;

  if v_id is not null then
    insert into public.voucher_attempts (ok) values (true);
    return jsonb_build_object('ok', true, 'voucher_id', v_id, 'extra_prints', v_extra,
      'frame_id', (select f.id from public.frames_for_event(v_event) f where f.id = v_frame));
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

notify pgrst, 'reload schema';
