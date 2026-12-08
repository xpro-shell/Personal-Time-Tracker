import { ActiveSession, CustomHabit, HabitTrackingModeType, SubHabitItem, TimeEntry } from '../types/tracker';
import { sanitizeHabitModeHistory } from './habitModes';
import {
  formatLocalYMD,
  getEntryAssignedDate,
  getSessionAssignedDate,
  getSessionElapsedMs,
  isValidYmd,
  parseLocalYmd,
  shiftYmd,
} from './sessionRollover';

const RESERVED_SHORTCODES = new Set(['study', 'break', 'sleep', 'content', 'desk', 'life', 'music']);
const GENERIC_SHORTCODES = new Set(['', 'gym', 'habit', 'custom']);

export type HabitTrackingMode = HabitTrackingModeType;
export type HabitFrequency = 'daily' | 'weekly';

export function getHabitFrequency(habit?: Pick<CustomHabit, 'targetFrequency'> | null): HabitFrequency {
  return habit?.targetFrequency === 'weekly' ? 'weekly' : 'daily';
}

export function getHabitPeriodBounds(
  targetYmd: string,
  frequency: HabitFrequency
): { startYmd: string; endYmd: string } {
  const anchor = isValidYmd(targetYmd) ? targetYmd : formatLocalYMD(new Date());
  if (frequency !== 'weekly') {
    return { startYmd: anchor, endYmd: anchor };
  }
  const d = parseLocalYmd(anchor);
  const dow = d.getDay(); // 0=Sun .. 6=Sat
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diffToMonday);
  const startYmd = formatLocalYMD(monday);
  return {
    startYmd,
    endYmd: shiftYmd(startYmd, 6),
  };
}

export function generateUniqueHabitId(existingHabits: CustomHabit[] = []): string {
  const existingIds = new Set(existingHabits.map((h) => h.id));
  let candidate = `habit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  while (existingIds.has(candidate)) {
    candidate = `habit_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }
  return candidate;
}

export function generateUniqueShortcode(
  name: string,
  existingHabits: CustomHabit[] = [],
  excludeHabitId?: string
): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 20);

  let base = slug || 'custom-habit';
  if (RESERVED_SHORTCODES.has(base) || GENERIC_SHORTCODES.has(base)) {
    base = `habit-${base}`;
  }

  const taken = new Set(
    existingHabits
      .filter((h) => h.id !== excludeHabitId)
      .map((h) => (h.shortcode || '').trim().toLowerCase())
      .filter(Boolean)
  );

  let candidate = base;
  let counter = 2;
  while (taken.has(candidate.toLowerCase()) || RESERVED_SHORTCODES.has(candidate.toLowerCase())) {
    candidate = `${base}-${counter}`;
    counter += 1;
  }
  return candidate;
}

export function sanitizeSubHabits(raw: unknown): SubHabitItem[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  const seen = new Set<string>();
  const result: SubHabitItem[] = [];
  for (let i = 0; i < raw.length && result.length < 20; i++) {
    const item = raw[i] as Record<string, unknown> | null | undefined;
    if (!item || typeof item !== 'object') continue;
    const title = typeof item.title === 'string' ? item.title.trim().slice(0, 100) : '';
    if (!title) continue;
    let id = typeof item.id === 'string' ? item.id.trim() : '';
    if (!id || seen.has(id)) {
      id = `sh_${i + 1}_${Math.random().toString(36).slice(2, 6)}`;
    }
    seen.add(id);
    const description =
      typeof item.description === 'string' ? item.description.trim().slice(0, 300) : '';
    result.push({
      id,
      title,
      ...(description ? { description } : {}),
    });
  }
  return result;
}

