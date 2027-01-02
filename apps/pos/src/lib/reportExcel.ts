import writeExcel from 'write-excel-file/browser';
import { METHOD_LABEL } from './data';
import { clock, day, dayAndClock, voucherCode } from './format';
import { C, fileName, itemsText, LOGO_RATIO, logoPicture, productLabel, summarize, type ReportInput } from './report';
import { voucherFor } from './voucher';

type Value = string | number | null;
const MONEY = '"Rp"#,##0;[Red]-"Rp"#,##0;"Rp"0';
const font = { fontFamily: 'Calibri', fontSize: 11, textColor: C.ink, alignVertical: 'center' as const };
const edge = { bottomBorderColor: C.line, bottomBorderStyle: 'thin' as const };
const typed = (value: Value, money: boolean) =>
  typeof value === 'number' ? { value, type: Number, format: money ? MONEY : '#,##0', align: 'right' as const } : { value: value ?? '', type: String, align: 'left' as const };

interface Table {
  name: string;
  head: string[];
  money: number[];
  body: Value[][];
  /** Colour for the text of a row, e.g. red for a cancelled sale. */
  color?: (row: Value[]) => string | undefined;
}
/** A table that starts in the first row, so it can be filtered and calculated with. */
const WIDEST = 36;
const tableSheet = ({ name, head, money, body, color }: Table) => ({
  sheet: name,
  showGridLines: false,
  stickyRowsCount: 1,
  ...(body.length ? { autoFilter: { from: { row: 1, column: 1 }, to: { row: body.length + 1, column: head.length } } } : {}),
  ...(head.length > 4 ? { orientation: 'landscape' as const } : {}),
  columns: head.map((title, i) => ({ width: Math.min(WIDEST, Math.max(title.length + 5, ...body.map((row) => String(row[i] ?? '').length + (money.includes(i) ? 7 : 3)))) })),
  data: [
    head.map((value, i) => ({
      ...font, value, type: String, height: 28, fontWeight: 'bold' as const, textColor: C.white, backgroundColor: C.blue, indent: 1,
      align: typeof body[0]?.[i] === 'number' ? ('right' as const) : ('left' as const), bottomBorderColor: C.gold, bottomBorderStyle: 'thick' as const,
    })),
    ...(body.length ? body : [['Belum ada data', ...head.slice(1).map(() => null)]]).map((row, n) =>
      row.map((value, i) => ({
        ...font, ...edge, ...typed(value, money.includes(i)), indent: 1, wrap: true,
        height: 21 + 15 * (Math.max(1, ...row.map((v) => Math.ceil(String(v ?? '').length / (WIDEST + 4)))) - 1),
        ...(n % 2 ? { backgroundColor: '#FBF8F1' } : {}), textColor: color?.(row) ?? C.ink,
      })),
    ),
  ],
});

const LOGO_HEIGHT = 46;

