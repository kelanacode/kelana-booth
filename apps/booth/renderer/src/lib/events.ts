import { requireSupabase } from './supabase';

/**
 * Events (public.events) group sessions. Any number of events can be active at
 * once; each booth picks its own (see lib/boothEvent.ts and the
 * 20270102000000_multi_event migration).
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

/** 23505 = the one-queue-at-a-time index (events_single_queue_idx). */
const activationError = (error: { code?: string; message: string }): Error =>
  new Error(
    error.code === '23505'
      ? 'The guest queue is already running for another active event. Turn that queue off first.'
      : error.message,
  );

/** Activates or deactivates one event; the other events are left alone. */
export const setEventActive = async (id: string, active: boolean): Promise<void> => {
  const client = requireSupabase();
  const { error } = await client.from('events').update({ is_active: active }).eq('id', id);
  if (error) throw activationError(error);
};

/** The only active event, or null when none or several are (then nothing is the obvious default). */
export const soleActiveEvent = (events: BoothEvent[]): BoothEvent | null => {
  const active = events.filter((event) => event.is_active);
  return active.length === 1 ? active[0] : null;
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
  if (error) throw activationError(error);
};
