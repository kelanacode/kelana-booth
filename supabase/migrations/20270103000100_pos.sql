-- Kelana POS: products, per-event prices, sales, vouchers per paid session,
-- and closing the cash drawer.
--
-- Money rules live in the database, not in the app:
--   * the price of a sale is looked up here, never taken from the browser;
--   * a sale keeps its own copy of names and prices, so later price changes
--     never rewrite a report;
--   * sales are only written through pos_create_sale / pos_void_sale.
-- Amounts are whole rupiah.

create table public.pos_products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 80),
  category text not null check (category in ('sesi', 'cetak', 'merch')),
  price integer not null check (price between 1 and 99999999),
  is_active boolean not null default true,
  -- Small JPEG as a data URL, made by the app.
  image text check (image is null or (image like 'data:image/%' and length(image) < 200000)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger pos_products_set_updated_at before update on public.pos_products
  for each row execute function public.set_updated_at();

-- Only what differs at an event. A null column falls back to the product.
create table public.pos_event_products (
  event_id uuid not null references public.events (id) on delete cascade,
  product_id uuid not null references public.pos_products (id) on delete cascade,
  price integer check (price between 1 and 99999999),
  is_active boolean,
  primary key (event_id, product_id)
);

create table public.pos_settings (
  id boolean primary key default true check (id),
  -- The static QRIS picture guests scan, as a data URL.
  qris_image text check (qris_image is null or (qris_image like 'data:image/%' and length(qris_image) < 700000)),
  updated_at timestamptz not null default now()
);
insert into public.pos_settings default values on conflict do nothing;
create trigger pos_settings_set_updated_at before update on public.pos_settings
  for each row execute function public.set_updated_at();

create table public.pos_sales (
  -- Chosen by the app, so a retry after a lost connection cannot sell twice.
  id uuid primary key,
  -- restrict: an event with sales cannot be deleted by accident.
  event_id uuid not null references public.events (id) on delete restrict,
  cashier_id uuid references auth.users (id) on delete set null,
  cashier_name text not null,
  method text not null check (method in ('tunai', 'qris')),
  total integer not null check (total > 0),
  cash_received integer,
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by text,
  void_reason text
);
create index pos_sales_event_idx on public.pos_sales (event_id, created_at desc);

create table public.pos_sale_items (
  sale_id uuid not null references public.pos_sales (id) on delete cascade,
  line smallint not null,
  product_id uuid references public.pos_products (id) on delete set null,
  name text not null,
  category text not null,
  price integer not null,
  qty integer not null check (qty > 0),
  primary key (sale_id, line)
);

alter table public.vouchers add column sale_id uuid references public.pos_sales (id) on delete set null;
create index vouchers_sale_idx on public.vouchers (sale_id) where sale_id is not null;

-- One row per "Tutup kasir" (or "Modal awal", which only sets the change in the
-- drawer). Cash in the drawer is counted from the latest row.
create table public.pos_closings (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete restrict,
  kind text not null check (kind in ('tutup', 'modal')),
  cashier_name text not null,
  expected integer not null,
  counted integer not null check (counted >= 0),
  -- Change left in the drawer for the next shift.
  next_float integer not null check (next_float >= 0),
  note text not null default '',
  created_at timestamptz not null default now()
);
create index pos_closings_event_idx on public.pos_closings (event_id, created_at desc);

alter table public.pos_products enable row level security;
alter table public.pos_event_products enable row level security;
alter table public.pos_settings enable row level security;
alter table public.pos_sales enable row level security;
alter table public.pos_sale_items enable row level security;
alter table public.pos_closings enable row level security;

revoke all on public.pos_products, public.pos_event_products, public.pos_settings, public.pos_sales,
  public.pos_sale_items, public.pos_closings from anon, authenticated;
grant select on public.pos_products, public.pos_event_products, public.pos_settings, public.pos_sales,
  public.pos_sale_items, public.pos_closings to authenticated;
grant insert, update on public.pos_products to authenticated;
grant insert, update, delete on public.pos_event_products to authenticated;
grant update on public.pos_settings to authenticated;

create policy pos_products_read on public.pos_products for select to authenticated using ((select public.is_staff()));
create policy pos_products_insert on public.pos_products for insert to authenticated with check ((select public.is_admin()));
create policy pos_products_update on public.pos_products for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy pos_event_products_read on public.pos_event_products for select to authenticated using ((select public.is_staff()));
create policy pos_event_products_write on public.pos_event_products for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy pos_settings_read on public.pos_settings for select to authenticated using ((select public.is_staff()));
create policy pos_settings_update on public.pos_settings for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy pos_sales_read on public.pos_sales for select to authenticated using ((select public.is_staff()));
create policy pos_sale_items_read on public.pos_sale_items for select to authenticated using ((select public.is_staff()));
create policy pos_closings_read on public.pos_closings for select to authenticated using ((select public.is_staff()));

-- Cashiers choose an event and reprint the vouchers they sold, nothing more.
create policy events_staff_select on public.events for select to authenticated using ((select public.is_staff()));
create policy vouchers_staff_select on public.vouchers for select to authenticated
  using (sale_id is not null and (select public.is_staff()));

-- 8 characters from the voucher alphabet (no look-alikes), from secure random
-- bytes. Bytes of 248 and up are skipped so every character is equally likely.
create or replace function public.pos_voucher_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  code text := '';
  b integer;
begin
  while length(code) < 8 loop
    b := get_byte(decode(substr(replace(gen_random_uuid()::text, '-', ''), 1, 2), 'hex'), 0);
    if b < 248 then code := code || substr(alphabet, b % 31 + 1, 1); end if;
  end loop;
  return code;
end $$;
revoke execute on function public.pos_voucher_code() from public, anon, authenticated;

create or replace function public.pos_create_sale(
  p_id uuid, p_event uuid, p_items jsonb, p_method text, p_expected_total integer, p_cash integer default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me public.staff;
  v_total bigint;
  v_lines integer;
  v_sessions integer;
  v_made integer := 0;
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

  select count(*), sum(coalesce(o.price, p.price)::bigint * i.qty), coalesce(sum(i.qty) filter (where p.category = 'sesi'), 0)
    into v_lines, v_total, v_sessions
  from jsonb_to_recordset(p_items) as i(product_id uuid, qty integer)
  join public.pos_products p on p.id = i.product_id
  left join public.pos_event_products o on o.product_id = p.id and o.event_id = p_event
  where coalesce(o.is_active, p.is_active);

  if v_lines <> jsonb_array_length(p_items) then raise exception 'product_unavailable'; end if;
  if v_total <> p_expected_total then raise exception 'price_changed'; end if;
  if v_sessions > 30 then raise exception 'too_many_sessions'; end if;
  if p_method = 'tunai' and (p_cash is null or p_cash < v_total) then raise exception 'not_enough_cash'; end if;

  insert into public.pos_sales (id, event_id, cashier_id, cashier_name, method, total, cash_received, created_at)
  values (p_id, p_event, me.user_id, me.name, p_method, v_total, case when p_method = 'tunai' then p_cash end, clock_timestamp());

  insert into public.pos_sale_items (sale_id, line, product_id, name, category, price, qty)
  select p_id, i.line, p.id, p.name, p.category, coalesce(o.price, p.price), i.qty
  from (select (e.value ->> 'product_id')::uuid as product_id, (e.value ->> 'qty')::integer as qty, e.ordinality as line
        from jsonb_array_elements(p_items) with ordinality e) i
  join public.pos_products p on p.id = i.product_id
  left join public.pos_event_products o on o.product_id = p.id and o.event_id = p_event;

  while v_made < v_sessions loop
    insert into public.vouchers (code, batch, event_id, sale_id)
    values (public.pos_voucher_code(), 'POS', p_event, p_id)
    on conflict (code) do nothing;
    if found then v_made := v_made + 1; end if;
  end loop;

  return public.pos_sale_json(p_id);
end $$;

create or replace function public.pos_sale_json(p_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select to_jsonb(s) || jsonb_build_object(
    'pos_sale_items', (select coalesce(jsonb_agg(to_jsonb(i) order by i.line), '[]') from public.pos_sale_items i where i.sale_id = s.id),
    'vouchers', (select coalesce(jsonb_agg(jsonb_build_object('code', v.code, 'redeemed_at', v.redeemed_at, 'revoked_at', v.revoked_at)
                   order by v.code), '[]') from public.vouchers v where v.sale_id = s.id))
  from public.pos_sales s where s.id = p_id;
$$;
revoke execute on function public.pos_sale_json(uuid) from public, anon, authenticated;

-- Cancels a sale and its unused vouchers. Returns how many vouchers were
-- already used at the booth, because those sessions cannot be taken back.
create or replace function public.pos_void_sale(p_id uuid, p_reason text) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  me public.staff;
begin
  select * into me from public.staff where user_id = auth.uid() and active and role = 'admin';
  if me.user_id is null then raise exception 'not_admin' using errcode = '42501'; end if;
  if length(trim(coalesce(p_reason, ''))) = 0 then raise exception 'reason_required'; end if;

  perform pg_advisory_xact_lock_shared(hashtextextended('drawer' || event_id::text, 0)) from public.pos_sales where id = p_id;
  update public.pos_sales set voided_at = clock_timestamp(), voided_by = me.name, void_reason = left(trim(p_reason), 200)
  where id = p_id and voided_at is null;
  if not found then raise exception 'already_void'; end if;

  update public.vouchers set revoked_at = now() where sale_id = p_id and redeemed_at is null and revoked_at is null;
  return (select count(*) from public.vouchers where sale_id = p_id and redeemed_at is not null);
end $$;

-- Cash that should be in the drawer: change left at the last closing, plus cash
-- sales since, minus cash given back for sales closed earlier but voided since.
create or replace function public.pos_drawer(p_event uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c public.pos_closings;
  v_since timestamptz;
  v_cash bigint;
begin
  if not public.is_staff() then raise exception 'not_staff' using errcode = '42501'; end if;
  select * into c from public.pos_closings where event_id = p_event order by created_at desc limit 1;
  v_since := coalesce(c.created_at, '-infinity'::timestamptz);
  select coalesce(sum(total) filter (where created_at > v_since and voided_at is null), 0)
       - coalesce(sum(total) filter (where created_at <= v_since and voided_at > v_since), 0)
    into v_cash from public.pos_sales where event_id = p_event and method = 'tunai';
  return jsonb_build_object('float', coalesce(c.next_float, 0), 'cash', v_cash,
    'expected', coalesce(c.next_float, 0) + v_cash, 'since', c.created_at);
end $$;

create or replace function public.pos_close_drawer(p_event uuid, p_counted integer, p_next_float integer, p_note text default '')
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me public.staff;
  row public.pos_closings;
begin
  select * into me from public.staff where user_id = auth.uid() and active;
  if me.user_id is null then raise exception 'not_staff' using errcode = '42501'; end if;
  if p_counted is null or p_next_float is null or p_counted < 0 or p_next_float not between 0 and p_counted then raise exception 'bad_amount'; end if;
  perform pg_advisory_xact_lock(hashtextextended('drawer' || p_event::text, 0));
  insert into public.pos_closings (event_id, kind, cashier_name, expected, counted, next_float, note, created_at)
  values (p_event, 'tutup', me.name, (public.pos_drawer(p_event) ->> 'expected')::integer, p_counted, p_next_float,
    left(coalesce(p_note, ''), 200), clock_timestamp())
  returning * into row;
  return to_jsonb(row);
end $$;

-- Sets the change in the drawer at the start of a shift. Not possible once cash
-- has come in: that needs a closing, so a difference is never hidden.
create or replace function public.pos_set_float(p_event uuid, p_amount integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.staff;
  d jsonb;
begin
  select * into me from public.staff where user_id = auth.uid() and active;
  if me.user_id is null then raise exception 'not_staff' using errcode = '42501'; end if;
  if p_amount is null or p_amount < 0 then raise exception 'bad_amount'; end if;
  perform pg_advisory_xact_lock(hashtextextended('drawer' || p_event::text, 0));
  d := public.pos_drawer(p_event);
  if (d ->> 'cash')::bigint <> 0 then raise exception 'drawer_in_use'; end if;
  insert into public.pos_closings (event_id, kind, cashier_name, expected, counted, next_float, created_at)
  values (p_event, 'modal', me.name, (d ->> 'expected')::integer, p_amount, p_amount, clock_timestamp());
end $$;

revoke execute on function public.pos_create_sale(uuid, uuid, jsonb, text, integer, integer), public.pos_void_sale(uuid, text),
  public.pos_drawer(uuid), public.pos_close_drawer(uuid, integer, integer, text), public.pos_set_float(uuid, integer) from public, anon;
grant execute on function public.pos_create_sale(uuid, uuid, jsonb, text, integer, integer), public.pos_void_sale(uuid, text),
  public.pos_drawer(uuid), public.pos_close_drawer(uuid, integer, integer, text), public.pos_set_float(uuid, integer) to authenticated;
