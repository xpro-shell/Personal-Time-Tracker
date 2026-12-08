import { formatLocalYMD } from '../components/DateNavigator';
import { CustomHabit, TimeEntry } from '../types/tracker';
import {
  getEffectiveEntryDurationMinutes,
  getEntryCounterAmount,
  getHabitFrequency,
  isNonTimedHabitEntry,
} from './habitMatching';
import {
  ActivityFilterId,
  ActivityVisibility,
  computeEfficiencyStats,
  computeLongestSession,
  computePlanAdherence,
  entryMatchesActivity,
  formatMinutesHm,
  formatSignedMinutesHm,
  ProgressBucket,
  ProgressSeriesResult,
  ProgressTimeframe,
} from './progressAnalytics';
import { isEntryOnLocalDate } from './sessionRollover';
import { TimetablePeriod } from './timetableAndWorkspace';

export interface ProgressSummaryCard {
  id?: ProgressMetricId;
  label: string;
  value: string;
  sublabel?: string;
  tone?: 'neutral' | 'positive' | 'warning' | 'accent';
  progressPct?: number;
  weekDots?: Array<{
    dayShort: string;
    ymd: string;
    status: 'done' | 'missed' | 'upcoming' | 'open' | 'rest';
  }>;
}

export type ProgressDataLensId =
  | 'summary'
  | 'effectiveness'
  | 'attendance'
  | 'focus'
  | 'custom';

export type ProgressMetricId =
  | 'total_time'
  | 'daily_average'
  | 'peak_bucket'
  | 'sessions_count'
  | 'effectiveness_pct'
  | 'goal_balance'
  | 'plan_adherence'
  | 'timer_efficiency'
  | 'days_done_week'
  | 'days_not_done_week'
  | 'longest_session';

export interface ProgressLensDefinition {
  id: Exclude<ProgressDataLensId, 'custom'>;
  name: string;
  tagline: string;
  metrics: ProgressMetricId[];
}

export interface ProgressMetricCatalogItem {
  id: ProgressMetricId;
  label: string;
  hint: string;
}

export const PROGRESS_DATA_LENSES: ProgressLensDefinition[] = [
  {
    id: 'summary',
    name: 'Balanced Summary',
    tagline: 'Total time, Daily average & Best day',
    metrics: ['total_time', 'daily_average', 'peak_bucket'],
  },
  {
    id: 'effectiveness',
    name: 'Effectiveness',
    tagline: 'Goal % achieved, target pace & plan/timer quality',
    metrics: ['effectiveness_pct', 'goal_balance', 'plan_adherence'],
  },
  {
    id: 'attendance',
    name: 'Weekly Attendance',
    tagline: 'Days done vs days not done this week',
    metrics: ['days_done_week', 'days_not_done_week', 'total_time'],
  },
  {
    id: 'focus',
    name: 'Focus Depth',
    tagline: 'Total time, sessions & longest deep block',
    metrics: ['total_time', 'sessions_count', 'longest_session'],
  },
];

export const PROGRESS_METRIC_CATALOG: ProgressMetricCatalogItem[] = [
  { id: 'total_time', label: 'Total Time', hint: 'Logged hours or units in view' },
  { id: 'daily_average', label: 'Daily Average', hint: 'Pace per elapsed day' },
  { id: 'peak_bucket', label: 'Best / Peak', hint: 'Highest day or busiest hour' },
  { id: 'sessions_count', label: 'Sessions', hint: 'Logged entries in period' },
  { id: 'effectiveness_pct', label: 'Effectiveness %', hint: 'Completion vs target' },
  { id: 'goal_balance', label: 'Goal Pace', hint: 'Ahead or remaining vs goal' },
  { id: 'days_done_week', label: 'Days Done (Week)', hint: 'Mon–Sun active days hit' },
  { id: 'days_not_done_week', label: 'Not Done (Week)', hint: 'Missed days in this week' },
  { id: 'plan_adherence', label: 'Plan Adherence', hint: 'Timetable planned vs actual' },
  { id: 'timer_efficiency', label: 'Timer Efficiency', hint: 'Active focus vs paused wall time' },
  { id: 'longest_session', label: 'Longest Session', hint: 'Deepest uninterrupted block' },
];

