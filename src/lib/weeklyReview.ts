import {
  CustomHabit,
  HabitTrackingModeType,
  TimeEntry,
  WeeklyActivityHighlight,
  WeeklyActivityMetricKind,
  WeeklyConsistencySummary,
  WeeklyMetricComparison,
  WeeklyReviewSleepSummary,
  WeeklyReviewSnapshot,
  WeeklyReviewStoreState,
  WeeklyReviewStudySummary,
} from '../types/tracker';
import {
  entryMatchesHabit,
  getEffectiveEntryDurationMinutes,
  getEntryCounterAmount,
  getEntryTrackingMode,
  getHabitFrequency,
  getHabitPeriodBounds,
  isNonTimedHabitEntry,
} from './habitMatching';
import { getHabitModeChangesInRange, getHabitModeOnDate } from './habitModes';
import { ActivityVisibility, formatMinutesHm } from './progressAnalytics';
import {
  BASE_STUDY_TARGET_MINUTES,
  formatLocalYMD,
  getEntryAssignedDate,
  isFreeDay,
  isValidYmd,
  parseLocalYmd,
  shiftYmd,
} from './sessionRollover';

export const SLEEP_TARGET_MINUTES_PER_NIGHT = 480; // 8h default sleep target

const HABIT_COLOR_HEX: Record<CustomHabit['colorTheme'], string> = {
  purple: '#c084fc',
  bronze: '#d97706',
  amber: '#fbbf24',
  emerald: '#34d399',
  blue: '#38bdf8',
  indigo: '#818cf8',
  rose: '#fb7185',
};

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export const DEFAULT_WEEKLY_REVIEW_STORE: WeeklyReviewStoreState = {
  reviews: [],
  dismissedWeekStarts: [],
  seenWeekStarts: [],
};

export function formatWeekRangeLabel(weekStart: string, weekEnd: string): string {
  if (!isValidYmd(weekStart) || !isValidYmd(weekEnd)) return `${weekStart} – ${weekEnd}`;
  const s = parseLocalYmd(weekStart);
  const e = parseLocalYmd(weekEnd);
  const sMonth = MONTH_SHORT[s.getMonth()];
  const eMonth = MONTH_SHORT[e.getMonth()];
  const sDay = s.getDate();
  const eDay = e.getDate();
  if (s.getFullYear() !== e.getFullYear()) {
    return `${sMonth} ${sDay}, ${s.getFullYear()} – ${eMonth} ${eDay}, ${e.getFullYear()}`;
  }
  if (s.getMonth() === e.getMonth()) {
    return `${sMonth} ${sDay} – ${eDay}, ${e.getFullYear()}`;
  }
  return `${sMonth} ${sDay} – ${eMonth} ${eDay}, ${e.getFullYear()}`;
}

export function isWeekCompleted(weekEndYmd: string, todayYmd: string): boolean {
  if (!isValidYmd(weekEndYmd) || !isValidYmd(todayYmd)) return false;
  return todayYmd > weekEndYmd;
}

function enumerateDatesInclusive(startYmd: string, endYmd: string): string[] {
  if (!isValidYmd(startYmd) || !isValidYmd(endYmd) || endYmd < startYmd) return [];
  const dates: string[] = [];
  let cursor = startYmd;
  let guard = 0;
  while (cursor <= endYmd && guard < 366) {
    dates.push(cursor);
    cursor = shiftYmd(cursor, 1);
    guard += 1;
  }
  return dates;
}

function getEntryTimestampMs(entry: TimeEntry): number {
  const createdMs = entry.createdAt ? Date.parse(entry.createdAt) : NaN;
  if (Number.isFinite(createdMs)) return createdMs;
  const startMs = entry.startTime ? Date.parse(entry.startTime) : NaN;
  return Number.isFinite(startMs) ? startMs : 0;
}

export function buildWeeklyMetricComparison(
  currentValue: number,
  previousValue: number,
  options?: {
    comparable?: boolean;
    suffix?: string;
  }
): WeeklyMetricComparison {
  const comparable = options?.comparable !== false;
  const suffix = options?.suffix || 'vs last week';

  if (!comparable) {
    return {
      status: 'insufficient',
      pctChange: null,
      direction: 'flat',
      label: 'Not enough data',
      shortBadge: 'Not enough data',
    };
  }

  if (previousValue <= 0 && currentValue <= 0) {
    return {
      status: 'insufficient',
      pctChange: null,
      direction: 'flat',
      label: 'Not enough data',
      shortBadge: 'Not enough data',
    };
  }

  if (previousValue <= 0 && currentValue > 0) {
    return {
      status: 'new',
      pctChange: null,
      direction: 'up',
      label: 'New this week',
      shortBadge: 'New',
    };
  }

  const diff = currentValue - previousValue;
  if (Math.abs(diff) < 0.001) {
    return {
      status: 'comparable',
      pctChange: 0,
      direction: 'flat',
      label: `Same ${suffix}`,
      shortBadge: '0%',
    };
  }

  const pctChange = Math.round((diff / previousValue) * 100);
  if (pctChange === 0) {
    return {
      status: 'comparable',
      pctChange: 0,
      direction: diff > 0 ? 'up' : 'down',
      label: `${diff > 0 ? 'Slightly ahead' : 'Slightly below'} ${suffix}`,
      shortBadge: '0%',
    };
  }

  return {
    status: 'comparable',
    pctChange,
    direction: pctChange > 0 ? 'up' : 'down',
    label: `${pctChange > 0 ? `+${pctChange}%` : `${pctChange}%`} ${suffix}`,
    shortBadge: pctChange > 0 ? `+${pctChange}%` : `${pctChange}%`,
  };
}

/**
 * Resolves the assigned local calendar date for an entry (honoring explicit assignedDate
 * so overnight / post-midnight sleep and late sessions stay on their intended local date).
 */
export function resolveWeeklyEntryDate(entry: TimeEntry): string {
  return getEntryAssignedDate(entry);
}

interface RawWindowMetrics {
  studyMinutes: number;
  daysStudied: number;
  studyGoalDaysMet: number;
  weekdayGoalDays: number;
  weeklyStudyTargetMinutes: number;
  sleepMinutes: number;
  sleepNights: number;
  sleepAveragePerNight: number;
  breakMinutes: number;
  lifeMinutes: number;
  overallGoalDaysHit: number;
  totalScheduledDays: number;
  hasAnyActivity: boolean;
  studyByDayMap: Map<string, number>;
  sleepByDayMap: Map<string, number>;
}

