import type { Closing, Sale } from './data';
import { METHOD_LABEL } from './data';
import { clock, day, dayAndClock, digits, rupiah, voucherCode } from './format';

export const itemsText = (sale: Sale) =>
  sale.pos_sale_items.map((i) => `${i.qty > 1 ? `${i.qty}× ` : ''}${i.name}`).join(' + ');

export const summarize = (all: Sale[]) => {
  const sales = all.filter((s) => !s.voided_at);
  const sum = (rows: Sale[]) => rows.reduce((total, s) => total + s.total, 0);
  const cash = sum(sales.filter((s) => s.method === 'tunai'));
  const total = sum(sales);
  const vouchers = sales.flatMap((s) => s.vouchers);
  const byName = new Map<string, { name: string; qty: number; total: number }>();
  for (const item of sales.flatMap((s) => s.pos_sale_items)) {
    const key = item.product_id ?? item.name;
    const row = byName.get(key) ?? { name: item.name, qty: 0, total: 0 };
    row.qty += item.qty;
    row.total += item.qty * item.price;
    byName.set(key, row);
  }
  return {
    sales,
    total,
    cash,
    qris: total - cash,
    voucherCount: vouchers.length,
    voucherUsed: vouchers.filter((v) => v.redeemed_at).length,
    products: [...byName.values()].sort((a, b) => b.qty - a.qty),
  };
};

export interface ReportInput {
  eventName: string;
  period: string;
  sales: Sale[];
  closings: Closing[];
  drawer: number;
}
type Value = string | number;

/** The same tables go into both the Excel file and the PDF. */
const tables = ({ eventName, period, sales, closings, drawer }: ReportInput) => {
  const s = summarize(sales);
  const rows = [...sales].reverse();
  return [
    {
      name: 'Ringkasan',
      head: ['Keterangan', 'Nilai'],
      money: [1],
      body: [
        ['Event', eventName],
        ['Periode', period],
        ['Omzet', s.total],
        ['Tunai', s.cash],
        ['QRIS', s.qris],
        ['Uang di laci sekarang', drawer],
        ['Transaksi', `${s.sales.length}`],
        ['Transaksi dibatalkan', `${sales.length - s.sales.length}`],
        ['Voucher dibuat', `${s.voucherCount}`],
        ['Voucher dipakai', `${s.voucherUsed}`],
      ] as Value[][],
    },
    {
      name: 'Produk',
      head: ['Produk', 'Terjual', 'Omzet'],
      money: [2],
      body: s.products.map((p) => [p.name, p.qty, p.total]) as Value[][],
    },
    {
      name: 'Transaksi',
      head: ['Tanggal', 'Jam', 'Isi', 'Bayar', 'Total', 'Kasir', 'Status'],
      money: [4],
      body: rows.map((r) => [
        day(r.created_at),
        clock(r.created_at),
        itemsText(r),
        METHOD_LABEL[r.method],
        r.total,
        r.cashier_name,
        r.voided_at ? `Batal: ${r.void_reason}` : 'Lunas',
      ]) as Value[][],
    },
    {
      name: 'Voucher',
      head: ['Kode', 'Dibuat', 'Status'],
      money: [],
      body: rows.flatMap((r) =>
        r.vouchers.map((v) => [
          voucherCode(v.code),
          dayAndClock(r.created_at),
          v.redeemed_at ? `Dipakai ${dayAndClock(v.redeemed_at)}` : v.revoked_at ? 'Dibatalkan' : 'Belum dipakai',
        ]),
      ) as Value[][],
    },
    {
      name: 'Tutup kasir',
      head: ['Waktu', 'Kasir', 'Seharusnya', 'Dihitung', 'Selisih', 'Modal berikutnya', 'Catatan'],
      money: [2, 3, 4, 5],
      body: closings
        .filter((c) => c.kind === 'tutup')
        .map((c) => [dayAndClock(c.created_at), c.cashier_name, c.expected, c.counted, c.counted - c.expected, c.next_float, c.note]) as Value[][],
    },
  ];
};

const fileName = (input: ReportInput, extension: string) =>
  `laporan-${input.eventName}-${new Date().toLocaleDateString('sv')}`.toLowerCase().replace(/[^a-z0-9]+/g, '-') + extension;

export const downloadExcel = async (input: ReportInput) => {
  const { default: writeExcel } = await import('write-excel-file/browser');
  const sheets = tables(input).map((t) => ({
    sheet: t.name,
    columns: t.head.map((_, i) => ({
      width: Math.min(50, Math.max(12, ...[t.head, ...t.body].map((row) => String(row[i]).length + 3))),
    })),
    stickyRowsCount: 1,
    data: [
      t.head.map((value) => ({ value, fontWeight: 'bold' as const, backgroundColor: '#E4EBF0' })),
      ...t.body.map((row) =>
        row.map((value, i) =>
          typeof value === 'number'
            ? { value, type: Number, format: t.money.includes(i) ? '"Rp"#,##0;-"Rp"#,##0' : '0' }
            : { value, type: String },
        ),
      ),
    ],
  }));
  await writeExcel(sheets).toFile(fileName(input, '.xlsx'));
};

export const downloadPdf = async (input: ReportInput) => {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const pdf = new jsPDF();
  pdf.setFontSize(18).setTextColor('#2E4C66').text('Laporan penjualan Kelana', 14, 18);
  let y = 24;
  for (const t of tables(input)) {
    if (!t.body.length) continue;
    if (y > 250) {
      pdf.addPage();
      y = 14;
    }
    pdf.setFontSize(12).setTextColor('#2A2C24').text(t.name, 14, y + 6);
    autoTable(pdf, {
      startY: y + 9,
      head: [t.head],
      // The built-in PDF font has no "×".
      body: t.body.map((row) =>
        row.map((v, i) => (typeof v === 'number' ? (t.money.includes(i) ? rupiah(v) : digits(v)) : v.replace(/×/g, 'x'))),
      ),
      headStyles: { fillColor: '#2E4C66' },
      columnStyles: Object.fromEntries(t.money.map((i) => [i, { halign: 'right' as const }])),
      styles: { fontSize: 9 },
      margin: { left: 14, right: 14 },
    });
    y = (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  }
  pdf.save(fileName(input, '.pdf'));
};
