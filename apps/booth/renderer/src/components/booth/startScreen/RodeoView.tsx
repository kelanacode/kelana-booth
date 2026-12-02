import React, { useEffect, useRef, useState } from 'react';
import type { BoothBackground, BoothCopywriting, BoothTheme } from '@photo-booth/types';
import { KelanaLogo } from '../../brand/KelanaLogo';
import { SetupGearButton } from './StartScreenParts';
import Monogram from './Monogram';

/**
 * "Last Rodeo" start screens, one per photostrip frame (docs/frames/last-rodeo) so the booth and the print match:
 *  - saloon:  rustic wood planks, gold stars, horseshoe, parchment plaque, gold-framed camera
 *  - wanted:  sepia "Rodeo Times" newspaper with a huge WANTED headline and a reward banner
 *  - sunset:  orange desert sunset, mesas, cacti and the couple riding out
 *  - barn:    dark barn wood, lanterns, a lasso-rope frame and a cream name plate
 *  - sheriff: black and cream (the white and black backdrops), stars and rope, thick black frame
 *
 * Copy mapping: bumperBrand → monogram label, bumperCaption1 → "Last Rodeo", bumperCaption2 → names,
 * bumperCaption3 → date line, bumperTapToStart → the button.
 */

export type RodeoVariant = 'saloon' | 'wanted' | 'sunset' | 'barn' | 'sheriff';

export interface RodeoViewProps {
  variant: RodeoVariant;
  copy: BoothCopywriting;
  theme: BoothTheme;
  /** Unused: with no live camera the frame shows a "Live Camera" text placeholder. */
  photos?: string[];
  cameraFeed?: React.ReactNode;
  background?: BoothBackground;
  onAdvance?: () => void;
  onOpenPin?: () => void;
}

const FONT_HREF =
  'https://fonts.googleapis.com/css2?family=Rye&family=Alfa+Slab+One&family=Special+Elite&family=Anton&family=Oswald:wght@500;700&display=swap';
const RYE = "'Rye', 'Alfa Slab One', serif";
const SLAB = "'Alfa Slab One', 'Rye', serif";
const TYPE = "'Special Elite', 'Courier New', monospace";
const OSW = "'Oswald', 'Anton', sans-serif";
const ANTON = "'Anton', 'Oswald', sans-serif";

const FOIL = 'linear-gradient(100deg, #8B6B3A 0%, #F0D88E 28%, #C9A04C 52%, #F6E7B4 76%, #8B6B3A 100%)';
const FOIL_DIAG = 'linear-gradient(135deg, #8B6B3A 0%, #F6E7B4 26%, #C9A04C 52%, #F6E7B4 78%, #8B6B3A 100%)';
const PARCH = '#E9D5A6';

const useFonts = () => {
  useEffect(() => {
    if (document.querySelector(`link[href="${FONT_HREF}"]`)) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = FONT_HREF;
    document.head.appendChild(link);
  }, []);
};

const starPoints = (cx: number, cy: number, r: number) =>
  Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.42;
    return `${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`;
  }).join(' ');

const Star: React.FC<{ size: string; fill?: string; stroke?: string; style?: React.CSSProperties }> = ({ size, fill = 'url(#rv-gold)', stroke = '#5A3E14', style }) => (
  <svg viewBox="0 0 100 100" style={{ width: size, height: size, overflow: 'visible', ...style }} aria-hidden="true">
    <polygon points={starPoints(50, 52, 48)} fill={fill} stroke={stroke} strokeWidth="3" strokeLinejoin="round" />
  </svg>
);

const StarRow: React.FC<{ fill?: string; stroke?: string; size?: number }> = ({ fill, stroke, size = 3.4 }) => (
  <div className="flex items-end justify-center gap-[1.2cqmin]" aria-hidden="true">
    <Star size={`${size * 0.7}cqmin`} fill={fill} stroke={stroke} />
    <Star size={`${size}cqmin`} fill={fill} stroke={stroke} />
    <Star size={`${size * 0.7}cqmin`} fill={fill} stroke={stroke} />
  </div>
);

