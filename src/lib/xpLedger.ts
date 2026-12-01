import { AchievementItem, CustomHabit, TimeEntry, XpDaySettlement, XpLedgerState } from '../types/tracker';
import { getEffectiveEntryDurationMinutes, getHabitProgressOnDate } from './habitMatching';
import {
  BASE_STUDY_TARGET_MINUTES,
  formatLocalYMD,
  getEntryAssignedDate,
  isFreeDay,
  isValidYmd,
} from './sessionRollover';

export const XP_PER_LEVEL = 300;
export const STUDY_QUOTA_BONUS_XP = 100;
export const SLEEP_DAY_XP = 30;
export const HABIT_DAY_XP = 25;
export const MISSED_WEEKDAY_PENALTY_MAX_XP = 40;
export const ACHIEVEMENT_XP = 25;
export const TUTORIAL_XP = 25;

export interface LevelProgressInfo {
  level: number;
  totalXp: number;
  floorXp: number;
  nextLevelXp: number;
  xpIntoLevel: number;
  xpRemaining: number;
  xpPct: number;
}

export function computeLevelFromTotalXp(totalXp: number): number {
  const safeXp = Number.isFinite(totalXp) ? Math.max(0, totalXp) : 0;
  return Math.max(1, Math.floor(safeXp / XP_PER_LEVEL) + 1);
}

/**
 * Computes consistent XP bar progress when level is monotonic.
 * If XP fell below the nominal floor for the user's current preserved level,
 * displays 0/300 within the preserved level and the remaining XP needed to reach the next level.
 */
export function getLevelProgressInfo(totalXp: number, currentLevel: number): LevelProgressInfo {
  const safeXp = Number.isFinite(totalXp) ? Math.max(0, Math.round(totalXp)) : 0;
  const level = Math.max(1, Math.round(currentLevel || 1), computeLevelFromTotalXp(safeXp));
  const floorXp = (level - 1) * XP_PER_LEVEL;
  const nextLevelXp = level * XP_PER_LEVEL;
  const xpIntoLevel = Math.max(0, Math.min(XP_PER_LEVEL, safeXp - floorXp));
  const xpRemaining = Math.max(0, nextLevelXp - safeXp);
  const xpPct = Math.min(100, Math.max(0, Math.round((xpIntoLevel / XP_PER_LEVEL) * 100)));

  return {
    level,
    totalXp: safeXp,
    floorXp,
    nextLevelXp,
    xpIntoLevel,
    xpRemaining,
    xpPct,
  };
}

export function computeProvisionalStudyXp(entry: TimeEntry): number {
  if (!entry || (entry.type !== 'study' && entry.type !== 'content')) return 0;
  const mins = getEffectiveEntryDurationMinutes(entry);
  if (mins <= 0) return 0;
  return Math.min(60, Math.round(mins * 0.5));
}

export interface DaySettlementInput {
  dateYmd: string;
  entries: TimeEntry[];
  habits: CustomHabit[];
  dayOffDates?: string[];
  hadTrackedActivityBeforeOrOnDay?: boolean;
}

export interface DaySettlementBreakdown {
  sleepXp: number;
  habitsXp: number;
  studyBonusXp: number;
  missedQuotaDeductionXp: number;
  netXp: number;
}

