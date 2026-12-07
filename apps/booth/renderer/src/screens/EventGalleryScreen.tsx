import { useEffect, useRef, useState } from 'react';
import { GALLERY_URL } from '../config';
import { supabase } from '../lib/supabase';
import { generateQrDataUrl } from '../utils/qr';

interface Slide {
  token: string;
  image: string;
  link: string;
  qr: string | null;
}

type State = { status: 'loading' } | { status: 'missing' } | { status: 'ready'; name: string; slides: Slide[] };

/**
 * Public event gallery, hosted by the web app at /gallery/:slugOrId: a swipeable
 * slideshow of every framed result of the event, each with a QR to the guest's
 * own gallery page. Sessions come from the anon-callable event_gallery() RPC;
 * the images are served by the gallery worker (R2).
 */
export function EventGalleryScreen({ eventKey }: { eventKey: string }) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [broken, setBroken] = useState<Set<string>>(new Set());
  const [index, setIndex] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!supabase || !GALLERY_URL) {
        setState({ status: 'missing' });
        return;
      }
      const { data, error } = await supabase.rpc('event_gallery', { p_key: eventKey.toLowerCase() });
      const sessions = (data as { name?: string; sessions?: Array<{ token: string }> } | null)?.sessions;
      if (cancelled) return;
      if (error || !data || !sessions) {
        setState({ status: 'missing' });
        return;
      }
      const slides = await Promise.all(
        sessions.map(async ({ token }): Promise<Slide> => {
          const link = `${GALLERY_URL}/p/${token}`;
          return {
            token,
            image: `${GALLERY_URL}/d/${token}/framed.png`,
            link,
            qr: await generateQrDataUrl(link, 240).catch(() => null),
          };
        }),
      );
      if (!cancelled) setState({ status: 'ready', name: data.name ?? '', slides });
    })();
    return () => {
      cancelled = true;
    };
  }, [eventKey]);

  const slides = state.status === 'ready' ? state.slides.filter((s) => !broken.has(s.token)) : [];

  const go = (i: number) => {
    const track = trackRef.current;
    if (!track) return;
    const next = Math.max(0, Math.min(slides.length - 1, i));
    track.scrollTo({ left: next * track.clientWidth, behavior: 'smooth' });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(index + 1);
      if (e.key === 'ArrowLeft') go(index - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const title = state.status === 'ready' ? state.name : '';

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-gradient-to-b from-neutral-950 to-neutral-900 text-white">
      <header className="px-4 pb-2 pt-4 text-center">
        <h1 className="text-xl font-extrabold">{title || 'Galeri Event'}</h1>
        {slides.length > 0 && (
          <p className="text-sm text-white/60">
            {index + 1} / {slides.length}
          </p>
        )}
      </header>

      {state.status === 'loading' && <p className="m-auto text-white/60">Memuat…</p>}
      {state.status === 'missing' && <p className="m-auto text-white/60">Event tidak ditemukan.</p>}
      {state.status === 'ready' && slides.length === 0 && (
        <p className="m-auto text-white/60">Belum ada foto untuk event ini.</p>
      )}

      {slides.length > 0 && (
        <>
          <div
            ref={trackRef}
            className="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            onScroll={(e) => {
              const el = e.currentTarget;
              setIndex(Math.max(0, Math.min(slides.length - 1, Math.round(el.scrollLeft / el.clientWidth))));
            }}
          >
            {slides.map((s, i) => (
              <section key={s.token} className="flex min-h-0 w-full flex-none snap-center flex-col items-center justify-center px-4 py-2">
                <div className="relative flex max-h-full max-w-full items-center justify-center">
                  <img
                    src={s.image}
                    alt={`Foto ${i + 1}`}
                    loading={i < 2 ? 'eager' : 'lazy'}
                    decoding="async"
                    onError={() => setBroken((prev) => new Set(prev).add(s.token))}
                    className="block h-auto max-h-[calc(100dvh-215px)] w-auto max-w-full rounded-lg bg-white shadow-2xl"
                  />
                  {s.qr && (
                    <div
                      className="absolute bottom-2 right-2 grid justify-items-center gap-0.5 rounded-xl bg-white p-1.5 text-[10px] font-bold text-neutral-800 shadow-lg"
                    >
                      <img src={s.qr} alt={`QR foto ${i + 1}`} className="block h-auto w-[min(26vw,104px)]" />
                      <span>Scan QR</span>
                    </div>
                  )}
                </div>
                <a
                  href={s.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex min-h-12 items-center justify-center rounded-2xl bg-white px-6 text-base font-bold text-neutral-900 shadow-lg"
                >
                  Simpan foto
                </a>
              </section>
            ))}
          </div>
          <button
            type="button"
            aria-label="Sebelumnya"
            onClick={() => go(index - 1)}
            className="fixed left-2 top-1/2 hidden h-11 w-11 -translate-y-1/2 rounded-full bg-black/45 text-2xl [@media(pointer:fine)]:block"
          >
            ‹
          </button>
          <button
            type="button"
            aria-label="Berikutnya"
            onClick={() => go(index + 1)}
            className="fixed right-2 top-1/2 hidden h-11 w-11 -translate-y-1/2 rounded-full bg-black/45 text-2xl [@media(pointer:fine)]:block"
          >
            ›
          </button>
        </>
      )}
    </div>
  );
}
