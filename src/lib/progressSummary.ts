import { formatLocalYMD } from '../components/DateNavigator';
import { CustomHabit, TimeEntry } from '../types/tracker';
import {
  getEffectiveEntryDurationMinutes,
  getEntryCounterAmount,
  getEntryTrackingMode,
  getHabitFrequency,
  isNonTimedHabitEntry,
} from './habitMatching';
import { getEffectiveHabitMode } from './habitModes';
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
  ProgressMetricKind,
  ProgressSeriesResult,
  ProgressTimeframe,
} from './progressAnalytics';
import { getEntryAssignedDate, isEntryOnLocalDate } from './sessionRollover';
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
    tagline: 'Total logged, Average / pace & Best period',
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
    tagline: 'Total logged, sessions & longest block',
    metrics: ['total_time', 'sessions_count', 'longest_session'],
  },
];

export const PROGRESS_METRIC_CATALOG: ProgressMetricCatalogItem[] = [
  { id: 'total_time', label: 'Period Total', hint: 'Logged hours, units, days, or steps' },
  { id: 'daily_average', label: 'Daily Average', hint: 'Pace per elapsed day' },
  { id: 'peak_bucket', label: 'Best / Peak', hint: 'Highest day or busiest hour' },
  { id: 'sessions_count', label: 'Logged Events', hint: 'Sessions & check-offs in period' },
  { id: 'effectiveness_pct', label: 'Effectiveness %', hint: 'Completion vs target' },
  { id: 'goal_balance', label: 'Goal Pace', hint: 'Ahead or remaining vs goal' },
  { id: 'days_done_week', label: 'Days Done (Week)', hint: 'Mon–Sun active days hit' },
  { id: 'days_not_done_week', label: 'Not Done (Week)', hint: 'Missed days in this week' },
  { id: 'plan_adherence', label: 'Plan Adherence', hint: 'Timetable planned vs actual' },
  { id: 'timer_efficiency', label: 'Timer Efficiency', hint: 'Active focus vs paused wall time' },
  { id: 'longest_session', label: 'Longest Session', hint: 'Deepest timed block' },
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
  const kind: ProgressMetricKind = series.effectiveMetricKind || series.metricKind || 'duration';

  const totalMinutes = buckets.reduce((sum, b) => sum + b.minutes, 0);
  const totalLabel =
    series.totalLabel || (kind === 'duration' ? formatMinutesHm(totalMinutes) : String(series.totalValue));
  const hasAnyLogged =
    totalMinutes > 0 || (series.totalValue ?? 0) > 0 || (series.totalEvents ?? 0) > 0;

  const seenIds = new Set<string>();
  for (const bucket of buckets) {
    for (const entry of bucket.entries) {
      if (!entry || entry.type === 'desk' || entry.type === 'day_boundary') continue;
      seenIds.add(entry.id);
    }
  }
  const sessionCount = Math.max(seenIds.size, series.totalEvents ?? 0);

  let bestBucket: ProgressBucket | null = null;
  for (const bucket of buckets) {
    const hasActivity = bucket.value > 0 || bucket.minutes > 0 || bucket.eventCount > 0;
    if (!hasActivity) continue;
    if (!bestBucket || bucket.value > bestBucket.value) {
      bestBucket = bucket;
    }
  }

  const todayYmd = formatLocalYMD(new Date(nowMs));
  const { startYmd, endYmd } = getVisibleCalendarBounds(timeframe, viewDate, buckets);
  const elapsedDays = countStartedDaysInRange(startYmd, endYmd, todayYmd);
  const dailyAverageMinutes =
    elapsedDays > 0 ? Math.round(totalMinutes / elapsedDays) : 0;

  let dailyAverageLabel = formatMinutesHm(dailyAverageMinutes);
  if (kind === 'counter') {
    const avgAmt = elapsedDays > 0 ? Math.round((series.totalValue || 0) / elapsedDays) : 0;
    dailyAverageLabel = `${avgAmt.toLocaleString('en-US')} ${series.unitLabel}/d`;
  } else if (kind === 'tick') {
    const activeDenom = Math.max(1, series.totalTargetDays || elapsedDays || 1);
    const pct = Math.min(100, Math.round(((series.completedDays || 0) / activeDenom) * 100));
    dailyAverageLabel = `${pct}% rate`;
  } else if (kind === 'subhabits') {
    dailyAverageLabel = `${series.subHabitPct || 0}% steps`;
  } else if (kind === 'events') {
    const avgEv = elapsedDays > 0 ? Math.round(((series.totalEvents || 0) / elapsedDays) * 10) / 10 : 0;
    dailyAverageLabel = `${avgEv} logs/d`;
  }

  const bestBucketDisplay = bestBucket
    ? bestBucket.valueLabel || formatMinutesHm(bestBucket.minutes)
    : '-';

  const busiestHourLabel =
    timeframe === 'hours' && bestBucket
      ? `${formatHourRangeLabel(bestBucket)} · ${bestBucketDisplay}`
      : '-';

  const bestLabel = bestBucket ? `${bestBucket.label} (${bestBucketDisplay})` : '-';

  const totalMetricTitle =
    kind === 'counter'
      ? `Total ${series.unitLabel || 'units'}`
      : kind === 'tick'
      ? series.targetFrequency === 'weekly' && timeframe !== 'week' && timeframe !== 'hours'
        ? 'Completed weeks'
        : timeframe === 'hours'
        ? 'Today status'
        : 'Completed days'
      : kind === 'subhabits'
      ? 'Steps completed'
      : kind === 'events'
      ? 'Logged events'
      : 'Total time';

  const items: [ProgressSummaryCard, ProgressSummaryCard, ProgressSummaryCard] =
    timeframe === 'hours'
      ? [
          { label: totalMetricTitle, value: totalLabel },
          { label: kind === 'duration' ? 'Sessions' : 'Logs', value: String(sessionCount) },
          { label: 'Busiest hour', value: busiestHourLabel },
        ]
      : [
          { label: totalMetricTitle, value: totalLabel },
          {
            label:
              kind === 'tick'
                ? 'Completion rate'
                : kind === 'subhabits'
                ? 'Period completion'
                : 'Daily average',
            value: dailyAverageLabel,
          },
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
    const mode = getEntryTrackingMode(entry, habits);
    if (mode === 'subhabits') {
      return Array.isArray(entry.completedSubHabitIds) && entry.completedSubHabitIds.length > 0;
    }
    return getEntryCounterAmount(entry) > 0;
  }
  return getEffectiveEntryDurationMinutes(entry, habits) > 0 || entry.durationMinutes === 0;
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
  const habitMode = matchedHabit ? getEffectiveHabitMode(matchedHabit) : 'timed';
  const habitFrequency = matchedHabit ? getHabitFrequency(matchedHabit) : 'daily';
  const kind: ProgressMetricKind = series.effectiveMetricKind || series.metricKind || 'duration';
  const isWeeklyHabit = Boolean(matchedHabit && habitFrequency === 'weekly');

  const periodEntriesMap = new Map<string, TimeEntry>();
  for (const e of entries) {
    if (!e || e.type === 'day_boundary') continue;
    if (!entryMatchesActivity(e, activityFilter, habits, visibility)) continue;
    if (timeframe === 'hours') {
      if (!isEntryOnLocalDate(e, viewDate)) continue;
    } else {
      const assigned = getEntryAssignedDate(e);
      if (!assigned || assigned < startYmd || assigned > endYmd) continue;
    }
    periodEntriesMap.set(e.id, e);
  }
  const periodEntries = Array.from(periodEntriesMap.values());
  const nonTimedPeriodEntries = periodEntries.filter((e) => isNonTimedHabitEntry(e, habits));
  const timedPeriodEntries = periodEntries.filter(
    (e) => !isNonTimedHabitEntry(e, habits) && getEffectiveEntryDurationMinutes(e, habits) > 0
  );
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
    } else if (isWeeklyHabit) {
      // Weekly habits don't mark individual days as "missed" — keep unlogged days open/optional
      dots.push({ dayShort, ymd, status: ymd === todayYmd ? 'open' : 'rest' });
    } else if (ymd === todayYmd) {
      dots.push({ dayShort, ymd, status: 'open' });
    } else {
      elapsedCount += 1;
      notDoneCount += 1;
      missedDayNames.push(dayShort);
      dots.push({ dayShort, ymd, status: 'missed' });
    }
  }

  // Week unit totals (Mon..Sun of viewDate)
  const weekEntries = entries.filter((e) => {
    if (!entryMatchesActivity(e, activityFilter, habits, visibility)) return false;
    if (e.type === 'day_boundary') return false;
    const d = getEntryAssignedDate(e);
    return Boolean(d && d >= weekStartYmd && d <= weekEndYmd);
  });
  const weekTimedMinutes = weekEntries.reduce(
    (sum, e) => sum + getEffectiveEntryDurationMinutes(e, habits),
    0
  );
  const weekCounterSum = weekEntries.reduce(
    (sum, e) => sum + (isNonTimedHabitEntry(e, habits) ? getEntryCounterAmount(e) : 0),
    0
  );

  // Effectiveness calculation (period-appropriate targets & denominators)
  let effectivenessPct = 0;
  let effectivenessSub = 'No target set';
  let goalBalanceValue = '-';
  let goalBalanceSub = 'No target set';
  let goalBalanceTone: ProgressSummaryCard['tone'] = 'neutral';

  if (matchedHabit && habitMode === 'counter') {
    const unit = matchedHabit.unitLabel || 'units';
    const rawTarget = Math.max(1, Math.round(matchedHabit.dailyTargetCount || 1));
    const currentAmount = isWeeklyHabit && timeframe === 'hours' ? weekCounterSum : series.totalValue;
    const periodTarget =
      timeframe === 'hours' || (isWeeklyHabit && timeframe === 'week')
        ? rawTarget
        : isWeeklyHabit
        ? Math.max(rawTarget, series.targetValue)
        : rawTarget * Math.max(1, base.elapsedDays || 1);
    effectivenessPct = Math.min(100, Math.round((currentAmount / Math.max(1, periodTarget)) * 100));
    effectivenessSub = `${Math.round(currentAmount).toLocaleString('en-US')} / ${Math.round(periodTarget).toLocaleString('en-US')} ${unit}`;
    const diff = currentAmount - periodTarget;
    if (diff >= 0) {
      goalBalanceValue = `+${Math.round(diff).toLocaleString('en-US')} ${unit}`;
      goalBalanceSub = isWeeklyHabit ? 'Weekly goal met' : 'Target reached';
      goalBalanceTone = 'positive';
    } else {
      goalBalanceValue = `${Math.abs(Math.round(diff)).toLocaleString('en-US')} ${unit} left`;
      goalBalanceSub = `of ${Math.round(periodTarget).toLocaleString('en-US')} ${unit} goal`;
      goalBalanceTone = effectivenessPct >= 70 ? 'accent' : 'warning';
    }
  } else if (matchedHabit && habitMode === 'tick') {
    if (timeframe === 'hours') {
      const donePeriod = isWeeklyHabit
        ? weekEntries.some((e) => entryCountsAsActivityDone(e, habits))
        : periodEntries.some((e) => entryCountsAsActivityDone(e, habits));
      effectivenessPct = donePeriod ? 100 : 0;
      effectivenessSub = isWeeklyHabit
        ? donePeriod
          ? `${doneCount} active day(s) · ${weekEntries.length} check-off${weekEntries.length === 1 ? '' : 's'}`
          : 'Not checked this week'
        : donePeriod
        ? periodEntries.length > 1
          ? `Checked off (${periodEntries.length} times)`
          : 'Checked off today'
        : 'Not checked today';
      goalBalanceValue = donePeriod ? 'Done' : 'Pending';
      goalBalanceSub = isWeeklyHabit ? 'Weekly check-off' : 'Daily check-off';
      goalBalanceTone = donePeriod ? 'positive' : 'warning';
    } else if (isWeeklyHabit) {
      const targetWks = Math.max(1, series.targetValue || 1);
      const doneWks = series.totalValue || 0;
      effectivenessPct = Math.min(100, Math.round((doneWks / targetWks) * 100));
      effectivenessSub = `${doneWks} / ${targetWks} ${targetWks === 1 ? 'week' : 'weeks'} (${series.totalEvents} check-offs)`;
      goalBalanceValue =
        doneWks >= targetWks
          ? 'On track'
          : `${targetWks - doneWks} wk${targetWks - doneWks === 1 ? '' : 's'} left`;
      goalBalanceSub = 'Weekly check-off goal';
      goalBalanceTone = doneWks >= targetWks ? 'positive' : 'warning';
    } else {
      const denom = Math.max(1, timeframe === 'week' ? elapsedCount || base.elapsedDays : series.totalTargetDays || base.elapsedDays || 1);
      const numerator = series.completedDays || doneCount;
      effectivenessPct = Math.min(100, Math.round((numerator / denom) * 100));
      effectivenessSub = `${numerator} of ${denom} ${denom === 1 ? 'day' : 'days'}${series.totalEvents > numerator ? ` · ${series.totalEvents} logs` : ''}`;
      const missed = Math.max(0, denom - numerator);
      goalBalanceValue = missed === 0 ? 'On track' : `${missed} missed`;
      goalBalanceSub = missed === 0 ? 'Zero missed days' : missedDayNames.length > 0 && timeframe === 'week' ? `Missed: ${missedDayNames.join(', ')}` : `${missed} unlogged ${missed === 1 ? 'day' : 'days'}`;
      goalBalanceTone = missed === 0 ? 'positive' : 'warning';
    }
  } else if (matchedHabit && habitMode === 'subhabits') {
    const doneSteps = series.subHabitDone || 0;
    const totalSteps = series.subHabitTotal || 0;
    effectivenessPct = series.subHabitPct || 0;
    effectivenessSub =
      totalSteps > 0 ? `${doneSteps} / ${totalSteps} steps completed` : 'No sub-habits set';
    goalBalanceValue =
      totalSteps > 0 && doneSteps >= totalSteps
        ? '100% Done'
        : totalSteps > 0
        ? `${totalSteps - doneSteps} step${totalSteps - doneSteps === 1 ? '' : 's'} left`
        : 'No steps';
    goalBalanceSub = isWeeklyHabit ? 'Weekly sub-habits' : 'Daily sub-habits';
    goalBalanceTone =
      totalSteps > 0 && doneSteps >= totalSteps
        ? 'positive'
        : effectivenessPct >= 50
        ? 'accent'
        : 'warning';
  } else if (kind === 'events') {
    const denom = Math.max(1, base.elapsedDays || 1);
    effectivenessPct = Math.min(100, Math.round(((series.completedDays || 0) / denom) * 100));
    effectivenessSub = `${series.totalEvents} log${series.totalEvents === 1 ? '' : 's'} across ${series.completedDays} active day${series.completedDays === 1 ? '' : 's'}`;
    goalBalanceValue = `${series.totalEvents} logged`;
    goalBalanceSub = 'No duration target';
    goalBalanceTone = series.totalEvents > 0 ? 'accent' : 'neutral';
  } else {
    const weeklyHabitTarget = matchedHabit ? Math.max(15, matchedHabit.dailyTargetMinutes || 60) : 0;
    const dailyTargetMins = series.activity.dailyTargetMinutes;
    const actualMins = isWeeklyHabit && timeframe === 'hours' ? weekTimedMinutes : base.totalMinutes;
    const elapsedTargetMins =
      timeframe === 'hours'
        ? isWeeklyHabit
          ? weeklyHabitTarget
          : dailyTargetMins
        : isWeeklyHabit && timeframe === 'week'
        ? weeklyHabitTarget
        : isWeeklyHabit
        ? Math.max(weeklyHabitTarget, series.targetValue)
        : dailyTargetMins * Math.max(1, base.elapsedDays || 1);

    if (elapsedTargetMins > 0) {
      effectivenessPct = Math.min(100, Math.round((actualMins / elapsedTargetMins) * 100));
      effectivenessSub = `${formatMinutesHm(actualMins)} / ${formatMinutesHm(elapsedTargetMins)} goal`;
      const diffMins = actualMins - elapsedTargetMins;
      if (diffMins >= 0) {
        goalBalanceValue = `${formatSignedMinutesHm(diffMins)} ahead`;
        goalBalanceSub =
          actualMins > elapsedTargetMins
            ? `${Math.round((actualMins / elapsedTargetMins) * 100)}% of pace`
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
      ? `${series.targetLabel ? `Goal: ${series.targetLabel}` : `${nonTimedPeriodEntries.length} log${nonTimedPeriodEntries.length === 1 ? '' : 's'}`}`
      : matchedHabit && habitMode === 'tick'
      ? series.totalEvents > 0
        ? `${series.totalEvents} check-off event${series.totalEvents === 1 ? '' : 's'} logged`
        : 'No check-offs yet'
      : matchedHabit && habitMode === 'subhabits'
      ? `${series.subHabitDone}/${series.subHabitTotal} steps · ${doneCount} active day${doneCount === 1 ? '' : 's'}`
      : nonTimedPeriodEntries.length > 0
      ? activityFilter === 'all' && base.totalMinutes > 0
        ? `+${nonTimedPeriodEntries.length} habit check-in${nonTimedPeriodEntries.length === 1 ? '' : 's'} (separate)`
        : `${nonTimedPeriodEntries.length} non-timed log${nonTimedPeriodEntries.length === 1 ? '' : 's'}`
      : undefined;

  const totalDisplayValue = base.totalLabel;

  // Weekly Attendance summary values for weekly vs daily habits
  const weeklyCounterTarget = isWeeklyHabit && habitMode === 'counter'
    ? Math.max(1, matchedHabit?.dailyTargetCount || 1)
    : 0;
  const weeklyDoneGoalMet = isWeeklyHabit
    ? habitMode === 'tick'
      ? doneCount > 0
      : habitMode === 'counter'
      ? weekCounterSum >= weeklyCounterTarget
      : habitMode === 'subhabits'
      ? (series.subHabitTotal > 0 && series.subHabitDone >= series.subHabitTotal)
      : weekTimedMinutes >= Math.max(15, matchedHabit?.dailyTargetMinutes || 60)
    : false;

  const metricValues: Record<ProgressMetricId, ProgressSummaryCard> = {
    total_time: {
      id: 'total_time',
      label:
        lensId === 'attendance' && timeframe === 'hours'
          ? 'This week total'
          : base.items[0].label,
      value:
        lensId === 'attendance' && timeframe === 'hours'
          ? matchedHabit && habitMode === 'counter'
            ? `${weekCounterSum.toLocaleString('en-US')} ${matchedHabit.unitLabel || 'units'}`
            : matchedHabit && habitMode === 'tick'
            ? isWeeklyHabit
              ? doneCount > 0
                ? '1 of 1 week'
                : '0 of 1 week'
              : `${doneCount} of ${Math.max(1, elapsedCount)} days`
            : matchedHabit && habitMode === 'subhabits'
            ? `${series.subHabitPct}%`
            : formatMinutesHm(weekTimedMinutes)
          : totalDisplayValue,
      sublabel:
        lensId === 'attendance' && timeframe === 'hours'
          ? `Today: ${totalDisplayValue}`
          : totalCardSub,
    },
    daily_average: {
      id: 'daily_average',
      label: base.items[1].label,
      value: base.items[1].value,
      sublabel:
        timeframe === 'hours' && activityFilter === 'all' && nonTimedPeriodEntries.length > 0
          ? `${timedPeriodEntries.length} timed · ${nonTimedPeriodEntries.length} habits`
          : undefined,
    },
    peak_bucket: {
      id: 'peak_bucket',
      label: base.items[2].label,
      value: base.items[2].value,
    },
    sessions_count: {
      id: 'sessions_count',
      label: kind === 'duration' ? 'Sessions' : 'Logged events',
      value: String(periodEntries.length),
      sublabel:
        nonTimedPeriodEntries.length > 0 && timedPeriodEntries.length > 0
          ? `${timedPeriodEntries.length} timed · ${nonTimedPeriodEntries.length} habits`
          : nonTimedPeriodEntries.length > 0
          ? `${nonTimedPeriodEntries.length} check-off/counter log${nonTimedPeriodEntries.length === 1 ? '' : 's'}`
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
      value: effStats.pct !== null ? `${effStats.pct}%` : 'N/A',
      sublabel:
        effStats.qualifyingCount > 0
          ? `${effStats.qualifyingCount} timed session${effStats.qualifyingCount === 1 ? '' : 's'}`
          : nonTimedPeriodEntries.length > 0
          ? 'Applies to timed blocks'
          : 'Based on live timer blocks',
      progressPct: effStats.pct !== null ? effStats.pct : undefined,
      tone: effStats.pct !== null && effStats.pct >= 85 ? 'positive' : 'neutral',
    },
    days_done_week: isWeeklyHabit
      ? {
          id: 'days_done_week',
          label: 'Weekly progress',
          value: weeklyDoneGoalMet
            ? `Goal met · ${doneCount}d`
            : `${doneCount} active ${doneCount === 1 ? 'day' : 'days'}`,
          sublabel:
            habitMode === 'counter'
              ? `${weekCounterSum.toLocaleString('en-US')} / ${weeklyCounterTarget.toLocaleString('en-US')} ${matchedHabit?.unitLabel || 'units'}`
              : habitMode === 'tick'
              ? weeklyDoneGoalMet
                ? `Completed (${weekEntries.length} check-off${weekEntries.length === 1 ? '' : 's'})`
                : 'Not checked yet this week'
              : habitMode === 'subhabits'
              ? `${series.subHabitDone}/${series.subHabitTotal} steps (${series.subHabitPct}%)`
              : `${formatMinutesHm(weekTimedMinutes)} / ${formatMinutesHm(Math.max(15, matchedHabit?.dailyTargetMinutes || 60))}`,
          tone: weeklyDoneGoalMet ? 'positive' : 'accent',
          weekDots: dots,
        }
      : {
          id: 'days_done_week',
          label: 'Done this week',
          value:
            elapsedCount > 0
              ? `${doneCount} of ${elapsedCount} ${elapsedCount === 1 ? 'day' : 'days'}`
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
    days_not_done_week: isWeeklyHabit
      ? {
          id: 'days_not_done_week',
          label: 'Weekly status',
          value: weeklyDoneGoalMet ? 'Completed' : 'In progress',
          sublabel: weeklyDoneGoalMet
            ? 'Weekly quota reached'
            : 'Flexible Mon–Sun target',
          tone: weeklyDoneGoalMet ? 'positive' : 'accent',
        }
      : {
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
      label: kind === 'duration' ? 'Longest session' : 'Latest log',
      value: longest
        ? formatMinutesHm(longest.minutes)
        : nonTimedPeriodEntries.length > 0
        ? series.totalLabel
        : '-',
      sublabel: longest
        ? longest.entry.topic || 'Timed session'
        : nonTimedPeriodEntries.length > 0
        ? `${nonTimedPeriodEntries.length} non-timed log${nonTimedPeriodEntries.length === 1 ? '' : 's'}`
        : 'No timed sessions',
      tone: longest || nonTimedPeriodEntries.length > 0 ? 'accent' : 'neutral',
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
