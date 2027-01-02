-- Pre-orders (PO): guests book and pay for photo sessions from a public link.
--
-- A guest picks a time and pays the full amount to the static QRIS. Staff check
-- that the money arrived and confirm; only then does the order become a sale
-- with booth vouchers. Guests (anon) have no access to any table: everything
-- goes through the po_* functions, and an order is opened by its secret id.
-- Times are Western Indonesian Time (Asia/Jakarta).

alter table public.pos_settings add column whatsapp text check (whatsapp ~ '^62[0-9]{8,13}$');
comment on column public.pos_settings.whatsapp is 'Where guests send proof of payment, as 62...';

create table public.pos_po_settings (
  event_id uuid primary key references public.events (id) on delete cascade,
  is_open boolean not null default false,
  starts_on date not null,
  ends_on date not null,
  opens_at time not null default '10:00',
  closes_at time not null default '20:00',
  slot_minutes integer not null default 30 check (slot_minutes between 10 and 240),
  -- Photo sessions that fit in one slot.
  slot_capacity integer not null default 4 check (slot_capacity between 1 and 100),
  updated_at timestamptz not null default now(),
  check (ends_on between starts_on and starts_on + 31),
  check (closes_at > opens_at)
);
create trigger pos_po_settings_set_updated_at before update on public.pos_po_settings
  for each row execute function public.set_updated_at();

create table public.pos_orders (
  -- Chosen by the guest's browser; also the secret in the guest's link.
  id uuid primary key,
  code text not null unique,
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null check (length(name) between 1 and 60),
  phone text not null check (phone ~ '^[1-9][0-9]{8,14}$'),
  -- Gets the link to follow the order, and the vouchers once paid.
  email text not null check (length(email) <= 254),
  link_sent_at timestamptz,
  link_tries integer not null default 0,
  email_sent_at timestamptz,
  email_tries integer not null default 0,
  slot_at timestamptz not null,
  sessions integer not null check (sessions > 0),
  items jsonb not null,
  total integer not null check (total > 0),
  -- unpaid: time held until expires_at. claimed: guest says it is paid.
  status text not null default 'unpaid' check (status in ('unpaid', 'claimed', 'paid', 'rejected')),
  expires_at timestamptz not null,
  claimed_at timestamptz,
  decided_at timestamptz,
  decided_by text,
  sale_id uuid unique references public.pos_sales (id) on delete set null,
  -- Hashed address, only to stop one sender from filling every slot.
  sender text not null default '',
  created_at timestamptz not null default now()
);
create index pos_orders_slot_idx on public.pos_orders (event_id, slot_at);
create index pos_orders_open_idx on public.pos_orders (status) where status in ('unpaid', 'claimed');
create index pos_orders_mail_idx on public.pos_orders (decided_at) where status = 'paid' and email_sent_at is null;
create index pos_orders_email_idx on public.pos_orders (email, created_at);

alter table public.pos_po_settings enable row level security;
alter table public.pos_orders enable row level security;
revoke all on public.pos_po_settings, public.pos_orders from anon, authenticated;
grant select, insert, update on public.pos_po_settings to authenticated;
grant select (id, code, event_id, name, phone, email, email_sent_at, slot_at, sessions, items, total, status, expires_at, claimed_at,
  decided_at, decided_by, sale_id, created_at) on public.pos_orders to authenticated;
create policy pos_po_settings_read on public.pos_po_settings for select to authenticated using (public.can_use_event(event_id));
create policy pos_po_settings_insert on public.pos_po_settings for insert to authenticated with check ((select public.is_admin()));
create policy pos_po_settings_update on public.pos_po_settings for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy pos_orders_read on public.pos_orders for select to authenticated using (public.can_use_event(event_id));

-- Every slot of an event that has not started yet, with the sessions left.
-- A held time counts until it expires; a cancelled sale gives its time back.
create function public.po_slots(p_event uuid) returns table (slot_at timestamptz, seats integer)
language sql stable security definer set search_path = '' as $$
  select t.at, greatest(0, s.slot_capacity - coalesce((
      select sum(o.sessions) from public.pos_orders o
      left join public.pos_sales sale on sale.id = o.sale_id
      where o.event_id = p_event and o.slot_at = t.at
        and (o.status = 'claimed' or (o.status = 'paid' and sale.voided_at is null)
          or (o.status = 'unpaid' and o.expires_at > now()))), 0))::integer
  from public.pos_po_settings s
  cross join lateral generate_series(s.starts_on::timestamp, s.ends_on::timestamp, interval '1 day') d(day)
  cross join lateral generate_series(d.day + s.opens_at, d.day + s.closes_at - make_interval(mins => s.slot_minutes),
    make_interval(mins => s.slot_minutes)) l(local_at)
  cross join lateral (select l.local_at at time zone 'Asia/Jakarta') t(at)
  where s.event_id = p_event and t.at > now()
  order by t.at;
