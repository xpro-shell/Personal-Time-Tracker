import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type {
  DesktopNotifyPayload,
  DesktopPreferences,
  DesktopRouteTarget,
  DesktopTimerControlAction,
  DesktopTimerSyncSnapshot,
} from './validation';

const electronDesktopApi = {
  isElectron: true as const,
  platform: process.platform,

  getPreferences: (): Promise<DesktopPreferences> =>
    ipcRenderer.invoke('desktop:get-preferences'),

  updatePreferences: (patch: Partial<DesktopPreferences>): Promise<DesktopPreferences> =>
    ipcRenderer.invoke('desktop:update-preferences', patch),

  notify: (payload: DesktopNotifyPayload): Promise<{ dispatched: boolean; reason?: string }> =>
    ipcRenderer.invoke('desktop:notify', payload),

  openDetachedTimer: (snapshot?: DesktopTimerSyncSnapshot): Promise<boolean> =>
    ipcRenderer.invoke('desktop:open-detached-timer', snapshot),

  closeDetachedTimer: (): Promise<boolean> =>
    ipcRenderer.invoke('desktop:close-detached-timer'),

  isDetachedTimerOpen: (): Promise<boolean> =>
    ipcRenderer.invoke('desktop:is-detached-timer-open'),

  syncTimerSnapshot: (snapshot: DesktopTimerSyncSnapshot): Promise<boolean> =>
    ipcRenderer.invoke('desktop:sync-timer-snapshot', snapshot),

  getPersistedTimerSnapshot: (): Promise<DesktopTimerSyncSnapshot | null> =>
    ipcRenderer.invoke('desktop:get-persisted-timer-snapshot'),

  sendTimerControl: (action: DesktopTimerControlAction): Promise<boolean> =>
    ipcRenderer.invoke('desktop:timer-control', action),

  focusMainWindow: (routeTarget?: DesktopRouteTarget): Promise<boolean> =>
    ipcRenderer.invoke('desktop:focus-main', routeTarget),

  openExternalUrl: (url: string): Promise<boolean> =>
    ipcRenderer.invoke('desktop:open-external', url),

  onNavigate: (listener: (target: DesktopRouteTarget) => void): (() => void) => {
    const handler = (_event: IpcRendererEvent, target: DesktopRouteTarget) => listener(target);
    ipcRenderer.on('desktop:navigate', handler);
    return () => ipcRenderer.removeListener('desktop:navigate', handler);
  },

  onTimerSnapshot: (listener: (snapshot: DesktopTimerSyncSnapshot) => void): (() => void) => {
    const handler = (_event: IpcRendererEvent, snapshot: DesktopTimerSyncSnapshot) =>
      listener(snapshot);
    ipcRenderer.on('desktop:timer-snapshot', handler);
    return () => ipcRenderer.removeListener('desktop:timer-snapshot', handler);
  },

  onTimerControl: (listener: (action: DesktopTimerControlAction) => void): (() => void) => {
    const handler = (_event: IpcRendererEvent, action: DesktopTimerControlAction) =>
      listener(action);
    ipcRenderer.on('desktop:timer-control', handler);
    return () => ipcRenderer.removeListener('desktop:timer-control', handler);
  },

  onDetachedWindowState: (listener: (isOpen: boolean) => void): (() => void) => {
    const handler = (_event: IpcRendererEvent, isOpen: boolean) => listener(Boolean(isOpen));
    ipcRenderer.on('desktop:detached-window-state', handler);
    return () => ipcRenderer.removeListener('desktop:detached-window-state', handler);
  },
};

contextBridge.exposeInMainWorld('electronDesktop', electronDesktopApi);
