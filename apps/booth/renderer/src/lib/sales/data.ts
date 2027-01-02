import { requireSupabase } from '../supabase';

// POS sales as the dashboard reads them. The POS itself writes them (apps/pos).
export type Category = 'sesi' | 'cetak' | 'merch';
export type Method = 'tunai' | 'qris';
export const METHOD_LABEL: Record<Method, string> = { tunai: 'Tunai', qris: 'QRIS' };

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
  /** The pre-order this sale came from; null for a guest who bought at the counter. */
  pos_orders: { code: string } | null;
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

const OFFLINE = 'Laporan belum bisa dimuat. Cek internet, lalu coba lagi.';
const unwrap = <T>({ data, error }: { data: T; error: { message: string } | null }) => {
  if (error) throw new Error(error.message === 'already_void' ? 'Transaksi ini sudah dibatalkan.' : OFFLINE);
  return data as NonNullable<T>;
};

const COLUMNS =
  '*,pos_sale_items(product_id,name,category,price,qty,line),vouchers(code,redeemed_at,revoked_at,session_no,extra_prints),pos_orders(code)';
const PAGE = 500;

/** Newest first. `since` null = the whole event. */
export const loadSales = async (eventId: string, since: Date | null): Promise<Sale[]> => {
  const all: Sale[] = [];
  for (;;) {
    let query = requireSupabase().from('pos_sales').select(COLUMNS).eq('event_id', eventId);
    if (since) query = query.gte('created_at', since.toISOString());
    const rows = unwrap(
      await query
        .order('created_at', { ascending: false })
        .order('id')
        .order('session_no', { referencedTable: 'vouchers' })
        .range(all.length, all.length + PAGE - 1),
    ) as unknown as Sale[];
    all.push(...rows);
    if (rows.length < PAGE) return all;
  }
};
export const loadDrawer = async (eventId: string) =>
  unwrap(await requireSupabase().rpc('pos_drawer', { p_event: eventId })) as Drawer;
export const loadClosings = async (eventId: string) =>
  unwrap(await requireSupabase().from('pos_closings').select('*').eq('event_id', eventId).order('created_at')) as Closing[];
/** Takes a sale out of the totals and switches its unused vouchers off. */
export const voidSale = async (id: string, reason: string) => {
  unwrap(await requireSupabase().rpc('pos_void_sale', { p_id: id, p_reason: reason }));
};
