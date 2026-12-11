import { CustomHabit, TimeEntry } from '../types/tracker';
import {
  entryMatchesHabit,
  getEffectiveEntryDurationMinutes,
  getEntryTrackingMode,
  getHabitFrequency,
  getHabitPeriodBounds,
} from './habitMatching';
import {
  formatLocalYMD,
  getEntryAssignedDate,
  isFreeDay,
  isValidYmd,
  shiftYmd,
} from './sessionRollover';

export const STREAK_MIN_STUDY_MINUTES = 60;
export const STREAK_MIN_OVERALL_MINUTES = 120;

export interface ActivityStreakStats {
  currentStreak: number;
  highestStreak: number;
  unit: 'd' | 'w';
  scopeLabel: string;
}

export type CoreStreakActivityType = 'study' | 'sleep' | 'break' | 'life' | 'desk';

function getSafeDurationMinutes(entry: TimeEntry): number {
  if (
    typeof entry.durationMinutes === 'number' &&
    Number.isFinite(entry.durationMinutes) &&
    entry.durationMinutes > 0
  ) {
    return entry.durationMinutes;
  }
  if (entry.startTime && entry.endTime) {
    const startMs = Date.parse(entry.startTime);
    const endMs = Date.parse(entry.endTime);
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs) {
      return Math.round((endMs - startMs) / 60000);
    }
  }
  return 0;
}

function buildDisciplineQualificationData(
  entries: TimeEntry[] | null | undefined,
  todayYmd: string
): {
  anchorToday: string;
  earliestYmd: string | null;
  dayQualifies: (ymd: string) => boolean;
} {
  const anchorToday = isValidYmd(todayYmd) ? todayYmd : formatLocalYMD(new Date());
  if (!Array.isArray(entries) || entries.length === 0) {
    return { anchorToday, earliestYmd: null, dayQualifies: () => false };
  }

  const dailyStudyMinutes = new Map<string, number>();
  const dailyOverallMinutes = new Map<string, number>();
  let earliestYmd: string | null = null;

  for (const entry of entries) {
    if (!entry || entry.type === 'day_boundary') continue;
    const assigned = getEntryAssignedDate(entry);
    if (!assigned || !isValidYmd(assigned) || assigned > anchorToday) continue;

    if (entry.type === 'study' || entry.type === 'content') {
      const mins = getSafeDurationMinutes(entry);
      if (mins <= 0) continue;
      dailyStudyMinutes.set(assigned, (dailyStudyMinutes.get(assigned) || 0) + mins);
      dailyOverallMinutes.set(assigned, (dailyOverallMinutes.get(assigned) || 0) + mins);
      if (!earliestYmd || assigned < earliestYmd) {
        earliestYmd = assigned;
      }
    } else if (entry.type === 'habit' || entry.type === 'music' || entry.type === 'desk') {
      const mins = getSafeDurationMinutes(entry);
      if (mins <= 0) continue;
      dailyOverallMinutes.set(assigned, (dailyOverallMinutes.get(assigned) || 0) + mins);
      if (!earliestYmd || assigned < earliestYmd) {
        earliestYmd = assigned;
      }
    }
  }

  const dayQualifies = (ymd: string): boolean => {
    const studyMins = dailyStudyMinutes.get(ymd) || 0;
    const overallMins = dailyOverallMinutes.get(ymd) || 0;
    return studyMins >= STREAK_MIN_STUDY_MINUTES || overallMins >= STREAK_MIN_OVERALL_MINUTES;
  };

  return { anchorToday, earliestYmd, dayQualifies };
}

/**
 * Computes the user's consecutive discipline streak dynamically from stored entries.
 * Harder qualification rule:
 * - A day qualifies when either Focus/Study + Content >= 60m OR combined logged productive/activity
 *   hours (Study, Content, Desk, Habits, Music) >= 120m.
 * - If today hasn't reached the minimum yet, the streak checks from yesterday
 *   so an active streak is not broken mid-day before logging.
 * - Saturday, Sunday, and any marked Day Off dates with no qualifying hours are skipped (neither break nor add).
 */
