import { useEffect } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { requireSupabase } from './supabase';
import { currentBoothEventId } from './boothEvent';
import { useSessionStore } from '../store/sessionStore';

/**
 * "Mulai di booth": staff scan a guest's voucher in the POS (tab Scan) and this
 * booth starts the session. Off until an admin pairs the booth with a one-time
 * code (Booth Setup -> Remote). See the 20270112000000_start_at_booth migration.
 */
interface StaffStart {
  /** Secret this booth identifies itself with; null = not paired. */
  key: string | null;
  name: string;
  /** A session from the POS is being prepared: nothing else may start one. */
  starting: boolean;
}
export const useStaffStart = create<StaffStart>()(
  persist((): StaffStart => ({ key: null, name: '', starting: false }), {
    name: 'photo-booth.staff-start',
    partialize: ({ key, name }) => ({ key, name }),
  }),
);

/** True while the unlock screen checks a voucher itself. */
export const voucherGate = { busy: false };

const IDLE_MS = 2_000;
const BUSY_MS = 5_000;
const TIMEOUT_MS = 5_000;
const TAKE_TRIES = 4;

const call = async <T>(name: string, args: Record<string, unknown>): Promise<T | null> => {
  const cut = new AbortController();
  const timer = window.setTimeout(() => cut.abort(), TIMEOUT_MS);
  try {
    const { data, error } = await requireSupabase().rpc(name, args).abortSignal(cut.signal);
    return error ? null : (data as T);
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
};

/** Null = no connection, false = wrong or expired code. */
export const pairBooth = async (code: string): Promise<boolean | null> => {
  const reply = await call<{ ok: boolean; key?: string; name?: string }>('booth_pair', { p_code: code });
  if (!reply) return null;
  if (!reply.ok || !reply.key) return false;
  useStaffStart.setState({ key: reply.key, name: reply.name ?? '' });
  return true;
};
export const unpairBooth = () => useStaffStart.setState({ key: null, name: '' });

const isIdle = () => {
  const { currentScreen, manualPool } = useSessionStore.getState();
  return !voucherGate.busy && manualPool === null && (currentScreen === 'CONTEXT_BUMPER' || currentScreen === 'UNLOCK');
};

let doneCall: string | null = null;

const take = async (key: string, id: string) => {
  useStaffStart.setState({ starting: true });
  try {
    for (let i = 0; i < TAKE_TRIES; i += 1) {
      if (i) await new Promise((resolve) => window.setTimeout(resolve, 1000));
      const reply = await call<{ ok: boolean; voucher_id?: string; extra_prints?: number; frame_id?: string | null }>('booth_take', { p_key: key, p_call: id });
      if (!reply) continue;
      doneCall = id;
      if (reply.ok && reply.voucher_id) useSessionStore.getState().unlockWithVoucher(reply.voucher_id, reply.extra_prints ?? 0, reply.frame_id ?? null);
      return;
    }
    // No answer: the server offers the same call again once the connection is back.
  } finally {
    useStaffStart.setState({ starting: false });
  }
};

/** Keeps the POS informed. `onBooth` is false in Booth Setup, the admin and the guest pages. */
export const useStaffStartBridge = (onBooth: boolean) => {
  const key = useStaffStart((state) => state.key);
  useEffect(() => {
    if (!key || !onBooth) return;
    let stopped = false;
    let running = false;
    let again = false;
    let timer = 0;
    const tick = async () => {
      if (running) {
        again = true;
        return;
      }
      running = true;
      window.clearTimeout(timer);
      const reply = await call<{ ok: boolean; name?: string; call?: string | null }>('booth_hello', {
        p_key: key,
        p_event: currentBoothEventId(),
        p_idle: isIdle(),
        p_done: doneCall,
      });
      if (!stopped && reply && !reply.ok) unpairBooth(); // removed in the POS
      else if (!stopped && reply?.call && reply.call !== doneCall && isIdle()) await take(key, reply.call);
      if (!stopped && reply?.name && reply.name !== useStaffStart.getState().name) useStaffStart.setState({ name: reply.name });
      running = false;
      if (stopped) return;
      timer = window.setTimeout(() => void tick(), again ? 0 : isIdle() ? IDLE_MS : BUSY_MS);
      again = false;
    };
    void tick();
    // Tell the POS at once when a session starts or ends.
    const unsubscribe = useSessionStore.subscribe((state, before) => {
      if (state.currentScreen !== before.currentScreen) void tick();
    });
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, [key, onBooth]);
};
