import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { BoothBackground, BoothCopywriting, BoothTheme } from '@photo-booth/types';
import { withAlpha } from '../../../lib/appearance';
import { KelanaLogo } from '../../brand/KelanaLogo';
import { SetupGearButton } from './StartScreenParts';
import { PIXEL_FONT, PixelBox, PixelSprite, STAR_SPRITE, mix, pixelClip, pixelOutline, pixelSkyBands, seq, usePixelFont } from '../pixel/pixelArt';

/**
 * "Pixel Arcade" start screen (Gelora 81, SMA Negeri 1 Cirebon): a purple
 * pixel city at night with an arcade cabinet in the middle. The live camera
 * plays on the cabinet screen with a PLAY button over its lower edge,
 * joysticks and buttons on the control deck, and the event title in big
 * pixel letters with "photobooth by Kelana" under it.
 *
 * Every color comes from the theme (marquee = primary, cabinet = secondary,
 * screen = tertiary, coin yellow = accent, joystick orange = action,
 * night = deep, highlights = card). Copy mapping:
 *   bumperCaption1   → marquee ("ARE YOU READY?")
 *   bumperTapToStart → the PLAY button
 *   bumperBrand      → the big title ("GELORA 81")
 *   bumperCaption2   → the blinking line under the title
 *   (bumperCaption3 is not shown)
 *
 * Inside the cabinet, sizes are in `cqw` of the cabinet itself (it is an
 * inline-size container), so the whole cabinet scales as one piece.
 */

export interface PixelArcadeViewProps {
  copy: BoothCopywriting;
  theme: BoothTheme;
  /** Sample photos for the screen when there is no live camera (admin preview). */
  photos: string[];
  /** Live camera shown on the cabinet screen (the booth passes StartCameraFeed). */
  cameraFeed?: React.ReactNode;
  /** The appearance background; an image replaces the drawn pixel city. */
  background?: BoothBackground;
  onAdvance?: () => void;
  onOpenPin?: () => void;
}

/** School crest shown above the cabinet. */
export const ARCADE_LOGO_SRC = `${import.meta.env.BASE_URL}art/smansa-cirebon.png`;

const R = seq(200, 81);

const JOYSTICK_TOP = [
  '....OOOOOO....',
  '..OOhhOOOOOO..',
  '.OOhhOOOOOOOd.',
  'OOhOOOOOOOOOOd',
  'OOOOOOOOOOOOdd',
  'OOOOOOOOOOOddd',
  '.OOOOOOOOOddd.',
  '..dOOOOOdddd..',
  '....dddddd....',
  '......sS......',
  '......sS......',
  '......sS......',
  '......sS......',
  '......sS......',
];

const JOYSTICK_BASE = [
  '...bbbbbbbb...',
  '.bbbbbbbbbbbb.',
  'BbbbbbbbbbbbbB',
  '.BBBBBBBBBBBB.',
];

const BUTTON = [
  '...OOOOOO...',
  '.OhhOOOOOOO.',
  'OOOOOOOOOOOO',
  'dOOOOOOOOOOd',
  '.dddddddddd.',
];