export function normalizeAndDeduplicateHabits(habits: CustomHabit[]): CustomHabit[] {
  if (!Array.isArray(habits)) return [];
  const seenIds = new Set<string>();
  const normalized: CustomHabit[] = [];

  for (const raw of habits) {
    if (!raw || typeof raw.name !== 'string') continue;

    let safeId = typeof raw.id === 'string' ? raw.id.trim() : '';
    if (!safeId || seenIds.has(safeId)) {
      safeId = generateUniqueHabitId([...habits, ...normalized]);
    }
    seenIds.add(safeId);

    const trackingMode: HabitTrackingMode =
      raw.trackingMode === 'tick' ||
      raw.trackingMode === 'counter' ||
      raw.trackingMode === 'subhabits'
        ? raw.trackingMode
        : 'timed';
    const frequencyPatch =
      raw.targetFrequency === 'weekly' || raw.targetFrequency === 'daily'
        ? { targetFrequency: raw.targetFrequency }
        : {};
    const descriptionText =
      typeof raw.description === 'string' ? raw.description.trim().slice(0, 400) : '';
    const descriptionPatch = descriptionText ? { description: descriptionText } : {};
    const cleanedSubHabits = sanitizeSubHabits(raw.subHabits);
    const subHabitsPatch = cleanedSubHabits.length > 0 ? { subHabits: cleanedSubHabits } : {};
    const cleanedHistory = sanitizeHabitModeHistory(raw.modeHistory);
    const modeHistoryPatch = cleanedHistory.length > 0 ? { modeHistory: cleanedHistory } : {};

    const {
      modeHistory: _dropHistory,
      description: _dropDesc,
      subHabits: _dropSubs,
      ...restRaw
    } = raw;

    if (trackingMode === 'tick') {
      normalized.push({
        ...restRaw,
        ...frequencyPatch,
        ...descriptionPatch,
        ...subHabitsPatch,
        ...modeHistoryPatch,
        id: safeId,
        trackingMode: 'tick',
        defaultDurationHours: 0,
        dailyTargetMinutes: 0,
      });
    } else if (trackingMode === 'subhabits') {
      normalized.push({
        ...restRaw,
        ...frequencyPatch,
        ...descriptionPatch,
        ...subHabitsPatch,
        ...modeHistoryPatch,
        id: safeId,
        trackingMode: 'subhabits',
        defaultDurationHours: 0,
        dailyTargetMinutes: 0,
      });
    } else if (trackingMode === 'counter') {
      const targetCount = Math.max(1, Math.round(Number(raw.dailyTargetCount) || 1));
      const unitLabel = (raw.unitLabel || '').trim() || 'times';
      normalized.push({
        ...restRaw,
        ...frequencyPatch,
        ...descriptionPatch,
        ...subHabitsPatch,
        ...modeHistoryPatch,
        id: safeId,
        trackingMode: 'counter',
        defaultDurationHours: 0,
        dailyTargetMinutes: 0,
        dailyTargetCount: targetCount,
        unitLabel,
      });
    } else {
      const safeTargetMinutes = Math.max(15, Number(raw.dailyTargetMinutes) || 60);
      const safeHours =
        typeof raw.defaultDurationHours === 'number' &&
        Number.isFinite(raw.defaultDurationHours) &&
        raw.defaultDurationHours > 0
          ? raw.defaultDurationHours
          : Number((safeTargetMinutes / 60).toFixed(2));
      normalized.push({
        ...restRaw,
        ...frequencyPatch,
        ...descriptionPatch,
        ...subHabitsPatch,
        ...modeHistoryPatch,
        id: safeId,
        trackingMode: 'timed',
        dailyTargetMinutes: safeTargetMinutes,
        defaultDurationHours: safeHours,
      });
    }
  }

  return normalized;
}

/**
 * Resolves a TimeEntry strictly to the CustomHabit it belongs to.
 * - Non-habit core entry types (study, content, break, sleep, life, desk, day_boundary) never match custom habits.
 * - When entry.habitId is present, matching is strictly by ID — zero cross-fallback to entry.type or topic.
 * - Legacy entries lacking entry.habitId only match when unambiguous (unique exact name or unique non-generic shortcode).
 */
export function findHabitForEntry(
  entry: Pick<TimeEntry, 'type' | 'habitId' | 'topic'>,
  habits: CustomHabit[]
): CustomHabit | null {
  if (!entry || !Array.isArray(habits) || habits.length === 0) return null;
  if (entry.type !== 'habit' && entry.type !== 'music') return null;

  if (entry.habitId) {
    return habits.find((h) => h.id === entry.habitId) || null;
  }

  if (entry.type === 'music') {
    const defaultMusic = habits.find((h) => h.id === 'music' && h.entryType === 'music');
    if (defaultMusic) return defaultMusic;
    const musicHabits = habits.filter((h) => h.entryType === 'music');
    return musicHabits.length === 1 ? musicHabits[0] : null;
  }

  // Legacy 'habit' entry missing habitId: require an unambiguous match.
  const topicLower = (entry.topic || '').trim().toLowerCase();
  if (!topicLower) return null;

  const exactNameMatches = habits.filter(
    (h) => h.entryType === 'habit' && h.name.trim().toLowerCase() === topicLower
  );
  if (exactNameMatches.length === 1) {
    return exactNameMatches[0];
  }
  if (exactNameMatches.length > 1) {
    return null;
  }

  const shortcodeMatches = habits.filter((h) => {
    if (h.entryType !== 'habit') return false;
    const sc = (h.shortcode || '').trim().toLowerCase();
    if (!sc || GENERIC_SHORTCODES.has(sc) || RESERVED_SHORTCODES.has(sc)) return false;
    return topicLower === sc || topicLower.startsWith(`${sc} `);
  });
  if (shortcodeMatches.length === 1) {
    return shortcodeMatches[0];
  }

  return null;
}

