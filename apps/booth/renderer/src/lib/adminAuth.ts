import { FunctionsHttpError, Session, SupabaseClient } from '@supabase/supabase-js';
import { requireSupabase } from './supabase';

/**
 * Admin authentication thin-wrapper over the shared Supabase client. Kept
 * separate from lib/sessions.ts so the booth's insert-side code never pulls
 * in auth logic, and both stay decoupled.
 */

export type AdminSession = Session | null;

export const getAdminSession = async (): Promise<AdminSession> => {
  const { data } = await requireSupabase().auth.getSession();
  return data.session;
};

const WRONG = 'Wrong username, email, or password.';
const OFFLINE = 'The server cannot be reached. Check the internet and try again.';

/** The server looks up the email behind a username and never tells us. */
const signInWithUsername = async (client: SupabaseClient, username: string, password: string) => {
  const { data, error } = await client.functions.invoke('staff-login', { body: { username, password } });
  if (error) {
    const status = error instanceof FunctionsHttpError ? (error.context as Response).status : 0;
    if (status === 401) throw new Error(WRONG);
    if (status === 429) throw new Error('Too many tries. Wait 15 minutes, or sign in with your email.');
    throw new Error(OFFLINE);
  }
  const { error: sessionError } = await client.auth.setSession(data);
  if (sessionError) throw new Error(sessionError.message);
};

/**
 * Why the last account was sent away. Signing in swaps the login screen for the
 * dashboard, so the screen that comes back is a new one and has to ask.
 */
let refusal = '';
export const lastRefusal = () => refusal || null;

/** `login` is an email when it has an "@", otherwise a username. */
export const signInAdmin = async (login: string, password: string): Promise<void> => {
  const client = requireSupabase();
  refusal = '';
  if (login.includes('@')) {
    const { error } = await client.auth.signInWithPassword({ email: login, password });
    if (error) throw new Error(error.code === 'invalid_credentials' ? WRONG : error.message);
  } else {
    await signInWithUsername(client, login, password);
  }
  // POS cashiers have accounts too. The database already refuses them here; this
  // says so instead of showing an empty dashboard.
  const { data: isAdmin, error: roleError } = await client.rpc('is_admin');
  if (!roleError && isAdmin === false) {
    refusal = 'This account is a cashier account. Use the POS app instead.';
    await client.auth.signOut({ scope: 'local' });
    throw new Error(refusal);
  }
};

export const signOutAdmin = async (): Promise<void> => {
  const { error } = await requireSupabase().auth.signOut();
  if (error) {
    throw new Error(error.message);
  }
};

export const onAdminAuthStateChange = (
  callback: (session: Session | null) => void,
): (() => void) => {
  const client: SupabaseClient = requireSupabase();
  const { data } = client.auth.onAuthStateChange((_event, session) => {
    callback(session ?? null);
  });
  return () => data.subscription.unsubscribe();
};