function evaluateWindowCoreMetrics(params: {
  entries: TimeEntry[];
  habits: CustomHabit[];
  startYmd: string;
  endYmd: string;
  dayOffDates: string[];
  dailyStudyTargetMinutes: number;
  visibility?: ActivityVisibility;
}): RawWindowMetrics {
  const {
    entries,
    habits,
    startYmd,
    endYmd,
    dayOffDates,
    dailyStudyTargetMinutes,
    visibility,
  } = params;

  const dates = enumerateDatesInclusive(startYmd, endYmd);
  const dateSet = new Set(dates);
  const studyByDay = new Map<string, number>();
  const sleepByDay = new Map<string, number>();
  let breakMinutes = 0;
  let lifeMinutes = 0;
  let hasAnyActivity = false;

  for (const entry of entries) {
    if (!entry || entry.type === 'day_boundary') continue;
    const assigned = resolveWeeklyEntryDate(entry);
    if (!assigned || !dateSet.has(assigned)) continue;

    if (entry.type === 'desk') continue;
    if (visibility?.breakBank === false && entry.type === 'break') continue;
    if (visibility?.sleep === false && entry.type === 'sleep') continue;
    if (visibility?.life === false && entry.type === 'life') continue;
    if (visibility?.habits === false && (entry.type === 'habit' || entry.type === 'music')) continue;

    hasAnyActivity = true;

    const mins = getEffectiveEntryDurationMinutes(entry, habits);
    if (entry.type === 'study' || entry.type === 'content') {
      studyByDay.set(assigned, (studyByDay.get(assigned) || 0) + mins);
    } else if (entry.type === 'sleep') {
      sleepByDay.set(assigned, (sleepByDay.get(assigned) || 0) + mins);
    } else if (entry.type === 'break') {
      breakMinutes += mins;
    } else if (entry.type === 'life') {
      lifeMinutes += mins;
    }
  }

  let studyMinutes = 0;
  let daysStudied = 0;
  for (const mins of studyByDay.values()) {
    studyMinutes += mins;
    if (mins > 0) daysStudied += 1;
  }

  let weekdayGoalDays = 0;
  let studyGoalDaysMet = 0;
  let overallGoalDaysHit = 0;

  for (const ymd of dates) {
    const dayStudy = studyByDay.get(ymd) || 0;
    const free = isFreeDay(ymd, dayOffDates);
    if (!free) {
      weekdayGoalDays += 1;
      if (dailyStudyTargetMinutes > 0 && dayStudy >= dailyStudyTargetMinutes) {
        studyGoalDaysMet += 1;
        overallGoalDaysHit += 1;
      }
    } else if (dayStudy > 0) {
      // Optional study on weekends/day-off counts if daily habits weren't tracked,
      // but scheduled goal denominator stays clean.
    }
  }

  // If user has no scheduled study goal days (e.g. weekend-only tracking or all days off)
  // or also tracks daily habits, count days hitting at least one daily habit goal when no study target applied
  const dailyHabits = visibility?.habits === false
    ? []
    : habits.filter((h) => getHabitFrequency(h) === 'daily');

  let totalScheduledDays = weekdayGoalDays;
  if (weekdayGoalDays === 0 && dailyHabits.length > 0) {
    totalScheduledDays = dates.length;
    overallGoalDaysHit = dates.filter((ymd) =>
      dailyHabits.some((h) => evaluateHabitInWindow(h, entries, habits, ymd, ymd).pctOfTarget >= 100)
    ).length;
  }

  let sleepMinutes = 0;
  let sleepNights = 0;
  for (const mins of sleepByDay.values()) {
    if (mins > 0) {
      sleepMinutes += mins;
      sleepNights += 1;
    }
  }

  const sleepAveragePerNight = sleepNights > 0 ? Math.round(sleepMinutes / sleepNights) : 0;
  const weeklyStudyTargetMinutes = weekdayGoalDays * dailyStudyTargetMinutes;

  return {
    studyMinutes,
    daysStudied,
    studyGoalDaysMet,
    weekdayGoalDays,
    weeklyStudyTargetMinutes,
    sleepMinutes,
    sleepNights,
    sleepAveragePerNight,
    breakMinutes,
    lifeMinutes,
    overallGoalDaysHit,
    totalScheduledDays,
    hasAnyActivity,
    studyByDayMap: studyByDay,
    sleepByDayMap: sleepByDay,
  };
}

interface HabitWindowEvaluation {
  mode: HabitTrackingModeType;
  metricKind: WeeklyActivityMetricKind;
  value: number;
  targetValue: number;
  unitLabel?: string;
  formattedValue: string;
  formattedTarget: string;
  progressBarLabel: string;
  pctOfTarget: number;
  completedDays: number;
  activeDays: number;
  eventCount: number;
  hasActivity: boolean;
}

