-- The guest's email is optional: it is only used for the "your turn is near"
-- message. Without one the guest still gets a number and follows the line on
-- the /q page. A filled-in address must still look like an email.
--
-- Same signature as before, so the existing grants (service_role only) stay.

create or replace function public.queue_take(p_device text, p_email text, p_nonce text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event uuid := public.queue_event();
  v_device text := left(coalesce(p_device, ''), 80);
  v_nonce text := left(coalesce(p_nonce, ''), 80);
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_row public.queue_tickets%rowtype;
  v_claim public.queue_qr_claims%rowtype;
  v_number integer;
  v_key double precision;
begin
  if v_event is null then
    return jsonb_build_object('ok', false, 'reason', 'disabled');
  end if;
  if length(v_device) < 8 then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  select * into v_row from public.queue_tickets
   where event_id = v_event and device_id = v_device and status in ('waiting', 'serving')
   limit 1;
  if found then
    return jsonb_build_object('ok', true, 'ticket_id', v_row.id, 'number', v_row.number);
  end if;

  if v_email <> '' and (length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$') then
    return jsonb_build_object('ok', false, 'reason', 'invalid_email');
  end if;

  select * into v_claim from public.queue_qr_claims
   where nonce = v_nonce and event_id = v_event and device_id = v_device
   for update;
  if not found or v_claim.ticket_id is not null or v_claim.claimed_at < now() - interval '10 minutes' then
    return jsonb_build_object('ok', false, 'reason', 'qr_required');
  end if;

  if (
    select count(*) from public.queue_tickets
     where event_id = v_event and created_at > now() - interval '1 minute'
  ) >= 60 then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;

  perform pg_advisory_xact_lock(hashtext('queue:' || v_event::text));

  select coalesce(max(number), 0) + 1, coalesce(max(sort_key), 0) + 1
    into v_number, v_key
    from public.queue_tickets where event_id = v_event;

  insert into public.queue_tickets (event_id, number, sort_key, device_id, email)
  values (v_event, v_number, v_key, v_device, nullif(v_email, ''))
  returning * into v_row;

  update public.queue_qr_claims set ticket_id = v_row.id where nonce = v_nonce;

  return jsonb_build_object('ok', true, 'ticket_id', v_row.id, 'number', v_row.number);
end;
$$;
