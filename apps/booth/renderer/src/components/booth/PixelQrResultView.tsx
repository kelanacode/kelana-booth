import React from 'react';
import type { BoothTheme } from '@photo-booth/types';
import { withAlpha } from '../../lib/appearance';
import { useBoothConfig } from '../../store/boothConfigStore';
import { PrintResultPreview, printPreviewRatio } from './Print2rStrip';
import { STATUS_COLORS, getResultStatuses, type QrResultViewProps, type ResultStatus } from './QrResultView';
import {
  PIXEL_FONT,
  PixelBox,
  PixelSprite,
  STAR_SPRITE,
  mix,
  pixelClip,
  pixelOutline,
  pixelSkyBands,
  seq,
  usePixelFont,
} from './pixel/pixelArt';

/**
 * QR result screen for the "Pixel Arcade" style (Gelora 81): the same content
 * as QrResultView — final print, QR, print / cloud status and the finish
 * button — dressed as a pixel game, above a football pitch where a looping
 * 8-bit match plays: a player dribbles in, kicks, the ball arcs into the goal,
 * "GOAL!" pops, confetti bursts, the player cheers, and it starts again.
 *
 * Light by design: the content has no entrance animation (it is there from
 * the first frame), and the pitch is a few small SVG sprites moved by one
 * shared 3.6 s CSS loop using only transform and opacity with steps() timing.
 * With reduced motion it is a still "goal scored" scene.
 */

/** Pitch grass: a football field is green whatever the palette. */
const GRASS_A = '#3BAA4A';
const GRASS_B = '#32983F';
const SKIN = '#E7A872';
const HAIR = '#2B1A10';

/* 14 x 16 footballer, facing right. h hair, s skin, e eye, j jersey, w stripe/socks, p shorts, b boots. */
const HEAD = ['....hhhhh.....', '...hhhhhhh....', '...hhsssess...', '...hssssssss..', '....sssss.....'];
const TORSO = ['....jjjjjj....', '...sjjwwjjs...', '..s.jjwwjj.s..', '....jjjjjj....', '....pppppp....'];
const TORSO_SWING = ['....jjjjjj....', '..s.jjwwjj.s..', '...sjjwwjjs...', '....jjjjjj....', '....pppppp....'];

const RUN_A = [
  ...HEAD,
  ...TORSO,
  '...ppp..ppp...',
  '..ss......ss..',
  '.ss........ss.',
  '.ww........ww.',
  '.ww.........ww',
  'bb..........bb',
];
const RUN_B = [
  ...HEAD,
  ...TORSO_SWING,
  '.....pppp.....',
  '.....pp.pp....',
  '.....ss.ss....',
  '.....ww.ww....',
  '....www..ww...',
  '....bbb..bbb..',
];
const KICK = [
  ...HEAD,
  ...TORSO,
  '...pppppp.....',
  '...pp..sssswwb',
  '...ss.........',
  '...ww.........',
  '...ww.........',
  '..bbb.........',
];
const CHEER = [
  '.s..hhhhh..s..',
  '.s.hhhhhhh.s..',
  '.s.hhsssess.s.',
  '..shssssssss..',
  '..s.sssss.s...',
  '..sjjjjjjjs...',
  '...jjjwwjj....',
  '....jjwwjj....',
  '....jjjjjj....',
  '....pppppp....',
  '....pp..pp....',
  '....ss..ss....',
  '....ss..ss....',
  '....ww..ww....',
  '....ww..ww....',
  '...bbb..bbb...',
];

const BALL = ['..wwww..', '.wwkkww.', 'wwkkkkww', 'wkwkkwkw', 'wkwwwwkw', 'wwkwwkww', '.wwkkww.', '..wwww..'];

/** 26 x 16 goal seen from the front: crossbar, posts and a cross-hatched net. */
const GOAL = Array.from({ length: 16 }, (_, y) =>
  Array.from({ length: 26 }, (_, x) =>
    y === 0 || x === 0 || x === 25 ? 'w' : (x + y) % 4 === 0 || (x - y + 32) % 4 === 0 ? 'n' : '.',
  ).join(''),
);

const R = seq(80, 54);

/**
 * The looping match. Inside the pitch (a size container) heights are in cqh of
 * the pitch and the run is in cqw, so it fits any pitch strip. Geometry:
 * goal 74cqh tall (26:16 → 120.25cqh wide) at right 3cqw; player 78cqh tall
 * (14:16 → 68.25cqh wide) stopping 18cqw before the goal; ball 20cqh.
 */