function evaluateHabitInWindow(
  habit: CustomHabit,
  entries: TimeEntry[],
  allHabits: CustomHabit[],
  startYmd: string,
  endYmd: string
): HabitWindowEvaluation {
  const mode = getHabitModeOnDate(habit, endYmd);
  const frequency = getHabitFrequency(habit);
  const dates = enumerateDatesInclusive(startYmd, endYmd);
  const dayCount = Math.max(1, dates.length);

  const matching = entries.filter((e) => {
    if (!e || e.type === 'day_boundary') return false;
    const assigned = resolveWeeklyEntryDate(e);
    if (!assigned || assigned < startYmd || assigned > endYmd) return false;
    return entryMatchesHabit(e, habit, allHabits);
  });

  if (mode === 'tick') {
    const tickEntries = matching.filter(
      (e) => isNonTimedHabitEntry(e, allHabits) || e.durationMinutes === 0
    );
    const doneDaySet = new Set<string>();
    for (const e of tickEntries) {
      const ymd = resolveWeeklyEntryDate(e);
      if (ymd) doneDaySet.add(ymd);
    }

    const completedUnits = frequency === 'weekly' ? (doneDaySet.size > 0 ? 1 : 0) : doneDaySet.size;
    const targetUnits = frequency === 'weekly' ? 1 : dayCount;
    const pctOfTarget =
      targetUnits > 0 ? Math.min(100, Math.round((completedUnits / targetUnits) * 100)) : 0;

    const formattedValue =
      frequency === 'weekly'
        ? completedUnits > 0
          ? tickEntries.length > 1
            ? `Done (${tickEntries.length} logs)`
            : 'Done this week'
          : '0 of 1 week'
        : `${completedUnits} of ${targetUnits} days`;

    const formattedTarget = frequency === 'weekly' ? '1 week' : `${targetUnits} days`;
    const progressBarLabel =
      frequency === 'weekly'
        ? `${habit.name} · Weekly check-off completion`
        : `${habit.name} · Completed days (${completedUnits} of ${targetUnits} days)`;

    return {
      mode,
      metricKind: 'tick',
      value: completedUnits,
      targetValue: targetUnits,
      formattedValue,
      formattedTarget,
      progressBarLabel,
      pctOfTarget,
      completedDays: doneDaySet.size,
      activeDays: doneDaySet.size,
      eventCount: tickEntries.length,
      hasActivity: tickEntries.length > 0,
    };
  }

  if (mode === 'counter') {
    const unit = (habit.unitLabel || '').trim() || 'units';
    const rawTarget = Math.max(1, Math.round(habit.dailyTargetCount || 1));
    const counterEntries = matching.filter(
      (e) => getEntryTrackingMode(e, allHabits) === 'counter' || isNonTimedHabitEntry(e, allHabits)
    );
    const totalCount = counterEntries.reduce((sum, e) => sum + getEntryCounterAmount(e), 0);
    const targetValue = frequency === 'weekly' ? rawTarget : rawTarget * dayCount;
    const pctOfTarget =
      targetValue > 0 ? Math.min(100, Math.round((totalCount / targetValue) * 100)) : 0;

    const byDay = new Map<string, number>();
    for (const e of counterEntries) {
      const ymd = resolveWeeklyEntryDate(e);
      if (ymd) byDay.set(ymd, (byDay.get(ymd) || 0) + getEntryCounterAmount(e));
    }
    let completedDays = 0;
    for (const val of byDay.values()) {
      if (frequency === 'weekly' ? val > 0 : val >= rawTarget) {
        completedDays += 1;
      }
    }

    return {
      mode,
      metricKind: 'counter',
      value: totalCount,
      targetValue,
      unitLabel: unit,
      formattedValue: `${Math.round(totalCount).toLocaleString('en-US')} ${unit}`,
      formattedTarget: `${Math.round(targetValue).toLocaleString('en-US')} ${unit}`,
      progressBarLabel: `${habit.name} · Amount recorded (${unit}) vs ${frequency === 'weekly' ? 'weekly' : `${dayCount}-day`} target`,
      pctOfTarget,
      completedDays,
      activeDays: byDay.size,
      eventCount: counterEntries.length,
      hasActivity: totalCount > 0,
    };
  }

  if (mode === 'subhabits') {
    const defs = Array.isArray(habit.subHabits) ? habit.subHabits : [];
    const validIds = new Set(defs.map((s) => s.id));
    const subEntries = matching.filter(
      (e) => getEntryTrackingMode(e, allHabits) === 'subhabits' || Array.isArray(e.completedSubHabitIds)
    );

    const latestBySlot = new Map<string, { ts: number; entry: TimeEntry }>();
    const activeDaySet = new Set<string>();

    for (const e of subEntries) {
      const ymd = resolveWeeklyEntryDate(e);
      if (!ymd) continue;
      const slotKey =
        frequency === 'weekly' ? getHabitPeriodBounds(ymd, 'weekly').startYmd : ymd;
      const ts = getEntryTimestampMs(e);
      const prev = latestBySlot.get(slotKey);
      if (!prev || ts >= prev.ts) {
        latestBySlot.set(slotKey, { ts, entry: e });
      }
      if (Array.isArray(e.completedSubHabitIds) && e.completedSubHabitIds.length > 0) {
        activeDaySet.add(ymd);
      }
    }

    let doneSteps = 0;
    let completedDays = 0;
    let maxRawIds = 0;

    for (const { entry } of latestBySlot.values()) {
      const rawIds = Array.isArray(entry.completedSubHabitIds) ? entry.completedSubHabitIds : [];
      const cleanIds =
        validIds.size > 0
          ? Array.from(new Set(rawIds.filter((id) => validIds.has(id))))
          : Array.from(new Set(rawIds.filter(Boolean)));
      if (cleanIds.length > maxRawIds) maxRawIds = cleanIds.length;
      doneSteps += cleanIds.length;
      if (defs.length > 0 && cleanIds.length >= defs.length) {
        completedDays += 1;
      }
    }

    const slots = frequency === 'weekly' ? 1 : dayCount;
    const stepsPerSlot = defs.length > 0 ? defs.length : maxRawIds;
    const totalSteps = stepsPerSlot * slots;
    const pctOfTarget =
      totalSteps > 0 ? Math.min(100, Math.round((doneSteps / totalSteps) * 100)) : 0;

    return {
      mode,
      metricKind: 'subhabits',
      value: doneSteps,
      targetValue: totalSteps,
      unitLabel: 'steps',
      formattedValue:
        totalSteps > 0
          ? `${doneSteps} / ${totalSteps} steps (${pctOfTarget}%)`
          : `${doneSteps} steps`,
      formattedTarget: `${totalSteps} steps`,
      progressBarLabel: `${habit.name} · Completed routine steps`,
      pctOfTarget,
      completedDays,
      activeDays: activeDaySet.size,
      eventCount: subEntries.length,
      hasActivity: doneSteps > 0,
    };
  }

  // Timed habit
  const dailyTargetMins = Math.max(15, Number(habit.dailyTargetMinutes) || 60);
  const targetMinutes = frequency === 'weekly' ? dailyTargetMins : dailyTargetMins * dayCount;
  const timedEntries = matching.filter((e) => !isNonTimedHabitEntry(e, allHabits));
  const perDayMins = new Map<string, number>();
  let totalMinutes = 0;

  for (const e of timedEntries) {
    const mins = getEffectiveEntryDurationMinutes(e, allHabits);
    totalMinutes += mins;
    const ymd = resolveWeeklyEntryDate(e);
    if (ymd && mins > 0) {
      perDayMins.set(ymd, (perDayMins.get(ymd) || 0) + mins);
    }
  }

  let completedDays = 0;
  for (const mins of perDayMins.values()) {
    if (mins >= (frequency === 'weekly' ? 1 : Math.min(30, dailyTargetMins * 0.5))) {
      completedDays += 1;
    }
  }

  const pctOfTarget =
    targetMinutes > 0 ? Math.min(100, Math.round((totalMinutes / targetMinutes) * 100)) : 0;

  return {
    mode: 'timed',
    metricKind: 'duration',
    value: totalMinutes,
    targetValue: targetMinutes,
    unitLabel: 'minutes',
    formattedValue: formatMinutesHm(totalMinutes),
    formattedTarget: formatMinutesHm(targetMinutes),
    progressBarLabel: `${habit.name} · Time logged vs ${frequency === 'weekly' ? 'weekly' : `${dayCount}-day`} target`,
    pctOfTarget,
    completedDays,
    activeDays: perDayMins.size,
    eventCount: timedEntries.length,
    hasActivity: totalMinutes > 0,
  };
}

