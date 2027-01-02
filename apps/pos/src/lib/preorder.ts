import { supabase, unwrap, fail, type Category } from './data';
import { voucherCode, wibDay, wibRange } from './format';

export type OrderStatus = 'unpaid' | 'claimed' | 'paid' | 'rejected' | 'expired' | 'cancelled';
export interface OrderItem {
  product_id: string;
  name: string;
  category: Category;
  price: number;
  qty: number;
  prints?: number[] | null;
}
export interface OrderVoucher {
  code: string;
  redeemed_at: string | null;
  revoked_at: string | null;
  extra_prints?: number;
  frame_id?: string | null;
}
/** An order as the guest sees it. */
export interface GuestOrder {
  id: string;
  code: string;
  name: string;
  slot_at: string;
  slot_end: string | null;
  slot_name: string;
  items: OrderItem[];
  total: number;
  email: string;
  email_sent: boolean;
  status: OrderStatus;
  expires_at: string;
  event: string;
  event_key: string;
  /** The event has frames to choose from. */
  can_pick_frame?: boolean;
  vouchers: OrderVoucher[];
}
export interface Slot {
  at: string;
  until: string;
  /** Such as "Sesi Pagi", or ''. */
  name: string;
  /** Photo sessions still free. */
  left: number;
}
export interface PoEvent {
  id: string;
  name: string;
  open: boolean;
  products: { id: string; name: string; category: Category; price: number }[];
  slots: Slot[];
}
export interface NewOrder {
  id: string;
  event: string;
  slot: string;
  items: { product_id: string; qty: number; prints?: number[] }[];
  name: string;
  phone: string;
  email: string;
  total: number;
}

const call = async <T>(fn: string, args: Record<string, unknown>): Promise<T | null> => {
  const { data, error, status } = await supabase.rpc(fn, args);
  if (error) fail(error, status);
  return data as T | null;
};
export const loadPoEvent = (key: string) => call<PoEvent>('po_event', { p_key: key });
export const loadOrder = (id: string) => call<GuestOrder>('po_order_json', { p_id: id });
export const loadPayment = () => call<{ qris: string | null; whatsapp: string | null }>('po_payment', {});
export const createOrder = (o: NewOrder) =>
  call<GuestOrder>('po_create', {
    p_id: o.id,
    p_event: o.event,
    p_slot: o.slot,
    p_items: o.items,
    p_name: o.name,
    p_phone: o.phone,
    p_email: o.email,
    p_expected_total: o.total,
  });
export interface PickFrame {
  id: string;
  name: string;
  preview_url: string;
}
export const loadFrames = (id: string) => call<PickFrame[]>('po_frames', { p_id: id });
export const pickFrame = (id: string, code: string, frame: string) => call<GuestOrder>('po_pick_frame', { p_id: id, p_code: code, p_frame: frame });
export const sendProof = (id: string, image: string) => call<GuestOrder>('po_send_proof', { p_id: id, p_image: image });
/** The picture a guest sent, for staff. Null when there is none. */
export const loadProof = async (orderId: string) => {
  const { data, error, status } = await supabase.from('pos_order_proofs').select('image,sent_at').eq('order_id', orderId).maybeSingle();
  if (error) fail(error, status);
  return data as { image: string; sent_at: string } | null;
};
export const confirmOrder = (id: string) => call<GuestOrder>('po_confirm', { p_id: id });
export const rejectOrder = (id: string) => call<GuestOrder>('po_reject', { p_id: id });

/** An order as staff see it. */
export interface StaffOrder {
  id: string;
  code: string;
  name: string;
  phone: string;
  email: string;
  email_sent_at: string | null;
  slot_at: string;
  slot_end: string | null;
  slot_name: string;
  sessions: number;
  items: OrderItem[];
  total: number;
  status: OrderStatus;
  expires_at: string;
  claimed_at: string | null;
  decided_by: string | null;
  sale: { voided_at: string | null; vouchers: OrderVoucher[] } | null;
}
export const loadOrders = async (eventId: string): Promise<StaffOrder[]> => {
  const all: StaffOrder[] = [];
  for (;;) {
    const rows = unwrap(
      await supabase
        .from('pos_orders')
        .select('id,code,name,phone,email,email_sent_at,slot_at,slot_end,slot_name,sessions,items,total,status,expires_at,claimed_at,decided_by,sale:pos_sales(voided_at,vouchers(code,redeemed_at,revoked_at,session_no,extra_prints))')
        .eq('event_id', eventId)
        .order('slot_at')
        .order('id')
        .order('session_no', { referencedTable: 'sale.vouchers' })
        .range(all.length, all.length + 499),
    ) as unknown as StaffOrder[];
    all.push(...rows);
    if (rows.length < 500) break;
  }
  return all.map((o) => ({
    ...o,
    status: o.sale?.voided_at ? 'cancelled' : o.status === 'unpaid' && new Date(o.expires_at) <= new Date() ? 'expired' : o.status,
  }));
};

export interface PoSettings {
  is_open: boolean;
  starts_on: string;
  ends_on: string;
  /** The times of each day, with the most photo sessions in each. */
  slots: PoTime[];
}
export interface PoTime {
  name: string;
  start: string;
  end: string;
  max: number;
}
/** The event's pre-order set-up, and the address of its public page. */
export const loadPoSettings = async (eventId: string) => {
  const [settings, event] = await Promise.all([
    supabase.from('pos_po_settings').select('is_open,starts_on,ends_on,slots').eq('event_id', eventId).maybeSingle(),
    supabase.from('events').select('slug,starts_on,ends_on').eq('id', eventId).single(),
  ]);
  if (settings.error) fail(settings.error, settings.status);
  const { slug, starts_on, ends_on } = unwrap(event) as { slug: string; starts_on: string | null; ends_on: string | null };
  return { settings: settings.data as PoSettings | null, slug, starts_on, ends_on };
};
export const savePoSettings = async (eventId: string, settings: PoSettings) => {
  const { error, status } = await supabase.from('pos_po_settings').upsert({ event_id: eventId, ...settings });
  if (error) fail(error, status);
};

/** Opens a chat with Kelana about this order. */
export const helpLink = (whatsapp: string, o: GuestOrder, total: string) =>
  `https://wa.me/${whatsapp}?text=${encodeURIComponent(
    `Halo Kelana, saya mau tanya soal PO saya.\nNomor pesanan: ${o.code}\nNama: ${o.name}\nEvent: ${o.event}\nJam: ${o.slot_name && `${o.slot_name}, `}${wibDay(o.slot_at)}, ${wibRange(o.slot_at, o.slot_end)}\nTotal: ${total}\nLink pesanan: ${window.location.origin}/pesanan/${o.id}`,
  )}`;
/** Opens the guest's chat, with their vouchers once the order is paid. */
export const guestChat = (o: StaffOrder, eventName: string) => {
  const codes = o.status === 'paid' ? (o.sale?.vouchers ?? []).filter((v) => !v.revoked_at && !v.redeemed_at).map((v) => `${voucherCode(v.code)}${v.extra_prints ? ` (+${v.extra_prints} cetak)` : ''}`) : [];
  const text = codes.length
    ? `Halo ${o.name}, PO ${o.code} di ${eventName} sudah lunas.\nKode voucher: ${codes.join(', ')}\nLihat QR-nya: ${window.location.origin}/pesanan/${o.id}`
    : `Halo ${o.name}, ini dari Kelana soal PO ${o.code} di ${eventName}.`;
  return `https://wa.me/${o.phone}?text=${encodeURIComponent(text)}`;
};
