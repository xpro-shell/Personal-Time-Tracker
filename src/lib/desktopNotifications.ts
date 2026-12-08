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
  setupHelp: string;
}

export interface DispatchNotificationInput {
  id: string;
  dedupKey: string;
  title: string;
  body: string;
  kind: 'study_motivation' | 'break_return' | 'timetable_period' | 'idle_desk' | 'clock_timer' | 'clock_alarm';
  periodId?: string;
  routeTarget?: NotificationRouteTarget;
  cooldownMs?: number;
  onNavigate?: (target: NotificationRouteTarget) => void;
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
      setupHelp: 'Desktop notifications require a browser environment.',
    };
  }

  const inSecureContext = window.isSecureContext !== false;
  if (!('Notification' in window)) {
    return {
      supported: false,
      permission: 'unsupported',
      inSecureContext,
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
      setupHelp:
        'Notifications are blocked for this site. Open your browser lock/site-settings icon next to the address bar, set Notifications to Allow, then toggle this back on. Native appearance is controlled by your operating system.',
    };
  }

  if (permission === 'default') {
    return {
      supported: true,
      permission,
      inSecureContext,
      setupHelp:
        'Enable Desktop Notifications and accept your browser permission prompt. Your operating system controls native banner layout and colors.',
    };
  }

  return {
    supported: true,
    permission,
    inSecureContext,
    setupHelp:
      'Active. Reminders use native OS notifications outside quiet hours; your operating system controls native banner appearance.',
  };
}

export async function dispatchDesktopNotification(
  input: DispatchNotificationInput,
  dedupRegistry?: Map<string, number>,
  nowMs = Date.now()
): Promise<'dispatched' | 'deduped' | 'unavailable'> {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    Notification.permission !== 'granted'
  ) {
    return 'unavailable';
  }

  if (
    dedupRegistry &&
    !shouldDispatchReminderKey(dedupRegistry, input.dedupKey, nowMs, input.cooldownMs)
  ) {
    return 'deduped';
  }

  const title = formatShortNotificationBody(`${APP_NOTIFICATION_TITLE} · ${input.title}`, 80);
  const body = formatShortNotificationBody(input.body, 140);
  const routeTarget = input.routeTarget || { tab: 'desk' };

  const notifData = {
    id: input.id,
    kind: input.kind,
    periodId: input.periodId,
    dedupKey: input.dedupKey,
    routeTarget,
  };

  try {
    // Only use ServiceWorker showNotification when an active controlling SW is present so actions & click messages work end-to-end
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        const swOptions: NotificationOptions & {
          actions?: Array<{ action: string; title: string }>;
        } = {
          body,
          icon: APP_NOTIFICATION_ICON,
          badge: APP_NOTIFICATION_ICON,
          tag: input.dedupKey,
          data: notifData,
          actions: [
            { action: 'snooze_5m', title: 'Snooze 5m' },
            { action: 'dismiss', title: 'Dismiss' },
          ],
        };
        await reg.showNotification(title, swOptions);
        return 'dispatched';
      }
    }
  } catch {
    // Fall back gracefully to standard Web Notification below
  }

  try {
    const notif = new Notification(title, {
      body,
      icon: APP_NOTIFICATION_ICON,
      badge: APP_NOTIFICATION_ICON,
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
    return 'dispatched';
  } catch {
    return 'unavailable';
  }
}
