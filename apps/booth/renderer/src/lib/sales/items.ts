// Same as apps/pos/src/lib/items.ts: both apps must describe a sale in the same words.
import type { Category } from './data';
import { itemQty } from './format';

interface Line {
  name: string;
  category: Category;
  price: number;
  qty: number;
  /** Extra prints for session 1, 2, ... */
  prints?: number[] | null;
}
export interface ItemRow {
  text: string;
  total: number;
  /** An add-on, shown under the session it belongs to. */
  addon: boolean;
}

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);

/** Sold items as a list with every add-on right below its session. */
export const itemRows = (items: Line[], vouchers: { extra_prints?: number }[] = []): ItemRow[] => {
  const sessions = items.filter((i) => i.category === 'sesi');
  const addons = items.filter((i) => i.category === 'cetak');
  const count = sum(sessions.map((s) => s.qty));
  const splitOf = (addon: Line) => {
    if (addon.prints?.length === count) return addon.prints;
    if (count === 1) return [addon.qty];
    // A sale keeps the split on its vouchers, all add-ons together.
    const split = vouchers.map((v) => v.extra_prints ?? 0);
    return addons.length === 1 && split.length === count && sum(split) === addon.qty ? split : null;
  };
  let first = 0;
  const rows = sessions.flatMap((session) => {
    const from = first;
    first += session.qty;
    return [
      { text: itemQty(session), total: session.price * session.qty, addon: false },
      ...Array.from({ length: session.qty }, (_, n) => from + n).flatMap((n) =>
        addons.flatMap((addon) => {
          const qty = splitOf(addon)?.[n];
          return qty ? [{ text: `${itemQty({ ...addon, qty })}${count > 1 ? `, sesi ke-${n + 1}` : ''}`, total: addon.price * qty, addon: true }] : [];
        }),
      ),
    ];
  });
  // Sold before add-ons were tied to a session.
  const loose = addons.filter((addon) => !splitOf(addon)).map((addon) => ({ text: itemQty(addon), total: addon.price * addon.qty, addon: true }));
  const others = items.filter((i) => i.category !== 'sesi' && i.category !== 'cetak').map((i) => ({ text: itemQty(i), total: i.price * i.qty, addon: false }));
  return [...rows, ...loose, ...others];
};

/** The same on one line: "Sesi foto ×2 (+ Cetak ekstra ×3), Gantungan kunci ×1". */
export const itemsLine = (items: Line[]) => {
  const of = (category: Category) => items.filter((i) => i.category === category).map(itemQty).join(', ');
  const addons = of('cetak');
  const others = items.filter((i) => i.category !== 'sesi' && i.category !== 'cetak').map(itemQty);
  return [[of('sesi'), addons && `(+ ${addons})`].filter(Boolean).join(' '), ...others].filter(Boolean).join(', ');
};