export function computeCurrentStreak(
  entries: TimeEntry[] | null | undefined,
  todayYmd: string,
  dayOffDates?: string[]
): number {
  const { anchorToday, earliestYmd, dayQualifies } = buildDisciplineQualificationData(
    entries,
    todayYmd
  );
  if (!earliestYmd) return 0;

  let streak = 0;
  let cursor = shiftYmd(anchorToday, -1);

  if (dayQualifies(anchorToday)) {
    streak += 1;
  }

  while (cursor >= earliestYmd) {
    const freeDay = isFreeDay(cursor, dayOffDates);

    if (dayQualifies(cursor)) {
      streak += 1;
    } else if (!freeDay) {
      break;
    }

    cursor = shiftYmd(cursor, -1);
  }

  return streak;
}

/**
 * Computes both current and all-time highest discipline streak using the exact same
 * weekend/Day-Off skip rules as computeCurrentStreak.
 */
export function computeDisciplineStreakStats(
  entries: TimeEntry[] | null | undefined,
  todayYmd: string,
  dayOffDates?: string[]
): ActivityStreakStats {
  const { anchorToday, earliestYmd, dayQualifies } = buildDisciplineQualificationData(
    entries,
    todayYmd
  );
  const currentStreak = computeCurrentStreak(entries, anchorToday, dayOffDates);

  if (!earliestYmd) {
    return {
      currentStreak: 0,
      highestStreak: 0,
      unit: 'd',
      scopeLabel: 'Focus Streak',
    };
  }

  let running = 0;
  let highestStreak = currentStreak;
  let cursor = earliestYmd;
  let guard = 0;

  while (cursor <= anchorToday && guard < 5000) {
    if (dayQualifies(cursor)) {
      running += 1;
      if (running > highestStreak) {
        highestStreak = running;
      }
    } else if (!isFreeDay(cursor, dayOffDates)) {
      running = 0;
    }
    cursor = shiftYmd(cursor, 1);
    guard += 1;
  }

  return {
    currentStreak,
    highestStreak,
    unit: 'd',
    scopeLabel: 'Focus Streak',
  };
}

function summarizeConsecutivePeriodSet(
  activePeriods: Set<string>,
  anchorPeriod: string,
  stepDays: 1 | 7
): { currentStreak: number; highestStreak: number } {
  if (activePeriods.size === 0) {
    return { currentStreak: 0, highestStreak: 0 };
  }

  const sorted = Array.from(activePeriods).sort();
  let highestStreak = 0;
  let run = 0;
  let prev = '';

  for (const period of sorted) {
    if (prev && shiftYmd(prev, stepDays) === period) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > highestStreak) {
      highestStreak = run;
    }
    prev = period;
  }

  const prevPeriod = shiftYmd(anchorPeriod, -stepDays);
  let currentStreak = 0;
  if (activePeriods.has(anchorPeriod) || activePeriods.has(prevPeriod)) {
    let cursor = activePeriods.has(anchorPeriod) ? anchorPeriod : prevPeriod;
    let guard = 0;
    while (activePeriods.has(cursor) && guard < 5000) {
      currentStreak += 1;
      cursor = shiftYmd(cursor, -stepDays);
      guard += 1;
    }
  }

  if (currentStreak > highestStreak) {
    highestStreak = currentStreak;
  }

  return { currentStreak, highestStreak };
}

/**
 * Computes current + highest streak for built-in Day Flow activities
 * (`study`, `sleep`, `break`, `life`, `desk`).
 * - `study` and `desk` honor the core Focus/Discipline streak rules (including Day Off / weekends).
 * - `sleep`, `break`, and `life` measure consecutive calendar days with a valid logged session.
 */
