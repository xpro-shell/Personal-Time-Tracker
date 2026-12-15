import { getElectronDesktop } from './electronBridge';

export const CLOCK_TOOLS_STORAGE_KEY = 'ptt_clock_tools_v1';

export type ClockToolTab = 'timer' | 'stopwatch' | 'alarms';

export interface CountdownToolState {
  status: 'idle' | 'running' | 'paused' | 'completed';
  durationMs: number;
  targetEndMs: number | null;
  remainingPausedMs: number;
  label: string;
  completedAtMs?: number | null;
}

export interface StopwatchToolState {
  status: 'idle' | 'running' | 'paused';
  startedAtMs: number | null;
  accumulatedMs: number;
  laps: number[];
}

export interface ClockAlarmItem {
  id: string;
  timeHHMM: string; // HH:MM (24h)
  label: string;
  enabled: boolean;
  /** YYYY-MM-DD in configured timezone; alarms are strictly today-only and never carry over to tomorrow. */
  targetDateYmd?: string;
  /** Legacy field stripped on read/trigger so completed alarms are deleted instead of kept. */
  lastTriggeredYmd?: string;
}

export interface ClockToolsState {
  activeTab: ClockToolTab;
  countdown: CountdownToolState;
  stopwatch: StopwatchToolState;
  alarms: ClockAlarmItem[];
}

export type PopOutMode = 'electron_always_on_top' | 'document_pip' | 'in_app_docked';

export interface PopOutCapability {
  supportedAlwaysOnTop: boolean;
  preferredMode: PopOutMode;
  reason: string;
}

export const DEFAULT_CLOCK_TOOLS_STATE: ClockToolsState = {
  activeTab: 'timer',
  countdown: {
    status: 'idle',
    durationMs: 25 * 60 * 1000,
    targetEndMs: null,
    remainingPausedMs: 25 * 60 * 1000,
    label: 'Focus Countdown',
    completedAtMs: null,
  },
  stopwatch: {
    status: 'idle',
    startedAtMs: null,
    accumulatedMs: 0,
    laps: [],
  },
  alarms: [],
};

export function detectPopOutCapability(): PopOutCapability {
  if (typeof window === 'undefined') {
    return {
      supportedAlwaysOnTop: false,
      preferredMode: 'in_app_docked',
      reason: 'Always-on-top pop-out requires a browser or desktop window.',
    };
  }

  if (getElectronDesktop()) {
    return {
      supportedAlwaysOnTop: true,
      preferredMode: 'electron_always_on_top',
      reason: 'Supports native always-on-top desktop timer window.',
    };
  }

  const docPip = (
    window as unknown as {
      documentPictureInPicture?: { requestWindow?: (opts?: unknown) => Promise<Window> };
    }
  ).documentPictureInPicture;

  if (docPip && typeof docPip.requestWindow === 'function') {
    return {
      supportedAlwaysOnTop: true,
      preferredMode: 'document_pip',
      reason: 'Supports native always-on-top mini window (Document Picture-in-Picture).',
    };
  }

  return {
    supportedAlwaysOnTop: false,
    preferredMode: 'in_app_docked',
    reason:
      'True OS always-on-top pop-out is not supported by this browser. Docked in-app mini-timer keeps your timer visible across tabs.',
  };
}

export function getCountdownRemainingMs(
  countdown: CountdownToolState,
  nowMs = Date.now()
): number {
  if (countdown.status === 'running' && countdown.targetEndMs !== null) {
    return Math.max(0, countdown.targetEndMs - nowMs);
  }
  if (countdown.status === 'completed') {
    return 0;
  }
  return Math.max(0, countdown.remainingPausedMs ?? countdown.durationMs);
}

export function getStopwatchElapsedMs(
  stopwatch: StopwatchToolState,
  nowMs = Date.now()
): number {
  const base = Math.max(0, stopwatch.accumulatedMs || 0);
  if (stopwatch.status === 'running' && stopwatch.startedAtMs !== null) {
    return base + Math.max(0, nowMs - stopwatch.startedAtMs);
  }
  return base;
}

export function startCountdownState(
  prev: CountdownToolState,
  nowMs = Date.now(),
  overrideDurationMs?: number
): CountdownToolState {
  const baseDuration =
    typeof overrideDurationMs === 'number' && Number.isFinite(overrideDurationMs) && overrideDurationMs > 0
      ? Math.round(overrideDurationMs)
      : prev.status === 'paused' && prev.remainingPausedMs > 0
      ? prev.remainingPausedMs
      : Math.max(1000, prev.durationMs);

  return {
    ...prev,
    durationMs: overrideDurationMs ? baseDuration : prev.durationMs,
    status: 'running',
    targetEndMs: nowMs + baseDuration,
    remainingPausedMs: baseDuration,
    completedAtMs: null,
  };
}

