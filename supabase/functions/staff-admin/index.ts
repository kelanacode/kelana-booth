// Creates and manages POS accounts. Runs as a Supabase Edge Function because
// making a login needs the service key, which must never reach a browser.
// Only an active admin may call it; the check uses the caller's own token.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

/** Events a cashier is tied to. null = every event; undefined = not a valid answer. */
const readEvents = (value: unknown): string[] | null | undefined => {
  if (value === null || value === undefined) return null;
  const valid =
    Array.isArray(value) && value.length > 0 && value.length <= 100 &&
    value.every((id) => typeof id === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id));
  return valid ? [...new Set(value as string[])] : undefined;
};

/** Another way to sign in, next to the email. null = none; undefined = not a valid answer. */
const readUsername = (value: unknown): string | null | undefined => {
  const username = String(value ?? '').trim().toLowerCase();
  if (!username) return null;
  return /^[a-z0-9][a-z0-9._]{2,19}$/.test(username) ? username : undefined;
};
const TAKEN = '23505';

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (request.method !== 'POST') return reply(405, { error: 'method' });

  const service = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const token = (request.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: caller } = await service.auth.getUser(token);
  if (!caller?.user) return reply(401, { error: 'not_signed_in' });
  const { data: me } = await service.from('staff').select('role, active').eq('user_id', caller.user.id).maybeSingle();
  if (!me?.active || me.role !== 'admin') return reply(403, { error: 'not_admin' });

  const body = await request.json().catch(() => ({}));
  const userId = String(body.userId ?? '');
  const password = String(body.password ?? '');

  if (body.action === 'create') {
    const name = String(body.name ?? '').trim().slice(0, 60);
    const email = String(body.email ?? '').trim().toLowerCase();
    const role = body.role === 'admin' ? 'admin' : 'cashier';
    if (!name || !/^\S+@\S+\.\S+$/.test(email)) return reply(400, { error: 'bad_input' });
    if (password.length < 8) return reply(400, { error: 'weak_password' });
    const events = role === 'admin' ? null : readEvents(body.eventIds);
    if (events === undefined) return reply(400, { error: 'bad_events' });
    const username = readUsername(body.username);
    if (username === undefined) return reply(400, { error: 'bad_username' });
    const { data, error } = await service.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) return reply(400, { error: error.code === 'email_exists' ? 'email_exists' : error.code ?? 'create_failed' });
    const { error: staffError } = await service.from('staff').insert({ user_id: data.user.id, name, email, username, role, event_ids: events });
    if (staffError) {
      await service.auth.admin.deleteUser(data.user.id);
      return staffError.code === TAKEN ? reply(400, { error: 'username_exists' }) : reply(500, { error: 'create_failed' });
    }
    return reply(200, { ok: true });
  }

  const { data: target } = await service.from('staff').select('user_id').eq('user_id', userId).maybeSingle();
  if (!target) return reply(404, { error: 'not_found' });

  if (body.action === 'password') {
    if (password.length < 8) return reply(400, { error: 'weak_password' });
    const { error } = await service.auth.admin.updateUserById(userId, { password });
    return error ? reply(400, { error: error.code ?? 'update_failed' }) : reply(200, { ok: true });
  }
  if (body.action === 'username') {
    const username = readUsername(body.username);
    if (username === undefined) return reply(400, { error: 'bad_username' });
    const { error } = await service.from('staff').update({ username }).eq('user_id', userId);
    if (error) return error.code === TAKEN ? reply(400, { error: 'username_exists' }) : reply(500, { error: 'update_failed' });
    return reply(200, { ok: true });
  }
  if (body.action === 'active') {
    // An admin cannot lock themselves out, so there is always one left.
    if (userId === caller.user.id) return reply(400, { error: 'own_account' });
    const { error } = await service.from('staff').update({ active: body.active === true }).eq('user_id', userId);
    return error ? reply(500, { error: 'update_failed' }) : reply(200, { ok: true });
  }
  if (body.action === 'events') {
    const events = readEvents(body.eventIds);
    if (events === undefined) return reply(400, { error: 'bad_events' });
    const { error } = await service.from('staff').update({ event_ids: events }).eq('user_id', userId);
    return error ? reply(500, { error: 'update_failed' }) : reply(200, { ok: true });
  }
  return reply(400, { error: 'bad_action' });
});
