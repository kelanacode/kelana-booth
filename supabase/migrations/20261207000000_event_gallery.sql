-- Public event gallery (/gallery/:slugOrId on the gallery worker).
-- Events get a URL slug (auto-generated from the name, unique). Anon cannot
-- read sessions, so the page gets only tokens + timestamps through a
-- security-definer function keyed by slug or id.
alter table public.events add column if not exists slug text;

create or replace function public.event_make_slug(p_name text, p_id uuid)
returns text
language plpgsql
as $$
declare
  base text := trim(both '-' from regexp_replace(lower(coalesce(p_name, '')), '[^a-z0-9]+', '-', 'g'));
  candidate text;
  n int := 1;
begin
  if base = '' then base := 'event'; end if;
  candidate := base;
  while exists (select 1 from public.events where slug = candidate and id <> p_id) loop
    n := n + 1;
    candidate := base || '-' || n;
  end loop;
  return candidate;
end;
$$;

create or replace function public.events_set_slug()
returns trigger
language plpgsql
as $$
begin
  if new.slug is null or btrim(new.slug) = '' then
    new.slug := public.event_make_slug(new.name, new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists events_set_slug on public.events;
create trigger events_set_slug
  before insert or update on public.events
  for each row execute function public.events_set_slug();

-- Backfill existing events (the trigger fills the null slug).
update public.events set slug = null where slug is null;

create unique index if not exists events_slug_key on public.events (slug);

create or replace function public.event_gallery(p_key text)
returns jsonb
language sql
security definer
stable
set search_path = public
as $$
  with ev as (
    select id, name from public.events
    where slug = lower(p_key) or id::text = lower(p_key)
    limit 1
  )
  select jsonb_build_object(
    'name', (select name from ev),
    'sessions', coalesce((
      select jsonb_agg(jsonb_build_object('token', s.token, 'createdAt', s.created_at) order by s.created_at desc)
      from (
        select token, created_at from public.sessions
        where event_id = (select id from ev) and upload_status <> 'error'
        order by created_at desc limit 300
      ) s
    ), '[]'::jsonb)
  )
  where exists (select 1 from ev);
$$;

revoke all on function public.event_gallery(text) from public;
grant execute on function public.event_gallery(text) to anon, authenticated;

notify pgrst, 'reload schema';
