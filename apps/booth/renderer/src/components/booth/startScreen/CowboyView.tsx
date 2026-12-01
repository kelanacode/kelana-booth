import React, { useEffect, useRef, useState } from 'react';
import type { BoothBackground, BoothCopywriting, BoothTheme } from '@photo-booth/types';
import { withAlpha } from '../../../lib/appearance';
import { KelanaLogo } from '../../brand/KelanaLogo';
import { SetupGearButton } from './StartScreenParts';
import { Barrel, CowboyHat, Grain, LassoLoop, RopeRing } from './CowboyOrnaments';
import CowboyCouple from './CowboyCouple';

/**
 * "Last Rodeo" start screen: an American-western wedding attract loop in the
 * client's palette (cream + khaki brown). Three looks share one layout:
 *  - light:   sunset desert, brass belt-buckle camera frame (warm, bright)
 *  - dark:    night desert under string lights, saloon-sign camera frame
 *  - neutral: white paper with a WANTED-poster camera frame (white dominant)
 *
 * Copy mapping:
 *   bumperBrand    → "RnY" (big, on top)
 *   bumperCaption1 → "Last Rodeo" (below)
 *   bumperCaption2 → the couple's names
 *   bumperCaption3 → optional date line
 */

export type CowboyVariant = 'light' | 'dark' | 'neutral';

export interface CowboyViewProps {
  variant: CowboyVariant;
  copy: BoothCopywriting;
  theme: BoothTheme;
  /** Sample photos for the window when there is no live camera (admin preview). */
  photos: string[];
  /** Live camera shown in the window (the booth passes StartCameraFeed). */
  cameraFeed?: React.ReactNode;
  /** Unused by the cowboy looks (they paint their own backdrop); kept for the shared start-screen props. */
  background?: BoothBackground;
  onAdvance?: () => void;
  onOpenPin?: () => void;
}

const HEAD_FONT = "'Rye', 'Alfa Slab One', 'Rockwell', 'Georgia', serif";
const SLAB_FONT = "'Alfa Slab One', 'Rockwell', 'Georgia', serif";
const TYPE_FONT = "'Special Elite', 'Courier New', monospace";
const FONT_HREF =
  'https://fonts.googleapis.com/css2?family=Rye&family=Alfa+Slab+One&family=Special+Elite&display=swap';

const useCowboyFonts = () => {
  useEffect(() => {
    if (document.querySelector(`link[href="${FONT_HREF}"]`)) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = FONT_HREF;
    document.head.appendChild(link);
  }, []);
};

const Star: React.FC<{ size: string; color: string }> = ({ size, color }) => (
  <svg viewBox="0 0 24 24" style={{ width: size, height: size }} aria-hidden="true">
    <path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.7 7-6.3-3.8-6.3 3.8 1.7-7L2 9.2l7.1-.6z" fill={color} />
  </svg>
);

const Cactus: React.FC<{ color: string; className?: string; style?: React.CSSProperties }> = ({ color, className, style }) => (
  <svg viewBox="0 0 60 120" className={className} style={style} aria-hidden="true">
    <rect x="24" y="8" width="13" height="108" rx="6.5" fill={color} />
    <path d="M24 70 H14 a5 5 0 0 1 -5 -5 V44 a6 6 0 0 1 12 0 V58 H24z" fill={color} />
    <path d="M37 56 H47 a5 5 0 0 0 5 -5 V30 a6 6 0 0 0 -12 0 V44 H37z" fill={color} />
  </svg>
);

/** A reproducible spread of numbers in [0, 1) so decor never jumps between renders. */
const seq = (n: number, seed: number): number[] => {
  let s = seed;
  return Array.from({ length: n }, () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  });
};
const SR = seq(120, 17);
const STARS: Array<[number, number, number]> = Array.from({ length: 40 }, (_, i) => [SR[i * 3] * 100, SR[i * 3 + 1] * 100, SR[i * 3 + 2]]);

