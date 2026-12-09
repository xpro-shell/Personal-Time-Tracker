import { getElectronDesktop } from './electronBridge';
import { formatLocalYMD, isValidYmd } from './sessionRollover';
import { parseHHMMToMinutes } from './timetableAndWorkspace';

export const APP_NOTIFICATION_TITLE = 'Personal Time Tracker';
export const APP_NOTIFICATION_ICON = '/pwa-192x192.png';

export type NotificationRouteTarget =
  | { tab: 'desk'; sectionId?: string }
  | { tab: 'timetable' }
  | { tab: 'clock'; toolTab?: 'timer' | 'stopwatch' | 'alarms' };

export interface TimePartsInZone {
  ymd: string;
  hhmm: string;
  minutesOfDay: number;
  hours: number;
  minutes: number;
  seconds: number;
  dayOfWeek: number; // 0=Sun..6=Sat
  timeZone: string;
}

export interface DesktopNotificationSupport {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  inSecureContext: boolean;
  inIframe: boolean;
  setupHelp: string;
}

export interface DispatchNotificationInput {
  id: string;
  dedupKey: string;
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
  periodId?: string;
  routeTarget?: NotificationRouteTarget;
  cooldownMs?: number;
  renotify?: boolean;
  onNavigate?: (target: NotificationRouteTarget) => void;
}

export interface DispatchNotificationResult {
  status: 'dispatched' | 'deduped' | 'unavailable';
  reason?: string;
}

export interface PopOutReminderPayload {
  id: string;
  kind: DispatchNotificationInput['kind'];
  title: string;
  message: string;
  actionLabel?: string;
  routeTarget?: NotificationRouteTarget;
}

export function isEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

const WEEKDAY_TO_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export const COMMON_TIME_ZONES: Array<{ id: string; label: string }> = [
  { id: '', label: 'System Default (Auto)' },
  { id: 'UTC', label: 'UTC (Coordinated Universal Time)' },
  { id: 'America/Los_Angeles', label: 'America / Los Angeles (PT)' },
  { id: 'America/Denver', label: 'America / Denver (MT)' },
  { id: 'America/Chicago', label: 'America / Chicago (CT)' },
  { id: 'America/New_York', label: 'America / New York (ET)' },
  { id: 'Europe/London', label: 'Europe / London (GMT/BST)' },
  { id: 'Europe/Berlin', label: 'Europe / Berlin (CET)' },
  { id: 'Asia/Dubai', label: 'Asia / Dubai (GST)' },
  { id: 'Asia/Kolkata', label: 'Asia / Kolkata (IST)' },
  { id: 'Asia/Singapore', label: 'Asia / Singapore (SGT)' },
  { id: 'Asia/Tokyo', label: 'Asia / Tokyo (JST)' },
  { id: 'Australia/Sydney', label: 'Australia / Sydney (AEST)' },
];

export function getDeviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function isValidTimeZone(tz: string): boolean {
  if (!tz || typeof tz !== 'string') return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz.trim() });
    return true;
  } catch {
    return false;
  }
}

export function resolveEffectiveTimeZone(preferredTz?: string | null): string {
  const trimmed = typeof preferredTz === 'string' ? preferredTz.trim() : '';
  if (trimmed && isValidTimeZone(trimmed)) {
    return trimmed;
  }
  return getDeviceTimeZone();
}

export function getTimePartsInZone(nowMs: number, preferredTz?: string | null): TimePartsInZone {
  const tz = resolveEffectiveTimeZone(preferredTz);
  const date = new Date(nowMs);
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
      weekday: 'short',
    });
    const parts = fmt.formatToParts(date);
    const map: Record<string, string> = {};
    for (const p of parts) {
      if (p.type !== 'literal') {
        map[p.type] = p.value;
      }
    }
    const year = map.year || String(date.getFullYear());
    const month = map.month || String(date.getMonth() + 1).padStart(2, '0');
    const day = map.day || String(date.getDate()).padStart(2, '0');
    const hours = Math.min(23, Math.max(0, parseInt(map.hour || '0', 10) || 0));
    const minutes = Math.min(59, Math.max(0, parseInt(map.minute || '0', 10) || 0));
    const seconds = Math.min(59, Math.max(0, parseInt(map.second || '0', 10) || 0));
    const ymdCandidate = `${year}-${month}-${day}`;
    const ymd = isValidYmd(ymdCandidate) ? ymdCandidate : formatLocalYMD(date);
    const hhmm = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
    const dayOfWeek = WEEKDAY_TO_INDEX[map.weekday || ''] ?? date.getDay();

    return {
      ymd,
      hhmm,
      minutesOfDay: hours * 60 + minutes,
      hours,
      minutes,
      seconds,
      dayOfWeek,
      timeZone: tz,
    };
  } catch {
    const hours = date.getHours();
    const minutes = date.getMinutes();
    return {
      ymd: formatLocalYMD(date),
      hhmm: `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`,
      minutesOfDay: hours * 60 + minutes,
      hours,
      minutes,
      seconds: date.getSeconds(),
      dayOfWeek: date.getDay(),
      timeZone: 'local',
    };
  }
}

