-- Admin: start an event's queue over at number 1. Deletes every ticket (and
-- claimed QR token) of that event. Logged-in admins only; the booth and the
-- guests (anon) cannot call it.

create or replace function public.queue_reset(p_event uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted integer;
begin
  if p_event is null then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  -- Same lock as number assignment, so no ticket is created mid-reset.
  perform pg_advisory_xact_lock(hashtext('queue:' || p_event::text));
  delete from public.queue_qr_claims where event_id = p_event;
  delete from public.queue_tickets where event_id = p_event;
  get diagnostics v_deleted = row_count;
  return jsonb_build_object('ok', true, 'deleted', v_deleted);
end;
$$;

revoke all on function public.queue_reset(uuid) from public, anon;
grant execute on function public.queue_reset(uuid) to authenticated;
