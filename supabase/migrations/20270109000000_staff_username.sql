-- Staff may sign in with a username as well as their email.
--
-- A username has no "@", so it can never be mistaken for an email. Only the
-- staff-login Edge Function turns one into an email: nothing a browser can call
-- does, so a username never reveals whose email is behind it.

alter table public.staff add column if not exists username text unique
  constraint staff_username_format check (username ~ '^[a-z0-9][a-z0-9._]{2,19}$');
comment on column public.staff.username is 'Optional second way to sign in, next to the email. Always lower case.';

-- Failed sign-ins by username, to slow down guessing. Kept for a day.
create table if not exists public.staff_login_attempts (
  id bigint generated always as identity primary key,
  username text not null,
  ip text not null,
  at timestamptz not null default now()
);
create index if not exists staff_login_attempts_at on public.staff_login_attempts (at);
alter table public.staff_login_attempts enable row level security;
revoke all on public.staff_login_attempts from anon, authenticated;

-- Counts the attempt before the password is checked; a good one is taken off
-- again by staff_login_ok. Per username and address, so that a stranger
-- elsewhere cannot easily lock a cashier out; signing in by email always works.
create or replace function public.staff_login_start(p_username text, p_ip text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_since timestamptz := now() - interval '15 minutes';
  v_email text;
begin
  delete from public.staff_login_attempts where at < now() - interval '1 day';
  if (select count(*) from public.staff_login_attempts where at > v_since and username = p_username and ip = p_ip) >= 10
    or (select count(*) from public.staff_login_attempts where at > v_since and ip = p_ip) >= 60
    or (select count(*) from public.staff_login_attempts where at > v_since and username = p_username) >= 100
  then
    return jsonb_build_object('blocked', true);
  end if;
  insert into public.staff_login_attempts (username, ip) values (p_username, p_ip);
  select u.email into v_email from public.staff s join auth.users u on u.id = s.user_id where s.username = p_username;
  return jsonb_build_object('blocked', false, 'email', v_email);
end $$;

create or replace function public.staff_login_ok(p_username text, p_ip text) returns void
language sql security definer set search_path = '' as $$
  delete from public.staff_login_attempts where username = p_username and ip = p_ip;
$$;

revoke execute on function public.staff_login_start(text, text), public.staff_login_ok(text, text) from public, anon, authenticated;
grant execute on function public.staff_login_start(text, text), public.staff_login_ok(text, text) to service_role;

notify pgrst, 'reload schema';
