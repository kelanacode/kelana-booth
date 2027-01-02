import type { Category, Closing, Sale } from './data';
import { itemsLine } from './items';

/** Tells several vouchers of one purchase apart, in the words of the cart. */
export const voucherTitle = (index: number, count: number) => (count > 1 ? `Voucher sesi ke-${index + 1}` : 'Voucher sesi foto');

export const itemsText = (sale: Sale) =>
  itemsLine(sale.pos_sale_items);

/** How a guest bought: ahead through the order page, or at the counter. */
export const originOf = (sale: Sale) => (sale.pos_orders ? 'PO' : 'Walk-in');

const ORDER: Category[] = ['sesi', 'cetak', 'merch'];
export const productLabel = (p: { name: string; category: Category }) => (p.category === 'cetak' ? `+ ${p.name}` : p.name);
export const summarize = (all: Sale[]) => {
  const sales = all.filter((s) => !s.voided_at);
  const sum = (rows: Sale[]) => rows.reduce((total, s) => total + s.total, 0);
  const cash = sum(sales.filter((s) => s.method === 'tunai'));
  const total = sum(sales);
  const vouchers = sales.flatMap((s) => s.vouchers);
  const byName = new Map<string, { name: string; qty: number; total: number; category: Category }>();
  for (const item of sales.flatMap((s) => s.pos_sale_items)) {
    const key = item.product_id ?? item.name;
    const row = byName.get(key) ?? { name: item.name, qty: 0, total: 0, category: item.category };
    row.qty += item.qty;
    row.total += item.qty * item.price;
    byName.set(key, row);
  }
  const origins = (['Walk-in', 'PO'] as const).map((name) => {
    const rows = sales.filter((s) => originOf(s) === name);
    const sessions = rows.flatMap((s) => s.pos_sale_items).filter((i) => i.category === 'sesi').reduce((n, i) => n + i.qty, 0);
    return { name, count: rows.length, sessions, total: sum(rows) };
  });
  return {
    sales,
    origins,
    total,
    cash,
    qris: total - cash,
    voucherCount: vouchers.length,
    voucherUsed: vouchers.filter((v) => v.redeemed_at).length,
    // Add-ons come right after the sessions they belong to.
    products: [...byName.values()].sort((a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category) || b.qty - a.qty),
  };
};

export interface ReportInput {
  eventName: string;
  period: string;
  sales: Sale[];
  closings: Closing[];
  drawer: number;
}
/** The Kelana colours, for the files that cannot read its style sheet. */
export const C = {
  blue: '#2E4C66', mid: '#537796', soft: '#E4EBF0', cream: '#F7F0E4', line: '#E3D8C4', gold: '#CFAD63',
  ink: '#2A2C24', muted: '#66614F', danger: '#A03A2C', olive: '#515543', white: '#FFFFFF',
};

export const fileName = (input: ReportInput, extension: string) =>
  `laporan-${input.eventName}-${new Date().toLocaleDateString('sv')}`.toLowerCase().replace(/[^a-z0-9]+/g, '-') + extension;

/** The logo with its white edge, as a picture for dark backgrounds. */
export const LOGO_RATIO = 2652 / 831;
export const logoPicture = async (width: number): Promise<Blob> => {
  const svg = (await (await fetch(`${import.meta.env.BASE_URL}brand/kelana-logo.svg`)).text())
    .replace(/<svg[^>]*>/, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-23 -33 2652 831" width="${width}" height="${Math.round(width / LOGO_RATIO)}"><g stroke="#fff" stroke-width="44" stroke-linejoin="round" paint-order="stroke">`)
    .replace('</svg>', '</g></svg>');
  const image = new Image();
  image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.round(width / LOGO_RATIO);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error('logo'))), 'image/png'));
};
