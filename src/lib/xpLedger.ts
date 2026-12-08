import { AchievementItem, CustomHabit, TimeEntry, XpDaySettlement, XpLedgerState } from '../types/tracker';
import { getEffectiveEntryDurationMinutes, getHabitProgressOnDate } from './habitMatching';
import {
  BASE_BREAK_QUOTA_MINUTES,
  BASE_STUDY_TARGET_MINUTES,
  formatLocalYMD,
  getEntryAssignedDate,
  isFreeDay,
  isValidYmd,
  shiftYmd,
} from './sessionRollover';
import { computeCurrentStreak } from './streak';

export const XP_PER_LEVEL = 600;
export const MIN_XP_FLOOR = -100;
export const INACTIVE_DAY_DECAY_RATE = 0.6;
export const ZERO_XP_INACTIVE_DEBT_STEP = 35;

export const PRESENCE_XP_PER_HOUR = 1.25; // 1 XP after 48m, scales gently 1–2 XP/hr
export const STUDY_QUOTA_BONUS_XP = 45;
export const SLEEP_DAY_XP = 20;
export const HABIT_DAY_XP = 15;
export const MISSED_WEEKDAY_PENALTY_MAX_XP = 25;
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
  isInDebt: boolean;
  debtXp: number;
}

export interface PiggybankDayEstimate {
  dateYmd: string;
  totalPendingXp: number;
  loggedHoursXp: number;
  activityBonusXp: number;
  streakBonusXp: number;
  presenceXp: number;
  presenceMinutes: number;
  totalLoggedMinutes: number;
  studyMinutes: number;
  otherActivityMinutes: number;
  streakDays: number;
  streakMultiplierPct: number;
  wasInactiveDay: boolean;
}

export function clampTotalXp(xp: number): number {
  if (!Number.isFinite(xp)) return 0;
  return Math.max(MIN_XP_FLOOR, Math.round(xp));
}

export function computeLevelFromTotalXp(totalXp: number): number {
  const safeXp = Number.isFinite(totalXp) ? Math.max(0, totalXp) : 0;
  return Math.max(1, Math.floor(safeXp / XP_PER_LEVEL) + 1);
}

/**
 * Computes consistent XP bar progress when level is monotonic and totalXp can enter debt down to -100 XP.
 */
export function getLevelProgressInfo(totalXp: number, currentLevel: number): LevelProgressInfo {
  const safeXp = clampTotalXp(totalXp);
  const level = Math.max(1, Math.round(currentLevel || 1), computeLevelFromTotalXp(safeXp));
  const floorXp = (level - 1) * XP_PER_LEVEL;
  const nextLevelXp = level * XP_PER_LEVEL;
  const isInDebt = safeXp < 0;
  const debtXp = isInDebt ? Math.abs(safeXp) : 0;
  const xpIntoLevel = isInDebt ? 0 : Math.max(0, Math.min(XP_PER_LEVEL, safeXp - floorXp));
  const xpRemaining = Math.max(0, nextLevelXp - safeXp);
  const xpPct = isInDebt
    ? 0
    : Math.min(100, Math.max(0, Math.round((xpIntoLevel / XP_PER_LEVEL) * 100)));

  return {
    level,
    totalXp: safeXp,
    floorXp,
    nextLevelXp,
    xpIntoLevel,
    xpRemaining,
    xpPct,
    isInDebt,
    debtXp,
  };
}

export function computeProvisionalStudyXp(entry: TimeEntry): number {
  if (!entry || (entry.type !== 'study' && entry.type !== 'content')) return 0;
  const mins = getEffectiveEntryDurationMinutes(entry);
  if (mins <= 0) return 0;
  return Math.round((mins / 60) * 18);
}

export interface DaySettlementInput {
  dateYmd: string;
  entries: TimeEntry[];
  habits: CustomHabit[];
  dayOffDates?: string[];
  presenceMinutes?: number;
  streakDays?: number;
  hadTrackedActivityBeforeOrOnDay?: boolean;
}

