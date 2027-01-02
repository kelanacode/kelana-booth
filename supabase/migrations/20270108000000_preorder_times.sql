-- Pre-order times are a list the admin writes: a name, from, until, and how many
-- photo sessions fit. It replaces the fixed grid (every 30 minutes between two hours)
-- and applies to every day the event takes orders.

-- [{"name": "Sesi Siang", "start": "13:00", "end": "15:00", "max": 20}, ...], not
-- overlapping. The name may be empty.
create function public.po_times_ok(p_times jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  t jsonb;
  v_last text := '';
begin
  if jsonb_typeof(p_times) is distinct from 'array' or jsonb_array_length(p_times) > 150 then return false; end if;
  for t in select e.value from jsonb_array_elements(p_times) e order by e.value ->> 'start' loop
    if coalesce(t ->> 'start', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or coalesce(t ->> 'end', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or jsonb_typeof(t -> 'name') is distinct from 'string' or length(t ->> 'name') > 30
       or jsonb_typeof(t -> 'max') is distinct from 'number' or t ->> 'max' !~ '^[1-9][0-9]{0,2}$'
       or (t ->> 'end') collate "C" <= (t ->> 'start') or (t ->> 'start') collate "C" < v_last then
      return false;
    end if;
    v_last := t ->> 'end';
  end loop;
  return true;
end $$;

alter table public.pos_po_settings add column slots jsonb not null default '[]';
-- Keep the times that are on sale now.
update public.pos_po_settings s set slots = coalesce((
  select jsonb_agg(jsonb_build_object('name', '', 'start', to_char(g.at, 'HH24:MI'), 'end', to_char(g.at + make_interval(mins => s.slot_minutes), 'HH24:MI'),
    'max', s.slot_capacity) order by g.at)
  from generate_series(date '2000-01-01' + s.opens_at, date '2000-01-01' + s.closes_at - make_interval(mins => s.slot_minutes),
    make_interval(mins => s.slot_minutes)) g(at)), '[]');
alter table public.pos_po_settings add constraint pos_po_settings_slots_ok check (public.po_times_ok(slots));
comment on column public.pos_po_settings.slots is 'Times of a day: [{name, start, end, max photo sessions}]';
comment on column public.pos_po_settings.slot_minutes is 'Unused since slots. So are opens_at, closes_at and slot_capacity.';

alter table public.pos_orders add column slot_end timestamptz, add column slot_name text not null default '';
update public.pos_orders o set slot_end = o.slot_at + make_interval(mins => s.slot_minutes)
from public.pos_po_settings s where s.event_id = o.event_id;
grant select (slot_end, slot_name) on public.pos_orders to authenticated;

-- Every time of an event that has not ended yet, with the sessions left. An order
-- counts for the time it falls in, so changing the hours does not forget it.
drop function public.po_slots(uuid);
create function public.po_slots(p_event uuid) returns table (slot_at timestamptz, slot_end timestamptz, slot_name text, seats integer)
language sql stable security definer set search_path = '' as $$
  select t.at, t.until, x.value ->> 'name', greatest(0, (x.value ->> 'max')::integer - coalesce((
      select sum(o.sessions) from public.pos_orders o
      left join public.pos_sales sale on sale.id = o.sale_id
      where o.event_id = p_event and o.slot_at >= t.at and o.slot_at < t.until
        and (o.status = 'claimed' or (o.status = 'paid' and sale.voided_at is null)
          or (o.status = 'unpaid' and o.expires_at > now()))), 0))::integer
  from public.pos_po_settings s
  cross join lateral generate_series(s.starts_on::timestamp, s.ends_on::timestamp, interval '1 day') d(day)
  cross join lateral jsonb_array_elements(s.slots) x
  cross join lateral (select (d.day + (x.value ->> 'start')::time) at time zone 'Asia/Jakarta',
    (d.day + (x.value ->> 'end')::time) at time zone 'Asia/Jakarta') t(at, until)
  where s.event_id = p_event and t.until > now()
  order by t.at;
$$;
revoke execute on function public.po_slots(uuid) from public, anon, authenticated;

create or replace function public.po_event(p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', e.id, 'name', e.name,
    'open', coalesce(s.is_open and st.qris_image is not null and st.whatsapp is not null, false),
    'products', case when s.is_open then (
      select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'category', p.category, 'price', coalesce(o.price, p.price))
        order by array_position(array['sesi', 'cetak', 'merch'], p.category), p.created_at), '[]')
      from public.pos_products p left join public.pos_event_products o on o.product_id = p.id and o.event_id = e.id
      where coalesce(o.is_active, p.is_active)) else '[]'::jsonb end,
    'slots', case when s.is_open then (
      select coalesce(jsonb_agg(jsonb_build_object('at', x.slot_at, 'until', x.slot_end, 'name', x.slot_name, 'left', x.seats) order by x.slot_at), '[]') from public.po_slots(e.id) x)
      else '[]'::jsonb end)
  from public.events e
  left join public.pos_po_settings s on s.event_id = e.id
  left join public.pos_settings st on true
  where e.slug = lower(p_key);
$$;