/** Pixel city: two layers of blocky buildings with lit windows, some blinking. */
const PixelSkyline: React.FC<{
  far: string;
  near: string;
  windowA: string;
  windowB: string;
  className?: string;
}> = ({ far, near, windowA, windowB, className }) => {
  const layers = useMemo(() => {
    const build = (seed: number, minH: number, maxH: number, litChance: number) => {
      const r = seq(400, seed);
      const buildings: { x: number; w: number; h: number }[] = [];
      const windows: { x: number; y: number; group: number; color: 0 | 1 }[] = [];
      let x = -4;
      let i = 0;
      while (x < 244) {
        const w = 10 + Math.round(r[i++] * 14);
        const h = minH + Math.round(r[i++] * (maxH - minH));
        buildings.push({ x, w, h });
        for (let wy = 120 - h + 4; wy < 116; wy += 5) {
          for (let wx = x + 2; wx < x + w - 3; wx += 4) {
            const roll = r[(wx * 7 + wy * 13) % 400];
            if (roll < litChance) windows.push({ x: wx, y: wy, group: Math.floor(roll * 1000) % 3, color: roll < litChance * 0.6 ? 0 : 1 });
          }
        }
        x += w + Math.round(r[i++] * 3);
      }
      return { buildings, windows };
    };
    return [build(11, 40, 92, 0.42), build(29, 18, 54, 0.3)];
  }, []);

  return (
    <svg viewBox="0 0 240 120" preserveAspectRatio="xMidYMax slice" shapeRendering="crispEdges" className={className} aria-hidden="true">
      {layers.map((layer, li) => (
        <g key={li}>
          {layer.buildings.map((b, bi) => (
            <g key={bi} fill={li === 0 ? far : near}>
              <rect x={b.x} y={120 - b.h} width={b.w} height={b.h} />
              {/* stepped roof and an antenna on the tall ones */}
              <rect x={b.x + 2} y={120 - b.h - 2} width={b.w - 4} height={2} />
              {b.h > 70 && <rect x={b.x + Math.floor(b.w / 2)} y={120 - b.h - 9} width={1} height={7} />}
            </g>
          ))}
          {[0, 1, 2].map((group) => (
            <g key={group} className="pb-px-win" style={{ '--px-delay': `${-group * 1.3}s`, '--px-dur': `${3.2 + group}s` } as React.CSSProperties}>
              {layer.windows
                .filter((w) => w.group === group)
                .map((w, wi) => (
                  <rect key={wi} x={w.x} y={w.y} width={2} height={2} fill={w.color === 0 ? windowA : windowB} opacity={li === 0 ? 0.75 : 0.95} />
                ))}
            </g>
          ))}
        </g>
      ))}
    </svg>
  );
};

