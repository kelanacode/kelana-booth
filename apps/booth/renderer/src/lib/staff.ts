import { FunctionsHttpError } from '@supabase/supabase-js';
import { requireSupabase } from './supabase';

export type StaffRole = 'admin' | 'cashier';
export interface StaffAccount {
  user_id: string;
  name: string;
  email: string;
  /** Optional; signs in next to the email. */
  username: string | null;
  role: StaffRole;
  active: boolean;
  /** Events a cashier is tied to; null = every event. Admins always have all. */
  event_ids: string[] | null;
}

const MESSAGES: Record<string, string> = {
  not_signed_in: 'Your sign-in has expired. Sign in again.',
  not_admin: 'Only an admin can manage accounts.',
  email_exists: 'Another account already uses that email.',
  username_exists: 'Another account already uses that username.',
  bad_username: 'Use 3 to 20 characters for the username: letters, numbers, dots, and underscores, starting with a letter or number.',
  weak_password: 'Use a password with at least 8 characters.',
  bad_events: 'Choose at least one event, or every event.',
  bad_input: 'Enter a name and a valid email.',
  own_account: 'You cannot turn off your own account.',
  not_found: 'That account no longer exists.',
};

export const listStaff = async (): Promise<StaffAccount[]> => {
  const { data, error } = await requireSupabase()
    .from('staff')
    .select('user_id,name,email,username,role,active,event_ids')
    .order('created_at');
  if (error) throw new Error('Could not load the accounts. Check the internet and try again.');
  return data as StaffAccount[];
};

/** Logins need the service key, so changes go through the staff-admin Edge Function. */
const staffAction = async (body: Record<string, unknown>) => {
  const { error } = await requireSupabase().functions.invoke('staff-admin', { body });
  if (!error) return;
  if (error instanceof FunctionsHttpError) {
    const answer = await (error.context as Response).json().catch(() => ({}));
    throw new Error(MESSAGES[String(answer.error)] ?? 'That did not work. Try again in a moment.');
  }
  throw new Error('The server cannot be reached. Check the internet and try again.');
};

export const createStaff = (input: { name: string; email: string; username: string; password: string; role: StaffRole; eventIds: string[] | null }) =>
  staffAction({ action: 'create', ...input });
export const setStaffPassword = (userId: string, password: string) =>
  staffAction({ action: 'password', userId, password });
/** An empty username takes it away; the email still signs in. */
export const setStaffUsername = (userId: string, username: string) =>
  staffAction({ action: 'username', userId, username });
export const setStaffActive = (userId: string, active: boolean) => staffAction({ action: 'active', userId, active });
/** null = every event. */
export const setStaffEvents = (userId: string, eventIds: string[] | null) =>
  staffAction({ action: 'events', userId, eventIds });