export interface DaySettlementBreakdown {
  sleepXp: number;
  habitsXp: number;
  studyBonusXp: number;
  missedQuotaDeductionXp: number;
  loggedHoursXp: number;
  activityBonusXp: number;
  streakBonusXp: number;
  presenceXp: number;
  totalLoggedMinutes: number;
  netXp: number;
  wasInactiveDay: boolean;
}

/**
 * Evaluates a single calendar day's XP Piggybank accumulation across:
 * - All logged hours (Study/Content, Timed Habits/Music, Desk Presence, Sleep, Life, Break)
 * - Overall logged volume bonus + habit completions (including % of sub-habits)
 * - Slow active app-open presence drip (max ~1–2 XP/hr)
 * - Streak multiplier
 */
export function computeDayPiggybankEstimate(input: DaySettlementInput): PiggybankDayEstimate {
  const {
    dateYmd,
    entries,
    habits,
    presenceMinutes = 0,
    streakDays = 0,
  } = input;

  const dayEntries = entries.filter(
    (e) => e && e.type !== 'day_boundary' && getEntryAssignedDate(e) === dateYmd
  );

  let studyMinutes = 0;
  let sleepMinutes = 0;
  let deskMinutes = 0;
  let habitTimedMinutes = 0;
  let lifeMinutes = 0;
  let breakMinutes = 0;

  for (const e of dayEntries) {
    const mins = getEffectiveEntryDurationMinutes(e, habits);
    if (e.type === 'study' || e.type === 'content') studyMinutes += mins;
    else if (e.type === 'sleep') sleepMinutes += mins;
    else if (e.type === 'desk') deskMinutes += mins;
    else if (e.type === 'habit' || e.type === 'music') habitTimedMinutes += mins;
    else if (e.type === 'life') lifeMinutes += mins;
    else if (e.type === 'break') breakMinutes += mins;
  }

  const totalLoggedMinutes =
    studyMinutes + sleepMinutes + deskMinutes + habitTimedMinutes + lifeMinutes + breakMinutes;
  const otherActivityMinutes = Math.max(0, totalLoggedMinutes - studyMinutes);

  // 1. Hours-based real logging XP across all existing activities
  const studyDepthMultiplier = studyMinutes >= 360 ? 1.4 : studyMinutes >= 240 ? 1.2 : 1;
  const studyHoursXp = (studyMinutes / 60) * 18 * studyDepthMultiplier;
  const habitHoursXp = (habitTimedMinutes / 60) * 14;
  const deskHoursXp = (deskMinutes / 60) * 6;
  const lifeHoursXp = Math.min(15, (lifeMinutes / 60) * 5);

  const loggedHoursXp = Math.round(studyHoursXp + habitHoursXp + deskHoursXp + lifeHoursXp);

  // 2. Activity completion & volume synergy bonuses
  const sleepXp =
    sleepMinutes >= 300 && sleepMinutes <= 600
      ? SLEEP_DAY_XP
      : sleepMinutes > 0
      ? 10
      : 0;

  let habitsXp = 0;
  for (const habit of habits) {
    const progress = getHabitProgressOnDate(habit, dayEntries, dateYmd, habits);
    if (progress.mode === 'subhabits' && progress.subHabitTotal && progress.subHabitTotal > 0) {
      habitsXp += Math.round(((progress.subHabitPct || 0) / 100) * 20);
    } else if (progress.completed) {
      habitsXp += HABIT_DAY_XP;
    } else if (progress.hasAnyActivity && progress.mode === 'counter' && progress.targetCount > 0) {
      const ratio = Math.min(1, progress.completedCount / progress.targetCount);
      habitsXp += Math.round(ratio * 10);
    }
  }

  const studyBonusXp = studyMinutes >= BASE_STUDY_TARGET_MINUTES ? STUDY_QUOTA_BONUS_XP : 0;

  // Overall hours logged impact (total productive/tracked activity volume)
  const productiveMinutes = studyMinutes + habitTimedMinutes + deskMinutes + lifeMinutes;
  const volumeBonusXp =
    productiveMinutes >= 540
      ? 35
      : productiveMinutes >= 360
      ? 22
      : productiveMinutes >= 180
      ? 10
      : 0;

  const breakAdjustmentXp =
    breakMinutes > BASE_BREAK_QUOTA_MINUTES
      ? -10
      : breakMinutes > 0
      ? 6
      : 0;

  const activityBonusXp = Math.max(0, sleepXp + habitsXp + studyBonusXp + volumeBonusXp + breakAdjustmentXp);

  // 3. Streak boost on real logged XP (+4% per day, capped at +50%)
  const safeStreak = Math.max(0, Math.round(streakDays));
  const streakMultiplierPct = Math.min(50, safeStreak * 4);
  const rawEarnedFromLogging = loggedHoursXp + activityBonusXp;
  const streakBonusXp =
    rawEarnedFromLogging > 0 && streakMultiplierPct > 0
      ? Math.round((rawEarnedFromLogging * streakMultiplierPct) / 100)
      : 0;

  // 4. Slow active app-open presence drip (1 XP at 45–48m, ~1.25 XP/hr, capped <= 2 XP/hr)
  const safePresenceMinutes = Math.max(0, Math.min(24 * 60, Math.round(presenceMinutes)));
  const presenceXp = Math.floor((safePresenceMinutes / 60) * PRESENCE_XP_PER_HOUR);

  const totalPendingXp = Math.max(
    0,
    loggedHoursXp + activityBonusXp + streakBonusXp + presenceXp
  );
  const wasInactiveDay = dayEntries.length === 0 && safePresenceMinutes < 5;

  return {
    dateYmd,
    totalPendingXp,
    loggedHoursXp,
    activityBonusXp,
    streakBonusXp,
    presenceXp,
    presenceMinutes: safePresenceMinutes,
    totalLoggedMinutes,
    studyMinutes,
    otherActivityMinutes,
    streakDays: safeStreak,
    streakMultiplierPct,
    wasInactiveDay,
  };
}

