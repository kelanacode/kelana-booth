import { FunctionsHttpError } from '@supabase/supabase-js';
import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);

export type Category = 'sesi' | 'cetak' | 'merch';
export type Method = 'tunai' | 'qris';
export const CATEGORIES: [Category, string][] = [
  ['sesi', 'Sesi foto'],
  ['cetak', 'Add-on sesi'],
  ['merch', 'Merchandise'],
];
export const METHOD_LABEL: Record<Method, string> = { tunai: 'Tunai', qris: 'QRIS' };

export interface Staff {
  user_id: string;
  name: string;
  email: string;
  role: 'admin' | 'cashier';
  active: boolean;
  /** Events a cashier is tied to; null = every event. */
  event_ids?: string[] | null;
}
export interface PosEvent {
  id: string;
  name: string;
  is_active: boolean;
}
export interface Product {
  id: string;
  name: string;
  category: Category;
  price: number;
  is_active: boolean;
  image: string | null;
}
export interface Override {
  event_id: string;
  product_id: string;
  price: number | null;
  is_active: boolean | null;
}
/** A product as it is sold at one event. */
export interface EventProduct extends Product {
  basePrice: number;
}
export interface Catalog {
  events: PosEvent[];
  products: Product[];
  overrides: Override[];
  qris: string | null;
  /** Where guests send proof of payment, as 62... */
  whatsapp: string | null;
}
export interface SaleItem {
  product_id: string | null;
  name: string;
  category: Category;
  price: number;
  qty: number;
}
export interface SaleVoucher {
  code: string;
  redeemed_at: string | null;
  revoked_at: string | null;
  session_no?: number | null;
  /** Extra prints the booth makes for this session. */
  extra_prints?: number;
}
export interface Sale {
  id: string;
  event_id: string;
  cashier_name: string;
  method: Method;
  total: number;
  cash_received: number | null;
  created_at: string;
  voided_at: string | null;
  voided_by: string | null;
  void_reason: string | null;
  pos_sale_items: SaleItem[];
  vouchers: SaleVoucher[];
}
export interface Drawer {
  float: number;
  cash: number;
  expected: number;
  since: string | null;
}
export interface Closing {
  id: string;
  kind: 'tutup' | 'modal';
  cashier_name: string;
  expected: number;
  counted: number;
  next_float: number;
  note: string;
  created_at: string;
}
/** A sale on its way to the server. Kept on the device until it is confirmed. */
export interface PendingSale {
  id: string;
  event: string;
  items: { product_id: string; qty: number; prints?: number[] }[];
  method: Method;
  total: number;
  cash: number | null;
}

export const MESSAGES: Record<string, string> = {
  not_staff: 'Akun ini tidak punya akses kasir.',
  not_admin: 'Hanya admin yang bisa melakukan ini.',
  event_not_assigned: 'Akun ini tidak ditugaskan di event itu. Minta admin mengaturnya.',
  event_inactive: 'Event ini sudah tidak aktif. Pilih event lain.',
  product_unavailable: 'Ada pilihan yang baru saja tidak tersedia. Cek lagi pesanannya.',
  price_changed: 'Harga baru saja diubah. Cek lagi totalnya.',
  too_many_sessions: 'Maksimal 30 sesi foto dalam satu transaksi.',
  print_needs_session: 'Cetak ekstra harus dipilih untuk sesi fotonya. Cek lagi pesanannya.',
  too_many_prints: 'Maksimal 9 cetak ekstra untuk satu sesi.',
  not_enough_cash: 'Uang yang diterima masih kurang.',
  already_void: 'Transaksi ini sudah dibatalkan.',
  drawer_in_use: 'Sudah ada penjualan tunai. Tutup kasir dulu untuk mengganti modal.',
  not_found: 'Pesanan ini tidak ditemukan.',
  already_paid: 'Pesanan ini sudah lunas. Admin bisa membatalkannya di Laporan, admin booth.',
  po_closed: 'Pemesanan untuk event ini sedang ditutup.',
  bad_name: 'Isi nama dulu.',
  bad_phone: 'Nomor WhatsApp belum benar. Contoh: 0812 3456 7890.',
  bad_email: 'Alamat email belum benar. Contoh: nama@gmail.com.',
  no_session: 'Pilih 1 sampai 30 sesi foto.',
  bad_image: 'Gambar itu tidak bisa dibaca. Coba screenshot atau foto lain.',
  too_many_uploads: 'Bukti sudah terlalu sering diganti. Hubungi Kelana lewat WhatsApp.',
  frame_gone: 'Frame itu sudah tidak tersedia. Pilih yang lain.',
  voucher_used: 'Voucher ini sudah dipakai, jadi frame-nya tidak bisa diganti.',
  slot_full: 'Jam itu baru saja penuh. Pilih jam lain.',
  too_many_orders: 'Masih ada beberapa pesananmu yang belum selesai. Selesaikan dulu pembayarannya.',
  invalid_credentials: 'Username, email, atau password salah.',
  queue_in_use: 'Event lain yang aktif sedang memakai antrean tamu. Pindah ke event ini, atau matikan dulu antrean salah satunya di admin booth.',
  not_allowed: 'Hanya admin yang bisa mengaktifkan event.',
  voucher_not_ok: 'Voucher ini sudah tidak bisa dipakai. Cek lagi vouchernya.',
  booth_offline: 'Booth tidak tersambung. Cek internet di PC booth, atau scan di booth.',
  booth_busy: 'Booth sedang dipakai. Tunggu sesinya selesai.',
  booth_other_event: 'Booth itu sedang memakai event lain. Ganti di Booth Setup → Event.',
  bad_booth_name: 'Isi nama booth dulu.',
  too_many_booths: 'Sudah ada 50 booth. Hapus yang tidak dipakai.',
  too_many: 'Terlalu banyak percobaan. Tunggu 15 menit, atau masuk pakai email.',
};

