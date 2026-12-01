import React, { useId } from 'react';

/**
 * Western ornaments for the Last Rodeo start screens, shaded to read as
 * objects lit from the upper left (the sun): cylindrical gradients, specular
 * glints, contact shadows and rope with a real twist. Everything is SVG/CSS,
 * coloured from the theme browns, and sized in `cqmin` so it scales with the
 * booth screen like the rest of the layout.
 */

export interface OrnamentColors {
  /** Main brown (the client's #64563C). */
  brown: string;
  /** Darker leather for shadows and bands. */
  leather: string;
  /** Light tone for highlights and the rope's twist. */
  sand: string;
}

type Box = { width: string; className?: string; style?: React.CSSProperties };

/** Mixes two hex colours (t = 0 → a, 1 → b). */
export const mixHex = (a: string, b: string, t: number): string => {
  const parse = (hex: string) => {
    const h = hex.replace('#', '');
    const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h.slice(0, 6);
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) || 0);
  };
  const x = parse(a);
  const y = parse(b);
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
};

/** A cowboy hat: felt with a lit crown, pinched front, concho band and a curled brim that shades the crown. */
export const CowboyHat: React.FC<OrnamentColors & Box> = ({ brown, leather, width, className, style }) => {
  const id = useId().replace(/:/g, '');
  const light = mixHex(brown, '#FFFFFF', 0.28);
  const dark = mixHex(brown, '#000000', 0.45);
  return (
    <svg viewBox="0 0 240 150" className={className} style={{ width, height: 'auto', ...style }} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}c`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={light} />
          <stop offset=".45" stopColor={brown} />
          <stop offset="1" stopColor={dark} />
        </linearGradient>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={dark} />
          <stop offset=".3" stopColor={light} />
          <stop offset=".6" stopColor={brown} />
          <stop offset="1" stopColor={dark} />
        </linearGradient>
        <linearGradient id={`${id}t`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={mixHex(leather, '#FFFFFF', 0.18)} />
          <stop offset="1" stopColor={mixHex(leather, '#000000', 0.35)} />
        </linearGradient>
        <radialGradient id={`${id}k`} cx=".35" cy=".3" r=".8">
          <stop offset="0" stopColor="#FFF4D6" />
          <stop offset=".55" stopColor="#D9A04F" />
          <stop offset="1" stopColor="#7A4E1C" />
        </radialGradient>
        <filter id={`${id}s`} x="-10%" y="-10%" width="120%" height="140%">
          <feDropShadow dx="0" dy="4" stdDeviation="3.2" floodColor="#000" floodOpacity=".4" />
        </filter>
      </defs>
      <g filter={`url(#${id}s)`}>
        {/* crown */}
        <path d="M68 96 C58 56 68 20 96 18 C108 17 114 32 120 32 C126 32 132 17 144 18 C172 20 182 56 172 96Z" fill={`url(#${id}c)`} />
        {/* felt highlight on the lit side and creases */}
        <path d="M80 86 C74 58 80 30 98 24" stroke="#FFFFFF" strokeOpacity=".28" strokeWidth="5" fill="none" strokeLinecap="round" />
        <path d="M96 18 C92 40 92 62 94 92 M144 18 C148 40 148 62 146 92" stroke={dark} strokeOpacity=".4" strokeWidth="3" fill="none" />
        {/* band + conchos */}
        <path d="M67 82 H173 V98 H67Z" fill={`url(#${id}t)`} />
        <path d="M67 82 H173" stroke="#FFFFFF" strokeOpacity=".25" strokeWidth="1.4" />
        {[88, 104, 120, 136, 152].map((x) => (
          <circle key={x} cx={x} cy="90" r="3.6" fill={`url(#${id}k)`} />
        ))}
        {/* brim, rolled up at the sides, with a shadow under the crown */}
        <path d="M2 50 C16 98 70 108 120 108 C170 108 224 98 238 50 C240 106 182 130 120 130 C58 130 0 106 2 50Z" fill={`url(#${id}b)`} />
        <path d="M24 106 C58 118 90 120 120 120 C150 120 182 118 216 106" stroke="#000" strokeOpacity=".35" strokeWidth="5" fill="none" strokeLinecap="round" />
        <path d="M10 58 C22 90 60 100 96 104" stroke="#FFFFFF" strokeOpacity=".25" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M70 98 C90 106 150 106 170 98 L170 104 C150 112 90 112 70 104Z" fill="#000" opacity=".28" />
      </g>
    </svg>
  );
};