function buildKairaCopy(params: {
  isPreview: boolean;
  hasAnyActivity: boolean;
  study: WeeklyReviewStudySummary;
  sleep: WeeklyReviewSleepSummary;
  topActivity: WeeklyActivityHighlight | null;
  consistency: WeeklyConsistencySummary;
}): { intro: string; summary: string; signOff: string } {
  const { isPreview, hasAnyActivity, study, sleep, topActivity, consistency } = params;

  if (!hasAnyActivity) {
    return {
      intro: isPreview
        ? "This week is a clean slate so far. Even one quiet study block or habit check-off starts building momentum."
        : "This week looks quiet on the log. Whenever you're ready, a single small block next week is all it takes to restart.",
      summary: "No logged hours or habits yet for this window.",
      signOff: "I'm cheering for your next small win. Take a breath and begin at your own pace.",
    };
  }

  const intro = isPreview
    ? `Here's an honest look at how your week is shaping up across ${study.elapsedDays} ${study.elapsedDays === 1 ? 'day' : 'days'} so far.`
    : "Your week is wrapped. Let's look calmly at the real effort you put in and where things stood.";

  let summary = '';
  if (study.comparison.status === 'comparable' && study.comparison.pctChange !== null) {
    if (study.comparison.pctChange > 5) {
      summary = `Study rose ${study.comparison.pctChange}% from last week across ${study.daysStudied} active days.`;
    } else if (study.comparison.pctChange < -5) {
      summary = `Study eased by ${Math.abs(study.comparison.pctChange)}% compared with last week—lighter weeks happen and help you reset.`;
    } else {
      summary = `Steady pacing this week, matching last week closely across ${study.daysStudied} study days.`;
    }
  } else if (topActivity) {
    summary = `${topActivity.label} led the way at ${topActivity.formattedValue}${
      consistency.mostConsistentHabit ? ` with strong follow-through` : ''
    }.`;
  } else if (sleep.nightsLogged > 0) {
    summary = `You logged ${sleep.nightsLogged} nights of sleep averaging ${formatMinutesHm(
      sleep.averageMinutesPerNight
    )}.`;
  } else {
    summary = `You showed up on ${study.daysStudied} study ${study.daysStudied === 1 ? 'day' : 'days'} this week.`;
  }

  const signOff = isPreview
    ? "Keep going steadily—your final snapshot will be waiting after Sunday."
    : "Well done taking time to reflect. Carry what worked into next week—I'll see you on the next check-in.";

  return { intro, summary, signOff };
}

export interface BuildWeeklyReviewInput {
  weekStart: string;
  entries: TimeEntry[];
  habits: CustomHabit[];
  dayOffDates?: string[];
  dailyStudyTargetMinutes?: number;
  visibility?: ActivityVisibility;
  isPreview?: boolean;
  asOfDate?: string; // Used when isPreview = true to limit elapsed days cleanly
  createdAt?: string;
}

