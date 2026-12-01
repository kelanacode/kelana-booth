import React, { useEffect, useRef, useState } from 'react';
import type { BoothBackground, BoothCopywriting, BoothTheme } from '@photo-booth/types';
import { withAlpha } from '../../../lib/appearance';
import { KelanaLogo } from '../../brand/KelanaLogo';
import { SetupGearButton } from './StartScreenParts';
import { FloralCluster, type RoseTone } from './WeddingRomanceView';

/**
 * "Last Rodeo" start screen: a quiet-luxury western wedding. Restraint is the
 * point: ivory or espresso grounds, antique-gold foil used sparingly, high
 * contrast serif lettering, hairline rules and one fine-line emblem, with the
 * live camera as the hero in a metallic frame. Three tones share one layout:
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
  /** Sample photos for the window when there is no live camera (admin preview). */
  photos: string[];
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

const seq = (n: number, seed: number): number[] => {
  let s = seed;
  return Array.from({ length: n }, () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  });
};
const R = seq(80, 23);

/** Garden-rose palette: blush, ivory and champagne (the cluster's `blush`, `cream`, `deep` slots). */
const FLORAL_TONES: RoseTone[] = [
  { light: '#FFFFFF', base: '#F1D8CC', edge: '#C99A8A' },
  { light: '#FFFFFF', base: '#F6ECDD', edge: '#CDB896' },
  { light: '#FFF3DA', base: '#E3C79A', edge: '#A88150' },
];

/** A fine-line emblem: a cowboy hat resting on two sprigs of eucalyptus. */
const Emblem: React.FC<{ color: string; className?: string; style?: React.CSSProperties }> = ({ color, className, style }) => (
  <svg viewBox="0 0 160 84" className={className} style={style} aria-hidden="true" fill="none" stroke={color} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
    {/* hat */}
    <path d="M54 44 C50 24 60 8 72 8 C76 8 78 15 80 15 C82 15 84 8 88 8 C100 8 110 24 106 44" />
    <path d="M53 37 H107" />
    <path d="M28 47 C44 58 60 52 80 52 C100 52 116 58 132 47 C126 64 102 64 80 64 C58 64 34 64 28 47Z" />
    {/* sprigs */}
    <path d="M18 72 C42 62 62 70 80 76 C98 70 118 62 142 72" />
    {[28, 40, 52, 64].map((x, i) => (
      <path key={`l${x}`} d={`M${x} ${68 - i * 1.5} c-2 -6 2 -9 6 -9 c1 5 -1 8 -6 9Z`} />
    ))}
    {[132, 120, 108, 96].map((x, i) => (
      <path key={`r${x}`} d={`M${x} ${68 - i * 1.5} c2 -6 -2 -9 -6 -9 c-1 5 1 8 6 9Z`} />
    ))}
    <circle cx="80" cy="76" r="1.6" fill={color} stroke="none" />
  </svg>
);

/** A hairline rule with a small diamond in the middle. */
const Rule: React.FC<{ color: string; width?: string }> = ({ color, width = '34cqmin' }) => (
  <div className="flex items-center justify-center gap-[1.4cqmin]" style={{ width }} aria-hidden="true">
    <span className="h-px flex-1" style={{ background: `linear-gradient(90deg, transparent, ${color})` }} />
    <span className="h-[0.9cqmin] w-[0.9cqmin] rotate-45" style={{ backgroundColor: color }} />
    <span className="h-px flex-1" style={{ background: `linear-gradient(270deg, transparent, ${color})` }} />
  </div>
);

