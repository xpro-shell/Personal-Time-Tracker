import { AchievementItem, CustomHabit, TimeEntry, XpDaySettlement, XpLedgerState } from '../types/tracker';
import { findHabitForEntry, getEffectiveEntryDurationMinutes, getHabitProgressOnDate } from './habitMatching';
import {
  BASE_BREAK_QUOTA_MINUTES,
  BASE_STUDY_TARGET_MINUTES,
  formatLocalYMD,
  getEntryAssignedDate,
  isFreeDay,
  isValidYmd,
  parseLocalYmd,
  shiftYmd,
} from './sessionRollover';
import { computeCurrentStreak } from './streak';

export const XP_PER_LEVEL = 600;
export const MIN_XP_FLOOR = -100;
export const INACTIVE_DAY_DECAY_RATE = 0.6;
export const ZERO_XP_INACTIVE_DEBT_STEP = 35;

export const PRESENCE_XP_PER_HOUR = 1.25; // 1 XP after 48m, scales gently 1–2 XP/hr
export const STUDY_QUOTA_BONUS_XP = 45;
export const SLEEP_XP_PER_HOUR = 1;
export const SLEEP_OPTIMAL_HOURS = 8;
export const ACTIVE_HOUR_BASE_XP = 10;
export const PASSIVE_HOUR_XP = 1;
export const TICK_ACTIVITY_XP = 10;
export const PASSIVE_HABIT_XP = 1;
export const SLEEP_DAY_XP = 8; // 8h * 1 XP/hr
export const HABIT_DAY_XP = 10;
export const ACTIVITY_STREAK_10_PLUS_XP = 45;
export const ACTIVITY_STREAK_20_PLUS_XP = 50;
export const PROFILE_STREAK_DAILY_XP = 10;
export const PROFILE_STREAK_MONTHLY_BONUS_LEVEL = 10;
export const MISSED_WEEKDAY_PENALTY_MAX_XP = 25;
export const ACHIEVEMENT_XP = 25;
export const TUTORIAL_XP = 25;

const PASSIVE_HABIT_REGEX =
  /\b(water|hydrat|drink|sleep|nap|rest|relax|tv|television|netflix|youtube|movie|anime|leisure|chill|scroll|social\s*media|stretch|vitamin|meditat)/i;

export function isPassiveHabit(habit?: Pick<CustomHabit, 'name' | 'shortcode' | 'entryType'> | null): boolean {
  if (!habit) return false;
  if (habit.entryType === 'sleep' || habit.entryType === 'life' || habit.entryType === 'break') {
    return true;
  }
  const text = `${habit.name || ''} ${habit.shortcode || ''}`;
  return PASSIVE_HABIT_REGEX.test(text);
}

export function isHabitXpEnabled(habit?: Pick<CustomHabit, 'xpEnabled'> | null): boolean {
  return habit?.xpEnabled !== false;
}

/**
 * Sleep XP: 1 XP/hr up to 8h; above 8h, decreases by 1 XP per hour over 8h (min 0).
 */
export function computeSleepXp(sleepMinutes: number): number {
  const safeMins = Math.max(0, sleepMinutes);
  if (safeMins <= 0) return 0;
  const hours = safeMins / 60;
  if (hours <= SLEEP_OPTIMAL_HOURS) {
    return Math.round(hours * SLEEP_XP_PER_HOUR);
  }
  return Math.max(0, Math.round(SLEEP_OPTIMAL_HOURS - (hours - SLEEP_OPTIMAL_HOURS)));
}

/**
 * Active hour-based XP: 1st hr = 10 XP, 2nd hr = 11 XP, 3rd hr = 12 XP (+1 XP/hr scaling).
 */
export function computeProgressiveHoursXp(minutes: number): number {
  const safeMins = Math.max(0, minutes);
  if (safeMins <= 0) return 0;
  const totalHours = safeMins / 60;
  const fullHours = Math.floor(totalHours);
  const remainder = totalHours - fullHours;
  let xp = 0;
  for (let h = 0; h < fullHours; h += 1) {
    xp += ACTIVE_HOUR_BASE_XP + h;
  }
  if (remainder > 0) {
    xp += remainder * (ACTIVE_HOUR_BASE_XP + fullHours);
  }
  return Math.round(xp);
}

/**
 * Activity streak bonus (NOT profile daily app-open streak):
 * > 20 days -> direct 50 XP, > 10 days -> 45 XP.
 */
