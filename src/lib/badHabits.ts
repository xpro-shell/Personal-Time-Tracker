import { isValidYmd, shiftYmd } from './sessionRollover';

export const BAD_HABITS_STORAGE_KEY = 'ptt_bad_habits_v1';

export type BadHabitDayStatus = 'avoided' | 'did_it';

export interface BadHabitItem {
  id: string;
  name: string;
  note?: string;
  createdAt: string;
}

export interface BadHabitOccurrenceLog {
  count: number;
  lastLoggedAt: string;
}

export interface BadHabitsState {
  enabled: boolean;
  habits: BadHabitItem[];
  // logsByDate[ymd][habitId] only exists when deliberately logged as Did it
  logsByDate: Record<string, Record<string, BadHabitOccurrenceLog>>;
}

export const DEFAULT_BAD_HABITS_STATE: BadHabitsState = {
  enabled: false,
  habits: [],
  logsByDate: {},
};

export function sanitizeBadHabitsState(raw: unknown): BadHabitsState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return DEFAULT_BAD_HABITS_STATE;
  }
  const obj = raw as Record<string, unknown>;
  const enabled = Boolean(obj.enabled);

  const habits: BadHabitItem[] = Array.isArray(obj.habits)
    ? obj.habits
        .filter((h): h is Record<string, unknown> => Boolean(h && typeof h === 'object'))
        .map((h) => ({
          id: typeof h.id === 'string' && h.id.trim() ? h.id.trim() : '',
          name: typeof h.name === 'string' ? h.name.trim().slice(0, 60) : '',
          ...(typeof h.note === 'string' && h.note.trim()
            ? { note: h.note.trim().slice(0, 140) }
            : {}),
          createdAt:
            typeof h.createdAt === 'string' && h.createdAt
              ? h.createdAt
              : new Date().toISOString(),
        }))
        .filter((h) => h.id.length > 0 && h.name.length > 0)
    : [];

  const logsByDate: Record<string, Record<string, BadHabitOccurrenceLog>> = {};
  if (obj.logsByDate && typeof obj.logsByDate === 'object' && !Array.isArray(obj.logsByDate)) {
    for (const [ymd, dayMap] of Object.entries(obj.logsByDate as Record<string, unknown>)) {
      if (!isValidYmd(ymd) || !dayMap || typeof dayMap !== 'object' || Array.isArray(dayMap)) {
        continue;
      }
      const cleanDay: Record<string, BadHabitOccurrenceLog> = {};
      for (const [habitId, entry] of Object.entries(dayMap as Record<string, unknown>)) {
        if (!entry || typeof entry !== 'object') continue;
        const rec = entry as Record<string, unknown>;
        const count =
          typeof rec.count === 'number' && Number.isFinite(rec.count)
            ? Math.max(0, Math.round(rec.count))
            : 0;
        if (count <= 0) continue;
        cleanDay[habitId] = {
          count,
          lastLoggedAt:
            typeof rec.lastLoggedAt === 'string' && rec.lastLoggedAt
              ? rec.lastLoggedAt
              : new Date().toISOString(),
        };
      }
      if (Object.keys(cleanDay).length > 0) {
        logsByDate[ymd] = cleanDay;
      }
    }
  }

  return { enabled, habits, logsByDate };
}

export function getBadHabitStatusOnDate(
  state: BadHabitsState,
  habitId: string,
  ymd: string
): BadHabitDayStatus {
  const count = state.logsByDate[ymd]?.[habitId]?.count || 0;
  return count > 0 ? 'did_it' : 'avoided';
}

export function getBadHabitOccurrenceCount(
  state: BadHabitsState,
  habitId: string,
  ymd: string
): number {
  return state.logsByDate[ymd]?.[habitId]?.count || 0;
}

export function logBadHabitOccurrence(
  state: BadHabitsState,
  habitId: string,
  ymd: string,
  nowIso = new Date().toISOString()
): BadHabitsState {
  if (!isValidYmd(ymd)) return state;
  const dayLogs = state.logsByDate[ymd] || {};
  const existing = dayLogs[habitId]?.count || 0;
  return {
    ...state,
    logsByDate: {
      ...state.logsByDate,
      [ymd]: {
        ...dayLogs,
        [habitId]: {
          count: existing + 1,
          lastLoggedAt: nowIso,
        },
      },
    },
  };
}

export function undoBadHabitOccurrence(
  state: BadHabitsState,
  habitId: string,
  ymd: string,
  nowIso = new Date().toISOString()
): BadHabitsState {
  if (!isValidYmd(ymd)) return state;
  const dayLogs = state.logsByDate[ymd];
  if (!dayLogs || !dayLogs[habitId]) return state;
  const nextCount = dayLogs[habitId].count - 1;
  const nextDayLogs = { ...dayLogs };
  if (nextCount <= 0) {
    delete nextDayLogs[habitId];
  } else {
    nextDayLogs[habitId] = {
      count: nextCount,
      lastLoggedAt: nowIso,
    };
  }
  const nextLogsByDate = { ...state.logsByDate };
  if (Object.keys(nextDayLogs).length === 0) {
    delete nextLogsByDate[ymd];
  } else {
    nextLogsByDate[ymd] = nextDayLogs;
  }
  return {
    ...state,
    logsByDate: nextLogsByDate,
  };
}