/** The couple as a single-colour silhouette (hat, blazer and boots; a lace gown and veil), hand in hand. */
const CoupleSilhouette: React.FC<{ className?: string; style?: React.CSSProperties }> = ({ className, style }) => (
  <svg viewBox="0 0 200 320" className={className} style={style} aria-hidden="true" fill="currentColor">
    {/* groom */}
    <path d="M32 46 C44 54 58 54 66 54 C74 54 88 54 100 46 C96 60 82 62 66 62 C50 62 36 60 32 46Z" />
    <path d="M50 48 C47 30 54 18 62 18 C64 18 65 24 66 24 C67 24 68 18 70 18 C78 18 85 30 82 48Z" />
    <ellipse cx="66" cy="70" rx="11" ry="13" />
    <path d="M40 98 C40 88 52 84 66 84 C80 84 92 88 92 98 L98 176 H34Z" />
    <path d="M88 92 C100 108 106 140 104 176 L96 176 C98 146 92 120 84 104Z" />
    <path d="M36 176 H96 L92 306 H73 L66 214 L60 306 H40Z" />
    <path d="M38 304 H63 V316 H33Z M70 304 H93 L99 316 H67Z" />
    {/* bride */}
    <path d="M110 54 C118 64 130 65 140 65 C150 65 162 64 170 54 C167 68 154 70 140 70 C126 70 113 68 110 54Z" />
    <path d="M127 56 C125 40 131 30 138 30 C140 30 141 34 141 34 C141 34 142 30 144 30 C151 30 157 40 155 56Z" />
    <ellipse cx="141" cy="78" rx="10.5" ry="12.5" />
    <path d="M129 76 C119 98 121 116 128 130 L133 100Z M153 76 C163 98 161 116 154 130 L149 100Z" />
    <path d="M125 100 C128 92 155 92 157 100 L159 130 C168 172 178 262 192 316 H90 C104 262 114 172 123 130Z" />
    <path d="M155 68 C180 104 190 210 198 304 C182 282 172 206 152 92Z" opacity=".7" />
    <path d="M125 102 C112 124 104 150 100 174 L94 172 C100 144 112 112 122 98Z" />
    <circle cx="160" cy="150" r="7" /><circle cx="168" cy="144" r="5.5" /><circle cx="166" cy="156" r="5.5" />
  </svg>
);

/** Fine-line desert horizon: mesas and two saguaros, drawn as a single engraved stroke. */
const Horizon: React.FC<{ color: string; className?: string }> = ({ color, className }) => (
  <svg viewBox="0 0 1600 200" preserveAspectRatio="xMidYMax slice" className={className} aria-hidden="true" fill="none" stroke={color} strokeWidth="1.3" strokeLinejoin="round">
    <path d="M0 150 H140 L168 108 L220 100 L250 150 H520 L552 120 L640 114 L668 150 H940 L972 112 L1010 84 L1052 112 L1084 150 H1340 L1368 128 L1440 120 L1468 150 H1600" />
    <path d="M0 176 C240 164 420 184 700 170 S1260 160 1600 176" opacity=".6" />
    <g opacity=".85" transform="translate(330 0)">
      <path d="M300 176 V122 a8 8 0 0 1 16 0 V176 M300 150 H286 a6 6 0 0 1 -6 -6 V132 a6 6 0 0 1 12 0 V144 M316 140 H330 a6 6 0 0 0 6 -6 V124 a6 6 0 0 0 -12 0 V132" />
      <path d="M1230 178 V126 a8 8 0 0 1 16 0 V178 M1230 156 H1216 a6 6 0 0 1 -6 -6 V138 a6 6 0 0 1 12 0 V150 M1246 146 H1260 a6 6 0 0 0 6 -6 V130 a6 6 0 0 0 -12 0 V138" />
    </g>
  </svg>
);