export class PosError extends Error {
  constructor(
    public code: string,
    /** True when the server may or may not have received the request. */
    public offline = false,
  ) {
    super(offline ? 'Server tidak terjangkau. Cek internet, lalu coba lagi.' : MESSAGES[code] ?? 'Ada yang gagal. Coba lagi sebentar lagi.');
  }
}

interface RawError {
  message: string;
  code?: string;
}
export const fail = (error: RawError, status?: number): never => {
  // supabase-js reports a failed fetch as status 0; 5xx may come after the work was done.
  if (status === 0 || (status ?? 0) >= 500 || /fetch|network|load failed/i.test(error.message)) throw new PosError('offline', true);
  throw new PosError(MESSAGES[error.message] ? error.message : error.code && MESSAGES[error.code] ? error.code : error.message);
};
export const unwrap = <T>(result: { data: T; error: RawError | null; status?: number }) => {
  if (result.error) fail(result.error, result.status);
  return result.data as NonNullable<T>;
};
export const messageOf = (error: unknown) => (error instanceof PosError ? error.message : new PosError('unknown').message);

/** `login` is an email when it has an "@", otherwise a username. */
export const signIn = async (login: string, password: string) => {
  const name = login.trim();
  if (name.includes('@')) {
    const { error } = await supabase.auth.signInWithPassword({ email: name, password });
    if (error) fail(error, error.status);
    return;
  }
  // The server looks up the email behind a username and never tells us.
  const { data, error } = await supabase.functions.invoke('staff-login', { body: { username: name, password } });
  if (error instanceof FunctionsHttpError) {
    const { status } = error.context as Response;
    throw new PosError(status === 401 ? 'invalid_credentials' : status === 429 ? 'too_many' : 'offline', status >= 500);
  }
  if (error) throw new PosError('offline', true);
  const { error: sessionError } = await supabase.auth.setSession(data);
  if (sessionError) fail(sessionError, sessionError.status);
};
/** The caller's own staff row, or null when the account has no access. */
export const loadMe = async (userId: string): Promise<Staff | null> => {
  const result = await supabase.from('staff').select('*').eq('user_id', userId).maybeSingle();
  if (result.error) fail(result.error, result.status);
  return result.data?.active ? result.data : null;
};

/** Starts an event, and stops others in the same go. Only an admin may; the database checks. */
export const activateEvent = async (id: string, stop: string[] = []) => {
  const set = async (ids: string[], is_active: boolean) => {
    const result = await supabase.from('events').update({ is_active }).in('id', ids).select('id');
    if (result.error) fail(result.error.code === '23505' ? { message: 'queue_in_use' } : result.error, result.status);
    if (result.data?.length !== ids.length) throw new PosError('not_allowed');
  };
  // The others first: two events with a guest queue cannot be active together.
  if (stop.length) await set(stop, false);
  try {
    await set([id], true);
  } catch (error) {
    if (stop.length) await set(stop, true).catch(() => undefined);
    throw error;
  }
};

