import { METHOD_LABEL, type Sale } from '../lib/data';
import { rupiah, voucherCode } from '../lib/format';
import { sendVouchers, voucherTitle } from '../lib/voucher';
import { Receipt, useQrs } from '../Receipt';

export const PaidScreen = ({ sale, eventName, onNew }: { sale: Sale; eventName: string; onNew: () => void }) => {
  const qrs = useQrs(sale);
  const change = (sale.cash_received ?? sale.total) - sale.total;
  const ready = Object.keys(qrs).length === sale.vouchers.length;
  return (
    <div className="paid">
      <div className="paid-text">
        <h1>Lunas</h1>
        <p>{rupiah(sale.total)} lewat {METHOD_LABEL[sale.method].replace('Tunai', 'tunai')}</p>
        {change > 0 && <p>Kembalian <b className="paid-change">{rupiah(change)}</b></p>}
      </div>
      {sale.vouchers.length > 0 && (
        <div className="tickets">
          {sale.vouchers.map((v, i) => (
            <article className="ticket" key={v.code}>
              <div className="row-between"><b>{voucherTitle(i, sale.vouchers.length)}</b>{v.extra_prints ? <b>+{v.extra_prints} cetak ekstra</b> : null}</div>
              <div className="ticket-qr">{qrs[v.code] && <img src={qrs[v.code]} alt={`QR voucher ${voucherCode(v.code)}`} />}</div>
              <div className="ticket-code"><small>Kode voucher</small>{voucherCode(v.code)}</div>
              <p>Scan QR ini di kamera booth untuk mulai</p>
            </article>
          ))}
        </div>
      )}
      <div className="paid-actions">
        <button className="btn white tall" onClick={onNew}>Transaksi baru</button>
        <button className="btn glass" disabled={!ready} onClick={() => window.print()}>Cetak</button>
        {sale.vouchers.length > 0 && <button className="btn glass" onClick={() => void sendVouchers(sale, eventName)}>Kirim WhatsApp</button>}
      </div>
      <Receipt sale={sale} eventName={eventName} qrs={qrs} />
    </div>
  );
};
