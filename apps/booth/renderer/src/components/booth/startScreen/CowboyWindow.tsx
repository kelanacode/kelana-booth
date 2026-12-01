import React, { useId } from 'react';
import { FloralCluster, type RoseTone } from './WeddingRomanceView';

/**
 * The western "window" for the live camera: a weathered-wood frame with a
 * crossbeam, a cowboy hat resting on top with a posy in its band, and dried
 * florals around it: pampas, eucalyptus and garden roses. Everything is
 * SVG/CSS, sized in `cqmin` so it scales with the booth screen. The wood and
 * felt are tinted per tone (light, dark, neutral).
 */

export type WindowTone = 'light' | 'dark' | 'neutral';

interface Finish {
  /** Wood: highlight, base, shadow. */
  wood: [string, string, string];
  /** Hardware (nails, brackets). */
  metal: string;
  /** Pampas plume colours. */
  pampas: [string, string];
}

const FINISH: Record<WindowTone, Finish> = {
  light: {
    wood: ['#CDBB9E', '#A8957A', '#6F5F49'],
    metal: '#B08D57',
    pampas: ['#F1E4C8', '#D8C096'],
  },
  dark: {
    wood: ['#5A4331', '#3A2A1E', '#1E140D'],
    metal: '#C9A66B',
    pampas: ['#EBD9B4', '#C8A56E'],
  },
  neutral: {
    wood: ['#EFE7D8', '#D9CDB6', '#A89A80'],
    metal: '#B08D57',
    pampas: ['#F6EAD0', '#E0CBA0'],
  },
};

const ROSES: RoseTone[] = [
  { light: '#FFFFFF', base: '#F1D8CC', edge: '#C99A8A' },
  { light: '#FFFFFF', base: '#F6ECDD', edge: '#CDB896' },
  { light: '#FFF3DA', base: '#E3C79A', edge: '#A88150' },
];

/** A cowboy hat resting on the beam: shaded felt, a ribbon band and a small rose-and-eucalyptus posy. */
export const BeamHat: React.FC<{ tone: WindowTone; className?: string; style?: React.CSSProperties }> = ({ tone, className, style }) => {
  const id = useId().replace(/:/g, '');
  const felt: Record<WindowTone, [string, string, string]> = {
    light: ['#EBDDC0', '#CDB68F', '#8E7650'],
    dark: ['#8A6C4C', '#5E4630', '#2E2015'],
    neutral: ['#FBF4E4', '#E6DABF', '#B7A683'],
  };
  const c = felt[tone];
  const band = tone === 'dark' ? '#C9A66B' : '#64563C';
  return (
    <svg viewBox="0 0 300 150" className={className} style={style} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}c`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={c[0]} />
          <stop offset=".5" stopColor={c[1]} />
          <stop offset="1" stopColor={c[2]} />
        </linearGradient>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={c[2]} />
          <stop offset=".28" stopColor={c[0]} />
          <stop offset=".62" stopColor={c[1]} />
          <stop offset="1" stopColor={c[2]} />
        </linearGradient>
        <filter id={`${id}d`} x="-10%" y="-10%" width="120%" height="140%">
          <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#000" floodOpacity=".4" />
        </filter>
      </defs>
      <g filter={`url(#${id}d)`}>
        {/* brim: rolled up at the sides, shadowed under the crown */}
        <path d="M8 84 C26 130 90 138 150 138 C210 138 274 130 292 84 C296 134 220 150 150 150 C80 150 4 134 8 84Z" fill={c[2]} opacity=".55" />
        <path d="M6 80 C24 120 90 126 150 126 C210 126 276 120 294 80 C298 128 222 142 150 142 C78 142 2 128 6 80Z" fill={`url(#${id}b)`} />
        {/* crown with a cattleman crease */}
        <path d="M76 120 C64 70 78 22 116 20 C130 19 138 38 150 38 C162 38 170 19 184 20 C222 22 236 70 224 120Z" fill={`url(#${id}c)`} />
        <path d="M116 20 C108 52 108 88 112 118 M184 20 C192 52 192 88 188 118" stroke="#000" strokeOpacity=".16" strokeWidth="2.4" fill="none" />
        <path d="M92 104 C86 74 92 44 112 30" stroke="#fff" strokeOpacity=".5" strokeWidth="4" fill="none" strokeLinecap="round" />
        {/* ribbon band */}
        <path d="M75 100 H225 L223 120 H77Z" fill={band} />
        <path d="M75 100 H225" stroke="#fff" strokeOpacity=".3" strokeWidth="1.4" />
      </g>
    </svg>
  );
};