export function isWithinQuietHours(
  minutesOfDay: number,
  startHHMM: string,
  endHHMM: string,
  enabled: boolean
): boolean {
  if (!enabled) return false;
  const start = parseHHMMToMinutes(startHHMM);
  const end = parseHHMMToMinutes(endHHMM);
  if (start === end) return false;
  if (start < end) {
    return minutesOfDay >= start && minutesOfDay < end;
  }
  // Midnight wraparound (e.g. 22:00 -> 07:00)
  return minutesOfDay >= start || minutesOfDay < end;
}

export function shouldDispatchReminderKey(
  dedupRegistry: Map<string, number>,
  dedupKey: string,
  nowMs: number,
  cooldownMs = 55_000
): boolean {
  // Prune stale entries older than 24h so map never grows unbounded
  if (dedupRegistry.size > 150) {
    for (const [k, expiresAt] of dedupRegistry.entries()) {
      if (expiresAt <= nowMs) {
        dedupRegistry.delete(k);
      }
    }
  }
  const expiresAt = dedupRegistry.get(dedupKey);
  if (typeof expiresAt === 'number' && nowMs < expiresAt) {
    return false;
  }
  dedupRegistry.set(dedupKey, nowMs + Math.max(1000, cooldownMs));
  return true;
}

export function formatShortNotificationBody(text: string, maxLen = 120): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

export function getDesktopNotificationSupport(): DesktopNotificationSupport {
  if (typeof window === 'undefined') {
    return {
      supported: false,
      permission: 'unsupported',
      inSecureContext: false,
      inIframe: false,
      setupHelp: 'Desktop notifications require a browser or desktop environment.',
    };
  }

  const electron = getElectronDesktop();
  if (electron) {
    return {
      supported: true,
      permission: 'granted',
      inSecureContext: true,
      inIframe: false,
      setupHelp:
        electron.platform === 'win32'
          ? 'Active via Windows native notifications. Windows controls banner appearance and Focus Assist / Do Not Disturb settings.'
          : 'Active via operating system native notifications. Your OS controls banner appearance and notification settings.',
    };
  }

  const inSecureContext = window.isSecureContext !== false;
  const inIframe = isEmbeddedIframe();

  if (!('Notification' in window)) {
    return {
      supported: false,
      permission: 'unsupported',
      inSecureContext,
      inIframe,
      setupHelp:
        'Desktop notifications are unavailable in this browser or view. In-app reminders remain active as a fallback.',
    };
  }

  const permission = Notification.permission;
  if (permission === 'denied') {
    return {
      supported: true,
      permission,
      inSecureContext,
      inIframe,
      setupHelp: inIframe
        ? 'Your browser does not allow notification prompts inside a preview pane. Open Full Window to grant OS notifications, or use Floating Pop-Out alerts.'
        : 'Notifications are off for this site. Click the site icon next to the address bar, set Notifications to Allow, then try again.',
    };
  }

  if (permission === 'default') {
    return {
      supported: true,
      permission,
      inSecureContext,
      inIframe,
      setupHelp: inIframe
        ? 'Click Send test desktop popup to try allowing notifications, or open in Full Window if your browser skips prompts here.'
        : 'Enable Desktop Notifications and allow permission when your browser asks.',
    };
  }

  return {
    supported: true,
    permission,
    inSecureContext,
    inIframe,
    setupHelp:
      'Active. Reminders use your operating system’s native notifications outside quiet hours.',
  };
}

function resolveNotificationIconUrl(): string {
  if (typeof window === 'undefined') return APP_NOTIFICATION_ICON;
  try {
    return new URL(APP_NOTIFICATION_ICON, window.location.origin).href;
  } catch {
    return APP_NOTIFICATION_ICON;
  }
}

