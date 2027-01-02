-- Extra prints are an add-on of one photo session, never sold on their own.
-- A "cetak" item says how many go to each session: {"product_id", "qty": 3,
-- "prints": [2, 0, 1]}. The voucher of that session carries the number, and the
-- booth adds it to its usual copies when the voucher is scanned.
alter table public.vouchers
  add column session_no smallint,
  add column extra_prints smallint not null default 0 check (extra_prints between 0 and 9);
comment on column public.vouchers.extra_prints is 'Copies the booth prints on top of its usual number.';

-- Extra prints for session 1, 2, ... from items with their category. With one
-- session the split may be left out. Raises when prints have no session.
create function public.pos_session_prints(p_items jsonb, p_sessions integer) returns integer[]
language plpgsql immutable set search_path = '' as $$
declare
  result integer[] := array_fill(0, array[greatest(p_sessions, 1)]);
  item record;
  split integer[];
begin
  for item in select i.qty, i.prints from jsonb_to_recordset(p_items) as i(category text, qty integer, prints jsonb) where i.category = 'cetak' loop
    if p_sessions < 1 then raise exception 'print_needs_session'; end if;
    if item.prints is null or jsonb_typeof(item.prints) = 'null' then
      if p_sessions > 1 then raise exception 'print_needs_session'; end if;
      split := array[item.qty];
    else
      if jsonb_typeof(item.prints) <> 'array' or jsonb_array_length(item.prints) <> p_sessions
         or exists (select 1 from jsonb_array_elements(item.prints) e where e.value::text !~ '^[0-9]{1,2}$') then
        raise exception 'print_needs_session';
      end if;
      split := array(select e.value::text::integer from jsonb_array_elements(item.prints) with ordinality e order by e.ordinality);
      if (select sum(n) from unnest(split) n) <> item.qty then raise exception 'print_needs_session'; end if;
    end if;
    for n in 1..p_sessions loop
      result[n] := result[n] + split[n];
      if result[n] > 9 then raise exception 'too_many_prints'; end if;
    end loop;
  end loop;
  return result;
end $$;

-- One voucher per session of a sale, each with its own extra prints.
create function public.pos_make_vouchers(p_sale uuid, p_event uuid, p_batch text, p_items jsonb, p_sessions integer) returns void
language plpgsql set search_path = '' as $$
declare
  prints integer[] := public.pos_session_prints(p_items, p_sessions);
  v_made integer := 0;
begin
  while v_made < p_sessions loop
    insert into public.vouchers (code, batch, event_id, sale_id, session_no, extra_prints)
    values (public.pos_voucher_code(), p_batch, p_event, p_sale, v_made + 1, prints[v_made + 1])
    on conflict (code) do nothing;
    if found then v_made := v_made + 1; end if;
  end loop;
end $$;
revoke execute on function public.pos_session_prints(jsonb, integer), public.pos_make_vouchers(uuid, uuid, text, jsonb, integer)
  from public, anon, authenticated;

-- As before, with extra prints tied to a session.
create or replace function public.pos_create_sale(
  p_id uuid, p_event uuid, p_items jsonb, p_method text, p_expected_total integer, p_cash integer default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me public.staff;
  v_total bigint;
  v_lines integer;
  v_sessions integer;
  v_items jsonb;
begin
  select * into me from public.staff where user_id = auth.uid() and active;
  if me.user_id is null then raise exception 'not_staff' using errcode = '42501'; end if;

  -- A retry of a sale that did go through returns that sale.
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 0));
  if exists (select 1 from public.pos_sales where id = p_id) then
    if not exists (select 1 from public.pos_sales where id = p_id and event_id = p_event and cashier_id = me.user_id) then
      raise exception 'sale_id_taken';
    end if;
    return public.pos_sale_json(p_id);
  end if;

  -- Shared with other sales, exclusive with closing the drawer, so a sale is
  -- counted either before or after a closing, never in neither.
  perform pg_advisory_xact_lock_shared(hashtextextended('drawer' || p_event::text, 0));
  perform 1 from public.events where id = p_event and is_active;
  if not found then raise exception 'event_inactive'; end if;
  if p_method not in ('tunai', 'qris') then raise exception 'bad_method'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 100 then
    raise exception 'empty_sale';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_items) as i(product_id uuid, qty integer)
             where i.product_id is null or i.qty is null or i.qty not between 1 and 99)
     or (select count(*) <> count(distinct i.product_id) from jsonb_to_recordset(p_items) as i(product_id uuid, qty integer)) then
    raise exception 'bad_items';
  end if;

  select count(*), sum(coalesce(o.price, p.price)::bigint * i.qty), coalesce(sum(i.qty) filter (where p.category = 'sesi'), 0),
         jsonb_agg(jsonb_build_object('category', p.category, 'qty', i.qty, 'prints', i.prints))
    into v_lines, v_total, v_sessions, v_items
  from jsonb_to_recordset(p_items) as i(product_id uuid, qty integer, prints jsonb)
  join public.pos_products p on p.id = i.product_id
  left join public.pos_event_products o on o.product_id = p.id and o.event_id = p_event
  where coalesce(o.is_active, p.is_active);

  if v_lines <> jsonb_array_length(p_items) then raise exception 'product_unavailable'; end if;
  if v_total <> p_expected_total then raise exception 'price_changed'; end if;
  if v_sessions > 30 then raise exception 'too_many_sessions'; end if;
  perform public.pos_session_prints(v_items, v_sessions);
  if p_method = 'tunai' and (p_cash is null or p_cash < v_total) then raise exception 'not_enough_cash'; end if;

  insert into public.pos_sales (id, event_id, cashier_id, cashier_name, method, total, cash_received, created_at)
  values (p_id, p_event, me.user_id, me.name, p_method, v_total, case when p_method = 'tunai' then p_cash end, clock_timestamp());

  insert into public.pos_sale_items (sale_id, line, product_id, name, category, price, qty)
  select p_id, i.line, p.id, p.name, p.category, coalesce(o.price, p.price), i.qty
  from (select (e.value ->> 'product_id')::uuid as product_id, (e.value ->> 'qty')::integer as qty, e.ordinality as line
        from jsonb_array_elements(p_items) with ordinality e) i
  join public.pos_products p on p.id = i.product_id
  left join public.pos_event_products o on o.product_id = p.id and o.event_id = p_event;

  perform public.pos_make_vouchers(p_id, p_event, 'POS', v_items, v_sessions);

  return public.pos_sale_json(p_id);