export interface ProgressSummaryResult {
  totalMinutes: number;
  totalLabel: string;
  elapsedDays: number;
  dailyAverageMinutes: number;
  dailyAverageLabel: string;
  sessionCount: number;
  bestLabel: string;
  busiestHourLabel: string;
  hasAnyLogged: boolean;
  items: [ProgressSummaryCard, ProgressSummaryCard, ProgressSummaryCard];
}

export interface ComputeProgressSummaryOptions {
  series: ProgressSeriesResult;
  entries?: TimeEntry[];
  timeframe: ProgressTimeframe;
  viewDate: string;
  nowMs?: number;
}

export interface ComputeDataRepresentationOptions extends ComputeProgressSummaryOptions {
  activityFilter: ActivityFilterId;
  habits: CustomHabit[];
  visibility?: ActivityVisibility;
  timetablePeriods?: TimetablePeriod[];
  lensId: ProgressDataLensId;
  customMetrics?: ProgressMetricId[];
  dayOffDates?: string[];
}

export interface ProgressRepresentationResult {
  lensId: ProgressDataLensId;
  lensName: string;
  cards: ProgressSummaryCard[];
  metricValues: Record<ProgressMetricId, ProgressSummaryCard>;
  weeklyAttendance: {
    doneCount: number;
    notDoneCount: number;
    elapsedCount: number;
    missedDayNames: string[];
    dots: Array<{
      dayShort: string;
      ymd: string;
      status: 'done' | 'missed' | 'upcoming' | 'open' | 'rest';
    }>;
  };
}

function parseYmdLocal(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

function parseYmdUtcMs(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number);
  return Date.UTC(y || 1970, (m || 1) - 1, d || 1);
}

function countStartedDaysInRange(startYmd: string, endYmd: string, todayYmd: string): number {
  if (todayYmd < startYmd) return 0;
  const effectiveEnd = endYmd <= todayYmd ? endYmd : todayYmd;
  if (effectiveEnd < startYmd) return 0;
  const diffDays = Math.floor((parseYmdUtcMs(effectiveEnd) - parseYmdUtcMs(startYmd)) / 86400000);
  return Math.max(0, diffDays + 1);
}

function getVisibleCalendarBounds(
  timeframe: ProgressTimeframe,
  viewDate: string,
  buckets: ProgressBucket[]
): { startYmd: string; endYmd: string } {
  const anchor = parseYmdLocal(viewDate);

  if (timeframe === 'hours') {
    return { startYmd: viewDate, endYmd: viewDate };
  }

  if (timeframe === 'week') {
    const dow = anchor.getDay();
    const diffToMon = dow === 0 ? -6 : 1 - dow;
    const mon = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + diffToMon);
    const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
    return { startYmd: formatLocalYMD(mon), endYmd: formatLocalYMD(sun) };
  }

  if (timeframe === 'weeks') {
    const dow = anchor.getDay();
    const diffToMon = dow === 0 ? -6 : 1 - dow;
    const anchorMon = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + diffToMon);
    const startMon = new Date(anchorMon.getFullYear(), anchorMon.getMonth(), anchorMon.getDate() - 49);
    const endSun = new Date(anchorMon.getFullYear(), anchorMon.getMonth(), anchorMon.getDate() + 6);
    return { startYmd: formatLocalYMD(startMon), endYmd: formatLocalYMD(endSun) };
  }

  if (timeframe === 'months') {
    const firstMonth = new Date(anchor.getFullYear(), anchor.getMonth() - 11, 1);
    const lastDayAnchorMonth = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
    return { startYmd: formatLocalYMD(firstMonth), endYmd: formatLocalYMD(lastDayAnchorMonth) };
  }

  const fallbackYear = anchor.getFullYear();
  const firstYear = Number(buckets[0]?.key) || fallbackYear;
  const lastYear = Number(buckets[buckets.length - 1]?.key) || fallbackYear;
  return { startYmd: `${firstYear}-01-01`, endYmd: `${lastYear}-12-31` };
}

