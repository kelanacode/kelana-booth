import React from 'react';
import type { BoothCopywriting, BoothTheme, FrameConfig } from '@photo-booth/types';
import FrameCanvas from '../FrameCanvas';
import { withAlpha } from '../../lib/appearance';
import { resolveFrameTemplate } from '../../utils/frameConfig';

export type ResultsPrintState = 'off' | 'printing' | 'queued' | 'ready' | 'error';
export type ResultsUploadState = 'uploading' | 'done' | 'error';

export interface QrResultViewProps {
  copy: BoothCopywriting;
  theme: BoothTheme;
  /** Timed flow: the QR leads to the arrange page, there is no print yet. */
  isTimedFlow: boolean;
  frame: FrameConfig | null;
  photoUrls: Array<string | undefined>;
  photoSlotCount: number;
  filterStyle: string;
  qrDataUrl: string | null;
  printState: ResultsPrintState;
  uploadState: ResultsUploadState;
  isDone: boolean;
  canFinish: boolean;
  surfaceStyle?: React.CSSProperties;
  /** Western theme (Last Rodeo): the print is dropped and stamped, a hat lands on it and the QR slides out as a ticket stub. */
  western?: boolean;
  onFinish?: () => void;
  onOpenQr?: () => void;
}

const STATUS_COLORS = {
  busy: { bg: '#fff4d6', fg: '#8a5a00', dot: '#f0a020' },
  ok: { bg: '#e3f6e9', fg: '#1f7a3b', dot: '#2e9e4f' },
  err: { bg: '#fde4e4', fg: '#a12a2a', dot: '#d64545' },
} as const;

const StatusChip: React.FC<{ tone: keyof typeof STATUS_COLORS; label: string; pulse?: boolean }> = ({ tone, label, pulse }) => {
  const c = STATUS_COLORS[tone];
  return (
    <span
      className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-black sm:text-sm"
      style={{ backgroundColor: c.bg, color: c.fg }}
    >
      <span
        className="h-2.5 w-2.5 rounded-full"
        style={{ backgroundColor: c.dot, animation: pulse ? 'pb-slot-glow 1s ease-in-out infinite' : undefined }}
      />
      {label}
    </span>
  );
};

/**
 * The last booth screen: scan to download. Outputs were already previewed on
 * the effects screen, so this stays focused on the QR, the print / cloud
 * status and a small copy of the final print.
 */
