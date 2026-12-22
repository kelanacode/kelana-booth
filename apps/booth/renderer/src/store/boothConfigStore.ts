import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { CameraSettingKey, CameraSettingsValues } from '@photo-booth/types';
import { GUTENPRINT_FRAME_TOP_MM, WINDOWS_FRAME_TOP_MM, type PrintSize } from '../lib/printSheet';

/**
 * Booth setup configuration (camera, printer, capture flow, outputs).
 *
 * Persisted to localStorage via zustand's persist middleware so settings
 * survive reloads and are shared between the booth flow and the admin set-up
 * screen. The future booth device runs on Ubuntu; printer settings target the
 * Canon Selphy CP1000 dye-sub printer through CUPS queues.
 */

export type CaptureFlowMode = 'retake' | 'timed' | 'auto';

export const CAPTURE_FLOW_LABELS: Record<CaptureFlowMode, string> = {
  retake: 'Retake per slot',
  timed: 'Timed unlimited session',
  auto: 'Continuous auto sequence',
};

/**
 * Camera behaviour + shooting settings of the tethered Canon EOS 600D.
 *
 * The values are raw gphoto2 choice tokens (`av`, `4`, `1/125`, `400`, …). The set-up
 * screen resolves them against the option lists the connected camera actually
 * reports, so a camera that does not offer one of them is simply skipped instead of
 * failing the whole write. Defaults are tuned for an indoor booth under fixed
 * light: aperture priority at f/4, ISO 400 (fixed, so exposure does not drift into
 * blurry high-ISO frames), fine JPEG, full resolution, evaluative metering and
 * One Shot AF as required for tethered `capture-image` focusing.
 */
export interface BoothCameraSettings {
  /** Detect the camera automatically and start live view when it is plugged in. */
  autoConnect: boolean;
  /** How often the camera port is polled for a hot-plugged device. */
  pollIntervalSeconds: number;
  exposureMode: string;
  aperture: string;
  shutterSpeed: string;
  iso: string;
  exposureCompensation: string;
  whiteBalance: string;
  meteringMode: string;
  imageQuality: string;
  imageSize: string;
  pictureStyle: string;
  focusMode: string;
  driveMode: string;
  flashMode: string;
  autoPowerOff: string;
  /** ISO used only while Live View runs, so the preview is bright; photos use `iso`. */
  liveViewIso: string;
  /** Webcam used when the Canon is unavailable; '' = automatic (default camera). */
  webcamDeviceId: string;
}

export const DEFAULT_CAMERA_SETTINGS: BoothCameraSettings = {
  autoConnect: true,
  pollIntervalSeconds: 5,
  // Left empty on purpose: the exposure mode is the camera's physical dial.
  exposureMode: '',
  aperture: '8',
  shutterSpeed: '1/80',
  iso: '200',
  exposureCompensation: '0',
  whiteBalance: 'Flash',
  meteringMode: 'Evaluative',
  imageQuality: 'L',
  // EOS bodies fold size into `imageformat`; this one has no separate size/flash menu.
  imageSize: '',
  pictureStyle: 'Landscape',
  focusMode: 'One Shot',
  driveMode: 'Single',
  flashMode: '',
  autoPowerOff: '',
  // Live View is as bright as the exposure settings, so it gets a higher ISO.
  liveViewIso: '400',
  webcamDeviceId: '',
};

/** Shooting settings in the order the set-up screen shows them. */
const CAMERA_SETTING_KEYS: CameraSettingKey[] = [
  'exposureMode',
  'aperture',
  'shutterSpeed',
  'iso',
  'exposureCompensation',
  'whiteBalance',
  'meteringMode',
  'imageQuality',
  'imageSize',
  'pictureStyle',
  'focusMode',
  'driveMode',
  'flashMode',
  'autoPowerOff',
];

/** Drops the booth-only keys (auto-connect, poll interval) for the camera service. */
export const toCameraSettingValues = (camera: BoothCameraSettings): CameraSettingsValues => {
  const values: CameraSettingsValues = {};
  for (const key of CAMERA_SETTING_KEYS) {
    const value = camera[key];
    if (typeof value === 'string' && value !== '') {
      values[key] = value;
    }
  }
  return values;
};

export interface BoothOutputSettings {
  /** Static framed photo (framed.png + the physical print sheet). */
  framed: boolean;
  /** Individual raw photos. */
  allPhotos: boolean;
  /**
   * The quick looping GIF of the selected photos in capture order (result.gif).
   */
  gif: boolean;
  /**
   * The frammed "live photo" (result-live.gif) — each slot plays its recorded
   * live view clip inside the framed sheet. Sits alongside the static framed
   * photo and the animated GIF; each result is independently toggleable.
   */
  framedLive: boolean;
}