/** Shared SVG paint (gradients) referenced by the ornaments. */
const Defs: React.FC = () => (
  <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
    <defs>
      <linearGradient id="rv-gold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#8B6B3A" />
        <stop offset=".3" stopColor="#F6E7B4" />
        <stop offset=".55" stopColor="#C9A04C" />
        <stop offset="1" stopColor="#7A5A28" />
      </linearGradient>
      <linearGradient id="rv-steel" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#E8E8E8" />
        <stop offset=".45" stopColor="#8E8E8E" />
        <stop offset="1" stopColor="#3A3A3A" />
      </linearGradient>
      <filter id="rv-wood" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.004 0.2" numOctaves="4" seed="7" />
        <feColorMatrix values="0 0 0 0 .08  0 0 0 0 .05  0 0 0 0 .02  0 0 0 1.3 -.2" />
      </filter>
      <filter id="rv-paper" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="5" />
        <feColorMatrix values="0 0 0 0 .35  0 0 0 0 .25  0 0 0 0 .1  0 0 0 .9 0" />
      </filter>
    </defs>
  </svg>
);

/** Horseshoe, points up. */
const Horseshoe: React.FC<{ size: string; style?: React.CSSProperties }> = ({ size, style }) => (
  <svg viewBox="-60 -60 120 120" style={{ width: size, height: size, filter: 'drop-shadow(0 0.5cqmin 0.5cqmin rgba(0,0,0,.5))', ...style }} aria-hidden="true">
    <path d="M-34 44 L-34 -6 A34 40 0 0 1 34 -6 L34 44" fill="none" stroke="url(#rv-steel)" strokeWidth="18" strokeLinecap="round" />
    <g fill="#2A1D12">
      {[[-34, -16], [-34, 6], [-30, 28], [34, -16], [34, 6], [30, 28], [-18, -36], [18, -36]].map(([x, y]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r="3.4" />
      ))}
    </g>
  </svg>
);

/** Sheriff badge (six-point star with balls). */
const Badge: React.FC<{ size: string; style?: React.CSSProperties }> = ({ size, style }) => {
  const pts = Array.from({ length: 12 }, (_, i) => {
    const a = (Math.PI / 6) * i - Math.PI / 2;
    const r = i % 2 === 0 ? 48 : 30;
    return `${(50 + r * Math.cos(a)).toFixed(1)},${(50 + r * Math.sin(a)).toFixed(1)}`;
  }).join(' ');
  return (
    <svg viewBox="0 0 100 100" style={{ width: size, height: size, filter: 'drop-shadow(0 0.6cqmin 0.6cqmin rgba(0,0,0,.5))', ...style }} aria-hidden="true">
      <polygon points={pts} fill="url(#rv-gold)" stroke="#5A3E14" strokeWidth="2.2" strokeLinejoin="round" />
      {Array.from({ length: 6 }, (_, i) => (
        <circle key={i} cx={50 + 48 * Math.cos((Math.PI / 3) * i - Math.PI / 2)} cy={50 + 48 * Math.sin((Math.PI / 3) * i - Math.PI / 2)} r="4.6" fill="url(#rv-gold)" stroke="#5A3E14" strokeWidth="1.6" />
      ))}
      <circle cx="50" cy="50" r="22" fill="none" stroke="#5A3E14" strokeWidth="2" />
      <text x="50" y="45" textAnchor="middle" fontFamily="Alfa Slab One" fontSize="10" fill="#4A320F">★</text>
      <text x="50" y="60" textAnchor="middle" fontFamily="Alfa Slab One" fontSize="9" fill="#4A320F">RODEO</text>
    </svg>
  );
};

const Cactus: React.FC<{ h: string; color: string; style?: React.CSSProperties }> = ({ h, color, style }) => (
  <svg viewBox="0 0 60 120" style={{ height: h, width: 'auto', ...style }} aria-hidden="true">
    <g fill={color}>
      <rect x="24" y="8" width="13" height="108" rx="6.5" />
      <path d="M24 70 H14 a5 5 0 0 1 -5 -5 V44 a6 6 0 0 1 12 0 V58 H24z" />
      <path d="M37 56 H47 a5 5 0 0 0 5 -5 V30 a6 6 0 0 0 -12 0 V44 H37z" />
    </g>
  </svg>
);

const rope = (light: string, dark: string, t: string): React.CSSProperties => ({
  background: `repeating-linear-gradient(58deg, ${dark} 0 calc(${t} * .4), ${light} calc(${t} * .4) calc(${t} * .8))`,
});

const Rope: React.FC<{ light?: string; dark?: string; thickness?: string; style?: React.CSSProperties }> = ({ light = '#D8BC82', dark = '#5A4126', thickness = '1.5cqmin', style }) => (
  <div
    aria-hidden="true"
    style={{ height: thickness, borderRadius: thickness, boxShadow: '0 0.2cqmin 0.3cqmin rgba(0,0,0,.45)', ...rope(light, dark, thickness), ...style }}
  />
);