export const buildExcel = async (input: ReportInput) => {
  const { eventName, period, sales: all, closings, drawer } = input;
  const s = summarize(all);
  const rows = [...all].reverse();
  const logo = await logoPicture(900);

  const band = (value: string, height: number, style: object = {}) => [
    { ...font, value: '', type: String, height, backgroundColor: C.blue },
    { ...font, value, type: String, columnSpan: 2, backgroundColor: C.blue, textColor: C.white, wrap: true, ...style },
    null,
    { ...font, value: '', type: String, backgroundColor: C.blue },
  ];
  const line = (label: string, value: Value, money = false, style: object = {}) => [
    null,
    { ...font, ...edge, value: label, type: String, height: 24, textColor: C.muted, ...style },
    { ...font, ...edge, ...typed(value, money), align: 'right' as const, fontWeight: 'bold' as const, ...style },
    null,
  ];
  const heading = (value: string) => [null, { ...font, value, type: String, height: 34, fontSize: 14, fontWeight: 'bold' as const, textColor: C.blue, alignVertical: 'bottom' as const }, null, null];
  const summary = {
    sheet: 'Ringkasan',
    showGridLines: false,
    columns: [{ width: 3 }, { width: 38 }, { width: 30 }, { width: 3 }],
    images: [{ content: logo, contentType: 'image/png', width: Math.round(LOGO_HEIGHT * LOGO_RATIO), height: LOGO_HEIGHT, dpi: 96, anchor: { row: 1, column: 2 }, offsetY: 14, title: 'Kelana' }],
    data: [
      band('', 58),
      // About 40 letters fit in one line of the event's name.
      band(eventName, 26 * Math.max(1, Math.ceil(eventName.length / 40)), { fontSize: 18, fontWeight: 'bold' }),
      band(`Laporan penjualan. ${period}`, 28, { textColor: '#D5E1EB', alignVertical: 'top' }),
      Array.from({ length: 4 }, () => ({ value: '', type: String, height: 5, backgroundColor: C.gold })),
      [null, { ...font, value: 'Omzet', type: String, height: 30, textColor: C.muted, alignVertical: 'bottom' as const }, null, null],
      [null, { ...font, value: s.total, type: Number, format: MONEY, height: 42, columnSpan: 2, fontSize: 28, fontWeight: 'bold' as const, textColor: C.blue, align: 'left' as const }, null, null],
      line('Tunai', s.cash, true),
      line('QRIS', s.qris, true),
      line('Uang di laci sekarang', drawer, true),
      heading('Transaksi dan voucher'),
      line('Transaksi', s.sales.length),
      line('Transaksi dibatalkan', all.length - s.sales.length),
      line('Voucher dibuat', s.voucherCount),
      line('Voucher dipakai', s.voucherUsed),
      [null, { ...font, value: `Dibuat ${new Date().toLocaleDateString('id-ID', { dateStyle: 'long' })}, ${clock(new Date().toISOString())}`, type: String, height: 30, columnSpan: 2, fontSize: 9, textColor: C.muted, alignVertical: 'bottom' as const }, null, null],
    ],
  };
  const tables: Table[] = [
    { name: 'Produk', head: ['Produk', 'Terjual', 'Omzet'], money: [2], body: s.products.map((p) => [productLabel(p), p.qty, p.total]) },
    {
      name: 'Transaksi',
      head: ['Tanggal', 'Jam', 'Isi', 'Bayar', 'Total', 'Kasir', 'Status'],
      money: [4],
      body: rows.map((r) => [day(r.created_at), clock(r.created_at), itemsText(r), METHOD_LABEL[r.method], r.total, r.cashier_name, r.voided_at ? `Batal: ${r.void_reason}` : 'Lunas']),
      color: (row) => (row[6] === 'Lunas' ? undefined : C.danger),
    },
    {
      name: 'Voucher',
      head: ['Kode', 'Berlaku untuk', 'Dibuat', 'Status'],
      money: [],
      body: rows.flatMap((r) => r.vouchers.map((v) => [voucherCode(v.code), voucherFor(v), dayAndClock(r.created_at), v.redeemed_at ? `Dipakai ${dayAndClock(v.redeemed_at)}` : v.revoked_at ? 'Dibatalkan' : 'Belum dipakai'])),
      color: (row) => (row[3] === 'Dibatalkan' ? C.danger : undefined),
    },
    {
      name: 'Tutup kasir',
      head: ['Waktu', 'Kasir', 'Seharusnya', 'Dihitung', 'Selisih', 'Modal berikutnya', 'Catatan'],
      money: [2, 3, 4, 5],
      body: closings.filter((c) => c.kind === 'tutup').map((c) => [dayAndClock(c.created_at), c.cashier_name, c.expected, c.counted, c.counted - c.expected, c.next_float, c.note]),
    },
  ];
  return writeExcel([summary, ...tables.map(tableSheet)]);
};

export const downloadExcel = async (input: ReportInput) => (await buildExcel(input)).toFile(fileName(input, '.xlsx'));