export function buildWeeklyReviewSnapshot(input: BuildWeeklyReviewInput): WeeklyReviewSnapshot {
  const {
    weekStart: rawWeekStart,
    entries,
    habits,
    dayOffDates = [],
    dailyStudyTargetMinutes = BASE_STUDY_TARGET_MINUTES,
    visibility,
    isPreview = false,
    asOfDate,
    createdAt = new Date().toISOString(),
  } = input;

  const bounds = getHabitPeriodBounds(rawWeekStart, 'weekly');
  const weekStart = bounds.startYmd;
  const weekEnd = bounds.endYmd;

  const effectiveEndYmd =
    isPreview && asOfDate && isValidYmd(asOfDate)
      ? asOfDate < weekStart
        ? weekStart
        : asOfDate > weekEnd
        ? weekEnd
        : asOfDate
      : weekEnd;

  const evalDates = enumerateDatesInclusive(weekStart, effectiveEndYmd);
  const elapsedDays = Math.max(1, evalDates.length);

  // Equivalent prior-week slice: Mon..(Mon + elapsedDays - 1) of previous week
  const prevWeekStart = shiftYmd(weekStart, -7);
  const prevEffectiveEndYmd = shiftYmd(prevWeekStart, elapsedDays - 1);

  const currRaw = evaluateWindowCoreMetrics({
    entries,
    habits,
    startYmd: weekStart,
    endYmd: effectiveEndYmd,
    dayOffDates,
    dailyStudyTargetMinutes,
    visibility,
  });

  const prevRaw = evaluateWindowCoreMetrics({
    entries,
    habits,
    startYmd: prevWeekStart,
    endYmd: prevEffectiveEndYmd,
    dayOffDates,
    dailyStudyTargetMinutes,
    visibility,
  });

  const compareSuffix = isPreview ? 'vs same point last week' : 'vs last week';

  const studyAvgPerDay = Math.round(currRaw.studyMinutes / elapsedDays);
  const studyTarget = Math.max(0, currRaw.weeklyStudyTargetMinutes);
  const studyPct =
    studyTarget > 0
      ? Math.min(100, Math.round((currRaw.studyMinutes / studyTarget) * 100))
      : currRaw.studyMinutes > 0
      ? 100
      : 0;

  const study: WeeklyReviewStudySummary = {
    totalMinutes: currRaw.studyMinutes,
    daysStudied: currRaw.daysStudied,
    elapsedDays,
    averageMinutesPerDay: studyAvgPerDay,
    weekdayGoalDays: currRaw.weekdayGoalDays,
    goalDaysMet: currRaw.studyGoalDaysMet,
    weeklyTargetMinutes: studyTarget,
    pctOfTarget: studyPct,
    progressBarLabel:
      studyTarget > 0
        ? `Study hours vs ${currRaw.weekdayGoalDays}-day weekday target (${formatMinutesHm(studyTarget)})`
        : 'Study hours logged this week',
    comparison: buildWeeklyMetricComparison(currRaw.studyMinutes, prevRaw.studyMinutes, {
      suffix: compareSuffix,
    }),
  };

  const sleepTargetTotal = currRaw.sleepNights > 0
    ? currRaw.sleepNights * SLEEP_TARGET_MINUTES_PER_NIGHT
    : elapsedDays * SLEEP_TARGET_MINUTES_PER_NIGHT;
  const sleepPct =
    currRaw.sleepNights > 0
      ? Math.min(100, Math.round((currRaw.sleepAveragePerNight / SLEEP_TARGET_MINUTES_PER_NIGHT) * 100))
      : 0;

  const sleepComparison =
    currRaw.sleepNights > 0 && prevRaw.sleepNights > 0
      ? buildWeeklyMetricComparison(currRaw.sleepAveragePerNight, prevRaw.sleepAveragePerNight, {
          suffix: `${compareSuffix} avg`,
        })
      : currRaw.sleepNights > 0 && prevRaw.sleepNights === 0
      ? buildWeeklyMetricComparison(currRaw.sleepAveragePerNight, 0, {
          suffix: `${compareSuffix} avg`,
        })
      : buildWeeklyMetricComparison(0, 0, { comparable: false });

  const sleep: WeeklyReviewSleepSummary = {
    totalMinutes: currRaw.sleepMinutes,
    nightsLogged: currRaw.sleepNights,
    averageMinutesPerNight: currRaw.sleepAveragePerNight,
    targetMinutesPerNight: SLEEP_TARGET_MINUTES_PER_NIGHT,
    pctOfTarget: sleepPct,
    progressBarLabel:
      currRaw.sleepNights > 0
        ? `Average nightly sleep vs 8h goal (${formatMinutesHm(SLEEP_TARGET_MINUTES_PER_NIGHT)})`
        : `Sleep logged vs 8h nightly goal (${formatMinutesHm(sleepTargetTotal)})`,
    comparison: sleepComparison,
  };

  // Build candidate meaningful activities in their own native metrics (never mixed units)
  interface RankedCandidate {
    highlight: WeeklyActivityHighlight;
    rankScore: number;
    isHabit: boolean;
  }

  const candidates: RankedCandidate[] = [];
  const habitHighlights: Array<{ highlight: WeeklyActivityHighlight; consistencyScore: number }> = [];

  if (currRaw.studyMinutes > 0) {
    const studyHighlight: WeeklyActivityHighlight = {
      id: 'study',
      label: 'Focused Study',
      colorHex: '#34d399',
      metricKind: 'duration',
      frequency: 'daily',
      value: currRaw.studyMinutes,
      targetValue: Math.max(currRaw.studyMinutes, studyTarget),
      unitLabel: 'minutes',
      formattedValue: formatMinutesHm(currRaw.studyMinutes),
      formattedTarget: studyTarget > 0 ? formatMinutesHm(studyTarget) : `${currRaw.daysStudied} days`,
      progressBarLabel: study.progressBarLabel,
      pctOfTarget: studyPct,
      completedDays: currRaw.studyGoalDaysMet,
      activeDays: currRaw.daysStudied,
      eventCount: currRaw.daysStudied,
      comparison: study.comparison,
    };
    candidates.push({
      highlight: studyHighlight,
      rankScore: studyPct * 100 + currRaw.daysStudied * 12 + (currRaw.studyMinutes > 0 ? 15 : 0),
      isHabit: false,
    });
  }

  if (visibility?.habits !== false) {
    for (const habit of habits) {
      const currEval = evaluateHabitInWindow(habit, entries, habits, weekStart, effectiveEndYmd);
      if (!currEval.hasActivity) continue;

      const prevEval = evaluateHabitInWindow(
        habit,
        entries,
        habits,
        prevWeekStart,
        prevEffectiveEndYmd
      );

      // Only compare across weeks if tracking mode stayed identical & no mode switch spanned these windows
      const modeSwitchSpan = getHabitModeChangesInRange(habit, prevWeekStart, effectiveEndYmd);
      const sameMode = currEval.mode === prevEval.mode && modeSwitchSpan.length === 0;
      const comparison = buildWeeklyMetricComparison(currEval.value, prevEval.value, {
        comparable: sameMode,
        suffix: compareSuffix,
      });

      const highlight: WeeklyActivityHighlight = {
        id: `habit:${habit.id}`,
        label: habit.name,
        colorHex: HABIT_COLOR_HEX[habit.colorTheme] || '#c084fc',
        metricKind: currEval.metricKind,
        trackingMode: currEval.mode,
        frequency: getHabitFrequency(habit),
        value: currEval.value,
        targetValue: currEval.targetValue,
        ...(currEval.unitLabel ? { unitLabel: currEval.unitLabel } : {}),
        formattedValue: currEval.formattedValue,
        formattedTarget: currEval.formattedTarget,
        progressBarLabel: currEval.progressBarLabel,
        pctOfTarget: currEval.pctOfTarget,
        completedDays: currEval.completedDays,
        activeDays: currEval.activeDays,
        eventCount: currEval.eventCount,
        comparison,
      };

      const consistencyScore =
        currEval.completedDays * 100 +
        currEval.activeDays * 25 +
        currEval.pctOfTarget * 2 +
        Math.min(20, currEval.eventCount);

      habitHighlights.push({ highlight, consistencyScore });
      candidates.push({
        highlight,
        rankScore:
          currEval.pctOfTarget * 100 + currEval.activeDays * 14 + currEval.completedDays * 10,
        isHabit: true,
      });
    }
  }

  if (visibility?.sleep !== false && currRaw.sleepMinutes > 0) {
    const sleepHighlight: WeeklyActivityHighlight = {
      id: 'sleep',
      label: 'Restorative Sleep',
      colorHex: '#38bdf8',
      metricKind: 'duration',
      frequency: 'daily',
      value: currRaw.sleepMinutes,
      targetValue: currRaw.sleepNights * SLEEP_TARGET_MINUTES_PER_NIGHT,
      unitLabel: 'minutes',
      formattedValue: formatMinutesHm(currRaw.sleepMinutes),
      formattedTarget: `${currRaw.sleepNights} ${currRaw.sleepNights === 1 ? 'night' : 'nights'}`,
      progressBarLabel: sleep.progressBarLabel,
      pctOfTarget: sleepPct,
      completedDays: currRaw.sleepNights,
      activeDays: currRaw.sleepNights,
      eventCount: currRaw.sleepNights,
      comparison: sleep.comparison,
    };
    candidates.push({
      highlight: sleepHighlight,
      rankScore: sleepPct * 90 + currRaw.sleepNights * 10,
      isHabit: false,
    });
  }

  if (visibility?.life !== false && currRaw.lifeMinutes > 0) {
    const prevLifeHighlightPct =
      prevRaw.lifeMinutes > 0 ? Math.min(100, Math.round((prevRaw.lifeMinutes / (elapsedDays * 60)) * 100)) : 0;
    void prevLifeHighlightPct;
    const lifeTarget = elapsedDays * 60;
    const lifePct = Math.min(100, Math.round((currRaw.lifeMinutes / lifeTarget) * 100));
    candidates.push({
      highlight: {
        id: 'life',
        label: 'Life & Leisure',
        colorHex: '#fb7185',
        metricKind: 'duration',
        frequency: 'daily',
        value: currRaw.lifeMinutes,
        targetValue: lifeTarget,
        unitLabel: 'minutes',
        formattedValue: formatMinutesHm(currRaw.lifeMinutes),
        formattedTarget: `${elapsedDays} days`,
        progressBarLabel: 'Life & leisure balance logged',
        pctOfTarget: lifePct,
        completedDays: 0,
        activeDays: 0,
        eventCount: 1,
        comparison: buildWeeklyMetricComparison(currRaw.lifeMinutes, prevRaw.lifeMinutes, {
          suffix: compareSuffix,
        }),
      },
      rankScore: lifePct * 70 + 10,
      isHabit: false,
    });
  }

  candidates.sort((a, b) => {
    if (b.rankScore !== a.rankScore) return b.rankScore - a.rankScore;
    if (a.isHabit !== b.isHabit) return a.isHabit ? -1 : 1;
    return a.highlight.label.localeCompare(b.highlight.label);
  });

  const topActivities = candidates.slice(0, 3).map((c) => c.highlight);
  const topActivity = topActivities[0] || null;

  habitHighlights.sort((a, b) => {
    if (b.consistencyScore !== a.consistencyScore) return b.consistencyScore - a.consistencyScore;
    return a.highlight.label.localeCompare(b.highlight.label);
  });
  const mostConsistentHabit = habitHighlights[0]?.highlight || null;

  const goalRatePct =
    currRaw.totalScheduledDays > 0
      ? Math.min(100, Math.round((currRaw.overallGoalDaysHit / currRaw.totalScheduledDays) * 100))
      : 0;
  const prevGoalRatePct =
    prevRaw.totalScheduledDays > 0
      ? Math.min(100, Math.round((prevRaw.overallGoalDaysHit / prevRaw.totalScheduledDays) * 100))
      : 0;

  const consistencyComparison =
    currRaw.totalScheduledDays > 0 && prevRaw.totalScheduledDays > 0 && prevRaw.hasAnyActivity
      ? buildWeeklyMetricComparison(goalRatePct, prevGoalRatePct, { suffix: compareSuffix })
      : currRaw.hasAnyActivity && !prevRaw.hasAnyActivity
      ? buildWeeklyMetricComparison(goalRatePct > 0 ? goalRatePct : 1, 0, { suffix: compareSuffix })
      : buildWeeklyMetricComparison(0, 0, { comparable: false });

  const consistency: WeeklyConsistencySummary = {
    mostConsistentHabit,
    overallGoalDaysHit: currRaw.overallGoalDaysHit,
    totalScheduledDays: currRaw.totalScheduledDays,
    goalRatePct,
    progressBarLabel:
      currRaw.totalScheduledDays > 0
        ? `Weekly goal days met (${currRaw.overallGoalDaysHit} of ${currRaw.totalScheduledDays} days)`
        : 'Consistency across active days',
    comparison: consistencyComparison,
  };

  const kairaCopy = buildKairaCopy({
    isPreview,
    hasAnyActivity: currRaw.hasAnyActivity,
    study,
    sleep,
    topActivity,
    consistency,
  });

  const fullWeekDates = enumerateDatesInclusive(weekStart, weekEnd);
  const dailyStudyMinutes = fullWeekDates.map((ymd) => currRaw.studyByDayMap.get(ymd) || 0);
  const dailySleepMinutes = fullWeekDates.map((ymd) => currRaw.sleepByDayMap.get(ymd) || 0);
  const dailyHabitsList =
    visibility?.habits === false ? [] : habits.filter((h) => getHabitFrequency(h) === 'daily');
  const dailyGoalStatus: Array<'hit' | 'partial' | 'rest' | 'none'> = fullWeekDates.map((ymd) => {
    if (isPreview && ymd > effectiveEndYmd) return 'none';
    if (isFreeDay(ymd, dayOffDates)) return 'rest';
    const dayStudy = currRaw.studyByDayMap.get(ymd) || 0;
    if (dailyStudyTargetMinutes > 0 && dayStudy >= dailyStudyTargetMinutes) return 'hit';
    if (dayStudy > 0) return 'partial';
    if (dailyHabitsList.some((h) => evaluateHabitInWindow(h, entries, habits, ymd, ymd).pctOfTarget >= 100)) {
      return 'hit';
    }
    if (dailyHabitsList.some((h) => evaluateHabitInWindow(h, entries, habits, ymd, ymd).hasActivity)) {
      return 'partial';
    }
    return 'none';
  });

  return {
    id: isPreview ? `wr_preview_${weekStart}` : `wr_${weekStart}`,
    weekStart,
    weekEnd,
    weekLabel: formatWeekRangeLabel(weekStart, weekEnd),
    isPreview,
    createdAt,
    hasAnyActivity: currRaw.hasAnyActivity,
    dailyStudyMinutes,
    dailySleepMinutes,
    dailyGoalStatus,
    study,
    sleep,
    topActivity,
    topActivities,
    consistency,
    kairaIntroLine: kairaCopy.intro,
    kairaSummaryLine: kairaCopy.summary,
    kairaSignOffLine: kairaCopy.signOff,
  };
}