function formatHourRangeLabel(bucket: ProgressBucket): string {
  if (bucket.key.startsWith('h_')) {
    const h = Number(bucket.key.slice(2));
    if (Number.isFinite(h) && h >= 0 && h <= 23) {
      const start = String(h).padStart(2, '0');
      const end = String((h + 1) % 24).padStart(2, '0');
      return `${start}:00-${end}:00`;
    }
  }
  return bucket.subLabel;
}

function getBestFieldTitle(timeframe: ProgressTimeframe): string {
  if (timeframe === 'week') return 'Best day';
  if (timeframe === 'weeks') return 'Best week';
  if (timeframe === 'months') return 'Best month';
  return 'Best year';
}

export function computeProgressSummary(
  options: ComputeProgressSummaryOptions
): ProgressSummaryResult {
  const { series, timeframe, viewDate, nowMs = Date.now() } = options;
  const buckets = series.buckets || [];

  const totalMinutes = buckets.reduce((sum, b) => sum + b.minutes, 0);
  const totalLabel = formatMinutesHm(totalMinutes);
  const hasAnyLogged = totalMinutes > 0;

  // Count unique entries contributing to the visible range (ignoring desk and day_boundary)
  const seenIds = new Set<string>();
  for (const bucket of buckets) {
    for (const entry of bucket.entries) {
      if (!entry || entry.type === 'desk' || entry.type === 'day_boundary') continue;
      seenIds.add(entry.id);
    }
  }
  const sessionCount = seenIds.size;

  // Find peak bucket strictly > 0 minutes
  let bestBucket: ProgressBucket | null = null;
  for (const bucket of buckets) {
    if (bucket.minutes > 0 && (!bestBucket || bucket.minutes > bestBucket.minutes)) {
      bestBucket = bucket;
    }
  }

  const todayYmd = formatLocalYMD(new Date(nowMs));
  const { startYmd, endYmd } = getVisibleCalendarBounds(timeframe, viewDate, buckets);
  const elapsedDays = countStartedDaysInRange(startYmd, endYmd, todayYmd);
  const dailyAverageMinutes = elapsedDays > 0 ? Math.round(totalMinutes / elapsedDays) : 0;
  const dailyAverageLabel = formatMinutesHm(dailyAverageMinutes);

  const busiestHourLabel =
    timeframe === 'hours' && bestBucket
      ? `${formatHourRangeLabel(bestBucket)} - ${formatMinutesHm(bestBucket.minutes)}`
      : '-';

  const bestLabel =
    bestBucket ? `${bestBucket.label} (${formatMinutesHm(bestBucket.minutes)})` : '-';

  const items: [ProgressSummaryCard, ProgressSummaryCard, ProgressSummaryCard] =
    timeframe === 'hours'
      ? [
          { label: 'Total time', value: totalLabel },
          { label: 'Sessions', value: String(sessionCount) },
          { label: 'Busiest hour', value: busiestHourLabel },
        ]
      : [
          { label: 'Total time', value: totalLabel },
          { label: 'Daily average', value: dailyAverageLabel },
          { label: getBestFieldTitle(timeframe), value: bestLabel },
        ];

  return {
    totalMinutes,
    totalLabel,
    elapsedDays,
    dailyAverageMinutes,
    dailyAverageLabel,
    sessionCount,
    bestLabel,
    busiestHourLabel,
    hasAnyLogged,
    items,
  };
}

function getMondayOfWeekYmd(ymd: string): Date {
  const anchor = parseYmdLocal(ymd);
  const dow = anchor.getDay();
  const diffToMon = dow === 0 ? -6 : 1 - dow;
  return new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + diffToMon);
}