end $$;

create or replace function public.pos_sale_json(p_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select to_jsonb(s) || jsonb_build_object(
    'pos_sale_items', (select coalesce(jsonb_agg(to_jsonb(i) order by i.line), '[]') from public.pos_sale_items i where i.sale_id = s.id),
    'vouchers', (select coalesce(jsonb_agg(jsonb_build_object('code', v.code, 'redeemed_at', v.redeemed_at, 'revoked_at', v.revoked_at,
        'session_no', v.session_no, 'extra_prints', v.extra_prints)
                   order by v.session_no, v.code), '[]') from public.vouchers v where v.sale_id = s.id))
  from public.pos_sales s where s.id = p_id;
$$;

create or replace function public.po_order_json(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', o.id, 'code', o.code, 'name', o.name, 'slot_at', o.slot_at, 'items', o.items, 'total', o.total,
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

  select seats into v_left from public.po_slots(p_event) where slot_at = p_slot;
  if v_left is null or v_left < v_sessions then raise exception 'slot_full'; end if;

  if (select count(*) from public.pos_orders where phone = v_phone and (status = 'claimed' or (status = 'unpaid' and expires_at > now()))) >= 3
     or (select count(*) from public.pos_orders where sender = v_sender and (status = 'claimed' or (status = 'unpaid' and expires_at > now()))) >= 15 then
    raise exception 'too_many_orders';
  end if;

  loop
    v_code := 'PO-' || left(public.pos_voucher_code(), 5);
    exit when not exists (select 1 from public.pos_orders where code = v_code);
  end loop;
  insert into public.pos_orders (id, code, event_id, name, phone, email, slot_at, sessions, items, total, expires_at, sender)
  values (p_id, v_code, p_event, v_name, v_phone, v_email, p_slot, v_sessions, v_items, v_total, now() + interval '30 minutes', v_sender);
  return public.po_order_json(p_id);
end $$;

create or replace function public.po_confirm(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me public.staff;
  o public.pos_orders;
  v_sale uuid := gen_random_uuid();
begin
  select * into me from public.staff where user_id = auth.uid() and active;
  if me.user_id is null then raise exception 'not_staff' using errcode = '42501'; end if;
  select * into o from public.pos_orders where id = p_id for update;
  if o.id is null then raise exception 'not_found'; end if;
  if not public.can_use_event(o.event_id) then raise exception 'event_not_assigned' using errcode = '42501'; end if;
  if o.status <> 'paid' then
    insert into public.pos_sales (id, event_id, cashier_id, cashier_name, method, total, created_at)
    values (v_sale, o.event_id, me.user_id, me.name, 'qris', o.total, clock_timestamp());
    insert into public.pos_sale_items (sale_id, line, product_id, name, category, price, qty)
    select v_sale, e.ordinality, p.id, e.value ->> 'name', e.value ->> 'category', (e.value ->> 'price')::integer, (e.value ->> 'qty')::integer
    from jsonb_array_elements(o.items) with ordinality e
    left join public.pos_products p on p.id = (e.value ->> 'product_id')::uuid;
    perform public.pos_make_vouchers(v_sale, o.event_id, 'PO', o.items, o.sessions);
    update public.pos_orders set status = 'paid', sale_id = v_sale, decided_at = now(), decided_by = me.name where id = p_id;
  end if;
  return public.po_order_json(p_id);
end $$;

-- Tells the booth how many extra copies the guest paid for.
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
  returning id, extra_prints into v_id, v_extra;

  if v_id is not null then
    insert into public.voucher_attempts (ok) values (true);
    return jsonb_build_object('ok', true, 'voucher_id', v_id, 'extra_prints', v_extra);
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