export const QrResultView: React.FC<QrResultViewProps> = ({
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
  western = false,
  onFinish,
  onOpenQr,
}) => {
  const print =
    printState === 'off'
      ? null
      : printState === 'ready'
        ? { tone: 'ok' as const, label: copy.resultsPrintReady }
        : printState === 'error'
          ? { tone: 'err' as const, label: copy.resultsPrintError }
          : printState === 'queued'
            ? { tone: 'ok' as const, label: copy.resultsPrintQueued }
            : { tone: 'busy' as const, label: copy.resultsPrinting, pulse: true };
  const upload =
    uploadState === 'done'
      ? { tone: 'ok' as const, label: copy.resultsUploaded }
      : uploadState === 'error'
        ? { tone: 'err' as const, label: copy.resultsUploadError }
        : { tone: 'busy' as const, label: copy.resultsUploading, pulse: true };

  // Everything is sized from the screen (container query units), so the print
  // is as large as the screen allows and the whole page always fits on one
  // screen: side by side on landscape screens, stacked on portrait ones.
  const printTemplate = frame ? resolveFrameTemplate(frame, photoSlotCount) : null;
  const printRatio = printTemplate ? printTemplate.width / printTemplate.height : 2 / 3;
  const hasPrint = !isTimedFlow && Boolean(frame);

  // Western: the couple gallops across the bottom, a lasso is spun over their heads and flung at the print, which drops in as if caught.
  const bgDark = hexLuminance(theme.background) < 0.35;
  const riderInk = bgDark ? '#E9D3A1' : theme.primary;
  const riderMask = (file: string): React.CSSProperties => {
    const url = `url(${import.meta.env.BASE_URL}art/${file})`;
    return { WebkitMaskImage: url, maskImage: url, WebkitMaskSize: '100% 100%', maskSize: '100% 100%', WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat' };
  };

  return (
    <div
      className="pb-flow-anim relative flex h-full w-full items-center justify-center overflow-hidden"
      style={{ ...surfaceStyle, color: theme.foreground, containerType: 'size' }}
    >
      {western && (
        <>
          {/* the horse runs along the very bottom BEHIND the screen content (buttons, QR and chips stay clear and tappable) */}
          <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
            <div className="absolute bottom-[-2%] left-0" style={{ height: 'min(46cqh, 44cqw)', aspectRatio: '1400 / 1299', animation: 'pb-west-ride 2.7s linear 0.15s both' }}>
              <div className="relative h-full w-full" style={{ animation: 'pb-west-gallop 0.36s ease-in-out 0.15s 8' }}>
                {/* the horse faces left in the artwork: mirror it so it runs to the right */}
                <div className="absolute inset-0" style={{ transform: 'scaleX(-1)' }}>
                  <div className="absolute inset-0" style={{ ...riderMask('rider-ink.png'), backgroundColor: riderInk }} />
                </div>
              </div>
            </div>
          </div>
          {/* the lasso spins above the riders: same ride, drawn above the content so it is always visible */}
          <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden" aria-hidden="true">
            <div className="absolute bottom-[-2%] left-0" style={{ height: 'min(46cqh, 44cqw)', aspectRatio: '1400 / 1299', animation: 'pb-west-ride 2.7s linear 0.15s both' }}>
              <div className="relative h-full w-full" style={{ animation: 'pb-west-gallop 0.36s ease-in-out 0.15s 8' }}>
                <svg className="absolute" style={{ left: '38%', top: '-30%', width: '34%', overflow: 'visible', animation: 'pb-west-lasso 2.7s linear 0.15s both' }} viewBox="0 0 100 60">
                  <ellipse cx="50" cy="30" rx="44" ry="16" fill="none" stroke={riderInk} strokeWidth="3.2" strokeLinecap="round" strokeDasharray="1 5.5" style={{ animation: 'pb-west-spin 0.5s linear 6', transformOrigin: '50% 30px' }} />
                  <ellipse cx="50" cy="30" rx="44" ry="16" fill="none" stroke={riderInk} strokeWidth="1.4" style={{ animation: 'pb-west-spin 0.5s linear 6', transformOrigin: '50% 30px' }} />
                  <path d="M50 46 C48 70 40 92 26 118" fill="none" stroke={riderInk} strokeWidth="2.4" strokeLinecap="round" />
                </svg>
              </div>
            </div>
          </div>
        </>
      )}
      <div
        className="relative z-10 flex h-full w-full items-center justify-center landscape:flex-row landscape:gap-[5cqw] landscape:px-[4cqw] landscape:py-[4cqh] portrait:flex-col portrait:gap-[2.2cqh] portrait:px-[4cqw] portrait:py-[2.5cqh]"
        style={{ '--r': String(printRatio) } as React.CSSProperties}
      >
        {/* Copy of the final print, as large as the screen allows */}
        {hasPrint && frame && (
          <div
            className={`shrink-0 bg-white p-[0.6cqmin] ${
              hasPrint
                ? 'landscape:w-[min(50cqw,calc(84cqh*var(--r)))] portrait:w-[min(88cqw,calc(42cqh*var(--r)))]'
                : ''
            }`}
            style={
              {
                '--pr': '-3deg',
                boxShadow: `0 14px 34px ${withAlpha(theme.deep, 0.35)}`,
                animation: western ? 'pb-west-drop 1.5s linear 1s both' : 'pb-print-toss 1.3s linear 0.1s both',
                position: 'relative',
              } as React.CSSProperties
            }
          >
            <div style={western ? { animation: 'pb-west-shake 1.5s linear 1s both' } : undefined}>
              <FrameCanvas frame={frame} photos={photoUrls} photoSlotCount={photoSlotCount} filter={filterStyle} className="!border-0 w-full !shadow-none" />
            </div>
            {western && (
              <svg
                className="pointer-events-none absolute z-20"
                style={{ left: '-10%', top: '-4%', width: '120%', height: '108%', overflow: 'visible', animation: 'pb-west-noose 2.4s linear 1s both', transformOrigin: '50% 50%' }}
                viewBox="0 0 120 108"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                {/* the loop that closes round the strip */}
                <rect x="6" y="3" width="108" height="102" rx="10" fill="none" stroke={riderInk} strokeWidth="2.6" />
                <rect x="6" y="3" width="108" height="102" rx="10" fill="none" stroke={withAlpha(theme.background, 0.8)} strokeWidth="1.3" strokeDasharray="1.4 2.6" />
                {/* the honda knot and the rope running back to the riders */}
                <circle cx="6" cy="96" r="3.2" fill={riderInk} />
                <path pathLength="1" d="M6 96 C-10 118 -40 150 -90 168" fill="none" stroke={riderInk} strokeWidth="2.4" strokeLinecap="round" strokeDasharray="1" style={{ animation: 'pb-west-tail 2.4s linear 1s both' }} />
              </svg>
            )}
            {western && (
              <>
                {/* rubber stamp: slams on after the drop, in the theme's brown ink */}
                <div
                  className="pointer-events-none absolute left-1/2 top-[46%] -ml-[26%] -mt-[11%] flex w-[52%] flex-col items-center justify-center rounded-[10%] border-[0.5cqmin] px-[2%] py-[3%] text-center font-black uppercase leading-none"
                  style={{
                    borderColor: '#64563C',
                    color: '#64563C',
                    backgroundColor: withAlpha('#F6F0E4', 0.88),
                    boxShadow: `inset 0 0 0 0.35cqmin ${withAlpha('#64563C', 0.85)}, 0 0.6cqmin 1.4cqmin ${withAlpha('#000', 0.35)}`,
                    animation: 'pb-west-stamp 1.5s linear 1.8s both',
                    fontFamily: "'Alfa Slab One', 'Rockwell', Georgia, serif",
                    letterSpacing: '0.06em',
                  }}
                >
                  <span className="text-[clamp(0.7rem,3.4cqmin,2.2rem)]">Last Rodeo</span>
                  <span className="mt-[4%] text-[clamp(0.45rem,1.7cqmin,1.1rem)] tracking-[0.22em]">· approved ·</span>
                </div>
              </>
            )}
          </div>
        )}

        <div className="flex flex-col items-center text-center landscape:w-[min(38cqw,34rem)] landscape:gap-[2.6cqh] portrait:w-[min(88cqw,34rem)] portrait:gap-[1.6cqh]">
          <div style={{ animation: 'pb-rise-pop 0.6s cubic-bezier(0.2, 0.9, 0.3, 1.2) 0.2s both' }}>
            <h1 className="font-black uppercase leading-none tracking-[-0.03em] landscape:text-[clamp(1.4rem,6.5cqh,4rem)] portrait:text-[clamp(1.3rem,3.6cqh,3.5rem)]">{copy.resultsTitle}</h1>
            <p className="mt-[1cqh] font-semibold opacity-80 landscape:text-[clamp(0.85rem,2.4cqh,1.5rem)] portrait:text-[clamp(0.8rem,1.7cqh,1.4rem)]">
              {isTimedFlow ? copy.resultsQrArrange : copy.resultsSubtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenQr}
            disabled={!qrDataUrl}
            className="relative rounded-[22px] border-[4px] bg-white p-3 transition-transform enabled:hover:-translate-y-0.5"
            style={{
              borderColor: theme.deep,
              boxShadow: `0 8px 0 ${theme.deep}`,
              animation: western ? 'pb-west-stub 0.7s both 2.1s' : 'pb-rise-pop 0.6s cubic-bezier(0.2, 0.9, 0.3, 1.2) 0.35s both',
            }}
            aria-label={copy.resultsQrModalTitle}
          >
            {qrDataUrl ? (
              <img src={qrDataUrl} alt="QR" className={QR_SIZE} />
            ) : (
              <span className={`grid place-items-center text-sm font-bold opacity-60 ${QR_SIZE}`} style={{ color: theme.deep }}>
                {copy.resultsGeneratingQr}
              </span>
            )}
            <span
              className="absolute -right-5 -top-5 grid h-16 w-16 place-items-center rounded-full border-[3px] text-center text-[0.65rem] font-black uppercase leading-tight"
              style={{
                borderColor: theme.deep,
                backgroundColor: theme.tertiary,
                color: theme.tertiaryForeground,
                animation: 'pb-icon-wiggle 3s ease-in-out 1.2s infinite',
              }}
            >
              {copy.resultsScanMe}
            </span>
          </button>

          <div className="flex flex-wrap justify-center gap-2" style={{ animation: 'pb-rise-pop 0.5s ease-out 0.5s both' }}>
            {print && <StatusChip tone={print.tone} label={print.label} pulse={'pulse' in print} />}
            <StatusChip tone={upload.tone} label={upload.label} pulse={upload.tone === 'busy'} />
          </div>

          <button
            type="button"
            onClick={onFinish}
            disabled={!canFinish || !onFinish}
            className="mt-1 min-h-12 w-full rounded-xl border-2 px-6 py-3 font-black uppercase tracking-[0.12em] landscape:text-[clamp(0.85rem,2.2cqh,1.4rem)] portrait:text-[clamp(0.85rem,1.6cqh,1.3rem)] shadow-[0_4px_0_rgba(0,0,0,0.18)] transition-transform enabled:hover:-translate-y-0.5 enabled:active:translate-y-0 disabled:opacity-50"
            style={
              {
                borderColor: theme.deep,
                backgroundColor: theme.action,
                color: theme.actionForeground,
                '--glow': withAlpha(theme.action, 0.55),
                animation: isDone ? 'pb-cta-breathe 2.4s ease-in-out infinite' : undefined,
              } as React.CSSProperties
            }
          >
            {isDone ? copy.resultsFinishDone : copy.resultsFinishButton}
          </button>
        </div>
      </div>
    </div>
  );
};

/** Relative luminance (0..1) of a #rrggbb colour, enough to pick a readable ink. */
const hexLuminance = (hex: string): number => {
  const m = /^#?([0-9a-f]{6})/i.exec(hex.trim());
  if (!m) return 1;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** QR size from the screen: big on landscape, leaves room for the print on portrait. */
const QR_SIZE =
  'landscape:h-[min(42cqh,30cqw)] landscape:w-[min(42cqh,30cqw)] portrait:h-[min(22cqh,62cqw)] portrait:w-[min(22cqh,62cqw)]';

export default QrResultView;