export function computeActivityStreakBonusXp(activityStreakDays: number): number {
  const safe = Math.max(0, Math.floor(activityStreakDays || 0));
  if (safe > 20) return ACTIVITY_STREAK_20_PLUS_XP;
  if (safe > 10) return ACTIVITY_STREAK_10_PLUS_XP;
  return 0;
}

/**
 * Profile daily app-open streak XP:
 * 10 XP daily if >= 2-day streak; after Level 10, +10 XP for each completed month (> 30 days).
 */
export function computeProfileAppOpenStreakXp(appOpenStreak: number, level = 1): number {
  const safeStreak = Math.max(0, Math.floor(appOpenStreak || 0));
  if (safeStreak < 2) return 0;
  const safeLevel = Math.max(1, Math.floor(level || 1));
  const monthlyBonus =
    safeLevel >= PROFILE_STREAK_MONTHLY_BONUS_LEVEL && safeStreak > 30
      ? Math.floor(safeStreak / 30) * PROFILE_STREAK_DAILY_XP
      : 0;
  return PROFILE_STREAK_DAILY_XP + monthlyBonus;
}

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
 * Computes consistent 600-XP level bar progress when level is monotonic and totalXp
 * may sit below the nominal level floor (e.g. after -60% inactive decay or legacy migration)
 * or enter debt down to -100 XP.
 */