export function computeDaySettlementAward(input: DaySettlementInput): DaySettlementBreakdown {
  const { dateYmd, entries, habits, dayOffDates = [], hadTrackedActivityBeforeOrOnDay = true } = input;
  const dayEntries = entries.filter(
    (e) => e && e.type !== 'day_boundary' && getEntryAssignedDate(e) === dateYmd
  );

  let sleepMinutes = 0;
  let studyMinutes = 0;
  for (const e of dayEntries) {
    const mins = getEffectiveEntryDurationMinutes(e, habits);
    if (e.type === 'sleep') sleepMinutes += mins;
    if (e.type === 'study' || e.type === 'content') studyMinutes += mins;
  }

  const sleepXp = sleepMinutes > 0 ? SLEEP_DAY_XP : 0;

  let habitsCompletedCount = 0;
  for (const habit of habits) {
    const progress = getHabitProgressOnDate(habit, dayEntries, dateYmd, habits);
    if (progress.completed) {
      habitsCompletedCount += 1;
    }
  }
  const habitsXp = habitsCompletedCount * HABIT_DAY_XP;

  const studyBonusXp = studyMinutes >= BASE_STUDY_TARGET_MINUTES ? STUDY_QUOTA_BONUS_XP : 0;

  let missedQuotaDeductionXp = 0;
  if (
    hadTrackedActivityBeforeOrOnDay &&
    !isFreeDay(dateYmd, dayOffDates) &&
    studyMinutes < BASE_STUDY_TARGET_MINUTES
  ) {
    const shortfall = BASE_STUDY_TARGET_MINUTES - studyMinutes;
    missedQuotaDeductionXp = Math.min(
      MISSED_WEEKDAY_PENALTY_MAX_XP,
      Math.max(1, Math.round((shortfall / BASE_STUDY_TARGET_MINUTES) * MISSED_WEEKDAY_PENALTY_MAX_XP))
    );
  }

  const netXp = sleepXp + habitsXp + studyBonusXp - missedQuotaDeductionXp;
  return {
    sleepXp,
    habitsXp,
    studyBonusXp,
    missedQuotaDeductionXp,
    netXp,
  };
}

export interface ReconcileXpLedgerInput {
  entries: TimeEntry[];
  habits: CustomHabit[];
  achievements: AchievementItem[];
  tutorialClaimed: boolean;
  rolledOverDates: string[];
  reconciledDates: string[];
  dayOffDates: string[];
  todayYmd: string;
  currentLedger?: XpLedgerState | null;
  currentTotalXp: number;
  currentLevel: number;
  nowIso?: string;
}

export interface ReconcileXpLedgerResult {
  ledger: XpLedgerState;
  totalXp: number;
  level: number;
  changed: boolean;
}

function shallowNumberRecordEqual(a: Record<string, number>, b: Record<string, number>): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const k of keysA) {
    if (a[k] !== b[k]) return false;
  }
  return true;
}

function daySettlementRecordEqual(
  a: Record<string, XpDaySettlement>,
  b: Record<string, XpDaySettlement>
): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const k of keysA) {
    if (!b[k] || a[k].awardedXp !== b[k].awardedXp) return false;
  }
  return true;
}