export function buildCurrentWeekPreviewSnapshot(input: {
  todayYmd: string;
  entries: TimeEntry[];
  habits: CustomHabit[];
  dayOffDates?: string[];
  dailyStudyTargetMinutes?: number;
  visibility?: ActivityVisibility;
}): WeeklyReviewSnapshot {
  const safeToday = isValidYmd(input.todayYmd) ? input.todayYmd : formatLocalYMD(new Date());
  const { startYmd } = getHabitPeriodBounds(safeToday, 'weekly');
  return buildWeeklyReviewSnapshot({
    weekStart: startYmd,
    entries: input.entries,
    habits: input.habits,
    dayOffDates: input.dayOffDates,
    dailyStudyTargetMinutes: input.dailyStudyTargetMinutes,
    visibility: input.visibility,
    isPreview: true,
    asOfDate: safeToday,
  });
}

export function syncCompletedWeeklyReviews(params: {
  existingState: WeeklyReviewStoreState;
  entries: TimeEntry[];
  habits: CustomHabit[];
  todayYmd: string;
  dayOffDates?: string[];
  dailyStudyTargetMinutes?: number;
  visibility?: ActivityVisibility;
}): { nextState: WeeklyReviewStoreState; createdWeekStarts: string[]; didChange: boolean } {
  const {
    existingState,
    entries,
    habits,
    todayYmd,
    dayOffDates = [],
    dailyStudyTargetMinutes = BASE_STUDY_TARGET_MINUTES,
    visibility,
  } = params;

  const safeToday = isValidYmd(todayYmd) ? todayYmd : formatLocalYMD(new Date());
  const currentWeek = getHabitPeriodBounds(safeToday, 'weekly');
  const lastCompletedWeek = getHabitPeriodBounds(shiftYmd(currentWeek.startYmd, -7), 'weekly');

  const existingByWeekStart = new Map<string, WeeklyReviewSnapshot>();
  for (const r of existingState.reviews) {
    if (r && isValidYmd(r.weekStart) && !r.isPreview && !existingByWeekStart.has(r.weekStart)) {
      existingByWeekStart.set(r.weekStart, r);
    }
  }
  const dismissedSet = new Set(existingState.dismissedWeekStarts.filter(isValidYmd));

  // Discover completed weeks with recorded activity
  const activeWeekStarts = new Set<string>();
  let earliestActiveDate = '';

  for (const entry of entries) {
    if (!entry || entry.type === 'day_boundary' || entry.type === 'desk') continue;
    const assigned = resolveWeeklyEntryDate(entry);
    if (!isValidYmd(assigned)) continue;
    if (!earliestActiveDate || assigned < earliestActiveDate) {
      earliestActiveDate = assigned;
    }
    const { startYmd, endYmd } = getHabitPeriodBounds(assigned, 'weekly');
    if (isWeekCompleted(endYmd, safeToday)) {
      activeWeekStarts.add(startYmd);
    }
  }

  // Also include immediately finished previous week if the user had already started before it ended
  if (
    earliestActiveDate &&
    earliestActiveDate <= lastCompletedWeek.endYmd &&
    isWeekCompleted(lastCompletedWeek.endYmd, safeToday)
  ) {
    activeWeekStarts.add(lastCompletedWeek.startYmd);
  }

  // Bound backfill to max 52 recent completed weeks to prevent unbounded churn on malformed old timestamps
  const minAllowedWeekStart = shiftYmd(currentWeek.startYmd, -7 * 52);
  const candidateWeeks = Array.from(activeWeekStarts)
    .filter((ws) => ws >= minAllowedWeekStart)
    .sort((a, b) => b.localeCompare(a));

  const createdWeekStarts: string[] = [];
  const nextReviewsMap = new Map(existingByWeekStart);

  for (const ws of candidateWeeks) {
    if (nextReviewsMap.has(ws) || dismissedSet.has(ws)) continue;
    const { endYmd } = getHabitPeriodBounds(ws, 'weekly');
    if (!isWeekCompleted(endYmd, safeToday)) continue;

    const snapshot = buildWeeklyReviewSnapshot({
      weekStart: ws,
      entries,
      habits,
      dayOffDates,
      dailyStudyTargetMinutes,
      visibility,
      isPreview: false,
    });
    nextReviewsMap.set(ws, snapshot);
    createdWeekStarts.push(ws);
  }

  if (createdWeekStarts.length === 0) {
    return {
      nextState: existingState,
      createdWeekStarts: [],
      didChange: false,
    };
  }

  const nextReviews = Array.from(nextReviewsMap.values()).sort((a, b) =>
    b.weekStart.localeCompare(a.weekStart)
  );

  return {
    nextState: {
      reviews: nextReviews,
      dismissedWeekStarts: Array.from(dismissedSet).sort((a, b) => b.localeCompare(a)),
      seenWeekStarts: existingState.seenWeekStarts,
    },
    createdWeekStarts,
    didChange: true,
  };
}