$$;

create function public.po_order_json(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', o.id, 'code', o.code, 'name', o.name, 'slot_at', o.slot_at, 'items', o.items, 'total', o.total,
    'email', o.email, 'email_sent', o.email_sent_at is not null, 'status', case when s.voided_at is not null then 'cancelled'
                   when o.status = 'unpaid' and o.expires_at <= now() then 'expired' else o.status end,
    'expires_at', o.expires_at, 'event', e.name, 'event_key', e.slug,
    'vouchers', case when s.id is null or s.voided_at is not null then '[]'::jsonb else (
      select coalesce(jsonb_agg(jsonb_build_object('code', v.code, 'redeemed_at', v.redeemed_at, 'revoked_at', v.revoked_at) order by v.code), '[]')
      from public.vouchers v where v.sale_id = s.id) end)
  from public.pos_orders o join public.events e on e.id = o.event_id
  left join public.pos_sales s on s.id = o.sale_id
  where o.id = p_id;
$$;

-- What the order page shows, or null for an unknown event.
create function public.po_event(p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', e.id, 'name', e.name,
    'open', coalesce(s.is_open and st.qris_image is not null and st.whatsapp is not null, false),
    'products', case when s.is_open then (
      select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'category', p.category, 'price', coalesce(o.price, p.price))
        order by array_position(array['sesi', 'cetak', 'merch'], p.category), p.created_at), '[]')
      from public.pos_products p left join public.pos_event_products o on o.product_id = p.id and o.event_id = e.id
      where coalesce(o.is_active, p.is_active)) else '[]'::jsonb end,
    'slots', case when s.is_open then (
      select coalesce(jsonb_agg(jsonb_build_object('at', x.slot_at, 'left', x.seats) order by x.slot_at), '[]') from public.po_slots(e.id) x)
      else '[]'::jsonb end)
  from public.events e
  left join public.pos_po_settings s on s.event_id = e.id
  left join public.pos_settings st on true
  where e.slug = lower(p_key);
$$;

create function public.po_payment() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('qris', qris_image, 'whatsapp', whatsapp) from public.pos_settings;
$$;

create function public.po_create(p_id uuid, p_event uuid, p_slot timestamptz, p_items jsonb, p_name text, p_phone text, p_email text, p_expected_total integer)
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
             where i.product_id is null or i.qty is null or i.qty not between 1 and 30)
     or (select count(*) <> count(distinct i.product_id) from jsonb_to_recordset(p_items) as i(product_id uuid, qty integer)) then
    raise exception 'bad_items';
  end if;

  select count(*), sum(coalesce(o.price, p.price)::bigint * i.qty), coalesce(sum(i.qty) filter (where p.category = 'sesi'), 0),
         jsonb_agg(jsonb_build_object('product_id', p.id, 'name', p.name, 'category', p.category, 'price', coalesce(o.price, p.price), 'qty', i.qty)
           order by array_position(array['sesi', 'cetak', 'merch'], p.category), p.created_at)
    into v_lines, v_total, v_sessions, v_items
  from jsonb_to_recordset(p_items) as i(product_id uuid, qty integer)
  join public.pos_products p on p.id = i.product_id
  left join public.pos_event_products o on o.product_id = p.id and o.event_id = p_event
  where coalesce(o.is_active, p.is_active);
  if v_lines <> jsonb_array_length(p_items) then raise exception 'product_unavailable'; end if;
  if v_total is distinct from p_expected_total then raise exception 'price_changed'; end if;
  if v_sessions not between 1 and 30 then raise exception 'no_session'; end if;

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

