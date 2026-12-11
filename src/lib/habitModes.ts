import { CustomHabit, HabitModeChange } from '../types/tracker';
import type { HabitTrackingMode } from './habitMatching';

const VALID_MODES = new Set<HabitTrackingMode>(['timed', 'tick', 'counter', 'subhabits']);
const MAX_MODE_HISTORY_ITEMS = 20;

export function isValidCalendarYmd(ymd: unknown): ymd is string {
  if (typeof ymd !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    return false;
  }
  const [y, m, d] = ymd.split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    return false;
  }
  const dt = new Date(y, m - 1, d, 0, 0, 0, 0);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function getEffectiveHabitMode(
  habit?: Pick<CustomHabit, 'trackingMode'> | null
): HabitTrackingMode {
  if (
    habit?.trackingMode === 'tick' ||
    habit?.trackingMode === 'counter' ||
    habit?.trackingMode === 'subhabits'
  ) {
    return habit.trackingMode;
  }
  return 'timed';
}

function isValidMode(val: unknown): val is HabitTrackingMode {
  return typeof val === 'string' && VALID_MODES.has(val as HabitTrackingMode);
}

/**
 * Validates, deduplicates, merges same-day mode switches, drops net no-ops,
 * and caps the history at the latest 20 entries sorted ascending by date.
 */
export function sanitizeHabitModeHistory(raw: unknown): HabitModeChange[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];

  const validIndexed: Array<{ idx: number; item: HabitModeChange }> = [];
  for (let i = 0; i < raw.length; i++) {
    const candidate = raw[i] as Record<string, unknown> | null | undefined;
    if (!candidate || typeof candidate !== 'object') continue;
    const { date, from, to } = candidate;
    if (!isValidCalendarYmd(date)) continue;
    if (!isValidMode(from) || !isValidMode(to)) continue;
    if (from === to) continue;
    validIndexed.push({
      idx: i,
      item: { date, from, to },
    });
  }

  if (validIndexed.length === 0) return [];

  // Sort ascending by date, preserving original order within the same date
  validIndexed.sort((a, b) => {
    if (a.item.date !== b.item.date) {
      return a.item.date < b.item.date ? -1 : 1;
    }
    return a.idx - b.idx;
  });

  // Merge same-day transitions keeping earliest `from` and latest `to`
  const merged: HabitModeChange[] = [];
  for (const { item } of validIndexed) {
    const prev = merged[merged.length - 1];
    if (prev && prev.date === item.date) {
      prev.to = item.to;
      if (prev.from === prev.to) {
        merged.pop();
      }
    } else {
      merged.push({ ...item });
    }
  }

  if (merged.length > MAX_MODE_HISTORY_ITEMS) {
    return merged.slice(merged.length - MAX_MODE_HISTORY_ITEMS);
  }
  return merged;
}

/**
 * Records a tracking-mode change for a habit on `todayYmd` (YYYY-MM-DD).
 * Collapses same-day roundtrips (Timed -> Tick -> Timed removes today's entry).
 * Returns `undefined` when resulting history is empty so clean habits stay minimal.
 */
export function recordHabitModeChange(
  habit: Pick<CustomHabit, 'trackingMode' | 'modeHistory'>,
  newMode: HabitTrackingMode,
  todayYmd: string
): HabitModeChange[] | undefined {
  const existing = sanitizeHabitModeHistory(habit.modeHistory);
  const prevMode = getEffectiveHabitMode(habit);

  if (prevMode === newMode) {
    return existing.length > 0 ? existing : undefined;
  }

  const safeDate = isValidCalendarYmd(todayYmd)
    ? todayYmd
    : (() => {
        const now = new Date();
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, '0');
        const d = String(now.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
      })();

  const updated = sanitizeHabitModeHistory([
    ...existing,
    { date: safeDate, from: prevMode, to: newMode },
  ]);

  return updated.length > 0 ? updated : undefined;
}

/**
 * Determines which mode a habit used on a given local calendar date `ymd`.
 * Falls back cleanly to the habit's current mode when no modeHistory exists.
 */
export function getHabitModeOnDate(
  habit: Pick<CustomHabit, 'trackingMode' | 'modeHistory'>,
  ymd: string
): HabitTrackingMode {
  const history = sanitizeHabitModeHistory(habit.modeHistory);
  if (history.length === 0 || !isValidCalendarYmd(ymd)) {
    return getEffectiveHabitMode(habit);
  }
  if (ymd < history[0].date) {
    return history[0].from;
  }
  let resolved = history[0].from;
  for (const item of history) {
    if (item.date <= ymd) {
      resolved = item.to;
    } else {
      break;
    }
  }
  return resolved;
}

export function getHabitModeChangesInRange(
  habit: Pick<CustomHabit, 'modeHistory'>,
  startYmd: string,
  endYmd: string
): HabitModeChange[] {
  const history = sanitizeHabitModeHistory(habit.modeHistory);
  if (history.length === 0 || !isValidCalendarYmd(startYmd) || !isValidCalendarYmd(endYmd)) {
    return [];
  }
  return history.filter((item) => item.date >= startYmd && item.date <= endYmd);
}

export function formatHabitModeLabel(mode: HabitTrackingMode): string {
  if (mode === 'tick') return 'Tick';
  if (mode === 'counter') return 'Counter';
  if (mode === 'subhabits') return 'Sub-habits';
  return 'Timed';
}

export function formatHabitModeUnitPhrase(mode: HabitTrackingMode): string {
  if (mode === 'tick') return 'check-offs';
  if (mode === 'counter') return 'counts';
  if (mode === 'subhabits') return 'sub-habits';
  return 'hours';
}

export function formatHabitSwitchDisplayDate(ymd: string): string {
  if (!isValidCalendarYmd(ymd)) return ymd;
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const currentYear = new Date().getFullYear();
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(y !== currentYear ? { year: 'numeric' } : {}),
  });
}
