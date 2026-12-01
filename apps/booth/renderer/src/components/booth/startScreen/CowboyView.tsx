import React, { useEffect, useRef, useState } from 'react';
import type { BoothBackground, BoothCopywriting, BoothTheme } from '@photo-booth/types';
import { withAlpha } from '../../../lib/appearance';
import { KelanaLogo } from '../../brand/KelanaLogo';
import { SetupGearButton } from './StartScreenParts';
import { BeamHat } from './CowboyDecor';

/**
 * "Last Rodeo" start screen: a minimal, quiet-luxury western wedding. Restraint is
 * the point: ivory or espresso grounds, antique-gold foil used sparingly, large
 * high-contrast lettering on a clean ground (nothing sits behind the text), one
 * hairline border, and the live camera as the hero in a simple gold frame with a
 * cowboy hat and a single rose posy. Three tones share one layout:
 *  - light:   ivory paper, brown lettering, the camera in an arch
 *  - dark:    espresso, gold-foil lettering and candle bokeh, the camera in a cameo oval
 *  - neutral: white gallery look, thin brown rules, the camera matted like a print
 *
 * Copy mapping:
 *   bumperBrand    → the monogram ("RnY"), on top
 *   bumperCaption1 → "Last Rodeo", below it
 *   bumperCaption2 → the couple's names
 *   bumperCaption3 → optional date line
 */

export type CowboyVariant = 'light' | 'dark' | 'neutral';

export interface CowboyViewProps {
  variant: CowboyVariant;
  copy: BoothCopywriting;
  theme: BoothTheme;
  /** Unused: with no live camera the frame shows a "Live Camera" text placeholder, never a photo. */
  photos?: string[];
  /** Live camera shown in the frame (the booth passes StartCameraFeed). */
  cameraFeed?: React.ReactNode;
  /** Unused by the cowboy looks (they paint their own backdrop); kept for the shared start-screen props. */
  background?: BoothBackground;
  onAdvance?: () => void;
  onOpenPin?: () => void;
}

const MONO_FONT = "'Cormorant Garamond', 'Playfair Display', 'Times New Roman', serif";
const CAPS_FONT = "'Cinzel', 'Trajan Pro', 'Times New Roman', serif";
const FONT_HREF =
  'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;1,400;1,500&family=Cinzel:wght@400;500;600&display=swap';

const useFonts = () => {
  useEffect(() => {
    if (document.querySelector(`link[href="${FONT_HREF}"]`)) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = FONT_HREF;
    document.head.appendChild(link);
  }, []);
};

/** Antique-gold foil: used for rules, frames and (on the dark tone) the lettering. */
const FOIL = 'linear-gradient(100deg, #8B6B3A 0%, #E9D3A1 26%, #B08D57 50%, #F3E4BC 74%, #9A7840 100%)';
const FOIL_DIAG = 'linear-gradient(135deg, #8B6B3A 0%, #E9D3A1 24%, #B08D57 50%, #F3E4BC 76%, #8B6B3A 100%)';
const GOLD = '#B08D57';

/** A watercolour bouquet (public/art/bouquet-N.png, a transparent PNG cut from the supplied floral sheet). */
const Bouquet: React.FC<{ n: 3 | 4; flip?: boolean; className?: string; style?: React.CSSProperties }> = ({ n, flip, className, style }) => (
  <img
    src={`${import.meta.env.BASE_URL}art/bouquet-${n}.png`}
    alt=""
    draggable={false}
    className={className}
    style={{ ...style, height: 'auto', transform: flip ? 'scaleX(-1)' : undefined, filter: 'drop-shadow(0 0.7cqmin 1cqmin rgba(0,0,0,0.22))' }}
  />
);

/** A hairline rule with a small diamond in the middle. */
const Rule: React.FC<{ color: string; width?: string }> = ({ color, width = '34cqmin' }) => (
  <div className="flex items-center justify-center gap-[1.4cqmin]" style={{ width }} aria-hidden="true">
    <span className="h-px flex-1" style={{ background: `linear-gradient(90deg, transparent, ${color})` }} />
    <span className="h-[0.9cqmin] w-[0.9cqmin] rotate-45" style={{ backgroundColor: color }} />
    <span className="h-px flex-1" style={{ background: `linear-gradient(270deg, transparent, ${color})` }} />
  </div>
);

/**
 * The couple's silhouette (a supplied artwork, public/art/couple-silhouette.png, alpha only), drawn as a mask so
 * it takes whatever colour or foil the tone needs. It stands behind the lettering as a quiet watermark.
 */
