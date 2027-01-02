import { PosError, supabase, fail } from './data';

export interface Booth {
  id: string;
  name: string;
  /** Running the event asked about. */
  here: boolean;
  event: string | null;
  state: 'ready' | 'busy' | 'offline' | 'unpaired';
}
const rpc = async <T>(name: string, args: Record<string, unknown>) => {
  const { data, error, status } = await supabase.rpc(name, args);
  if (error) fail(error, status);
  return data as T;
};
export const loadBooths = (event: string) => rpc<Booth[]>('pos_booths', { p_event: event });
export const addBooth = async (name: string) => (await rpc<{ code: string }>('pos_add_booth', { p_name: name })).code;
export const removeBooth = (id: string) => rpc<null>('pos_remove_booth', { p_booth: id });

export type CallEnd = { state: 'started' | 'missed' | 'unsure' } | { state: 'refused'; reason: string };
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** Asks a booth to start, and waits for what the server says came of it. */
export const startAtBooth = async (booth: string, event: string, code: string): Promise<CallEnd> => {
  const call = await rpc<string>('pos_start_at_booth', { p_booth: booth, p_event: event, p_code: code }).catch((e: unknown) => {
    // The booth may have been called all the same.
    if (e instanceof PosError && e.offline) return null;
    throw e;
  });
  if (!call) return { state: 'unsure' };
  const until = Date.now() + 25_000;
  while (Date.now() < until) {
    await wait(900);
    const now = await rpc<CallEnd | { state: 'waiting' }>('pos_booth_call', { p_booth: booth, p_call: call }).catch(() => null);
    if (now && now.state !== 'waiting') return now;
  }
  return { state: 'unsure' };
};