create or replace function public.po_order_json(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', o.id, 'code', o.code, 'name', o.name, 'slot_at', o.slot_at, 'slot_end', o.slot_end, 'slot_name', o.slot_name, 'items', o.items, 'total', o.total,
    'email', o.email, 'email_sent', o.email_sent_at is not null, 'status', case when s.voided_at is not null then 'cancelled'
                   when o.status = 'unpaid' and o.expires_at <= now() then 'expired' else o.status end,
    'expires_at', o.expires_at, 'event', e.name, 'event_key', e.slug,
    'vouchers', case when s.id is null or s.voided_at is not null then '[]'::jsonb else (
      select coalesce(jsonb_agg(jsonb_build_object('code', v.code, 'redeemed_at', v.redeemed_at, 'revoked_at', v.revoked_at,
        'session_no', v.session_no, 'extra_prints', v.extra_prints) order by v.session_no, v.code), '[]')
      from public.vouchers v where v.sale_id = s.id) end)
  from public.pos_orders o join public.events e on e.id = o.event_id
  left join public.pos_sales s on s.id = o.sale_id
  where o.id = p_id;
$$;

create or replace function public.po_create(p_id uuid, p_event uuid, p_slot timestamptz, p_items jsonb, p_name text, p_phone text, p_email text, p_expected_total integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_headers jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  v_sender text := md5('kelana-po' || coalesce(v_headers ->> 'cf-connecting-ip', split_part(v_headers ->> 'x-forwarded-for', ',', 1), ''));
  v_name text := left(trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), 60);
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
  v_items jsonb;
  v_lines integer;
  v_total bigint;
  v_sessions integer;
  v_left integer;
  v_end timestamptz;
  v_slot_name text;
  v_code text;
begin
  if p_id is null or p_event is null then raise exception 'bad_items'; end if;
  if left(v_phone, 1) = '0' then v_phone := '62' || substr(v_phone, 2); end if;
  if v_name = '' then raise exception 'bad_name'; end if;
  if v_phone !~ '^[1-9][0-9]{8,14}$' then raise exception 'bad_phone'; end if;
  if v_email is null or length(v_email) > 254 or v_email !~ '^[^\s@<>()",;:]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)+$' then raise exception 'bad_email'; end if;

  -- One order at a time per event, so a slot can never be sold twice.
  perform pg_advisory_xact_lock(hashtextextended('po' || p_event::text, 0));
  -- A retry after a lost connection returns the order that was made.
  if exists (select 1 from public.pos_orders where id = p_id) then
    if not exists (select 1 from public.pos_orders where id = p_id and event_id = p_event and phone = v_phone) then
      raise exception 'order_id_taken';
    end if;
    return public.po_order_json(p_id);
  end if;

  if not exists (select 1 from public.pos_po_settings s, public.pos_settings st
                 where s.event_id = p_event and s.is_open and st.qris_image is not null and st.whatsapp is not null) then
    raise exception 'po_closed';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 50 then raise exception 'bad_items'; end if;
  if exists (select 1 from jsonb_to_recordset(p_items) as i(product_id uuid, qty integer)
             where i.product_id is null or i.qty is null or i.qty not between 1 and 99)
     or (select count(*) <> count(distinct i.product_id) from jsonb_to_recordset(p_items) as i(product_id uuid, qty integer)) then
    raise exception 'bad_items';
  end if;

  select count(*), sum(coalesce(o.price, p.price)::bigint * i.qty), coalesce(sum(i.qty) filter (where p.category = 'sesi'), 0),
         jsonb_agg(jsonb_build_object('product_id', p.id, 'name', p.name, 'category', p.category, 'price', coalesce(o.price, p.price), 'qty', i.qty)
             || case when i.prints is null then '{}'::jsonb else jsonb_build_object('prints', i.prints) end
           order by array_position(array['sesi', 'cetak', 'merch'], p.category), p.created_at)
    into v_lines, v_total, v_sessions, v_items
  from jsonb_to_recordset(p_items) as i(product_id uuid, qty integer, prints jsonb)
  join public.pos_products p on p.id = i.product_id
  left join public.pos_event_products o on o.product_id = p.id and o.event_id = p_event
  where coalesce(o.is_active, p.is_active);
  if v_lines <> jsonb_array_length(p_items) then raise exception 'product_unavailable'; end if;
  if v_total is distinct from p_expected_total then raise exception 'price_changed'; end if;
  if v_sessions not between 1 and 30 then raise exception 'no_session'; end if;
  perform public.pos_session_prints(v_items, v_sessions);

  select seats, slot_end, slot_name into v_left, v_end, v_slot_name from public.po_slots(p_event) where slot_at = p_slot;
  if v_left is null or v_left < v_sessions then raise exception 'slot_full'; end if;

  if (select count(*) from public.pos_orders where phone = v_phone and (status = 'claimed' or (status = 'unpaid' and expires_at > now()))) >= 3
     or (select count(*) from public.pos_orders where sender = v_sender and (status = 'claimed' or (status = 'unpaid' and expires_at > now()))) >= 15 then
    raise exception 'too_many_orders';
  end if;

  loop
    v_code := 'PO-' || left(public.pos_voucher_code(), 5);
    exit when not exists (select 1 from public.pos_orders where code = v_code);
  end loop;
  insert into public.pos_orders (id, code, event_id, name, phone, email, slot_at, slot_end, slot_name, sessions, items, total, expires_at, sender)
  values (p_id, v_code, p_event, v_name, v_phone, v_email, p_slot, v_end, v_slot_name, v_sessions, v_items, v_total, now() + interval '30 minutes', v_sender);
  return public.po_order_json(p_id);
end $$;

notify pgrst, 'reload schema';
