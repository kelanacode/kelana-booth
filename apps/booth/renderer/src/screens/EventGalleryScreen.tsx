import { useEffect, useRef, useState } from 'react';
import { GALLERY_URL } from '../config';
import { supabase } from '../lib/supabase';
import { generateQrDataUrl } from '../utils/qr';

interface Slide {
  token: string;
  image: string;
  link: string;
}

type State = { status: 'loading' } | { status: 'missing' } | { status: 'ready'; name: string; slides: Slide[] };

/** Slides kept downloaded on each side of the one on screen (next / previous only until it has loaded). */
const KEEP_AROUND = 2;

/**
 * One slide. The photo is a full print sheet (about 2 MB), so it is fetched only
 * when `active`; until then, and while it downloads, a placeholder holds its
 * place. The QR and the save button work without waiting for the photo.
 */
function GallerySlide({
  slide,
  number,
  active,
  onLoaded,
  onBroken,
}: {
  slide: Slide;
  number: number;
  active: boolean;
  onLoaded: () => void;
  onBroken: () => void;
}) {
  const [loaded, setLoaded] = useState(false);
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    if (!active) {
      // The photo is unmounted: show the placeholder again until it is back.
      setLoaded(false);
      return;
    }
    let cancelled = false;
    generateQrDataUrl(slide.link, 240)
      .then((url) => !cancelled && setQr(url))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [active, slide.link]);

  return (
    <section className="flex min-h-0 w-full flex-none snap-center flex-col items-center justify-center px-4 py-2">
      <div className="relative flex max-h-full max-w-full items-center justify-center">
        {!loaded && (
          <div className="grid aspect-[2/3] h-[calc(100dvh-215px)] max-w-full place-items-center rounded-lg bg-white/5">
            <span
              role="status"
              aria-label="Memuat foto"
              className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-white/80"
            />
          </div>
        )}
        {active && (
          <img
            src={slide.image}
            alt={`Foto ${number}`}
            decoding="async"
            onLoad={() => {
              setLoaded(true);
              onLoaded();
            }}
            onError={onBroken}
            className={`h-auto max-h-[calc(100dvh-215px)] w-auto max-w-full rounded-lg bg-white shadow-2xl ${
              loaded ? 'block' : 'invisible absolute'
            }`}
          />
        )}
        {qr && (
          <div className="absolute bottom-2 right-2 grid justify-items-center gap-0.5 rounded-xl bg-white p-1.5 text-[10px] font-bold text-neutral-800 shadow-lg">
            <img src={qr} alt={`QR foto ${number}`} className="block h-auto w-[min(26vw,104px)]" />
            <span>Scan QR</span>
          </div>
        )}
      </div>
      <a
        href={slide.link}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 inline-flex min-h-12 items-center justify-center rounded-2xl bg-white px-6 text-base font-bold text-neutral-900 shadow-lg"
      >
        Simpan foto
      </a>
    </section>
  );
}

/**
 * Public event gallery, hosted by the web app at /gallery/:slugOrId: a swipeable
 * slideshow of every framed result of the event, each with a QR to the guest's
 * own gallery page. Sessions come from the anon-callable event_gallery() RPC;
 * the images are served by the gallery worker (R2).
 */
export function EventGalleryScreen({ eventKey }: { eventKey: string }) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [broken, setBroken] = useState<Set<string>>(new Set());
  const [loaded, setLoaded] = useState<Set<string>>(new Set());
  const [index, setIndex] = useState(0);
  /** The slide the guest stopped at: photos swiped past quickly are never fetched. */
  const [settled, setSettled] = useState(0);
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
      const slides = sessions.map(
        ({ token }): Slide => ({
          token,
          image: `${GALLERY_URL}/d/${token}/framed.png`,
          link: `${GALLERY_URL}/p/${token}`,
        }),
      );
      setState({ status: 'ready', name: data.name ?? '', slides });
    })();
    return () => {
      cancelled = true;
    };
  }, [eventKey]);

  const slides = state.status === 'ready' ? state.slides.filter((s) => !broken.has(s.token)) : [];

  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(index), 150);
    return () => window.clearTimeout(timer);
  }, [index]);

  // The photo on screen goes first; its neighbours follow once it is there.
  const current = slides[settled];
  const currentLoaded = current !== undefined && loaded.has(current.token);
  const isActive = (i: number, token: string) => {
    const distance = Math.abs(i - settled);
    if (distance === 0) return true;
    return distance <= KEEP_AROUND && (loaded.has(token) || (distance === 1 && currentLoaded));
  };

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
              <GallerySlide
                key={s.token}
                slide={s}
                number={i + 1}
                active={isActive(i, s.token)}
                onLoaded={() => setLoaded((prev) => new Set(prev).add(s.token))}
                onBroken={() => setBroken((prev) => new Set(prev).add(s.token))}
              />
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
