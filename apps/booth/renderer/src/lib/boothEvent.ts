import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { supabase } from './supabase';

/**
 * Which event THIS booth is running (Booth Setup -> Event). Several events can
 * be active at once, each with its own booth(s); the choice is stored on the
 * device and sent with every session and voucher check.
 *
 * The list of active events is kept too, so a booth that loses its signal
 * still knows its event.
 */
export interface ActiveEvent {
  id: string;
  name: string;
}

interface BoothEventState {
  /** Picked event; null = automatic (the active event, when there is only one). */
  chosenId: string | null;
  /** Null until the server answered once. */
  active: ActiveEvent[] | null;
  choose: (id: string | null) => void;
}

const STORAGE_KEY = 'photo-booth.event';

export const useBoothEvent = create<BoothEventState>()(
  persist((set) => ({ chosenId: null, active: null, choose: (chosenId) => set({ chosenId }) }), {
    name: STORAGE_KEY,
    version: 1,
  }),
);

/**
 * The event to use. A picked event that is no longer active is ignored (last
 * week's choice must not collect today's sessions). Null = not clear: several
 * events are active and none of them is picked.
 */
export const resolveBoothEvent = (chosenId: string | null, active: ActiveEvent[] | null): string | null => {
  if (!active) return chosenId;
  if (chosenId && active.some((event) => event.id === chosenId)) return chosenId;
  return active.length === 1 ? active[0].id : null;
};

export const currentBoothEventId = (): string | null => {
  const { chosenId, active } = useBoothEvent.getState();
  return resolveBoothEvent(chosenId, active);
};

/** True when staff must pick an event before this booth's sessions can be filed. */
export const needsEventChoice = (chosenId: string | null, active: ActiveEvent[] | null): boolean =>
  (active?.length ?? 0) > 1 && resolveBoothEvent(chosenId, active) === null;

/** Reloads the active events; keeps the last known list on any failure. */
export const refreshActiveEvents = async (): Promise<boolean> => {
  if (!supabase) return false;
  try {
    const { data, error } = await supabase.rpc('active_events');
    if (error || !Array.isArray(data)) return false;
    const active = (data as Array<Record<string, unknown>>)
      .filter((row) => typeof row.id === 'string')
      .map((row) => ({ id: String(row.id), name: String(row.name ?? '') }));
    useBoothEvent.setState({ active });
    return true;
  } catch {
    return false;
  }
};

// The setup screen can be another window (dev admin): follow its choice.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY) void useBoothEvent.persist.rehydrate();
  });
}
