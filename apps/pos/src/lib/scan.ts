import { supabase, fail } from './data';
import type { PickFrame } from './preorder';

export interface VoucherCheck {
  status: 'ok' | 'used' | 'revoked' | 'expired' | 'unknown' | 'other_event';
  /** Of another event, for staff who may see that one. */
  event_id?: string;
  event?: string;
  code?: string;
  redeemed_at?: string | null;
  extra_prints?: number;
  session_no?: number | null;
  sessions?: number;
  /** Sold in the POS, at the counter or as a pre-order. Otherwise an admin made it. */
  sold?: boolean;
  batch?: string;
  order?: { code: string; name: string; slot_at: string; slot_end: string | null; slot_name: string } | null;
  frame?: PickFrame | null;
}
/** Looks a voucher up; it stays unused. */
export const checkVoucher = async (event: string, code: string) => {
  const { data, error, status } = await supabase.rpc('pos_check_voucher', { p_event: event, p_code: code });
  if (error) fail(error, status);
  return data as VoucherCheck;
};

/** Same letters as the vouchers themselves: no 0/O or 1/I/L. */
const CODE = /[A-HJKMNP-Z2-9]{8}$/;
/** The voucher code in a scanned or typed text, or null for another kind of QR. */
export const readCode = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, '').match(CODE)?.[0] ?? null;

const EARLY = 15 * 60_000;
const span = (ms: number) => {
  const minutes = Math.round(ms / 60_000);
  return minutes < 60 ? `${minutes} menit` : `${Math.floor(minutes / 60)} jam${minutes % 60 ? ` ${minutes % 60} menit` : ''}`;
};
/** How a guest's arrival compares with the time they ordered. */
export const arrival = (order: { slot_at: string; slot_end: string | null }, sameDay: boolean, now = Date.now()) => {
  const start = Date.parse(order.slot_at);
  const end = order.slot_end ? Date.parse(order.slot_end) : start;
  if (!sameDay) return now < start ? { fine: false, text: 'Jadwalnya bukan hari ini' } : { fine: false, text: 'Jadwalnya sudah lewat, bukan hari ini' };
  if (now < start) return { fine: start - now <= EARLY, text: `Jadwalnya ${span(start - now)} lagi` };
  return now <= end ? { fine: true, text: 'Tepat waktu' } : { fine: false, text: `Lewat ${span(now - end)} dari jadwal` };
};

type Detector = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
/** Reads QR codes from a playing video: the browser's own reader, or jsQR (iPhone, Firefox). */
export const makeReader = async (): Promise<(video: HTMLVideoElement) => Promise<string | null>> => {
  const Native = (window as unknown as { BarcodeDetector?: { new (o: { formats: string[] }): Detector; getSupportedFormats: () => Promise<string[]> } }).BarcodeDetector;
  if (Native && (await Native.getSupportedFormats().catch((): string[] => [])).includes('qr_code')) {
    const detector = new Native({ formats: ['qr_code'] });
    return async (video) => (await detector.detect(video))[0]?.rawValue ?? null;
  }
  const { default: jsQR } = await import('jsqr');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  return async (video) => {
    // The square the guide shows is the middle of the picture.
    const side = Math.min(video.videoWidth, video.videoHeight);
    if (!side) return null;
    const size = Math.min(side, 560);
    canvas.width = canvas.height = size;
    ctx.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, size, size);
    return jsQR(ctx.getImageData(0, 0, size, size).data, size, size)?.data || null;
  };
};