export const loadCatalog = async (): Promise<Catalog> => {
  const [events, products, overrides, settings] = await Promise.all([
    supabase.from('events').select('id,name,is_active').order('created_at', { ascending: false }),
    supabase.from('pos_products').select('id,name,category,price,is_active,image').order('created_at'),
    supabase.from('pos_event_products').select('*'),
    supabase.from('pos_settings').select('qris_image,whatsapp').maybeSingle(),
  ]);
  return {
    events: unwrap(events),
    products: unwrap(products) as Product[],
    overrides: unwrap(overrides),
    qris: settings.error ? fail(settings.error, settings.status) : settings.data?.qris_image ?? null,
    whatsapp: settings.data?.whatsapp ?? null,
  };
};

/** Products with the event's own price and visibility applied. */
export const productsFor = (catalog: Catalog, eventId: string | null): EventProduct[] =>
  catalog.products.map((p) => {
    const o = catalog.overrides.find((row) => row.event_id === eventId && row.product_id === p.id);
    return { ...p, basePrice: p.price, price: o?.price ?? p.price, is_active: o?.is_active ?? p.is_active };
  });

export const createSale = async (sale: PendingSale) =>
  unwrap(
    await supabase.rpc('pos_create_sale', {
      p_id: sale.id,
      p_event: sale.event,
      p_items: sale.items,
      p_method: sale.method,
      p_expected_total: sale.total,
      p_cash: sale.cash,
    }),
  ) as Sale;

const SALE_COLUMNS = '*,pos_sale_items(product_id,name,category,price,qty,line),vouchers(code,redeemed_at,revoked_at,session_no,extra_prints)';
/** The newest sale of an event that still counts, for a reprint. */
export const loadLastSale = async (eventId: string): Promise<Sale | null> => {
  const result = await supabase
    .from('pos_sales').select(SALE_COLUMNS).eq('event_id', eventId).is('voided_at', null)
    .order('created_at', { ascending: false }).order('session_no', { referencedTable: 'vouchers' }).limit(1).maybeSingle();
  if (result.error) fail(result.error, result.status);
  return result.data as unknown as Sale | null;
};
export const findSale = async (id: string): Promise<Sale | null> => {
  const result = await supabase.from('pos_sales').select(SALE_COLUMNS).eq('id', id).order('session_no', { referencedTable: 'vouchers' }).maybeSingle();
  if (result.error) fail(result.error, result.status);
  return result.data as unknown as Sale | null;
};

export const loadDrawer = async (eventId: string) =>
  unwrap(await supabase.rpc('pos_drawer', { p_event: eventId })) as Drawer;
export const closeDrawer = async (eventId: string, counted: number, nextFloat: number, note: string) =>
  unwrap(
    await supabase.rpc('pos_close_drawer', { p_event: eventId, p_counted: counted, p_next_float: nextFloat, p_note: note }),
  ) as Closing;
export const setFloat = async (eventId: string, amount: number) => {
  const { error, status } = await supabase.rpc('pos_set_float', { p_event: eventId, p_amount: amount });
  if (error) fail(error, status);
};

type ProductInput = Pick<Product, 'name' | 'category' | 'price' | 'is_active' | 'image'>;
export const saveProduct = async (id: string | null, input: ProductInput) => {
  const { error, status } = id
    ? await supabase.from('pos_products').update(input).eq('id', id)
    : await supabase.from('pos_products').insert(input);
  if (error) fail(error, status);
};
/** Stores only what differs from the product; nothing different removes the row. */
export const saveOverride = async (row: Override) => {
  const { error, status } =
    row.price === null && row.is_active === null
      ? await supabase.from('pos_event_products').delete().eq('event_id', row.event_id).eq('product_id', row.product_id)
      : await supabase.from('pos_event_products').upsert(row);
  if (error) fail(error, status);
};
export const saveQris = async (image: string | null) => {
  const { error, status } = await supabase.from('pos_settings').update({ qris_image: image }).eq('id', true);
  if (error) fail(error, status);
};
export const saveWhatsapp = async (whatsapp: string | null) => {
  const { error, status } = await supabase.from('pos_settings').update({ whatsapp }).eq('id', true);
  if (error) fail(error, status);
};