export async function tryDispatchDesktopNotification(
  input: DispatchNotificationInput,
  dedupRegistry?: Map<string, number>,
  nowMs = Date.now()
): Promise<DispatchNotificationResult> {
  if (typeof window === 'undefined') {
    return { status: 'unavailable', reason: 'Desktop Notification API is unsupported in this environment.' };
  }

  const title = formatShortNotificationBody(`${APP_NOTIFICATION_TITLE} · ${input.title}`, 80);
  const body = formatShortNotificationBody(input.body, 140);
  const routeTarget = input.routeTarget || { tab: 'desk' };

  const electron = getElectronDesktop();
  if (electron) {
    if (
      dedupRegistry &&
      !shouldDispatchReminderKey(dedupRegistry, input.dedupKey, nowMs, input.cooldownMs)
    ) {
      return { status: 'deduped' };
    }
    try {
      const res = await electron.notify({
        id: input.id,
        title,
        body,
        kind: input.kind,
        routeTarget,
      });
      if (res.dispatched) {
        return { status: 'dispatched' };
      }
      return {
        status: 'unavailable',
        reason: res.reason || 'Native desktop notification could not be displayed.',
      };
    } catch {
      return {
        status: 'unavailable',
        reason: 'Could not dispatch native desktop notification.',
      };
    }
  }

  if (!('Notification' in window)) {
    return { status: 'unavailable', reason: 'Desktop Notification API is unsupported in this browser.' };
  }

  if (Notification.permission !== 'granted') {
    const inIframe = isEmbeddedIframe();
    return {
      status: 'unavailable',
      reason:
        Notification.permission === 'denied'
          ? inIframe
            ? 'Open the app in a full tab to enable OS notifications, or use the Pop-Out notification.'
            : 'Notification permission is denied in browser site settings.'
          : 'Notification permission is not granted yet.',
    };
  }

  if (
    dedupRegistry &&
    !shouldDispatchReminderKey(dedupRegistry, input.dedupKey, nowMs, input.cooldownMs)
  ) {
    return { status: 'deduped' };
  }

  const iconUrl = resolveNotificationIconUrl();

  const notifData = {
    id: input.id,
    kind: input.kind,
    periodId: input.periodId,
    dedupKey: input.dedupKey,
    routeTarget,
  };

  try {
    // Prefer active controlling Service Worker when present so OS Snooze/Dismiss action buttons work
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        const swOptions: NotificationOptions & {
          actions?: Array<{ action: string; title: string }>;
          renotify?: boolean;
        } = {
          body,
          icon: iconUrl,
          badge: iconUrl,
          tag: input.dedupKey,
          renotify: input.renotify ?? true,
          data: notifData,
          actions: [
            { action: 'snooze_5m', title: 'Snooze 5m' },
            { action: 'dismiss', title: 'Dismiss' },
          ],
        };
        await reg.showNotification(title, swOptions);
        return { status: 'dispatched' };
      }
    }
  } catch {
    // Fall back cleanly to standard Web Notification API below
  }

  try {
    const notif = new Notification(title, {
      body,
      icon: iconUrl,
      badge: iconUrl,
      tag: input.dedupKey,
      data: notifData,
    });
    notif.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore focus restriction
      }
      input.onNavigate?.(routeTarget);
      notif.close();
    };
    return { status: 'dispatched' };
  } catch (err) {
    return {
      status: 'unavailable',
      reason:
        err instanceof Error && err.message
          ? err.message
          : 'Browser blocked desktop notification creation.',
    };
  }
}

export async function dispatchDesktopNotification(
  input: DispatchNotificationInput,
  dedupRegistry?: Map<string, number>,
  nowMs = Date.now()
): Promise<'dispatched' | 'deduped' | 'unavailable'> {
  const res = await tryDispatchDesktopNotification(input, dedupRegistry, nowMs);
  return res.status;
}

const POPOUT_REMINDER_EVENT = 'ptt:popout-reminder';
const POPOUT_REMINDER_ACTION_EVENT = 'ptt:popout-reminder-action';
const POPOUT_OPEN_CLOCK_EVENT = 'ptt:popout-open-clock';

export function broadcastReminderToPopOut(payload: PopOutReminderPayload | null): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(POPOUT_REMINDER_EVENT, { detail: payload }));
}

export function subscribePopOutReminder(
  listener: (payload: PopOutReminderPayload | null) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => {
    const custom = e as CustomEvent<PopOutReminderPayload | null>;
    listener(custom.detail ?? null);
  };
  window.addEventListener(POPOUT_REMINDER_EVENT, handler);
  return () => window.removeEventListener(POPOUT_REMINDER_EVENT, handler);
}

export interface PopOutReminderActionDetail {
  id: string;
  action: 'open' | 'snooze_5m' | 'dismiss';
  routeTarget?: NotificationRouteTarget;
}

export function dispatchPopOutReminderAction(detail: PopOutReminderActionDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(POPOUT_REMINDER_ACTION_EVENT, { detail }));
}

