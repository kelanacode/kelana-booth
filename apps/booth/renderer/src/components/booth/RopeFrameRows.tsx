import React from 'react';
import type { BoothCopywriting, BoothTheme, FrameConfig } from '@photo-booth/types';
import { withAlpha } from '../../lib/appearance';
import Print2rStrip from './Print2rStrip';

/**
 * 2R frame picker: the printable strips hang from clotheslines, four per line,
 * one clothespin each. Every line sags from the left edge of the screen to the
 * right; a strip hangs from the curve at its column, so the middle ones hang
 * lower, and a short last line is centred on the same columns. The lines are
 * centred vertically under the title while they fit and scroll when they don't.
 *
 * Sizes are container units of the picker (a size container): `--sag` is how
 * far a line dips in the middle, `--strip` the strip width (a quarter of the
 * screen at most, less on wide screens so a line still fits the height).
 */

const PER_LINE = 4;
const TWINE = '#CDA873';
const TWINE_DARK = '#8E6B40';

/** Wooden-style clothespin (14 × 44), coloured from the theme. */
const Clothespin: React.FC<{ color: string; shade: string; className?: string; style?: React.CSSProperties }> = ({
  color,
  shade,
  className,
  style,
}) => (
  <svg viewBox="0 0 14 44" className={className} style={style} aria-hidden="true">
    <rect x="1" y="0" width="12" height="44" rx="2.6" fill={color} />
    <rect x="7" y="0" width="6" height="44" rx="2.2" style={{ fill: shade }} />
    <rect x="6.6" y="0" width="0.8" height="44" fill={withAlpha('#000000', 0.25)} />
    <rect x="0" y="14" width="14" height="5.5" rx="1.6" fill="#C9CED6" />
    <rect x="0" y="17.6" width="14" height="1.2" fill="#8A9099" />
    <circle cx="7" cy="16.75" r="1.9" fill="#8A9099" />
  </svg>
);

/** Where the rope is at `x` (0..1 across the line), in sags from the line's top. */
const ropeDepth = (x: number) => 0.4 + 4 * x * (1 - x);

/** Bulbs per line of string lights, evenly spread; the strips hang in front of them. */
const BULBS_PER_LINE = 16;

/** Soft bokeh dots drifting behind the lines: [left %, top %, size cqmin, palette index, drift s]. */
const BOKEH: Array<[number, number, number, number, number]> = [
  [6, 12, 16, 0, 13], [22, 70, 11, 1, 11], [38, 28, 8, 2, 15], [55, 86, 18, 3, 12],
  [71, 18, 12, 1, 14], [88, 58, 15, 0, 10], [12, 46, 7, 3, 16], [47, 52, 10, 0, 12],
  [63, 40, 6, 2, 17], [94, 88, 9, 2, 13], [30, 94, 13, 0, 11], [80, 6, 8, 3, 15],
];

/**
 * The wall behind the clotheslines: a stage glow from the top and bottom, a
 * fine dot pattern and slow bokeh, all in the theme's colours and drawn over
 * the booth background. It stays put while the lines scroll. CSS only, opacity
 * and transform animations, still when the guest asks for reduced motion.
 */
export const RopeBackdrop: React.FC<{ theme: BoothTheme }> = ({ theme }) => {
  const palette = [theme.primary, theme.tertiary, theme.accent, theme.secondary];
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: [
            `radial-gradient(ellipse 75% 45% at 50% -8%, ${withAlpha(theme.primary, 0.42)}, transparent 70%)`,
            `radial-gradient(ellipse 65% 40% at 50% 108%, ${withAlpha(theme.tertiary, 0.3)}, transparent 70%)`,
            `radial-gradient(ellipse 45% 60% at -5% 55%, ${withAlpha(theme.secondary, 0.28)}, transparent 70%)`,
            `radial-gradient(ellipse 45% 60% at 105% 45%, ${withAlpha(theme.accent, 0.22)}, transparent 70%)`,
          ].join(', '),
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `radial-gradient(${withAlpha(theme.foreground, 0.09)} 1.5px, transparent 1.8px)`,
          backgroundSize: '22px 22px',
        }}
      />
      {BOKEH.map(([left, top, size, colour, drift], i) => (
        <span
          key={i}
          className="pb-rope-float absolute rounded-full"
          style={{
            left: `${left}%`,
            top: `${top}%`,
            width: `${size}cqmin`,
            height: `${size}cqmin`,
            backgroundImage: `radial-gradient(circle, ${withAlpha(palette[colour], 0.38)}, ${withAlpha(palette[colour], 0.12)} 55%, transparent 70%)`,
            animationDuration: `${drift}s`,
            animationDelay: `${-i * 1.7}s`,
          }}
        />
      ))}
      {/* vignette, so the edges settle and the strips stand out */}
      <div
        className="absolute inset-0"
        style={{ backgroundImage: `radial-gradient(ellipse 85% 80% at 50% 50%, transparent 55%, ${withAlpha(theme.deep, 0.45)})` }}
      />
    </div>
  );
};

