import { app, BrowserWindow, globalShortcut, ipcMain, Menu, session } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import { GphotoCameraService } from './camera/GphotoCameraService';
import { MjpegLoopbackServer } from './camera/MjpegLoopbackServer';
import { PrinterService } from './printer/PrinterService';
import { PrintJob, PrintQueue } from './printer/PrintQueue';
import { RemoteControlServer, type RemoteState } from './remote/RemoteControlServer';
import {
  deleteLocalAssetFolder,
  listLocalAssetFolders,
  localAssetsRoot,
  openLocalAssetFolder,
  readLocalAssetFile,
  readLocalAssetManifest,
  saveLocalAssets,
  type SaveLocalAssetsPayload,
} from './localAssets';

/**
 * Kelana app icon for the window / taskbar. Windows wants the multi-size .ico
 * (crisp at every taskbar scale); other platforms take the 512px PNG.
 */
const windowIcon = (): string | undefined =>
  [
    path.join(__dirname, '../../resources', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    path.join(__dirname, '../renderer/icons/icon-512.png'),
    path.join(__dirname, '../../renderer/public/icons/icon-512.png'),
  ].find((file) => fs.existsSync(file));

const rendererPort = Number(process.env.VITE_PORT || 5173);

// Single-instance kiosk: a second launch focuses the running booth instead of
// spawning another process (which would otherwise show a second window).
if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    }
    mainWindow.focus();
  }
});

let mainWindow: BrowserWindow | null = null;
let adminWindow: BrowserWindow | null = null;
let cameraService: GphotoCameraService | null = null;
let printQueue: PrintQueue | null = null;

const mjpegServer = new MjpegLoopbackServer();
const printerService = new PrinterService();
let remoteServer: RemoteControlServer | null = null;

/** Sends an IPC event to every open window (booth + dev admin window). */
const broadcast = (channel: string, payload: unknown) => {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send(channel, payload);
    }
  }
};

// In-flight framed-image requests from the print queue to the renderer.
const pendingImages = new Map<
  string,
  { resolve: (dataUrl: string) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }
>();

const requestImage = (job: PrintJob): Promise<string> =>
  new Promise<string>((resolve, reject) => {
    if (!mainWindow) {
      reject(new Error('No booth window is available to resolve the framed image.'));
      return;
    }
    const timer = setTimeout(() => {
      pendingImages.delete(job.id);
      reject(new Error('Timed out waiting for the framed image.'));
    }, 240000);
    pendingImages.set(job.id, { resolve, reject, timer });
    mainWindow.webContents.send('printer:resolve-image', {
      jobId: job.id,
      token: job.token,
      fileName: job.fileName,
    });
  });

const forwardCameraEvents = () => {
  if (!cameraService) {
    return;
  }
  cameraService.onStatus((payload) => broadcast('camera:status', payload));
  cameraService.onLiveView((frame) => {
    broadcast('camera:liveview', frame);
    if (mjpegServer.isRunning()) {
      mjpegServer.push(Buffer.from(frame.frame));
    }
  });
};

async function saveDownloadFile(fileName: string, dataUrl: string) {
  if (!mainWindow) {
    return null;
  }

  const fs = await import('fs/promises');
  const downloadDir = app.getPath('downloads');
  const safeName = path.basename(fileName);
  const parsed = path.parse(safeName);
  let filePath = path.join(downloadDir, safeName);
  for (let counter = 1; ; counter += 1) {
    try {
      await fs.access(filePath);
    } catch {
      break;
    }
    filePath = path.join(downloadDir, `${parsed.name}-${counter}${parsed.ext}`);
  }

  const base64 = dataUrl.replace(/^data:[^,]+,/, '');
  await fs.writeFile(filePath, Buffer.from(base64, 'base64'));
  return filePath;
}

