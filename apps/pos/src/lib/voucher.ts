import QRCode from 'qrcode';
import type { Sale, SaleVoucher } from './data';
import { voucherCode } from './format';

/** What a voucher is good for. */
export const voucherFor = (v: { extra_prints?: number }) => `1 sesi foto${v.extra_prints ? ` + ${v.extra_prints} cetak ekstra` : ''}`;

/** The booth scanner reads the plain code. */
export const voucherQr = (code: string, width = 560) =>
  QRCode.toDataURL(code, { width, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#1B1B16', light: '#FFFFFF' } });

const voucherPicture = async (voucher: SaleVoucher, eventName: string): Promise<File> => {
  const { code } = voucher;
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 960;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#CFAD63';
  ctx.fillRect(0, 0, 720, 960);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(70, 130, 580, 580);
  const qr = new Image();
  qr.src = await voucherQr(code);
  await qr.decode();
  ctx.drawImage(qr, 80, 140, 560, 560);
  ctx.fillStyle = '#2A2413';
  ctx.textAlign = 'center';
  const family = "'Plus Jakarta Sans Variable', sans-serif";
  ctx.font = `800 40px ${family}`;
  ctx.fillText('Voucher Kelana', 360, 85);
  ctx.font = `800 76px ${family}`;
  ctx.fillText(voucherCode(code), 360, 805);
  ctx.font = `600 28px ${family}`;
  ctx.fillText(`Berlaku untuk ${voucherFor(voucher)}`, 360, 862);
  ctx.fillText(eventName, 360, 905, 640);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
  return new File([blob!], `voucher-${voucherCode(code)}.png`, { type: 'image/png' });
};

/**
 * Sends the vouchers as pictures through the device's share sheet, where
 * WhatsApp is one of the choices. Without one (most computers) it opens
 * WhatsApp with the codes as text, which guests can type at the booth.
 */
export const sendVouchers = async (sale: Sale, eventName: string) => {
  const vouchers = sale.vouchers.filter((v) => !v.revoked_at && !v.redeemed_at);
  const text = `Voucher foto Kelana (${eventName})\n${vouchers.map((v) => `${voucherCode(v.code)}${v.extra_prints ? ` (+${v.extra_prints} cetak ekstra)` : ''}`).join('\n')}\n\nTiap kode berlaku untuk 1 sesi. Scan atau ketik kodenya di booth.`;
  if (navigator.canShare?.({ files: [new File([], 'a.png', { type: 'image/png' })] })) {
    const files = await Promise.all(vouchers.map((v) => voucherPicture(v, eventName)));
    try {
      await navigator.share({ files, text });
      return;
    } catch (error) {
      if ((error as Error).name === 'AbortError') return;
    }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
};
