import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  nativeImage,
  net,
  Notification,
  protocol,
  shell,
  Tray,
  type IpcMainInvokeEvent,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DesktopUserDataStore } from './desktopStore';
import {
  APP_ORIGIN,
  APP_SCHEME,
  isAllowedExternalUrl,
  isTrustedAppUrl,
  resolveAppDistFilePath,
  sanitizeDesktopNotificationInput,
  sanitizeRouteTarget,
  sanitizeTimerControlAction,
  sanitizeTimerSyncSnapshot,
  type DesktopRouteTarget,
} from './validation';

const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PRELOAD_PATH = path.join(__dirname, 'preload.cjs');

const RAW_DEV_URL = process.env.ELECTRON_START_URL?.trim();
const DEV_URL =
  RAW_DEV_URL && /^http:\/\/(127\.0\.0\.1|localhost):3000\/?$/i.test(RAW_DEV_URL)
    ? RAW_DEV_URL.replace(/\/$/, '')
    : undefined;

let mainWindow: BrowserWindow | null = null;
let detachedTimerWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let userDataStore: DesktopUserDataStore | null = null;

// Privileged standard custom protocol so IndexedDB & LocalStorage share one stable origin
protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

function resolveDesktopIconPath(): string | undefined {
  const candidates = [
    path.join(ROOT_DIR, 'desktop-assets', 'icon.png'),
    path.join(ROOT_DIR, 'public', 'pwa-512x512.png'),
    path.join(ROOT_DIR, 'public', 'pwa-192x192.png'),
    path.join(DIST_DIR, 'pwa-192x192.png'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

function getAppUrl(hash = ''): string {
  const base = DEV_URL || `${APP_ORIGIN}/`;
  if (!hash) return base;
  return hash.startsWith('#') ? `${base}${hash}` : `${base}#${hash}`;
}

function assertTrustedSender(event: IpcMainInvokeEvent): void {
  const senderUrl = event.senderFrame?.url || '';
  if (!isTrustedAppUrl(senderUrl, DEV_URL)) {
    throw new Error('Blocked untrusted IPC sender');
  }
}

function attachNavigationSecurityGuards(win: BrowserWindow): void {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternalUrl(url) && !isTrustedAppUrl(url, DEV_URL)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (isTrustedAppUrl(url, DEV_URL)) return;
    event.preventDefault();
    if (isAllowedExternalUrl(url)) {
      void shell.openExternal(url);
    }
  });
}

function showAndFocusMainWindow(routeTarget?: DesktopRouteTarget): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow();
  }
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();
  if (routeTarget) {
    const sendNav = () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('desktop:navigate', routeTarget);
      }
    };
    if (mainWindow.webContents.isLoading()) {
      mainWindow.webContents.once('did-finish-load', sendNav);
    } else {
      sendNav();
    }
  }
}

function notifyMainDetachedWindowState(isOpen: boolean): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('desktop:detached-window-state', isOpen);
  }
}

function destroyTrayIfPresent(): void {
  if (tray) {
    tray.destroy();
    tray = null;
  }
}