export function pauseCountdownState(
  prev: CountdownToolState,
  nowMs = Date.now()
): CountdownToolState {
  if (prev.status !== 'running') return prev;
  const remaining = getCountdownRemainingMs(prev, nowMs);
  if (remaining <= 0) {
    return {
      ...prev,
      status: 'completed',
      targetEndMs: null,
      remainingPausedMs: 0,
      completedAtMs: nowMs,
    };
  }
  return {
    ...prev,
    status: 'paused',
    targetEndMs: null,
    remainingPausedMs: remaining,
  };
}

export function stopResetCountdownState(prev: CountdownToolState): CountdownToolState {
  const dur = Math.max(1000, prev.durationMs || 25 * 60 * 1000);
  return {
    ...prev,
    status: 'idle',
    targetEndMs: null,
    remainingPausedMs: dur,
    completedAtMs: null,
  };
}

export function startStopwatchState(
  prev: StopwatchToolState,
  nowMs = Date.now()
): StopwatchToolState {
  if (prev.status === 'running') return prev;
  return {
    ...prev,
    status: 'running',
    startedAtMs: nowMs,
  };
}

export function pauseStopwatchState(
  prev: StopwatchToolState,
  nowMs = Date.now()
): StopwatchToolState {
  if (prev.status !== 'running') return prev;
  const elapsed = getStopwatchElapsedMs(prev, nowMs);
  return {
    ...prev,
    status: 'paused',
    startedAtMs: null,
    accumulatedMs: elapsed,
  };
}

export function lapStopwatchState(
  prev: StopwatchToolState,
  nowMs = Date.now()
): StopwatchToolState {
  const elapsed = getStopwatchElapsedMs(prev, nowMs);
  if (elapsed <= 0) return prev;
  return {
    ...prev,
    laps: [elapsed, ...prev.laps].slice(0, 20),
  };
}

export function stopResetStopwatchState(): StopwatchToolState {
  return {
    status: 'idle',
    startedAtMs: null,
    accumulatedMs: 0,
    laps: [],
  };
}