export const DEFAULT_OUTPUTS: BoothOutputSettings = {
  framed: true,
  allPhotos: true,
  gif: true,
  framedLive: true,
};

export type PrintMode = 'manual' | 'auto';

export interface BoothPrinterSettings {
  enabled: boolean;
  /** CUPS queue / printer name (e.g. EPSON_L8050). */
  queueName: string;
  /**
   * `manual` (default) stages each session as a queued print job the operator
   * releases from Admin → Print Queue (minimises wasted ribbon/paper). `auto`
   * submits each session to the printer immediately.
   */
  printMode: PrintMode;
  copies: number;
  /** CUPS page size (e.g. `4x6in` = 4R). */
  paperSize: string;
  /** CUPS media type (e.g. photo, photo-silk). */
  mediaType: string;
  /** CUPS print-quality (3=draft, 4=normal, 5=high). */
  quality: number;
  colorMode: 'color' | 'grayscale';
  /**
   * Where the frame starts on the print sheet, in mm from its top (0–10). The
   * printer driver decides where the card sits, so it differs by platform (see
   * lib/printSheet.ts); tuned per booth with a test print.
   */
  frameTopMm: number;
  /**
   * `4r` prints the whole 4R sheet. `2r` prints a 2 × 6 in strip centred on the
   * 4R sheet (for 2R paper): a 4R frame is cut in half, a 2R frame is centred.
   */
  printSize: PrintSize;
  /** 2R only: moves the strip sideways on the sheet in mm (+ right, - left). */
  shift2rMm: number;
}

/** Ubuntu desktop (CUPS + Gutenprint); Android phones also say "Linux". */
const IS_LINUX_DESKTOP =
  typeof navigator !== 'undefined' && /Linux/i.test(navigator.userAgent) && !/Android/i.test(navigator.userAgent);

/** Default CUPS queue: the Epson L8050 (Windows names it "EPSON L8050 Series"; main resolves that). */
export const DEFAULT_PRINTER_QUEUE = 'EPSON_L8050';

export const DEFAULT_PRINTER: BoothPrinterSettings = {
  enabled: true,
  queueName: DEFAULT_PRINTER_QUEUE,
  printMode: 'manual',
  copies: 1,
  paperSize: '4x6in',
  mediaType: 'photo',
  quality: 5,
  colorMode: 'color',
  frameTopMm: IS_LINUX_DESKTOP ? GUTENPRINT_FRAME_TOP_MM : WINDOWS_FRAME_TOP_MM,
  printSize: '4r',
  shift2rMm: 0,
};

export interface CaptureFlowSettings {
  /** Flow 1: how many attempts per photo slot before "use photo" is forced. */
  maxAttempts: number;
  /** Flow 2: capture budget in seconds before the timed session ends. */
  timeBudgetSeconds: number;
  /** Flow 2: countdown (in seconds) before the timed session starts. */
  timedStartCountdown: number;
  /** All flows: countdown shown before each shot. In auto flow this IS the
   *  gap between captures — the next countdown begins the moment the
   *  previous photo lands, so the shot-to-shot gap equals the countdown. */
  shotCountdown: number;
  /** All flows: show the home button (back to the start screen, ending the
   *  session) on the booth screens. Off: guests cannot leave mid-session; staff
   *  return to the start screen by reloading the booth (Ctrl + R) or from the
   *  phone remote. */
  showHomeButton: boolean;
}

/** The flow settings that are numbers (edited with a stepper). */
export type NumericFlowSetting = Exclude<keyof CaptureFlowSettings, 'showHomeButton'>;

export const DEFAULT_FLOW_SETTINGS: CaptureFlowSettings = {
  maxAttempts: 3,
  timeBudgetSeconds: 120,
  timedStartCountdown: 5,
  shotCountdown: 5,
  showHomeButton: true,
};

/**
 * Who may start a session. 'open': anyone taps the start screen. 'voucher':
 * the start screen leads to the unlock screen and a single-use voucher
 * (scanned as a QR on the webcam, or typed) must be redeemed first.
 */
export type BoothAccessMode = 'open' | 'voucher';

export interface BoothAccessSettings {
  mode: BoothAccessMode;
  /** Webcam used to scan voucher QRs; null = the first camera found. */
  scannerDeviceId: string | null;
}

export const DEFAULT_ACCESS: BoothAccessSettings = {
  mode: 'open',
  scannerDeviceId: null,
};

export interface BoothConfigState {
  flowMode: CaptureFlowMode;
  flow: CaptureFlowSettings;
  outputs: BoothOutputSettings;
  printer: BoothPrinterSettings;
  camera: BoothCameraSettings;
  access: BoothAccessSettings;