export const CowboyView: React.FC<CowboyViewProps> = ({
  variant,
  copy,
  theme,
  photos,
  cameraFeed,
  onAdvance,
  onOpenPin,
}) => {
  useFonts();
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
      {cameraFeed ??
        photos.map((src, i) => (
          <img
            key={src + i}
            src={src}
            alt=""
            draggable={false}
            className="pb-kenburns absolute inset-0 h-full w-full object-cover transition-opacity duration-[1600ms] ease-in-out"
            style={{ opacity: i === slide ? 1 : 0, filter: 'sepia(0.18) saturate(0.9)' }}
          />
        ))}
      {/* a faint warm grade and a glass sheen: the frame, not the filter, should carry the luxury */}
      <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, ${withAlpha('#E9D3A1', 0.08)}, transparent 45%, ${withAlpha(espresso, 0.28)})` }} />
      <div className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(118deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0) 34%)', ...shape }} />
      <div className="pointer-events-none absolute inset-0" style={{ boxShadow: `inset 0 0 3.4cqmin ${withAlpha(espresso, 0.5)}`, ...shape }} />
    </div>
  );

  const frameRadius =
    variant === 'light' ? '50% 50% 1.2cqmin 1.2cqmin / 30% 30% 1.2cqmin 1.2cqmin' : variant === 'dark' ? '50%' : '0.6cqmin';
  const matColor = dark ? '#241B14' : variant === 'neutral' ? '#FFFFFF' : ivory;

  const frame = (
    <div className="relative h-full w-full" style={{ filter: `drop-shadow(0 2.4cqmin 3cqmin ${withAlpha('#000000', dark ? 0.55 : 0.22)})` }}>
      {/* hairline set off from the frame */}
      <div
        className="pointer-events-none absolute"
        style={{
          inset: '-1.7cqmin',
          border: `0.18cqmin solid ${withAlpha(rule, 0.75)}`,
          borderRadius: variant === 'neutral' ? '0.8cqmin' : variant === 'dark' ? '50%' : '50% 50% 1.8cqmin 1.8cqmin / 31% 31% 1.8cqmin 1.8cqmin',
        }}
      />
      {/* the metallic frame */}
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
      {/* floral sprays at two opposite corners of the frame, over its edge */}
      <FloralCluster tones={FLORAL_TONES} className="pointer-events-none absolute -left-[19%] -top-[9%] w-[48%]" style={{ transform: 'rotate(-28deg)' }} />
      <FloralCluster tones={FLORAL_TONES} flip className="pointer-events-none absolute -bottom-[10%] -right-[19%] w-[48%]" style={{ transform: 'rotate(152deg)' }} />
      {/* a small diamond clasp at the top of the arch / oval */}
      {variant !== 'neutral' && (
        <span
          className="absolute left-1/2 h-[2.2cqmin] w-[2.2cqmin] -translate-x-1/2 rotate-45"
          style={{ top: '-1.5cqmin', background: FOIL_DIAG, boxShadow: `0 0 0 0.25cqmin ${withAlpha(espresso, 0.6)}` }}
        />
      )}
    </div>
  );

  // ---- lettering ----
  const lettering = (
    <div className="relative z-20 flex flex-col items-center text-center">
      <Emblem color={dark ? '#D9BC83' : rule} className="mb-[2.4cqmin]" style={{ width: portrait ? '20cqmin' : '17cqmin' }} />
      <h1
        className="leading-[0.95]"
        style={{
          fontFamily: MONO_FONT,
          fontStyle: 'italic',
          fontWeight: 400,
          fontSize: portrait ? '24cqmin' : '20cqmin',
          letterSpacing: '0.01em',
          ...(dark ? { ...foilText, filter: `drop-shadow(0 0.6cqmin 1.4cqmin ${withAlpha('#000', 0.55)})` } : { color: ink }),
        }}
      >
        {copy.bumperBrand}
      </h1>
      <div className="mt-[2.4cqmin]">
        <Rule color={rule} width={portrait ? '44cqmin' : '36cqmin'} />
      </div>
      <p
        className="mt-[2.2cqmin] uppercase leading-none"
        style={{ fontFamily: CAPS_FONT, fontWeight: 500, fontSize: '4.6cqmin', letterSpacing: '0.46em', paddingLeft: '0.46em', color: ink }}
      >
        {copy.bumperCaption1}
      </p>
      {copy.bumperCaption2 && (
        <p
          className="mt-[2.6cqmin] uppercase leading-none"
          style={{ fontFamily: CAPS_FONT, fontWeight: 400, fontSize: '2.5cqmin', letterSpacing: '0.5em', paddingLeft: '0.5em', color: withAlpha(ink, 0.78) }}
        >
          {copy.bumperCaption2}
        </p>
      )}
      {copy.bumperCaption3 && (
        <p className="mt-[1.4cqmin] italic" style={{ fontFamily: MONO_FONT, fontSize: '3cqmin', color: withAlpha(ink, 0.8) }}>
          {copy.bumperCaption3}
        </p>
      )}
      <span
        className="pb-cta-pulse relative mt-[5.4cqmin] inline-flex items-center justify-center uppercase"
        style={{
          fontFamily: CAPS_FONT,
          fontWeight: 500,
          fontSize: '2.4cqmin',
          letterSpacing: '0.34em',
          padding: '2cqmin 5cqmin 2cqmin 5.4cqmin',
          color: dark ? espresso : ink,
          background: dark ? FOIL : 'transparent',
          border: dark ? 'none' : `0.18cqmin solid ${rule}`,
          boxShadow: dark
            ? `0 0 0 0.3cqmin ${withAlpha('#E9D3A1', 0.5)}, 0 0 0 0.9cqmin ${withAlpha('#B08D57', 0.16)}, 0 1.4cqmin 3cqmin ${withAlpha('#000', 0.5)}`
            : `0 0 0 0.7cqmin ${ivory}, 0 0 0 0.9cqmin ${withAlpha(rule, 0.6)}`,
        }}
      >
        {copy.bumperTapToStart}
      </span>
    </div>
  );

  const vendorMark = (
    <div className="relative z-20 flex items-center gap-[1.2cqmin] opacity-60">
      <span className="text-[1.7cqmin] uppercase" style={{ fontFamily: CAPS_FONT, letterSpacing: '0.34em', color: dark ? '#F3EAD8' : ink }}>
        photobooth by
      </span>
      <KelanaLogo className="h-[3cqmin] w-auto" ink={dark ? '#F3EAD8' : ink} light={dark ? espresso : ivory} />
    </div>
  );

  // ---- backdrops ----
  const paper = (
    <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.22] mix-blend-multiply" aria-hidden="true">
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
      {/* candle-light bokeh */}
      {R.slice(0, 22).map((r, i) => (
        <span
          key={i}
          className="pb-wed-twinkle pointer-events-none absolute rounded-full"
          style={
            {
              left: `${(r * 97 + i * 13) % 100}%`,
              top: `${(R[i + 25] * 90 + 3) % 94}%`,
              width: `${1.4 + R[i + 45] * 4.2}cqmin`,
              height: `${1.4 + R[i + 45] * 4.2}cqmin`,
              background: `radial-gradient(circle, ${withAlpha('#E9D3A1', 0.5)}, transparent 70%)`,
              '--tw-dur': `${4 + R[i + 60] * 5}s`,
              '--tw-delay': `${-R[i + 65] * 7}s`,
            } as React.CSSProperties
          }
        />
      ))}
      <Horizon color={withAlpha('#C9A66B', 0.4)} className="absolute inset-x-0 bottom-0 h-[24%] w-full" />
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
      <Horizon color={withAlpha(variant === 'neutral' ? brown : GOLD, variant === 'neutral' ? 0.28 : 0.5)} className="absolute inset-x-0 bottom-0 h-[24%] w-full" />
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

  const frameSize = variant === 'neutral' ? { aspect: '4 / 3.4', w: 'min(44cqw,70cqh)', pw: 'min(76cqw,44cqh)' } : variant === 'dark' ? { aspect: '1 / 1.1', w: 'min(34cqw,64cqh)', pw: 'min(60cqw,36cqh)' } : { aspect: '5 / 6', w: 'min(34cqw,64cqh)', pw: 'min(60cqw,36cqh)' };

  return (
    <div
      ref={rootRef}
      onClick={onAdvance}
      className={`pb-screen relative h-full w-full select-none overflow-hidden ${onAdvance ? 'cursor-pointer' : ''}`}
      style={{ backgroundColor: dark ? espresso : ivory, color: ink }}
    >
      {backdrop}

      {/* the couple, as a quiet tone-on-tone silhouette standing on the horizon */}
      <CoupleSilhouette
        className="pointer-events-none absolute"
        style={{
          color: dark ? '#C9A66B' : brown,
          opacity: dark ? 0.2 : variant === 'neutral' ? 0.11 : 0.15,
          ...(portrait ? { right: '3cqw', bottom: '3.5cqh', width: '22cqmin' } : { left: '40cqw', bottom: '7cqh', width: '30cqmin' }),
          WebkitMaskImage: 'linear-gradient(180deg, #000 55%, transparent 100%)',
          maskImage: 'linear-gradient(180deg, #000 55%, transparent 100%)',
        }}
      />

      {portrait ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-[5cqh] px-[8cqw] py-[6cqh]">
          <div className="relative shrink-0" style={{ width: frameSize.pw, aspectRatio: frameSize.aspect }}>
            {frame}
          </div>
          {lettering}
          {vendorMark}
        </div>
      ) : (
        <>
          <div className="absolute left-[6cqw] top-1/2 w-[42cqw] -translate-y-1/2">{lettering}</div>
          <div className="absolute right-[8cqw] top-1/2 -translate-y-1/2" style={{ width: frameSize.w, aspectRatio: frameSize.aspect }}>
            {frame}
          </div>
          <div className="absolute bottom-[5.5cqh] left-[8cqw] z-20">{vendorMark}</div>
        </>
      )}

      <SetupGearButton onOpenPin={onOpenPin} color={dark ? '#F3EAD8' : ink} border={withAlpha(dark ? '#F3EAD8' : ink, 0.4)} />
    </div>
  );
};

export default CowboyView;
