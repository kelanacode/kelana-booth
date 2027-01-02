export const rupiah = (n: number) => `${n < 0 ? '-' : ''}Rp${digits(Math.abs(n))}`;
export const digits = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
/** Reads an amount typed with or without dots. */
export const parseAmount = (text: string) => Number(text.replace(/\D/g, '').slice(0, 8));
export const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
export const day = (iso: string) => new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
export const dayAndClock = (iso: string) => `${day(iso)}, ${clock(iso)}`;
/** The number comes last: a product can be called "1 Sesi Foto", and "2 1 Sesi Foto" reads as 21. */
export const itemQty = (i: { name: string; qty: number }) => `${i.name} ×${i.qty}`;
/** Vouchers are stored without the dash, and read more easily with it. */
export const voucherCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;

/** 0812... and +62 812... both become 62812... */
export const normalPhone = (text: string) => text.replace(/\D/g, '').replace(/^0/, '62');
export const localPhone = (phone: string) => (phone.startsWith('62') ? `0${phone.slice(2)}` : `+${phone}`).replace(/^(\d{4})(\d{4})(\d+)$/, '$1 $2 $3');

// Pre-orders are for a place, so their times never follow the phone's own time zone.
const WIB = 'Asia/Jakarta';
export const wibClock = (iso: string) => new Date(iso).toLocaleTimeString('id-ID', { timeZone: WIB, hour: '2-digit', minute: '2-digit' });
/** "13.00–15.00", or only the start when the end is not known. */
export const wibRange = (from: string, until: string | null) => wibClock(from) + (until ? `–${wibClock(until)}` : '');
export const wibDay = (iso: string, style: 'short' | 'long' = 'long') =>
  new Date(iso).toLocaleDateString('id-ID', { timeZone: WIB, weekday: style, day: 'numeric', month: style });
/** yyyy-mm-dd in WIB, to compare days. */
export const wibDate = (date: Date | string) => new Date(date).toLocaleDateString('en-CA', { timeZone: WIB });
