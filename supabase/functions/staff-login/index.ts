// Signs staff in by username. The browser sends a username and password and gets
// a session back; the email behind the username never leaves the server, and a
// wrong username looks exactly like a wrong password.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const connect = () =>
  createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (request.method !== 'POST') return reply(405, { error: 'method' });

  const body = await request.json().catch(() => ({}));
  const username = String(body?.username ?? '').trim().toLowerCase();
  const password = String(body?.password ?? '');
  if (!/^[a-z0-9][a-z0-9._]{2,19}$/.test(username) || !password || password.length > 200) {
    return reply(401, { error: 'bad_login' });
  }
  const ip =
    request.headers.get('cf-connecting-ip') ?? (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim();

  const service = connect();
  const { data: start, error: startError } = await service.rpc('staff_login_start', { p_username: username, p_ip: ip });
  if (startError) return reply(503, { error: 'unavailable' });
  if (start.blocked) return reply(429, { error: 'too_many' });

  // An unknown username still goes through a password check, so that it does not
  // answer faster. Its own client: signing in changes who a client speaks as.
  const { data, error } = await connect().auth.signInWithPassword({
    email: start.email ?? 'nobody@staff-login.invalid',
    password,
  });
  if (error?.status === 429) return reply(429, { error: 'too_many' });
  if (error && (error.status === undefined || error.status === 0 || error.status >= 500)) {
    return reply(503, { error: 'unavailable' });
  }
  if (error || !data.session) return reply(401, { error: 'bad_login' });

  await service.rpc('staff_login_ok', { p_username: username, p_ip: ip });
  return reply(200, { access_token: data.session.access_token, refresh_token: data.session.refresh_token });
});
