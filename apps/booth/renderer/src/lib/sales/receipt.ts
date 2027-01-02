import { METHOD_LABEL, type Sale } from './data';
import { dayAndClock, rupiah, voucherCode } from './format';
import { itemRows } from './items';
import { voucherTitle } from './report';
import { voucherQr } from './vouchers';

const safe = (text: string) =>
  text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const STYLE = `
  @page { margin: 3mm; }
  body { max-width: 72mm; margin: 0 auto; font: 500 12px/1.4 system-ui, sans-serif; color: #000; text-align: center; }
  h1 { margin: 0; font-size: 20px; } p { margin: 0; }
  table { width: 100%; margin: 8px 0; border-collapse: collapse; } td { padding: 2px 0; text-align: left; vertical-align: top; }
  td:last-child { text-align: right; white-space: nowrap; padding-left: 6px; } .sub td:first-child { padding-left: 10px; }
  .sum td { border-top: 1px dashed #000; padding-top: 5px; font-weight: 800; }
  section { padding: 8px 0; border-top: 1px dashed #000; break-inside: avoid; }
  img { display: block; width: 46mm; max-width: 100%; margin: 0 auto; } strong { font-size: 20px; letter-spacing: 0.05em; }`;

/** The receipt of the POS, with the vouchers that can still be used. */
const receiptHtml = async (sale: Sale, eventName: string) => {
  const row = (label: string, amount: number, kind = '') => `<tr class="${kind}"><td>${safe(label)}</td><td>${rupiah(amount)}</td></tr>`;
  const vouchers = await Promise.all(
    sale.vouchers.map(async (v, i) =>
      v.revoked_at || v.redeemed_at
        ? ''
        : `<section><b>${voucherTitle(i, sale.vouchers.length)}</b>${v.extra_prints ? `<p>Termasuk ${v.extra_prints} cetak ekstra</p>` : ''}
          <img src="${await voucherQr(v.code)}" alt=""><strong>${safe(voucherCode(v.code))}</strong><p>Scan QR ini di kamera booth untuk mulai</p></section>`,
    ),
  );
  return `<!doctype html><title>Struk Kelana</title><style>${STYLE}</style><h1>Kelana</h1>
    <p>${safe(eventName)}<br>${dayAndClock(sale.created_at)}, ${safe(sale.cashier_name)}</p>
    <table>${itemRows(sale.pos_sale_items, sale.vouchers).map((i) => row(`${i.addon ? '+ ' : ''}${i.text}`, i.total, i.addon ? 'sub' : '')).join('')}
    ${row(`Total (${METHOD_LABEL[sale.method]})`, sale.total, 'sum')}
    ${sale.cash_received === null ? '' : row('Diterima', sale.cash_received) + row('Kembalian', sale.cash_received - sale.total)}</table>
    ${vouchers.join('')}<p>Terima kasih!</p>`;
};

/** Printed from a page of its own, so the dashboard's print styles do not touch it. */
export const printReceipt = async (sale: Sale, eventName: string) => {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
  frame.srcdoc = await receiptHtml(sale, eventName);
  frame.onload = () => {
    const page = frame.contentWindow!;
    page.addEventListener('afterprint', () => window.setTimeout(() => frame.remove(), 500), { once: true });
    page.print();
  };
  document.body.append(frame);
};
