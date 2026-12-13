import React, { useEffect } from 'react';

/**
 * Pixel-game building blocks shared by the "Pixel Arcade" start screen and its
 * football result screen: the pixel font, notched pixel boxes, sprites drawn
 * from character grids, and a few color helpers.
 */

export const PIXEL_FONT = "'Press Start 2P', 'Courier New', monospace";
const FONT_HREF = 'https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap';

/** Loads the pixel font once; offline booths fall back to a monospace face. */
export const usePixelFont = (): void => {
  useEffect(() => {
    if (document.querySelector(`link[href="${FONT_HREF}"]`)) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = FONT_HREF;
    document.head.appendChild(link);
  }, []);
};

/** Linear blend of two hex colors (`t` 0 → a, 1 → b). */
export const mix = (a: string, b: string, t: number): string => {
  const parse = (hex: string) => {
    const h = hex.replace('#', '');
    const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h.slice(0, 6);
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) || 0);
  };
  const x = parse(a);
  const y = parse(b);
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
};

/** Deterministic pseudo-random sequence so decorations keep their places. */
export const seq = (n: number, seed: number): number[] => {
  let s = seed;
  return Array.from({ length: n }, () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  });
};

/** Hard 8-direction text outline (a `text-shadow` list), the pixel-font stroke. */
export const pixelOutline = (color: string, u: string): string =>
  [`${u} 0`, `-${u} 0`, `0 ${u}`, `0 -${u}`, `${u} ${u}`, `-${u} ${u}`, `${u} -${u}`, `-${u} -${u}`]
    .map((offset) => `${offset} 0 ${color}`)
    .join(', ');

/** Sky in hard-edged color bands, like an 8-bit gradient: light → mid → dark. */
export const pixelSkyBands = (light: string, mid: string, dark: string, bands = 9): string =>
  `linear-gradient(180deg, ${Array.from({ length: bands }, (_, i) => {
    const t = i / (bands - 1);
    const color = t < 0.5 ? mix(light, mid, t * 2) : mix(mid, dark, (t - 0.5) * 2);
    return `${color} ${(i / bands) * 100}% ${((i + 1) / bands) * 100}%`;
  }).join(', ')})`;

/** Clip path with two-step notched corners, the "rounded" corner of pixel art. */
export const pixelClip = (s: string): string => {
  const s2 = `calc(${s} * 2)`;
  const r = (v: string) => `calc(100% - ${v})`;
  const points = [
    ['0', s2], [s, s2], [s, s], [s2, s], [s2, '0'],
    [r(s2), '0'], [r(s2), s], [r(s), s], [r(s), s2], ['100%', s2],
    ['100%', r(s2)], [r(s), r(s2)], [r(s), r(s)], [r(s2), r(s)], [r(s2), '100%'],
    [s2, '100%'], [s2, r(s)], [s, r(s)], [s, r(s2)], ['0', r(s2)],
  ];
  return `polygon(${points.map(([x, y]) => `${x} ${y}`).join(', ')})`;
};

/** A box with a solid pixel border: the border is the outer fill showing around the notched inner box. */
export const PixelBox: React.FC<{
  border: string;
  fill: string;
  /** Border width and corner step, as CSS lengths. */
  width: string;
  step: string;
  className?: string;
  style?: React.CSSProperties;
  innerClassName?: string;
  innerStyle?: React.CSSProperties;
  children?: React.ReactNode;
}> = ({ border, fill, width, step, className, style, innerClassName, innerStyle, children }) => (
  <div className={className} style={{ background: border, padding: width, clipPath: pixelClip(step), ...style }}>
    <div className={`h-full w-full ${innerClassName ?? ''}`} style={{ background: fill, clipPath: pixelClip(step), ...innerStyle }}>
      {children}
    </div>
  </div>
);

/**
 * Pixel art from a character grid: each character is one pixel, looked up in
 * `colors` ('.' or an unknown character is transparent). Horizontal runs are
 * merged into one rect each.
 */
export const PixelSprite: React.FC<{
  rows: string[];
  colors: Record<string, string>;
  className?: string;
  style?: React.CSSProperties;
}> = ({ rows, colors, className, style }) => {
  const width = Math.max(...rows.map((row) => row.length));
  const rects: React.ReactNode[] = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const fill = colors[row[x]];
      let end = x + 1;
      while (end < row.length && row[end] === row[x]) end++;
      if (fill) rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={end - x} height={1.04} fill={fill} />);
      x = end;
    }
  });
  return (
    <svg viewBox={`0 0 ${width} ${rows.length}`} shapeRendering="crispEdges" className={className} style={style} aria-hidden="true">
      {rects}
    </svg>
  );
};

/** A small plus-shaped pixel star. */
export const STAR_SPRITE = ['.w.', 'www', '.w.'];