function entryCountsAsActivityDone(entry: TimeEntry, habits: CustomHabit[]): boolean {
  if (!entry || entry.type === 'day_boundary') return false;
  if (isNonTimedHabitEntry(entry, habits)) {
    return getEntryCounterAmount(entry) > 0;
  }
  return getEffectiveEntryDurationMinutes(entry, habits) > 0;
}

export function computeDataRepresentation(
  options: ComputeDataRepresentationOptions
): ProgressRepresentationResult {
  const {
    series,
    entries = [],
    timeframe,
    viewDate,
    nowMs = Date.now(),
    activityFilter,
    habits,
    visibility,
    timetablePeriods,
    lensId,
    customMetrics,
    dayOffDates,
  } = options;

  const base = computeProgressSummary({ series, entries, timeframe, viewDate, nowMs });
  const todayYmd = formatLocalYMD(new Date(nowMs));
  const { startYmd, endYmd } = getVisibleCalendarBounds(timeframe, viewDate, series.buckets || []);
  const matchedHabit = activityFilter.startsWith('habit:')
    ? habits.find((h) => h.id === activityFilter.slice(6))
    : undefined;
  const habitMode = matchedHabit?.trackingMode || 'timed';

  // Period entries matching activityFilter (including non-timed tick/counter entries!)
  const periodEntriesMap = new Map<string, TimeEntry>();
  for (const e of entries) {
    if (!e || e.type === 'day_boundary') continue;
    if (!entryMatchesActivity(e, activityFilter, habits, visibility)) continue;
    if (timeframe === 'hours') {
      if (!isEntryOnLocalDate(e, viewDate)) continue;
    } else {
      const inRange = e.assignedDate
        ? e.assignedDate >= startYmd && e.assignedDate <= endYmd
        : (() => {
            const d = new Date(e.startTime);
            if (isNaN(d.getTime())) return false;
            const ymd = formatLocalYMD(d);
            return ymd >= startYmd && ymd <= endYmd;
          })();
      if (!inRange) continue;
    }
    periodEntriesMap.set(e.id, e);
  }
  const periodEntries = Array.from(periodEntriesMap.values());
  const nonTimedPeriodEntries = periodEntries.filter((e) => isNonTimedHabitEntry(e, habits));
  const periodCounterTotal = nonTimedPeriodEntries.reduce(
    (sum, e) => sum + getEntryCounterAmount(e),
    0
  );

  // Weekly Attendance (Mon..Sun of viewDate)
  const mon = getMondayOfWeekYmd(viewDate);
  const weekStartYmd = formatLocalYMD(mon);
  const weekEndYmd = formatLocalYMD(
    new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6)
  );
  const dayOffSet = new Set(Array.isArray(dayOffDates) ? dayOffDates : []);
  const dots: Array<{
    dayShort: string;
    ymd: string;
    status: 'done' | 'missed' | 'upcoming' | 'open' | 'rest';
  }> = [];
  let doneCount = 0;
  let notDoneCount = 0;
  let elapsedCount = 0;
  const missedDayNames: string[] = [];

  for (let i = 0; i < 7; i++) {
    const dayObj = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i);
    const ymd = formatLocalYMD(dayObj);
    const dayShort = dayObj.toLocaleDateString('en-US', { weekday: 'short' });
    const dow = dayObj.getDay();
    const isRestDay =
      activityFilter === 'study' &&
      (dow === 0 || dow === 6 || dayOffSet.has(ymd));

    if (ymd > todayYmd) {
      dots.push({ dayShort, ymd, status: isRestDay ? 'rest' : 'upcoming' });
      continue;
    }

    const isDone = entries.some(
      (e) =>
        entryMatchesActivity(e, activityFilter, habits, visibility) &&
        isEntryOnLocalDate(e, ymd) &&
        entryCountsAsActivityDone(e, habits)
    );
    if (isDone) {
      doneCount += 1;
      elapsedCount += 1;
      dots.push({ dayShort, ymd, status: 'done' });
    } else if (isRestDay) {
      dots.push({ dayShort, ymd, status: 'rest' });
    } else if (ymd === todayYmd) {
      dots.push({ dayShort, ymd, status: 'open' });
    } else {
      elapsedCount += 1;
      notDoneCount += 1;
      missedDayNames.push(dayShort);
      dots.push({ dayShort, ymd, status: 'missed' });
    }
  }

  // Week unit totals (for Attendance card 3 when non-timed or viewing hours)
  const weekEntries = entries.filter((e) => {
    if (!entryMatchesActivity(e, activityFilter, habits, visibility)) return false;
    if (e.type === 'day_boundary') return false;
    const d = e.assignedDate || formatLocalYMD(new Date(e.startTime));
    return d >= weekStartYmd && d <= weekEndYmd;
  });
  const weekTimedMinutes = weekEntries.reduce(
    (sum, e) => sum + getEffectiveEntryDurationMinutes(e, habits),
    0
  );

  // Effectiveness calculation
  let effectivenessPct = 0;
  let effectivenessSub = 'No target set';
  let goalBalanceValue = '-';
  let goalBalanceSub = 'No target set';
  let goalBalanceTone: ProgressSummaryCard['tone'] = 'neutral';

  if (matchedHabit && habitMode === 'counter') {
    const unit = matchedHabit.unitLabel || 'units';
    const rawTarget = Math.max(1, Math.round(matchedHabit.dailyTargetCount || 1));
    const freq = getHabitFrequency(matchedHabit);
    const periodTarget =
      timeframe === 'hours' || freq === 'weekly'
        ? rawTarget
        : rawTarget * Math.max(1, base.elapsedDays || 1);
    effectivenessPct = Math.min(100, Math.round((periodCounterTotal / Math.max(1, periodTarget)) * 100));
    effectivenessSub = `${periodCounterTotal.toLocaleString()} / ${periodTarget.toLocaleString()} ${unit}`;
    const diff = periodCounterTotal - periodTarget;
    if (diff >= 0) {
      goalBalanceValue = `+${diff.toLocaleString()} ${unit}`;
      goalBalanceSub = 'Target reached';
      goalBalanceTone = 'positive';
    } else {
      goalBalanceValue = `${Math.abs(diff).toLocaleString()} ${unit} left`;
      goalBalanceSub = `of ${periodTarget.toLocaleString()} ${unit} goal`;
      goalBalanceTone = 'warning';
    }
  } else if (matchedHabit && habitMode === 'tick') {
    const freq = getHabitFrequency(matchedHabit);
    if (timeframe === 'hours') {
      const doneToday = periodEntries.some((e) => entryCountsAsActivityDone(e, habits));
      effectivenessPct = doneToday ? 100 : 0;
      effectivenessSub = doneToday ? 'Checked off today' : 'Not checked today';
      goalBalanceValue = doneToday ? 'Done' : 'Pending';
      goalBalanceSub = freq === 'weekly' ? 'Weekly check-off' : 'Daily check-off';
      goalBalanceTone = doneToday ? 'positive' : 'warning';
    } else if (freq === 'weekly') {
      const doneWeek = doneCount > 0;
      effectivenessPct = doneWeek ? 100 : 0;
      effectivenessSub = doneWeek ? `${doneCount} active day(s) this week` : 'Not checked this week';
      goalBalanceValue = doneWeek ? 'Done' : '1 left';
      goalBalanceSub = 'Weekly check-off goal';
      goalBalanceTone = doneWeek ? 'positive' : 'warning';
    } else {
      const denom = Math.max(1, elapsedCount || 1);
      effectivenessPct = Math.min(100, Math.round((doneCount / denom) * 100));
      effectivenessSub = `${doneCount} / ${denom} elapsed days`;
      goalBalanceValue = notDoneCount === 0 ? 'On track' : `${notDoneCount} missed`;
      goalBalanceSub = notDoneCount === 0 ? 'Zero missed days' : `Missed: ${missedDayNames.join(', ')}`;
      goalBalanceTone = notDoneCount === 0 ? 'positive' : 'warning';
    }
  } else if (matchedHabit && habitMode === 'subhabits') {
    const freq = getHabitFrequency(matchedHabit);
    const totalSteps = matchedHabit.subHabits?.length || 0;
    const latestSubEntry = [...nonTimedPeriodEntries]
      .reverse()
      .find((e) => e.trackingMode === 'subhabits' || Array.isArray(e.completedSubHabitIds));
    const doneSteps = latestSubEntry?.completedSubHabitIds?.length || 0;
    if (timeframe === 'hours') {
      effectivenessPct =
        totalSteps > 0 ? Math.min(100, Math.round((doneSteps / totalSteps) * 100)) : 0;
      effectivenessSub =
        totalSteps > 0 ? `${doneSteps} / ${totalSteps} steps completed` : 'No sub-habits set';
      goalBalanceValue =
        totalSteps > 0 && doneSteps >= totalSteps
          ? '100% Done'
          : totalSteps > 0
          ? `${totalSteps - doneSteps} left`
          : 'No steps';
      goalBalanceSub = freq === 'weekly' ? 'Weekly sub-habits' : 'Daily sub-habits';
      goalBalanceTone = totalSteps > 0 && doneSteps >= totalSteps ? 'positive' : 'warning';
    } else if (freq === 'weekly') {
      effectivenessPct =
        totalSteps > 0 ? Math.min(100, Math.round((doneSteps / totalSteps) * 100)) : 0;
      effectivenessSub =
        totalSteps > 0 ? `${doneSteps} / ${totalSteps} steps this week` : 'No sub-habits set';
      goalBalanceValue =
        totalSteps > 0 && doneSteps >= totalSteps ? '100% Done' : `${doneSteps}/${totalSteps} steps`;
      goalBalanceSub = 'Weekly sub-habit goal';
      goalBalanceTone = totalSteps > 0 && doneSteps >= totalSteps ? 'positive' : 'warning';
    } else {
      const denom = Math.max(1, elapsedCount || 1);
      effectivenessPct = Math.min(100, Math.round((doneCount / denom) * 100));
      effectivenessSub = `${doneCount} / ${denom} elapsed days`;
      goalBalanceValue = notDoneCount === 0 ? 'On track' : `${notDoneCount} missed`;
      goalBalanceSub = notDoneCount === 0 ? 'Zero missed days' : `Missed: ${missedDayNames.join(', ')}`;
      goalBalanceTone = notDoneCount === 0 ? 'positive' : 'warning';
    }
  } else {
    const isWeeklyTimedHabit = Boolean(
      matchedHabit && habitMode === 'timed' && getHabitFrequency(matchedHabit) === 'weekly'
    );
    const weeklyHabitTarget = matchedHabit ? Math.max(15, matchedHabit.dailyTargetMinutes || 60) : 0;
    const dailyTargetMins = series.activity.dailyTargetMinutes;
    const elapsedTargetMins =
      timeframe === 'hours'
        ? dailyTargetMins
        : isWeeklyTimedHabit && timeframe === 'week'
        ? weeklyHabitTarget
        : dailyTargetMins * Math.max(1, base.elapsedDays || 1);

    if (elapsedTargetMins > 0) {
      effectivenessPct = Math.min(100, Math.round((base.totalMinutes / elapsedTargetMins) * 100));
      effectivenessSub = `${formatMinutesHm(base.totalMinutes)} / ${formatMinutesHm(elapsedTargetMins)} goal`;
      const diffMins = base.totalMinutes - elapsedTargetMins;
      if (diffMins >= 0) {
        goalBalanceValue = `${formatSignedMinutesHm(diffMins)} ahead`;
        goalBalanceSub =
          base.totalMinutes > elapsedTargetMins
            ? `${Math.round((base.totalMinutes / elapsedTargetMins) * 100)}% of pace`
            : 'Target met';
        goalBalanceTone = 'positive';
      } else {
        goalBalanceValue = `${formatMinutesHm(Math.abs(diffMins))} left`;
        goalBalanceSub = `Target ${formatMinutesHm(elapsedTargetMins)}`;
        goalBalanceTone = effectivenessPct >= 75 ? 'accent' : 'warning';
      }
    }
  }

  const planAdherence = computePlanAdherence(entries, viewDate, timetablePeriods, habits);
  const effStats = computeEfficiencyStats(periodEntries, habits);
  const longest = computeLongestSession(periodEntries, habits);

  const totalCardSub =
    matchedHabit && habitMode === 'counter'
      ? `${periodCounterTotal.toLocaleString()} ${matchedHabit.unitLabel || 'units'} logged`
      : matchedHabit && habitMode === 'tick'
      ? `${nonTimedPeriodEntries.length} check-off${nonTimedPeriodEntries.length === 1 ? '' : 's'}`
      : matchedHabit && habitMode === 'subhabits'
      ? `${doneCount} active day${doneCount === 1 ? '' : 's'}`
      : nonTimedPeriodEntries.length > 0 && base.totalMinutes === 0
      ? `${nonTimedPeriodEntries.length} non-timed log${nonTimedPeriodEntries.length === 1 ? '' : 's'}`
      : undefined;

  const totalDisplayValue =
    matchedHabit && habitMode === 'counter' && base.totalMinutes === 0
      ? `${periodCounterTotal.toLocaleString()} ${matchedHabit.unitLabel || 'units'}`
      : matchedHabit && habitMode === 'tick' && base.totalMinutes === 0
      ? `${nonTimedPeriodEntries.length} check-off${nonTimedPeriodEntries.length === 1 ? '' : 's'}`
      : matchedHabit && habitMode === 'subhabits' && base.totalMinutes === 0
      ? `${effectivenessPct}%`
      : base.totalLabel;

  const metricValues: Record<ProgressMetricId, ProgressSummaryCard> = {
    total_time: {
      id: 'total_time',
      label:
        lensId === 'attendance' && timeframe === 'hours'
          ? 'This week total'
          : 'Total time',
      value:
        lensId === 'attendance' && timeframe === 'hours'
          ? matchedHabit && habitMode === 'counter'
            ? `${weekEntries.reduce((s, e) => s + getEntryCounterAmount(e), 0).toLocaleString()} ${matchedHabit.unitLabel || 'units'}`
            : matchedHabit && (habitMode === 'tick' || habitMode === 'subhabits')
            ? `${doneCount} / ${Math.max(1, elapsedCount)} days`
            : formatMinutesHm(weekTimedMinutes)
          : totalDisplayValue,
      sublabel:
        lensId === 'attendance' && timeframe === 'hours'
          ? `Today: ${totalDisplayValue}`
          : totalCardSub,
    },
    daily_average: {
      id: 'daily_average',
      label: timeframe === 'hours' ? 'Sessions' : 'Daily average',
      value: timeframe === 'hours' ? String(periodEntries.length) : base.dailyAverageLabel,
    },
    peak_bucket: {
      id: 'peak_bucket',
      label: timeframe === 'hours' ? 'Busiest hour' : getBestFieldTitle(timeframe),
      value: timeframe === 'hours' ? base.busiestHourLabel : base.bestLabel,
    },
    sessions_count: {
      id: 'sessions_count',
      label: 'Sessions',
      value: String(periodEntries.length),
      sublabel:
        nonTimedPeriodEntries.length > 0
          ? `${nonTimedPeriodEntries.length} check-off/counter`
          : undefined,
    },
    effectiveness_pct: {
      id: 'effectiveness_pct',
      label: 'Effectiveness',
      value: `${effectivenessPct}%`,
      sublabel: effectivenessSub,
      progressPct: effectivenessPct,
      tone:
        effectivenessPct >= 85
          ? 'positive'
          : effectivenessPct >= 50
          ? 'accent'
          : 'warning',
    },
    goal_balance: {
      id: 'goal_balance',
      label: 'Goal pace',
      value: goalBalanceValue,
      sublabel: goalBalanceSub,
      tone: goalBalanceTone,
    },
    plan_adherence: {
      id: 'plan_adherence',
      label: 'Plan adherence',
      value: planAdherence ? `${planAdherence.pct}%` : 'No plan',
      sublabel: planAdherence
        ? `${formatMinutesHm(planAdherence.actualMinutes)} / ${formatMinutesHm(planAdherence.plannedMinutes)}`
        : 'Add blocks in Timetable',
      progressPct: planAdherence ? planAdherence.pct : undefined,
      tone: planAdherence
        ? planAdherence.pct >= 80
          ? 'positive'
          : 'accent'
        : 'neutral',
    },
    timer_efficiency: {
      id: 'timer_efficiency',
      label: 'Timer efficiency',
      value: effStats.pct !== null ? `${effStats.pct}%` : '-',
      sublabel:
        effStats.qualifyingCount > 0
          ? `${effStats.qualifyingCount} timed session${effStats.qualifyingCount === 1 ? '' : 's'}`
          : 'Based on live timer blocks',
      progressPct: effStats.pct !== null ? effStats.pct : undefined,
      tone: effStats.pct !== null && effStats.pct >= 85 ? 'positive' : 'neutral',
    },
    days_done_week: {
      id: 'days_done_week',
      label: 'Done this week',
      value:
        elapsedCount > 0
          ? `${doneCount} / ${elapsedCount} days`
          : dots.some((d) => d.status === 'open')
          ? 'Today open'
          : 'Upcoming',
      sublabel:
        elapsedCount > 0
          ? `${Math.round((doneCount / elapsedCount) * 100)}% of elapsed days`
          : dots.some((d) => d.status === 'open')
          ? 'Today not logged yet'
          : 'Week has not started',
      tone: doneCount > 0 && notDoneCount === 0 ? 'positive' : 'accent',
      weekDots: dots,
    },
    days_not_done_week: {
      id: 'days_not_done_week',
      label: 'Not done (this week)',
      value:
        elapsedCount === 0 && !dots.some((d) => d.status === 'open')
          ? '-'
          : `${notDoneCount} ${notDoneCount === 1 ? 'day' : 'days'}`,
      sublabel:
        elapsedCount === 0 && !dots.some((d) => d.status === 'open')
          ? 'Week has not started'
          : notDoneCount === 0
          ? 'All days done so far'
          : `Missed: ${missedDayNames.join(', ')}`,
      tone:
        elapsedCount === 0 && !dots.some((d) => d.status === 'open')
          ? 'neutral'
          : notDoneCount === 0
          ? 'positive'
          : 'warning',
    },
    longest_session: {
      id: 'longest_session',
      label: 'Longest session',
      value: longest ? formatMinutesHm(longest.minutes) : '-',
      sublabel: longest ? longest.entry.topic || 'Timed session' : 'No timed sessions',
      tone: longest ? 'accent' : 'neutral',
    },
  };

  let resolvedLensId = lensId;
  let activeMetricIds: ProgressMetricId[];

  if (lensId === 'custom' && Array.isArray(customMetrics) && customMetrics.length > 0) {
    activeMetricIds = customMetrics.slice(0, 4);
  } else {
    const def = PROGRESS_DATA_LENSES.find((l) => l.id === lensId) || PROGRESS_DATA_LENSES[0];
    resolvedLensId = def.id;
    activeMetricIds = def.metrics;
  }

  const lensName =
    resolvedLensId === 'custom'
      ? `Custom (${activeMetricIds.length})`
      : PROGRESS_DATA_LENSES.find((l) => l.id === resolvedLensId)?.name || 'Balanced Summary';

  const cards = activeMetricIds.map((mId) => metricValues[mId]);

  return {
    lensId: resolvedLensId,
    lensName,
    cards,
    metricValues,
    weeklyAttendance: {
      doneCount,
      notDoneCount,
      elapsedCount,
      missedDayNames,
      dots,
    },
  };
}
