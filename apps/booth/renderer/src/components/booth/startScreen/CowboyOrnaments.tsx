import React from 'react';

/**
 * Flat western ornaments for the Last Rodeo start screens. Everything is drawn
 * from the theme's browns/creams (passed in as colours) and sized in `cqmin`
 * so it scales with the booth screen like the rest of the layout.
 */

export interface OrnamentColors {
  /** Main brown (the client's #64563C). */
  brown: string;
  /** Darker leather for shadows and bands. */
  leather: string;
  /** Light sand for highlights and the rope's twist. */
  sand: string;
}

/** A cowboy hat, front view: felt crown with a pinch, leather band and a curled brim. */
export const CowboyHat: React.FC<
  OrnamentColors & { width: string; className?: string; style?: React.CSSProperties }
> = ({ brown, leather, sand, width, className, style }) => (
  <svg viewBox="0 0 240 140" className={className} style={{ width, height: 'auto', ...style }} aria-hidden="true">
    {/* crown: pinched at the front, creased on both sides */}
    <path d="M68 94 C58 56 68 20 96 18 C108 17 114 32 120 32 C126 32 132 17 144 18 C172 20 182 56 172 94Z" fill={brown} />
    <path d="M96 18 C92 40 92 60 94 90 M144 18 C148 40 148 60 146 90" stroke={leather} strokeWidth="3" fill="none" opacity=".5" />
    {/* band with conchos */}
    <path d="M67 80 H173 V95 H67Z" fill={leather} />
    {[88, 104, 120, 136, 152].map((x) => (
      <circle key={x} cx={x} cy="87.5" r="3.2" fill={sand} />
    ))}
    {/* brim: rolled up at both sides */}
    <path d="M2 48 C16 96 70 104 120 104 C170 104 224 96 238 48 C240 100 182 124 120 124 C58 124 0 100 2 48Z" fill={brown} />
    <path d="M26 104 C58 116 90 118 120 118 C150 118 182 116 214 104" stroke={leather} strokeWidth="3" fill="none" opacity=".5" />
  </svg>
);

/** A wooden barrel with metal hoops. */
export const Barrel: React.FC<
  OrnamentColors & { width: string; className?: string; style?: React.CSSProperties }
> = ({ brown, leather, sand, width, className, style }) => (
  <svg viewBox="0 0 100 120" className={className} style={{ width, height: 'auto', ...style }} aria-hidden="true">
    <path d="M14 20 C2 52 2 74 14 106 H86 C98 74 98 52 86 20Z" fill={brown} />
    {/* staves */}
    <g stroke={leather} strokeWidth="1.6" opacity=".55" fill="none">
      <path d="M32 24 C28 52 28 76 32 104" />
      <path d="M50 24 V106" />
      <path d="M68 24 C72 52 72 76 68 104" />
    </g>
    {/* hoops */}
    <g stroke={sand} strokeWidth="5" fill="none" strokeLinecap="round">
      <path d="M9 38 C32 46 68 46 91 38" />
      <path d="M4 64 C30 72 70 72 96 64" />
      <path d="M9 90 C32 98 68 98 91 90" />
    </g>
    <ellipse cx="50" cy="20" rx="36" ry="10" fill={leather} />
    <ellipse cx="50" cy="20" rx="30" ry="7" fill={brown} opacity=".7" />
  </svg>
);

/** A coiled lasso loop with its knot and a trailing tail. Twisted rope = brown strand with a sand dash over it. */
export const LassoLoop: React.FC<
  OrnamentColors & { width: string; className?: string; style?: React.CSSProperties }
> = ({ brown, sand, width, className, style }) => {
  const loop = 'M22 58 C14 20 86 6 92 48 C98 88 38 100 22 58 C18 46 30 36 44 36';
  const tail = 'M92 48 C112 62 104 96 70 108 C52 114 40 112 30 106';
  const rope = (d: string) => (
    <>
      <path d={d} stroke={brown} strokeWidth="9" fill="none" strokeLinecap="round" />
      <path d={d} stroke={sand} strokeWidth="9" fill="none" strokeLinecap="butt" strokeDasharray="2.4 6" opacity=".85" />
    </>
  );
  return (
    <svg viewBox="0 0 130 124" className={className} style={{ width, height: 'auto', ...style }} aria-hidden="true">
      {rope(loop)}
      {rope(tail)}
      {/* honda knot */}
      <circle cx="22" cy="58" r="8" fill={brown} />
      <circle cx="22" cy="58" r="3.4" fill={sand} />
    </svg>
  );
};

/**
 * A twisted-rope ring drawn around a box. Place it inside a relatively
 * positioned parent; `inset` pushes it outwards (negative) past the parent's edge.
 */
export const RopeRing: React.FC<
  OrnamentColors & { thickness?: string; inset?: string; radius?: string }
> = ({ brown, sand, thickness = '1.5cqmin', inset = '-1.2cqmin', radius = '0.8cqmin' }) => (
  <div
    className="pointer-events-none absolute"
    style={{
      inset,
      padding: thickness,
      borderRadius: radius,
      background: `repeating-linear-gradient(58deg, ${brown} 0 0.55cqmin, ${sand} 0.55cqmin 1.1cqmin)`,
      WebkitMask: 'linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0)',
      mask: 'linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0)',
    }}
  />
);
