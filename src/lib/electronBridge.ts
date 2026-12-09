import type { StudioThemeId } from '../types/tracker';

export interface DesktopWindowBounds {
  x?: number;
  y?: number;
  width: number;
  height: number;
}

export interface DesktopPreferences {
  trayEnabled: boolean;
  aiServerUrl: string;
  mainBounds?: DesktopWindowBounds;
  timerBounds?: DesktopWindowBounds;
}

export interface DesktopTimerSyncSnapshot {
  updatedAtMs: number;
  activeTab: 'timer' | 'stopwatch' | 'alarms';
  timeZone?: string;
  studioTheme?: StudioThemeId;
  countdown: {
    status: 'idle' | 'running' | 'paused' | 'completed';
    durationMs: number;
    targetEndMs: number | null;
    remainingPausedMs: number;
    label: string;
    completedAtMs?: number | null;
  };
  stopwatch: {
    status: 'idle' | 'running' | 'paused';
    startedAtMs: number | null;
    accumulatedMs: number;
    laps: number[];
  };
}

export type DesktopTimerControlAction =
  | 'toggle_countdown'
  | 'stop_countdown'
  | 'toggle_stopwatch'
  | 'stop_stopwatch'
  | 'focus_main';

export interface ElectronDesktopBridge {
  isElectron: true;
  platform: string;
  getPreferences: () => Promise<DesktopPreferences>;
  updatePreferences: (patch: Partial<DesktopPreferences>) => Promise<DesktopPreferences>;
  notify: (payload: {
    id: string;
    title: string;
    body: string;
    kind:
      | 'study_motivation'
      | 'break_return'
      | 'timetable_period'
      | 'idle_desk'
      | 'clock_timer'
      | 'clock_alarm'
      | 'game_interval'
      | 'spaced_review'
      | 'hansei_reflection';
    routeTarget?:
      | { tab: 'desk'; sectionId?: string }
      | { tab: 'timetable' }
      | { tab: 'clock'; toolTab?: 'timer' | 'stopwatch' | 'alarms' };
  }) => Promise<{ dispatched: boolean; reason?: string }>;
  openDetachedTimer: (snapshot?: DesktopTimerSyncSnapshot) => Promise<boolean>;
  closeDetachedTimer: () => Promise<boolean>;
  isDetachedTimerOpen: () => Promise<boolean>;
  syncTimerSnapshot: (snapshot: DesktopTimerSyncSnapshot) => Promise<boolean>;
  getPersistedTimerSnapshot: () => Promise<DesktopTimerSyncSnapshot | null>;
  sendTimerControl: (action: DesktopTimerControlAction) => Promise<boolean>;
  focusMainWindow: (routeTarget?: {
    tab: 'desk' | 'timetable' | 'clock';
    sectionId?: string;
    toolTab?: 'timer' | 'stopwatch' | 'alarms';
  }) => Promise<boolean>;
  openExternalUrl: (url: string) => Promise<boolean>;
  onNavigate: (
    listener: (target: {
      tab: 'desk' | 'timetable' | 'clock';
      sectionId?: string;
      toolTab?: 'timer' | 'stopwatch' | 'alarms';
    }) => void
  ) => () => void;
  onTimerSnapshot: (listener: (snapshot: DesktopTimerSyncSnapshot) => void) => () => void;
  onTimerControl: (listener: (action: DesktopTimerControlAction) => void) => () => void;
  onDetachedWindowState: (listener: (isOpen: boolean) => void) => () => void;
}

export function getElectronDesktop(): ElectronDesktopBridge | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as unknown as { electronDesktop?: ElectronDesktopBridge })
    .electronDesktop;
  if (candidate && candidate.isElectron === true) {
    return candidate;
  }
  return null;
}

export function isElectronRuntime(): boolean {
  return getElectronDesktop() !== null;
}

export function validateOptionalAiServerUrl(
  rawUrl: string
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { ok: true, url: '' };
  if (trimmed.length > 512) return { ok: false, error: 'Server URL is too long.' };
  try {
    const u = new URL(trimmed);
    if (u.username || u.password) {
      return { ok: false, error: 'Credentials are not allowed inside the server URL.' };
    }
    const host = u.hostname.toLowerCase();
    const isLocalHost = host === 'localhost' || host === '127.0.0.1';
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && isLocalHost)) {
      return {
        ok: false,
        error: 'Use https:// for remote servers (http:// is allowed only for localhost).',
      };
    }
    if (host.startsWith('169.254.') || host.startsWith('fe80:')) {
      return { ok: false, error: 'Link-local addresses are not allowed.' };
    }
    const cleanPath = u.pathname.replace(/\/+$/, '');
    return { ok: true, url: `${u.origin}${cleanPath}` };
  } catch {
    return {
      ok: false,
      error: 'Enter a valid https:// server URL or leave blank for offline mode.',
    };
  }
}

export function resolveAiServerEndpoints(options: {
  isElectron: boolean;
  originProtocol?: string;
  configuredServerUrl?: string;
}): {
  enabled: boolean;
  statusUrl: string | null;
  chatUrl: string | null;
} {
  const validated = validateOptionalAiServerUrl(options.configuredServerUrl || '');
  if (validated.ok && validated.url) {
    return {
      enabled: true,
      statusUrl: `${validated.url}/api/growth-status`,
      chatUrl: `${validated.url}/api/growth-chat`,
    };
  }

  // Standard web runtime or Electron dev mode attached to local Express server
  if (!options.isElectron || options.originProtocol === 'http:' || options.originProtocol === 'https:') {
    return {
      enabled: true,
      statusUrl: '/api/growth-status',
      chatUrl: '/api/growth-chat',
    };
  }

  // Packaged Electron offline build with no hosted URL configured: never hit app://api/*
  return {
    enabled: false,
    statusUrl: null,
    chatUrl: null,
  };
}
