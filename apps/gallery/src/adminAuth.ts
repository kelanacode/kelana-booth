import { verifyAuth } from '@supabase/server/core';

interface AdminAuthEnv {
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
  SUPABASE_JWKS_URL: string;
}

export type AdminCheck = { ok: true } | { ok: false; status: 401 | 403 | 502; error: string };

/**
 * Is the caller a signed-in admin? The Supabase access token in the
 * Authorization header is verified against the project's public keys, then the
 * database decides the role: `is_admin()` runs with the caller's own token, so
 * a cashier or a switched-off account is refused even while its token is still
 * valid. Anything that cannot be checked is refused.
 */
export async function requireAdmin(request: Request, env: AdminAuthEnv): Promise<AdminCheck> {
  const { data: auth, error } = await verifyAuth(request, {
    auth: 'user',
    env: { url: env.SUPABASE_URL, jwks: new URL(env.SUPABASE_JWKS_URL), publishableKeys: {}, secretKeys: {} },
  });
  if (error) {
    // 5xx: the keys could not be fetched, which says nothing about the caller.
    return error.status >= 500
      ? { ok: false, status: 502, error: 'Could not verify the login. Try again.' }
      : { ok: false, status: 401, error: 'Sign in as an admin first.' };
  }

  try {
    const response = await fetch(`${env.SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/rpc/is_admin`, {
      method: 'POST',
      headers: {
        apikey: env.SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${auth.token}`,
        'content-type': 'application/json',
      },
      body: '{}',
      signal: AbortSignal.timeout(10000),
    });
    if (response.status === 401) return { ok: false, status: 401, error: 'Sign in as an admin first.' };
    if (!response.ok) return { ok: false, status: 502, error: `Admin check failed with HTTP ${response.status}` };
    return (await response.json()) === true
      ? { ok: true }
      : { ok: false, status: 403, error: 'Only an admin can do this.' };
  } catch {
    return { ok: false, status: 502, error: 'Could not check the admin role. Try again.' };
  }
}