-- "I have paid". Keeps the time until staff decide. After the hold ran out it
-- still works as long as the time is free.
create function public.po_claim(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  o public.pos_orders;
begin
  select * into o from public.pos_orders where id = p_id;
  if o.id is null then raise exception 'not_found'; end if;
  perform pg_advisory_xact_lock(hashtextextended('po' || o.event_id::text, 0));
  select * into o from public.pos_orders where id = p_id for update;
  if o.status = 'unpaid' then
    if o.expires_at <= now() and coalesce((select seats from public.po_slots(o.event_id) where slot_at = o.slot_at), 0) < o.sessions then
      raise exception 'slot_full';
    end if;
    update public.pos_orders set status = 'claimed', claimed_at = now() where id = p_id;
  end if;
  return public.po_order_json(p_id);
end $$;

-- Staff saw the money: make the sale and its vouchers. Also works before the
-- event is active, and for an order that expired or was turned down by mistake.
create function public.po_confirm(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me public.staff;
  o public.pos_orders;
  v_sale uuid := gen_random_uuid();
  v_made integer := 0;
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
    while v_made < o.sessions loop
      insert into public.vouchers (code, batch, event_id, sale_id)
      values (public.pos_voucher_code(), 'PO', o.event_id, v_sale) on conflict (code) do nothing;
      if found then v_made := v_made + 1; end if;
    end loop;
    update public.pos_orders set status = 'paid', sale_id = v_sale, decided_at = now(), decided_by = me.name where id = p_id;
  end if;
  return public.po_order_json(p_id);
end $$;

-- The money did not arrive. A paid order is cancelled in the recap instead.
create function public.po_reject(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me public.staff;
  o public.pos_orders;
begin
  select * into me from public.staff where user_id = auth.uid() and active;
  if me.user_id is null then raise exception 'not_staff' using errcode = '42501'; end if;
  select * into o from public.pos_orders where id = p_id for update;
  if o.id is null then raise exception 'not_found'; end if;
  if not public.can_use_event(o.event_id) then raise exception 'event_not_assigned' using errcode = '42501'; end if;
  if o.status = 'paid' then raise exception 'already_paid'; end if;
  update public.pos_orders set status = 'rejected', decided_at = now(), decided_by = me.name where id = p_id;
  return public.po_order_json(p_id);
end $$;

-- The gallery Worker mails guests every minute: the link of a new order, and the
-- vouchers of a paid one. Taking a mail marks it as sent, so two runs never send
-- it twice; a failed one is given back.
create function public.po_email_due() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_links uuid[];
  v_vouchers uuid[];
begin
  -- Anyone can type any address, so one address gets at most 5 links a day.
  with due as (
    select o.id from public.pos_orders o
    where o.status in ('unpaid', 'claimed') and o.link_sent_at is null and o.link_tries < 3
      and o.created_at > now() - interval '1 hour'
      and (select count(*) from public.pos_orders x where x.email = o.email and x.created_at > now() - interval '1 day'
             and (x.created_at, x.id) < (o.created_at, o.id)) < 5
    order by o.created_at limit 20 for update of o skip locked
  ), taken as (
    update public.pos_orders o set link_sent_at = now(), link_tries = o.link_tries + 1 from due where o.id = due.id returning o.id
  )
  select array_agg(id) into v_links from taken;
  with due as (
    select o.id from public.pos_orders o join public.pos_sales s on s.id = o.sale_id
    where o.status = 'paid' and o.email_sent_at is null and o.email_tries < 5 and s.voided_at is null
    order by o.decided_at limit 20 for update of o skip locked
  ), taken as (
    update public.pos_orders o set email_sent_at = now(), email_tries = o.email_tries + 1 from due where o.id = due.id returning o.id
  )
  select array_agg(id) into v_vouchers from taken;
  return coalesce((select jsonb_agg(public.po_order_json(t.id) || jsonb_build_object('mail', t.mail)) from (
    select unnest(v_links) id, 'link' mail union all select unnest(v_vouchers), 'voucher') t), '[]');
end $$;
create function public.po_email_failed(p_ids uuid[], p_mail text) returns void
language sql security definer set search_path = '' as $$
  update public.pos_orders set link_sent_at = case when p_mail = 'link' then null else link_sent_at end,
    email_sent_at = case when p_mail = 'voucher' then null else email_sent_at end
  where id = any(p_ids);
$$;

revoke execute on function public.po_email_due(), public.po_email_failed(uuid[], text), public.po_slots(uuid), public.po_order_json(uuid), public.po_event(text), public.po_payment(),
  public.po_create(uuid, uuid, timestamptz, jsonb, text, text, text, integer), public.po_claim(uuid), public.po_confirm(uuid), public.po_reject(uuid)
  from public, anon, authenticated;
-- An order's id is the key to it, so reading one by id is open.
grant execute on function public.po_order_json(uuid), public.po_event(text), public.po_payment(),
  public.po_create(uuid, uuid, timestamptz, jsonb, text, text, text, integer), public.po_claim(uuid) to anon, authenticated;
grant execute on function public.po_confirm(uuid), public.po_reject(uuid) to authenticated;
grant execute on function public.po_email_due(), public.po_email_failed(uuid[], text) to service_role;

notify pgrst, 'reload schema';