const CoupleSilhouette: React.FC<{ fill: string; className?: string; style?: React.CSSProperties }> = ({ fill, className, style }) => {
  const url = `url(${import.meta.env.BASE_URL}art/couple-silhouette.png)`;
  return (
    <div
      className={className}
      aria-hidden="true"
      style={{
        aspectRatio: '900 / 948',
        background: fill,
        WebkitMaskImage: url,
        maskImage: url,
        WebkitMaskSize: 'contain',
        maskSize: 'contain',
        WebkitMaskRepeat: 'no-repeat',
        maskRepeat: 'no-repeat',
        WebkitMaskPosition: 'center bottom',
        maskPosition: 'center bottom',
        ...style,
      }}
    />
  );
};

export const CowboyView: React.FC<CowboyViewProps> = ({
  variant,
  copy,
  theme,
  cameraFeed,
  onAdvance,
  onOpenPin,
}) => {
  useFonts();
  const rootRef = useRef<HTMLDivElement>(null);
  const [portrait, setPortrait] = useState(false);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const measure = () => setPortrait(el.clientHeight > el.clientWidth * 1.05);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const dark = variant === 'dark';
  const brown = theme.primary; // the client's #64563C
  const ivory = variant === 'neutral' ? '#FCFAF6' : '#F6F0E4';
  const espresso = '#1B1510';
  /** Main lettering colour: brown on the light grounds, ivory on espresso. */
  const ink = dark ? '#F3EAD8' : variant === 'neutral' ? '#3F3626' : brown;
  const rule = dark ? '#C9A66B' : variant === 'neutral' ? withAlpha(brown, 0.55) : GOLD;
  const foilText: React.CSSProperties = {
    backgroundImage: FOIL,
    WebkitBackgroundClip: 'text',
    backgroundClip: 'text',
    color: 'transparent',
  };

  // ---- the camera window ----
  const shape: React.CSSProperties =
    variant === 'light'
      ? { borderRadius: '50% 50% 0.6cqmin 0.6cqmin / 30% 30% 0.6cqmin 0.6cqmin' }
      : variant === 'dark'
        ? { borderRadius: '50%' }
        : { borderRadius: '0.3cqmin' };

  const windowInner = (
    <div className="relative h-full w-full overflow-hidden" style={{ ...shape, backgroundColor: espresso }}>
      {/* a text placeholder sits underneath, so it shows whenever the live camera has no picture (never a photo) */}
      <div
        className="absolute inset-0 flex flex-col items-center justify-center text-center"
        style={{ background: dark ? 'radial-gradient(90% 90% at 50% 40%, #3A2C20, #1B1510)' : 'radial-gradient(90% 90% at 50% 40%, #EFE7D6, #DCD0B8)' }}
      >
        <span
          className="uppercase"
          style={{ fontFamily: CAPS_FONT, fontWeight: 600, fontSize: '4.2cqmin', letterSpacing: '0.42em', paddingLeft: '0.42em', color: dark ? '#E9D3A1' : brown }}
        >
          Live Camera
        </span>
        <span className="mt-[1.6cqmin] h-px w-[10cqmin]" style={{ background: dark ? '#C9A66B' : GOLD }} />
      </div>
      {cameraFeed}
      {/* a faint warm grade and a glass sheen: the frame, not the filter, should carry the luxury */}
      <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, ${withAlpha('#E9D3A1', 0.08)}, transparent 45%, ${withAlpha(espresso, 0.28)})` }} />
      <div className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(118deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0) 34%)', ...shape }} />
      <div className="pointer-events-none absolute inset-0" style={{ boxShadow: `inset 0 0 3.4cqmin ${withAlpha(espresso, 0.5)}`, ...shape }} />
    </div>
  );

  const frameRadius =
    variant === 'light' ? '50% 50% 1.2cqmin 1.2cqmin / 30% 30% 1.2cqmin 1.2cqmin' : variant === 'dark' ? '50%' : '0.6cqmin';
  const matColor = dark ? '#241B14' : variant === 'neutral' ? '#FFFFFF' : ivory;
  /** Where the hat sits, as a share of the frame's height (the frames differ in proportion). */
  const hatTop = variant === 'neutral' ? '-22%' : variant === 'dark' ? '-16.5%' : '-14.5%';

  // A simple frame: one gold-foil band, a thin mat, a hairline set off from it, a hat on top and two posies.
  const frame = (
    <div className="relative h-full w-full" style={{ filter: `drop-shadow(0 2.4cqmin 3cqmin ${withAlpha('#000000', dark ? 0.55 : 0.22)})` }}>
      <div
        className="pointer-events-none absolute"
        style={{
          inset: '-1.7cqmin',
          border: `0.18cqmin solid ${withAlpha(rule, 0.75)}`,
          borderRadius: variant === 'neutral' ? '0.8cqmin' : variant === 'dark' ? '50%' : '50% 50% 1.8cqmin 1.8cqmin / 31% 31% 1.8cqmin 1.8cqmin',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          borderRadius: frameRadius,
          background: FOIL_DIAG,
          padding: variant === 'neutral' ? '0.55cqmin' : '1cqmin',
          boxShadow: 'inset 0 0.25cqmin 0.3cqmin rgba(255,255,255,0.6), inset 0 -0.3cqmin 0.4cqmin rgba(80,50,10,0.5)',
        }}
      >
        <div
          className="relative h-full w-full"
          style={{ borderRadius: frameRadius, backgroundColor: matColor, padding: variant === 'neutral' ? '2.4cqmin' : '0.9cqmin', boxShadow: `inset 0 0 0.6cqmin ${withAlpha('#000000', 0.35)}` }}
        >
          <div
            className="relative h-full w-full"
            style={{ boxShadow: variant === 'neutral' ? `0 0 0 0.16cqmin ${withAlpha(brown, 0.7)}` : 'none', borderRadius: variant === 'neutral' ? '0.3cqmin' : undefined }}
          >
            {windowInner}
          </div>
        </div>
      </div>
      {/* the cowboy hat, resting on the top of the frame */}
      <BeamHat tone={variant} className="pointer-events-none absolute left-1/2" style={{ top: hatTop, width: '44%', transform: 'translateX(-50%) rotate(-2deg)' }} />
      {/* watercolour bouquets at the two lower corners, mirrored, sprigs trailing up the frame */}
      <Bouquet n={4} flip className="pointer-events-none absolute" style={{ bottom: '-13%', left: '-19%', width: '44%' }} />
      <Bouquet n={4} className="pointer-events-none absolute" style={{ bottom: '-13%', right: '-19%', width: '44%' }} />
    </div>
  );


  // ---- lettering: large, high contrast, on a clean ground ----
  const lettering = (
    <div className="relative z-20 flex flex-col items-center text-center">
      <h1
        className="leading-[0.95]"
        style={{
          fontFamily: MONO_FONT,
          fontStyle: 'italic',
          fontWeight: 500,
          fontSize: portrait ? '25cqmin' : '18.5cqmin',
          letterSpacing: '0.01em',
          ...(dark ? { ...foilText, filter: `drop-shadow(0 0.4cqmin 1cqmin ${withAlpha('#000', 0.5)})` } : { color: ink }),
        }}
      >
        {copy.bumperBrand}
      </h1>
      <div className="mt-[2.2cqmin]">
        <Rule color={rule} width={portrait ? '46cqmin' : '38cqmin'} />
      </div>
      <p
        className="mt-[2.2cqmin] uppercase leading-none"
        style={{ fontFamily: CAPS_FONT, fontWeight: 600, fontSize: '5.2cqmin', letterSpacing: '0.36em', paddingLeft: '0.36em', color: ink }}
      >
        {copy.bumperCaption1}
      </p>
      {copy.bumperCaption2 && (
        <p
          className="mt-[2.6cqmin] uppercase leading-none"
          style={{ fontFamily: CAPS_FONT, fontWeight: 500, fontSize: '3.3cqmin', letterSpacing: '0.36em', paddingLeft: '0.36em', color: withAlpha(ink, 0.94) }}
        >
          {copy.bumperCaption2}
        </p>
      )}
      {copy.bumperCaption3 && (
        <p className="mt-[1.5cqmin]" style={{ fontFamily: MONO_FONT, fontStyle: 'italic', fontWeight: 500, fontSize: '3.9cqmin', color: withAlpha(ink, 0.95) }}>
          {copy.bumperCaption3}
        </p>
      )}
      <span
        className="pb-cta-pulse relative mt-[4.4cqmin] inline-flex items-center justify-center uppercase"
        style={{
          fontFamily: CAPS_FONT,
          fontWeight: 600,
          fontSize: '3cqmin',
          letterSpacing: '0.3em',
          padding: '2.2cqmin 5.2cqmin 2.2cqmin 5.5cqmin',
          color: dark ? espresso : ink,
          background: dark ? FOIL : 'transparent',
          border: dark ? 'none' : `0.2cqmin solid ${rule}`,
          boxShadow: dark
            ? `0 0 0 0.3cqmin ${withAlpha('#E9D3A1', 0.5)}, 0 1.4cqmin 3cqmin ${withAlpha('#000', 0.5)}`
            : `0 0 0 0.7cqmin ${ivory}, 0 0 0 0.9cqmin ${withAlpha(rule, 0.6)}`,
        }}
      >
        {copy.bumperTapToStart}
      </span>
    </div>
  );

  const vendorMark = (
    <div className="relative z-20 flex items-center gap-[1.2cqmin] opacity-75">
      <span className="text-[2cqmin] uppercase" style={{ fontFamily: CAPS_FONT, fontWeight: 500, letterSpacing: '0.3em', color: dark ? '#F3EAD8' : ink }}>
        photobooth by
      </span>
      <KelanaLogo className="h-[3cqmin] w-auto" ink={dark ? '#F3EAD8' : ink} light={dark ? espresso : ivory} />
    </div>
  );

  // ---- backdrops ----
  const paper = (
    <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.12] mix-blend-multiply" aria-hidden="true">
      <filter id="cw-paper">
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch" />
        <feColorMatrix values="0 0 0 0 0.42  0 0 0 0 0.36  0 0 0 0 0.26  0 0 0 0.9 0" />
      </filter>
      <rect width="100%" height="100%" filter="url(#cw-paper)" />
    </svg>
  );

  const corners = ['left-[2.6cqmin] top-[2.6cqmin]', 'right-[2.6cqmin] top-[2.6cqmin]', 'left-[2.6cqmin] bottom-[2.6cqmin]', 'right-[2.6cqmin] bottom-[2.6cqmin]'];

  const backdrop = dark ? (
    <>
      <div className="absolute inset-0" style={{ background: `radial-gradient(120% 90% at 70% 40%, #3A2C20 0%, #251B14 45%, ${espresso} 100%)` }} />
      <div className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(120% 120% at 50% 50%, transparent 55%, ${withAlpha('#000', 0.55)} 100%)` }} />
    </>
  ) : (
    <>
      <div
        className="absolute inset-0"
        style={{
          background:
            variant === 'neutral'
              ? `radial-gradient(110% 90% at 50% 35%, #FFFFFF 0%, ${ivory} 55%, #EFE9DD 100%)`
              : `radial-gradient(110% 90% at 50% 35%, #FBF7EE 0%, ${ivory} 55%, #E9DFC9 100%)`,
        }}
      />
      {paper}
      {/* a hairline border inset from the edge, with small diamonds at the corners */}
      <div className="pointer-events-none absolute inset-[2.6cqmin]" style={{ border: `0.16cqmin solid ${withAlpha(rule, 0.7)}` }} />
      {corners.map((pos) => (
        <span
          key={pos}
          className={`absolute ${pos} h-[1.1cqmin] w-[1.1cqmin] rotate-45`}
          style={{ backgroundColor: ivory, border: `0.16cqmin solid ${rule}`, transform: 'translate(-50%, -50%) rotate(45deg)', marginLeft: pos.includes('right') ? '0' : '0' }}
        />
      ))}
    </>
  );

  const frameSize =
    variant === 'neutral'
      ? { aspect: '4 / 3.4', w: 'min(44cqw,70cqh)', pw: 'min(76cqw,44cqh)' }
      : variant === 'dark'
        ? { aspect: '1 / 1.1', w: 'min(34cqw,64cqh)', pw: 'min(54cqw,32cqh)' }
        : { aspect: '5 / 6', w: 'min(34cqw,64cqh)', pw: 'min(54cqw,32cqh)' };

  return (
    <div
      ref={rootRef}
      onClick={onAdvance}
      className={`pb-screen relative h-full w-full select-none overflow-hidden ${onAdvance ? 'cursor-pointer' : ''}`}
      style={{ backgroundColor: dark ? espresso : ivory, color: ink }}
    >
      {backdrop}

      {/* the couple, a quiet tone-on-tone silhouette standing clear of the text */}
      <CoupleSilhouette
        fill={dark ? FOIL : brown}
        className="pointer-events-none absolute"
        style={{
          opacity: dark ? 0.42 : variant === 'neutral' ? 0.3 : 0.34,
          ...(portrait
            ? { right: '5cqw', bottom: '2cqh', height: '11.2cqh' }
            : { left: '3cqw', bottom: '1.8cqh', height: '36cqh' }),
        }}
      />

      {portrait ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-[3cqh] px-[8cqw] pb-[15cqh] pt-[11cqh]">
          <div className="relative shrink-0" style={{ width: frameSize.pw, aspectRatio: frameSize.aspect, marginTop: '10cqmin' }}>
            {frame}
          </div>
          {lettering}
        </div>
      ) : (
        <>
          <div className="absolute left-[6cqw] top-[33.8%] w-[42cqw] -translate-y-1/2">{lettering}</div>
          <div className="absolute right-[9cqw] top-[51.5%] -translate-y-1/2" style={{ width: frameSize.w, aspectRatio: frameSize.aspect }}>
            {frame}
          </div>
                  </>
      )}

      {/* the vendor mark, quiet, in the free space at the bottom left (beside the silhouette in landscape) */}
      <div className="absolute z-20" style={portrait ? { left: '6cqw', bottom: '7.5cqh' } : { left: '25.5cqw', bottom: '11cqh' }}>
        {vendorMark}
      </div>

      <SetupGearButton onOpenPin={onOpenPin} color={dark ? '#F3EAD8' : ink} border={withAlpha(dark ? '#F3EAD8' : ink, 0.4)} />
    </div>
  );
};

export default CowboyView;