/** A wooden barrel: staves bulging under a cylindrical gradient, glinting hoops, a dished lid and a contact shadow. */
export const Barrel: React.FC<OrnamentColors & Box> = ({ brown, sand, width, className, style }) => {
  const id = useId().replace(/:/g, '');
  const wood = mixHex(brown, '#9A6B3E', 0.35);
  const lightWood = mixHex(wood, '#FFFFFF', 0.3);
  const darkWood = mixHex(wood, '#000000', 0.55);
  return (
    <svg viewBox="0 0 100 130" className={className} style={{ width, height: 'auto', ...style }} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}w`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={darkWood} />
          <stop offset=".22" stopColor={lightWood} />
          <stop offset=".5" stopColor={wood} />
          <stop offset=".85" stopColor={darkWood} />
          <stop offset="1" stopColor={mixHex(darkWood, '#000', 0.4)} />
        </linearGradient>
        <linearGradient id={`${id}h`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#3C3126" />
          <stop offset=".25" stopColor={sand} />
          <stop offset=".5" stopColor={mixHex(sand, '#FFFFFF', 0.4)} />
          <stop offset=".8" stopColor={mixHex(sand, '#000000', 0.35)} />
          <stop offset="1" stopColor="#2A2118" />
        </linearGradient>
        <radialGradient id={`${id}l`} cx=".4" cy=".35" r=".8">
          <stop offset="0" stopColor={mixHex(wood, '#FFFFFF', 0.12)} />
          <stop offset="1" stopColor={darkWood} />
        </radialGradient>
        <radialGradient id={`${id}g`}>
          <stop offset="0" stopColor="#000" stopOpacity=".55" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* contact shadow on the ground */}
      <ellipse cx="54" cy="124" rx="46" ry="8" fill={`url(#${id}g)`} />
      <path d="M13 24 C0 56 0 82 13 112 C34 119 66 119 87 112 C100 82 100 56 87 24Z" fill={`url(#${id}w)`} />
      {/* staves */}
      <g stroke={darkWood} strokeWidth="1.5" strokeOpacity=".7" fill="none">
        <path d="M30 28 C25 58 25 84 29 114" />
        <path d="M41 28 C38 58 38 84 40 116" />
        <path d="M50 28 V117" />
        <path d="M59 28 C62 58 62 84 60 116" />
        <path d="M70 28 C75 58 75 84 71 114" />
      </g>
      {/* hoops */}
      {[
        'M5 44 C30 54 70 54 95 44',
        'M1 70 C28 80 72 80 99 70',
        'M5 98 C30 108 70 108 95 98',
      ].map((d, i) => (
        <g key={i} fill="none" strokeLinecap="round">
          <path d={d} stroke="#000" strokeOpacity=".35" strokeWidth="8" transform="translate(0 1.6)" />
          <path d={d} stroke={`url(#${id}h)`} strokeWidth="6" />
          <path d={d} stroke="#fff" strokeOpacity=".45" strokeWidth="1.2" transform="translate(0 -1.8)" />
        </g>
      ))}
      {/* lid */}
      <ellipse cx="50" cy="24" rx="37" ry="11" fill={darkWood} />
      <ellipse cx="50" cy="24" rx="34" ry="9" fill={`url(#${id}l)`} />
      <ellipse cx="50" cy="24" rx="34" ry="9" fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth="1" />
      <path d="M30 22 C42 26 58 26 70 22" stroke={darkWood} strokeOpacity=".5" strokeWidth="1" fill="none" />
    </svg>
  );
};