export function formatClockMs(ms: number, includeHoursAuto = true): string {
  const safeSecs = Math.max(0, Math.ceil(ms / 1000));
  const hrs = Math.floor(safeSecs / 3600);
  const mins = Math.floor((safeSecs % 3600) / 60);
  const secs = safeSecs % 60;
  if (includeHoursAuto && hrs === 0) {
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function formatStopwatchMs(ms: number): string {
  const safe = Math.max(0, Math.floor(ms));
  const hrs = Math.floor(safe / 3_600_000);
  const mins = Math.floor((safe % 3_600_000) / 60_000);
  const secs = Math.floor((safe % 60_000) / 1000);
  const tenths = Math.floor((safe % 1000) / 100);
  const core = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${tenths}`;
  return hrs > 0 ? `${hrs}:${core}` : core;
}

export function pruneTodayOnlyAlarms(
  alarms: readonly ClockAlarmItem[],
  todayYmd: string
): ClockAlarmItem[] {
  const next: ClockAlarmItem[] = [];
  for (const alarm of alarms) {
    if (alarm.lastTriggeredYmd) continue;
    if (alarm.targetDateYmd && alarm.targetDateYmd < todayYmd) continue;
    next.push(
      alarm.targetDateYmd
        ? alarm
        : {
            ...alarm,
            targetDateYmd: todayYmd,
          }
    );
  }
  return next;
}

export function processDueTodayAlarms(
  alarms: readonly ClockAlarmItem[],
  todayYmd: string,
  currentHHMM: string
): {
  remainingAlarms: ClockAlarmItem[];
  triggeredAlarms: ClockAlarmItem[];
  changed: boolean;
} {
  const activeToday = pruneTodayOnlyAlarms(alarms, todayYmd);
  const triggeredAlarms = activeToday.filter(
    (alarm) => alarm.enabled && alarm.timeHHMM === currentHHMM
  );
  const triggeredIds = new Set(triggeredAlarms.map((alarm) => alarm.id));
  const remainingAlarms = activeToday.filter((alarm) => !triggeredIds.has(alarm.id));
  const changed =
    remainingAlarms.length !== alarms.length ||
    remainingAlarms.some((alarm, index) => alarm !== alarms[index]);

  return {
    remainingAlarms,
    triggeredAlarms,
    changed,
  };
}

export function readClockToolsState(): ClockToolsState {
  try {
    const raw = localStorage.getItem(CLOCK_TOOLS_STORAGE_KEY);
    if (!raw) return DEFAULT_CLOCK_TOOLS_STATE;
    const parsed = JSON.parse(raw) as Partial<ClockToolsState>;
    if (!parsed || typeof parsed !== 'object') return DEFAULT_CLOCK_TOOLS_STATE;

    const activeTab: ClockToolTab =
      parsed.activeTab === 'timer' ||
      parsed.activeTab === 'stopwatch' ||
      parsed.activeTab === 'alarms'
        ? parsed.activeTab
        : 'timer';

    const cdRaw = parsed.countdown || DEFAULT_CLOCK_TOOLS_STATE.countdown;
    const durationMs =
      typeof cdRaw.durationMs === 'number' && Number.isFinite(cdRaw.durationMs) && cdRaw.durationMs >= 1000
        ? Math.min(24 * 3600 * 1000, Math.round(cdRaw.durationMs))
        : DEFAULT_CLOCK_TOOLS_STATE.countdown.durationMs;
    const countdown: CountdownToolState = {
      status:
        cdRaw.status === 'running' ||
        cdRaw.status === 'paused' ||
        cdRaw.status === 'completed'
          ? cdRaw.status
          : 'idle',
      durationMs,
      targetEndMs:
        typeof cdRaw.targetEndMs === 'number' && Number.isFinite(cdRaw.targetEndMs)
          ? cdRaw.targetEndMs
          : null,
      remainingPausedMs:
        typeof cdRaw.remainingPausedMs === 'number' && Number.isFinite(cdRaw.remainingPausedMs)
          ? Math.max(0, cdRaw.remainingPausedMs)
          : durationMs,
      label:
        typeof cdRaw.label === 'string' && cdRaw.label.trim().length > 0
          ? cdRaw.label.trim().slice(0, 40)
          : 'Focus Countdown',
      completedAtMs:
        typeof cdRaw.completedAtMs === 'number' && Number.isFinite(cdRaw.completedAtMs)
          ? cdRaw.completedAtMs
          : null,
    };

    const swRaw = parsed.stopwatch || DEFAULT_CLOCK_TOOLS_STATE.stopwatch;
    const stopwatch: StopwatchToolState = {
      status:
        swRaw.status === 'running' || swRaw.status === 'paused' ? swRaw.status : 'idle',
      startedAtMs:
        typeof swRaw.startedAtMs === 'number' && Number.isFinite(swRaw.startedAtMs)
          ? swRaw.startedAtMs
          : null,
      accumulatedMs:
        typeof swRaw.accumulatedMs === 'number' && Number.isFinite(swRaw.accumulatedMs)
          ? Math.max(0, swRaw.accumulatedMs)
          : 0,
      laps: Array.isArray(swRaw.laps)
        ? swRaw.laps.filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0).slice(0, 20)
        : [],
    };

    const alarms: ClockAlarmItem[] = Array.isArray(parsed.alarms)
      ? parsed.alarms
          .filter((a): a is ClockAlarmItem => {
            if (!a || typeof a !== 'object') return false;
            if (typeof a.lastTriggeredYmd === 'string' && a.lastTriggeredYmd.length > 0) {
              return false;
            }
            return (
              typeof a.id === 'string' &&
              a.id.length > 0 &&
              typeof a.timeHHMM === 'string' &&
              /^([01]\d|2[0-3]):[0-5]\d$/.test(a.timeHHMM)
            );
          })
          .map((a) => ({
            id: a.id,
            timeHHMM: a.timeHHMM,
            label:
              typeof a.label === 'string' && a.label.trim().length > 0
                ? a.label.trim().slice(0, 40)
                : 'Today Alarm',
            enabled: Boolean(a.enabled),
            ...(typeof a.targetDateYmd === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(a.targetDateYmd)
              ? { targetDateYmd: a.targetDateYmd }
              : {}),
          }))
          .slice(0, 12)
      : [];

    return { activeTab, countdown, stopwatch, alarms };
  } catch {
    return DEFAULT_CLOCK_TOOLS_STATE;
  }
}

export function writeClockToolsState(state: ClockToolsState): void {
  try {
    localStorage.setItem(CLOCK_TOOLS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage write errors
  }
}
