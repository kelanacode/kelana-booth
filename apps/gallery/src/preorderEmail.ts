/**
 * Emails to guests who pre-order in the POS (apps/pos): the link to follow a new
 * order, and the vouchers once it is paid. Also tells the admins when an order waits
 * for a check. The database hands out each mail once.
 */
import qrcode from 'qrcode-generator';
import { renderCheckEmail, renderOrderEmail, renderVoucherEmail, type EmailItem } from './orderEmailTemplate';

interface Order {
  id: string;
  code: string;
  name: string;
  event: string;
  slot_at: string;
  slot_end?: string | null;
  slot_name?: string;
  expires_at: string;
  total: number;
  items: { name: string; qty: number; price: number; category?: string; prints?: number[] | null }[];
}
export interface OrderMail extends Order {
  mail: 'link' | 'voucher';
  can_pick_frame?: boolean;
  email: string;
  vouchers: { code: string; redeemed_at: string | null; revoked_at: string | null; extra_prints?: number }[];
}
export interface CheckMail extends Order {
  to: string[];
  event_id: string;
  claimed_at: string;
}
interface MailEnv {
  RESEND_API_KEY?: string;
  ORDER_EMAIL_FROM?: string;
}

/** Mail clients show neither SVG nor data: pictures, so each QR travels as an attached GIF. */
const qrGif = (text: string): string => {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createDataURL(10, 20).split(',')[1];
};

const WIB = { timeZone: 'Asia/Jakarta' } as const;
const clock = (date: Date) => date.toLocaleTimeString('id-ID', { ...WIB, hour: '2-digit', minute: '2-digit' });
const oneLine = (value: string) => value.replace(/\s+/g, ' ');

const rupiah = (n: number) => `Rp${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;

/** The items with their prices, each add-on below its session. */
const itemRows = (items: Order['items']): EmailItem[] => {
  const row = (i: Order['items'][number], qty: number, note = ''): EmailItem => ({
    text: oneLine(`${i.name} ×${qty}${note}`),
    price: rupiah(i.price * qty),
    addon: i.category === 'cetak',
  });
  const sessions = items.filter((i) => i.category === 'sesi');
  const addons = items.filter((i) => i.category === 'cetak');
  const count = sessions.reduce((sum, i) => sum + i.qty, 0);
  let first = 0;
  const lines = sessions.flatMap((s) => {
    const from = first;
    first += s.qty;
    return [
      row(s, s.qty),
      ...Array.from({ length: s.qty }, (_, n) => from + n).flatMap((n) =>
        addons.flatMap((a) => {
          const qty = (a.prints ?? [a.qty])[n];
          return qty ? [row(a, qty, count > 1 ? `, sesi ke-${n + 1}` : '')] : [];
        }),
      ),
    ];
  });
  return [...lines, ...items.filter((i) => i.category !== 'sesi' && i.category !== 'cetak').map((i) => row(i, i.qty))];
};

/** What every order email shows. */
const details = (order: Order, origin: string) => {
  const at = new Date(order.slot_at);
  return {
    event: order.event,
    when: `${order.slot_name ? `${oneLine(order.slot_name)}, ` : ''}${at.toLocaleDateString('id-ID', { ...WIB, weekday: 'long', day: 'numeric', month: 'long' })}, ${clock(at)}${order.slot_end ? `–${clock(new Date(order.slot_end))}` : ''}`,
    items: itemRows(order.items),
    total: rupiah(order.total),
    orderCode: order.code,
    logoUrl: `${origin}/assets/email-logo.png`,
  };
};

/** The key keeps a retry after a timeout from mailing twice. */
const send = async (env: MailEnv, key: string, mail: { to: string[]; subject: string; html: string; text: string; attachments?: unknown[] }): Promise<boolean> => {
  if (!env.RESEND_API_KEY) return false;
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json', 'idempotency-key': key },
      body: JSON.stringify({ from: env.ORDER_EMAIL_FROM || 'Kelana Photobooth <pesanan@send.ruangkelana.com>', ...mail }),
      signal: AbortSignal.timeout(10000),
    });
    return response.ok;
  } catch {
    return false;
  }
};

export async function sendOrderMail(env: MailEnv, origin: string, order: OrderMail): Promise<boolean> {
  const event = oneLine(order.event);
  const shared = { ...details(order, origin), link: `https://pos.ruangkelana.com/pesanan/${order.id}` };
  const key = `po-${order.mail}/${order.id}`;
  if (order.mail === 'link') {
    const subject = `Pesanan ${order.code} di ${event}`;
    return send(env, key, { to: [order.email], subject, ...renderOrderEmail({ ...shared, subject, holdUntil: clock(new Date(order.expires_at)) }) });
  }
  const subject = `Voucher foto kamu di ${event}`;
  const vouchers = order.vouchers.filter((v) => !v.revoked_at).map((v, i) => ({ raw: v.code, code: `${v.code.slice(0, 4)}-${v.code.slice(4)}`, cid: `voucher-${i + 1}`, extra: v.extra_prints ?? 0 }));
  return send(env, key, {
    to: [order.email],
    subject,
    ...renderVoucherEmail({ ...shared, subject, name: order.name, vouchers, pickFrame: Boolean(order.can_pick_frame) }),
    attachments: vouchers.map((v) => ({ filename: `${v.cid}.gif`, content: qrGif(v.raw), content_type: 'image/gif', content_id: v.cid })),
  });
}

/** One message to all admins, opening the order in the POS. */
export async function sendCheckMail(env: MailEnv, origin: string, order: CheckMail): Promise<boolean> {
  const shared = details(order, origin);
  const subject = `Cek PO ${order.code}: ${oneLine(order.name)}, ${shared.total}`;
  const link = `https://pos.ruangkelana.com/?event=${order.event_id}&po=${order.id}`;
  return send(env, `po-check/${order.id}/${Date.parse(order.claimed_at)}`, { to: order.to.slice(0, 50), subject, ...renderCheckEmail({ ...shared, subject, link, name: order.name }) });
}