function ensureTray(): void {
  if (tray || !userDataStore?.getPreferences().trayEnabled) return;
  const iconPath = resolveDesktopIconPath();
  const trayImg = iconPath
    ? nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 })
    : nativeImage.createEmpty();

  tray = new Tray(trayImg);
  tray.setToolTip('Day Flow');

  const menu = Menu.buildFromTemplate([
    {
      label: 'Open Day Flow',
      click: () => showAndFocusMainWindow(),
    },
    {
      label: 'Open Floating Timer',
      click: () => createOrFocusDetachedTimerWindow(),
    },
    { type: 'separator' },
    {
      label: 'Quit Day Flow',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(menu);
  tray.on('double-click', () => showAndFocusMainWindow());
}

function createMainWindow(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    showAndFocusMainWindow();
    return;
  }

  const prefs = userDataStore!.getPreferences();
  const iconPath = resolveDesktopIconPath();

  mainWindow = new BrowserWindow({
    title: 'Day Flow',
    width: prefs.mainBounds?.width ?? 1240,
    height: prefs.mainBounds?.height ?? 820,
    ...(typeof prefs.mainBounds?.x === 'number' && typeof prefs.mainBounds?.y === 'number'
      ? { x: prefs.mainBounds.x, y: prefs.mainBounds.y }
      : {}),
    minWidth: 820,
    minHeight: 580,
    show: false,
    backgroundColor: '#09090b',
    autoHideMenuBar: true,
    ...(iconPath ? { icon: iconPath } : {}),
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  attachNavigationSecurityGuards(mainWindow);

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('close', (event) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      userDataStore?.updatePreferences({ mainBounds: mainWindow.getBounds() });
    }
    const trayOn = Boolean(userDataStore?.getPreferences().trayEnabled);
    if (!isQuitting && trayOn) {
      event.preventDefault();
      ensureTray();
      mainWindow?.hide();
      return;
    }

    isQuitting = true;
    if (detachedTimerWindow && !detachedTimerWindow.isDestroyed()) {
      detachedTimerWindow.close();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  void mainWindow.loadURL(getAppUrl());
}

function createOrFocusDetachedTimerWindow(): void {
  if (detachedTimerWindow && !detachedTimerWindow.isDestroyed()) {
    if (detachedTimerWindow.isMinimized()) {
      detachedTimerWindow.restore();
    }
    detachedTimerWindow.setAlwaysOnTop(true, 'floating');
    detachedTimerWindow.show();
    detachedTimerWindow.focus();
    const latest = userDataStore?.getTimerSnapshot();
    if (latest) {
      detachedTimerWindow.webContents.send('desktop:timer-snapshot', latest);
    }
    notifyMainDetachedWindowState(true);
    return;
  }

  const prefs = userDataStore!.getPreferences();
  const iconPath = resolveDesktopIconPath();

  detachedTimerWindow = new BrowserWindow({
    title: 'Day Flow · Floating Timer',
    width: prefs.timerBounds?.width ?? 316,
    height: prefs.timerBounds?.height ?? 190,
    ...(typeof prefs.timerBounds?.x === 'number' && typeof prefs.timerBounds?.y === 'number'
      ? { x: prefs.timerBounds.x, y: prefs.timerBounds.y }
      : {}),
    minWidth: 270,
    minHeight: 164,
    maxWidth: 520,
    maxHeight: 340,
    alwaysOnTop: true,
    resizable: true,
    minimizable: true,
    maximizable: false,
    fullscreenable: false,
    autoHideMenuBar: true,
    backgroundColor: '#090b0f',
    ...(iconPath ? { icon: iconPath } : {}),
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  detachedTimerWindow.setAlwaysOnTop(true, 'floating');
  attachNavigationSecurityGuards(detachedTimerWindow);

  detachedTimerWindow.webContents.once('did-finish-load', () => {
    const latest = userDataStore?.getTimerSnapshot();
    if (latest && detachedTimerWindow && !detachedTimerWindow.isDestroyed()) {
      detachedTimerWindow.webContents.send('desktop:timer-snapshot', latest);
    }
  });

  detachedTimerWindow.on('close', () => {
    if (detachedTimerWindow && !detachedTimerWindow.isDestroyed()) {
      userDataStore?.updatePreferences({ timerBounds: detachedTimerWindow.getBounds() });
    }
  });

  detachedTimerWindow.on('closed', () => {
    detachedTimerWindow = null;
    notifyMainDetachedWindowState(false);
  });

  notifyMainDetachedWindowState(true);
  void detachedTimerWindow.loadURL(getAppUrl('#desktop-timer'));
}

function registerIpcHandlers(): void {
  ipcMain.handle('desktop:get-preferences', (event) => {
    assertTrustedSender(event);
    return userDataStore!.getPreferences();
  });

  ipcMain.handle('desktop:update-preferences', (event, rawPatch) => {
    assertTrustedSender(event);
    const updated = userDataStore!.updatePreferences(rawPatch);
    if (updated.trayEnabled) {
      ensureTray();
    } else {
      destroyTrayIfPresent();
    }
    return updated;
  });

  ipcMain.handle('desktop:notify', (event, rawPayload) => {
    assertTrustedSender(event);
    const payload = sanitizeDesktopNotificationInput(rawPayload);
    if (!payload) {
      return { dispatched: false, reason: 'Invalid notification payload.' };
    }
    if (!Notification.isSupported()) {
      return { dispatched: false, reason: 'Native notifications are unsupported on this OS.' };
    }

    const iconPath = resolveDesktopIconPath();
    const notif = new Notification({
      title: payload.title,
      body: payload.body,
      ...(iconPath ? { icon: nativeImage.createFromPath(iconPath) } : {}),
      silent: false,
    });

    notif.on('click', () => {
      showAndFocusMainWindow(payload.routeTarget);
    });

    notif.show();
    return { dispatched: true };
  });

  ipcMain.handle('desktop:open-detached-timer', (event, rawSnapshot) => {
    assertTrustedSender(event);
    if (rawSnapshot) {
      userDataStore!.saveTimerSnapshot(rawSnapshot);
    }
    createOrFocusDetachedTimerWindow();
    return true;
  });

  ipcMain.handle('desktop:close-detached-timer', (event) => {
    assertTrustedSender(event);
    if (detachedTimerWindow && !detachedTimerWindow.isDestroyed()) {
      detachedTimerWindow.close();
    }
    return true;
  });

  ipcMain.handle('desktop:is-detached-timer-open', (event) => {
    assertTrustedSender(event);
    return Boolean(detachedTimerWindow && !detachedTimerWindow.isDestroyed());
  });

  ipcMain.handle('desktop:sync-timer-snapshot', (event, rawSnapshot) => {
    assertTrustedSender(event);
    const clean = userDataStore!.saveTimerSnapshot(rawSnapshot);
    if (!clean) return false;
    if (detachedTimerWindow && !detachedTimerWindow.isDestroyed()) {
      detachedTimerWindow.webContents.send('desktop:timer-snapshot', clean);
    }
    return true;
  });

  ipcMain.handle('desktop:get-persisted-timer-snapshot', (event) => {
    assertTrustedSender(event);
    return userDataStore!.getTimerSnapshot();
  });

  ipcMain.handle('desktop:timer-control', (event, rawAction) => {
    assertTrustedSender(event);
    const action = sanitizeTimerControlAction(rawAction);
    if (!action) return false;
    if (action === 'focus_main') {
      showAndFocusMainWindow({ tab: 'clock' });
      return true;
    }
    if (!mainWindow || mainWindow.isDestroyed()) {
      createMainWindow();
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      const dispatchControl = () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('desktop:timer-control', action);
        }
      };
      if (mainWindow.webContents.isLoading()) {
        mainWindow.webContents.once('did-finish-load', dispatchControl);
      } else {
        dispatchControl();
      }
    }
    return true;
  });

  ipcMain.handle('desktop:focus-main', (event, rawTarget) => {
    assertTrustedSender(event);
    showAndFocusMainWindow(sanitizeRouteTarget(rawTarget));
    return true;
  });

  ipcMain.handle('desktop:open-external', (event, rawUrl) => {
    assertTrustedSender(event);
    if (!isAllowedExternalUrl(rawUrl)) {
      return false;
    }
    void shell.openExternal(String(rawUrl));
    return true;
  });
}

const legacyUserDataDir = path.join(app.getPath('appData'), 'Personal Time Tracker');
const dayFlowUserDataDir = path.join(app.getPath('appData'), 'Day Flow');
if (fs.existsSync(legacyUserDataDir) && !fs.existsSync(dayFlowUserDataDir)) {
  app.setPath('userData', legacyUserDataDir);
} else {
  app.setPath('userData', dayFlowUserDataDir);
}

const singleInstanceLock = app.requestSingleInstanceLock();
if (!singleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showAndFocusMainWindow();
  });

  app.whenReady().then(() => {
    app.setName('Day Flow');
    if (process.platform === 'win32') {
      app.setAppUserModelId('com.personaltimetracker.desktop');
    }

    userDataStore = new DesktopUserDataStore(app.getPath('userData'));

    protocol.handle(APP_SCHEME, (request) => {
      const resolvedPath = resolveAppDistFilePath(DIST_DIR, request.url);
      if (!resolvedPath) {
        return new Response('Not Found', { status: 404 });
      }
      return net.fetch(pathToFileURL(resolvedPath).toString());
    });

    registerIpcHandlers();
    createMainWindow();

    if (userDataStore.getPreferences().trayEnabled) {
      ensureTray();
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      } else {
        showAndFocusMainWindow();
      }
    });
  });

  app.on('before-quit', () => {
    isQuitting = true;
    destroyTrayIfPresent();
    if (detachedTimerWindow && !detachedTimerWindow.isDestroyed()) {
      detachedTimerWindow.destroy();
      detachedTimerWindow = null;
    }
  });

  app.on('window-all-closed', () => {
    const trayOn = Boolean(userDataStore?.getPreferences().trayEnabled);
    if (!trayOn || isQuitting) {
      app.quit();
    }
  });
}