export const PixelArcadeView: React.FC<PixelArcadeViewProps> = ({
  copy,
  theme,
  photos,
  cameraFeed,
  background,
  onAdvance,
  onOpenPin,
}) => {
  usePixelFont();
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

  const neon = theme.primary;
  const cabinet = theme.secondary;
  const screen = theme.tertiary;
  const coin = theme.accent;
  const orange = theme.action;
  const night = theme.deep;
  const cream = theme.card;
  const hasImage = background?.type === 'image' && Boolean(background.imageUrl);

  // Derived tones.
  const cabLight = mix(cabinet, neon, 0.38);
  const cabDark = mix(cabinet, night, 0.45);
  const cabDeep = mix(cabinet, night, 0.72);
  const deckTop = mix(cabinet, screen, 0.3);
  const deckFront = mix(cabinet, night, 0.3);
  const bezel = mix(cabinet, night, 0.62);
  const playInk = mix(cabinet, night, 0.35);

  const titleWords = copy.bumperBrand.trim().split(/\s+/);
  const longestWord = Math.max(1, ...titleWords.map((word) => word.length));
  // Press Start 2P glyphs are 1em wide; + 0.08em letter spacing. Fit the longest word in the box.
  const titleSize = Math.min(portrait ? 14 : 16, 94 / (longestWord * 1.08));
  const playLabel = copy.bumperTapToStart;
  const playSize = Math.max(2.8, Math.min(3.5, 40 / Math.max(3, playLabel.length)));

  const joystick = (side: 'left' | 'right', delay: string) => (
    <div className={`absolute bottom-[6.5cqw] w-[13cqw] ${side === 'left' ? 'left-[6cqw]' : 'right-[6cqw]'}`} aria-hidden="true">
      <div className="pb-px-wiggle relative z-10 mx-auto w-[92%]" style={{ '--px-delay': delay } as React.CSSProperties}>
        <PixelSprite
          rows={JOYSTICK_TOP}
          colors={{ O: orange, h: mix(orange, '#ffffff', 0.6), d: mix(orange, night, 0.42), s: mix(cream, screen, 0.25), S: mix(cream, cabinet, 0.55) }}
          className="block w-full"
        />
      </div>
      <PixelSprite
        rows={JOYSTICK_BASE}
        colors={{ b: mix(cabinet, night, 0.55), B: mix(cabinet, night, 0.78) }}
        className="-mt-[1.2cqw] block w-full"
      />
    </div>
  );

  const arcadeButton = (left: string, delay: string) => (
    <div
      className="pb-px-press absolute bottom-[7.5cqw] w-[10cqw]"
      style={{ left, '--px-delay': delay, '--px-press': '0.8cqw' } as React.CSSProperties}
      aria-hidden="true"
    >
      <PixelSprite rows={BUTTON} colors={{ O: orange, h: mix(orange, '#ffffff', 0.6), d: mix(orange, night, 0.45) }} className="block w-full" />
    </div>
  );

  // ---- the arcade cabinet ----
  const cabinetBody = (
    <div className="pb-px-cab relative flex h-full flex-col" style={{ fontFamily: PIXEL_FONT }}>
      {/* top cap, a little wider than the body */}
      <div className="relative z-10 -mx-[2.5cqw]">
        <PixelBox border={cabDeep} fill={`linear-gradient(180deg, ${neon} 0 26%, ${cabDark} 26%)`} width="0.8cqw" step="0.8cqw" className="h-[5cqw]" />
      </div>

      {/* marquee */}
      <div className="relative px-[4cqw] pb-[2.2cqw] pt-[1.6cqw]" style={{ background: `linear-gradient(90deg, ${cabLight} 0 2.6cqw, ${cabinet} 2.6cqw calc(100% - 2.6cqw), ${cabDark} calc(100% - 2.6cqw))` }}>
        <div style={{ filter: `drop-shadow(0 0 2.2cqw ${withAlpha(neon, 0.75)})` }}>
          <PixelBox
            border={cabDeep}
            fill={`radial-gradient(60% 75% at 50% 45%, ${mix(neon, cream, 0.45)}, ${neon} 70%, ${mix(neon, cabinet, 0.4)} 100%)`}
            width="1cqw"
            step="1cqw"
            innerClassName="relative flex items-center justify-center px-[3cqw] py-[3cqw]"
          >
            <div
              className="pointer-events-none absolute inset-0 opacity-40"
              style={{ backgroundImage: `repeating-linear-gradient(0deg, ${withAlpha(night, 0.22)} 0 0.35cqw, transparent 0.35cqw 0.9cqw)` }}
            />
            <p
              className="pb-px-flicker relative text-center uppercase"
              style={{
                fontSize: '6.2cqw',
                lineHeight: 1.3,
                color: screen,
                textShadow: `${pixelOutline(cabDeep, '0.5cqw')}, 0.9cqw 0.9cqw 0 ${cabDeep}, 0 0 2.4cqw ${withAlpha(screen, 0.8)}`,
              }}
            >
              {copy.bumperCaption1}
            </p>
          </PixelBox>
        </div>
      </div>

      {/* screen: live camera with the PLAY button over its lower edge */}
      <div className="relative px-[4cqw] pb-[3cqw] pt-[1cqw]" style={{ background: `linear-gradient(90deg, ${cabLight} 0 2.6cqw, ${cabinet} 2.6cqw calc(100% - 2.6cqw), ${cabDark} calc(100% - 2.6cqw))` }}>
        <PixelBox border={cabDeep} fill={bezel} width="1cqw" step="1.2cqw" innerClassName="p-[2.2cqw]">
          <div style={{ filter: `drop-shadow(0 0 2.4cqw ${withAlpha(screen, 0.55)})` }}>
            <PixelBox
              border={mix(screen, cream, 0.5)}
              fill={`radial-gradient(70% 60% at 50% 40%, ${mix(screen, cream, 0.35)}, ${screen} 60%, ${mix(screen, cabinet, 0.38)} 100%)`}
              width="0.6cqw"
              step="1.2cqw"
              innerClassName="p-[2.4cqw]"
            >
              {/* camera window */}
              <PixelBox border={night} fill={night} width="1cqw" step="1cqw" className="w-full" innerClassName="relative overflow-hidden" innerStyle={{ aspectRatio: '4 / 3' }}>
                {cameraFeed ??
                  photos.map((src, i) => (
                    <img
                      key={src + i}
                      src={src}
                      alt=""
                      draggable={false}
                      className="pb-kenburns absolute inset-0 h-full w-full object-cover transition-opacity duration-[1600ms] ease-in-out"
                      style={{ opacity: i === slide ? 1 : 0 }}
                    />
                  ))}
                {/* soft vignette (no scanlines: the guest's face stays clean) */}
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{ background: `radial-gradient(ellipse at center, transparent 58%, ${withAlpha(night, 0.45)} 100%)` }}
                />
                {/* game HUD, kept in the corners so faces stay clear */}
                <span
                  className="absolute left-[2.4cqw] top-[2.2cqw] uppercase"
                  style={{ fontSize: '2.6cqw', color: coin, textShadow: pixelOutline(night, '0.3cqw') }}
                >
                  1P
                </span>
                <span
                  className="absolute right-[2.4cqw] top-[2.2cqw] flex items-center gap-[1cqw] uppercase"
                  style={{ fontSize: '2.6cqw', color: cream, textShadow: pixelOutline(night, '0.3cqw') }}
                >
                  <span className="pb-px-blink inline-block h-[1.8cqw] w-[1.8cqw]" style={{ backgroundColor: neon, boxShadow: `0 0 0 0.3cqw ${night}` }} />
                  Live
                </span>

                {/* PLAY button over the bottom of the feed: a solid block shadow stays put while the face presses down */}
                <div className="absolute bottom-[4.2cqw] left-1/2 z-10 max-w-[80%] -translate-x-1/2">
                  <div className="absolute inset-0 translate-y-[1.2cqw]" style={{ background: mix(neon, night, 0.45), clipPath: pixelClip('0.8cqw') }} />
                  <div className="pb-px-press relative" style={{ '--px-press': '1.2cqw' } as React.CSSProperties}>
                    <PixelBox
                      border={neon}
                      fill={`linear-gradient(180deg, ${mix(coin, cream, 0.35)} 0 22%, ${coin} 22% 55%, ${orange} 55%)`}
                      width="0.8cqw"
                      step="0.8cqw"
                      innerClassName="flex items-center justify-center gap-[1.6cqw] px-[5cqw] py-[1.8cqw]"
                    >
                     
                      <span
                        className="text-center uppercase"
                        style={{ fontSize: `${playSize}cqw`, lineHeight: 1.25, color: playInk, textShadow: `0.4cqw 0.4cqw 0 ${withAlpha(cream, 0.6)}` }}
                      >
                        {playLabel}
                      </span>
                    </PixelBox>
                  </div>
                </div>
              </PixelBox>

            </PixelBox>
          </div>
        </PixelBox>
      </div>

      {/* control deck: joysticks and buttons */}
      <div className="relative -mx-[3cqw] h-[17cqw] shrink-0">
        <div
          className="absolute inset-x-0 top-0 h-[11cqw]"
          style={{
            background: `linear-gradient(180deg, ${mix(deckTop, cream, 0.18)} 0 18%, ${deckTop} 18%)`,
            clipPath: 'polygon(3cqw 0, calc(100% - 3cqw) 0, 100% 100%, 0 100%)',
          }}
        />
        <div className="absolute inset-x-0 bottom-0 h-[6cqw]" style={{ background: `linear-gradient(180deg, ${deckFront} 0 70%, ${cabDeep} 70%)` }} />
        {joystick('left', '0s')}
        {joystick('right', '-1.1s')}
        {arcadeButton('34cqw', '-0.4s')}
        {arcadeButton('56cqw', '-1.2s')}
      </div>

      {/* lower body down to the floor, with a coin door */}
      <div
        className="relative min-h-0 flex-1"
        style={{ background: `linear-gradient(90deg, ${cabDark} 0 2.6cqw, ${mix(cabinet, night, 0.55)} 2.6cqw calc(100% - 2.6cqw), ${cabDeep} calc(100% - 2.6cqw))` }}
      >
        <div className="absolute left-1/2 top-[4cqw] flex -translate-x-1/2 gap-[3cqw]" aria-hidden="true">
          {[0, 1].map((i) => (
            <PixelBox key={i} border={cabDeep} fill={mix(cabinet, night, 0.4)} width="0.6cqw" step="0.6cqw" className="h-[9cqw] w-[8cqw]" innerClassName="flex items-center justify-center">
              <span className="pb-px-blink block h-[4.4cqw] w-[1.2cqw]" style={{ backgroundColor: orange, boxShadow: `0 0 1.4cqw ${orange}`, '--px-delay': `${-i * 0.5}s` } as React.CSSProperties} />
            </PixelBox>
          ))}
        </div>
      </div>
    </div>
  );

  // ---- title, blinking line and the "photobooth by Kelana" credit ----
  const vendorSize = portrait ? '2.8cqw' : '3.8cqw';
  const vendorShadow = `0.14em 0.14em 0 ${night}, 0 0 0.5em ${withAlpha(night, 0.6)}`;
  const title = (
    <div className="pb-px-fit text-center" style={{ fontFamily: PIXEL_FONT }}>
      <h1
        className="uppercase"
        style={{
          fontSize: `${titleSize}cqw`,
          lineHeight: 1.18,
          color: mix(coin, cream, 0.45),
          textShadow: [
            pixelOutline(orange, '0.06em'),
            `0.1em 0.1em 0 ${orange}`,
            `0.13em 0.13em 0 ${mix(cabinet, night, 0.3)}`,
            `0.16em 0.16em 0 ${night}`,
          ].join(', '),
          letterSpacing: '0.08em',
          wordSpacing: '-0.3em',
        }}
      >
        {copy.bumperBrand}
      </h1>
      {copy.bumperCaption2 && (
        <p
          className="pb-px-blink mt-[3.6cqw] uppercase"
          style={{ fontSize: portrait ? '2.9cqw' : '3.3cqw', lineHeight: 1.5, color: cream, textShadow: `${pixelOutline(night, '0.12em')}` }}
        >
          {copy.bumperCaption2}
        </p>
      )}
      {/* "photobooth by Kelana" + handle, with a hard pixel shadow. Baseline-aligned: the "elana"
          wordmark sits on the logo's bottom edge, so the text baseline meets it; the text is half
          the logo height, so its capitals match the wordmark's lowercase. */}
      <div className="mt-[3.4cqw] flex items-baseline justify-center" style={{ gap: portrait ? '1.8cqw' : '2.4cqw' }}>
        <span className="uppercase" style={{ fontSize: vendorSize, lineHeight: 1, color: cream, textShadow: vendorShadow }}>
          photobooth by
        </span>
        <KelanaLogo
          className="w-auto shrink-0"
          variant="light"
          style={{
            height: `calc(${vendorSize} * 2)`,
            filter: `drop-shadow(calc(${vendorSize} * 0.14) calc(${vendorSize} * 0.14) 0 ${night}) drop-shadow(0 0 calc(${vendorSize} * 0.5) ${withAlpha(night, 0.6)})`,
          }}
        />
      </div>
      <p className="mt-[1.8cqw]" style={{ fontSize: portrait ? '2.3cqw' : '3.1cqw', color: cream, textShadow: vendorShadow }}>
        @kelanacirebon_
      </p>
    </div>
  );

  const crest = (className: string) => (
    <img
      src={ARCADE_LOGO_SRC}
      alt=""
      draggable={false}
      className={`pb-px-bob pointer-events-none object-contain ${className}`}
      style={{ filter: `drop-shadow(0.5cqmin 0 0 ${cream}) drop-shadow(-0.5cqmin 0 0 ${cream}) drop-shadow(0 0.5cqmin 0 ${cream}) drop-shadow(0 -0.5cqmin 0 ${cream}) drop-shadow(0.8cqmin 0.8cqmin 0 ${withAlpha(night, 0.55)})` }}
    />
  );

  return (
    <div
      ref={rootRef}
      onClick={onAdvance}
      className={`pb-screen relative h-full w-full select-none overflow-hidden ${onAdvance ? 'cursor-pointer' : ''}`}
      style={{ backgroundColor: night, color: cream }}
    >
      {/* sky: hard-edged color bands like an 8-bit gradient */}
      {hasImage ? (
        <img
          src={background!.imageUrl}
          alt=""
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover"
          style={{ objectPosition: background!.position || 'center' }}
        />
      ) : (
        <div className="absolute inset-0" style={{ background: pixelSkyBands(mix(cabinet, cream, 0.3), cabinet, cabDeep) }} />
      )}

      {/* twinkling pixel stars */}
      {R.slice(0, 18).map((r, i) => (
        <PixelSprite
          key={`s${i}`}
          rows={STAR_SPRITE}
          colors={{ w: i % 3 === 0 ? screen : cream }}
          className="pb-px-twinkle pointer-events-none absolute"
          style={
            {
              left: `${(r * 100 + i * 9) % 100}%`,
              top: `${R[i + 20] * 46}%`,
              width: `${1 + R[i + 40] * 0.9}cqmin`,
              '--px-dur': `${1.8 + R[i + 60] * 2.4}s`,
              '--px-delay': `${-R[i + 80] * 4}s`,
            } as React.CSSProperties
          }
        />
      ))}

      <PixelSkyline
        far={withAlpha(mix(cabinet, cream, 0.22), 0.85)}
        near={mix(cabinet, night, 0.5)}
        windowA={screen}
        windowB={neon}
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] w-full"
      />

      {/* big translucent pixel blocks drifting in the air */}
      {R.slice(100, 112).map((r, i) => (
        <span
          key={`b${i}`}
          className="pb-px-drift pointer-events-none absolute"
          style={
            {
              left: `${(r * 100 + i * 17) % 96}%`,
              top: `${4 + R[i + 120] * 70}%`,
              width: `${2.4 + R[i + 140] * 5}cqmin`,
              height: `${2.4 + R[i + 140] * 5}cqmin`,
              backgroundColor: withAlpha(i % 4 === 0 ? screen : cream, 0.12 + R[i + 160] * 0.14),
              '--px-dur': `${4 + R[i + 180] * 5}s`,
              '--px-delay': `${-R[i + 150] * 6}s`,
              '--px-rise': `${-(2 + R[i + 130] * 4)}cqmin`,
            } as React.CSSProperties
          }
        />
      ))}

      {/* purple mist at the floor */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[30%]"
        style={{ background: `radial-gradient(60% 80% at 15% 100%, ${withAlpha(neon, 0.28)}, transparent 70%), radial-gradient(60% 80% at 85% 100%, ${withAlpha(neon, 0.28)}, transparent 70%)` }}
      />

      {/* layout */}
      {portrait ? (
        <>
          <div className="absolute left-1/2 top-[2.4cqh] z-10 h-[9.6cqh] w-[9.6cqh] -translate-x-1/2">{crest('h-full w-full')}</div>
          <div className="absolute bottom-0 left-1/2 top-[13.5cqh] w-[min(88cqw,45cqh)] -translate-x-1/2">{cabinetBody}</div>
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[24cqh]"
            style={{ background: `linear-gradient(180deg, transparent, ${withAlpha(night, 0.55)} 60%)` }}
          />
          <div className="absolute inset-x-[4cqw] bottom-[3cqh] z-20">{title}</div>
        </>
      ) : (
        <>
          <div className="absolute left-[3cqw] top-1/2 z-10 flex w-[26cqw] -translate-y-1/2 justify-center">{crest('h-[42cqh] w-[42cqh] max-w-full')}</div>
          <div className="absolute bottom-0 left-1/2 top-[4cqh] w-[min(40cqw,64cqh)] -translate-x-1/2">{cabinetBody}</div>
          <div className="absolute right-[3cqw] top-1/2 z-20 w-[27cqw] -translate-y-1/2">{title}</div>
        </>
      )}

      <SetupGearButton onOpenPin={onOpenPin} color={cream} border={withAlpha(cream, 0.4)} />
    </div>
  );
};

export default PixelArcadeView;
