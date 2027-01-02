export const rupiah = (n: number) => `${n < 0 ? '-' : ''}Rp${digits(Math.abs(n))}`;
export const digits = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
export const day = (iso: string) => new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
export const dayAndClock = (iso: string) => `${day(iso)}, ${clock(iso)}`;
/** The number comes last: a product can be called "1 Sesi Foto", and "2 1 Sesi Foto" reads as 21. */
export const itemQty = (i: { name: string; qty: number }) => `${i.name} ×${i.qty}`;
/** Vouchers are stored without the dash, and read more easily with it. */
export const voucherCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;