async function printWindowToPdf() {
  if (!mainWindow) {
    return null;
  }

  const pdf = await mainWindow.webContents.printToPDF({
    margins: { marginType: 'none' },
    printBackground: true,
    landscape: false,
    pageSize: 'A4',
  });

  const fs = await import('fs/promises');
  const downloadDir = app.getPath('downloads');
  const fileName = `photo-booth-${Date.now()}.pdf`;
  const filePath = path.join(downloadDir, fileName);

  await fs.writeFile(filePath, pdf);
  return filePath;
}

function createWindow() {
  // Never create a second window (e.g. a stray `activate` on Windows, or a
  // duplicate launch) — the booth is a single-window kiosk.
  if (mainWindow) {
    mainWindow.focus();
    return;
  }

  const isDev = process.env.NODE_ENV === 'development';

  mainWindow = new BrowserWindow({
    icon: windowIcon(),
    width: 1280,
    height: 800,
    fullscreen: process.env.BOOTH_WINDOWED !== '1',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
    title: 'Kelana Photobooth',
    autoHideMenuBar: true,
  });

  mainWindow.webContents.on('did-fail-load', (_event, code, description, url) => {
    console.error(`[electron] Renderer load failed (${code}): ${description} — ${url}`);
  });
  mainWindow.webContents.on('console-message', (_event, level, message, line, sourceId) => {
    if (level >= 2) {
      console.error(`[renderer] ${message} (${sourceId}:${line})`);
    }
  });
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    console.error(`[electron] Renderer process exited: ${details.reason} (exit ${details.exitCode})`);
  });

  if (isDev) {
    mainWindow.loadURL(`http://localhost:${rendererPort}`);
    // A fullscreen window cannot dock DevTools, so `openDevTools()` makes
    // Electron spawn a second, detached DevTools window. Only open it when
    // explicitly requested (BOOTH_DEVTOOLS=1).
    if (process.env.BOOTH_DEVTOOLS === '1') {
      mainWindow.webContents.openDevTools({ mode: 'detach' });
    }
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

/** Shortcut that opens (or brings back) the admin panel window. */
const ADMIN_SHORTCUT = 'CommandOrControl+Shift+A';

/**
 * The admin dashboard in its own window, next to the booth. The booth window
 * stays the one that owns uploads/printing; this window is just the UI, so
 * closing it never touches the running booth. If it was closed by accident,
 * open it again with Ctrl+Shift+A without restarting the app. Opens automatically in development.
 */
function createAdminWindow() {
  if (adminWindow && !adminWindow.isDestroyed()) {
    if (adminWindow.isMinimized()) adminWindow.restore();
    adminWindow.show();
    adminWindow.focus();
    return;
  }

  adminWindow = new BrowserWindow({
    icon: windowIcon(),
    width: 1280,
    height: 800,
    fullscreen: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
    title: 'Kelana Photobooth — Admin',
    autoHideMenuBar: true,
  });

  if (process.env.NODE_ENV === 'development') {
    adminWindow.loadURL(`http://localhost:${rendererPort}/#/admin`);
  } else {
    adminWindow.loadFile(path.join(__dirname, '../renderer/index.html'), { hash: '/admin' });
  }
  adminWindow.on('closed', () => {
    adminWindow = null;
  });
}

/**
 * Ctrl+Shift+A reopens the admin window. No menu bar in any window, not even
 * on Alt (also under `pnpm dev`, which is how the booth runs on site); set
 * BOOTH_DEVTOOLS=1 to keep Electron's default menu for debugging.
 * Must run before the first window is created, so every window gets the key.
 */
function setupAdminAccess() {
  if (process.env.BOOTH_DEVTOOLS !== '1') {
    Menu.setApplicationMenu(null);
  }

  // Works in every Kelana window (booth and admin), with or without a menu.
  app.on('web-contents-created', (_event, contents) => {
    contents.on('before-input-event', (event, input) => {
      if (input.type === 'keyDown' && input.control && input.shift && !input.alt && input.key.toLowerCase() === 'a') {
        event.preventDefault();
        createAdminWindow();
      }
    });
  });

  // Also works while no Kelana window has focus (not every Linux desktop allows it).
  try {
    if (!globalShortcut.register(ADMIN_SHORTCUT, () => createAdminWindow())) {
      console.warn(`[electron] Could not register ${ADMIN_SHORTCUT} as a global shortcut.`);
    }
  } catch (error) {
    console.warn('[electron] Global shortcut unavailable:', error);
  }

  ipcMain.handle('window:open-admin', () => {
    createAdminWindow();
    return true;
  });
}

// Own taskbar identity on Windows, so the Kelana icon is not grouped under Electron.
if (process.platform === 'win32') {
  app.setAppUserModelId('id.kelana.photobooth');
}
app.setName('Kelana Photobooth');

app.whenReady().then(() => {
  ipcMain.handle('print-to-pdf', async () => printWindowToPdf());

  // Phone remote over the local network: the renderer reports which buttons the
  // current screen has, the phone presses them, the press goes back as a command.
  remoteServer = new RemoteControlServer({
    tokenFile: path.join(app.getPath('userData'), 'remote-token.txt'),
    onCommand: (id) => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('remote:command', id);
    },
    onResync: () => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('remote:resync');
    },
  });
  void remoteServer.start();
  ipcMain.handle('remote:info', () => remoteServer?.info() ?? { running: false, port: 0, token: '', urls: [] });
  ipcMain.on('remote:state', (_event, state: RemoteState) => {
    if (!state || typeof state.screen !== 'string' || !Array.isArray(state.actions)) return;
    remoteServer?.setState({
      screen: state.screen,
      actions: state.actions
        .filter((item) => item && typeof item.id === 'string' && typeof item.label === 'string')
        .slice(0, 40),
    });
  });

  cameraService = new GphotoCameraService();
  forwardCameraEvents();
  ipcMain.handle('camera:available', () => cameraService?.isAvailable() ?? false);
  ipcMain.handle('camera:getStatus', () => cameraService?.getStatus() ?? null);
  ipcMain.handle('camera:initialize', () => cameraService?.initialize() ?? null);
  ipcMain.handle('camera:startLiveView', () => cameraService?.startLiveView() ?? null);
  ipcMain.handle('camera:stopLiveView', () => cameraService?.stopLiveView() ?? null);
  ipcMain.handle('camera:prepareCapture', () => cameraService?.prepareCapture() ?? null);
  ipcMain.handle('camera:takePicture', () => cameraService?.takePicture() ?? null);
  ipcMain.handle('camera:releaseCapture', () => cameraService?.releaseCapture() ?? null);
  ipcMain.handle('camera:getSettings', () =>
    cameraService?.readSettings() ?? { model: null, items: [] },
  );
  ipcMain.handle('camera:applySettings', (_event, settings: import('@photo-booth/types').CameraSettingsValues) =>
    cameraService?.applySettings(settings ?? {}) ?? null,
  );
  ipcMain.handle('camera:configure', (_event, config: import('@photo-booth/types').CameraAutoConfig) =>
    cameraService?.configure(config) ?? { autoConnect: false, pollIntervalSeconds: 5 },
  );

  ipcMain.handle('camera:mjpeg:get', () => ({
    running: mjpegServer.isRunning(),
    port: mjpegServer.port(),
  }));
  ipcMain.handle('camera:mjpeg:start', () => {
    try {
      mjpegServer.start();
      return { running: mjpegServer.isRunning(), port: mjpegServer.port() };
    } catch (error) {
      return { running: false, port: 0, error: String(error) };
    }
  });
  ipcMain.handle('camera:mjpeg:stop', () => {
    mjpegServer.stop();
    return { running: false, port: 0 };
  });

  ipcMain.handle('printer:list', () => printerService.listPrinters());
  ipcMain.handle('printer:status', (_event, queueName: string) => printerService.printerStatus(queueName ?? ''));
  ipcMain.handle('printer:print', (_event, payload: import('./printer/PrinterService').PrinterPrintPayload) =>
    printerService.print(payload),
  );

  printQueue = new PrintQueue({
    service: printerService,
    storageDir: path.join(app.getPath('userData'), 'print-queue'),
    emit: (snapshot) => broadcast('printer:job-update', snapshot),
    requestImage,
  });
  void printQueue.init();

  ipcMain.handle('printer:queue', () => printQueue?.getSnapshot() ?? { jobs: [], running: false, activeJobId: null });
  ipcMain.handle(
    'printer:enqueue',
    (_event, payload: import('./printer/PrintQueue').PrintEnqueueInput) =>
      printQueue?.enqueue(payload) ?? Promise.resolve(null),
  );
  ipcMain.handle('printer:start-batch', (_event, ids: string[]) => printQueue?.startBatch(ids ?? []));
  ipcMain.handle('printer:retry', (_event, id: string) => printQueue?.retry(id) ?? Promise.resolve(null));
  ipcMain.handle(
    'printer:set-copies',
    (_event, id: string, copies: number) => printQueue?.setCopies(id, copies) ?? Promise.resolve(null),
  );
  ipcMain.handle('printer:cancel', (_event, id: string) => printQueue?.cancel(id));
  ipcMain.handle('printer:remove', (_event, id: string) => printQueue?.remove(id));
  ipcMain.handle(
    'printer:image-ready',
    (_event, payload: { jobId: string; dataUrl?: string; error?: string }) => {
      const entry = pendingImages.get(payload.jobId);
      if (!entry) {
        return false;
      }
      clearTimeout(entry.timer);
      pendingImages.delete(payload.jobId);
      if (payload.error || !payload.dataUrl) {
        entry.reject(new Error(payload.error ?? 'No framed image data was provided.'));
      } else {
        entry.resolve(payload.dataUrl);
      }
      return true;
    },
  );

  // Event asset folders (local mode: frames and GIF frames read from disk).
  ipcMain.handle('local-assets:root', () => localAssetsRoot());
  ipcMain.handle('local-assets:list', () => listLocalAssetFolders());
  ipcMain.handle('local-assets:manifest', (_event, folder: string) => readLocalAssetManifest(folder));
  ipcMain.handle('local-assets:file', (_event, folder: string, name: string) => readLocalAssetFile(folder, name));
  ipcMain.handle('local-assets:save', (event, payload: SaveLocalAssetsPayload) =>
    saveLocalAssets(payload, (done, total) => {
      if (!event.sender.isDestroyed()) event.sender.send('local-assets:progress', { done, total });
    }),
  );
  ipcMain.handle('local-assets:delete', (_event, folder: string) => deleteLocalAssetFolder(folder));
  ipcMain.handle('local-assets:open', (_event, folder?: string | null) => openLocalAssetFolder(folder));

  ipcMain.handle('save-file', async (_event, payload: { fileName: string; dataUrl: string }) =>
    saveDownloadFile(payload.fileName, payload.dataUrl),
  );

  ipcMain.handle('window:toggle-fullscreen', () => {
    if (!mainWindow) {
      return false;
    }
    const next = !mainWindow.isFullScreen();
    mainWindow.setFullScreen(next);
    return next;
  });

  ipcMain.handle('window:is-fullscreen', () => mainWindow?.isFullScreen() ?? false);

  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(permission === 'media');
  });
  setupAdminAccess();
  createWindow();
  // The Ubuntu launcher sets BOOTH_OPEN_ADMIN=1 so a production run opens the admin window too.
  if (process.env.NODE_ENV === 'development' || process.env.BOOTH_OPEN_ADMIN === '1') {
    createAdminWindow();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  }
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  remoteServer?.stop();
  mjpegServer.stop();
  printQueue?.dispose();
  if (cameraService) {
    cameraService.dispose();
    cameraService = null;
  }
});
