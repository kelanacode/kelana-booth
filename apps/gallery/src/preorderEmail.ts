/**
 * Vouchers of a paid pre-order, by email. Orders are made and paid in the POS
 * (apps/pos); the database hands out each paid order with an address once.
 */
import qrcode from 'qrcode-generator';
import { renderVoucherEmail } from './emailTemplate';

export interface PaidOrder {
  id: string;
  code: string;
  name: string;
  email: string;
  event: string;
  slot_at: string;
  total: number;
  items: { name: string; qty: number }[];
  vouchers: { code: string; redeemed_at: string | null; revoked_at: string | null }[];
}

/** Mail clients show neither SVG nor data: pictures, so each QR travels as an attached GIF. */
const qrGif = (text: string): string => {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createDataURL(10, 20).split(',')[1];
};

export async function sendVoucherEmail(
  env: { RESEND_API_KEY?: string; VOUCHER_EMAIL_FROM?: string },
  origin: string,
  order: PaidOrder,
): Promise<boolean> {
  if (!env.RESEND_API_KEY) return false;
  const vouchers = order.vouchers.filter((v) => !v.revoked_at).map((v, i) => ({ raw: v.code, code: `${v.code.slice(0, 4)}-${v.code.slice(4)}`, cid: `voucher-${i + 1}` }));
  const at = new Date(order.slot_at);
  const wib = { timeZone: 'Asia/Jakarta' } as const;
  const subject = `Voucher foto kamu di ${order.event.replace(/\s+/g, ' ')}`;
  const { html, text } = renderVoucherEmail({
    subject,
    name: order.name,
    event: order.event,
    when: `${at.toLocaleDateString('id-ID', { ...wib, weekday: 'long', day: 'numeric', month: 'long' })}, ${at.toLocaleTimeString('id-ID', { ...wib, hour: '2-digit', minute: '2-digit' })}`,
    items: order.items.map((i) => `${i.qty} ${i.name}`).join(', '),
    total: `Rp${String(order.total).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`,
    orderCode: order.code,
    vouchers,
    link: `https://pos.ruangkelana.com/pesanan/${order.id}`,
    headerUrl: `${origin}/assets/email-header.png`,
  });
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${env.RESEND_API_KEY}`,
        'content-type': 'application/json',
        // A retry after a timeout must not mail the guest twice.
        'idempotency-key': `po-voucher/${order.id}`,
      },
      body: JSON.stringify({
        from: env.VOUCHER_EMAIL_FROM || 'Kelana Photobooth <voucher@send.ruangkelana.com>',
        to: [order.email],
        subject,
        html,
        text,
        attachments: vouchers.map((v) => ({ filename: `${v.cid}.gif`, content: qrGif(v.raw), content_type: 'image/gif', content_id: v.cid })),
      }),
      signal: AbortSignal.timeout(10000),
    });
    return response.ok;
  } catch {
    return false;
  }
}
