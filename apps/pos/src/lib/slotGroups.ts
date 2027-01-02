import type { Slot } from './preorder';

/** Hour of the day in Jakarta. */
const hourOf = (at: string) => (new Date(at).getUTCHours() + 7) % 24;
const partOfDay = (at: string) => {
  const hour = hourOf(at);
  return hour < 11 ? 'Pagi' : hour < 15 ? 'Siang' : hour < 18 ? 'Sore' : 'Malam';
};

export interface SlotGroup {
  name: string;
  slots: Slot[];
  left: number;
}
/** More times than this are too many to read at once, named or not. */
const MANY = 6;

/**
 * The sessions of one day ("Sesi Pagi") with the times in each. Null when there is
 * nothing to choose in two steps: few times, or one time per session.
 */
export const groupSlots = (slots: Slot[]): SlotGroup[] | null => {
  const names = slots.map((s) => s.name).filter(Boolean);
  if (slots.length <= MANY && new Set(names).size === names.length) return null;
  const groups = new Map<string, Slot[]>();
  for (const slot of slots) {
    const name = slot.name || partOfDay(slot.at);
    groups.set(name, [...(groups.get(name) ?? []), slot]);
  }
  return [...groups].map(([name, list]) => ({ name, slots: list, left: list.reduce((n, s) => n + s.left, 0) }));
};
