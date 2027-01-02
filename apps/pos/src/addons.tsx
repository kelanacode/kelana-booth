import type { Category } from './lib/data';
import { rupiah } from './lib/format';

/**
 * A cart counts products by id. Extra prints belong to one photo session, so
 * they are kept under "<session product>:<which one>:<print product>".
 */
export type Cart = Record<string, number>;
interface Item {
  id: string;
  name: string;
  category: Category;
  price: number;
}
/** Same limit as the database and the printer queue. */
export const MAX_PRINTS = 9;

const unitsOf = (products: Item[], cart: Cart) =>
  products.filter((p) => p.category === 'sesi').flatMap((p) => Array.from({ length: cart[p.id] ?? 0 }, (_, n) => `${p.id}:${n}`));

/** What is in the cart. Prints carry their number for session 1, 2, ... */
export const cartLines = <P extends Item>(products: P[], cart: Cart): (P & { qty: number; prints?: number[] })[] => {
  const units = unitsOf(products, cart);
  return products
    .map((p) => {
      if (p.category !== 'cetak') return { ...p, qty: cart[p.id] ?? 0 };
      const prints = units.map((unit) => cart[`${unit}:${p.id}`] ?? 0);
      return { ...p, prints, qty: prints.reduce((sum, n) => sum + n, 0) };
    })
    .filter((line) => line.qty > 0);
};
export const toItems = (lines: { id: string; qty: number; prints?: number[] }[]) =>
  lines.map(({ id, qty, prints }) => ({ product_id: id, qty, ...(prints ? { prints } : {}) }));

/** Sets a number. Taking a session away takes its extra prints along. */
export const setQty = (cart: Cart, key: string, qty: number): Cart =>
  Object.fromEntries(
    Object.entries({ ...cart, [key]: qty }).filter(([k, n]) => {
      const [session, which] = k.split(':');
      return n > 0 && !(which !== undefined && session === key && Number(which) >= qty);
    }),
  );

export const Stepper = ({ name, qty, max = 99, onChange }: { name: string; qty: number; max?: number; onChange: (qty: number) => void }) => (
  <div className="stepper">
    <button type="button" aria-label={`Kurangi ${name}`} disabled={qty <= 0} onClick={() => onChange(qty - 1)}>−</button>
    <b aria-live="polite">{qty}</b>
    <button type="button" aria-label={`Tambah ${name}`} disabled={qty >= max} onClick={() => onChange(qty + 1)}>+</button>
  </div>
);

/** The extra prints of every session of one product, each with its own number. */
export const SessionAddons = ({ session, products, cart, onChange }: { session: Item; products: Item[]; cart: Cart; onChange: (cart: Cart) => void }) => {
  const prints = products.filter((p) => p.category === 'cetak');
  const units = unitsOf(products, cart);
  if (!prints.length) return null;
  return (
    <div className="addons">
      {units.filter((unit) => unit.startsWith(`${session.id}:`)).map((unit) => {
        const used = prints.reduce((sum, p) => sum + (cart[`${unit}:${p.id}`] ?? 0), 0);
        const where = units.length > 1 ? `Sesi ke-${units.indexOf(unit) + 1}` : '';
        return prints.map((p) => {
          const key = `${unit}:${p.id}`;
          const qty = cart[key] ?? 0;
          return (
            <div className="row-between" key={key}>
              <span>{where && <b>{where}: </b>}{p.name}<small>+{rupiah(p.price)}</small></span>
              <Stepper name={`${p.name} ${where}`.trim()} qty={qty} max={qty + MAX_PRINTS - used} onChange={(next) => onChange(setQty(cart, key, next))} />
            </div>
          );
        });
      })}
    </div>
  );
};