export function entryMatchesHabit(
  entry: Pick<TimeEntry, 'type' | 'habitId' | 'topic'>,
  habit: CustomHabit,
  allHabits: CustomHabit[] = [habit]
): boolean {
  if (!entry || !habit) return false;
  if (entry.habitId) {
    return entry.habitId === habit.id;
  }
  const matched = findHabitForEntry(entry, allHabits);
  return matched?.id === habit.id;
}

export function activeSessionMatchesHabit(
  session: ActiveSession | null | undefined,
  habit: CustomHabit,
  allHabits: CustomHabit[] = [habit]
): boolean {
  if (!session || !habit) return false;
  if (session.habitId) {
    return session.habitId === habit.id;
  }
  const matched = findHabitForEntry(
    { type: session.type, habitId: session.habitId, topic: session.topic },
    allHabits
  );
  return matched?.id === habit.id;
}

export function getEntryTrackingMode(
  entry: Pick<
    TimeEntry,
    | 'type'
    | 'habitId'
    | 'topic'
    | 'trackingMode'
    | 'action'
    | 'durationMinutes'
    | 'habitAmount'
    | 'amount'
    | 'completedSubHabitIds'
  >,
  habits: CustomHabit[] = []
): HabitTrackingMode {
  if (
    entry.trackingMode === 'counter' ||
    entry.trackingMode === 'tick' ||
    entry.trackingMode === 'timed' ||
    entry.trackingMode === 'subhabits'
  ) {
    return entry.trackingMode;
  }
  if (Array.isArray(entry.completedSubHabitIds)) {
    return 'subhabits';
  }
  const matched = findHabitForEntry(entry, habits);
  if (matched?.trackingMode === 'counter') {
    if (
      typeof entry.habitAmount === 'number' ||
      typeof entry.amount === 'number' ||
      entry.durationMinutes === 0 ||
      (entry.action === 'tick' && (!entry.durationMinutes || entry.durationMinutes === 15))
    ) {
      return 'counter';
    }
  }
  if (matched?.trackingMode === 'tick') {
    if (
      entry.durationMinutes === 0 ||
      (entry.action === 'tick' && (!entry.durationMinutes || entry.durationMinutes === 15))
    ) {
      return 'tick';
    }
  }
  if (matched?.trackingMode === 'subhabits' && entry.durationMinutes === 0) {
    return 'subhabits';
  }
  return 'timed';
}

export function isNonTimedHabitEntry(
  entry: Pick<
    TimeEntry,
    | 'type'
    | 'habitId'
    | 'topic'
    | 'trackingMode'
    | 'action'
    | 'durationMinutes'
    | 'habitAmount'
    | 'amount'
    | 'completedSubHabitIds'
  >,
  habits: CustomHabit[] = []
): boolean {
  const mode = getEntryTrackingMode(entry, habits);
  return mode === 'counter' || mode === 'tick' || mode === 'subhabits';
}

export function getEntryCounterAmount(
  entry: Pick<TimeEntry, 'habitAmount' | 'amount'>
): number {
  if (
    typeof entry.habitAmount === 'number' &&
    Number.isFinite(entry.habitAmount) &&
    entry.habitAmount > 0
  ) {
    return entry.habitAmount;
  }
  if (typeof entry.amount === 'number' && Number.isFinite(entry.amount) && entry.amount > 0) {
    return entry.amount;
  }
  return 1;
}

export function getEffectiveEntryDurationMinutes(
  entry: Pick<
    TimeEntry,
    | 'type'
    | 'habitId'
    | 'topic'
    | 'trackingMode'
    | 'action'
    | 'durationMinutes'
    | 'habitAmount'
    | 'amount'
    | 'completedSubHabitIds'
    | 'startTime'
    | 'endTime'
  >,
  habits: CustomHabit[] = []
): number {
  if (!entry || entry.type === 'day_boundary') return 0;
  if (isNonTimedHabitEntry(entry, habits)) return 0;

  if (typeof entry.durationMinutes === 'number' && Number.isFinite(entry.durationMinutes)) {
    return entry.durationMinutes > 0 ? entry.durationMinutes : 0;
  }

  if (entry.startTime && entry.endTime) {
    const startMs = Date.parse(entry.startTime);
    const endMs = Date.parse(entry.endTime);
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs) {
      return Math.max(1, Math.round((endMs - startMs) / 60000));
    }
  }

  if (entry.type === 'music' && entry.action === 'tick' && !entry.endTime) {
    return 180;
  }
  if (entry.type === 'sleep' && entry.action === 'tick' && !entry.endTime) {
    return 480;
  }
  return 0;
}

export interface HabitDailyProgress {
  mode: HabitTrackingMode;
  frequency: HabitFrequency;
  periodStartYmd: string;
  periodEndYmd: string;
  completed: boolean;
  hasAnyActivity: boolean;
  completedMinutes: number;
  completedCount: number;
  targetMinutes: number;
  targetCount: number;
  subHabitDone?: number;
  subHabitTotal?: number;
  subHabitPct?: number;
  completedSubHabitIds?: string[];
}