/** Bulbs along two sagging wires (quadratic curves matching the SVG path). */
const quad = (p0: [number, number], p1: [number, number], p2: [number, number], t: number): [number, number] => [
  (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t ** 2 * p2[0],
  (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t ** 2 * p2[1],
];
const LIGHT_BULBS: Array<[number, number]> = [
  ...Array.from({ length: 9 }, (_, i) => quad([-20, 14], [400, 150], [820, 22], (i + 0.5) / 9)),
  ...Array.from({ length: 9 }, (_, i) => quad([820, 22], [1220, 150], [1620, 14], (i + 0.5) / 9)),
];

export const CowboyView: React.FC<CowboyViewProps> = ({
  variant: tone,
  copy,
  theme,
  photos,
  cameraFeed,
  onAdvance,
  onOpenPin,
}) => {
  useCowboyFonts();
  // Internal looks: light = desert sunset, neutral = poster, dark = night.
  const variant = tone === 'light' ? 'desert' : tone === 'neutral' ? 'poster' : 'photo';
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

  const brown = theme.primary; // #64563C
  const leather = theme.secondary;
  const cream = theme.background;
  const paper = theme.card;
  const sand = theme.surface;
  const deep = theme.deep;
  const isPhoto = variant === 'photo';
  /** Lettering colour on the night backdrop (the dark theme's own background is dark). */
  const onDark = '#F5EFE0';

  // Text colour sits on paper (poster/photo card) or on the pale desert sky.
  const clay = theme.tertiary; // #C97B4A
  const apricot = theme.accent; // #E3A56A
  // On the pale-peach desert sky the darker brown keeps the lettering at 6:1.
  const ink = variant === 'desert' ? leather : isPhoto ? onDark : brown;

  const windowShape: React.CSSProperties =
    variant === 'desert'
      ? { borderRadius: '50%' }
      : { borderRadius: variant === 'poster' ? '0.6cqmin' : '0.4cqmin' };

  // ---- camera / photo window ----
  const windowInner = (
    <div
      className="relative h-full w-full overflow-hidden"
      style={{ ...windowShape, backgroundColor: deep, boxShadow: `inset 0 0 3cqmin ${withAlpha(deep, 0.45)}` }}
    >
      {cameraFeed ??
        photos.map((src, i) => (
          <img
            key={src + i}
            src={src}
            alt=""
            draggable={false}
            className="pb-kenburns absolute inset-0 h-full w-full object-cover transition-opacity duration-[1600ms] ease-in-out"
            style={{ opacity: i === slide ? 1 : 0, filter: 'sepia(0.35) saturate(0.85) contrast(1.02)' }}
          />
        ))}
      {/* glass: a soft diagonal sheen over the live view */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: 'linear-gradient(115deg, rgba(255,255,255,0.2) 0%, rgba(255,255,255,0.05) 30%, rgba(255,255,255,0) 42%)' }}
      />
      {/* warm leather grade so any guest photo sits inside the palette */}
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(180deg, ${withAlpha(brown, 0.1)}, transparent 40%, ${withAlpha(deep, 0.3)})` }}
      />
    </div>
  );

  const orn = { brown, leather, sand: apricot };

  const windowFrame =
    variant === 'poster' ? (
      // A WANTED poster holding the live camera, roped in with a lasso.
      <div className="relative h-full w-full" style={{ filter: `drop-shadow(0 1.6cqmin 2.2cqmin ${withAlpha(deep, 0.35)})` }}>
        <div
          className="absolute inset-0 flex flex-col items-center"
          style={{ backgroundColor: '#FBF3DE', border: `0.7cqmin solid ${ink}`, padding: '1.6cqmin 1.8cqmin 1.4cqmin', boxShadow: `inset 0 0 4cqmin ${withAlpha('#9A6B3E', 0.35)}` }}
        >
          <Grain kind="paper" opacity={0.35} />
          <div className="flex items-center gap-[1.4cqmin]">
            <Star size="2cqmin" color={clay} />
            <span className="text-[1.9cqmin] uppercase" style={{ fontFamily: TYPE_FONT, letterSpacing: '0.4em', color: ink }}>
              dead or alive
            </span>
            <Star size="2cqmin" color={clay} />
          </div>
          <span className="mt-[0.4cqmin] text-[9.4cqmin] uppercase leading-none" style={{ fontFamily: HEAD_FONT, color: ink, letterSpacing: '0.06em' }}>
            Wanted
          </span>
          <div className="relative mt-[1.2cqmin] w-full flex-1" style={{ boxShadow: `0 0 0 0.3cqmin ${ink}` }}>
            {windowInner}
          </div>
          <span className="mt-[1.4cqmin] text-[3cqmin] uppercase leading-none" style={{ fontFamily: TYPE_FONT, letterSpacing: '0.3em', color: ink }}>
            {copy.bumperCaption2}
          </span>
        </div>
        {/* lasso: a rope band round the poster, with the loop and tail at the bottom corner */}
        <RopeRing {...orn} radius="0.8cqmin" inset="-1.4cqmin" thickness="1.3cqmin" />
        <LassoLoop {...orn} width="15cqmin" className="absolute" style={{ right: '-6cqmin', bottom: '-5cqmin', transform: 'rotate(-8deg)' }} />
        <CowboyHat {...orn} width="21cqmin" className="absolute" style={{ left: '-5cqmin', top: '-9.5cqmin', transform: 'rotate(-13deg)' }} />
      </div>
    ) : variant === 'desert' ? (
      // A rodeo belt buckle on its leather strap: brass ring, engraved rim, rivets, the camera in the oval.
      <div className="relative h-full w-full" style={{ filter: `drop-shadow(0 1.8cqmin 2.4cqmin ${withAlpha(deep, 0.4)})` }}>
        <div
          className="absolute"
          style={{
            left: '-14%',
            right: '-14%',
            top: '30%',
            bottom: '30%',
            borderRadius: '1cqmin',
            background: 'linear-gradient(180deg, #8A5438 0%, #6B4129 55%, #5A3626 100%)',
            boxShadow: `inset 0 0.5cqmin 0.4cqmin ${withAlpha('#FFFFFF', 0.22)}, inset 0 -0.9cqmin 0.9cqmin ${withAlpha('#000000', 0.4)}`,
            overflow: 'hidden',
          }}
        >
          <Grain kind="leather" opacity={0.7} />
          {['top-[14%]', 'bottom-[14%]'].map((pos) => (
            <span key={pos} className={`absolute inset-x-[2%] ${pos}`} style={{ borderTop: `0.4cqmin dashed ${withAlpha(apricot, 0.75)}` }} />
          ))}
        </div>
        <div
          className="absolute inset-0"
          style={{
            borderRadius: '50%',
            padding: '2.4cqmin',
            background: `conic-gradient(from 210deg, #F6D898, #C98A3E, #F1C57A, #B77A33, #F6D898)`,
            boxShadow: `0 0 0 0.5cqmin ${leather}, inset 0 0.5cqmin 0.6cqmin rgba(255,255,255,0.55), inset 0 -0.7cqmin 0.8cqmin rgba(90,50,10,0.55)`,
          }}
        >
          <div
            className="pointer-events-none absolute inset-0"
            style={{ borderRadius: '50%', background: 'radial-gradient(ellipse at 26% 16%, rgba(255,255,255,0.7), rgba(255,255,255,0) 38%)' }}
          />
          <div className="relative h-full w-full" style={{ borderRadius: '50%', padding: '1cqmin', background: leather, boxShadow: 'inset 0 0.5cqmin 0.8cqmin rgba(0,0,0,0.55)' }}>
            <div className="relative h-full w-full overflow-hidden" style={{ borderRadius: '50%' }}>
              {windowInner}
            </div>
          </div>
        </div>
        {/* rivets around the brass rim */}
        {Array.from({ length: 12 }, (_, i) => {
          const angle = (i / 12) * Math.PI * 2;
          return (
            <span
              key={i}
              className="absolute rounded-full"
              style={{
                left: `${50 + 48.2 * Math.cos(angle)}%`,
                top: `${50 + 48.2 * Math.sin(angle)}%`,
                width: '1.3cqmin',
                height: '1.3cqmin',
                transform: 'translate(-50%, -50%)',
                background: 'radial-gradient(circle at 35% 30%, #FFF4D6, #B77A33)',
              }}
            />
          );
        })}
        <CowboyHat {...orn} width="22cqmin" className="absolute left-1/2" style={{ top: '-8cqmin', transform: 'translateX(-50%) rotate(4deg)' }} />
        <LassoLoop {...orn} width="15cqmin" className="absolute" style={{ left: '-8%', bottom: '-6cqmin', transform: 'scaleX(-1) rotate(-6deg)' }} />
      </div>
    ) : (
      // photo: a saloon signboard hanging from two ropes, the camera on the board, the names on a plate
      <div className="relative h-full w-full" style={{ transform: 'rotate(-1.4deg)', filter: `drop-shadow(0 2cqmin 2.6cqmin ${withAlpha(deep, 0.5)})` }}>
        <svg className="absolute left-0 w-full" style={{ top: '-11cqmin', height: '11cqmin' }} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {[
            [14, 100, 50, 6],
            [86, 100, 50, 6],
          ].map(([x1, y1, x2, y2], i) => (
            <g key={i}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={brown} strokeWidth="6" vectorEffect="non-scaling-stroke" strokeLinecap="round" />
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={apricot} strokeWidth="6" strokeDasharray="1.5 5" vectorEffect="non-scaling-stroke" />
            </g>
          ))}
        </svg>
        <div
          className="absolute inset-0 flex flex-col"
          style={{
            padding: '2.4cqmin',
            border: `0.9cqmin solid #3B2A1B`,
            borderRadius: '0.8cqmin',
            background: 'repeating-linear-gradient(180deg, #96744F 0 32.5%, #3B2A1B 32.5% 33.2%, #84663F 33.2% 65.8%, #3B2A1B 65.8% 66.5%, #8F6D49 66.5% 100%)',
            boxShadow: 'inset 0 0.6cqmin 0.5cqmin rgba(255,230,190,0.28), inset 0 -0.9cqmin 1cqmin rgba(0,0,0,0.45)',
          }}
        >
          <Grain kind="wood" opacity={0.6} />
          <div className="relative w-full flex-1" style={{ boxShadow: `0 0 0 1cqmin ${paper}, 0 0 0 1.4cqmin #3B2A1B` }}>
            {windowInner}
          </div>
          <div className="mt-[2.8cqmin] self-center px-[3cqmin] py-[0.9cqmin]" style={{ backgroundColor: '#3B2A1B', borderRadius: '0.5cqmin' }}>
            <span className="text-[2.8cqmin] uppercase" style={{ fontFamily: TYPE_FONT, letterSpacing: '0.3em', color: apricot }}>
              {copy.bumperCaption2}
            </span>
          </div>
          {['left-[0.8cqmin] top-[0.8cqmin]', 'right-[0.8cqmin] top-[0.8cqmin]', 'left-[0.8cqmin] bottom-[0.8cqmin]', 'right-[0.8cqmin] bottom-[0.8cqmin]'].map((pos) => (
            <span key={pos} className={`absolute ${pos} h-[1cqmin] w-[1cqmin] rounded-full`} style={{ background: 'radial-gradient(circle at 35% 30%, #FFF4D6, #8A7048)', boxShadow: '0.2cqmin 0.3cqmin 0.3cqmin rgba(0,0,0,0.5)' }} />
          ))}
        </div>
        <CowboyHat {...orn} width="21cqmin" className="absolute left-1/2" style={{ top: '-17.5cqmin', transform: 'translateX(-50%) rotate(-3deg)' }} />
      </div>
    );

  const couple = (
    <div
      className={`pointer-events-none absolute ${portrait ? "z-[25]" : "z-[15]"}`}
      style={portrait ? { left: '1cqw', bottom: '1.5cqh' } : { left: '35cqw', bottom: '2.5cqh' }}
    >
      <CowboyCouple
        width={portrait ? '29cqmin' : '38cqmin'}
        brown={brown}
        leather={leather}
        rim={isPhoto ? '#FFC77A' : variant === 'poster' ? '#FFFFFF' : '#FFE2A6'}
        style={{ filter: `drop-shadow(0.6cqmin 0.9cqmin 1cqmin ${withAlpha(deep, 0.35)})` }}
      />
    </div>
  );

  /** Barrels stacked in a corner of the screen (two below, one on top). */
  const barrels = (
    <div className="pointer-events-none absolute z-10" style={portrait ? { right: '4cqw', bottom: '3cqh' } : { right: '2.5cqw', bottom: '4cqh' }}>
      <div className="relative" style={{ width: '19cqmin', height: '19cqmin' }}>
        <Barrel {...orn} width="9.5cqmin" className="absolute bottom-0 left-0" />
        <Barrel {...orn} width="9.5cqmin" className="absolute bottom-0 right-0" />
        <Barrel {...orn} width="9.5cqmin" className="absolute" style={{ left: '4.75cqmin', bottom: '8.4cqmin' }} />
      </div>
    </div>
  );

  // ---- lettering ----
  const lettering = (
    <div className={`relative z-20 flex flex-col ${portrait ? 'items-center text-center' : 'items-start text-left'}`}>
      {variant === 'poster' && (
        <div className="mb-[1.6cqmin] flex items-center gap-[1.6cqmin]">
          <Star size="2.6cqmin" color={clay} />
          <Star size="3.4cqmin" color={clay} />
          <Star size="2.6cqmin" color={clay} />
        </div>
      )}
      <h1
        className="leading-none"
        style={{
          fontFamily: variant === 'desert' ? SLAB_FONT : HEAD_FONT,
          fontSize: portrait ? '24cqmin' : '21cqmin',
          color: ink,
          letterSpacing: '0.02em',
          textShadow: isPhoto
            ? `0 0 4cqmin ${withAlpha(apricot, 0.5)}, 0.4cqmin 0.5cqmin 0 ${withAlpha('#000000', 0.5)}`
            : `0.5cqmin 0.5cqmin 0 ${withAlpha(sand, 0.9)}`,
        }}
      >
        {copy.bumperBrand}
      </h1>
      {/* ribbon: the second line, below the monogram */}
      <div
        className="relative mt-[2cqmin] px-[4cqmin] py-[1.4cqmin]"
        style={{ backgroundColor: isPhoto ? apricot : ink, clipPath: 'polygon(0 0, 100% 0, 96% 50%, 100% 100%, 0 100%, 4% 50%)' }}
      >
        <span
          className="block text-[5.4cqmin] uppercase leading-none"
          style={{ fontFamily: variant === 'desert' ? HEAD_FONT : SLAB_FONT, color: isPhoto ? '#2B2418' : cream, letterSpacing: '0.12em' }}
        >
          {copy.bumperCaption1}
        </span>
      </div>
      {variant === 'desert' && copy.bumperCaption2 && (
        <p className="mt-[2.4cqmin] text-[3cqmin] uppercase" style={{ fontFamily: TYPE_FONT, letterSpacing: '0.3em', color: ink }}>
          {copy.bumperCaption2}
        </p>
      )}
      {copy.bumperCaption3 && (
        <p className="mt-[1cqmin] text-[2.6cqmin] uppercase" style={{ fontFamily: TYPE_FONT, letterSpacing: '0.24em', color: withAlpha(ink, 0.85) }}>
          {copy.bumperCaption3}
        </p>
      )}
      <span
        className="pb-cta-pulse relative mt-[4.4cqmin] inline-flex items-center gap-[1.4cqmin] px-[4.4cqmin] py-[2cqmin] text-[2.8cqmin] uppercase"
        style={{
          fontFamily: TYPE_FONT,
          letterSpacing: '0.2em',
          color: theme.actionForeground,
          backgroundColor: theme.action,
          borderRadius: '0.6cqmin',
          boxShadow: `0 0 0 0.4cqmin ${isPhoto ? deep : cream}, 0 0 0 0.8cqmin ${theme.action}, 0 1.4cqmin 2.4cqmin ${withAlpha(deep, 0.35)}`,
        }}
      >
        <Star size="2.6cqmin" color={theme.actionForeground} />
        {copy.bumperTapToStart}
      </span>
    </div>
  );

  const vendorMark = (
    <div className="relative z-20 flex items-center gap-[1.2cqmin] opacity-70">
      <span className="text-[1.8cqmin] uppercase" style={{ fontFamily: TYPE_FONT, letterSpacing: '0.3em', color: isPhoto ? onDark : variant === 'desert' ? cream : ink }}>
        photobooth by
      </span>
      <KelanaLogo className="h-[3.2cqmin] w-auto" ink={isPhoto ? onDark : variant === 'desert' ? cream : ink} light={isPhoto || variant === 'desert' ? deep : cream} />
    </div>
  );

  // ---- backdrops ----
  const paperGrain = (
    <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.18] mix-blend-multiply" aria-hidden="true">
      <filter id="cw-grain">
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" />
        <feColorMatrix values="0 0 0 0 0.39  0 0 0 0 0.34  0 0 0 0 0.24  0 0 0 0.9 0" />
      </filter>
      <rect width="100%" height="100%" filter="url(#cw-grain)" />
    </svg>
  );

  const backdrop =
    variant === 'poster' ? (
      <>
        <div
          className="absolute inset-0"
          style={{ background: `radial-gradient(120% 90% at 50% 30%, #FFFFFF 0%, ${cream} 55%, ${withAlpha(sand, 0.9)} 100%)` }}
        />
        {paperGrain}
        {/* rope border: a twisted-stripe band inside a double rule */}
        <div className="pointer-events-none absolute inset-[2.2cqmin]" style={{ border: `0.35cqmin solid ${ink}` }} />
        <div
          className="pointer-events-none absolute inset-[3.6cqmin]"
          style={{
            padding: '1.1cqmin',
            background: `repeating-linear-gradient(60deg, ${ink} 0 0.7cqmin, ${sand} 0.7cqmin 1.4cqmin)`,
            WebkitMask: 'linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0)',
            mask: 'linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0)',
          }}
        />
        <div className="pointer-events-none absolute inset-[6cqmin]" style={{ border: `0.25cqmin solid ${withAlpha(ink, 0.6)}` }} />
      </>
    ) : variant === 'desert' ? (
      <>
        {/* sunset sky: cream → peach → apricot, like a screen-printed rodeo poster */}
        <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, #F6E3BF 0%, #F3CF98 34%, ${apricot} 68%, ${clay} 100%)` }} />
        {paperGrain}
        {/* sun */}
        <div
          className="absolute rounded-full"
          style={{
            left: portrait ? '50%' : '30%',
            top: portrait ? '32%' : '44%',
            width: portrait ? '80cqw' : '60cqh',
            height: portrait ? '80cqw' : '60cqh',
            transform: 'translate(-50%, -50%)',
            background: `radial-gradient(circle, #FFF1CF 0 38%, ${withAlpha('#FFE2A6', 0.8)} 39% 62%, ${withAlpha('#FFE2A6', 0.35)} 63% 80%, transparent 81%)`,
          }}
        />
        {/* birds */}
        {[[62, 16, 3.2], [70, 11, 2.4], [38, 9, 2.6]].map(([x, y, sz], i) => (
          <svg key={i} viewBox="0 0 24 10" className="absolute" style={{ left: `${x}%`, top: `${y}%`, width: `${sz}cqmin`, opacity: 0.7 }} aria-hidden="true">
            <path d="M1 8 C6 0 10 1 12 6 C14 1 18 0 23 8 C18 4 14 5 12 9 C10 5 6 4 1 8Z" fill={leather} />
          </svg>
        ))}
        {/* layered mesas and spires, light to dark */}
        {/* sun rays */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: `repeating-conic-gradient(from 0deg at ${portrait ? '50% 32%' : '30% 44%'}, rgba(255,244,210,0.16) 0 5deg, rgba(255,244,210,0) 5deg 13deg)`,
            WebkitMaskImage: `radial-gradient(circle at ${portrait ? '50% 32%' : '30% 44%'}, #000 0%, transparent 72%)`,
            maskImage: `radial-gradient(circle at ${portrait ? '50% 32%' : '30% 44%'}, #000 0%, transparent 72%)`,
          }}
        />
        <svg className="absolute inset-x-0 bottom-0 h-[52%] w-full" viewBox="0 0 1600 520" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="cw-m1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#F0C79A" /><stop offset="1" stopColor="#DDA070" /></linearGradient>
            <linearGradient id="cw-m2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#D9935F" /><stop offset="1" stopColor="#B96E47" /></linearGradient>
            <linearGradient id="cw-m3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#A9644A" /><stop offset="1" stopColor="#7E4630" /></linearGradient>
            <linearGradient id="cw-m4" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5A3A2A" /><stop offset="1" stopColor="#32201A" /></linearGradient>
            <linearGradient id="cw-haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FFE9C4" stopOpacity="0" /><stop offset="1" stopColor="#FFE9C4" stopOpacity=".5" /></linearGradient>
          </defs>
          <path d="M0 300 L60 300 L90 190 L130 150 L170 200 L200 300 L420 300 L470 210 L500 130 L540 220 L590 300 L860 300 L900 220 L940 170 L990 230 L1030 300 L1300 300 L1340 200 L1380 110 L1430 210 L1470 300 L1600 300 V520 H0Z" fill="url(#cw-m1)" />
          <rect y="120" width="1600" height="190" fill="url(#cw-haze)" />
          <path d="M0 360 L230 360 L270 270 L520 270 L560 360 L800 360 L850 300 L1010 300 L1060 360 L1290 360 L1330 250 L1520 250 L1560 360 L1600 360 V520 H0Z" fill="url(#cw-m2)" />
          <rect y="230" width="1600" height="140" fill="url(#cw-haze)" opacity=".6" />
          <path d="M0 420 C260 380 520 440 820 410 S1340 380 1600 420 V520 H0Z" fill="url(#cw-m3)" />
          <path d="M0 470 C300 445 560 490 860 465 S1360 440 1600 475 V520 H0Z" fill="url(#cw-m4)" />
        </svg>
        {!portrait && <Cactus color="#4A2F22" className="absolute bottom-[4%] left-[1%] h-[22%]" />}
      </>
    ) : (
      <>
        {/* night sky */}
        <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, #100B08 0%, #1D140D 40%, #36251A 74%, #5A3A24 100%)' }} />
        {STARS.map(([x, y, r], i) => (
          <span
            key={i}
            className="absolute rounded-full"
            style={{ left: `${x}%`, top: `${y * 0.55}%`, width: `${0.25 + r * 0.45}cqmin`, height: `${0.25 + r * 0.45}cqmin`, backgroundColor: '#FFF1CF', opacity: 0.35 + r * 0.55 }}
          />
        ))}
        {/* moon (landscape only: in portrait the sign hangs where it would be) */}
        <div
          className={`absolute rounded-full ${portrait ? 'hidden' : ''}`}
          style={{
            left: portrait ? '74%' : '20%',
            top: portrait ? '15%' : '22%',
            width: '13cqmin',
            height: '13cqmin',
            transform: 'translate(-50%, -50%)',
            background: 'radial-gradient(circle at 38% 34%, #FFF6DC 0 55%, #F0D9A8 100%)',
            boxShadow: `0 0 6cqmin 2cqmin ${withAlpha('#FFE2A6', 0.35)}`,
          }}
        />
        {/* dark mesas with a warm rim light on their upper edges */}
        <svg className="absolute inset-x-0 bottom-0 h-[50%] w-full" viewBox="0 0 1600 500" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="cw-n1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4A3322" /><stop offset="1" stopColor="#2A1C13" /></linearGradient>
            <linearGradient id="cw-n2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2F2016" /><stop offset="1" stopColor="#1A100A" /></linearGradient>
            <linearGradient id="cw-n3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1E140D" /><stop offset="1" stopColor="#0E0805" /></linearGradient>
          </defs>
          <path d="M0 290 L60 290 L90 180 L130 140 L170 190 L200 290 L420 290 L470 200 L500 120 L540 210 L590 290 L860 290 L900 210 L940 160 L990 220 L1030 290 L1300 290 L1340 190 L1380 100 L1430 200 L1470 290 L1600 290 V500 H0Z" fill="url(#cw-n1)" />
          <path d="M90 180 L130 140 L170 190 M470 200 L500 120 L540 210 M900 210 L940 160 L990 220 M1340 190 L1380 100 L1430 200" stroke="#E3A56A" strokeOpacity=".4" strokeWidth="2" fill="none" />
          <path d="M0 350 L230 350 L270 262 L520 262 L560 350 L800 350 L850 290 L1010 290 L1060 350 L1290 350 L1330 240 L1520 240 L1560 350 L1600 350 V500 H0Z" fill="url(#cw-n2)" />
          <path d="M0 420 C260 380 520 440 820 410 S1340 380 1600 420 V500 H0Z" fill="url(#cw-n3)" />
        </svg>
        {!portrait && <Cactus color="#120B07" className="absolute bottom-[4%] left-[1%] h-[22%]" />}
        {/* warm ground glow from the string lights */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: `radial-gradient(60% 34% at ${portrait ? '50% 100%' : '48% 100%'}, ${withAlpha(apricot, 0.32)}, transparent 70%)` }}
        />
        {/* string lights across the top */}
        <svg className="pointer-events-none absolute inset-x-0 top-0 h-[16%] w-full" viewBox="0 0 1600 160" preserveAspectRatio="none" aria-hidden="true">
          <path d="M-20 14 Q 400 150 820 22 Q 1220 150 1620 14" stroke="#2A1C13" strokeWidth="3" fill="none" />
          {LIGHT_BULBS.map(([x, y], i) => (
            <g key={i}>
              <circle cx={x} cy={y + 8} r="22" fill="#E3A56A" opacity=".22" />
              <circle cx={x} cy={y + 8} r="8" fill="#FFE2A6" />
            </g>
          ))}
        </svg>
      </>
    );

  // Lettering sits straight on every backdrop (the night sky is dark enough to carry it).
  const textBlock = lettering;

  return (
    <div
      ref={rootRef}
      onClick={onAdvance}
      className={`pb-screen relative h-full w-full select-none overflow-hidden ${onAdvance ? 'cursor-pointer' : ''}`}
      style={{ backgroundColor: cream, color: ink }}
    >
      {backdrop}

      {portrait ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-[4cqh] px-[8cqw] py-[7cqh]">
          <div
            className="relative shrink-0"
            style={{ width: variant === 'poster' ? 'min(76cqw,44cqh)' : 'min(78cqw,50cqh)', aspectRatio: variant === 'poster' ? '1 / 1.05' : variant === 'photo' ? '4 / 3.4' : '4 / 3' }}
          >
            {windowFrame}
          </div>
          {textBlock}
          {vendorMark}
        </div>
      ) : (
        <>
          <div className="absolute left-[7cqw] top-1/2 w-[40cqw] -translate-y-1/2">{textBlock}</div>
          <div
            className={`absolute right-[7cqw] -translate-y-1/2 ${variant === 'photo' ? 'top-[56%]' : 'top-1/2'}`}
            style={{ width: variant === 'poster' ? 'min(40cqw,66cqh)' : 'min(46cqw,76cqh)', aspectRatio: variant === 'poster' ? '1 / 1.05' : variant === 'photo' ? '4 / 3.4' : '4 / 3' }}
          >
            <div style={{ perspective: '1800px', height: '100%' }}>
              <div style={{ height: '100%', transform: 'rotateY(-7deg) rotateX(1.5deg)' }}>{windowFrame}</div>
            </div>
          </div>
          <div className="absolute bottom-[5cqh] left-[8cqw] z-20">{vendorMark}</div>
        </>
      )}

      {barrels}
      {couple}

      <SetupGearButton onOpenPin={onOpenPin} color={isPhoto ? onDark : ink} border={withAlpha(isPhoto ? onDark : ink, 0.4)} />
    </div>
  );
};

export default CowboyView;
