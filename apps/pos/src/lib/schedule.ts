import type { PoTime } from './preorder';

export interface Pattern {
  /** Guests pick this first, then a time in it. */
  name: string;
  start: string;
  end: string;
  /** Minutes one photo session takes. */
  length: number;
  /** Pre-orders in a row, then this many turns for guests at the counter. */
  po: number;
  walkIn: number;
}
const LIMIT = 150; // Same as po_times_ok in the database.
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const clock = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;

/**
 * Times to order between two hours. Pre-orders in a row are one time with that many
 * places, so an order can hold neighbouring sessions: 2 + 1 turns of 5 minutes from
 * 15:00 gives 15:00-15:10 and 15:15-15:25, and leaves 15:10 and 15:25 for walk-in.
 */
export const makeTimes = ({ name, start, end, length, po, walkIn }: Pattern) => {
  const times: PoTime[] = [];
  const from = start ? minutes(start) : 0;
  const until = end ? minutes(end) : 0;
  if (!start || !end || until <= from || !(length >= 1) || !(po >= 1)) return { times, po: 0, walkIn: 0 };
  const total = Math.floor((until - from) / length);
  for (let turn = 0; turn < total; turn += po + walkIn) {
    const places = Math.min(po, total - turn);
    times.push({ name: name.trim(), start: clock(from + turn * length), end: clock(from + (turn + places) * length), max: places });
  }
  const ordered = times.reduce((n, t) => n + t.max, 0);
  return { times, po: ordered, walkIn: total - ordered };
};

/** Puts made times into a list, in place of whatever overlaps their hours. */
export const mergeTimes = (old: PoTime[], pattern: Pattern) =>
  [...old.filter((t) => t.start && t.end && (t.end <= pattern.start || t.start >= pattern.end)), ...makeTimes(pattern).times].sort((a, b) => a.start.localeCompare(b.start));
export const tooMany = (times: PoTime[]) => times.length > LIMIT;