export function getHabitEntriesInPeriod(
  habit: CustomHabit,
  entries: TimeEntry[],
  targetYmd: string,
  allHabits: CustomHabit[] = [habit]
): TimeEntry[] {
  const frequency = getHabitFrequency(habit);
  const { startYmd, endYmd } = getHabitPeriodBounds(targetYmd, frequency);
  return entries.filter((e) => {
    if (!e || e.type === 'day_boundary') return false;
    const assigned = getEntryAssignedDate(e);
    if (!assigned || assigned < startYmd || assigned > endYmd) return false;
    return entryMatchesHabit(e, habit, allHabits);
  });
}

export function getHabitProgressOnDate(
  habit: CustomHabit,
  entries: TimeEntry[],
  targetYmd: string,
  allHabits: CustomHabit[] = [habit],
  activeSession?: ActiveSession | null,
  nowMs = Date.now()
): HabitDailyProgress {
  const mode: HabitTrackingMode = habit.trackingMode || 'timed';
  const frequency = getHabitFrequency(habit);
  const { startYmd: periodStartYmd, endYmd: periodEndYmd } = getHabitPeriodBounds(targetYmd, frequency);
  const targetCount = Math.max(1, Math.round(Number(habit.dailyTargetCount) || 1));
  const targetMinutes = mode === 'timed' ? Math.max(15, Number(habit.dailyTargetMinutes) || 60) : 0;

  const matching = getHabitEntriesInPeriod(habit, entries, targetYmd, allHabits);

  const sessionDate = activeSession ? getSessionAssignedDate(activeSession) : '';
  const isRunningInPeriod =
    Boolean(activeSession) &&
    sessionDate >= periodStartYmd &&
    sessionDate <= periodEndYmd &&
    activeSessionMatchesHabit(activeSession, habit, allHabits);

  if (mode === 'tick') {
    const completed = matching.length >= 1;
    return {
      mode,
      frequency,
      periodStartYmd,
      periodEndYmd,
      completed,
      hasAnyActivity: completed,
      completedMinutes: 0,
      completedCount: matching.length,
      targetMinutes: 0,
      targetCount: 1,
    };
  }

  if (mode === 'subhabits') {
    const defs = Array.isArray(habit.subHabits) ? habit.subHabits : [];
    const validIds = new Set(defs.map((s) => s.id));
    const latestSubEntry = [...matching]
      .reverse()
      .find((e) => e.trackingMode === 'subhabits' || Array.isArray(e.completedSubHabitIds));
    const completedIds = Array.isArray(latestSubEntry?.completedSubHabitIds)
      ? Array.from(new Set(latestSubEntry.completedSubHabitIds.filter((id) => validIds.has(id))))
      : [];
    const subHabitTotal = defs.length;
    const subHabitDone = completedIds.length;
    const subHabitPct =
      subHabitTotal > 0 ? Math.min(100, Math.round((subHabitDone / subHabitTotal) * 100)) : 0;
    const completed = subHabitTotal > 0 && subHabitDone >= subHabitTotal;
    return {
      mode,
      frequency,
      periodStartYmd,
      periodEndYmd,
      completed,
      hasAnyActivity: subHabitDone > 0,
      completedMinutes: 0,
      completedCount: subHabitDone,
      targetMinutes: 0,
      targetCount: Math.max(1, subHabitTotal),
      subHabitDone,
      subHabitTotal,
      subHabitPct,
      completedSubHabitIds: completedIds,
    };
  }

  if (mode === 'counter') {
    const completedCount = matching.reduce((sum, e) => sum + getEntryCounterAmount(e), 0);
    return {
      mode,
      frequency,
      periodStartYmd,
      periodEndYmd,
      completed: completedCount >= targetCount,
      hasAnyActivity: matching.length > 0 && completedCount > 0,
      completedMinutes: 0,
      completedCount,
      targetMinutes: 0,
      targetCount,
    };
  }

  const savedMins = matching.reduce((sum, e) => sum + getEffectiveEntryDurationMinutes(e, allHabits), 0);
  const activeMins = isRunningInPeriod && activeSession
    ? Math.floor(getSessionElapsedMs(activeSession, nowMs) / 60000)
    : 0;
  const completedMinutes = savedMins + activeMins;

  return {
    mode: 'timed',
    frequency,
    periodStartYmd,
    periodEndYmd,
    completed: completedMinutes >= targetMinutes,
    hasAnyActivity: matching.length > 0 || isRunningInPeriod,
    completedMinutes,
    completedCount: matching.length,
    targetMinutes,
    targetCount: 1,
  };
}
