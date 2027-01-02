-- Cashiers can be tied to certain events.
--
-- staff.event_ids: null = general (every event); otherwise only these events.
-- An id of a deleted event simply matches nothing, so losing an event never
-- widens what a cashier can do. Admins always have every event.

alter table public.staff add column if not exists event_ids uuid[];
comment on column public.staff.event_ids is 'Events a cashier may sell at and see. Null = every event. Ignored for admins.';

create or replace function public.can_use_event(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.staff
    where user_id = (select auth.uid()) and active
      and (role = 'admin' or event_ids is null or p_event = any (event_ids))
  );
$$;
revoke execute on function public.can_use_event(uuid) from public, anon;
grant execute on function public.can_use_event(uuid) to authenticated;

-- Reading. Items and vouchers follow their sale, whose own rule applies inside
-- the subquery.
alter policy events_staff_select on public.events using (public.can_use_event(id));
alter policy pos_event_products_read on public.pos_event_products using (public.can_use_event(event_id));
alter policy pos_sales_read on public.pos_sales using (public.can_use_event(event_id));
alter policy pos_sale_items_read on public.pos_sale_items using (exists (select 1 from public.pos_sales s where s.id = sale_id));
alter policy pos_closings_read on public.pos_closings using (public.can_use_event(event_id));
alter policy vouchers_staff_select on public.vouchers
  using (sale_id is not null and exists (select 1 from public.pos_sales s where s.id = sale_id));

-- Writing. Sales, closings and opening change are only written by the pos_*
-- functions; checking the rows covers them all.
create or replace function public.pos_check_event() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and not public.can_use_event(new.event_id) then
    raise exception 'event_not_assigned' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.pos_check_event() from public, anon, authenticated;
create or replace trigger pos_sales_check_event before insert on public.pos_sales
  for each row execute function public.pos_check_event();
create or replace trigger pos_closings_check_event before insert on public.pos_closings
  for each row execute function public.pos_check_event();

-- Same as before, plus the event check.
create or replace function public.pos_drawer(p_event uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c public.pos_closings;
  v_since timestamptz;
  v_cash bigint;
begin
  if not public.is_staff() then raise exception 'not_staff' using errcode = '42501'; end if;
  if not public.can_use_event(p_event) then raise exception 'event_not_assigned' using errcode = '42501'; end if;
  select * into c from public.pos_closings where event_id = p_event order by created_at desc limit 1;
  v_since := coalesce(c.created_at, '-infinity'::timestamptz);
  select coalesce(sum(total) filter (where created_at > v_since and voided_at is null), 0)
       - coalesce(sum(total) filter (where created_at <= v_since and voided_at > v_since), 0)
    into v_cash from public.pos_sales where event_id = p_event and method = 'tunai';
  return jsonb_build_object('float', coalesce(c.next_float, 0), 'cash', v_cash,
    'expected', coalesce(c.next_float, 0) + v_cash, 'since', c.created_at);
end $$;

notify pgrst, 'reload schema';