export function computeDaySettlementAward(input: DaySettlementInput): DaySettlementBreakdown {
  const {
    dateYmd,
    entries,
    habits,
    dayOffDates = [],
    presenceMinutes = 0,
    streakDays = 0,
    hadTrackedActivityBeforeOrOnDay = true,
  } = input;

  const piggy = computeDayPiggybankEstimate({
    dateYmd,
    entries,
    habits,
    dayOffDates,
    presenceMinutes,
    streakDays,
  });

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

  let missedQuotaDeductionXp = 0;
  if (
    !piggy.wasInactiveDay &&
    hadTrackedActivityBeforeOrOnDay &&
    !isFreeDay(dateYmd, dayOffDates) &&
    studyMinutes < BASE_STUDY_TARGET_MINUTES
  ) {
    const shortfall = BASE_STUDY_TARGET_MINUTES - studyMinutes;
    missedQuotaDeductionXp = Math.min(
      MISSED_WEEKDAY_PENALTY_MAX_XP,
      Math.max(0, Math.round((shortfall / BASE_STUDY_TARGET_MINUTES) * MISSED_WEEKDAY_PENALTY_MAX_XP))
    );
  }

  const netXp = piggy.totalPendingXp - missedQuotaDeductionXp;

  return {
    sleepXp: sleepMinutes > 0 ? SLEEP_DAY_XP : 0,
    habitsXp: Math.max(0, piggy.activityBonusXp - (sleepMinutes > 0 ? SLEEP_DAY_XP : 0)),
    studyBonusXp: studyMinutes >= BASE_STUDY_TARGET_MINUTES ? STUDY_QUOTA_BONUS_XP : 0,
    missedQuotaDeductionXp,
    loggedHoursXp: piggy.loggedHoursXp,
    activityBonusXp: piggy.activityBonusXp,
    streakBonusXp: piggy.streakBonusXp,
    presenceXp: piggy.presenceXp,
    totalLoggedMinutes: piggy.totalLoggedMinutes,
    netXp,
    wasInactiveDay: piggy.wasInactiveDay,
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
  presenceMinutesByDate?: Record<string, number>;
  currentLedger?: XpLedgerState | null;
  currentTotalXp: number;
  currentLevel: number;
  nowIso?: string;
}

export interface ReconcileXpLedgerResult {
  ledger: XpLedgerState;
  totalXp: number;
  level: number;
  pendingPiggybank: PiggybankDayEstimate;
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
    const itemA = a[k];
    const itemB = b[k];
    if (
      !itemB ||
      itemA.awardedXp !== itemB.awardedXp ||
      itemA.wasInactiveDay !== itemB.wasInactiveDay ||
      itemA.decayPenaltyXp !== itemB.decayPenaltyXp ||
      itemA.debtAppliedXp !== itemB.debtAppliedXp
    ) {
      return false;
    }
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
    presenceMinutesByDate: inputPresenceMap,
    currentLedger,
    currentTotalXp,
    currentLevel,
    nowIso = new Date().toISOString(),
  } = input;

  const anchorToday = isValidYmd(todayYmd) ? todayYmd : formatLocalYMD(new Date());
  const isFirstInit = !currentLedger || !currentLedger.initialized;
  const isUpgradingFromV1 = Boolean(currentLedger && currentLedger.initialized && currentLedger.version !== 2);

  const settledFromDate =
    !isFirstInit && !isUpgradingFromV1 && isValidYmd(currentLedger?.settledFromDate)
      ? currentLedger!.settledFromDate!
      : anchorToday;

  const existingDayXp = currentLedger?.dayXp || {};
  const presenceMap: Record<string, number> = {
    ...(currentLedger?.presenceMinutesByDate || {}),
    ...(inputPresenceMap || {}),
  };

  // In v2, today's logs accumulate in the Piggybank vault rather than adding instant entryXp
  const nextEntryXp: Record<string, number> = {};

  // Achievement + Tutorial bonus XP (each tracked entity counts at most once)
  const nextBonusXp: Record<string, number> = {};
  if (tutorialClaimed) {
    nextBonusXp['tutorial:done'] = TUTORIAL_XP;
  }
  for (const ach of achievements) {
    if (!ach || !ach.id) continue;
    nextBonusXp[`ach:${ach.id}`] = ACHIEVEMENT_XP;
  }

  const totalBonusXp = Object.values(nextBonusXp).reduce((s, v) => s + v, 0);

  // Baseline preservation on first init OR v1 -> v2 upgrade (preserves user's earned XP & Level)
  let baselineXp = currentLedger?.baselineXp ?? 0;
  let nextDayXp: Record<string, XpDaySettlement> = {};

  if (isFirstInit || isUpgradingFromV1) {
    baselineXp = clampTotalXp((currentTotalXp || 0) - totalBonusXp);
    nextDayXp = {};
  } else {
    const earliestEntryDate = entries.reduce<string | null>((min, e) => {
      const d = e && e.type !== 'day_boundary' ? getEntryAssignedDate(e) : '';
      if (!isValidYmd(d)) return min;
      return !min || d < min ? d : min;
    }, null);

    // Build chronological dates from settledFromDate through yesterday (d < anchorToday)
    const candidateDates = new Set<string>();
    for (const d of rolledOverDates) {
      if (isValidYmd(d) && d < anchorToday && d >= settledFromDate) candidateDates.add(d);
    }
    for (const d of reconciledDates) {
      if (isValidYmd(d) && d < anchorToday && d >= settledFromDate) candidateDates.add(d);
    }
    for (const d of Object.keys(existingDayXp)) {
      if (isValidYmd(d) && d < anchorToday) candidateDates.add(d);
    }
    // Also fill any skipped/inactive calendar gaps between settledFromDate and yesterday!
    if (settledFromDate < anchorToday) {
      let cursor = settledFromDate;
      let guard = 0;
      while (cursor < anchorToday && guard < 365) {
        candidateDates.add(cursor);
        cursor = shiftYmd(cursor, 1);
        guard += 1;
      }
    }

    let runningXp = clampTotalXp(baselineXp + totalBonusXp);
    const sortedDates = Array.from(candidateDates).sort();

    for (const d of sortedDates) {
      const hadTrackedActivityBeforeOrOnDay = Boolean(
        earliestEntryDate && earliestEntryDate <= d
      );
      const dayPresenceMins = presenceMap[d] || 0;
      const dayStreak = computeCurrentStreak(entries, d, dayOffDates);
      const breakdown = computeDaySettlementAward({
        dateYmd: d,
        entries,
        habits,
        dayOffDates,
        presenceMinutes: dayPresenceMins,
        streakDays: dayStreak,
        hadTrackedActivityBeforeOrOnDay,
      });

      const prevRecord = existingDayXp[d];
      const freeDay = isFreeDay(d, dayOffDates);

      let awardedXp = breakdown.netXp;
      let decayPenaltyXp = 0;
      let debtAppliedXp = 0;

      if (breakdown.wasInactiveDay) {
        if (freeDay) {
          awardedXp = 0;
        } else if (runningXp > 0) {
          // Missed 1 whole day: lose 60% of positive XP
          decayPenaltyXp = Math.max(1, Math.round(runningXp * INACTIVE_DAY_DECAY_RATE));
          awardedXp = -decayPenaltyXp;
        } else {
          // Already at <= 0 XP and still not using: drop down toward -100 XP debt floor
          const roomToFloor = Math.max(0, runningXp - MIN_XP_FLOOR);
          debtAppliedXp = Math.min(ZERO_XP_INACTIVE_DEBT_STEP, roomToFloor);
          awardedXp = -debtAppliedXp;
        }
      }

      const nextRunning = Math.max(MIN_XP_FLOOR, Math.round(runningXp + awardedXp));
      const actualDelta = nextRunning - runningXp;
      runningXp = nextRunning;

      nextDayXp[d] = {
        awardedXp: actualDelta,
        settledAt:
          prevRecord && prevRecord.awardedXp === actualDelta ? prevRecord.settledAt : nowIso,
        loggedHoursXp: breakdown.loggedHoursXp,
        presenceXp: breakdown.presenceXp,
        activityBonusXp: breakdown.activityBonusXp,
        streakBonusXp: breakdown.streakBonusXp,
        ...(decayPenaltyXp > 0 ? { decayPenaltyXp } : {}),
        ...(debtAppliedXp > 0 ? { debtAppliedXp } : {}),
        wasInactiveDay: breakdown.wasInactiveDay,
      };
    }
  }

  const totalDayXp = Object.values(nextDayXp).reduce((s, v) => s + v.awardedXp, 0);
  const nextTotalXp = clampTotalXp(baselineXp + totalDayXp + totalBonusXp);
  const nextLevel = Math.max(1, currentLevel || 1, computeLevelFromTotalXp(nextTotalXp));

  const todayStreak = computeCurrentStreak(entries, anchorToday, dayOffDates);
  const pendingPiggybank = computeDayPiggybankEstimate({
    dateYmd: anchorToday,
    entries,
    habits,
    dayOffDates,
    presenceMinutes: presenceMap[anchorToday] || 0,
    streakDays: todayStreak,
  });

  const nextLedger: XpLedgerState = {
    version: 2,
    initialized: true,
    baselineXp,
    settledFromDate,
    entryXp: nextEntryXp,
    dayXp: nextDayXp,
    bonusXp: nextBonusXp,
    presenceMinutesByDate: presenceMap,
  };

  const ledgerChanged =
    isFirstInit ||
    isUpgradingFromV1 ||
    currentLedger?.version !== nextLedger.version ||
    currentLedger?.baselineXp !== nextLedger.baselineXp ||
    currentLedger?.settledFromDate !== nextLedger.settledFromDate ||
    !shallowNumberRecordEqual(currentLedger?.entryXp || {}, nextLedger.entryXp) ||
    !daySettlementRecordEqual(existingDayXp, nextLedger.dayXp) ||
    !shallowNumberRecordEqual(currentLedger?.bonusXp || {}, nextLedger.bonusXp) ||
    !shallowNumberRecordEqual(
      currentLedger?.presenceMinutesByDate || {},
      nextLedger.presenceMinutesByDate || {}
    );

  const profileChanged =
    nextTotalXp !== clampTotalXp(currentTotalXp || 0) ||
    nextLevel !== Math.round(currentLevel || 1);

  return {
    ledger: nextLedger,
    totalXp: nextTotalXp,
    level: nextLevel,
    pendingPiggybank,
    changed: ledgerChanged || profileChanged,
  };
}