export function subscribePopOutReminderAction(
  listener: (detail: PopOutReminderActionDetail) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => {
    const custom = e as CustomEvent<PopOutReminderActionDetail>;
    if (custom.detail) listener(custom.detail);
  };
  window.addEventListener(POPOUT_REMINDER_ACTION_EVENT, handler);
  return () => window.removeEventListener(POPOUT_REMINDER_ACTION_EVENT, handler);
}

export function requestOpenClockPopOut(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(POPOUT_OPEN_CLOCK_EVENT));
}

export function subscribeOpenClockPopOut(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => listener();
  window.addEventListener(POPOUT_OPEN_CLOCK_EVENT, handler);
  return () => window.removeEventListener(POPOUT_OPEN_CLOCK_EVENT, handler);
}

interface DocumentPiPApi {
  window?: Window | null;
  requestWindow: (opts: { width: number; height: number }) => Promise<Window>;
}

let activeReminderPipWindow: Window | null = null;
let clockPipActiveFlag = false;

export function setClockPipActive(active: boolean): void {
  clockPipActiveFlag = active;
}

export function isClockPipActive(): boolean {
  return clockPipActiveFlag;
}

export function isReminderPopOutOpen(): boolean {
  return Boolean(activeReminderPipWindow && !activeReminderPipWindow.closed);
}

export function closeReminderPopOut(): void {
  if (activeReminderPipWindow && !activeReminderPipWindow.closed) {
    try {
      activeReminderPipWindow.close();
    } catch {
      // ignore close error
    }
  }
  activeReminderPipWindow = null;
}

function getAccentColorsForKind(kind: DispatchNotificationInput['kind']): {
  accent: string;
  bgTint: string;
  borderTint: string;
  tagLabel: string;
} {
  if (kind === 'break_return') {
    return {
      accent: '#fbbf24',
      bgTint: 'rgba(245, 158, 11, 0.10)',
      borderTint: 'rgba(251, 191, 36, 0.45)',
      tagLabel: 'Break Reminder',
    };
  }
  if (kind === 'clock_timer' || kind === 'clock_alarm') {
    return {
      accent: '#fbbf24',
      bgTint: 'rgba(245, 158, 11, 0.10)',
      borderTint: 'rgba(251, 191, 36, 0.45)',
      tagLabel: kind === 'clock_alarm' ? 'Alarm' : 'Timer Done',
    };
  }
  if (kind === 'timetable_period') {
    return {
      accent: '#22d3ee',
      bgTint: 'rgba(6, 182, 212, 0.10)',
      borderTint: 'rgba(34, 211, 238, 0.45)',
      tagLabel: 'Timetable Alert',
    };
  }
  if (kind === 'spaced_review') {
    return {
      accent: '#38bdf8',
      bgTint: 'rgba(14, 165, 233, 0.12)',
      borderTint: 'rgba(56, 189, 248, 0.45)',
      tagLabel: 'Review Due',
    };
  }
  if (kind === 'hansei_reflection') {
    return {
      accent: '#c084fc',
      bgTint: 'rgba(168, 85, 247, 0.12)',
      borderTint: 'rgba(192, 132, 252, 0.45)',
      tagLabel: 'Reflection Cue',
    };
  }
  if (kind === 'game_interval') {
    return {
      accent: '#34d399',
      bgTint: 'rgba(16, 185, 129, 0.12)',
      borderTint: 'rgba(52, 211, 153, 0.48)',
      tagLabel: 'Study Block',
    };
  }
  return {
    accent: '#34d399',
    bgTint: 'rgba(16, 185, 129, 0.10)',
    borderTint: 'rgba(52, 211, 153, 0.45)',
    tagLabel: 'Focus Reminder',
  };
}