export interface RopeFrameRowsProps {
  copy: BoothCopywriting;
  theme: BoothTheme;
  frames: FrameConfig[];
  isLoading: boolean;
  /** False while the confirm modal is open: the strips drop their remote-control targets. */
  interactive: boolean;
  onSelect: (frame: FrameConfig) => void;
}

export const RopeFrameRows: React.FC<RopeFrameRowsProps> = ({ copy, theme, frames, isLoading, interactive, onSelect }) => {
  const items: Array<FrameConfig | null> = isLoading ? Array.from({ length: PER_LINE }, () => null) : frames;
  const lines: Array<Array<FrameConfig | null>> = [];
  for (let i = 0; i < items.length; i += PER_LINE) lines.push(items.slice(i, i + PER_LINE));
  const pinColors = [theme.primary, theme.tertiary, theme.accent, theme.secondary];

  return (
    <div
      className="pb-scroll relative h-full w-full overflow-y-auto overflow-x-hidden"
      style={{ '--sag': 'min(5cqh, 7cqw)', '--strip': 'min(19cqw, 21cqh)' } as React.CSSProperties}
    >
      <div className="flex min-h-full flex-col">
        <div className="shrink-0 px-4 pb-[1.5cqh] pt-[2.5cqh] text-center">
          <p
            className="inline-block -rotate-2 rounded-full px-3 py-0.5 text-[0.65rem] font-black uppercase tracking-[0.24em] sm:text-[0.75rem]"
            style={{ backgroundColor: theme.secondary, color: theme.secondaryForeground }}
          >
            {copy.frameEyebrow}
          </p>
          <h1
            className="mt-0.5 text-[1.25rem] font-black uppercase tracking-[-0.08em] sm:text-[1.75rem] md:text-[2.25rem]"
            style={{ color: theme.foreground }}
          >
            {copy.frameTitle}
          </h1>
        </div>

        {/* the lines, centred in the space under the title while they fit */}
        <div className="flex flex-1 flex-col justify-center pb-[3cqh]">
          {lines.map((line, lineIndex) => (
            <div key={lineIndex} className="relative w-full" style={{ paddingBottom: 'calc(var(--sag) * 0.7)' }}>
              {/* the rope: a quadratic curve stretched across the line, ends at the screen edges */}
              <svg
                viewBox="0 0 100 180"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-x-0 top-0 w-full overflow-visible"
                style={{ height: 'calc(var(--sag) * 1.8)' }}
                aria-hidden="true"
              >
                <path d="M 0 40 Q 50 240 100 40" fill="none" stroke={TWINE_DARK} vectorEffect="non-scaling-stroke" style={{ strokeWidth: '0.7cqmin' }} />
                <path
                  d="M 0 40 Q 50 240 100 40"
                  fill="none"
                  stroke={TWINE}
                  vectorEffect="non-scaling-stroke"
                  style={{ strokeWidth: '0.4cqmin', strokeDasharray: '0.9cqmin 0.5cqmin' }}
                />
              </svg>
              {/* string lights hanging from the rope, behind the strips */}
              {Array.from({ length: BULBS_PER_LINE }, (_, b) => {
                const x = (b + 0.5) / BULBS_PER_LINE;
                const bulb = pinColors[(b + lineIndex) % pinColors.length];
                return (
                  <span
                    key={b}
                    className="pointer-events-none absolute flex -translate-x-1/2 flex-col items-center"
                    style={{ left: `${x * 100}%`, top: `calc(var(--sag) * ${ropeDepth(x).toFixed(4)} - 0.2cqmin)` }}
                    aria-hidden="true"
                  >
                    <span className="h-[0.9cqmin] w-[0.9cqmin] rounded-[0.2cqmin]" style={{ backgroundColor: theme.deep }} />
                    <span
                      className="pb-rope-twinkle h-[2.1cqmin] w-[1.5cqmin] rounded-[50%_50%_45%_45%/40%_40%_60%_60%]"
                      style={{
                        backgroundColor: bulb,
                        boxShadow: `0 0 1.4cqmin 0.35cqmin ${withAlpha(bulb, 0.75)}, inset -0.3cqmin -0.3cqmin 0 ${withAlpha('#000000', 0.18)}`,
                        animationDelay: `${-((b * 0.37 + lineIndex * 0.6) % 2.4)}s`,
                      }}
                    />
                  </span>
                );
              })}
              {/* pegs the rope is tied to */}
              {['left-[0.8cqw]', 'right-[0.8cqw]'].map((side) => (
                <span
                  key={side}
                  className={`absolute ${side} h-[1.8cqmin] w-[1.8cqmin] -translate-y-1/2 rounded-full`}
                  style={{ top: 'calc(var(--sag) * 0.4)', backgroundColor: theme.deep, boxShadow: `0 0 0 0.4cqmin ${TWINE_DARK}` }}
                  aria-hidden="true"
                />
              ))}

              <div className="flex w-full justify-center">
                {line.map((frame, i) => {
                  const order = lineIndex * PER_LINE + i;
                  // Column centre across the line; a short line is centred on the same columns.
                  const x = 0.5 + (i - (line.length - 1) / 2) / PER_LINE;
                  const tilt = (0.5 - x) * 9;
                  const pin = pinColors[order % pinColors.length];
                  return (
                    <div
                      key={frame?.id ?? `loading-${i}`}
                      className="flex w-1/4 justify-center"
                      style={{ paddingTop: `calc(var(--sag) * ${ropeDepth(x).toFixed(4)})` }}
                    >
                      <div
                        className="pb-rope-drop"
                        style={{ animationDelay: `${0.1 + Math.min(order, 11) * 0.07}s` }}
                      >
                        <div
                          className="pb-rope-sway relative"
                          style={
                            {
                              width: 'var(--strip)',
                              '--tilt': `${tilt.toFixed(2)}deg`,
                              animationDelay: `${-((order * 0.83) % 3)}s`,
                            } as React.CSSProperties
                          }
                        >
                          <Clothespin
                            color={pin}
                            shade={`color-mix(in srgb, ${pin} 75%, ${theme.deep})`}
                            className="absolute left-1/2 z-10 -translate-x-1/2"
                            // Small and high: the jaws hold the rope and bite only the
                            // top edge of the strip (≈ 7% of its width), not the artwork.
                            style={{ top: 'calc(var(--strip) * -0.28)', width: 'calc(var(--strip) * 0.12)', filter:`drop-shadow(0 0.4cqmin 0.5cqmin ${withAlpha(theme.deep, 0.35)})` }}
                          />
                          {frame ? (
                            <div
                              onClick={() => onSelect(frame)}
                              data-remote={interactive ? `frame-pick-${frame.id}` : undefined}
                              data-remote-label={frame.name}
                              data-remote-kind="list"
                              className="cursor-pointer transition-transform duration-200 hover:scale-[1.04]"
                              style={{ marginTop: 'calc(var(--strip) * 0.03)', transformOrigin: '50% 0' }}
                              role="button"
                              aria-label={frame.name}
                            >
                              <Print2rStrip
                                frame={frame}
                                style={{ width: '100%', boxShadow: `0 1.2cqmin 2.4cqmin ${withAlpha(theme.deep, 0.4)}` }}
                              />
                            </div>
                          ) : (
                            <div
                              className="animate-pulse"
                              style={{
                                marginTop: 'calc(var(--strip) * 0.03)',
                                aspectRatio: '1 / 3',
                                backgroundColor: withAlpha(theme.foreground, 0.14),
                              }}
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default RopeFrameRows;
