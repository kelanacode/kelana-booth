-- The Scan tab of the POS: what a voucher is good for, without using it up. Only
-- redeem_voucher (the booth) does that.
--
-- A voucher of another event tells only staff of that event which one it is.
create function public.pos_check_voucher(p_event uuid, p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v public.vouchers;
begin
  if not public.can_use_event(p_event) then raise exception 'event_not_assigned' using errcode = '42501'; end if;
  select * into v from public.vouchers where code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  if not found then return jsonb_build_object('status', 'unknown'); end if;
  if v.event_id is distinct from p_event and v.event_id is not null then
    return jsonb_build_object('status', 'other_event') || case when public.can_use_event(v.event_id)
      then (select jsonb_build_object('event_id', e.id, 'event', e.name) from public.events e where e.id = v.event_id) else '{}'::jsonb end;
  end if;
  return jsonb_build_object(
    'status', case when v.redeemed_at is not null then 'used' when v.revoked_at is not null then 'revoked'
                   when v.expires_at <= now() then 'expired' else 'ok' end,
    'code', v.code, 'redeemed_at', v.redeemed_at, 'extra_prints', v.extra_prints,
    'session_no', v.session_no, 'sessions', (select count(*) from public.vouchers x where x.sale_id = v.sale_id),
    'sold', v.sale_id is not null, 'batch', v.batch,
    'order', (select jsonb_build_object('code', o.code, 'name', o.name, 'slot_at', o.slot_at, 'slot_end', o.slot_end, 'slot_name', o.slot_name)
      from public.pos_orders o where o.sale_id = v.sale_id limit 1),
    'frame', (select jsonb_build_object('id', f.id, 'name', f.name, 'preview_url', f.preview_url)
      from public.frames_for_event(p_event) f where f.id = v.frame_id));
end $$;
revoke execute on function public.pos_check_voucher(uuid, text) from public, anon;
grant execute on function public.pos_check_voucher(uuid, text) to authenticated;

notify pgrst, 'reload schema';
