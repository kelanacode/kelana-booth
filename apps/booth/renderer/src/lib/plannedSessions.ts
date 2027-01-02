import { useEffect, useState } from 'react';

/**
 * Sessions the admin adds ahead of time (Admin → Sessions → New session), each
 * with its own print count. When a session starts at the booth it takes the
 * entry for its queue number, or (walk-in) the oldest entry with no number,
 * and prints that many copies. The entry is used up once it is taken.
 *
 * Kept in localStorage: the admin window and the booth window share it.
 */
export interface PlannedSession {
  id: string;
  /** Guest-queue number this is for; null = a walk-in (next one without a ticket). */
  queueNumber: number | null;
  copies: number;
  createdAt: number;
}

const KEY = 'photo-booth-planned-sessions';
const CHANGED = 'planned-sessions-changed';
export const MAX_COPIES = 10;

const clampCopies = (copies: number) => Math.min(MAX_COPIES, Math.max(1, Math.round(copies) || 1));

export const readPlannedSessions = (): PlannedSession[] => {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(parsed) ? (parsed as PlannedSession[]) : [];
  } catch {
    return [];
  }
};

const write = (list: PlannedSession[]) => {
  localStorage.setItem(KEY, JSON.stringify(list));
  window.dispatchEvent(new Event(CHANGED));
};

export const addPlannedSession = (queueNumber: number | null, copies: number): PlannedSession => {
  const entry: PlannedSession = {
    id: `plan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    queueNumber,
    copies: clampCopies(copies),
    createdAt: Date.now(),
  };
  write([...readPlannedSessions(), entry]);
  return entry;
};

export const updatePlannedCopies = (id: string, copies: number) =>
  write(readPlannedSessions().map((entry) => (entry.id === id ? { ...entry, copies: clampCopies(copies) } : entry)));

export const removePlannedSession = (id: string) => write(readPlannedSessions().filter((entry) => entry.id !== id));

/**
 * A session is starting: take (and remove) its planned entry. A numbered guest
 * gets the entry for that number; a walk-in the oldest one with no number.
 */
export const takePlannedSession = (queueNumber: number | null): PlannedSession | null => {
  const list = readPlannedSessions();
  const found = list
    .filter((entry) => (queueNumber === null ? entry.queueNumber === null : entry.queueNumber === queueNumber))
    .sort((a, b) => a.createdAt - b.createdAt)[0];
  if (!found) return null;
  write(list.filter((entry) => entry.id !== found.id));
  return found;
};

export const usePlannedSessions = (): PlannedSession[] => {
  const [list, setList] = useState<PlannedSession[]>(readPlannedSessions);
  useEffect(() => {
    const refresh = () => setList(readPlannedSessions());
    window.addEventListener(CHANGED, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(CHANGED, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);
  return list;
};

const EXTRA_PRINTS_KEY = 'pb-extra-prints';
const readExtraPrints = (): [token: string, extra: number][] => {
  try {
    const list = JSON.parse(localStorage.getItem(EXTRA_PRINTS_KEY) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};
/** Extra copies paid with a voucher, for sessions the guest arranges later on their phone. */
export const rememberExtraPrints = (token: string, extra: number): void => {
  try {
    localStorage.setItem(EXTRA_PRINTS_KEY, JSON.stringify([...readExtraPrints().filter(([t]) => t !== token), [token, extra]].slice(-200)));
  } catch {
    // Non-fatal: the job then gets the usual number of copies.
  }
};
export const extraPrintsOf = (token: string): number => readExtraPrints().find(([t]) => t === token)?.[1] ?? 0;
