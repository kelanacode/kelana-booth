import { requireSupabase } from './supabase';

/**
 * Events (public.events) group sessions. At most one event is active; the
 * database stamps it onto every new session row (see the
 * 20261009000000_session_events migration), so the booth never deals with it.
 */
export interface BoothEvent {
  id: string;
  name: string;
  starts_on: string | null;
  ends_on: string | null;
  notes: string;
  is_active: boolean;
  /** Guest queue on/off (runs only while the event is also active). */
  queue_enabled: boolean;
  created_at: string;
}

export interface BoothEventInput {
  name: string;
  starts_on?: string | null;
  ends_on?: string | null;
  notes?: string;
}

const mapEventRow = (row: Record<string, unknown>): BoothEvent => ({
  id: String(row.id ?? ''),
  name: String(row.name ?? ''),
  starts_on: typeof row.starts_on === 'string' ? row.starts_on : null,
  ends_on: typeof row.ends_on === 'string' ? row.ends_on : null,
  notes: String(row.notes ?? ''),
  is_active: Boolean(row.is_active),
  queue_enabled: Boolean(row.queue_enabled),
  created_at: String(row.created_at ?? ''),
});

const normalizeInput = (input: BoothEventInput) => ({
  name: input.name.trim(),
  starts_on: input.starts_on || null,
  ends_on: input.ends_on || null,
  notes: input.notes?.trim() ?? '',
});

/** Newest event first; the active one is not special-cased in the order. */
export const listEvents = async (): Promise<BoothEvent[]> => {
  const client = requireSupabase();
  const { data, error } = await client
    .from('events')
    .select('*')
    .order('starts_on', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Array<Record<string, unknown>>).map(mapEventRow);
};

export const createEvent = async (input: BoothEventInput): Promise<BoothEvent> => {
  const client = requireSupabase();
  const { data, error } = await client.from('events').insert(normalizeInput(input)).select('*').single();
  if (error) throw new Error(error.message);
  return mapEventRow(data as Record<string, unknown>);
};

export const updateEvent = async (id: string, input: BoothEventInput): Promise<void> => {
  const client = requireSupabase();
  const { error } = await client.from('events').update(normalizeInput(input)).eq('id', id);
  if (error) throw new Error(error.message);
};

/** Deleting an event keeps its sessions; they become unassigned. */
export const deleteEvent = async (id: string): Promise<void> => {
  const client = requireSupabase();
  const { error } = await client.from('events').delete().eq('id', id);
  if (error) throw new Error(error.message);
};

/**
 * Makes `id` the active event (or clears the active event when null). The
 * current one is deactivated first so the single-active unique index holds.
 */
export const setActiveEvent = async (id: string | null): Promise<void> => {
  const client = requireSupabase();
  const { error: clearError } = await client.from('events').update({ is_active: false }).eq('is_active', true);
  if (clearError) throw new Error(clearError.message);
  if (!id) return;
  const { error } = await client.from('events').update({ is_active: true }).eq('id', id);
  if (error) throw new Error(error.message);
};

/** Moves sessions to an event (null = unassigned). */
export const assignSessionsToEvent = async (tokens: string[], eventId: string | null): Promise<void> => {
  if (tokens.length === 0) return;
  const client = requireSupabase();
  const { error } = await client.from('sessions').update({ event_id: eventId }).in('token', tokens);
  if (error) throw new Error(error.message);
};

/** Switches the guest queue (antrian) on or off for an event. */
export const setQueueEnabled = async (id: string, enabled: boolean): Promise<void> => {
  const client = requireSupabase();
  const { error } = await client.from('events').update({ queue_enabled: enabled }).eq('id', id);
  if (error) throw new Error(error.message);
};

/**
 * Starts an event's guest queue over at number 1: deletes its queue tickets
 * (not its booth sessions or photos). Returns how many tickets were removed.
 */
export const resetQueue = async (eventId: string): Promise<number> => {
  const client = requireSupabase();
  const { data, error } = await client.rpc('queue_reset', { p_event: eventId });
  if (error) throw new Error(error.message);
  const result = data as { ok?: boolean; deleted?: number } | null;
  if (!result?.ok) throw new Error('Queue reset failed');
  return Number(result.deleted ?? 0);
};