export function computeCoreActivityStreakStats(
  type: CoreStreakActivityType,
  entries: TimeEntry[] | null | undefined,
  todayYmd: string,
  options?: {
    habits?: CustomHabit[];
    dayOffDates?: string[];
  }
): ActivityStreakStats {
  const anchorToday = isValidYmd(todayYmd) ? todayYmd : formatLocalYMD(new Date());

  if (type === 'study' || type === 'desk') {
    const base = computeDisciplineStreakStats(entries, anchorToday, options?.dayOffDates);
    return {
      ...base,
      scopeLabel: type === 'desk' ? 'Desk Streak' : 'Study Streak',
    };
  }

  const scopeLabel =
    type === 'sleep' ? 'Sleep Streak' : type === 'break' ? 'Break Streak' : 'Life Streak';

  if (!Array.isArray(entries) || entries.length === 0) {
    return { currentStreak: 0, highestStreak: 0, unit: 'd', scopeLabel };
  }

  const habits = options?.habits || [];
  const activeDates = new Set<string>();

  for (const entry of entries) {
    if (!entry || entry.type !== type) continue;
    const assigned = getEntryAssignedDate(entry);
    if (!assigned || !isValidYmd(assigned) || assigned > anchorToday) continue;

    const mins = getEffectiveEntryDurationMinutes(entry, habits);
    if (mins > 0 || getSafeDurationMinutes(entry) > 0) {
      activeDates.add(assigned);
    }
  }

  const { currentStreak, highestStreak } = summarizeConsecutivePeriodSet(
    activeDates,
    anchorToday,
    1
  );

  return {
    currentStreak,
    highestStreak,
    unit: 'd',
    scopeLabel,
  };
}

function entryHasQualifyingHabitActivity(entry: TimeEntry, allHabits: CustomHabit[]): boolean {
  const mode = getEntryTrackingMode(entry, allHabits);
  if (mode === 'subhabits') {
    return Array.isArray(entry.completedSubHabitIds) && entry.completedSubHabitIds.length > 0;
  }
  if (mode === 'timed') {
    return getEffectiveEntryDurationMinutes(entry, allHabits) > 0 || getSafeDurationMinutes(entry) > 0;
  }
  if (mode === 'counter') {
    const amount =
      typeof entry.habitAmount === 'number'
        ? entry.habitAmount
        : typeof entry.amount === 'number'
        ? entry.amount
        : 1;
    return Number.isFinite(amount) && amount > 0;
  }
  // Tick / check-off
  return true;
}

/**
 * Computes current + highest streak for any custom habit across all 4 tracking modes
 * (`timed`, `tick`, `counter`, `subhabits`) and both `daily` and `weekly` frequencies.
 */
export function computeHabitStreakStats(
  habit: CustomHabit,
  entries: TimeEntry[] | null | undefined,
  todayYmd: string,
  allHabits: CustomHabit[] = [habit]
): ActivityStreakStats {
  const anchorToday = isValidYmd(todayYmd) ? todayYmd : formatLocalYMD(new Date());
  const frequency = getHabitFrequency(habit);
  const isWeekly = frequency === 'weekly';
  const unit: 'd' | 'w' = isWeekly ? 'w' : 'd';
  const scopeLabel = `${habit.name} Streak`;

  if (!Array.isArray(entries) || entries.length === 0) {
    return { currentStreak: 0, highestStreak: 0, unit, scopeLabel };
  }

  const anchorPeriod = isWeekly
    ? getHabitPeriodBounds(anchorToday, 'weekly').startYmd
    : anchorToday;

  const activePeriods = new Set<string>();

  for (const entry of entries) {
    if (!entry || entry.type === 'day_boundary') continue;
    if (!entryMatchesHabit(entry, habit, allHabits)) continue;
    const assigned = getEntryAssignedDate(entry);
    if (!assigned || !isValidYmd(assigned) || assigned > anchorToday) continue;

    if (!entryHasQualifyingHabitActivity(entry, allHabits)) continue;

    const periodKey = isWeekly
      ? getHabitPeriodBounds(assigned, 'weekly').startYmd
      : assigned;
    if (periodKey <= anchorPeriod) {
      activePeriods.add(periodKey);
    }
  }

  const { currentStreak, highestStreak } = summarizeConsecutivePeriodSet(
    activePeriods,
    anchorPeriod,
    isWeekly ? 7 : 1
  );

  return {
    currentStreak,
    highestStreak,
    unit,
    scopeLabel,
  };
}
