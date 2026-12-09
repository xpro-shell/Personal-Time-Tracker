import fs from 'node:fs';
import path from 'node:path';

export const APP_SCHEME = 'app';
export const APP_HOST = 'time-tracker';
export const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`;

export type DesktopThemeId =
  | 'emerald'
  | 'violet'
  | 'cyan'
  | 'rose'
  | 'solar'
  | 'royal'
  | 'cosmic'
  | 'amoled'
  | 'pearl';

const VALID_THEMES = new Set<DesktopThemeId>([
  'emerald',
  'violet',
  'cyan',
  'rose',
  'solar',
  'royal',
  'cosmic',
  'amoled',
  'pearl',
]);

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

export type DesktopNotifyKind =
  | 'study_motivation'
  | 'break_return'
  | 'timetable_period'
  | 'idle_desk'
  | 'clock_timer'
  | 'clock_alarm'
  | 'game_interval'
  | 'spaced_review'
  | 'hansei_reflection';

const VALID_NOTIFY_KINDS = new Set<DesktopNotifyKind>([
  'study_motivation',
  'break_return',
  'timetable_period',
  'idle_desk',
  'clock_timer',
  'clock_alarm',
  'game_interval',
  'spaced_review',
  'hansei_reflection',
]);

export type DesktopRouteTarget =
  | { tab: 'desk'; sectionId?: string }
  | { tab: 'timetable' }
  | { tab: 'clock'; toolTab?: 'timer' | 'stopwatch' | 'alarms' };

export interface DesktopNotifyPayload {
  id: string;
  title: string;
  body: string;
  kind: DesktopNotifyKind;
  routeTarget?: DesktopRouteTarget;
}

export interface DesktopTimerSyncSnapshot {
  updatedAtMs: number;
  activeTab: 'timer' | 'stopwatch' | 'alarms';
  timeZone?: string;
  studioTheme?: DesktopThemeId;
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

export const DEFAULT_DESKTOP_PREFERENCES: DesktopPreferences = {
  trayEnabled: false,
  aiServerUrl: '',
};

export function isAllowedExternalUrl(rawUrl: unknown): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isTrustedAppUrl(rawUrl: string, devOrigin?: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === `${APP_SCHEME}:` && parsed.hostname.toLowerCase() === APP_HOST) {
      return true;
    }
    if (devOrigin) {
      const dev = new URL(devOrigin);
      if (parsed.origin === dev.origin) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function sanitizeAiServerUrl(
  rawUrl: unknown
): { ok: true; url: string } | { ok: false; error: string } {
  if (rawUrl === undefined || rawUrl === null || rawUrl === '') {
    return { ok: true, url: '' };
  }
  if (typeof rawUrl !== 'string') {
    return { ok: false, error: 'Server URL must be text.' };
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: true, url: '' };
  }
  if (trimmed.length > 512) {
    return { ok: false, error: 'Server URL is too long.' };
  }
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
      return { ok: false, error: 'Link-local metadata addresses are not allowed.' };
    }
    const cleanPath = u.pathname.replace(/\/+$/, '');
    return { ok: true, url: `${u.origin}${cleanPath}` };
  } catch {
    return { ok: false, error: 'Enter a valid https:// server URL or leave blank for offline mode.' };
  }
}

export function sanitizeWindowBounds(
  raw: unknown,
  minWidth: number,
  minHeight: number,
  maxWidth: number,
  maxHeight: number
): DesktopWindowBounds | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const width = typeof obj.width === 'number' && Number.isFinite(obj.width)
    ? Math.max(minWidth, Math.min(maxWidth, Math.round(obj.width)))
    : undefined;
  const height = typeof obj.height === 'number' && Number.isFinite(obj.height)
    ? Math.max(minHeight, Math.min(maxHeight, Math.round(obj.height)))
    : undefined;
  if (!width || !height) return undefined;

  const bounds: DesktopWindowBounds = { width, height };
  if (typeof obj.x === 'number' && Number.isFinite(obj.x) && obj.x >= -4000 && obj.x <= 12000) {
    bounds.x = Math.round(obj.x);
  }
  if (typeof obj.y === 'number' && Number.isFinite(obj.y) && obj.y >= -4000 && obj.y <= 12000) {
    bounds.y = Math.round(obj.y);
  }
  return bounds;
}

export function sanitizeDesktopPreferences(raw: unknown): DesktopPreferences {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_DESKTOP_PREFERENCES };
  }
  const obj = raw as Record<string, unknown>;
  const urlRes = sanitizeAiServerUrl(obj.aiServerUrl);
  const mainBounds = sanitizeWindowBounds(obj.mainBounds, 800, 560, 4096, 2400);
  const timerBounds = sanitizeWindowBounds(obj.timerBounds, 260, 150, 720, 480);

  return {
    trayEnabled: Boolean(obj.trayEnabled),
    aiServerUrl: urlRes.ok ? urlRes.url : '',
    ...(mainBounds ? { mainBounds } : {}),
    ...(timerBounds ? { timerBounds } : {}),
  };
}

export function mergeDesktopPreferences(
  current: DesktopPreferences,
  patch: unknown
): DesktopPreferences {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return current;
  }
  const obj = patch as Record<string, unknown>;
  const next: DesktopPreferences = { ...current };

  if (typeof obj.trayEnabled === 'boolean') {
    next.trayEnabled = obj.trayEnabled;
  }
  if ('aiServerUrl' in obj) {
    const urlRes = sanitizeAiServerUrl(obj.aiServerUrl);
    if (urlRes.ok) {
      next.aiServerUrl = urlRes.url;
    }
  }
  if ('mainBounds' in obj) {
    const mb = sanitizeWindowBounds(obj.mainBounds, 800, 560, 4096, 2400);
    if (mb) next.mainBounds = mb;
  }
  if ('timerBounds' in obj) {
    const tb = sanitizeWindowBounds(obj.timerBounds, 260, 150, 720, 480);
    if (tb) next.timerBounds = tb;
  }
  return next;
}

function cleanSingleLineText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeRouteTarget(raw: unknown): DesktopRouteTarget | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  if (obj.tab === 'timetable') return { tab: 'timetable' };
  if (obj.tab === 'clock') {
    const toolTab =
      obj.toolTab === 'timer' || obj.toolTab === 'stopwatch' || obj.toolTab === 'alarms'
        ? obj.toolTab
        : undefined;
    return toolTab ? { tab: 'clock', toolTab } : { tab: 'clock' };
  }
  if (obj.tab === 'desk') {
    const sectionId =
      typeof obj.sectionId === 'string' && /^[a-z0-9_-]{1,40}$/i.test(obj.sectionId)
        ? obj.sectionId
        : undefined;
    return sectionId ? { tab: 'desk', sectionId } : { tab: 'desk' };
  }
  return undefined;
}

export function sanitizeDesktopNotificationInput(raw: unknown): DesktopNotifyPayload | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const id = cleanSingleLineText(obj.id, 80) || `notif_${Date.now()}`;
  const title = cleanSingleLineText(obj.title, 80);
  const body = cleanSingleLineText(obj.body, 160);
  if (!title) return null;

  const kind: DesktopNotifyKind = VALID_NOTIFY_KINDS.has(obj.kind as DesktopNotifyKind)
    ? (obj.kind as DesktopNotifyKind)
    : 'study_motivation';

  const routeTarget = sanitizeRouteTarget(obj.routeTarget);
  return {
    id,
    title,
    body,
    kind,
    ...(routeTarget ? { routeTarget } : {}),
  };
}

export function sanitizeTimerSyncSnapshot(raw: unknown): DesktopTimerSyncSnapshot | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const cdRaw = obj.countdown;
  const swRaw = obj.stopwatch;
  if (!cdRaw || typeof cdRaw !== 'object' || !swRaw || typeof swRaw !== 'object') return null;

  const cd = cdRaw as Record<string, unknown>;
  const sw = swRaw as Record<string, unknown>;

  const activeTab: 'timer' | 'stopwatch' | 'alarms' =
    obj.activeTab === 'stopwatch' || obj.activeTab === 'alarms' ? obj.activeTab : 'timer';

  const updatedAtMs =
    typeof obj.updatedAtMs === 'number' && Number.isFinite(obj.updatedAtMs)
      ? Math.max(0, Math.round(obj.updatedAtMs))
      : Date.now();

  const durationMs =
    typeof cd.durationMs === 'number' && Number.isFinite(cd.durationMs)
      ? Math.max(1000, Math.min(24 * 3600 * 1000, Math.round(cd.durationMs)))
      : 25 * 60 * 1000;

  const countdownStatus: DesktopTimerSyncSnapshot['countdown']['status'] =
    cd.status === 'running' || cd.status === 'paused' || cd.status === 'completed'
      ? cd.status
      : 'idle';

  const stopwatchStatus: DesktopTimerSyncSnapshot['stopwatch']['status'] =
    sw.status === 'running' || sw.status === 'paused' ? sw.status : 'idle';

  const timeZone =
    typeof obj.timeZone === 'string' && obj.timeZone.trim().length > 0
      ? cleanSingleLineText(obj.timeZone, 64)
      : undefined;

  const studioTheme = VALID_THEMES.has(obj.studioTheme as DesktopThemeId)
    ? (obj.studioTheme as DesktopThemeId)
    : 'emerald';

  return {
    updatedAtMs,
    activeTab,
    ...(timeZone ? { timeZone } : {}),
    studioTheme,
    countdown: {
      status: countdownStatus,
      durationMs,
      targetEndMs:
        typeof cd.targetEndMs === 'number' && Number.isFinite(cd.targetEndMs)
          ? Math.round(cd.targetEndMs)
          : null,
      remainingPausedMs:
        typeof cd.remainingPausedMs === 'number' && Number.isFinite(cd.remainingPausedMs)
          ? Math.max(0, Math.round(cd.remainingPausedMs))
          : durationMs,
      label: cleanSingleLineText(cd.label, 40) || 'Focus Countdown',
      completedAtMs:
        typeof cd.completedAtMs === 'number' && Number.isFinite(cd.completedAtMs)
          ? Math.round(cd.completedAtMs)
          : null,
    },
    stopwatch: {
      status: stopwatchStatus,
      startedAtMs:
        typeof sw.startedAtMs === 'number' && Number.isFinite(sw.startedAtMs)
          ? Math.round(sw.startedAtMs)
          : null,
      accumulatedMs:
        typeof sw.accumulatedMs === 'number' && Number.isFinite(sw.accumulatedMs)
          ? Math.max(0, Math.round(sw.accumulatedMs))
          : 0,
      laps: Array.isArray(sw.laps)
        ? sw.laps
            .filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0)
            .slice(0, 20)
        : [],
    },
  };
}

export function sanitizeTimerControlAction(raw: unknown): DesktopTimerControlAction | null {
  if (
    raw === 'toggle_countdown' ||
    raw === 'stop_countdown' ||
    raw === 'toggle_stopwatch' ||
    raw === 'stop_stopwatch' ||
    raw === 'focus_main'
  ) {
    return raw;
  }
  return null;
}

export function resolveAppDistFilePath(distDir: string, requestUrl: string): string | null {
  try {
    const parsed = new URL(requestUrl);
    if (parsed.protocol !== `${APP_SCHEME}:` || parsed.hostname !== APP_HOST) {
      return null;
    }

    let decodedPath: string;
    try {
      decodedPath = decodeURIComponent(parsed.pathname);
    } catch {
      return null;
    }

    if (decodedPath.includes('\0')) return null;

    const normalizedSegments = decodedPath.split('/').filter(Boolean);
    if (normalizedSegments.some((seg) => seg === '..' || seg === '.')) {
      return null;
    }

    const baseDist = path.resolve(distDir);
    const relPath = normalizedSegments.length === 0 ? 'index.html' : normalizedSegments.join(path.sep);
    const candidate = path.resolve(baseDist, relPath);

    if (candidate !== baseDist && !candidate.startsWith(baseDist + path.sep)) {
      return null;
    }

    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }

    // Fallback cleanly to SPA shell for extensionless client routes
    if (!path.extname(relPath)) {
      const indexFile = path.join(baseDist, 'index.html');
      if (fs.existsSync(indexFile)) {
        return indexFile;
      }
    }

    return null;
  } catch {
    return null;
  }
}