export function deleteWeeklyReviewFromStore(
  state: WeeklyReviewStoreState,
  weekStart: string
): {
  nextState: WeeklyReviewStoreState;
  deletedReview: WeeklyReviewSnapshot | null;
} {
  const target = state.reviews.find((r) => r.weekStart === weekStart) || null;
  if (!target) {
    return { nextState: state, deletedReview: null };
  }
  const nextDismissed = state.dismissedWeekStarts.includes(weekStart)
    ? state.dismissedWeekStarts
    : [weekStart, ...state.dismissedWeekStarts];
  return {
    deletedReview: target,
    nextState: {
      ...state,
      reviews: state.reviews.filter((r) => r.weekStart !== weekStart),
      dismissedWeekStarts: nextDismissed,
    },
  };
}

export function undoDeleteWeeklyReviewInStore(
  state: WeeklyReviewStoreState,
  deletedReview: WeeklyReviewSnapshot
): WeeklyReviewStoreState {
  if (!deletedReview || !isValidYmd(deletedReview.weekStart)) return state;
  const deduped = [
    { ...deletedReview, isPreview: false },
    ...state.reviews.filter((r) => r.weekStart !== deletedReview.weekStart),
  ].sort((a, b) => b.weekStart.localeCompare(a.weekStart));

  return {
    ...state,
    reviews: deduped,
    dismissedWeekStarts: state.dismissedWeekStarts.filter((w) => w !== deletedReview.weekStart),
  };
}

export function markWeeklyReviewSeen(
  state: WeeklyReviewStoreState,
  weekStart: string
): WeeklyReviewStoreState {
  if (!isValidYmd(weekStart) || state.seenWeekStarts.includes(weekStart)) return state;
  return {
    ...state,
    seenWeekStarts: [weekStart, ...state.seenWeekStarts],
  };
}

function sanitizeComparison(raw: unknown): WeeklyMetricComparison {
  if (!raw || typeof raw !== 'object') {
    return {
      status: 'insufficient',
      pctChange: null,
      direction: 'flat',
      label: 'Not enough data',
      shortBadge: 'Not enough data',
    };
  }
  const obj = raw as Record<string, unknown>;
  const status =
    obj.status === 'comparable' || obj.status === 'new' || obj.status === 'insufficient'
      ? obj.status
      : 'insufficient';
  const pctChange = typeof obj.pctChange === 'number' && Number.isFinite(obj.pctChange) ? obj.pctChange : null;
  const direction = obj.direction === 'up' || obj.direction === 'down' ? obj.direction : 'flat';
  const label = typeof obj.label === 'string' && obj.label.trim() ? obj.label : 'Not enough data';
  const shortBadge =
    typeof obj.shortBadge === 'string' && obj.shortBadge.trim()
      ? obj.shortBadge
      : status === 'new'
      ? 'New'
      : 'Not enough data';
  return { status, pctChange, direction, label, shortBadge };
}

function sanitizeHighlight(raw: unknown): WeeklyActivityHighlight | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || typeof obj.label !== 'string') return null;
  const metricKind: WeeklyActivityMetricKind =
    obj.metricKind === 'tick' ||
    obj.metricKind === 'counter' ||
    obj.metricKind === 'subhabits' ||
    obj.metricKind === 'events'
      ? obj.metricKind
      : 'duration';

  return {
    id: obj.id,
    label: obj.label,
    colorHex: typeof obj.colorHex === 'string' ? obj.colorHex : '#34d399',
    metricKind,
    ...(obj.trackingMode === 'timed' ||
    obj.trackingMode === 'tick' ||
    obj.trackingMode === 'counter' ||
    obj.trackingMode === 'subhabits'
      ? { trackingMode: obj.trackingMode }
      : {}),
    frequency: obj.frequency === 'weekly' ? 'weekly' : 'daily',
    value: typeof obj.value === 'number' && Number.isFinite(obj.value) ? obj.value : 0,
    targetValue:
      typeof obj.targetValue === 'number' && Number.isFinite(obj.targetValue) ? obj.targetValue : 0,
    ...(typeof obj.unitLabel === 'string' && obj.unitLabel ? { unitLabel: obj.unitLabel } : {}),
    formattedValue: typeof obj.formattedValue === 'string' ? obj.formattedValue : '0',
    formattedTarget: typeof obj.formattedTarget === 'string' ? obj.formattedTarget : '0',
    progressBarLabel:
      typeof obj.progressBarLabel === 'string' && obj.progressBarLabel
        ? obj.progressBarLabel
        : obj.label,
    pctOfTarget:
      typeof obj.pctOfTarget === 'number' && Number.isFinite(obj.pctOfTarget)
        ? Math.max(0, Math.min(100, Math.round(obj.pctOfTarget)))
        : 0,
    completedDays: typeof obj.completedDays === 'number' ? obj.completedDays : 0,
    activeDays: typeof obj.activeDays === 'number' ? obj.activeDays : 0,
    eventCount: typeof obj.eventCount === 'number' ? obj.eventCount : 0,
    comparison: sanitizeComparison(obj.comparison),
  };
}