/** A rope frame: a rope-striped ring around its children. */
const RopeBox: React.FC<{ t: string; light?: string; dark?: string; children: React.ReactNode; style?: React.CSSProperties }> = ({ t, light = '#D8BC82', dark = '#5A4126', children, style }) => (
  <div className="relative h-full w-full" style={{ padding: t, borderRadius: '0.8cqmin', filter: 'drop-shadow(0 0.5cqmin 0.6cqmin rgba(0,0,0,.5))', ...rope(light, dark, t), ...style }}>
    <div className="relative h-full w-full overflow-hidden" style={{ boxShadow: '0 0 0 0.25cqmin rgba(0,0,0,.4)' }}>{children}</div>
  </div>
);

const Nail: React.FC<{ style: React.CSSProperties }> = ({ style }) => (
  <span
    aria-hidden="true"
    className="absolute rounded-full"
    style={{ width: '1.5cqmin', height: '1.5cqmin', background: 'radial-gradient(circle at 35% 30%, #F3E2B4, #8A6A33 60%, #3B2A12)', boxShadow: '0.2cqmin 0.4cqmin 0.4cqmin rgba(0,0,0,.55)', ...style }}
  />
);

const woodBg = (c1: string, c2: string, plank: string, opacity = 0.9): React.ReactNode => (
  <>
    <div className="absolute inset-0" style={{ background: `linear-gradient(90deg, ${c1}, ${c2} 55%, ${c1})` }} />
    <svg className="absolute inset-0 h-full w-full" style={{ mixBlendMode: 'multiply', opacity }} aria-hidden="true">
      <rect width="100%" height="100%" filter="url(#rv-wood)" />
    </svg>
    <div
      className="absolute inset-0"
      style={{
        background: `repeating-linear-gradient(180deg, transparent 0, transparent calc(${plank} - 0.5cqmin), rgba(20,12,6,.85) calc(${plank} - 0.5cqmin), rgba(20,12,6,.85) ${plank})`,
      }}
    />
  </>
);

