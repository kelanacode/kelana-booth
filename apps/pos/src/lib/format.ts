export const rupiah = (n: number) => `${n < 0 ? '-' : ''}Rp${digits(Math.abs(n))}`;
export const digits = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
/** Reads an amount typed with or without dots. */
export const parseAmount = (text: string) => Number(text.replace(/\D/g, '').slice(0, 8));
export const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
export const day = (iso: string) => new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
export const dayAndClock = (iso: string) => `${day(iso)}, ${clock(iso)}`;
/** Vouchers are stored without the dash, and read more easily with it. */
export const voucherCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;