/** A coiled lasso with its knot: braided rope drawn with a dark core, lit twist ridges and a cast shadow. */
export const LassoLoop: React.FC<OrnamentColors & Box> = ({ brown, sand, width, className, style }) => {
  const id = useId().replace(/:/g, '');
  const loop = 'M22 58 C14 20 86 6 92 48 C98 88 38 100 22 58 C18 46 30 36 44 36';
  const tail = 'M92 48 C112 62 104 96 70 108 C52 114 40 112 30 106';
  const rope = (d: string) => (
    <>
      <path d={d} stroke="#000" strokeOpacity=".3" strokeWidth="10" fill="none" strokeLinecap="round" transform="translate(2 4)" />
      <path d={d} stroke={mixHex(brown, '#000000', 0.35)} strokeWidth="10" fill="none" strokeLinecap="round" />
      <path d={d} stroke={brown} strokeWidth="7.6" fill="none" strokeLinecap="round" />
      <path d={d} stroke={mixHex(sand, '#FFFFFF', 0.2)} strokeWidth="7.6" fill="none" strokeLinecap="butt" strokeDasharray="2.2 5.6" opacity=".9" />
      <path d={d} stroke="#fff" strokeOpacity=".3" strokeWidth="1.6" fill="none" strokeLinecap="round" transform="translate(-1.4 -2)" />
    </>
  );
  return (
    <svg viewBox="0 0 130 124" className={className} style={{ width, height: 'auto', ...style }} aria-hidden="true">
      <defs>
        <radialGradient id={`${id}k`} cx=".35" cy=".3" r=".8">
          <stop offset="0" stopColor="#FFF4D6" />
          <stop offset=".6" stopColor="#C98A3E" />
          <stop offset="1" stopColor="#6E4519" />
        </radialGradient>
      </defs>
      {rope(loop)}
      {rope(tail)}
      <circle cx="22" cy="58" r="8.5" fill={mixHex(brown, '#000', 0.4)} />
      <circle cx="22" cy="58" r="6" fill={`url(#${id}k)`} />
    </svg>
  );
};

/**
 * A twisted-rope ring drawn around a box, lit from the upper left. Place it
 * inside a relatively positioned parent; `inset` pushes it outwards (negative).
 */
export const RopeRing: React.FC<OrnamentColors & { thickness?: string; inset?: string; radius?: string }> = ({
  brown,
  sand,
  thickness = '1.5cqmin',
  inset = '-1.2cqmin',
  radius = '0.8cqmin',
}) => (
  <div className="pointer-events-none absolute" style={{ inset, filter: 'drop-shadow(0.35cqmin 0.6cqmin 0.5cqmin rgba(0,0,0,0.42))' }}>
    <div
      className="absolute inset-0"
      style={{
        padding: thickness,
        borderRadius: radius,
        background: [
          // lit upper-left, shaded lower-right, across the whole ring
          'linear-gradient(135deg, rgba(255,255,255,0.32), rgba(255,255,255,0) 45%, rgba(0,0,0,0.38))',
          // the twist: two strands
          `repeating-linear-gradient(58deg, ${brown} 0 0.5cqmin, ${mixHex(brown, '#000', 0.4)} 0.5cqmin 0.7cqmin, ${sand} 0.7cqmin 1.15cqmin, ${mixHex(sand, '#000', 0.3)} 1.15cqmin 1.3cqmin)`,
        ].join(','),
        WebkitMask: 'linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0)',
        mask: 'linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0)',
      }}
    />
  </div>
);

/** An SVG noise layer: `kind` picks grain for wood (stretched), leather (fine) or paper. */
export const Grain: React.FC<{ kind: 'wood' | 'leather' | 'paper'; opacity?: number; className?: string }> = ({
  kind,
  opacity = 0.4,
  className = 'absolute inset-0',
}) => {
  const id = useId().replace(/:/g, '');
  const cfg =
    kind === 'wood'
      ? { f: '0.012 0.38', o: 4, matrix: '0 0 0 0 0.12  0 0 0 0 0.07  0 0 0 0 0.03  0 0 0 1.1 -0.1' }
      : kind === 'leather'
        ? { f: '0.55', o: 3, matrix: '0 0 0 0 0.1  0 0 0 0 0.05  0 0 0 0 0.02  0 0 0 1.4 -0.35' }
        : { f: '0.8', o: 2, matrix: '0 0 0 0 0.39  0 0 0 0 0.34  0 0 0 0 0.24  0 0 0 0.9 0' };
  return (
    <svg className={`${className} pointer-events-none h-full w-full mix-blend-multiply`} style={{ opacity }} aria-hidden="true">
      <filter id={id}>
        <feTurbulence type="fractalNoise" baseFrequency={cfg.f} numOctaves={cfg.o} stitchTiles="stitch" />
        <feColorMatrix values={cfg.matrix} />
      </filter>
      <rect width="100%" height="100%" filter={`url(#${id})`} />
    </svg>
  );
};