export const RodeoView: React.FC<RodeoViewProps> = ({ variant, copy, cameraFeed, onAdvance, onOpenPin }) => {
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

  const names = copy.bumperCaption2;
  const date = copy.bumperCaption3;
  const title = copy.bumperCaption1;

  // ------------------------------------------------------------------ per-variant palette
  const P = {
    saloon: { ink: '#4A2514', sub: '#6B4622', gear: '#F4E6C4', vendor: '#F4E6C4', vendorBg: '#3A2616' },
    wanted: { ink: '#2B2620', sub: '#5A4A2A', gear: '#2B2620', vendor: '#2B2620', vendorBg: '#D3B97B' },
    sunset: { ink: '#FFF1CC', sub: '#FFE2A8', gear: '#FFF1CC', vendor: '#4A1A08', vendorBg: '#FFE2A8' },
    barn: { ink: '#F4E1B0', sub: '#D9C28A', gear: '#F4E1B0', vendor: '#F4E1B0', vendorBg: '#1F130A' },
    sheriff: { ink: '#F4F0E6', sub: '#D8D4C8', gear: '#111111', vendor: '#F4F0E6', vendorBg: '#111111' },
  }[variant];

  // ------------------------------------------------------------------ the camera window and its frame
  const placeholder = (
    <div
      className="absolute inset-0 flex flex-col items-center justify-center text-center"
      style={{ background: 'radial-gradient(90% 90% at 50% 40%, #3B3028, #14100C)' }}
    >
      <span className="uppercase" style={{ fontFamily: OSW, fontSize: portrait ? '3.8cqmin' : '3.2cqmin', letterSpacing: '0.4em', paddingLeft: '0.4em', color: '#F0D88E', whiteSpace: 'nowrap' }}>
        Live Camera
      </span>
      <span className="mt-[1.6cqmin] h-px w-[10cqmin]" style={{ background: '#C9A04C' }} />
      <span className="mt-[1.6cqmin] uppercase" style={{ fontFamily: TYPE, fontSize: portrait ? '3cqmin' : '2.4cqmin', letterSpacing: '0.3em', paddingLeft: '0.3em', color: '#F0D88E', whiteSpace: 'nowrap' }}>
        Foto Pengantin
      </span>
    </div>
  );
  const windowInner = (
    <div className="relative h-full w-full overflow-hidden" style={{ backgroundColor: '#14100C' }}>
      {placeholder}
      {cameraFeed}
      <div className="pointer-events-none absolute inset-0" style={{ boxShadow: 'inset 0 0 3cqmin rgba(0,0,0,.5)' }} />
    </div>
  );

  const goldFrame = (
    <div className="relative h-full w-full" style={{ filter: 'drop-shadow(0 0.8cqmin 1cqmin rgba(0,0,0,.55))' }}>
      <div className="absolute inset-0" style={{ background: FOIL_DIAG, padding: '1.1cqmin', boxShadow: 'inset 0 0.2cqmin 0.3cqmin rgba(255,255,255,.6), inset 0 -0.3cqmin 0.4cqmin rgba(80,50,10,.5)' }}>
        <div className="h-full w-full" style={{ background: '#2B1A0E', padding: '0.7cqmin' }}>
          <div className="relative h-full w-full" style={{ boxShadow: '0 0 0 0.25cqmin #C9A04C' }}>{windowInner}</div>
        </div>
      </div>
    </div>
  );

  const frame: Record<RodeoVariant, React.ReactNode> = {
    saloon: (
      <div className="relative h-full w-full">
        {goldFrame}
        <Horseshoe size="9cqmin" style={{ position: 'absolute', left: '-4cqmin', bottom: '-3cqmin', transform: 'rotate(-18deg)' }} />
        <Badge size="10cqmin" style={{ position: 'absolute', right: '-3.6cqmin', bottom: '-3.6cqmin' }} />
      </div>
    ),
    wanted: (
      <div className="relative h-full w-full" style={{ background: '#E7D4A2', padding: '1.2cqmin', boxShadow: '0 0 0 0.45cqmin #2B2620, 0 0 0 0.9cqmin #E7D4A2, 0 0 0 1.2cqmin rgba(43,38,32,.5), 0 1cqmin 1.4cqmin rgba(0,0,0,.35)' }}>
        <div className="relative h-full w-full" style={{ boxShadow: '0 0 0 0.3cqmin #2B2620' }}>{windowInner}</div>
      </div>
    ),
    sunset: (
      <div className="relative h-full w-full" style={{ background: '#7A2E12', padding: '1.2cqmin', boxShadow: '0 0 0 0.35cqmin #F6D08A, 0 0.8cqmin 1.4cqmin rgba(40,10,2,.55)' }}>
        <div className="relative h-full w-full" style={{ boxShadow: '0 0 0 0.35cqmin #F6D08A' }}>{windowInner}</div>
      </div>
    ),
    barn: (
      <div className="relative h-full w-full">
        <RopeBox t="1.8cqmin">{windowInner}</RopeBox>
        {[[-0.4, -0.4], [97, -0.4], [-0.4, 97], [97, 97]].map(([l, t]) => (
          <Nail key={`${l}${t}`} style={{ left: `${l}%`, top: `${t}%` }} />
        ))}
      </div>
    ),
    sheriff: (
      <div className="relative h-full w-full" style={{ background: '#111', padding: '1.8cqmin', boxShadow: '0 0.8cqmin 1.2cqmin rgba(0,0,0,.4)' }}>
        <div className="relative h-full w-full" style={{ boxShadow: '0 0 0 0.3cqmin #F4F0E6' }}>{windowInner}</div>
        <Badge size="10cqmin" style={{ position: 'absolute', left: '50%', bottom: '-6cqmin', transform: 'translateX(-50%)' }} />
      </div>
    ),
  };

  // ------------------------------------------------------------------ the button
  const cta = (() => {
    const base: React.CSSProperties = { fontSize: '3cqmin', letterSpacing: '0.24em', padding: '2.2cqmin 5cqmin 2.2cqmin 5.3cqmin' };
    switch (variant) {
      case 'saloon':
        return { ...base, fontFamily: RYE, color: '#3A2210', background: FOIL, boxShadow: '0 0 0 0.3cqmin #5A3E14, 0 1cqmin 1.6cqmin rgba(0,0,0,.5)' };
      case 'wanted':
        return { ...base, fontFamily: OSW, color: '#F0E2B8', background: '#2B2620', boxShadow: '0 0 0 0.4cqmin #E7D4A2, 0 0 0 0.7cqmin #2B2620' };
      case 'sunset':
        return { ...base, fontFamily: RYE, color: '#4A1A08', background: '#FFE2A8', boxShadow: '0 0 0 0.35cqmin #7A2E12, 0 1cqmin 1.6cqmin rgba(40,10,2,.55)' };
      case 'barn':
        return { ...base, fontFamily: RYE, color: '#3A2616', background: '#EFE0B8', boxShadow: '0 0 0 0.35cqmin #3A2616, 0 0 0 0.7cqmin #EFE0B8, 0 1cqmin 1.6cqmin rgba(0,0,0,.6)' };
      default:
        return { ...base, fontFamily: SLAB, color: '#111', background: '#F4F0E6', boxShadow: '0 0 0 0.4cqmin #111, 0 0 0 0.8cqmin #F4F0E6' };
    }
  })();

  const vendor = (
    <div className="relative z-20 flex items-center gap-[1.2cqmin]" style={{ opacity: 0.85 }}>
      <span className="text-[2cqmin] uppercase" style={{ fontFamily: OSW, fontWeight: 500, letterSpacing: '0.3em', color: P.vendor }}>photobooth by</span>
      <KelanaLogo className="h-[3cqmin] w-auto" ink={P.vendor} light={P.vendorBg} />
    </div>
  );

  const button = (
    <span className="pb-cta-pulse relative inline-flex items-center justify-center uppercase" style={cta}>
      {copy.bumperTapToStart}
    </span>
  );

  // ------------------------------------------------------------------ lettering block (per variant)
  const mono = (h: string, fill: string) => <Monogram height={h} fill={fill} label={copy.bumperBrand} />;
  const mh = portrait ? '22cqmin' : '17cqmin';

  const lettering: Record<RodeoVariant, React.ReactNode> = {
    saloon: (
      <div className="relative z-20 flex flex-col items-center text-center">
        <StarRow />
        <div className="mt-[1cqmin]" style={{ filter: 'drop-shadow(0 0.5cqmin 0.8cqmin rgba(0,0,0,.6))' }}>{mono(mh, FOIL)}</div>
        <div
          className="relative mt-[3cqmin] px-[5cqmin] pb-[3.4cqmin] pt-[3cqmin]"
          style={{ background: `radial-gradient(120% 120% at 50% 40%, #F6E9C8, ${PARCH} 65%, #B8964F)`, boxShadow: '0 1cqmin 1.8cqmin rgba(0,0,0,.55), inset 0 0 3cqmin rgba(120,80,20,.35)', clipPath: 'polygon(0 4%, 6% 0, 14% 4%, 22% 0, 31% 4%, 40% 0, 50% 4%, 60% 0, 70% 4%, 80% 0, 90% 4%, 100% 0, 100% 100%, 0 100%)' }}
        >
          <p className="uppercase leading-none" style={{ fontFamily: RYE, fontSize: portrait ? '8cqmin' : '6.4cqmin', letterSpacing: '0.02em', color: P.ink, textShadow: '0.2cqmin 0.2cqmin 0 rgba(255,245,215,.6)' }}>{title}</p>
          {names && <p className="mt-[2cqmin] uppercase leading-none" style={{ fontFamily: OSW, fontWeight: 700, fontSize: '3.4cqmin', letterSpacing: '0.2em', paddingLeft: '0.2em', color: P.ink }}>{names}</p>}
          {date && <p className="mt-[1.4cqmin]" style={{ fontFamily: TYPE, fontSize: '2.8cqmin', letterSpacing: '0.12em', color: P.ink }}>{date}</p>}
        </div>
        <div className="mt-[4cqmin]">{button}</div>
        <div className="mt-[3cqmin]">{vendor}</div>
      </div>
    ),
    wanted: (
      <div className="relative z-20 flex flex-col items-center text-center">
        <div className="flex items-center gap-[2.4cqmin]">
          {mono(portrait ? '13cqmin' : '11cqmin', '#2B2620')}
          <div className="text-left">
            <p className="uppercase leading-none" style={{ fontFamily: OSW, fontWeight: 700, fontSize: portrait ? '5.4cqmin' : '4.4cqmin', letterSpacing: '0.12em', color: P.ink }}>{title}</p>
            {names && <p className="mt-[1.4cqmin] uppercase leading-none" style={{ fontFamily: OSW, fontWeight: 500, fontSize: '3.2cqmin', letterSpacing: '0.2em', color: P.ink }}>{names}</p>}
            {date && <p className="mt-[1.2cqmin]" style={{ fontFamily: TYPE, fontSize: '2.6cqmin', letterSpacing: '0.1em', color: P.sub }}>{date}</p>}
          </div>
        </div>
        <div className="mt-[3.4cqmin]">{button}</div>
        <div className="mt-[3cqmin]">{vendor}</div>
      </div>
    ),
    sunset: (
      <div className="relative z-20 flex flex-col items-center text-center" style={{ textShadow: '0.3cqmin 0.3cqmin 0 #5A1E0A' }}>
        <StarRow fill="#F8D98E" stroke="#7A2E12" />
        <div className="mt-[1cqmin]">{mono(mh, '#4A1A08')}</div>
        <p className="mt-[2.4cqmin] uppercase leading-none" style={{ fontFamily: RYE, fontSize: portrait ? '9cqmin' : '7cqmin', color: P.ink }}>{title}</p>
        {names && <p className="mt-[2.2cqmin] uppercase leading-none" style={{ fontFamily: OSW, fontWeight: 700, fontSize: '3.4cqmin', letterSpacing: '0.2em', paddingLeft: '0.2em', color: P.ink }}>{names}</p>}
        {date && <p className="mt-[1.4cqmin]" style={{ fontFamily: TYPE, fontSize: '2.8cqmin', letterSpacing: '0.12em', color: P.sub }}>{date}</p>}
        <div className="mt-[4cqmin]" style={{ textShadow: 'none' }}>{button}</div>
        <div className="mt-[3cqmin]" style={{ textShadow: 'none' }}>{vendor}</div>
      </div>
    ),
    barn: (
      <div className="relative z-20 flex flex-col items-center text-center">
        <div style={{ filter: 'drop-shadow(0 0.5cqmin 0.8cqmin rgba(0,0,0,.6))' }}>{mono(mh, FOIL)}</div>
        <p className="mt-[2cqmin] uppercase leading-none" style={{ fontFamily: RYE, fontSize: portrait ? '8cqmin' : '6.4cqmin', color: P.ink, textShadow: '0.3cqmin 0.3cqmin 0 #140B05' }}>{title}</p>
        <Rope style={{ width: portrait ? '60cqmin' : '38cqmin', marginTop: '2.4cqmin' }} />
        <div className="relative mt-[3cqmin] px-[5cqmin] py-[2.6cqmin]" style={{ background: '#EFE0B8', border: '0.6cqmin double #3A2616', boxShadow: '0 0.8cqmin 1.4cqmin rgba(0,0,0,.6)' }}>
          {names && <p className="uppercase leading-none" style={{ fontFamily: RYE, fontSize: portrait ? '5cqmin' : '4cqmin', color: '#3A2616' }}>{names}</p>}
          <p className="mt-[1.4cqmin] uppercase" style={{ fontFamily: OSW, fontWeight: 700, fontSize: '2.4cqmin', letterSpacing: '0.4em', paddingLeft: '0.4em', color: '#5A3A1C' }}>First Rodeo Party</p>
          {date && <p className="mt-[1cqmin]" style={{ fontFamily: TYPE, fontSize: '2.6cqmin', letterSpacing: '0.12em', color: '#3A2616' }}>{date}</p>}
        </div>
        <div className="mt-[4cqmin]">{button}</div>
        <div className="mt-[3cqmin]">{vendor}</div>
      </div>
    ),
    sheriff: (
      <div className="relative z-20 flex flex-col items-center text-center">
        <StarRow fill="#F4F0E6" stroke="#111" />
        <div className="mt-[1.4cqmin] flex items-center gap-[2.6cqmin]">
          {mono(portrait ? '17cqmin' : '14cqmin', '#F4F0E6')}
          <p className="text-left uppercase leading-[1.02]" style={{ fontFamily: SLAB, fontSize: portrait ? '8.4cqmin' : '6.8cqmin', letterSpacing: '0.03em', color: P.ink }}>
            Last<br />Rodeo
          </p>
        </div>
        <Rope light="#EDEDED" dark="#444" style={{ width: portrait ? '60cqmin' : '38cqmin', marginTop: '2.6cqmin' }} />
        {names && <p className="mt-[2.8cqmin] uppercase leading-none" style={{ fontFamily: SLAB, fontSize: '3.8cqmin', letterSpacing: '0.12em', paddingLeft: '0.12em', color: P.ink }}>{names}</p>}
        {date && <p className="mt-[1.6cqmin]" style={{ fontFamily: TYPE, fontSize: '2.8cqmin', letterSpacing: '0.16em', color: P.sub }}>{date}</p>}
        <div className="mt-[4cqmin]">{button}</div>
        <div className="mt-[3cqmin]">{vendor}</div>
      </div>
    ),
  };

  // ------------------------------------------------------------------ backdrops
  const backdrop: Record<RodeoVariant, React.ReactNode> = {
    saloon: (
      <>
        {woodBg('#7A5535', '#4A301A', '18cqmin')}
        <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(120% 110% at 50% 50%, transparent 55%, rgba(0,0,0,.55))' }} />
        {[[2.4, 2.4], [97.6, 2.4], [2.4, 97.6], [97.6, 97.6]].map(([l, t]) => (
          <Nail key={`${l}${t}`} style={{ left: `${l}%`, top: `${t}%`, transform: 'translate(-50%,-50%)' }} />
        ))}
      </>
    ),
    wanted: (
      <>
        <div className="absolute inset-0" style={{ background: 'radial-gradient(120% 90% at 50% 40%, #E7D4A2, #D3B97B 70%, #B99A58)' }} />
        <svg className="absolute inset-0 h-full w-full" style={{ mixBlendMode: 'multiply', opacity: 0.32 }} aria-hidden="true">
          <rect width="100%" height="100%" filter="url(#rv-paper)" />
        </svg>
        <div className="pointer-events-none absolute inset-[2.4cqmin]" style={{ borderTop: '0.5cqmin solid #2B2620', borderBottom: '0.5cqmin solid #2B2620' }} />
        <div className="absolute left-[2.4cqmin] right-[2.4cqmin] top-[3.6cqmin] flex justify-center" style={{ fontFamily: TYPE, fontSize: '2.6cqmin', letterSpacing: '0.3em', color: '#2B2620' }}>
          ★ &nbsp;THE RODEO TIMES&nbsp; ★
        </div>
        <div className="absolute left-[2.4cqmin] right-[2.4cqmin] bottom-[2.4cqmin] flex h-[5.6cqmin] items-center justify-center" style={{ background: '#2B2620', color: '#F0E2B8', fontFamily: TYPE, fontSize: '2.6cqmin', letterSpacing: '0.28em' }}>
          ★ REWARD: SELAMANYA BERSAMA ★
        </div>
        <div
          className="pointer-events-none absolute left-0 right-0 text-center uppercase leading-none"
          style={{ top: portrait ? '5cqh' : '7cqh', fontFamily: ANTON, fontSize: portrait ? '24cqw' : '24cqh', letterSpacing: '0.04em', color: '#2B2620', opacity: 0.96 }}
        >
          Wanted
        </div>
      </>
    ),
    sunset: (
      <>
        <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg,#F8E2AE 0%,#F4C477 26%,#E88F3F 54%,#C2551F 80%,#7A2E12 100%)' }} />
        <div className="absolute rounded-full" style={{ left: '50%', bottom: '-8cqmin', width: '74cqmin', height: '74cqmin', transform: 'translateX(-50%)', background: 'radial-gradient(circle,#FFF3CF 0,#FFE08C 55%,rgba(255,224,140,0) 72%)' }} />
        <svg className="absolute bottom-0 left-0 w-full" viewBox="0 0 600 240" preserveAspectRatio="none" style={{ height: '34cqh' }} aria-hidden="true">
          <path d="M0 150 L60 150 L84 96 L150 90 L176 150 L300 150 L330 110 L420 104 L448 150 L600 150 V240 H0Z" fill="#A9461A" opacity=".85" />
          <path d="M0 190 C120 160 240 200 360 176 S520 160 600 184 V240 H0Z" fill="#7C2E10" />
          <path d="M0 220 C150 200 300 230 600 208 V240 H0Z" fill="#3E160A" />
        </svg>
        <Cactus h="22cqmin" color="#3E160A" style={{ position: 'absolute', left: '4cqw', bottom: '2cqh' }} />
        <Cactus h="15cqmin" color="#3E160A" style={{ position: 'absolute', left: '11cqw', bottom: '1.4cqh' }} />
        <Cactus h="19cqmin" color="#3E160A" style={{ position: 'absolute', right: '3cqw', bottom: '2cqh' }} />
        <div
          className="pointer-events-none absolute"
          style={{
            right: portrait ? '4cqw' : '40cqw',
            bottom: '3cqh',
            height: portrait ? '16cqmin' : '22cqmin',
            aspectRatio: '1103 / 1030',
            background: '#2A0E06',
            WebkitMaskImage: `url(${import.meta.env.BASE_URL}art/rider-ink.png)`,
            maskImage: `url(${import.meta.env.BASE_URL}art/rider-ink.png)`,
            WebkitMaskSize: '100% 100%',
            maskSize: '100% 100%',
            transform: 'scaleX(-1)',
          }}
        />
        <div className="pointer-events-none absolute inset-0" style={{ boxShadow: 'inset 0 0 14cqmin rgba(60,20,6,.5)' }} />
      </>
    ),
    barn: (
      <>
        {woodBg('#3B2615', '#1F130A', '16cqmin', 0.95)}
        <div className="absolute" style={{ left: '-8cqmin', top: '-10cqmin', width: '60cqmin', height: '60cqmin', background: 'radial-gradient(circle,rgba(255,190,90,.5),rgba(255,160,60,0) 65%)' }} />
        <div className="absolute" style={{ right: '-8cqmin', top: '-10cqmin', width: '60cqmin', height: '60cqmin', background: 'radial-gradient(circle,rgba(255,190,90,.5),rgba(255,160,60,0) 65%)' }} />
        {['left', 'right'].map((side) => (
          <svg key={side} viewBox="0 0 52 150" className="absolute" style={{ [side]: '4cqw', top: 0, height: '17cqmin', width: 'auto' } as React.CSSProperties} aria-hidden="true">
            <line x1="26" y1="0" x2="26" y2="42" stroke="#1A1008" strokeWidth="3" />
            <rect x="12" y="40" width="28" height="8" rx="2" fill="#2A1D12" />
            <rect x="14" y="48" width="24" height="46" rx="4" fill="#FFB347" stroke="#2A1D12" strokeWidth="3" />
            <rect x="19" y="54" width="14" height="34" rx="6" fill="#FFF0B8" />
            <rect x="12" y="94" width="28" height="8" rx="2" fill="#2A1D12" />
          </svg>
        ))}
        <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(120% 110% at 50% 50%, transparent 50%, rgba(0,0,0,.6))' }} />
      </>
    ),
    sheriff: (
      <>
        <div className="absolute inset-0" style={{ background: '#F4F0E6' }} />
        <svg className="absolute inset-0 h-full w-full" style={{ mixBlendMode: 'multiply', opacity: 0.16 }} aria-hidden="true">
          <rect width="100%" height="100%" filter="url(#rv-paper)" />
        </svg>
        {portrait ? (
          <div className="absolute inset-x-0 bottom-0" style={{ height: '58%', background: '#111' }} />
        ) : (
          <div className="absolute inset-y-0 left-0" style={{ width: '52%', background: '#111' }} />
        )}
        <Rope light="#EDEDED" dark="#444" thickness="1.3cqmin" style={portrait ? { position: 'absolute', left: '2cqw', right: '2cqw', bottom: 'calc(58% - 3cqmin)' } : { position: 'absolute', top: '2cqh', bottom: '2cqh', left: 'calc(52% - 3cqmin)', width: '1.3cqmin', height: 'auto' }} />
      </>
    ),
  };

  // ------------------------------------------------------------------ layout
  const sheriffPortrait = variant === 'sheriff' && portrait;
  const camW = portrait ? 'min(74cqw,40cqh)' : variant === 'wanted' ? 'min(38cqw,56cqh)' : 'min(40cqw,66cqh)';
  const lettersLeft = variant === 'sunset' ? '6cqw' : '6cqw';

  return (
    <div
      ref={rootRef}
      onClick={onAdvance}
      className={`pb-screen relative h-full w-full select-none overflow-hidden ${onAdvance ? 'cursor-pointer' : ''}`}
      style={{ backgroundColor: variant === 'sheriff' ? '#F4F0E6' : '#3A2616', color: P.ink }}
    >
      <Defs />
      {backdrop[variant]}

      {portrait ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-[4cqh] px-[6cqw] pb-[4cqh]" style={{ paddingTop: variant === 'wanted' ? '24cqw' : '5cqh' }}>
          <div className="relative shrink-0" style={{ width: camW, aspectRatio: '4 / 3.2' }}>{frame[variant]}</div>
          <div className={sheriffPortrait ? 'mt-[4cqmin]' : ''}>{lettering[variant]}</div>
        </div>
      ) : (
        <>
          <div className="absolute top-1/2 -translate-y-1/2" style={{ left: lettersLeft, width: '42cqw', marginTop: variant === 'wanted' ? '14cqh' : 0 }}>
            <div className="flex justify-center">{lettering[variant]}</div>
          </div>
          <div className="absolute right-[7cqw] top-1/2 -translate-y-1/2" style={{ width: camW, aspectRatio: '4 / 3.2', marginTop: variant === 'wanted' ? '14cqh' : variant === 'sheriff' ? '-2cqh' : 0 }}>
            {frame[variant]}
          </div>
        </>
      )}

      <SetupGearButton onOpenPin={onOpenPin} color={P.gear} border={`${P.gear}66`} />
    </div>
  );
};

export default RodeoView;