/** Pampas grass: feathery plumes on slender curved stems. */
export const PampasSpray: React.FC<{ tone: WindowTone; className?: string; style?: React.CSSProperties; flip?: boolean }> = ({ tone, className, style, flip }) => {
  const f = FINISH[tone];
  const stems: Array<{ tip: [number, number]; ctrl: [number, number] }> = [
    { tip: [30, 28], ctrl: [44, 90] },
    { tip: [56, 14], ctrl: [60, 80] },
    { tip: [84, 24], ctrl: [70, 88] },
    { tip: [104, 52], ctrl: [82, 110] },
    { tip: [14, 62], ctrl: [40, 112] },
  ];
  return (
    <svg viewBox="0 0 120 170" className={className} style={style} aria-hidden="true" fill="none" strokeLinecap="round">
      <g transform={flip ? 'translate(120 0) scale(-1 1)' : undefined}>
        {stems.map(({ tip, ctrl }, i) => (
          <g key={i}>
            <path d={`M60 168 Q ${ctrl[0]} ${ctrl[1]} ${tip[0]} ${tip[1]}`} stroke="#A99A78" strokeWidth="1.1" />
            {Array.from({ length: 26 }, (_, k) => {
              const a = ((k / 26) * 2 - 1) * 0.9 + (i - 2) * 0.1;
              const len = 10 + ((k * 7 + i * 3) % 9);
              return (
                <path
                  key={k}
                  d={`M${tip[0]} ${tip[1] + 6} q ${Math.sin(a) * len * 0.9} ${-len * 0.6} ${Math.sin(a) * len * 1.6} ${-len * 1.5 + Math.abs(a) * 6}`}
                  stroke={k % 3 === 0 ? f.pampas[1] : f.pampas[0]}
                  strokeWidth={k % 2 ? 1.1 : 0.8}
                  opacity={0.8}
                />
              );
            })}
          </g>
        ))}
      </g>
    </svg>
  );
};

/** A fine wood-grain overlay, stretched along the plank. */
const Grain: React.FC<{ opacity?: number }> = ({ opacity = 0.5 }) => {
  const id = useId().replace(/:/g, '');
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full mix-blend-multiply" style={{ opacity }} aria-hidden="true">
      <filter id={id}>
        <feTurbulence type="fractalNoise" baseFrequency="0.012 0.42" numOctaves="4" stitchTiles="stitch" />
        <feColorMatrix values="0 0 0 0 0.16  0 0 0 0 0.1  0 0 0 0 0.05  0 0 0 1.2 -0.15" />
      </filter>
      <rect width="100%" height="100%" filter={`url(#${id})`} />
    </svg>
  );
};

/**
 * The window itself. The parent sizes it (the camera fills the opening);
 * the skull and florals overflow above and beside it.
 */
