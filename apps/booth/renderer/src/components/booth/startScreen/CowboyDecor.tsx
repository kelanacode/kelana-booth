import React, { useId } from 'react';
import type { RoseTone } from './WeddingRomanceView';

/**
 * Small decorative pieces for the Last Rodeo camera frame: a cowboy hat that
 * rests on top of the frame (shaded felt, a band, tinted per tone) and the
 * garden-rose palette used for the posies in two corners.
 */

export type WindowTone = 'light' | 'dark' | 'neutral';

/** Garden-rose palette: blush, ivory and champagne (the cluster's `blush`, `cream`, `deep` slots). */
export const ROSES: RoseTone[] = [
  { light: '#FFFFFF', base: '#F1D8CC', edge: '#C99A8A' },
  { light: '#FFFFFF', base: '#F6ECDD', edge: '#CDB896' },
  { light: '#FFF3DA', base: '#E3C79A', edge: '#A88150' },
];

/** A cowboy hat resting on top of the frame: shaded felt with a rolled brim and a band. */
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