export function getLevelProgressInfo(
  totalXp: number,
  currentLevel: number,
  levelStartXp?: number
): LevelProgressInfo {
  const safeXp = clampTotalXp(totalXp);
  const rawLevel = computeLevelFromTotalXp(safeXp);
  const safeCurrentLevel = Math.max(1, Math.round(currentLevel || 1));
  const level = Math.max(safeCurrentLevel, rawLevel);
  const isInDebt = safeXp < 0;
  const debtXp = isInDebt ? Math.abs(safeXp) : 0;

  if (isInDebt) {
    return {
      level,
      totalXp: safeXp,
      floorXp: 0,
      nextLevelXp: XP_PER_LEVEL,
      xpIntoLevel: 0,
      xpRemaining: XP_PER_LEVEL + debtXp,
      xpPct: 0,
      isInDebt: true,
      debtXp,
    };
  }

  const standardFloor = (level - 1) * XP_PER_LEVEL;
  const hasValidAnchor =
    typeof levelStartXp === 'number' &&
    Number.isFinite(levelStartXp) &&
    levelStartXp >= 0 &&
    safeXp >= levelStartXp &&
    safeXp < levelStartXp + XP_PER_LEVEL;

  let floorXp = standardFloor;
  if (hasValidAnchor) {
    floorXp = Math.round(levelStartXp!);
  } else if (safeXp < standardFloor) {
    // Re-anchor cleanly to the active 600-XP bracket instead of reporting 0 / 600 and 4,000+ XP remaining
    floorXp = Math.floor(safeXp / XP_PER_LEVEL) * XP_PER_LEVEL;
  }

  const nextLevelXp = floorXp + XP_PER_LEVEL;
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
    isInDebt: false,
    debtXp: 0,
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
  activityMaxStreak?: number;
  appOpenStreak?: number;
  userLevel?: number;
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
    activityMaxStreak,
    appOpenStreak = 0,
    userLevel = 1,
  } = input;

  const dayEntries = entries.filter(
    (e) => e && e.type !== 'day_boundary' && getEntryAssignedDate(e) === dateYmd
  );

  let studyMinutes = 0;
  let sleepMinutes = 0;
  let deskMinutes = 0;
  let habitActiveTimedMinutes = 0;
  let habitPassiveTimedMinutes = 0;
  let habitTimedTotalMinutes = 0;
  let lifeMinutes = 0;
  let breakMinutes = 0;
  let hasXpCountedEntry = false;

  for (const e of dayEntries) {
    const mins = getEffectiveEntryDurationMinutes(e, habits);
    if (e.type === 'study' || e.type === 'content') {
      studyMinutes += mins;
      hasXpCountedEntry = true;
    } else if (e.type === 'sleep') {
      sleepMinutes += mins;
      hasXpCountedEntry = true;
    } else if (e.type === 'desk') {
      deskMinutes += mins;
      hasXpCountedEntry = true;
    } else if (e.type === 'habit' || e.type === 'music') {
      habitTimedTotalMinutes += mins;
      const matched = findHabitForEntry(e, habits);
      if (matched && !isHabitXpEnabled(matched)) {
        // Habit XP explicitly disabled: no XP gain and no XP penalty
        continue;
      }
      hasXpCountedEntry = true;
      if (matched && isPassiveHabit(matched)) {
        habitPassiveTimedMinutes += mins;
      } else {
        habitActiveTimedMinutes += mins;
      }
    } else if (e.type === 'life') {
      lifeMinutes += mins;
      hasXpCountedEntry = true;
    } else if (e.type === 'break') {
      breakMinutes += mins;
      hasXpCountedEntry = true;
    }
  }

  const totalLoggedMinutes =
    studyMinutes + sleepMinutes + deskMinutes + habitTimedTotalMinutes + lifeMinutes + breakMinutes;
  const otherActivityMinutes = Math.max(0, totalLoggedMinutes - studyMinutes);

  // 1. Hours-based XP:
  //    - Active logged hours (study/content + active timed habits/music): 10 XP/hr + 1 per additional hour
  //    - Desk presence: 1 XP/hr
  //    - Life / leisure / passive timed habits: 1 XP/hr
  //    - Sleep: 1 XP/hr up to 8h, decreasing by 1 XP per hour past 8h (min 0)
  const studyHoursXp = computeProgressiveHoursXp(studyMinutes);
  const habitActiveHoursXp = computeProgressiveHoursXp(habitActiveTimedMinutes);
  const passiveHoursXp = Math.round(
    ((lifeMinutes + habitPassiveTimedMinutes + deskMinutes) / 60) * PASSIVE_HOUR_XP
  );
  const sleepXp = computeSleepXp(sleepMinutes);

  const loggedHoursXp = Math.max(0, studyHoursXp + habitActiveHoursXp + passiveHoursXp + sleepXp);

  // 2. Tick / Counter / Sub-habit completion XP (respecting xpEnabled & passive reduction)
  let habitsXp = 0;
  for (const habit of habits) {
    if (!isHabitXpEnabled(habit)) continue;
    const progress = getHabitProgressOnDate(habit, dayEntries, dateYmd, habits);
    const passive = isPassiveHabit(habit);
    if (progress.mode === 'subhabits' && progress.subHabitTotal && progress.subHabitTotal > 0) {
      const cap = passive ? PASSIVE_HABIT_XP : TICK_ACTIVITY_XP;
      habitsXp += Math.round(((progress.subHabitPct || 0) / 100) * cap);
    } else if (progress.mode === 'tick' && progress.completed) {
      habitsXp += passive ? PASSIVE_HABIT_XP : TICK_ACTIVITY_XP;
    } else if (progress.mode === 'counter' && progress.targetCount > 0) {
      const ratio = Math.min(1, progress.completedCount / progress.targetCount);
      if (progress.completed) {
        habitsXp += passive ? PASSIVE_HABIT_XP : TICK_ACTIVITY_XP;
      } else if (progress.hasAnyActivity && !passive) {
        habitsXp += Math.round(ratio * TICK_ACTIVITY_XP);
      } else if (progress.hasAnyActivity && passive) {
        habitsXp += Math.round(ratio * PASSIVE_HABIT_XP);
      }
    } else if (progress.mode === 'timed' && progress.completed && !passive) {
      // Bonus tick reward omitted to keep active timed habits strictly on the progressive hourly curve
      habitsXp += 0;
    }
  }

  const activityBonusXp = Math.max(0, habitsXp);

  // 3. Streak bonus:
  //    - Activity streak bonus (> 20 -> 50 XP, > 10 -> 45 XP) — NOT for profile app-open streak
  //    - Profile daily app-open streak bonus (>= 2d -> 10 XP/day; Lv 10+ & > 30d -> +10 XP/month)
  const effectiveActivityStreak = Math.max(
    0,
    Math.round(typeof activityMaxStreak === 'number' ? activityMaxStreak : streakDays)
  );
  const activityStreakBonusXp = computeActivityStreakBonusXp(effectiveActivityStreak);
  const profileOpenStreakBonusXp = computeProfileAppOpenStreakXp(appOpenStreak, userLevel);
  const streakBonusXp = activityStreakBonusXp + profileOpenStreakBonusXp;

  // Keep streakMultiplierPct as a display-friendly summary percentage
  const safeStreak = Math.max(0, Math.round(streakDays));
  const streakMultiplierPct = effectiveActivityStreak > 20 ? 50 : effectiveActivityStreak > 10 ? 45 : 0;

  // 4. Slow active app-open presence drip (1 XP at 45–48m, ~1.25 XP/hr)
  const safePresenceMinutes = Math.max(0, Math.min(24 * 60, Math.round(presenceMinutes)));
  const presenceXp = Math.floor((safePresenceMinutes / 60) * PRESENCE_XP_PER_HOUR);

  const totalPendingXp = Math.max(
    0,
    loggedHoursXp + activityBonusXp + streakBonusXp + presenceXp
  );
  const wasInactiveDay = !hasXpCountedEntry && dayEntries.length === 0 && safePresenceMinutes < 5;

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
    sleepXp: computeSleepXp(sleepMinutes),
    habitsXp: piggy.activityBonusXp,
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
  appOpenStreak?: number;
  activityMaxStreak?: number;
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
    appOpenStreak = 0,
    activityMaxStreak,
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
        activityMaxStreak,
        appOpenStreak,
        userLevel: currentLevel,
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
  const prevLevel = Math.max(1, Math.round(currentLevel || 1));
  const standardFloorForPrevLevel = (prevLevel - 1) * XP_PER_LEVEL;
  const rawAnchor = currentLedger?.levelStartXp;
  const prevAnchor =
    typeof rawAnchor === 'number' && Number.isFinite(rawAnchor) && rawAnchor >= 0
      ? Math.round(rawAnchor)
      : currentTotalXp >= standardFloorForPrevLevel
      ? standardFloorForPrevLevel
      : Math.floor(Math.max(0, currentTotalXp) / XP_PER_LEVEL) * XP_PER_LEVEL;

  let nextLevel: number;
  let nextLevelStartXp: number;
  const levelFromTotal = computeLevelFromTotalXp(nextTotalXp);

  if (nextTotalXp < 0) {
    nextLevel = prevLevel;
    nextLevelStartXp = 0;
  } else if (nextTotalXp < prevAnchor) {
    nextLevel = Math.max(prevLevel, levelFromTotal);
    nextLevelStartXp = Math.floor(nextTotalXp / XP_PER_LEVEL) * XP_PER_LEVEL;
  } else {
    const gainedLevels = Math.floor((nextTotalXp - prevAnchor) / XP_PER_LEVEL);
    nextLevel = Math.max(prevLevel + gainedLevels, levelFromTotal);
    nextLevelStartXp =
      nextLevel === levelFromTotal
        ? (nextLevel - 1) * XP_PER_LEVEL
        : prevAnchor + gainedLevels * XP_PER_LEVEL;
  }

  const todayStreak = computeCurrentStreak(entries, anchorToday, dayOffDates);
  const pendingPiggybank = computeDayPiggybankEstimate({
    dateYmd: anchorToday,
    entries,
    habits,
    dayOffDates,
    presenceMinutes: presenceMap[anchorToday] || 0,
    streakDays: todayStreak,
    activityMaxStreak,
    appOpenStreak,
    userLevel: nextLevel,
  });

  const nextLedger: XpLedgerState = {
    version: 2,
    initialized: true,
    baselineXp,
    settledFromDate,
    levelStartXp: nextLevelStartXp,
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
    currentLedger?.levelStartXp !== nextLedger.levelStartXp ||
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

const WEEKLY_DAY_SHORT_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export interface WeeklyXpDayItem {
  dateYmd: string;
  dayNumber: number;
  dayShort: string;
  xp: number;
  netXp: number;
  loggedHoursXp: number;
  activityBonusXp: number;
  streakBonusXp: number;
  presenceXp: number;
  decayPenaltyXp: number;
  isToday: boolean;
  isFuture: boolean;
  isFreeDay: boolean;
  wasInactiveDay: boolean;
  source: 'today_piggybank' | 'settled' | 'estimated' | 'future' | 'empty';
  statusLabel: string;
  detailLabel: string;
}

export interface WeeklyXpBreakdown {
  weekStartYmd: string;
  weekEndYmd: string;
  weekOffset: number;
  weeklyTotalXp: number;
  maxDayXp: number;
  days: WeeklyXpDayItem[];
}

export interface ComputeWeeklyXpInput {
  todayYmd: string;
  weekOffset?: number;
  xpLedger?: XpLedgerState | null;
  pendingPiggybank?: PiggybankDayEstimate | null;
  entries: TimeEntry[];
  habits: CustomHabit[];
  dayOffDates?: string[];
}

/**
 * Builds Monday–Sunday (D1–D7) real daily XP bars from settled ledger records,
 * historical entry estimates (for logs prior to ledger initialization), and today's live Piggybank.
 */
export function computeWeeklyXpBreakdown(input: ComputeWeeklyXpInput): WeeklyXpBreakdown {
  const {
    todayYmd,
    weekOffset = 0,
    xpLedger,
    pendingPiggybank,
    entries,
    habits,
    dayOffDates = [],
  } = input;

  const anchorToday = isValidYmd(todayYmd) ? todayYmd : formatLocalYMD(new Date());
  const todayDate = parseLocalYmd(anchorToday);
  const dowFromMonday = (todayDate.getDay() + 6) % 7;
  const currentWeekMonday = shiftYmd(anchorToday, -dowFromMonday);
  const safeOffset = Number.isFinite(weekOffset) ? Math.trunc(weekOffset) : 0;
  const weekStartYmd = shiftYmd(currentWeekMonday, safeOffset * 7);
  const weekEndYmd = shiftYmd(weekStartYmd, 6);

  const earliestEntryDate = entries.reduce<string | null>((min, e) => {
    const d = e && e.type !== 'day_boundary' ? getEntryAssignedDate(e) : '';
    if (!isValidYmd(d)) return min;
    return !min || d < min ? d : min;
  }, null);

  const days: WeeklyXpDayItem[] = [];

  for (let i = 0; i < 7; i += 1) {
    const dateYmd = shiftYmd(weekStartYmd, i);
    const dayNumber = i + 1;
    const dayShort = WEEKLY_DAY_SHORT_NAMES[i];
    const freeDay = isFreeDay(dateYmd, dayOffDates);

    if (dateYmd > anchorToday) {
      days.push({
        dateYmd,
        dayNumber,
        dayShort,
        xp: 0,
        netXp: 0,
        loggedHoursXp: 0,
        activityBonusXp: 0,
        streakBonusXp: 0,
        presenceXp: 0,
        decayPenaltyXp: 0,
        isToday: false,
        isFuture: true,
        isFreeDay: freeDay,
        wasInactiveDay: false,
        source: 'future',
        statusLabel: 'Upcoming',
        detailLabel: 'Resets Sun 23:59',
      });
      continue;
    }

    if (dateYmd === anchorToday) {
      const todayPiggy =
        pendingPiggybank && pendingPiggybank.dateYmd === anchorToday
          ? pendingPiggybank
          : computeDayPiggybankEstimate({
              dateYmd: anchorToday,
              entries,
              habits,
              dayOffDates,
              presenceMinutes: xpLedger?.presenceMinutesByDate?.[anchorToday] || 0,
              streakDays: computeCurrentStreak(entries, anchorToday, dayOffDates),
            });

      const xp = Math.max(0, todayPiggy.totalPendingXp);
      const statusLabel =
        xp > 0 || todayPiggy.totalLoggedMinutes > 0
          ? 'Live today'
          : freeDay
          ? 'Free day'
          : 'Today';
      const detailLabel =
        todayPiggy.streakBonusXp > 0
          ? `+${todayPiggy.streakBonusXp} XP streak`
          : todayPiggy.loggedHoursXp + todayPiggy.activityBonusXp > 0
          ? `+${todayPiggy.loggedHoursXp + todayPiggy.activityBonusXp} XP logs`
          : todayPiggy.presenceXp > 0
          ? `+${todayPiggy.presenceXp} XP active`
          : 'Piggybank live';

      days.push({
        dateYmd,
        dayNumber,
        dayShort,
        xp,
        netXp: xp,
        loggedHoursXp: todayPiggy.loggedHoursXp,
        activityBonusXp: todayPiggy.activityBonusXp,
        streakBonusXp: todayPiggy.streakBonusXp,
        presenceXp: todayPiggy.presenceXp,
        decayPenaltyXp: 0,
        isToday: true,
        isFuture: false,
        isFreeDay: freeDay,
        wasInactiveDay: todayPiggy.wasInactiveDay,
        source: 'today_piggybank',
        statusLabel,
        detailLabel,
      });
      continue;
    }

    const settled = xpLedger?.dayXp?.[dateYmd];
    if (settled) {
      const decayPenaltyXp = settled.decayPenaltyXp || 0;
      const wasInactiveDay = Boolean(settled.wasInactiveDay);
      const netXp = settled.awardedXp || 0;
      const xp = wasInactiveDay ? 0 : Math.max(0, netXp);
      const loggedHoursXp = settled.loggedHoursXp || 0;
      const activityBonusXp = settled.activityBonusXp || 0;
      const streakBonusXp = settled.streakBonusXp || 0;
      const presenceXp = settled.presenceXp || 0;

      const statusLabel = wasInactiveDay
        ? freeDay
          ? 'Free day'
          : decayPenaltyXp > 0
          ? 'Missed day'
          : 'No logs'
        : xp > 0
        ? 'Active day'
        : freeDay
        ? 'Free day'
        : 'No logs';

      const detailLabel = wasInactiveDay
        ? decayPenaltyXp > 0
          ? `-${decayPenaltyXp} XP decay`
          : freeDay
          ? 'Rest protected'
          : '0 XP settled'
        : streakBonusXp > 0
        ? `+${streakBonusXp} XP streak`
        : activityBonusXp > 0
        ? `+${activityBonusXp} XP bonus`
        : loggedHoursXp > 0
        ? `+${loggedHoursXp} XP hrs`
        : 'Settled';

      days.push({
        dateYmd,
        dayNumber,
        dayShort,
        xp,
        netXp,
        loggedHoursXp,
        activityBonusXp,
        streakBonusXp,
        presenceXp,
        decayPenaltyXp,
        isToday: false,
        isFuture: false,
        isFreeDay: freeDay,
        wasInactiveDay,
        source: 'settled',
        statusLabel,
        detailLabel,
      });
      continue;
    }

    const dayBreakdown = computeDaySettlementAward({
      dateYmd,
      entries,
      habits,
      dayOffDates,
      presenceMinutes: xpLedger?.presenceMinutesByDate?.[dateYmd] || 0,
      streakDays: computeCurrentStreak(entries, dateYmd, dayOffDates),
      hadTrackedActivityBeforeOrOnDay: Boolean(earliestEntryDate && earliestEntryDate <= dateYmd),
    });

    if (!dayBreakdown.wasInactiveDay) {
      const xp = Math.max(0, dayBreakdown.netXp);
      const detailLabel =
        dayBreakdown.streakBonusXp > 0
          ? `+${dayBreakdown.streakBonusXp} XP streak`
          : dayBreakdown.activityBonusXp > 0
          ? `+${dayBreakdown.activityBonusXp} XP bonus`
          : dayBreakdown.loggedHoursXp > 0
          ? `+${dayBreakdown.loggedHoursXp} XP hrs`
          : 'Logged';

      days.push({
        dateYmd,
        dayNumber,
        dayShort,
        xp,
        netXp: xp,
        loggedHoursXp: dayBreakdown.loggedHoursXp,
        activityBonusXp: dayBreakdown.activityBonusXp,
        streakBonusXp: dayBreakdown.streakBonusXp,
        presenceXp: dayBreakdown.presenceXp,
        decayPenaltyXp: 0,
        isToday: false,
        isFuture: false,
        isFreeDay: freeDay,
        wasInactiveDay: false,
        source: 'estimated',
        statusLabel: xp > 0 ? 'Active day' : freeDay ? 'Free day' : 'No logs',
        detailLabel,
      });
    } else {
      days.push({
        dateYmd,
        dayNumber,
        dayShort,
        xp: 0,
        netXp: 0,
        loggedHoursXp: 0,
        activityBonusXp: 0,
        streakBonusXp: 0,
        presenceXp: 0,
        decayPenaltyXp: 0,
        isToday: false,
        isFuture: false,
        isFreeDay: freeDay,
        wasInactiveDay: true,
        source: 'empty',
        statusLabel: freeDay ? 'Free day' : 'No logs',
        detailLabel: freeDay ? 'Rest protected' : '0 XP',
      });
    }
  }

  const weeklyTotalXp = days.reduce((sum, item) => sum + item.xp, 0);
  const maxDayXp = Math.max(1, ...days.map((item) => item.xp));

  return {
    weekStartYmd,
    weekEndYmd,
    weekOffset: safeOffset,
    weeklyTotalXp,
    maxDayXp,
    days,
  };
}
