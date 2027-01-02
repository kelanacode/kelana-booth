import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { METHOD_LABEL, type Sale } from './lib/data';
import { dayAndClock, rupiah, voucherCode } from './lib/format';
import { itemRows } from './lib/items';
import { voucherQr, voucherTitle } from './lib/voucher';

/** QR pictures for the vouchers of a sale, by code. */
export const useQrs = (sale: Sale) => {
  const [qrs, setQrs] = useState<Record<string, string>>({});
  const codes = sale.vouchers.map((v) => v.code).join();
  useEffect(() => {
    let current = true;
    void Promise.all((codes ? codes.split(',') : []).map(async (code) => [code, await voucherQr(code)] as const)).then(
      (rows) => current && setQrs(Object.fromEntries(rows)),
    );
    return () => {
      current = false;
    };
  }, [codes]);
  return qrs;
};

/** Only visible on paper. Fits a 58 mm or wider receipt printer. */
export const Receipt = ({ sale, eventName, qrs }: { sale: Sale; eventName: string; qrs: Record<string, string> }) =>
  createPortal(
    <div className="receipt" aria-hidden="true">
      <h1>Kelana</h1>
      <p>{eventName}<br />{dayAndClock(sale.created_at)} · {sale.cashier_name}</p>
      <table>
        <tbody>
          {itemRows(sale.pos_sale_items, sale.vouchers).map((i, n) => (
            <tr key={n} className={i.addon ? 'sub' : ''}><td>{i.addon && '+ '}{i.text}</td><td>{rupiah(i.total)}</td></tr>
          ))}
          <tr className="sum"><td>Total ({METHOD_LABEL[sale.method]})</td><td>{rupiah(sale.total)}</td></tr>
          {sale.cash_received !== null && (
            <>
              <tr><td>Diterima</td><td>{rupiah(sale.cash_received)}</td></tr>
              <tr><td>Kembalian</td><td>{rupiah(sale.cash_received - sale.total)}</td></tr>
            </>
          )}
        </tbody>
      </table>
      {sale.vouchers.map((v, i) => !v.revoked_at && !v.redeemed_at && (
        <section key={v.code}>
          <b>{voucherTitle(i, sale.vouchers.length)}</b>{v.extra_prints ? <p>Termasuk {v.extra_prints} cetak ekstra</p> : null}
          {qrs[v.code] && <img src={qrs[v.code]} alt="" />}
          <strong>{voucherCode(v.code)}</strong>
          <p>Scan QR ini di kamera booth untuk mulai</p>
        </section>
      ))}
      <p>Terima kasih!</p>
    </div>,
    document.body,
  );
