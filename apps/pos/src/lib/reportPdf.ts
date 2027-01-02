import { jsPDF } from 'jspdf';
import autoTable, { type CellDef, type Styles, type UserOptions } from 'jspdf-autotable';
import boldUrl from '../assets/jakarta-bold.ttf?url';
import mediumUrl from '../assets/jakarta-medium.ttf?url';
import { METHOD_LABEL } from './data';
import { clock, dayAndClock, digits, rupiah, voucherCode } from './format';
import { C, fileName, itemsText, LOGO_RATIO, logoPicture, productLabel, summarize, type ReportInput } from './report';
import { voucherFor } from './voucher';

// A4 in millimetres.
const W = 210;
const H = 297;
const M = 14;
const INNER = W - 2 * M;
const FONT = 'Jakarta';

const dataUrl = (blob: Blob) =>
  new Promise<string>((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result as string);
    reader.onerror = () => fail(reader.error);
    reader.readAsDataURL(blob);
  });
const load = async (url: string) => dataUrl(await (await fetch(url)).blob());

export const buildPdf = async (input: ReportInput): Promise<jsPDF> => {
  const { eventName, period, sales: all, closings, drawer } = input;
  const s = summarize(all);
  const voided = all.length - s.sales.length;
  const [medium, bold, logo] = await Promise.all([load(mediumUrl), load(boldUrl), logoPicture(900).then(dataUrl)]);
  const pdf = new jsPDF({ compress: true });
  for (const [file, style] of [[medium, 'normal'], [bold, 'bold']]) {
    pdf.addFileToVFS(`${style}.ttf`, file.slice(file.indexOf(',') + 1));
    pdf.addFont(`${style}.ttf`, FONT, style);
  }
  pdf.setProperties({ title: `Laporan penjualan ${eventName}`, author: 'Kelana Photobooth' });

  const text = (value: string | string[], x: number, y: number, size: number, color: string, style: 'normal' | 'bold' = 'normal', align: 'left' | 'right' | 'center' = 'left') =>
    pdf.setFont(FONT, style).setFontSize(size).setTextColor(color).text(value, x, y, { align });
  const box = (x: number, y: number, w: number, h: number, color: string, r = 0) => pdf.setFillColor(color).roundedRect(x, y, w, h, r, r, 'F');
  /** One line, shortened with dots when it does not fit. Needs the font set first. */
  const fit = (value: string, width: number) => {
    if (pdf.getTextWidth(value) <= width) return value;
    let short = value;
    while (short && pdf.getTextWidth(`${short}…`) > width) short = short.slice(0, -1);
    return `${short.trimEnd()}…`;
  };

  // Cover band
  pdf.setFont(FONT, 'bold').setFontSize(21);
  const lines = pdf.splitTextToSize(eventName, INNER) as string[];
  const title = lines.length > 3 ? [...lines.slice(0, 2), fit(lines.slice(2).join(' '), INNER)] : lines;
  const band = 41 + title.length * 9;
  box(0, 0, W, band, C.blue);
  box(0, band, W, 1.6, C.gold);
  pdf.addImage(logo, 'PNG', M - 1, 10, 13 * LOGO_RATIO, 13);
  text('Laporan penjualan', W - M, 15.5, 11, C.white, 'bold', 'right');
  text(`Dibuat ${new Date().toLocaleDateString('id-ID', { dateStyle: 'long' })}, ${clock(new Date().toISOString())}`, W - M, 21, 9, '#D5E1EB', 'normal', 'right');
  text(title, M, 36, 21, C.white, 'bold');
  text(period, M, band - 6.5, 10.5, '#D5E1EB');

  // Turnover
  let y = band + 15;
  text('Omzet', M, y, 11, C.muted);
  text(rupiah(s.total), M, y + 12, 32, C.blue, 'bold');
  text(`${digits(s.sales.length)} transaksi`, W - M, y + 6, 13, C.ink, 'bold', 'right');
  text(voided ? `${digits(voided)} dibatalkan, tidak dihitung` : 'Tidak ada yang dibatalkan', W - M, y + 12, 9.5, voided ? C.danger : C.muted, 'normal', 'right');
  y += 19;
  const cashWidth = s.total ? (INNER * s.cash) / s.total : 0;
  box(M, y, INNER, 5, s.total ? C.mid : C.line);
  if (cashWidth) box(M, y, cashWidth, 5, C.gold);
  y += 11.5;
  const share = (n: number) => (s.total ? ` (${Math.round((n / s.total) * 100)}%)` : '');
  box(M, y - 2.8, 3.2, 3.2, C.gold, 0.8);
  text(`Tunai${share(s.cash)}`, M + 5, y, 10, C.muted);
  text(rupiah(s.cash), M, y + 6.5, 14, C.ink, 'bold');
  text(`QRIS${share(s.qris)}`, W - M, y, 10, C.muted, 'normal', 'right');
  box(W - M - pdf.getTextWidth(`QRIS${share(s.qris)}`) - 5, y - 2.8, 3.2, 3.2, C.mid, 0.8);
  text(rupiah(s.qris), W - M, y + 6.5, 14, C.ink, 'bold', 'right');

  y += 14;
  const facts = [
    ['Uang di laci sekarang', rupiah(drawer)],
    ['Voucher dipakai', `${digits(s.voucherUsed)} dari ${digits(s.voucherCount)}`],
    ['Rata-rata per transaksi', rupiah(s.sales.length ? s.total / s.sales.length : 0)],
  ];
  const factWidth = (INNER - 8) / 3;
  facts.forEach(([label, value], i) => {
    const x = M + i * (factWidth + 4);
    box(x, y, factWidth, 19, C.cream, 3);
    text(label, x + 5, y + 7, 9, C.muted);
    text(value, x + 5, y + 14.2, 14, C.blue, 'bold');
  });
  y += 19;

  const section = (name: string, options: UserOptions) => {
    y += 13;
    // A heading never stays behind alone at the foot of a page.
    if (y > H - 50) {
      pdf.addPage();
      y = 28;
    }
    text(name, M, y, 14, C.blue, 'bold');
    autoTable(pdf, {
      startY: y + 3.5,
      theme: 'plain',
      margin: { left: M, right: M, top: 24, bottom: 20 },
      rowPageBreak: 'avoid',
      showFoot: 'lastPage',
      styles: { font: FONT, fontStyle: 'normal', fontSize: 9, textColor: C.ink, cellPadding: { vertical: 2.1, horizontal: 2.5 }, valign: 'middle' },
      headStyles: { fontStyle: 'bold', fontSize: 8.5, fillColor: C.blue, textColor: C.white },
      footStyles: { fontStyle: 'bold', fontSize: 10, fillColor: C.soft, textColor: C.blue },
      bodyStyles: { lineColor: C.line, lineWidth: { bottom: 0.2 } },
      ...options,
    });
    y = (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  };
  const right = (content: string, styles: Partial<Styles> = {}): CellDef => ({ content, styles: { halign: 'right', ...styles } });

  if (s.products.length) {
    const most = Math.max(...s.products.map((p) => p.qty));
    section('Produk terjual', {
      head: [['Produk', '', right('Terjual'), right('Omzet')]],
      body: s.products.map((p) => [{ content: productLabel(p), styles: p.category === 'cetak' ? { cellPadding: { vertical: 2.1, left: 7, right: 2.5 } } : { fontStyle: 'bold' } }, '', right(digits(p.qty)), right(rupiah(p.total))]),
      foot: [['Total', '', right(digits(s.products.reduce((n, p) => n + p.qty, 0))), right(rupiah(s.total))]],
      columnStyles: { 1: { cellWidth: 56 }, 2: { cellWidth: 20 }, 3: { cellWidth: 34 } },
      didDrawCell: ({ section: part, column, row, cell }) => {
        if (part !== 'body' || column.index !== 1) return;
        const full = cell.width - 6;
        box(cell.x + 3, cell.y + cell.height / 2 - 1.5, full, 3, C.cream, 1.5);
        box(cell.x + 3, cell.y + cell.height / 2 - 1.5, Math.max(3, (full * s.products[row.index].qty) / most), 3, C.mid, 1.5);
      },
    });
  }
  const rows = [...all].reverse();
  if (rows.length) {
    section('Transaksi', {
      head: [['Waktu', 'Isi', 'Bayar', 'Kasir', right('Total')]],
      body: rows.map((r) => {
        const gone: Partial<Styles> = r.voided_at ? { textColor: C.danger } : {};
        return [
          dayAndClock(r.created_at),
          { content: itemsText(r) + (r.voided_at ? `\nDibatalkan: ${r.void_reason}` : ''), styles: gone },
          METHOD_LABEL[r.method],
          r.cashier_name,
          right(r.voided_at ? 'Batal' : rupiah(r.total), { fontStyle: 'bold', ...gone }),
        ];
      }),
      foot: [[{ content: voided ? 'Total, tanpa yang dibatalkan' : 'Total', colSpan: 4 }, right(rupiah(s.total))]],
      columnStyles: { 0: { cellWidth: 29 }, 2: { cellWidth: 17 }, 3: { cellWidth: 32 }, 4: { cellWidth: 30 } },
    });
  }
  const vouchers = rows.flatMap((r) => r.vouchers.map((v) => ({ ...v, made: r.created_at })));
  if (vouchers.length) {
    section('Voucher booth', {
      head: [['Kode', 'Berlaku untuk', 'Dibuat', 'Status']],
      body: vouchers.map((v) => [
        { content: voucherCode(v.code), styles: { fontStyle: 'bold' } },
        voucherFor(v),
        dayAndClock(v.made),
        v.redeemed_at
          ? { content: `Dipakai ${dayAndClock(v.redeemed_at)}`, styles: { textColor: C.blue, fontStyle: 'bold' } }
          : v.revoked_at
            ? { content: 'Dibatalkan', styles: { textColor: C.danger } }
            : { content: 'Belum dipakai', styles: { textColor: C.muted } },
      ]),
    });
  }
  const closed = closings.filter((c) => c.kind === 'tutup');
  if (closed.length) {
    section('Tutup kasir', {
      head: [['Waktu', 'Kasir', right('Seharusnya'), right('Dihitung'), right('Selisih'), right('Modal berikutnya'), 'Catatan']],
      body: closed.map((c) => {
        const diff = c.counted - c.expected;
        return [dayAndClock(c.created_at), c.cashier_name, right(rupiah(c.expected)), right(rupiah(c.counted)),
          right(diff ? rupiah(diff) : 'Pas', { fontStyle: 'bold', textColor: diff < 0 ? C.danger : C.blue }), right(rupiah(c.next_float)), c.note];
      }),
      columnStyles: { 0: { cellWidth: 29 }, 6: { cellWidth: 34 } },
    });
  }

  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    if (page > 1) {
      box(0, 0, W, 14, C.blue);
      box(0, 14, W, 0.8, C.gold);
      pdf.addImage(logo, 'PNG', M - 0.5, 3.4, 7.2 * LOGO_RATIO, 7.2);
      pdf.setFont(FONT, 'normal').setFontSize(9);
      text(fit(eventName, 125), W - M, 8.6, 9, C.white, 'normal', 'right');
    }
    pdf.setDrawColor(C.line).setLineWidth(0.2).line(M, H - 13, W - M, H - 13);
    text('Kelana Photobooth', M, H - 8, 8.5, C.muted);
    text(`Halaman ${page} dari ${pages}`, W - M, H - 8, 8.5, C.muted, 'normal', 'right');
  }
  return pdf;
};

export const downloadPdf = async (input: ReportInput) => {
  (await buildPdf(input)).save(fileName(input, '.pdf'));
};