export function reconcileXpLedger(input: ReconcileXpLedgerInput): ReconcileXpLedgerResult {
  const {
    entries,
    habits,
    achievements,
    tutorialClaimed,
    rolledOverDates,
    reconciledDates,
    dayOffDates,
    todayYmd,
    currentLedger,
    currentTotalXp,
    currentLevel,
    nowIso = new Date().toISOString(),
  } = input;

  const anchorToday = isValidYmd(todayYmd) ? todayYmd : formatLocalYMD(new Date());
  const isFirstInit = !currentLedger || !currentLedger.initialized;
  const settledFromDate =
    !isFirstInit && isValidYmd(currentLedger?.settledFromDate)
      ? currentLedger!.settledFromDate!
      : anchorToday;

  const existingEntryXp = currentLedger?.entryXp || {};
  const existingDayXp = currentLedger?.dayXp || {};

  // 1. Provisional XP for completed study/content sessions on or after settledFromDate (or previously tracked in entryXp)
  const nextEntryXp: Record<string, number> = {};
  for (const entry of entries) {
    if (!entry || (entry.type !== 'study' && entry.type !== 'content')) continue;
    const assigned = getEntryAssignedDate(entry);
    const shouldTrack =
      isFirstInit
        ? assigned === anchorToday
        : Boolean(existingEntryXp[entry.id] !== undefined || (isValidYmd(assigned) && assigned >= settledFromDate));
    if (!shouldTrack) continue;
    const xp = computeProvisionalStudyXp(entry);
    if (xp > 0) {
      nextEntryXp[entry.id] = xp;
    }
  }

  // 2. Achievement + Tutorial bonus XP (each tracked entity counts at most once, and deletes reverse cleanly)
  const nextBonusXp: Record<string, number> = {};
  if (tutorialClaimed) {
    nextBonusXp['tutorial:done'] = TUTORIAL_XP;
  }
  for (const ach of achievements) {
    if (!ach || !ach.id) continue;
    nextBonusXp[`ach:${ach.id}`] = ACHIEVEMENT_XP;
  }

  // 3. Baseline preservation on first migration from legacy profile totalXp/level
  let baselineXp = currentLedger?.baselineXp ?? 0;
  if (isFirstInit) {
    const initialTrackedSum =
      Object.values(nextEntryXp).reduce((s, v) => s + v, 0) +
      Object.values(nextBonusXp).reduce((s, v) => s + v, 0);
    baselineXp = Math.round((currentTotalXp || 0) - initialTrackedSum);
  }

  // 4. Deterministic Idempotent Day-End Settlement for completed past days
  const earliestEntryDate = entries.reduce<string | null>((min, e) => {
    const d = e && e.type !== 'day_boundary' ? getEntryAssignedDate(e) : '';
    if (!isValidYmd(d)) return min;
    return !min || d < min ? d : min;
  }, null);

  const candidateDates = new Set<string>();
  for (const d of rolledOverDates) {
    if (isValidYmd(d) && d < anchorToday && (d >= settledFromDate || Boolean(existingDayXp[d]))) {
      candidateDates.add(d);
    }
  }
  for (const d of reconciledDates) {
    if (isValidYmd(d) && d < anchorToday && (d >= settledFromDate || Boolean(existingDayXp[d]))) {
      candidateDates.add(d);
    }
  }
  for (const d of Object.keys(existingDayXp)) {
    if (isValidYmd(d) && d < anchorToday) {
      candidateDates.add(d);
    }
  }

  const nextDayXp: Record<string, XpDaySettlement> = {};
  const sortedDates = Array.from(candidateDates).sort();
  for (const d of sortedDates) {
    const hadTrackedActivityBeforeOrOnDay = Boolean(
      earliestEntryDate && earliestEntryDate <= d
    );
    const breakdown = computeDaySettlementAward({
      dateYmd: d,
      entries,
      habits,
      dayOffDates,
      hadTrackedActivityBeforeOrOnDay,
    });
    const prevRecord = existingDayXp[d];
    nextDayXp[d] = {
      awardedXp: breakdown.netXp,
      settledAt: prevRecord && prevRecord.awardedXp === breakdown.netXp ? prevRecord.settledAt : nowIso,
    };
  }

  const totalEntryXp = Object.values(nextEntryXp).reduce((s, v) => s + v, 0);
  const totalDayXp = Object.values(nextDayXp).reduce((s, v) => s + v.awardedXp, 0);
  const totalBonusXp = Object.values(nextBonusXp).reduce((s, v) => s + v, 0);

  const nextTotalXp = Math.max(0, Math.round(baselineXp + totalEntryXp + totalDayXp + totalBonusXp));
  const nextLevel = Math.max(1, currentLevel || 1, computeLevelFromTotalXp(nextTotalXp));

  const nextLedger: XpLedgerState = {
    version: 1,
    initialized: true,
    baselineXp,
    settledFromDate,
    entryXp: nextEntryXp,
    dayXp: nextDayXp,
    bonusXp: nextBonusXp,
  };

  const ledgerChanged =
    isFirstInit ||
    currentLedger?.baselineXp !== nextLedger.baselineXp ||
    currentLedger?.settledFromDate !== nextLedger.settledFromDate ||
    !shallowNumberRecordEqual(existingEntryXp, nextLedger.entryXp) ||
    !daySettlementRecordEqual(existingDayXp, nextLedger.dayXp) ||
    !shallowNumberRecordEqual(currentLedger?.bonusXp || {}, nextLedger.bonusXp);

  const profileChanged = nextTotalXp !== Math.round(currentTotalXp || 0) || nextLevel !== Math.round(currentLevel || 1);

  return {
    ledger: nextLedger,
    totalXp: nextTotalXp,
    level: nextLevel,
    changed: ledgerChanged || profileChanged,
  };
}