  setFlowMode: (mode: CaptureFlowMode) => void;
  updateFlow: (patch: Partial<CaptureFlowSettings>) => void;
  updateOutputs: (patch: Partial<BoothOutputSettings>) => void;
  updatePrinter: (patch: Partial<BoothPrinterSettings>) => void;
  updateCamera: (patch: Partial<BoothCameraSettings>) => void;
  updateAccess: (patch: Partial<BoothAccessSettings>) => void;
  resetConfig: () => void;
}

/** Default snapshot used for reset. */
export const DEFAULT_BOOTH_CONFIG = {
  flowMode: 'retake' as CaptureFlowMode,
  flow: DEFAULT_FLOW_SETTINGS,
  outputs: DEFAULT_OUTPUTS,
  printer: DEFAULT_PRINTER,
  camera: DEFAULT_CAMERA_SETTINGS,
  access: DEFAULT_ACCESS,
};

const BOOTH_CONFIG_KEY = 'photo-booth.setup';

export const useBoothConfig = create<BoothConfigState>()(
  persist(
    (set) => ({
      ...DEFAULT_BOOTH_CONFIG,

      setFlowMode: (flowMode) => set({ flowMode }),
      updateFlow: (flow) => set((state) => ({ flow: { ...state.flow, ...flow } })),
      updateOutputs: (outputs) => set((state) => ({ outputs: { ...state.outputs, ...outputs } })),
      updatePrinter: (printer) => set((state) => ({ printer: { ...state.printer, ...printer } })),
      updateCamera: (camera) => set((state) => ({ camera: { ...state.camera, ...camera } })),
      updateAccess: (access) => set((state) => ({ access: { ...state.access, ...access } })),
      resetConfig: () => set({ ...DEFAULT_BOOTH_CONFIG }),
    }),
    {
      name: BOOTH_CONFIG_KEY,
      version: 30,
      migrate: (persistedState, version) => {
        const state = persistedState as {
          flow?: Record<string, unknown>;
          outputs?: Record<string, unknown>;
          printer?: Record<string, unknown>;
          camera?: Record<string, unknown>;
          access?: Record<string, unknown>;
        };
        if (version < 30 && state.camera) {
          // v30: dusk outdoor with external flash; slower shutter lifts the banner.
          const c = state.camera;
          c.aperture = DEFAULT_CAMERA_SETTINGS.aperture;
          c.shutterSpeed = DEFAULT_CAMERA_SETTINGS.shutterSpeed;
          c.iso = DEFAULT_CAMERA_SETTINGS.iso;
          c.whiteBalance = DEFAULT_CAMERA_SETTINGS.whiteBalance;
          c.liveViewIso = DEFAULT_CAMERA_SETTINGS.liveViewIso;
        }
        if (version < 29 && state.camera) {
          // v29: outdoor shade with external flash (WB Flash, 1/200 sync).
          const c = state.camera;
          c.aperture = DEFAULT_CAMERA_SETTINGS.aperture;
          c.shutterSpeed = DEFAULT_CAMERA_SETTINGS.shutterSpeed;
          c.iso = DEFAULT_CAMERA_SETTINGS.iso;
          c.whiteBalance = DEFAULT_CAMERA_SETTINGS.whiteBalance;
          c.liveViewIso = DEFAULT_CAMERA_SETTINGS.liveViewIso;
        }
        if (version < 28 && state.camera) {
          // v28: re-tuned for outdoor shade, no flash (WB Cloudy).
          const c = state.camera;
          c.aperture = DEFAULT_CAMERA_SETTINGS.aperture;
          c.shutterSpeed = DEFAULT_CAMERA_SETTINGS.shutterSpeed;
          c.iso = DEFAULT_CAMERA_SETTINGS.iso;
          c.whiteBalance = DEFAULT_CAMERA_SETTINGS.whiteBalance;
          c.liveViewIso = DEFAULT_CAMERA_SETTINGS.liveViewIso;
        }
        if (version < 27 && state.camera) {
          // v27: re-tuned for outdoor daylight + external flash (WB Flash).
          const c = state.camera;
          c.aperture = DEFAULT_CAMERA_SETTINGS.aperture;
          c.shutterSpeed = DEFAULT_CAMERA_SETTINGS.shutterSpeed;
          c.iso = DEFAULT_CAMERA_SETTINGS.iso;
          c.whiteBalance = DEFAULT_CAMERA_SETTINGS.whiteBalance;
          c.liveViewIso = DEFAULT_CAMERA_SETTINGS.liveViewIso;
        }
        if (version < 19 && state.flow && state.flow.showHomeButton === undefined) {
          // v19: the home button can be hidden; existing booths keep it.
          state.flow.showHomeButton = true;
        }
        if (version < 2 && state.flow) {
          // Auto flow had a separate "gap between shots" — the countdown now
          // doubles as the gap, so drop the deprecated field.
          delete state.flow.sequenceGapSeconds;
        }
        if (version < 3 && state.outputs) {
          // v3 dropped the animated GIF in favor of the framed live photo.
          delete state.outputs.gif;
        }
        if (version < 4 && state.outputs && state.outputs.gif === undefined) {
          // v4 brings the animated GIF back as an independent output toggle.
          state.outputs.gif = true;
        }
        if (version < 5 && state.printer && state.printer.printMode === undefined) {
          // v5 adds the manual/auto print mode; default to manual (least waste).
          state.printer.printMode = 'manual';
        }
        if (version < 6) {
          // v6 adds the camera slice (auto-connect + 600D shooting settings).
          state.camera = { ...DEFAULT_CAMERA_SETTINGS, ...(state.camera ?? {}) };
        }
        if (version < 7) {
          // v7 adds the access slice (open vs voucher-locked booth).
          state.access = { ...DEFAULT_ACCESS, ...(state.access ?? {}) };
        }
        if (version < 8 && state.printer && state.printer.frameTopMm === undefined) {
          // v8 adds the frame's top position on the print sheet (platform default).
          state.printer.frameTopMm = DEFAULT_PRINTER.frameTopMm;
        }
        if (version < 18 && state.printer && state.printer.printSize === undefined) {
          // v18 adds the 2R print option (default: full 4R).
          state.printer.printSize = DEFAULT_PRINTER.printSize;
        }
        if (version < 18 && state.printer && state.printer.shift2rMm === undefined) {
          state.printer.shift2rMm = DEFAULT_PRINTER.shift2rMm;
        }
        if (version < 17 && state.camera) {
          // v17: Landscape picture style looks less pale than Standard.
          state.camera.pictureStyle = DEFAULT_CAMERA_SETTINGS.pictureStyle;
        }
        if (version < 16 && state.camera) {
          // v16 re-tuned exposure for the dark backdrop under continuous light.
          const c = state.camera;
          c.aperture = DEFAULT_CAMERA_SETTINGS.aperture;
          c.shutterSpeed = DEFAULT_CAMERA_SETTINGS.shutterSpeed;
          c.iso = DEFAULT_CAMERA_SETTINGS.iso;
          c.liveViewIso = DEFAULT_CAMERA_SETTINGS.liveViewIso;
        }
        if (version < 15 && state.camera && state.camera.aperture === '5.6') {
          // v15: f/5 gives a clean white backdrop with the booth lighting.
          state.camera.aperture = DEFAULT_CAMERA_SETTINGS.aperture;
        }
        if (version < 14) {
          // v14: camera defaults now use the 600D's real choice texts, and Live View has
          // its own ISO. Reset the shooting values, keep the connection preferences.
          const { autoConnect, pollIntervalSeconds } = { ...DEFAULT_CAMERA_SETTINGS, ...(state.camera ?? {}) } as Record<string, unknown>;
          state.camera = { ...DEFAULT_CAMERA_SETTINGS, autoConnect, pollIntervalSeconds };
        }
        if (version < 9 && state.printer) {
          // v9 makes the Epson L8050 the default printer: move saved configs off the old
          // SELPHY / generic queue and onto the L8050 paper defaults.
          state.printer.queueName = DEFAULT_PRINTER_QUEUE;
          state.printer.paperSize = DEFAULT_PRINTER.paperSize;
          state.printer.mediaType = DEFAULT_PRINTER.mediaType;
          state.printer.quality = DEFAULT_PRINTER.quality;
        }
        return state as unknown as BoothConfigState;
      },
    },
  ),
);
/**
 * Printer settings as last saved by any window. The dev admin window is its own
 * renderer with its own copy of this store, so a change made there (e.g. Frame
 * top from Sessions → Print) reaches the booth window only through storage.
 * Read-only: nothing here writes the store or notifies its subscribers.
 */
export const savedPrinterSettings = (): BoothPrinterSettings => {
  const current = useBoothConfig.getState().printer;
  try {
    const raw = localStorage.getItem(BOOTH_CONFIG_KEY);
    const saved = raw
      ? (JSON.parse(raw) as { state?: { printer?: Partial<BoothPrinterSettings> } }).state?.printer
      : undefined;
    return saved ? { ...current, ...saved } : current;
  } catch {
    return current;
  }
};
