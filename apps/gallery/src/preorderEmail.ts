/**
 * Emails to guests who pre-order in the POS (apps/pos): the link to follow a new
 * order, and the vouchers once it is paid. The database hands out each mail once.
 */
import qrcode from 'qrcode-generator';
import { renderOrderEmail, renderVoucherEmail } from './emailTemplate';

export interface OrderMail {
  mail: 'link' | 'voucher';
  id: string;
  code: string;
  name: string;
  email: string;
  event: string;
  slot_at: string;
  expires_at: string;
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

export async function sendOrderMail(
  env: { RESEND_API_KEY?: string; ORDER_EMAIL_FROM?: string },
  origin: string,
  order: OrderMail,
): Promise<boolean> {
  if (!env.RESEND_API_KEY) return false;
  const vouchers = order.vouchers.filter((v) => !v.revoked_at).map((v, i) => ({ raw: v.code, code: `${v.code.slice(0, 4)}-${v.code.slice(4)}`, cid: `voucher-${i + 1}` }));
  const at = new Date(order.slot_at);
  const wib = { timeZone: 'Asia/Jakarta' } as const;
  const clock = (date: Date) => date.toLocaleTimeString('id-ID', { ...wib, hour: '2-digit', minute: '2-digit' });
  const event = order.event.replace(/\s+/g, ' ');
  const isLink = order.mail === 'link';
  const subject = isLink ? `Pesanan ${order.code} di ${event}` : `Voucher foto kamu di ${event}`;
  const shared = {
    subject,
    event: order.event,
    when: `${at.toLocaleDateString('id-ID', { ...wib, weekday: 'long', day: 'numeric', month: 'long' })}, ${clock(at)}`,
    items: order.items.map((i) => `${i.qty} ${i.name}`).join(', '),
    total: `Rp${String(order.total).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`,
    orderCode: order.code,
    link: `https://pos.ruangkelana.com/pesanan/${order.id}`,
    headerUrl: `${origin}/assets/email-header.png`,
  };
  const { html, text } = isLink
    ? renderOrderEmail({ ...shared, holdUntil: clock(new Date(order.expires_at)) })
    : renderVoucherEmail({ ...shared, name: order.name, vouchers });
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${env.RESEND_API_KEY}`,
        'content-type': 'application/json',
        // A retry after a timeout must not mail the guest twice.
        'idempotency-key': `po-${order.mail}/${order.id}`,
      },
      body: JSON.stringify({
        from: env.ORDER_EMAIL_FROM || 'Kelana Photobooth <pesanan@send.ruangkelana.com>',
        to: [order.email],
        subject,
        html,
        text,
        attachments: isLink ? undefined : vouchers.map((v) => ({ filename: `${v.cid}.gif`, content: qrGif(v.raw), content_type: 'image/gif', content_id: v.cid })),
      }),
      signal: AbortSignal.timeout(10000),
    });
    return response.ok;
  } catch {
    return false;
  }
}
