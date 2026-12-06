import { formatLocalYMD } from '../components/DateNavigator';
import { CustomHabit, TimeEntry } from '../types/tracker';
import { isNonTimedHabitEntry } from './habitMatching';

export const PROGRESS_PREFS_KEY = 'ptt_progress_prefs_v1';

export interface ProgressPrefs {
  gapStartHour: number;
  gapEndHour: number;
  showGapsCard: boolean;
  detailsOpen?: boolean;
}

export const DEFAULT_PROGRESS_PREFS: ProgressPrefs = {
  gapStartHour: 6,
  gapEndHour: 23,
  showGapsCard: true,
  detailsOpen: false,
};

export interface GapInterval {
  startMin: number;
  endMin: number;
}

export interface ComputeGapsResult {
  windowMinutes: number;
  trackedMinutes: number;
  gapMinutes: number;
  gaps: GapInterval[];
  largestGap: GapInterval | null;
}

export function validateProgressPrefs(raw: unknown): ProgressPrefs {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PROGRESS_PREFS };
  }
  const rec = raw as Record<string, unknown>;
  let gapStartHour =
    typeof rec.gapStartHour === 'number' && Number.isFinite(rec.gapStartHour)
      ? Math.floor(rec.gapStartHour)
      : DEFAULT_PROGRESS_PREFS.gapStartHour;
  let gapEndHour =
    typeof rec.gapEndHour === 'number' && Number.isFinite(rec.gapEndHour)
      ? Math.floor(rec.gapEndHour)
      : DEFAULT_PROGRESS_PREFS.gapEndHour;
  const showGapsCard =
    typeof rec.showGapsCard === 'boolean'
      ? rec.showGapsCard
      : DEFAULT_PROGRESS_PREFS.showGapsCard;
  const detailsOpen =
    typeof rec.detailsOpen === 'boolean'
      ? rec.detailsOpen
      : DEFAULT_PROGRESS_PREFS.detailsOpen;

  gapStartHour = Math.max(0, Math.min(22, gapStartHour));
  gapEndHour = Math.max(1, Math.min(24, gapEndHour));
  if (gapEndHour <= gapStartHour) {
    return {
      gapStartHour: DEFAULT_PROGRESS_PREFS.gapStartHour,
      gapEndHour: DEFAULT_PROGRESS_PREFS.gapEndHour,
      showGapsCard,
      detailsOpen,
    };
  }
  return { gapStartHour, gapEndHour, showGapsCard, detailsOpen };
}

export function readProgressPrefs(): ProgressPrefs {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_PROGRESS_PREFS };
    }
    const raw = window.localStorage.getItem(PROGRESS_PREFS_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS_PREFS };
    return validateProgressPrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_PROGRESS_PREFS };
  }
}

export function writeProgressPrefs(prefs: ProgressPrefs): ProgressPrefs {
  const clean = validateProgressPrefs(prefs);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(PROGRESS_PREFS_KEY, JSON.stringify(clean));
      window.dispatchEvent(new CustomEvent('ptt-progress-prefs-changed', { detail: clean }));
    }
  } catch {
    // ignore storage write failures
  }
  return clean;
}