export const RustWindow: React.FC<{
  tone: WindowTone;
  /** The live camera / slideshow, already rounded-rect sized to fill. */
  children: React.ReactNode;
}> = ({ tone, children }) => {
  const f = FINISH[tone];
  const woodBg = `linear-gradient(180deg, ${f.wood[0]} 0%, ${f.wood[1]} 45%, ${f.wood[2]} 100%)`;
  const nail = { background: `radial-gradient(circle at 35% 30%, #FFF4D6, ${f.metal} 55%, #5A4220)`, boxShadow: '0.2cqmin 0.3cqmin 0.3cqmin rgba(0,0,0,0.5)' };
  return (
    <div className="relative h-full w-full" style={{ filter: `drop-shadow(0 2.2cqmin 2.8cqmin rgba(0,0,0,${tone === 'dark' ? 0.6 : 0.3}))` }}>
      {/* posts + frame */}
      <div
        className="absolute inset-0"
        style={{
          background: woodBg,
          borderRadius: '0.5cqmin',
          padding: '3cqmin 2.8cqmin 3.2cqmin',
          boxShadow: `inset 0 0.5cqmin 0.5cqmin rgba(255,255,255,0.28), inset 0 -0.8cqmin 1cqmin rgba(0,0,0,0.4)`,
        }}
      >
        <Grain opacity={tone === 'dark' ? 0.7 : 0.5} />
        <div className="relative h-full w-full" style={{ boxShadow: `0 0 0 0.35cqmin ${f.metal}, 0 0 0 0.9cqmin rgba(0,0,0,0.35), inset 0 0 2.4cqmin rgba(0,0,0,0.55)` }}>
          {children}
        </div>
      </div>
      {/* crossbeam on top, overhanging the posts */}
      <div
        className="absolute"
        style={{ left: '-5%', right: '-5%', top: '-2.6cqmin', height: '5cqmin', background: woodBg, borderRadius: '0.5cqmin', boxShadow: 'inset 0 0.4cqmin 0.4cqmin rgba(255,255,255,0.3), inset 0 -0.6cqmin 0.8cqmin rgba(0,0,0,0.45)' }}
      >
        <Grain opacity={tone === 'dark' ? 0.7 : 0.5} />
        <span className="absolute left-[3%] top-1/2 h-[1.1cqmin] w-[1.1cqmin] -translate-y-1/2 rounded-full" style={nail} />
        <span className="absolute right-[3%] top-1/2 h-[1.1cqmin] w-[1.1cqmin] -translate-y-1/2 rounded-full" style={nail} />
      </div>
      {/* sill at the bottom */}
      <div
        className="absolute"
        style={{ left: '-3%', right: '-3%', bottom: '-2.2cqmin', height: '3.6cqmin', background: woodBg, borderRadius: '0.5cqmin', boxShadow: 'inset 0 0.3cqmin 0.3cqmin rgba(255,255,255,0.3), inset 0 -0.5cqmin 0.7cqmin rgba(0,0,0,0.45)' }}
      >
        <Grain opacity={tone === 'dark' ? 0.7 : 0.5} />
      </div>
      {/* corner brackets */}
      {['left-[1.1cqmin] top-[3.2cqmin]', 'right-[1.1cqmin] top-[3.2cqmin]', 'left-[1.1cqmin] bottom-[1.8cqmin]', 'right-[1.1cqmin] bottom-[1.8cqmin]'].map((pos) => (
        <span key={pos} className={`absolute ${pos} h-[1cqmin] w-[1cqmin] rounded-full`} style={nail} />
      ))}

      {/* pampas behind the skull and the roses */}
      <PampasSpray tone={tone} className="pointer-events-none absolute" style={{ left: '-13%', top: '-30%', width: '34%', transform: 'rotate(-14deg)' }} />
      <PampasSpray tone={tone} flip className="pointer-events-none absolute" style={{ right: '-13%', top: '-30%', width: '34%', transform: 'rotate(14deg)' }} />
      {/* a cowboy hat resting on the beam, a small posy tucked into its band */}
      <BeamHat tone={tone} className="pointer-events-none absolute left-1/2" style={{ top: '-37%', width: '50%', transform: 'translateX(-50%) rotate(-2deg)' }} />
      <FloralCluster tones={ROSES} className="pointer-events-none absolute" style={{ left: '50%', top: '-17%', width: '17%', transform: 'translateX(18%) rotate(8deg)' }} />
      {/* florals tucked at the beam ends and one low corner */}
      <FloralCluster tones={ROSES} className="pointer-events-none absolute" style={{ left: '-17%', top: '-14%', width: '38%', transform: 'rotate(-18deg)' }} />
      <FloralCluster tones={ROSES} flip className="pointer-events-none absolute" style={{ right: '-17%', top: '-14%', width: '38%', transform: 'rotate(18deg)' }} />
      <FloralCluster tones={ROSES} flip className="pointer-events-none absolute" style={{ bottom: '-13%', right: '-15%', width: '36%', transform: 'rotate(150deg)' }} />
      <FloralCluster tones={ROSES} className="pointer-events-none absolute" style={{ left: '-13%', bottom: '-12%', width: '30%', transform: 'rotate(-150deg)' }} />
    </div>
  );
};
