import React, { useId } from 'react';
import { FloralCluster, type RoseTone } from './WeddingRomanceView';

/**
 * The western "window" for the live camera: a weathered-wood frame with a
 * crossbeam, a mounted steer skull on top (bone, softly shaded, with long
 * curved horns) and dried florals around it: pampas, eucalyptus and garden
 * roses. Everything is SVG/CSS, sized in `cqmin` so it scales with the booth
 * screen. The wood and bone are tinted per tone (light, dark, neutral).
 */

export type WindowTone = 'light' | 'dark' | 'neutral';

interface Finish {
  /** Wood: highlight, base, shadow. */
  wood: [string, string, string];
  /** Bone: highlight, base, shadow. */
  bone: [string, string, string];
  /** Hardware (nails, brackets). */
  metal: string;
  /** Pampas plume colours. */
  pampas: [string, string];
  /** The dark of eye sockets and the cavities. */
  socket: string;
}

const FINISH: Record<WindowTone, Finish> = {
  light: {
    wood: ['#CDBB9E', '#A8957A', '#6F5F49'],
    bone: ['#FBF5E6', '#E9DEC6', '#B9A988'],
    metal: '#B08D57',
    pampas: ['#F1E4C8', '#D8C096'],
    socket: '#4A3E30',
  },
  dark: {
    wood: ['#5A4331', '#3A2A1E', '#1E140D'],
    bone: ['#F2E8D2', '#DDCFB0', '#A2916F'],
    metal: '#C9A66B',
    pampas: ['#EBD9B4', '#C8A56E'],
    socket: '#150F0A',
  },
  neutral: {
    wood: ['#EFE7D8', '#D9CDB6', '#A89A80'],
    bone: ['#FFFDF6', '#EFE7D6', '#C7BA9C'],
    metal: '#B08D57',
    pampas: ['#F6EAD0', '#E0CBA0'],
    socket: '#5A4E3E',
  },
};

const ROSES: RoseTone[] = [
  { light: '#FFFFFF', base: '#F1D8CC', edge: '#C99A8A' },
  { light: '#FFFFFF', base: '#F6ECDD', edge: '#CDB896' },
  { light: '#FFF3DA', base: '#E3C79A', edge: '#A88150' },
];

/** A longhorn steer skull, front view, with the horns sweeping out and up. */
export const SteerSkull: React.FC<{ tone: WindowTone; className?: string; style?: React.CSSProperties }> = ({ tone, className, style }) => {
  const id = useId().replace(/:/g, '');
  const f = FINISH[tone];
  const horn = (
    <g>
      <path
        d="M118 40 C86 30 54 38 30 22 C20 16 12 8 8 2 C14 14 24 24 34 30 C58 46 90 48 118 56 Z"
        fill={`url(#${id}h)`}
      />
      <path d="M116 42 C88 36 60 42 34 30" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M118 56 C92 50 62 48 34 30" fill="none" stroke={f.bone[2]} strokeOpacity=".7" strokeWidth="1.4" strokeLinecap="round" />
    </g>
  );
  return (
    <svg viewBox="0 0 300 170" className={className} style={style} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={f.bone[0]} />
          <stop offset=".45" stopColor={f.bone[1]} />
          <stop offset="1" stopColor={f.bone[2]} />
        </linearGradient>
        <linearGradient id={`${id}h`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={f.bone[2]} />
          <stop offset=".5" stopColor={f.bone[1]} />
          <stop offset="1" stopColor={f.bone[0]} />
        </linearGradient>
        <radialGradient id={`${id}s`} cx=".5" cy=".4" r=".7">
          <stop offset="0" stopColor={f.socket} />
          <stop offset="1" stopColor="#000" />
        </radialGradient>
        <filter id={`${id}d`} x="-10%" y="-10%" width="120%" height="130%">
          <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#000" floodOpacity=".4" />
        </filter>
      </defs>
      <g filter={`url(#${id}d)`}>
        {/* left horn, right horn mirrored */}
        {horn}
        <g transform="translate(300 0) scale(-1 1)">{horn}</g>
        {/* skull */}
        <path
          d="M150 14 C128 14 112 28 110 50 C108 66 114 80 120 92 C124 104 126 118 132 132 C136 142 144 150 150 150 C156 150 164 142 168 132 C174 118 176 104 180 92 C186 80 192 66 190 50 C188 28 172 14 150 14Z"
          fill={`url(#${id}b)`}
        />
        {/* brow ridge + cheek shading */}
        <path d="M118 48 C130 40 170 40 182 48" fill="none" stroke={f.bone[2]} strokeOpacity=".55" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M122 90 C126 108 130 126 138 140 M178 90 C174 108 170 126 162 140" fill="none" stroke={f.bone[2]} strokeOpacity=".45" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M150 22 V44" stroke={f.bone[2]} strokeOpacity=".5" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M134 22 C128 30 124 40 124 46" fill="none" stroke="#fff" strokeOpacity=".6" strokeWidth="3" strokeLinecap="round" />
        {/* eye sockets */}
        <ellipse cx="130" cy="64" rx="10.5" ry="13.5" transform="rotate(-8 130 64)" fill={`url(#${id}s)`} />
        <ellipse cx="170" cy="64" rx="10.5" ry="13.5" transform="rotate(8 170 64)" fill={`url(#${id}s)`} />
        {/* nasal opening + nostrils */}
        <path d="M150 88 C143 98 142 108 146 114 H154 C158 108 157 98 150 88Z" fill={`url(#${id}s)`} />
        <ellipse cx="143" cy="132" rx="4" ry="6" fill={f.socket} opacity=".9" />
        <ellipse cx="157" cy="132" rx="4" ry="6" fill={f.socket} opacity=".9" />
        {/* a hairline crack for character */}
        <path d="M168 24 C164 30 166 36 162 42" fill="none" stroke={f.bone[2]} strokeOpacity=".6" strokeWidth="1" strokeLinecap="round" />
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
      {/* the skull, centred on the beam */}
      <SteerSkull tone={tone} className="pointer-events-none absolute left-1/2" style={{ top: '-37.5%', width: '58%', transform: 'translateX(-50%)' }} />
      {/* florals tucked at the beam ends and one low corner */}
      <FloralCluster tones={ROSES} className="pointer-events-none absolute" style={{ left: '-17%', top: '-14%', width: '38%', transform: 'rotate(-18deg)' }} />
      <FloralCluster tones={ROSES} flip className="pointer-events-none absolute" style={{ right: '-17%', top: '-14%', width: '38%', transform: 'rotate(18deg)' }} />
      <FloralCluster tones={ROSES} flip className="pointer-events-none absolute" style={{ bottom: '-13%', right: '-15%', width: '36%', transform: 'rotate(150deg)' }} />
      <FloralCluster tones={ROSES} className="pointer-events-none absolute" style={{ left: '-13%', bottom: '-12%', width: '30%', transform: 'rotate(-150deg)' }} />
    </div>
  );
};