export function clearBadHabitOnDate(
  state: BadHabitsState,
  habitId: string,
  ymd: string
): BadHabitsState {
  const dayLogs = state.logsByDate[ymd];
  if (!dayLogs || !dayLogs[habitId]) return state;
  const nextDayLogs = { ...dayLogs };
  delete nextDayLogs[habitId];
  const nextLogsByDate = { ...state.logsByDate };
  if (Object.keys(nextDayLogs).length === 0) {
    delete nextLogsByDate[ymd];
  } else {
    nextLogsByDate[ymd] = nextDayLogs;
  }
  return {
    ...state,
    logsByDate: nextLogsByDate,
  };
}

/**
 * Counts consecutive avoided days up to `targetYmd` (since habit creation date, capped at 365 days).
 * Unlogged dates automatically count as avoided.
 */
export function computeAvoidedStreakDays(
  state: BadHabitsState,
  habit: BadHabitItem,
  targetYmd: string
): number {
  if (!isValidYmd(targetYmd)) return 0;
  const createdYmd = habit.createdAt.slice(0, 10);
  const floorYmd = isValidYmd(createdYmd) ? createdYmd : targetYmd;
  if (targetYmd < floorYmd) return 0;

  let streak = 0;
  let cursor = targetYmd;
  for (let i = 0; i < 365; i++) {
    if (cursor < floorYmd) break;
    if (getBadHabitStatusOnDate(state, habit.id, cursor) === 'did_it') {
      break;
    }
    streak += 1;
    cursor = shiftYmd(cursor, -1);
  }
  return streak;
}

export function computeBadHabitStreakStats(
  state: BadHabitsState,
  habit: BadHabitItem,
  targetYmd: string
): { currentStreak: number; highestStreak: number } {
  const currentStreak = computeAvoidedStreakDays(state, habit, targetYmd);
  if (!isValidYmd(targetYmd)) {
    return { currentStreak: 0, highestStreak: 0 };
  }
  const createdYmd = habit.createdAt.slice(0, 10);
  const floorYmd = isValidYmd(createdYmd) ? createdYmd : targetYmd;
  if (targetYmd < floorYmd) {
    return { currentStreak: 0, highestStreak: 0 };
  }

  let running = 0;
  let highestStreak = currentStreak;
  let cursor = floorYmd;
  for (let i = 0; i < 730; i++) {
    if (cursor > targetYmd) break;
    if (getBadHabitStatusOnDate(state, habit.id, cursor) === 'did_it') {
      running = 0;
    } else {
      running += 1;
      if (running > highestStreak) {
        highestStreak = running;
      }
    }
    cursor = shiftYmd(cursor, 1);
  }

  return { currentStreak, highestStreak };
}

export function addBadHabitItem(
  state: BadHabitsState,
  name: string,
  note?: string,
  now = new Date()
): BadHabitsState {
  const cleanName = name.trim().slice(0, 60);
  if (!cleanName) return state;
  const cleanNote = note?.trim().slice(0, 140);
  const newItem: BadHabitItem = {
    id: `bh_${now.getTime()}_${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    ...(cleanNote ? { note: cleanNote } : {}),
    createdAt: now.toISOString(),
  };
  return {
    ...state,
    enabled: true,
    habits: [...state.habits, newItem],
  };
}

export function updateBadHabitItem(
  state: BadHabitsState,
  habitId: string,
  updates: { name: string; note?: string }
): BadHabitsState {
  const cleanName = updates.name.trim().slice(0, 60);
  if (!cleanName) return state;
  const cleanNote = updates.note?.trim().slice(0, 140);
  return {
    ...state,
    habits: state.habits.map((h) =>
      h.id === habitId
        ? {
            ...h,
            name: cleanName,
            ...(cleanNote ? { note: cleanNote } : { note: undefined }),
          }
        : h
    ),
  };
}

export function removeBadHabitItem(state: BadHabitsState, habitId: string): BadHabitsState {
  const nextLogs: Record<string, Record<string, BadHabitOccurrenceLog>> = {};
  for (const [ymd, dayMap] of Object.entries(state.logsByDate)) {
    const copy = { ...dayMap };
    delete copy[habitId];
    if (Object.keys(copy).length > 0) {
      nextLogs[ymd] = copy;
    }
  }
  return {
    ...state,
    habits: state.habits.filter((h) => h.id !== habitId),
    logsByDate: nextLogs,
  };
}
