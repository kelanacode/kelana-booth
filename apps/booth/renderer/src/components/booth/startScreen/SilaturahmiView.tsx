import React, { useEffect, useRef, useState } from 'react';
import type { BoothBackground, BoothCopywriting, BoothTheme } from '@photo-booth/types';
import { withAlpha } from '../../../lib/appearance';
import { KelanaLogo } from '../../brand/KelanaLogo';
import { SetupGearButton } from './StartScreenParts';

/**
 * "Silaturahmi · Formal" start screen (Silaturahmi Putra-Putri Kiai, Buntet
 * Pesantren). Follows the event banner and photo frame: a soft blue sky with a
 * faded building along the bottom, leaf clusters in two corners, the sponsor
 * logos on a white card, the event title in brown and the live camera in a
 * white card with a green line.
 *
 * Colors come from the theme (title = foreground, pill and CTA = action,
 * green line = secondary, lime accent = tertiary, gold dots = accent, card =
 * card, sky = background/surface). Copy mapping:
 *   bumperBrand      → the title
 *   bumperCaption1   → the line under the title, between dot ornaments
 *   bumperCaption2   → the green pill
 *   bumperCaption3   → the small spaced line under the pill
 *   bumperTapToStart → the call to action
 */

export interface SilaturahmiViewProps {
  copy: BoothCopywriting;
  theme: BoothTheme;
  /** Sample photos for the camera card when there is no live camera (admin preview). */
  photos: string[];
  /** Live camera for the camera card (the booth passes StartCameraFeed). */
  cameraFeed?: React.ReactNode;
  /** The appearance background; an image replaces the drawn sky. */
  background?: BoothBackground;
  onAdvance?: () => void;
  onOpenPin?: () => void;
}

const ART = `${import.meta.env.BASE_URL}art/`;
const FONT = "'Poppins', 'Segoe UI', system-ui, sans-serif";
const FONT_HREF = 'https://fonts.googleapis.com/css2?family=Poppins:wght@500;600;700;800&display=swap';

const usePoppins = (): void => {
  useEffect(() => {
    if (document.querySelector(`link[href="${FONT_HREF}"]`)) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = FONT_HREF;
    document.head.appendChild(link);
  }, []);
};

/** Small "••● text ●••" ornament used around the subtitle. */
const Dots: React.FC<{ color: string; flip?: boolean }> = ({ color, flip }) => (
  <span aria-hidden="true" className="inline-flex items-center gap-[0.6cqmin]" style={{ flexDirection: flip ? 'row-reverse' : 'row' }}>
    <span className="block h-[0.7cqmin] w-[0.7cqmin] rounded-full" style={{ backgroundColor: color, opacity: 0.55 }} />
    <span className="block h-[0.9cqmin] w-[0.9cqmin] rounded-full" style={{ backgroundColor: color, opacity: 0.8 }} />
    <span className="block h-[1.3cqmin] w-[1.3cqmin] rounded-full" style={{ backgroundColor: color }} />
  </span>
);