const PitchScene: React.FC<{ theme: BoothTheme; className?: string }> = ({ theme, className }) => {
  const night = theme.deep;
  const cream = theme.card;
  const playerColors = {
    h: HAIR,
    s: SKIN,
    e: night,
    j: theme.primary,
    w: cream,
    p: mix(theme.secondary, night, 0.35),
    b: night,
  };
  const confettiColors = [theme.primary, theme.tertiary, theme.accent, cream, theme.action];

  return (
    <div
      className={`pointer-events-none ${className ?? ''}`}
      style={
        {
          containerType: 'size',
          // Offsets from each sprite's resting place (the goal-scored scene).
          '--run-from': 'calc(118.5cqh - 79cqw)',
          '--kick-dx': 'calc(-18cqw - 56.25cqh)',
          '--ground-dy': '4cqh',
          '--arc-dy': '-58cqh',
        } as React.CSSProperties
      }
      aria-hidden="true"
    >
      {/* grass in mowing stripes, a white touchline on top, a darker edge below */}
      <div
        className="absolute inset-0"
        style={{
          background: `linear-gradient(180deg, ${cream} 0 3cqh, transparent 3cqh), repeating-linear-gradient(90deg, ${GRASS_A} 0 8cqw, ${GRASS_B} 8cqw 16cqw)`,
        }}
      />
      <div className="absolute inset-x-0 bottom-0 h-[9cqh]" style={{ background: mix(GRASS_B, night, 0.5) }} />

      {/* GOAL! on the left of the pitch, clear of the player */}
      <p
        className="pb-qr-goaltext absolute bottom-[28cqh] left-[4cqw] whitespace-nowrap uppercase leading-none"
        style={{
          fontFamily: PIXEL_FONT,
          fontSize: 'min(38cqh, 6cqw)',
          color: mix(theme.accent, cream, 0.45),
          textShadow: `${pixelOutline(theme.action, '0.08em')}, 0.16em 0.16em 0 ${night}`,
        }}
      >
        GOAL!
      </p>

      {/* the ball rests in the net; it is drawn under the goal so the net covers it */}
      <div className="pb-qr-ball absolute bottom-[16cqh] h-[20cqh] w-[20cqh]" style={{ left: 'calc(97cqw - 70cqh)' }}>
        <PixelSprite rows={BALL} colors={{ w: cream, k: night }} className="block h-full w-full" />
      </div>

      <div className="absolute bottom-[12cqh] right-[3cqw] h-[74cqh]">
        <div className="pb-qr-net h-full">
          <PixelSprite rows={GOAL} colors={{ w: cream, n: withAlpha(cream, 0.38) }} className="block h-full w-auto" />
        </div>
      </div>

      {/* confetti from the top of the goal */}
      <div className="absolute bottom-[86cqh]" style={{ left: 'calc(97cqw - 60cqh)' }}>
        {Array.from({ length: 14 }, (_, i) => (
          <span
            key={i}
            className="pb-qr-confetti absolute block h-[6cqh] w-[6cqh]"
            style={
              {
                backgroundColor: confettiColors[i % confettiColors.length],
                '--dx': `${(R[i] - 0.5) * 160}cqh`,
                '--dy': `${-(40 + R[i + 20] * 90)}cqh`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      {/* the player: run frames, the kick, then the cheer */}
      <div className="pb-qr-runner absolute bottom-[12cqh] h-[78cqh]" style={{ left: 'calc(79cqw - 188.5cqh)', aspectRatio: '14 / 16' }}>
        <div className="pb-qr-run absolute inset-0">
          <PixelSprite rows={RUN_A} colors={playerColors} className="pb-qr-flip absolute inset-0 h-full w-full" />
          <PixelSprite
            rows={RUN_B}
            colors={playerColors}
            className="pb-qr-flip absolute inset-0 h-full w-full"
            style={{ animationDelay: '-0.12s' }}
          />
        </div>
        <div className="pb-qr-kick absolute inset-0">
          <PixelSprite rows={KICK} colors={playerColors} className="h-full w-full" />
        </div>
        <div className="pb-qr-cheer absolute inset-0">
          <div className="pb-px-bob h-full w-full">
            <PixelSprite rows={CHEER} colors={playerColors} className="h-full w-full" />
          </div>
        </div>
      </div>
    </div>
  );
};

const PixelChip: React.FC<{ status: ResultStatus; night: string }> = ({ status, night }) => {
  const c = STATUS_COLORS[status.tone];
  return (
    <PixelBox
      border={night}
      fill={c.bg}
      width="0.4cqmin"
      step="0.5cqmin"
      innerClassName="flex items-center gap-[1cqmin] px-[1.6cqmin] py-[1cqmin]"
    >
      <span className={`block h-[1.2cqmin] w-[1.2cqmin] ${status.busy ? 'pb-px-blink' : ''}`} style={{ backgroundColor: c.dot }} />
      <span className="text-[clamp(0.5rem,1.35cqmin,0.8rem)] uppercase leading-[1.4]" style={{ color: c.fg }}>
        {status.label}
      </span>
    </PixelBox>
  );
};

/** QR size from the content area: big on landscape, leaves room for the print on portrait. */
const QR_SIZE =
  'landscape:h-[min(40cqh,28cqw)] landscape:w-[min(40cqh,28cqw)] portrait:h-[min(21cqh,60cqw)] portrait:w-[min(21cqh,60cqw)]';

export const PixelQrResultView: React.FC<QrResultViewProps> = ({
  copy,
  theme,
  isTimedFlow,
  frame,
  photoUrls,
  photoSlotCount,
  filterStyle,
  qrDataUrl,
  printState,
  uploadState,
  isDone,
  canFinish,
  surfaceStyle,
  onFinish,
  onOpenQr,
  onOpenEmail,
}) => {
  usePixelFont();
  const { print, upload } = getResultStatuses(copy, printState, uploadState);

  // The print preview takes the shape of the paper set in Booth Setup (4R sheet or 2R strip).
  const printSize = useBoothConfig((state) => state.printer.printSize) ?? '4r';
  const printRatio = frame ? printPreviewRatio(frame, photoSlotCount, printSize) : 2 / 3;
  const hasPrint = !isTimedFlow && Boolean(frame);

  const neon = theme.primary;
  const cabinet = theme.secondary;
  const coin = theme.accent;
  const orange = theme.action;
  const night = theme.deep;
  const cream = theme.card;
  const playInk = mix(cabinet, night, 0.35);
  // An uploaded background image wins over the drawn sky (it arrives in surfaceStyle).
  const hasImage = Boolean(surfaceStyle?.backgroundImage);

  return (
    <div
      className="relative h-full w-full overflow-hidden"
      style={{ ...surfaceStyle, color: cream, containerType: 'size', fontFamily: PIXEL_FONT }}
    >
      {!hasImage && (
        <div className="absolute inset-0" style={{ background: pixelSkyBands(mix(cabinet, cream, 0.3), cabinet, mix(cabinet, night, 0.72)) }} />
      )}
      {R.slice(40, 52).map((r, i) => (
        <PixelSprite
          key={i}
          rows={STAR_SPRITE}
          colors={{ w: i % 3 === 0 ? theme.tertiary : cream }}
          className="pointer-events-none absolute opacity-70"
          style={{ left: `${(r * 100 + i * 13) % 100}%`, top: `${R[i + 60] * 60}%`, width: `${1 + R[i] * 0.8}cqmin` }}
        />
      ))}

      <PitchScene theme={theme} className="absolute inset-x-0 bottom-0 z-0 portrait:h-[13cqh] landscape:h-[18cqh]" />

      {/* content above the pitch, sized from its own box */}
      <div className="absolute inset-x-0 top-0 z-10 portrait:bottom-[13cqh] landscape:bottom-[18cqh]" style={{ containerType: 'size' }}>
        <div
          className="flex h-full w-full items-center justify-center landscape:flex-row landscape:gap-[5cqw] landscape:px-[4cqw] landscape:py-[4cqh] portrait:flex-col portrait:gap-[2.2cqh] portrait:px-[4cqw] portrait:py-[2.5cqh]"
          style={{ '--r': String(printRatio) } as React.CSSProperties}
        >
          {hasPrint && frame && (
            <div
              className="shrink-0 landscape:w-[min(50cqw,calc(86cqh*var(--r)))] portrait:w-[min(88cqw,calc(44cqh*var(--r)))]"
              style={{ filter: `drop-shadow(1cqmin 1cqmin 0 ${withAlpha(night, 0.6)})` }}
            >
              <PixelBox border={night} fill="#ffffff" width="0.8cqmin" step="0.8cqmin" innerClassName="p-[0.6cqmin]">
                <PrintResultPreview frame={frame} photos={photoUrls} photoSlotCount={photoSlotCount} filter={filterStyle} printSize={printSize} />
              </PixelBox>
            </div>
          )}

          <div className="flex flex-col items-center text-center landscape:w-[min(38cqw,34rem)] landscape:gap-[2.6cqh] portrait:w-[min(88cqw,34rem)] portrait:gap-[1.8cqh]">
            <div>
              <h1
                className="uppercase leading-[1.3] landscape:text-[clamp(0.9rem,4.4cqh,2.4rem)] portrait:text-[clamp(0.9rem,2.4cqh,2.2rem)]"
                style={{ color: mix(coin, cream, 0.45), textShadow: `${pixelOutline(orange, '0.08em')}, 0.14em 0.14em 0 ${night}` }}
              >
                {copy.resultsTitle}
              </h1>
              <p
                className="mt-[1.4cqh] leading-[1.7] landscape:text-[clamp(0.55rem,1.9cqh,1rem)] portrait:text-[clamp(0.55rem,1.2cqh,0.95rem)]"
                style={{ color: cream, textShadow: pixelOutline(night, '0.12em') }}
              >
                {isTimedFlow ? copy.resultsQrArrange : copy.resultsSubtitle}
              </p>
            </div>

            <button
              type="button"
              onClick={onOpenQr}
              disabled={!qrDataUrl}
              className="relative"
              style={{ filter: `drop-shadow(0.8cqmin 0.8cqmin 0 ${night})` }}
              aria-label={copy.resultsQrModalTitle}
            >
              <PixelBox border={night} fill="#ffffff" width="0.7cqmin" step="0.7cqmin" innerClassName="p-[1.4cqmin]">
                {qrDataUrl ? (
                  <img src={qrDataUrl} alt="QR" className={QR_SIZE} style={{ imageRendering: 'pixelated' }} />
                ) : (
                  <span className={`grid place-items-center text-[1.3cqmin] ${QR_SIZE}`} style={{ color: night }}>
                    {copy.resultsGeneratingQr}
                  </span>
                )}
              </PixelBox>
              <span
                className="pb-px-bob absolute -right-[3cqmin] -top-[2.6cqmin] px-[1.4cqmin] py-[1cqmin] text-[clamp(0.5rem,1.4cqmin,0.85rem)] uppercase leading-none"
                style={{ backgroundColor: theme.tertiary, color: theme.tertiaryForeground, boxShadow: `0 0 0 0.4cqmin ${night}` }}
              >
                {copy.resultsScanMe}
              </span>
            </button>

            <div className="flex flex-wrap justify-center gap-[1.2cqmin]">
              {print && <PixelChip status={print} night={night} />}
              <PixelChip status={upload} night={night} />
            </div>

            {onOpenEmail && (
              <button
                type="button"
                onClick={onOpenEmail}
                data-remote="email"
                data-remote-label="Kirim ke email"
                data-remote-kind="secondary"
                className="relative w-full"
                style={{ filter: `drop-shadow(0.6cqmin 0.6cqmin 0 ${night})` }}
              >
                <PixelBox border={night} fill={cream} width="0.5cqmin" step="0.6cqmin" innerClassName="flex items-center justify-center px-4 py-[1.2cqmin]">
                  <span className="uppercase leading-[1.4] landscape:text-[clamp(0.55rem,1.6cqh,0.95rem)] portrait:text-[clamp(0.55rem,1.1cqh,0.9rem)]" style={{ color: night }}>
                    {copy.resultsEmailButton}
                  </span>
                </PixelBox>
              </button>
            )}

            {/* finish: the start screen's PLAY button, with a block shadow the face presses into */}
            <button
              type="button"
              onClick={onFinish}
              disabled={!canFinish || !onFinish}
              data-remote="finish"
              data-remote-label="Selesai"
              data-remote-kind="primary"
              className="relative mt-[0.6cqmin] w-full disabled:opacity-50"
            >
              <span className="absolute inset-0 translate-y-[0.9cqmin]" style={{ background: mix(neon, night, 0.45), clipPath: pixelClip('0.7cqmin') }} />
              <span className={`relative block ${isDone ? 'pb-px-press' : ''}`} style={{ '--px-press': '0.9cqmin' } as React.CSSProperties}>
                <PixelBox
                  border={neon}
                  fill={`linear-gradient(180deg, ${mix(coin, cream, 0.35)} 0 22%, ${coin} 22% 55%, ${orange} 55%)`}
                  width="0.6cqmin"
                  step="0.7cqmin"
                  innerClassName="flex min-h-12 items-center justify-center px-6 py-[1.6cqmin]"
                >
                  <span className="uppercase leading-[1.4] landscape:text-[clamp(0.65rem,2cqh,1.15rem)] portrait:text-[clamp(0.65rem,1.35cqh,1.05rem)]" style={{ color: playInk }}>
                    {isDone ? copy.resultsFinishDone : copy.resultsFinishButton}
                  </span>
                </PixelBox>
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PixelQrResultView;
