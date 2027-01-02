-- Staff roles: admin and cashier.
--
-- Until now every logged-in account was a full admin. The POS gives cashiers
-- their own accounts, so "logged in" is no longer enough: an account has to be
-- listed in `staff`, and only role `admin` may manage the booth. An account
-- that is not listed (for example one that signed itself up) can do nothing.
--
-- Accounts that exist when this runs become admins, so nobody is locked out.
-- Check auth.users before applying.

create table if not exists public.staff (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  email text not null default '',
  role text not null default 'cashier' check (role in ('admin', 'cashier')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

comment on table public.staff is 'Who may use the dashboard (admin) and the POS (admin, cashier). Written by the staff-admin Edge Function.';

insert into public.staff (user_id, name, email, role)
select id, left(coalesce(nullif(split_part(email, '@', 1), ''), 'Admin'), 60), coalesce(email, ''), 'admin' from auth.users
on conflict (user_id) do nothing;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff where user_id = (select auth.uid()) and active);
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff where user_id = (select auth.uid()) and active and role = 'admin');
$$;

revoke execute on function public.is_staff(), public.is_admin() from public;
grant execute on function public.is_staff(), public.is_admin() to anon, authenticated;

alter table public.staff enable row level security;
revoke all on public.staff from anon, authenticated;
grant select on public.staff to authenticated;
create policy staff_select on public.staff for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- Every policy that said "any logged-in account" now says "an admin". Policies
-- that are also open to the booth (anon) stay as they are: the booth uses them.
do $$
declare
  p record;
  storage_rule text;
begin
  for p in
    select schemaname, tablename, policyname, cmd, qual, with_check
    from pg_policies
    where roles = '{authenticated}'
      and ((schemaname = 'public' and tablename in ('sessions', 'frame_templates', 'booth_appearance', 'vouchers',
              'booth_settings', 'events', 'gif_frames', 'queue_tickets'))
        or (schemaname = 'storage' and tablename = 'objects'
              and policyname ~ '^(gif_frames|booth_appearance|frame_templates)_bucket_'))
  loop
    storage_rule := case when p.schemaname = 'storage' then coalesce(p.qual, p.with_check) || ' and ' else '' end;
    execute format('alter policy %I on %I.%I %s %s', p.policyname, p.schemaname, p.tablename,
      case when p.cmd <> 'INSERT' then format('using (%s(select public.is_admin()))', storage_rule) else '' end,
      case when p.cmd in ('INSERT', 'UPDATE') then format('with check (%s(select public.is_admin()))', storage_rule) else '' end);
  end loop;
end $$;