export function formatMinuteOfDay(minOfDay: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(minOfDay)));
  if (clamped === 1440) return '24:00';
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function parseYmdLocalMidnight(ymd: string): number | null {
  if (typeof ymd !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const [y, m, d] = ymd.split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;
  const dt = new Date(y, m - 1, d, 0, 0, 0, 0);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt.getTime();
}

/**
 * Computes unlogged waking-window gaps on a single local calendar date `ymd`.
 * Pure read-only calculation: never modifies entries.
 * - Ignores `desk`, `day_boundary`, missing/invalid times, `duration <= 0`, or entries not overlapping `ymd`.
 * - Clips each entry interval to `[dayStartMs, dayEndMs]`, `[windowStartMin, windowEndMin]`, and `nowMs` when `ymd` is today.
 * - Merges overlapping/adjacent intervals (union) before subtracting from the elapsed waking window.
 */
export function computeGaps(
  entries: TimeEntry[],
  ymd: string,
  windowStartMin: number,
  windowEndMin: number,
  nowMs?: number,
  habits: CustomHabit[] = []
): ComputeGapsResult {
  const dayStartMs = parseYmdLocalMidnight(ymd);
  if (dayStartMs === null || !Number.isFinite(windowStartMin) || !Number.isFinite(windowEndMin)) {
    return { windowMinutes: 0, trackedMinutes: 0, gapMinutes: 0, gaps: [], largestGap: null };
  }

  const clampedStartMin = Math.max(0, Math.min(1440, Math.round(windowStartMin)));
  const clampedEndMin = Math.max(0, Math.min(1440, Math.round(windowEndMin)));
  if (clampedEndMin <= clampedStartMin) {
    return { windowMinutes: 0, trackedMinutes: 0, gapMinutes: 0, gaps: [], largestGap: null };
  }

  const effectiveNow = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
  const todayYmd = formatLocalYMD(new Date(effectiveNow));

  // Future dates have no elapsed waking window yet
  if (ymd > todayYmd) {
    return { windowMinutes: 0, trackedMinutes: 0, gapMinutes: 0, gaps: [], largestGap: null };
  }

  let effectiveEndMin = clampedEndMin;
  if (ymd === todayYmd) {
    const elapsedMinToday = Math.max(0, Math.min(1440, Math.floor((effectiveNow - dayStartMs) / 60000)));
    effectiveEndMin = Math.min(clampedEndMin, elapsedMinToday);
  }

  if (effectiveEndMin <= clampedStartMin) {
    return { windowMinutes: 0, trackedMinutes: 0, gapMinutes: 0, gaps: [], largestGap: null };
  }

  const windowMinutes = effectiveEndMin - clampedStartMin;
  const dayEndMs = dayStartMs + 24 * 60 * 60000;
  const winStartMs = dayStartMs + clampedStartMin * 60000;
  const winEndMs = dayStartMs + effectiveEndMin * 60000;

  const busyIntervals: GapInterval[] = [];

  if (Array.isArray(entries)) {
    for (const entry of entries) {
      if (!entry || entry.type === 'desk' || entry.type === 'day_boundary') continue;
      if (isNonTimedHabitEntry(entry, habits)) continue;
      if (typeof entry.durationMinutes === 'number' && entry.durationMinutes <= 0) continue;

      const startMs = entry.startTime ? new Date(entry.startTime).getTime() : NaN;
      if (!Number.isFinite(startMs)) continue;

      let endMs = entry.endTime ? new Date(entry.endTime).getTime() : NaN;
      if (!Number.isFinite(endMs) || endMs <= startMs) {
        if (typeof entry.durationMinutes === 'number' && Number.isFinite(entry.durationMinutes) && entry.durationMinutes > 0) {
          endMs = startMs + entry.durationMinutes * 60000;
        } else {
          continue;
        }
      }

      // Clip to local day bounds [dayStartMs, dayEndMs]
      const dayClipStart = Math.max(startMs, dayStartMs);
      const dayClipEnd = Math.min(endMs, dayEndMs);
      if (dayClipEnd <= dayClipStart) continue;

      // Clip to active elapsed waking window [winStartMs, winEndMs]
      const clipStart = Math.max(dayClipStart, winStartMs);
      const clipEnd = Math.min(dayClipEnd, winEndMs);
      if (clipEnd <= clipStart) continue;

      const sMin = Math.max(clampedStartMin, Math.round((clipStart - dayStartMs) / 60000));
      const eMin = Math.min(effectiveEndMin, Math.round((clipEnd - dayStartMs) / 60000));
      if (eMin > sMin) {
        busyIntervals.push({ startMin: sMin, endMin: eMin });
      }
    }
  }

  // Sort & merge overlapping/adjacent intervals (union)
  busyIntervals.sort((a, b) => (a.startMin !== b.startMin ? a.startMin - b.startMin : a.endMin - b.endMin));
  const merged: GapInterval[] = [];
  for (const iv of busyIntervals) {
    const last = merged[merged.length - 1];
    if (!last || iv.startMin > last.endMin) {
      merged.push({ startMin: iv.startMin, endMin: iv.endMin });
    } else {
      last.endMin = Math.max(last.endMin, iv.endMin);
    }
  }

  let trackedMinutes = 0;
  for (const b of merged) {
    trackedMinutes += b.endMin - b.startMin;
  }

  const gaps: GapInterval[] = [];
  let cursor = clampedStartMin;
  for (const b of merged) {
    if (b.startMin > cursor) {
      gaps.push({ startMin: cursor, endMin: b.startMin });
    }
    cursor = Math.max(cursor, b.endMin);
  }
  if (effectiveEndMin > cursor) {
    gaps.push({ startMin: cursor, endMin: effectiveEndMin });
  }

  let gapMinutes = 0;
  let largestGap: GapInterval | null = null;
  for (const g of gaps) {
    const len = g.endMin - g.startMin;
    gapMinutes += len;
    if (!largestGap || len > largestGap.endMin - largestGap.startMin) {
      largestGap = g;
    }
  }

  return {
    windowMinutes,
    trackedMinutes,
    gapMinutes,
    gaps,
    largestGap,
  };
}
