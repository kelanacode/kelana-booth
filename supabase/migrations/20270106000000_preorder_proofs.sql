-- Guests upload their proof of payment on the order page itself.
-- A table of its own, so the staff list never loads the pictures.
create table public.pos_order_proofs (
  order_id uuid primary key references public.pos_orders (id) on delete cascade,
  image text not null check (length(image) <= 400000 and image ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$'),
  uploads integer not null default 1,
  sent_at timestamptz not null default now()
);
alter table public.pos_order_proofs enable row level security;
revoke all on public.pos_order_proofs from anon, authenticated;
grant select on public.pos_order_proofs to authenticated;
create policy pos_order_proofs_read on public.pos_order_proofs for select to authenticated
  using (exists (select 1 from public.pos_orders o where o.id = order_id and public.can_use_event(o.event_id)));

alter table public.pos_orders add column told_at timestamptz, add column told_tries integer not null default 0;
comment on column public.pos_orders.told_at is 'When admins were mailed that this order waits for a check.';

comment on column public.pos_settings.whatsapp is 'Where guests ask about a pre-order, as 62...';

-- Replaces po_claim: "I have paid" now always comes with the picture. Keeps the
-- time until staff decide. After the hold ran out, or staff turned the order
-- down, it still works as long as the time is free.
drop function public.po_claim(uuid);
create function public.po_send_proof(p_id uuid, p_image text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  o public.pos_orders;
begin
  if p_image is null or length(p_image) > 400000 or p_image !~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$' then
    raise exception 'bad_image';
  end if;
  select * into o from public.pos_orders where id = p_id;
  if o.id is null then raise exception 'not_found'; end if;
  perform pg_advisory_xact_lock(hashtextextended('po' || o.event_id::text, 0));
  select * into o from public.pos_orders where id = p_id for update;
  if o.status = 'paid' then return public.po_order_json(p_id); end if;
  if (o.status = 'rejected' or (o.status = 'unpaid' and o.expires_at <= now()))
     and coalesce((select seats from public.po_slots(o.event_id) where slot_at = o.slot_at), 0) < o.sessions then
    raise exception 'slot_full';
  end if;
  insert into public.pos_order_proofs as p (order_id, image) values (p_id, p_image)
  on conflict (order_id) do update set image = excluded.image, sent_at = now(), uploads = p.uploads + 1
    where p.uploads < 10;
  if not found then raise exception 'too_many_uploads'; end if;
  if o.status <> 'claimed' then
    update public.pos_orders set status = 'claimed', claimed_at = now(), decided_at = null, decided_by = null,
      told_at = null, told_tries = 0 where id = p_id;
  end if;
  return public.po_order_json(p_id);
end $$;
revoke execute on function public.po_send_proof(uuid, text) from public;
grant execute on function public.po_send_proof(uuid, text) to anon, authenticated;

-- Mails to the admins: an order waits for someone to check the money. Once for
-- each time a guest sends an order in; swapping the picture does not mail again.
create function public.po_check_due() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_to jsonb;
  v_ids uuid[];
begin
  select jsonb_agg(u.email order by s.created_at) into v_to from public.staff s join auth.users u on u.id = s.user_id
  where s.role = 'admin' and s.active and u.email <> '';
  if v_to is null then return '[]'; end if;
  with due as (
    select o.id from public.pos_orders o
    where o.status = 'claimed' and o.told_at is null and o.told_tries < 5 and o.claimed_at > now() - interval '1 day'
    order by o.claimed_at limit 20 for update of o skip locked
  ), taken as (
    update public.pos_orders o set told_at = now(), told_tries = o.told_tries + 1 from due where o.id = due.id returning o.id
  )
  select array_agg(id) into v_ids from taken;
  return coalesce((select jsonb_agg(public.po_order_json(o.id)
    || jsonb_build_object('to', v_to, 'event_id', o.event_id, 'claimed_at', o.claimed_at) order by o.claimed_at)
    from public.pos_orders o where o.id = any(v_ids)), '[]');
end $$;
create function public.po_check_failed(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.pos_orders set told_at = null where id = p_id;
$$;
revoke execute on function public.po_check_due(), public.po_check_failed(uuid) from public, anon, authenticated;
grant execute on function public.po_check_due(), public.po_check_failed(uuid) to service_role;

notify pgrst, 'reload schema';