export function sanitizeWeeklyReviewStore(raw: unknown): WeeklyReviewStoreState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      reviews: [],
      dismissedWeekStarts: [],
      seenWeekStarts: [],
    };
  }
  const obj = raw as Record<string, unknown>;
  const rawReviews = Array.isArray(obj.reviews) ? obj.reviews : [];
  const seenWeekStartsMap = new Map<string, WeeklyReviewSnapshot>();

  for (const item of rawReviews) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (!isValidYmd(r.weekStart) || !isValidYmd(r.weekEnd)) continue;
    if (seenWeekStartsMap.has(r.weekStart)) continue;

    const studyRaw = (r.study && typeof r.study === 'object' ? r.study : {}) as Record<string, unknown>;
    const sleepRaw = (r.sleep && typeof r.sleep === 'object' ? r.sleep : {}) as Record<string, unknown>;
    const consRaw = (r.consistency && typeof r.consistency === 'object'
      ? r.consistency
      : {}) as Record<string, unknown>;

    const topActivities = Array.isArray(r.topActivities)
      ? r.topActivities.map(sanitizeHighlight).filter((x): x is WeeklyActivityHighlight => !!x)
      : [];
    const topActivity = sanitizeHighlight(r.topActivity) || topActivities[0] || null;
    const mostConsistentHabit = sanitizeHighlight(consRaw.mostConsistentHabit);

    const dailyStudyMinutes = Array.isArray(r.dailyStudyMinutes) && r.dailyStudyMinutes.length === 7
      ? r.dailyStudyMinutes.map((v) => Math.max(0, Number(v) || 0))
      : undefined;
    const dailySleepMinutes = Array.isArray(r.dailySleepMinutes) && r.dailySleepMinutes.length === 7
      ? r.dailySleepMinutes.map((v) => Math.max(0, Number(v) || 0))
      : undefined;
    const dailyGoalStatus = Array.isArray(r.dailyGoalStatus) && r.dailyGoalStatus.length === 7
      ? r.dailyGoalStatus.map((v): 'hit' | 'partial' | 'rest' | 'none' =>
          v === 'hit' || v === 'partial' || v === 'rest' ? v : 'none'
        )
      : undefined;

    seenWeekStartsMap.set(r.weekStart, {
      id: typeof r.id === 'string' ? r.id : `wr_${r.weekStart}`,
      weekStart: r.weekStart,
      weekEnd: r.weekEnd,
      weekLabel:
        typeof r.weekLabel === 'string' && r.weekLabel
          ? r.weekLabel
          : formatWeekRangeLabel(r.weekStart, r.weekEnd),
      isPreview: false,
      createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
      hasAnyActivity: Boolean(r.hasAnyActivity),
      ...(dailyStudyMinutes ? { dailyStudyMinutes } : {}),
      ...(dailySleepMinutes ? { dailySleepMinutes } : {}),
      ...(dailyGoalStatus ? { dailyGoalStatus } : {}),
      study: {
        totalMinutes: Number(studyRaw.totalMinutes) || 0,
        daysStudied: Number(studyRaw.daysStudied) || 0,
        elapsedDays: Math.max(1, Number(studyRaw.elapsedDays) || 7),
        averageMinutesPerDay: Number(studyRaw.averageMinutesPerDay) || 0,
        weekdayGoalDays: Number(studyRaw.weekdayGoalDays) || 5,
        goalDaysMet: Number(studyRaw.goalDaysMet) || 0,
        weeklyTargetMinutes: Number(studyRaw.weeklyTargetMinutes) || 0,
        pctOfTarget: Number(studyRaw.pctOfTarget) || 0,
        progressBarLabel:
          typeof studyRaw.progressBarLabel === 'string'
            ? studyRaw.progressBarLabel
            : 'Study hours vs weekly goal',
        comparison: sanitizeComparison(studyRaw.comparison),
      },
      sleep: {
        totalMinutes: Number(sleepRaw.totalMinutes) || 0,
        nightsLogged: Number(sleepRaw.nightsLogged) || 0,
        averageMinutesPerNight: Number(sleepRaw.averageMinutesPerNight) || 0,
        targetMinutesPerNight:
          Number(sleepRaw.targetMinutesPerNight) || SLEEP_TARGET_MINUTES_PER_NIGHT,
        pctOfTarget: Number(sleepRaw.pctOfTarget) || 0,
        progressBarLabel:
          typeof sleepRaw.progressBarLabel === 'string'
            ? sleepRaw.progressBarLabel
            : 'Average nightly sleep vs 8h goal',
        comparison: sanitizeComparison(sleepRaw.comparison),
      },
      topActivity,
      topActivities,
      consistency: {
        mostConsistentHabit,
        overallGoalDaysHit: Number(consRaw.overallGoalDaysHit) || 0,
        totalScheduledDays: Number(consRaw.totalScheduledDays) || 5,
        goalRatePct: Number(consRaw.goalRatePct) || 0,
        progressBarLabel:
          typeof consRaw.progressBarLabel === 'string'
            ? consRaw.progressBarLabel
            : 'Weekly goal days met',
        comparison: sanitizeComparison(consRaw.comparison),
      },
      kairaIntroLine:
        typeof r.kairaIntroLine === 'string'
          ? r.kairaIntroLine
          : "Let's take a calm look at your week together.",
      kairaSummaryLine:
        typeof r.kairaSummaryLine === 'string'
          ? r.kairaSummaryLine
          : 'Your saved totals and habits are summarized below.',
      kairaSignOffLine:
        typeof r.kairaSignOffLine === 'string'
          ? r.kairaSignOffLine
          : "I'll see you next week—keep moving at your own pace.",
    });
  }

  const dismissedWeekStarts = Array.isArray(obj.dismissedWeekStarts)
    ? Array.from(new Set(obj.dismissedWeekStarts.filter(isValidYmd)))
    : [];
  const seenWeekStarts = Array.isArray(obj.seenWeekStarts)
    ? Array.from(new Set(obj.seenWeekStarts.filter(isValidYmd)))
    : [];

  return {
    reviews: Array.from(seenWeekStartsMap.values()).sort((a, b) =>
      b.weekStart.localeCompare(a.weekStart)
    ),
    dismissedWeekStarts,
    seenWeekStarts,
  };
}
