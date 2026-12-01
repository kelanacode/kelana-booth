import React, { useEffect, useRef, useState } from 'react';
import type { BoothBackground, BoothCopywriting, BoothTheme } from '@photo-booth/types';
import { withAlpha } from '../../../lib/appearance';
import { KelanaLogo } from '../../brand/KelanaLogo';
import { SetupGearButton } from './StartScreenParts';
import { Barrel, CowboyHat, LassoLoop, RopeRing } from './CowboyOrnaments';

/**
 * "Last Rodeo" start screen: an American-western wedding attract loop in the
 * client's palette (cream + khaki brown). Three looks share one layout:
 *  - poster: a paper poster with a rope border and wood-type lettering
 *  - desert: flat illustrated sun, mesas and cacti, the camera in an arched window
 *  - photo:  a real photo (the appearance background) graded to the palette
 *
 * Copy mapping:
 *   bumperBrand    → "RnY" (big, on top)
 *   bumperCaption1 → "Last Rodeo" (below)
 *   bumperCaption2 → the couple's names
 *   bumperCaption3 → optional date line
 */

export type CowboyVariant = 'poster' | 'desert' | 'photo';

export interface CowboyViewProps {
  variant: CowboyVariant;
  copy: BoothCopywriting;
  theme: BoothTheme;
  /** Sample photos for the window when there is no live camera (admin preview). */
  photos: string[];
  /** Live camera shown in the window (the booth passes StartCameraFeed). */
  cameraFeed?: React.ReactNode;
  /** The appearance background; the photo look uses its image. */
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
const R = seq(40, 11);

export const CowboyView: React.FC<CowboyViewProps> = ({
  variant,
  copy,
  theme,
  photos,
  cameraFeed,
  background,
  onAdvance,
  onOpenPin,
}) => {
  useCowboyFonts();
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
  // Placeholder scene until the real western photo is set as the appearance background.
  const bgImage =
    background?.type === 'image' && background.imageUrl ? background.imageUrl : `${import.meta.env.BASE_URL}photos/western-1.jpg`;

  // Text colour sits on paper (poster/photo card) or on the pale desert sky.
  const ink = brown;

  const windowShape: React.CSSProperties =
    variant === 'desert'
      ? { borderRadius: '50% 50% 1.4cqmin 1.4cqmin / 34% 34% 1.4cqmin 1.4cqmin' }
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
      {/* warm leather grade so any guest photo sits inside the palette */}
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(180deg, ${withAlpha(brown, 0.1)}, transparent 40%, ${withAlpha(deep, 0.3)})` }}
      />
    </div>
  );

  const orn = { brown, leather, sand };

  const windowFrame =
    variant === 'poster' ? (
      // A WANTED poster holding the live camera, roped in with a lasso.
      <div className="relative h-full w-full" style={{ filter: `drop-shadow(0 1.6cqmin 2.2cqmin ${withAlpha(deep, 0.35)})` }}>
        <div
          className="absolute inset-0 flex flex-col items-center"
          style={{ backgroundColor: paper, border: `0.7cqmin solid ${ink}`, padding: '1.6cqmin 1.8cqmin 1.4cqmin' }}
        >
          <div className="flex items-center gap-[1.4cqmin]">
            <Star size="2cqmin" color={ink} />
            <span className="text-[1.9cqmin] uppercase" style={{ fontFamily: TYPE_FONT, letterSpacing: '0.4em', color: ink }}>
              dead or alive
            </span>
            <Star size="2cqmin" color={ink} />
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
      <div className="relative h-full w-full" style={{ filter: `drop-shadow(0 1.8cqmin 2.4cqmin ${withAlpha(deep, 0.35)})` }}>
        <div
          className="absolute inset-0"
          style={{
            borderRadius: '50% 50% 2cqmin 2cqmin / 36% 36% 2cqmin 2cqmin',
            backgroundColor: ink,
            padding: '1.6cqmin',
          }}
        >
          <div className="relative h-full w-full" style={{ ...windowShape, boxShadow: `0 0 0 0.4cqmin ${cream}` }}>
            {windowInner}
          </div>
        </div>
        <RopeRing {...orn} radius="50% 50% 2.4cqmin 2.4cqmin / 36% 36% 2.4cqmin 2.4cqmin" inset="-1.9cqmin" thickness="1.3cqmin" />
        <CowboyHat {...orn} width="22cqmin" className="absolute left-1/2" style={{ top: '-9cqmin', transform: 'translateX(-50%) rotate(4deg)' }} />
        <LassoLoop {...orn} width="15cqmin" className="absolute" style={{ left: '-5cqmin', bottom: '-5cqmin', transform: 'scaleX(-1) rotate(-6deg)' }} />
      </div>
    ) : (
      // photo: a polaroid, slightly tilted, tied up with a lasso
      <div className="relative h-full w-full" style={{ transform: 'rotate(-2.2deg)', filter: `drop-shadow(0 2cqmin 2.6cqmin ${withAlpha(deep, 0.5)})` }}>
        <div className="absolute inset-0" style={{ backgroundColor: paper, padding: '1.8cqmin 1.8cqmin 6cqmin' }}>
          <div className="relative h-full w-full">{windowInner}</div>
          <p
            className="absolute inset-x-0 bottom-[1.6cqmin] text-center text-[2.4cqmin] uppercase"
            style={{ fontFamily: TYPE_FONT, letterSpacing: '0.22em', color: ink }}
          >
            {copy.bumperCaption2}
          </p>
        </div>
        <RopeRing {...orn} radius="0.6cqmin" inset="-1.3cqmin" thickness="1.2cqmin" />
        <CowboyHat {...orn} width="20cqmin" className="absolute" style={{ right: '-4cqmin', top: '-9cqmin', transform: 'rotate(11deg)' }} />
        <LassoLoop {...orn} width="17cqmin" className="absolute" style={{ left: '-6cqmin', bottom: '-6cqmin', transform: 'scaleX(-1) rotate(-6deg)' }} />
      </div>
    );

  /** Barrels stacked in a corner of the screen (two below, one on top). */
  const barrels = (
    <div className="pointer-events-none absolute z-10" style={portrait ? { right: '4cqw', bottom: '3cqh' } : { left: '45cqw', bottom: '4cqh' }}>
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
          <Star size="2.6cqmin" color={ink} />
          <Star size="3.4cqmin" color={ink} />
          <Star size="2.6cqmin" color={ink} />
        </div>
      )}
      <h1
        className="leading-none"
        style={{
          fontFamily: variant === 'desert' ? SLAB_FONT : HEAD_FONT,
          fontSize: portrait ? '24cqmin' : '21cqmin',
          color: ink,
          letterSpacing: '0.02em',
          textShadow: `0.5cqmin 0.5cqmin 0 ${withAlpha(sand, 0.9)}`,
        }}
      >
        {copy.bumperBrand}
      </h1>
      {/* ribbon: the second line, below the monogram */}
      <div
        className="relative mt-[2cqmin] px-[4cqmin] py-[1.4cqmin]"
        style={{ backgroundColor: ink, clipPath: 'polygon(0 0, 100% 0, 96% 50%, 100% 100%, 0 100%, 4% 50%)' }}
      >
        <span
          className="block text-[5.4cqmin] uppercase leading-none"
          style={{ fontFamily: variant === 'desert' ? HEAD_FONT : SLAB_FONT, color: cream, letterSpacing: '0.12em' }}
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
          boxShadow: `0 0 0 0.4cqmin ${cream}, 0 0 0 0.8cqmin ${theme.action}, 0 1.4cqmin 2.4cqmin ${withAlpha(deep, 0.35)}`,
        }}
      >
        <Star size="2.6cqmin" color={theme.actionForeground} />
        {copy.bumperTapToStart}
      </span>
    </div>
  );

  const vendorMark = (
    <div className="relative z-20 flex items-center gap-[1.2cqmin] opacity-70">
      <span className="text-[1.8cqmin] uppercase" style={{ fontFamily: TYPE_FONT, letterSpacing: '0.3em', color: isPhoto ? cream : ink }}>
        photobooth by
      </span>
      <KelanaLogo className="h-[3.2cqmin] w-auto" ink={isPhoto ? cream : ink} light={isPhoto ? deep : cream} />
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
          style={{ background: `radial-gradient(120% 90% at 50% 35%, ${paper} 0%, ${cream} 55%, ${sand} 100%)` }}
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
        <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, ${cream} 0%, ${sand} 62%, #DCCFAE 100%)` }} />
        {paperGrain}
        {/* sun */}
        <div
          className="absolute rounded-full"
          style={{
            left: portrait ? '50%' : '28%',
            top: portrait ? '30%' : '42%',
            width: portrait ? '78cqw' : '56cqh',
            height: portrait ? '78cqw' : '56cqh',
            transform: 'translate(-50%, -50%)',
            background: `radial-gradient(circle, ${withAlpha(theme.accent, 0.9)} 0 62%, ${withAlpha(theme.accent, 0.45)} 63% 80%, transparent 81%)`,
          }}
        />
        {/* stars */}
        {R.slice(0, 9).map((r, i) => (
          <span key={i} className="absolute" style={{ left: `${(r * 100) % 100}%`, top: `${(R[i + 10] * 34) % 34}%`, opacity: 0.5 }}>
            <Star size={`${1.4 + R[i + 20] * 1.4}cqmin`} color={ink} />
          </span>
        ))}
        {/* mesas + dunes in three leather tones */}
        <svg className="absolute inset-x-0 bottom-0 h-[40%] w-full" viewBox="0 0 1600 400" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 250 L120 250 L150 180 L320 180 L350 250 L600 250 L640 200 L760 200 L790 250 L1100 250 L1140 160 L1330 160 L1360 250 L1600 250 V400 H0Z" fill={withAlpha(theme.tertiary, 0.75)} />
          <path d="M0 310 C200 280 380 330 600 305 S1000 280 1200 310 S1500 290 1600 300 V400 H0Z" fill={theme.muted} />
          <path d="M0 360 C260 335 480 375 760 352 S1260 330 1600 355 V400 H0Z" fill={brown} />
        </svg>
        <Cactus color={leather} className="absolute bottom-[4%] left-[1%] h-[18%]" />
        {!portrait && <Cactus color={leather} className="absolute bottom-[2%] right-[6%] h-[34%]" style={{ transform: 'scaleX(-1)' }} />}
        {!portrait && <Cactus color={withAlpha(leather, 0.8)} className="absolute bottom-[3%] right-[20%] h-[16%]" />}
      </>
    ) : (
      <>
        {/* a real photo, desaturated and toned to the palette */}
        <img
          src={bgImage}
          alt=""
          draggable={false}
          className="pb-kenburns absolute inset-0 h-full w-full object-cover"
          style={{ filter: 'sepia(0.55) saturate(0.7) contrast(1.05) brightness(1)' }}
        />
        <div className="absolute inset-0" style={{ backgroundColor: withAlpha(brown, 0.12), mixBlendMode: 'multiply' }} />
        <div
          className="absolute inset-0"
          style={{
            background: portrait
              ? `linear-gradient(180deg, ${withAlpha(deep, 0.05)} 0%, ${withAlpha(deep, 0.05)} 40%, ${withAlpha(deep, 0.5)} 100%)`
              : `linear-gradient(90deg, ${withAlpha(deep, 0.45)} 0%, ${withAlpha(deep, 0.15)} 48%, ${withAlpha(deep, 0.05)} 100%)`,
          }}
        />
      </>
    );

  // The photo look puts the lettering on a paper card so it stays legible on any photo.
  const textBlock = isPhoto ? (
    <div
      className="relative z-20 px-[5cqmin] py-[4cqmin]"
      style={{ backgroundColor: withAlpha(paper, 0.94), border: `0.5cqmin solid ${ink}`, boxShadow: `0 0 0 0.9cqmin ${withAlpha(paper, 0.94)}, 0 2cqmin 3cqmin ${withAlpha(deep, 0.5)}` }}
    >
      {lettering}
    </div>
  ) : (
    lettering
  );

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
            style={{ width: variant === 'poster' ? 'min(76cqw,44cqh)' : 'min(78cqw,50cqh)', aspectRatio: variant === 'poster' ? '1 / 1.05' : '4 / 3' }}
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
            className="absolute right-[7cqw] top-1/2 -translate-y-1/2"
            style={{ width: variant === 'poster' ? 'min(40cqw,66cqh)' : 'min(46cqw,76cqh)', aspectRatio: variant === 'poster' ? '1 / 1.05' : '4 / 3' }}
          >
            {windowFrame}
          </div>
          <div className="absolute bottom-[5cqh] left-[8cqw] z-20">{vendorMark}</div>
        </>
      )}

      {barrels}

      <SetupGearButton onOpenPin={onOpenPin} color={isPhoto ? cream : ink} border={withAlpha(isPhoto ? cream : ink, 0.4)} />
    </div>
  );
};

export default CowboyView;