function syncReminderPipContent(win: Window, payload: PopOutReminderPayload): void {
  const doc = win.document;
  const palette = getAccentColorsForKind(payload.kind);

  const card = doc.getElementById('ptt-rem-only-card');
  const badge = doc.getElementById('ptt-rem-only-badge');
  const titleEl = doc.getElementById('ptt-rem-only-title');
  const bodyEl = doc.getElementById('ptt-rem-only-body');
  const openBtn = doc.getElementById('ptt-rem-only-open') as HTMLButtonElement | null;
  const snoozeBtn = doc.getElementById('ptt-rem-only-snooze') as HTMLButtonElement | null;
  const dismissBtn = doc.getElementById('ptt-rem-only-dismiss') as HTMLButtonElement | null;

  if (card) {
    card.style.borderColor = palette.borderTint;
    card.style.background = palette.bgTint;
  }
  if (badge) {
    badge.textContent = palette.tagLabel;
    badge.style.color = palette.accent;
  }
  if (titleEl) {
    titleEl.textContent = payload.title;
  }
  if (bodyEl) {
    bodyEl.textContent = payload.message;
  }
  if (openBtn) {
    openBtn.textContent = payload.actionLabel || 'Open';
    openBtn.style.background = palette.accent;
    openBtn.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore focus restriction
      }
      dispatchPopOutReminderAction({
        id: payload.id,
        action: 'open',
        routeTarget: payload.routeTarget,
      });
      closeReminderPopOut();
    };
  }
  if (snoozeBtn) {
    snoozeBtn.onclick = () => {
      dispatchPopOutReminderAction({
        id: payload.id,
        action: 'snooze_5m',
        routeTarget: payload.routeTarget,
      });
      closeReminderPopOut();
    };
  }
  if (dismissBtn) {
    dismissBtn.onclick = () => {
      dispatchPopOutReminderAction({
        id: payload.id,
        action: 'dismiss',
        routeTarget: payload.routeTarget,
      });
      closeReminderPopOut();
    };
  }
}

/**
 * Opens or updates a standalone Notification-Only floating pop-out window via Document PiP.
 * Never touches or overrides an open Clock Widget PiP window.
 */
export async function openOrUpdateReminderPopOut(
  payload: PopOutReminderPayload
): Promise<'opened' | 'updated' | 'blocked' | 'unsupported'> {
  if (typeof window === 'undefined') return 'unsupported';
  const docPip = (window as unknown as { documentPictureInPicture?: DocumentPiPApi })
    .documentPictureInPicture;
  if (!docPip || typeof docPip.requestWindow !== 'function') {
    return 'unsupported';
  }

  // If Clock Timer widget already owns the single PiP window slot, do not hijack/close it
  if (clockPipActiveFlag && (!activeReminderPipWindow || activeReminderPipWindow.closed)) {
    return 'blocked';
  }

  if (activeReminderPipWindow && !activeReminderPipWindow.closed) {
    syncReminderPipContent(activeReminderPipWindow, payload);
    return 'updated';
  }

  try {
    const win = await docPip.requestWindow({ width: 356, height: 158 });
    const doc = win.document;
    doc.title = `${APP_NOTIFICATION_TITLE} · Reminder`;
    doc.body.style.margin = '0';
    doc.body.style.background = '#090b0f';
    doc.body.innerHTML = `
      <div style="margin:0;padding:12px;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif;background:#090b0f;color:#f4f4f5;height:100vh;box-sizing:border-box;display:flex;flex-direction:column;overflow:hidden;">
        <div id="ptt-rem-only-card" style="flex:1;display:flex;flex-direction:column;justify-content:space-between;padding:11px 12px;border-radius:12px;border:1px solid rgba(52,211,153,0.45);background:rgba(16,185,129,0.1);box-sizing:border-box;">
          <div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">
              <span id="ptt-rem-only-badge" style="font-size:10px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:#34d399;">Reminder</span>
              <span style="font-size:10px;color:#71717a;">${APP_NOTIFICATION_TITLE}</span>
            </div>
            <div id="ptt-rem-only-title" style="font-size:13px;font-weight:700;color:#ffffff;line-height:1.3;"></div>
            <div id="ptt-rem-only-body" style="font-size:11.5px;color:#d4d4d8;margin-top:3px;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;"></div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;margin-top:10px;">
            <button id="ptt-rem-only-open" type="button" style="padding:5px 11px;border-radius:7px;border:none;background:#34d399;color:#09090b;font-weight:700;font-size:11px;cursor:pointer;">Open</button>
            <button id="ptt-rem-only-snooze" type="button" style="padding:5px 10px;border-radius:7px;border:1px solid #3f3f46;background:#18181b;color:#e4e4e7;font-weight:600;font-size:11px;cursor:pointer;">Snooze 5m</button>
            <button id="ptt-rem-only-dismiss" type="button" style="padding:5px 10px;border-radius:7px;border:1px solid #3f3f46;background:transparent;color:#a1a1aa;font-weight:500;font-size:11px;cursor:pointer;margin-left:auto;">Dismiss</button>
          </div>
        </div>
      </div>
    `;

    activeReminderPipWindow = win;
    syncReminderPipContent(win, payload);

    win.addEventListener('pagehide', () => {
      if (activeReminderPipWindow === win) {
        activeReminderPipWindow = null;
      }
    });

    return 'opened';
  } catch {
    return 'blocked';
  }
}
