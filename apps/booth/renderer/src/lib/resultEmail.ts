import { GALLERY_URL } from '../config';

export type ResultEmailOutcome = 'sent' | 'bad_email' | 'limit' | 'failed';

/** Loose client-side check; the gallery Worker validates again. */
export const isValidEmail = (value: string): boolean =>
  /^[^\s@<>()",;:]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(value.trim()) && value.trim().length <= 254;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Asks the gallery Worker to email the guest their gallery link
 * (POST /api/sessions/:token/email). The Worker builds the link itself and
 * limits how many emails one session can send. A session the Worker does not
 * know yet (its registration is still on the way) is retried for a short while.
 */
export async function sendResultEmail(token: string, email: string): Promise<ResultEmailOutcome> {
  if (!GALLERY_URL) return 'failed';
  const url = `${GALLERY_URL}/api/sessions/${encodeURIComponent(token)}/email`;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
        signal: AbortSignal.timeout(15000),
      });
      if (response.ok) return 'sent';
      const body = (await response.json().catch(() => null)) as { reason?: string } | null;
      const reason = body?.reason;
      if (reason === 'bad_email') return 'bad_email';
      if (reason === 'limit') return 'limit';
      // Session not registered yet, or a send a few seconds after the last one: try again shortly.
      if (reason !== 'not_found' && reason !== 'too_soon') return 'failed';
    } catch {
      // offline or timed out: retry below
    }
    await wait(3000);
  }
  return 'failed';
}