export const SilaturahmiView: React.FC<SilaturahmiViewProps> = ({
  copy,
  theme,
  photos,
  cameraFeed,
  background,
  onAdvance,
  onOpenPin,
}) => {
  usePoppins();
  const rootRef = useRef<HTMLDivElement>(null);
  const [portrait, setPortrait] = useState(false);
  const [slide, setSlide] = useState(0);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const measure = () => setPortrait(el.clientHeight > el.clientWidth * 1.05);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (cameraFeed || photos.length < 2) return;
    const timer = window.setInterval(() => setSlide((i) => (i + 1) % photos.length), 4800);
    return () => window.clearInterval(timer);
  }, [photos.length, cameraFeed]);

  const imageBg = background?.type === 'image' && background.imageUrl ? background.imageUrl : null;
  const title = (copy.bumperBrand || '').trim();
  // Break the title into two balanced lines at the space nearest the middle.
  const titleLines = (() => {
    const words = title.split(/\s+/).filter(Boolean);
    if (words.length < 3) return [title];
    let best = 1;
    let bestDiff = Infinity;
    for (let i = 1; i < words.length; i += 1) {
      const diff = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = i;
      }
    }
    return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
  })();

  const camera = (
    <div
      className="relative overflow-hidden rounded-[2.2cqmin] p-[1.1cqmin]"
      style={{
        backgroundColor: theme.card,
        boxShadow: `0 2.4cqmin 5cqmin ${withAlpha(theme.deep, 0.22)}, 0 0.4cqmin 1cqmin ${withAlpha(theme.deep, 0.12)}`,
        width: portrait ? '84cqw' : '46cqw',
        maxWidth: portrait ? '84cqw' : '62cqh',
      }}
    >
      <div
        className="relative aspect-[4/3] w-full overflow-hidden rounded-[1.4cqmin]"
        style={{ outline: `0.55cqmin solid ${theme.secondary}`, outlineOffset: '-0.55cqmin', backgroundColor: theme.surface }}
      >
        {cameraFeed ? (
          <div className="absolute inset-0">{cameraFeed}</div>
        ) : (
          photos.map((src, i) => (
            <img
              key={src}
              src={src}
              alt=""
              className="absolute inset-0 h-full w-full object-cover transition-opacity duration-1000"
              style={{ opacity: i === slide ? 1 : 0 }}
            />
          ))
        )}
        <div
          className="pointer-events-none absolute inset-0 rounded-[1.4cqmin]"
          style={{ boxShadow: `inset 0 0 0 0.55cqmin ${theme.secondary}, inset 0 0 0 0.9cqmin ${withAlpha(theme.card, 0.85)}` }}
        />
        <span
          className="absolute left-[2cqmin] top-[2cqmin] inline-flex items-center gap-[0.8cqmin] rounded-full px-[1.6cqmin] py-[0.5cqmin] text-[1.5cqmin] font-semibold uppercase tracking-[0.18em]"
          style={{ backgroundColor: withAlpha(theme.card, 0.9), color: theme.foreground }}
        >
          <span className="pb-sil-live block h-[1cqmin] w-[1cqmin] rounded-full" style={{ backgroundColor: theme.destructive }} />
          Live
        </span>
      </div>
    </div>
  );

  const cta = (
    <span
      className="pb-cta-pulse inline-flex items-center gap-[1.2cqmin] rounded-full px-[4.4cqmin] py-[1.7cqmin] text-[2.9cqmin] font-bold uppercase tracking-[0.12em]"
      style={{
        backgroundColor: theme.action,
        color: theme.actionForeground,
        boxShadow: `0 0.9cqmin 0 ${theme.deep}22, 0 1.6cqmin 3.2cqmin ${withAlpha(theme.action, 0.35)}`,
        border: `0.35cqmin solid ${withAlpha(theme.card, 0.7)}`,
      }}
    >
      {copy.bumperTapToStart || 'Sentuh untuk mulai'}
      <svg viewBox="0 0 24 24" className="h-[2.8cqmin] w-[2.8cqmin]" aria-hidden="true">
        <path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );

  const vendor = (
    <span className="inline-flex items-center gap-[1.2cqmin] text-[1.6cqmin] font-medium uppercase tracking-[0.22em]" style={{ color: withAlpha(theme.foreground, 0.7) }}>
      photobooth by
      <KelanaLogo className="h-[3.2cqmin] w-auto" />
    </span>
  );

  const textBlock = (
    <div className={`flex flex-col items-center text-center ${portrait ? 'gap-[1.6cqmin]' : 'gap-[1.8cqmin]'}`}>
      <div
        className="rounded-[1.8cqmin] px-[2.4cqmin] py-[1.3cqmin]"
        style={{ backgroundColor: withAlpha(theme.card, 0.92), boxShadow: `0 0.8cqmin 2.4cqmin ${withAlpha(theme.deep, 0.12)}` }}
      >
        <img
          src={`${ART}silaturahmi-logos.png`}
          alt="Hosted by, organized by, supported by"
          className="block w-auto"
          style={{ height: portrait ? '6.4cqmin' : '6cqmin', mixBlendMode: 'multiply' }}
        />
      </div>

      <h1
        className="m-0 font-extrabold uppercase leading-[1.06]"
        style={{
          color: theme.foreground,
          fontSize: portrait ? '7.4cqmin' : '6.6cqmin',
          letterSpacing: '0.01em',
          textShadow: `0 0.3cqmin 0 ${withAlpha(theme.card, 0.9)}, 0 0.8cqmin 2cqmin ${withAlpha(theme.deep, 0.12)}`,
        }}
      >
        {titleLines.map((line) => (
          <span key={line} className="block">
            {line}
          </span>
        ))}
      </h1>

      {copy.bumperCaption1 && (
        <div className="flex items-center gap-[1.6cqmin] text-[3cqmin] font-semibold" style={{ color: theme.foreground }}>
          <Dots color={theme.accent} />
          {copy.bumperCaption1}
          <Dots color={theme.accent} flip />
        </div>
      )}

      {copy.bumperCaption2 && (
        <span
          className="inline-flex items-center rounded-full px-[3.6cqmin] py-[1cqmin] text-[2.6cqmin] font-bold"
          style={{
            backgroundColor: theme.secondary,
            color: theme.card,
            boxShadow: `inset 0 -0.4cqmin 0 ${withAlpha(theme.deep, 0.18)}, 0 0 0 0.4cqmin ${withAlpha(theme.tertiary, 0.55)}`,
          }}
        >
          {copy.bumperCaption2}
        </span>
      )}

      {copy.bumperCaption3 && (
        <span className="text-[1.9cqmin] font-semibold uppercase tracking-[0.32em]" style={{ color: withAlpha(theme.foreground, 0.78) }}>
          {copy.bumperCaption3}
        </span>
      )}
    </div>
  );

  return (
    <div
      ref={rootRef}
      role="button"
      tabIndex={0}
      onClick={onAdvance}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') onAdvance?.();
      }}
      className="pb-screen relative h-full w-full cursor-pointer select-none overflow-hidden"
      style={{ fontFamily: FONT, backgroundColor: theme.background }}
    >
      {/* Sky */}
      {imageBg ? (
        <img src={imageBg} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <>
          <div
            className="absolute inset-0"
            style={{
              background: `radial-gradient(120% 80% at 50% 0%, ${theme.card} 0%, ${withAlpha(theme.card, 0)} 55%), linear-gradient(180deg, ${theme.background} 0%, ${theme.surface} 70%, ${theme.card} 100%)`,
            }}
          />
          <img
            src={`${ART}silaturahmi-building.jpg`}
            alt=""
            className="pointer-events-none absolute bottom-0 left-1/2 w-[120cqw] max-w-none -translate-x-1/2 object-cover"
            style={{
              height: portrait ? '30cqh' : '38cqh',
              opacity: 0.5,
              mixBlendMode: 'multiply',
              WebkitMaskImage: 'linear-gradient(180deg, transparent 0%, #000 45%, #000 80%, transparent 100%)',
              maskImage: 'linear-gradient(180deg, transparent 0%, #000 45%, #000 80%, transparent 100%)',
            }}
          />
          {/* Soft light */}
          {[
            [18, 22, 14],
            [78, 14, 10],
            [64, 70, 16],
            [10, 76, 9],
          ].map(([x, y, s], i) => (
            <span
              key={i}
              aria-hidden="true"
              className="pb-sil-float pointer-events-none absolute rounded-full"
              style={{
                left: `${x}cqw`,
                top: `${y}cqh`,
                width: `${s}cqmin`,
                height: `${s}cqmin`,
                background: `radial-gradient(circle, ${withAlpha(theme.card, 0.75)} 0%, ${withAlpha(theme.card, 0)} 70%)`,
                animationDelay: `${i * -2.3}s`,
              }}
            />
          ))}
        </>
      )}

      {/* Leaves */}
      <img
        src={`${ART}silaturahmi-leaves-tl.png`}
        alt=""
        className="pb-sil-sway pointer-events-none absolute left-0 top-0 z-[5] origin-top-left"
        style={{ width: portrait ? '46cqw' : '27cqmax', maxWidth: 'none' }}
      />
      <img
        src={`${ART}silaturahmi-leaves-br.png`}
        alt=""
        className="pb-sil-sway-alt pointer-events-none absolute bottom-0 right-0 z-[5] origin-bottom-right"
        style={{ height: portrait ? '44cqh' : '78cqh', maxWidth: 'none' }}
      />

      {/* Content */}
      {portrait ? (
        <div className="relative z-10 flex h-full w-full flex-col items-center justify-between px-[6cqw] pb-[4cqh] pt-[7cqh]">
          {textBlock}
          {camera}
          <div className="flex flex-col items-center gap-[2.4cqmin]">
            {cta}
            {vendor}
          </div>
        </div>
      ) : (
        <div className="relative z-10 flex h-full w-full items-center justify-center gap-[5cqw] px-[7cqw]">
          <div className="flex max-w-[44cqw] flex-col items-center gap-[3.6cqmin]">
            {textBlock}
            {cta}
            {vendor}
          </div>
          {camera}
        </div>
      )}

      <SetupGearButton onOpenPin={onOpenPin} color={theme.foreground} border={withAlpha(theme.foreground, 0.35)} />
    </div>
  );
};

export default SilaturahmiView;
