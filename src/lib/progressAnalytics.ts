import { formatLocalYMD } from '../components/DateNavigator';
import { CustomHabit, HabitTrackingModeType, TimeEntry } from '../types/tracker';
import {
  entryMatchesHabit,
  getEffectiveEntryDurationMinutes,
  getEntryCounterAmount,
  getEntryTrackingMode,
  getHabitFrequency,
  getHabitPeriodBounds,
  isNonTimedHabitEntry,
} from './habitMatching';
import { getEffectiveHabitMode } from './habitModes';
import { getEntryAssignedDate, isEntryOnLocalDate } from './sessionRollover';
import {
  computePeriodActualMinutes,
  getPeriodDurationMinutes,
  getPeriodsForDate,
  TimetablePeriod,
} from './timetableAndWorkspace';

export type ActivityFilterId =
  | 'all'
  | 'study'
  | 'break'
  | 'sleep'
  | 'life'
  | 'desk'
  | `habit:${string}`;

export interface ActiveDeskTelemetry {
  isDeskLoggedIn: boolean;
  deskLoginTimestamp: string | null;
  isDeskTimerPaused?: boolean;
  deskPausedAt?: string | null;
  deskAccumulatedPausedMs?: number;
}

export interface ActivityVisibility {
  deskTimer?: boolean;
  breakBank?: boolean;
  sleep?: boolean;
  habits?: boolean;
  life?: boolean;
}

export type ProgressTimeframe = 'hours' | 'week' | 'weeks' | 'months' | 'years';

export type ProgressTemplateId =
  | 'clean-bars'
  | 'growth-cards'
  | 'studio-matrix';

export type ProgressMetricKind =
  | 'duration'
  | 'tick'
  | 'counter'
  | 'subhabits'
  | 'events';

export type PeriodComparisonStatus = 'comparable' | 'new' | 'insufficient';

export interface ActivityMeta {
  id: ActivityFilterId;
  label: string;
  shortLabel: string;
  colorHex: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  dailyTargetMinutes: number;
  trackingMode?: HabitTrackingModeType;
  metricKind?: ProgressMetricKind;
  targetFrequency?: 'daily' | 'weekly';
  dailyTargetCount?: number;
  unitLabel?: string;
  subHabitCount?: number;
  weeklyTargetMinutes?: number;
}

export interface ProgressBucket {
  key: string;
  label: string;
  subLabel: string;
  minutes: number;
  hours: number;
  targetMinutes: number;
  pctOfTarget: number;
  value: number;
  targetValue: number;
  valueLabel: string;
  eventCount: number;
  nonTimedEventCount: number;
  completedDays: number;
  totalDays: number;
  subHabitDone?: number;
  subHabitTotal?: number;
  subHabitPct?: number;
  isCurrent?: boolean;
  vsPrevDiffMins: number | null;
  vsPrevPct: number | null;
  vsPrevDirection: 'up' | 'down' | 'flat' | null;
  comparisonStatus?: PeriodComparisonStatus;
  breakdown: {
    study: number;
    sleep: number;
    break: number;
    habit: number;
    life: number;
  };
  entries: TimeEntry[];
}

export interface YesterdayComparison {
  currentMinutes: number;
  previousMinutes: number;
  diffMinutes: number;
  pctChange: number | null;
  direction: 'up' | 'down' | 'flat';
  comparisonLabel: string;
  currentValue?: number;
  previousValue?: number;
  diffValue?: number;
  comparisonStatus?: PeriodComparisonStatus;
  hasPriorHistory?: boolean;
  metricKind?: ProgressMetricKind;
  unitLabel?: string;
}

export interface ActivityGrowthCardData {
  activity: ActivityMeta;
  currentMinutes: number;
  previousMinutes: number;
  targetMinutes: number;
  pct: number;
  diffMinutes: number;
  pctChange: number | null;
  direction: 'up' | 'down' | 'flat';
  daysHit: number;
  totalDays: number;
  metricKind: ProgressMetricKind;
  currentValue: number;
  previousValue: number;
  targetValue: number;
  formattedCurrent: string;
  formattedTarget: string;
  eventCount: number;
  comparisonStatus: PeriodComparisonStatus;
  comparisonLabel: string;
  subHabitDone?: number;
  subHabitTotal?: number;
}

export interface ActivityMatrixColumn {
  key: string;
  label: string;
  subLabel: string;
  isCurrent?: boolean;
}

export interface ActivityMatrixCell {
  key: string;
  minutes: number;
  value: number;
  targetValue: number;
  formattedValue: string;
  eventCount: number;
  pct: number;
  intensity: 0 | 1 | 2 | 3 | 4;
}

export interface ActivityMatrixRow {
  activity: ActivityMeta;
  cells: ActivityMatrixCell[];
  totalMinutes: number;
  totalValue: number;
  totalFormatted: string;
  metricKind: ProgressMetricKind;
  activeColumns: number;
  totalEvents: number;
}

export interface ActivityMatrixData {
  columns: ActivityMatrixColumn[];
  rows: ActivityMatrixRow[];
  scopeLabel: string;
  periodComparison: {
    label: string;
    pctChange: number | null;
    direction: 'up' | 'down' | 'flat';
    status: PeriodComparisonStatus;
  };
}

export interface MixedActivityBreakdownItem {
  activity: ActivityMeta;
  metricKind: ProgressMetricKind;
  formattedValue: string;
  formattedTarget: string;
  pct: number;
  eventCount: number;
  completedDays: number;
}

export interface ProgressSeriesResult {
  activity: ActivityMeta;
  metricKind: ProgressMetricKind;
  effectiveMetricKind: ProgressMetricKind;
  targetFrequency: 'daily' | 'weekly';
  unitLabel: string;
  buckets: ProgressBucket[];
  totalMinutes: number;
  totalHours: number;
  totalValue: number;
  targetValue: number;
  totalLabel: string;
  targetLabel: string;
  totalEvents: number;
  nonTimedEvents: number;
  completedDays: number;
  totalTargetDays: number;
  subHabitDone: number;
  subHabitTotal: number;
  subHabitPct: number;
  averageMinutesPerActive: number;
  averageHoursPerBucket: number;
  averageValuePerActive: number;
  peakBucket: ProgressBucket | null;
  targetHitCount: number;
  maxBucketMinutes: number;
  maxBucketValue: number;
  yesterdayComparison: YesterdayComparison;
  periodComparison: YesterdayComparison;
  activityCards: ActivityGrowthCardData[];
  activityMatrix: ActivityMatrixData;
  mixedActivities: MixedActivityBreakdownItem[];
}

const HABIT_COLORS: Record<CustomHabit['colorTheme'], {
  hex: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
}> = {
  purple: {
    hex: '#c084fc',
    bgClass: 'bg-purple-400',
    textClass: 'text-purple-300',
    borderClass: 'border-purple-400/45',
  },
  bronze: {
    hex: '#fb923c',
    bgClass: 'bg-orange-400',
    textClass: 'text-orange-300',
    borderClass: 'border-orange-400/45',
  },
  amber: {
    hex: '#fbbf24',
    bgClass: 'bg-amber-400',
    textClass: 'text-amber-300',
    borderClass: 'border-amber-400/45',
  },
  emerald: {
    hex: '#34d399',
    bgClass: 'bg-emerald-400',
    textClass: 'text-emerald-300',
    borderClass: 'border-emerald-400/45',
  },
  blue: {
    hex: '#38bdf8',
    bgClass: 'bg-sky-400',
    textClass: 'text-sky-300',
    borderClass: 'border-sky-400/45',
  },
  rose: {
    hex: '#fb7185',
    bgClass: 'bg-rose-400',
    textClass: 'text-rose-300',
    borderClass: 'border-rose-400/45',
  },
  indigo: {
    hex: '#818cf8',
    bgClass: 'bg-indigo-400',
    textClass: 'text-indigo-300',
    borderClass: 'border-indigo-400/45',
  },
};

export function getActivityOptions(
  habits: CustomHabit[],
  visibility?: ActivityVisibility
): ActivityMeta[] {
  const showDesk = visibility?.deskTimer !== false;
  const showBreak = visibility?.breakBank !== false;
  const showSleep = visibility?.sleep !== false;
  const showHabits = visibility?.habits !== false;
  const showLife = visibility?.life !== false;

  const core: ActivityMeta[] = [
    {
      id: 'all',
      label: 'All Activities',
      shortLabel: 'All',
      colorHex: '#22d3ee',
      bgClass: 'bg-cyan-400',
      textClass: 'text-cyan-300',
      borderClass: 'border-cyan-400/45',
      dailyTargetMinutes: 480,
      metricKind: 'duration',
      targetFrequency: 'daily',
    },
    {
      id: 'study',
      label: 'Study Focus',
      shortLabel: 'Study',
      colorHex: '#34d399',
      bgClass: 'bg-emerald-400',
      textClass: 'text-emerald-300',
      borderClass: 'border-emerald-400/45',
      dailyTargetMinutes: 360,
      metricKind: 'duration',
      targetFrequency: 'daily',
    },
  ];

  if (showSleep) {
    core.push({
      id: 'sleep',
      label: 'Restorative Sleep',
      shortLabel: 'Sleep',
      colorHex: '#818cf8',
      bgClass: 'bg-indigo-400',
      textClass: 'text-indigo-300',
      borderClass: 'border-indigo-400/45',
      dailyTargetMinutes: 480,
      metricKind: 'duration',
      targetFrequency: 'daily',
    });
  }

  if (showBreak) {
    core.push({
      id: 'break',
      label: 'Break Bank',
      shortLabel: 'Break',
      colorHex: '#fbbf24',
      bgClass: 'bg-amber-400',
      textClass: 'text-amber-300',
      borderClass: 'border-amber-400/45',
      dailyTargetMinutes: 120,
      metricKind: 'duration',
      targetFrequency: 'daily',
    });
  }

  const habitItems: ActivityMeta[] = showHabits
    ? habits.map((habit) => {
        const c = HABIT_COLORS[habit.colorTheme] || HABIT_COLORS.purple;
        const mode = getEffectiveHabitMode(habit);
        const freq = getHabitFrequency(habit);
        const rawTargetMinutes = Math.max(15, habit.dailyTargetMinutes || 60);
        const normalizedDailyTarget =
          mode === 'timed'
            ? freq === 'weekly'
              ? Math.max(15, Math.round(rawTargetMinutes / 7))
              : rawTargetMinutes
            : 0;
        const metricKind: ProgressMetricKind =
          mode === 'tick'
            ? 'tick'
            : mode === 'counter'
            ? 'counter'
            : mode === 'subhabits'
            ? 'subhabits'
            : 'duration';

        return {
          id: `habit:${habit.id}`,
          label: habit.name,
          shortLabel: habit.name.split(' ')[0],
          colorHex: c.hex,
          bgClass: c.bgClass,
          textClass: c.textClass,
          borderClass: c.borderClass,
          dailyTargetMinutes: normalizedDailyTarget,
          trackingMode: mode,
          metricKind,
          targetFrequency: freq,
          dailyTargetCount:
            mode === 'counter' ? Math.max(1, Math.round(habit.dailyTargetCount || 1)) : undefined,
          unitLabel:
            mode === 'counter' ? (habit.unitLabel || 'times').trim() || 'times' : undefined,
          subHabitCount: Array.isArray(habit.subHabits) ? habit.subHabits.length : 0,
          weeklyTargetMinutes:
            mode === 'timed' && freq === 'weekly' ? rawTargetMinutes : undefined,
        };
      })
    : [];

  const extras: ActivityMeta[] = [];
  if (showLife) {
    extras.push({
      id: 'life',
      label: 'Life & Leisure',
      shortLabel: 'Life',
      colorHex: '#f472b6',
      bgClass: 'bg-pink-400',
      textClass: 'text-pink-300',
      borderClass: 'border-pink-400/45',
      dailyTargetMinutes: 120,
      metricKind: 'duration',
      targetFrequency: 'daily',
    });
  }
  if (showDesk) {
    extras.push({
      id: 'desk',
      label: 'Active Desk',
      shortLabel: 'Desk',
      colorHex: '#2dd4bf',
      bgClass: 'bg-teal-400',
      textClass: 'text-teal-300',
      borderClass: 'border-teal-400/45',
      dailyTargetMinutes: 480,
      metricKind: 'duration',
      targetFrequency: 'daily',
    });
  }

  return [...core, ...habitItems, ...extras];
}

export function buildEffectiveEntriesWithDesk(
  entries: TimeEntry[],
  activeDesk?: ActiveDeskTelemetry,
  nowMs = Date.now(),
  deskEnabled = true
): TimeEntry[] {
  const result = [...entries];
  if (!deskEnabled) {
    return result;
  }
  const explicitDeskStarts = entries
    .filter((e) => e.type === 'desk')
    .map((e) => new Date(e.startTime).getTime())
    .filter((t) => Number.isFinite(t));

  const hasMatchingDesk = (startMs: number) =>
    explicitDeskStarts.some((t) => Math.abs(t - startMs) <= 120000);

  const boundaries = entries
    .filter((e) => e.type === 'day_boundary')
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());

  let openBoundaryStart: TimeEntry | null = null;
  for (const b of boundaries) {
    if (b.action === 'start') {
      openBoundaryStart = b;
    } else if (b.action === 'stop' && openBoundaryStart) {
      const sMs = new Date(openBoundaryStart.startTime).getTime();
      const eMs = new Date(b.startTime).getTime();
      const mins = Math.round((eMs - sMs) / 60000);
      if (Number.isFinite(sMs) && Number.isFinite(eMs) && mins > 0 && mins <= 960 && !hasMatchingDesk(sMs)) {
        result.push({
          id: `__legacy_desk_${openBoundaryStart.id}`,
          userId: b.userId || 'local_desktop_user',
          type: 'desk',
          action: 'stop',
          topic: 'Active Desk Time',
          startTime: openBoundaryStart.startTime,
          endTime: b.startTime,
          durationMinutes: mins,
          source: 'manual',
          createdAt: b.createdAt,
        });
      }
      openBoundaryStart = null;
    }
  }

  if (activeDesk?.isDeskLoggedIn && activeDesk.deskLoginTimestamp) {
    const loginMs = new Date(activeDesk.deskLoginTimestamp).getTime();
    if (Number.isFinite(loginMs)) {
      const effectiveEndMs =
        activeDesk.isDeskTimerPaused && activeDesk.deskPausedAt
          ? new Date(activeDesk.deskPausedAt).getTime()
          : nowMs;
      const pausedMs = activeDesk.deskAccumulatedPausedMs || 0;
      const elapsedMs = Math.max(0, effectiveEndMs - loginMs - pausedMs);
      const mins = Math.round(elapsedMs / 60000);
      if (mins > 0 && mins <= 1440) {
        result.push({
          id: '__live_desk_session__',
          userId: 'local_desktop_user',
          type: 'desk',
          action: 'start',
          topic: activeDesk.isDeskTimerPaused ? 'Active Desk (Paused)' : 'Active Desk (Live)',
          startTime: activeDesk.deskLoginTimestamp,
          endTime: new Date(effectiveEndMs).toISOString(),
          durationMinutes: mins,
          source: 'manual',
          createdAt: activeDesk.deskLoginTimestamp,
        });
      }
    }
  }

  return result;
}

export function entryMatchesActivity(
  entry: TimeEntry,
  filterId: ActivityFilterId,
  habits: CustomHabit[],
  visibility?: ActivityVisibility
): boolean {
  if (entry.type === 'day_boundary') return false;
  if (filterId === 'all') {
    if (entry.type === 'desk') return false;
    if (visibility?.breakBank === false && entry.type === 'break') return false;
    return true;
  }
  if (filterId === 'study') return entry.type === 'study' || entry.type === 'content';
  if (filterId === 'break') return visibility?.breakBank !== false && entry.type === 'break';
  if (filterId === 'sleep') return visibility?.sleep !== false && entry.type === 'sleep';
  if (filterId === 'life') return visibility?.life !== false && entry.type === 'life';
  if (filterId === 'desk') return visibility?.deskTimer !== false && entry.type === 'desk';

  if (filterId.startsWith('habit:')) {
    if (visibility?.habits === false) return false;
    const habitId = filterId.slice(6);
    const habit = habits.find((h) => h.id === habitId);
    if (!habit) return false;
    return entryMatchesHabit(entry, habit, habits);
  }
  return false;
}

function classifyBreakdownKey(entry: TimeEntry): 'study' | 'sleep' | 'break' | 'habit' | 'life' {
  if (entry.type === 'study' || entry.type === 'content') return 'study';
  if (entry.type === 'sleep') return 'sleep';
  if (entry.type === 'break') return 'break';
  if (entry.type === 'life') return 'life';
  return 'habit';
}

export function getEntryDurationMins(entry: TimeEntry, habits: CustomHabit[] = []): number {
  return getEffectiveEntryDurationMinutes(entry, habits);
}

export function formatMinutesHm(totalMinutes: number): string {
  const abs = Math.abs(Math.round(totalMinutes));
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatSignedMinutesHm(diffMinutes: number): string {
  if (diffMinutes === 0) return '0m';
  const sign = diffMinutes > 0 ? '+' : '-';
  return `${sign}${formatMinutesHm(diffMinutes)}`;
}

export function formatHoursDecimal(totalMinutes: number): string {
  const hrs = Math.round((totalMinutes / 60) * 10) / 10;
  return `${hrs}h`;
}

export function formatNumberCompact(num: number): string {
  const rounded = Math.round(num);
  if (Math.abs(rounded) >= 10000) {
    return `${Math.round((rounded / 1000) * 10) / 10}k`;
  }
  return rounded.toLocaleString('en-US');
}

export function formatMetricValue(
  value: number,
  metricKind: ProgressMetricKind,
  unitLabel = '',
  opts?: { timeframe?: ProgressTimeframe; frequency?: 'daily' | 'weekly' }
): string {
  if (metricKind === 'duration') {
    return formatMinutesHm(value);
  }
  if (metricKind === 'counter') {
    return `${Math.round(value).toLocaleString('en-US')} ${unitLabel || 'units'}`.trim();
  }
  if (metricKind === 'tick') {
    const n = Math.round(value);
    if (opts?.timeframe === 'hours') {
      return n === 1 ? '1 check-off' : `${n} check-offs`;
    }
    if (opts?.frequency === 'weekly' && opts?.timeframe !== 'week') {
      return n === 1 ? '1 week' : `${n} weeks`;
    }
    return n === 1 ? '1 day' : `${n} days`;
  }
  if (metricKind === 'subhabits') {
    return `${Math.round(value)}%`;
  }
  const n = Math.round(value);
  return n === 1 ? '1 log' : `${n} logs`;
}

export function formatMetricDelta(
  diffValue: number,
  metricKind: ProgressMetricKind,
  unitLabel = '',
  frequency: 'daily' | 'weekly' = 'daily'
): string {
  if (diffValue === 0) return 'Same';
  const sign = diffValue > 0 ? '+' : '-';
  const abs = Math.abs(Math.round(diffValue));
  if (metricKind === 'duration') {
    return `${sign}${formatMinutesHm(abs)}`;
  }
  if (metricKind === 'counter') {
    return `${sign}${abs.toLocaleString('en-US')} ${unitLabel || 'units'}`.trim();
  }
  if (metricKind === 'tick') {
    const unit = frequency === 'weekly' ? 'wk' : 'd';
    return `${sign}${abs}${unit}`;
  }
  if (metricKind === 'subhabits') {
    return `${sign}${abs}% pts`;
  }
  return `${sign}${abs} ${abs === 1 ? 'log' : 'logs'}`;
}

export function formatComparisonBadgeText(cmp: {
  status?: PeriodComparisonStatus;
  pctChange: number | null;
  direction?: 'up' | 'down' | 'flat';
}): string {
  if (cmp.status === 'new' || (cmp.pctChange === null && cmp.direction === 'up')) {
    return 'New';
  }
  if (cmp.status === 'insufficient' || cmp.pctChange === null) {
    return 'Not enough data';
  }
  if (cmp.pctChange > 0) return `+${cmp.pctChange}%`;
  return `${cmp.pctChange}%`;
}

function parseLocalYMD(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

function parseUtcYmdMs(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number);
  return Date.UTC(y || 1970, (m || 1) - 1, d || 1);
}

function shiftLocalYmd(ymd: string, deltaDays: number): string {
  const dt = parseLocalYMD(ymd);
  dt.setDate(dt.getDate() + deltaDays);
  return formatLocalYMD(dt);
}

function countCalendarDaysInclusive(startYmd: string, endYmd: string): number {
  if (endYmd < startYmd) return 0;
  return Math.max(1, Math.floor((parseUtcYmdMs(endYmd) - parseUtcYmdMs(startYmd)) / 86400000) + 1);
}

function countIsoWeeksTouchingRange(startYmd: string, endYmd: string): number {
  if (endYmd < startYmd) return 0;
  const weeks = new Set<string>();
  const totalDays = countCalendarDaysInclusive(startYmd, endYmd);
  for (let i = 0; i < totalDays; i++) {
    const ymd = shiftLocalYmd(startYmd, i);
    weeks.add(getHabitPeriodBounds(ymd, 'weekly').startYmd);
  }
  return Math.max(1, weeks.size);
}

function createEmptyBreakdown() {
  return { study: 0, sleep: 0, break: 0, habit: 0, life: 0 };
}

function computeDelta(
  currentValue: number,
  previousValue: number
): {
  diffMinutes: number;
  pctChange: number | null;
  direction: 'up' | 'down' | 'flat';
  status: PeriodComparisonStatus;
} {
  const diff = Math.round(currentValue - previousValue);
  if (previousValue <= 0 && currentValue <= 0) {
    return { diffMinutes: 0, pctChange: null, direction: 'flat', status: 'insufficient' };
  }
  if (previousValue <= 0 && currentValue > 0) {
    return {
      diffMinutes: diff,
      pctChange: null,
      direction: 'up',
      status: 'new',
    };
  }
  if (diff === 0) {
    return { diffMinutes: 0, pctChange: 0, direction: 'flat', status: 'comparable' };
  }
  const pctChange = Math.round((diff / previousValue) * 100);
  return {
    diffMinutes: diff,
    pctChange,
    direction: diff > 0 ? 'up' : 'down',
    status: 'comparable',
  };
}

function resolveHourPlacementYmdAndHour(
  entry: TimeEntry,
  selectedDate: string
): { onSelectedDay: boolean; hour: number } {
  const entryYmd = getEntryAssignedDate(entry);
  if (entryYmd && entryYmd !== selectedDate && (entry.assignedDate || entry.type !== 'sleep')) {
    return { onSelectedDay: false, hour: -1 };
  }
  if (!entryYmd && !isEntryOnLocalDate(entry, selectedDate)) {
    return { onSelectedDay: false, hour: -1 };
  }
  const d = new Date(entry.startTime);
  if (isNaN(d.getTime())) {
    return { onSelectedDay: entryYmd === selectedDate, hour: 0 };
  }
  return { onSelectedDay: true, hour: Math.max(0, Math.min(23, d.getHours())) };
}

function sumMinutesForRange(
  entries: TimeEntry[],
  activityFilter: ActivityFilterId,
  habits: CustomHabit[],
  startYmd: string,
  endYmd: string,
  visibility?: ActivityVisibility
): number {
  let total = 0;
  entries.forEach((e) => {
    if (!entryMatchesActivity(e, activityFilter, habits, visibility)) return;
    const ymd = getEntryAssignedDate(e);
    if (!ymd) return;
    if (ymd >= startYmd && ymd <= endYmd) {
      total += getEntryDurationMins(e, habits);
    }
  });
  return total;
}

function sumMinutesForDateUpToTimeOfDay(
  entries: TimeEntry[],
  activityFilter: ActivityFilterId,
  habits: CustomHabit[],
  ymd: string,
  cutoffMsFromMidnight: number,
  visibility?: ActivityVisibility
): number {
  const dayStartMs = parseLocalYMD(ymd).getTime();
  const cutoffMs = dayStartMs + Math.max(0, cutoffMsFromMidnight);
  let total = 0;

  entries.forEach((e) => {
    if (!entryMatchesActivity(e, activityFilter, habits, visibility)) return;
    const assigned = getEntryAssignedDate(e);
    if (assigned !== ymd) return;

    const dur = getEntryDurationMins(e, habits);
    if (dur <= 0) return;

    const startMs = e.startTime ? new Date(e.startTime).getTime() : NaN;
    if (!Number.isFinite(startMs)) {
      total += dur;
      return;
    }

    let endMs = e.endTime ? new Date(e.endTime).getTime() : NaN;
    if (!Number.isFinite(endMs) || endMs <= startMs) {
      endMs = startMs + dur * 60000;
    }

    const wallMs = endMs - startMs;
    if (wallMs <= 0) return;

    if (endMs <= cutoffMs) {
      total += dur;
    } else if (startMs < cutoffMs) {
      const overlapRatio = Math.max(0, Math.min(1, (cutoffMs - startMs) / wallMs));
      total += Math.round(dur * overlapRatio);
    }
  });

  return total;
}

function getEntryTimestampMs(entry: TimeEntry): number {
  const c = entry.createdAt ? Date.parse(entry.createdAt) : NaN;
  if (Number.isFinite(c)) return c;
  const s = entry.startTime ? Date.parse(entry.startTime) : NaN;
  return Number.isFinite(s) ? s : 0;
}

function filterEntriesByYmdRange(
  entries: TimeEntry[],
  activityFilter: ActivityFilterId,
  habits: CustomHabit[],
  startYmd: string,
  endYmd: string,
  visibility?: ActivityVisibility,
  cutoffMsOnEndDay?: number | null
): TimeEntry[] {
  const cutoffEndAbsoluteMs =
    typeof cutoffMsOnEndDay === 'number'
      ? parseLocalYMD(endYmd).getTime() + Math.max(0, cutoffMsOnEndDay)
      : null;

  return entries.filter((e) => {
    if (!entryMatchesActivity(e, activityFilter, habits, visibility)) return false;
    const ymd = getEntryAssignedDate(e);
    if (!ymd || ymd < startYmd || ymd > endYmd) return false;
    if (cutoffEndAbsoluteMs !== null && ymd === endYmd) {
      const startMs = e.startTime ? Date.parse(e.startTime) : NaN;
      if (Number.isFinite(startMs) && startMs > cutoffEndAbsoluteMs) {
        return false;
      }
    }
    return true;
  });
}

function computeSubHabitRangeStats(
  rangeEntries: TimeEntry[],
  habit: CustomHabit,
  startYmd: string,
  endYmd: string
): {
  doneSteps: number;
  totalSteps: number;
  pct: number;
  activeDays: number;
  fullDays: number;
  eventCount: number;
} {
  const frequency = getHabitFrequency(habit);
  const defs = Array.isArray(habit.subHabits) ? habit.subHabits : [];
  const validIds = new Set(defs.map((s) => s.id));
  const subEntries = rangeEntries.filter(
    (e) =>
      getEntryTrackingMode(e, [habit]) === 'subhabits' ||
      Array.isArray(e.completedSubHabitIds)
  );

  // Deduplicate to latest sub-habit state per sub-period (day for daily, Mon-Sun week for weekly)
  const latestByPeriod = new Map<string, { ts: number; entry: TimeEntry }>();
  const activeDateSet = new Set<string>();

  for (const e of subEntries) {
    const ymd = getEntryAssignedDate(e);
    if (!ymd || ymd < startYmd || ymd > endYmd) continue;
    const periodKey =
      frequency === 'weekly' ? getHabitPeriodBounds(ymd, 'weekly').startYmd : ymd;
    const ts = getEntryTimestampMs(e);
    const prev = latestByPeriod.get(periodKey);
    if (!prev || ts >= prev.ts) {
      latestByPeriod.set(periodKey, { ts, entry: e });
    }
    if (Array.isArray(e.completedSubHabitIds) && e.completedSubHabitIds.length > 0) {
      activeDateSet.add(ymd);
    }
  }

  let doneSteps = 0;
  let fullPeriods = 0;
  let maxRawIds = 0;

  for (const { entry } of latestByPeriod.values()) {
    const rawIds = Array.isArray(entry.completedSubHabitIds) ? entry.completedSubHabitIds : [];
    const filteredIds =
      validIds.size > 0
        ? Array.from(new Set(rawIds.filter((id) => validIds.has(id))))
        : Array.from(new Set(rawIds.filter(Boolean)));
    if (filteredIds.length > maxRawIds) maxRawIds = filteredIds.length;
    doneSteps += filteredIds.length;
    if (defs.length > 0 && filteredIds.length >= defs.length) {
      fullPeriods += 1;
    }
  }

  const slotCount =
    frequency === 'weekly'
      ? countIsoWeeksTouchingRange(startYmd, endYmd)
      : countCalendarDaysInclusive(startYmd, endYmd);
  const stepsPerSlot = defs.length > 0 ? defs.length : maxRawIds;
  const totalSteps = stepsPerSlot * slotCount;
  const pct =
    totalSteps > 0 ? Math.min(100, Math.round((doneSteps / totalSteps) * 100)) : 0;

  return {
    doneSteps,
    totalSteps,
    pct,
    activeDays: activeDateSet.size,
    fullDays: fullPeriods,
    eventCount: subEntries.length,
  };
}

interface RangeMetricEvaluation {
  metricKind: ProgressMetricKind;
  value: number;
  targetValue: number;
  minutes: number;
  eventCount: number;
  nonTimedEventCount: number;
  completedDays: number;
  totalDays: number;
  subHabitDone: number;
  subHabitTotal: number;
  subHabitPct: number;
  formattedValue: string;
  formattedTarget: string;
  pct: number;
}

function evaluateActivityInRange(params: {
  entries: TimeEntry[];
  activity: ActivityMeta;
  habits: CustomHabit[];
  startYmd: string;
  endYmd: string;
  visibility?: ActivityVisibility;
  timeframe?: ProgressTimeframe;
  cutoffMsOnEndDay?: number | null;
  includeTimeframeTargetOverride?: boolean;
}): RangeMetricEvaluation {
  const {
    entries,
    activity,
    habits,
    startYmd,
    endYmd,
    visibility,
    timeframe,
    cutoffMsOnEndDay,
  } = params;

  const matchedHabit = activity.id.startsWith('habit:')
    ? habits.find((h) => h.id === activity.id.slice(6))
    : undefined;
  const metricKind: ProgressMetricKind = activity.metricKind || 'duration';
  const freq = matchedHabit
    ? getHabitFrequency(matchedHabit)
    : activity.targetFrequency || 'daily';

  const matchingEntries = filterEntriesByYmdRange(
    entries,
    activity.id,
    habits,
    startYmd,
    endYmd,
    visibility,
    cutoffMsOnEndDay
  );

  const totalDays = countCalendarDaysInclusive(startYmd, endYmd);
  const activeDates = new Set<string>();
  let totalMinutes = 0;
  let nonTimedEventCount = 0;

  for (const e of matchingEntries) {
    const ymd = getEntryAssignedDate(e);
    if (isNonTimedHabitEntry(e, habits)) {
      nonTimedEventCount += 1;
      if (ymd) activeDates.add(ymd);
    } else {
      let mins = getEntryDurationMins(e, habits);
      if (cutoffMsOnEndDay !== null && cutoffMsOnEndDay !== undefined && ymd === endYmd && mins > 0) {
        const single = sumMinutesForDateUpToTimeOfDay(
          [e],
          activity.id,
          habits,
          endYmd,
          cutoffMsOnEndDay,
          visibility
        );
        mins = single;
      }
      totalMinutes += mins;
      if (ymd && (mins > 0 || e.durationMinutes === 0)) {
        activeDates.add(ymd);
      }
    }
  }

  if (metricKind === 'counter' && matchedHabit) {
    const unit = matchedHabit.unitLabel || activity.unitLabel || 'times';
    const rawTarget = Math.max(1, Math.round(matchedHabit.dailyTargetCount || 1));
    const counterSum = matchingEntries
      .filter((e) => getEntryTrackingMode(e, habits) === 'counter' || isNonTimedHabitEntry(e, habits))
      .reduce((s, e) => s + getEntryCounterAmount(e), 0);

    let targetValue = rawTarget * totalDays;
    if (freq === 'weekly') {
      if (totalDays <= 7) {
        targetValue = rawTarget;
      } else {
        targetValue = Math.max(rawTarget, Math.round(rawTarget * (totalDays / 7)));
      }
    }

    const doneDays = new Set<string>();
    const perDayCounter = new Map<string, number>();
    for (const e of matchingEntries) {
      const ymd = getEntryAssignedDate(e);
      if (!ymd) continue;
      if (isNonTimedHabitEntry(e, habits)) {
        perDayCounter.set(ymd, (perDayCounter.get(ymd) || 0) + getEntryCounterAmount(e));
      }
    }
    for (const [ymd, val] of perDayCounter.entries()) {
      if (freq === 'weekly' ? val > 0 : val >= Math.min(rawTarget, Math.max(1, Math.round(rawTarget * 0.5)))) {
        doneDays.add(ymd);
      }
    }

    const pct = targetValue > 0 ? Math.min(100, Math.round((counterSum / targetValue) * 100)) : 0;
    return {
      metricKind: 'counter',
      value: counterSum,
      targetValue,
      minutes: 0,
      eventCount: matchingEntries.length,
      nonTimedEventCount,
      completedDays: freq === 'weekly' && counterSum >= rawTarget ? doneDays.size : doneDays.size,
      totalDays,
      subHabitDone: 0,
      subHabitTotal: 0,
      subHabitPct: 0,
      formattedValue: `${Math.round(counterSum).toLocaleString('en-US')} ${unit}`,
      formattedTarget: `${Math.round(targetValue).toLocaleString('en-US')} ${unit}`,
      pct,
    };
  }

  if (metricKind === 'tick' && matchedHabit) {
    const tickEntries = matchingEntries.filter((e) => isNonTimedHabitEntry(e, habits) || e.durationMinutes === 0);
    const doneDaySet = new Set<string>();
    const doneWeekSet = new Set<string>();
    for (const e of tickEntries) {
      const ymd = getEntryAssignedDate(e);
      if (!ymd) continue;
      doneDaySet.add(ymd);
      doneWeekSet.add(getHabitPeriodBounds(ymd, 'weekly').startYmd);
    }

    const weekCount = countIsoWeeksTouchingRange(startYmd, endYmd);
    const targetUnits =
      timeframe === 'hours'
        ? 1
        : freq === 'weekly'
        ? weekCount
        : totalDays;
    const completedUnits =
      timeframe === 'hours'
        ? doneDaySet.size > 0
          ? 1
          : 0
        : freq === 'weekly'
        ? doneWeekSet.size
        : doneDaySet.size;

    const pct = targetUnits > 0 ? Math.min(100, Math.round((completedUnits / targetUnits) * 100)) : 0;
    const formattedValue =
      timeframe === 'hours'
        ? completedUnits > 0
          ? tickEntries.length > 1
            ? `Done (${tickEntries.length} logs)`
            : 'Done'
          : '0 check-offs'
        : freq === 'weekly'
        ? `${completedUnits} of ${targetUnits} ${targetUnits === 1 ? 'week' : 'weeks'}`
        : `${completedUnits} of ${targetUnits} days`;
    const formattedTarget =
      timeframe === 'hours'
        ? freq === 'weekly'
          ? '1 / wk'
          : '1 / day'
        : freq === 'weekly'
        ? `${targetUnits} ${targetUnits === 1 ? 'week' : 'weeks'}`
        : `${targetUnits} days`;

    return {
      metricKind: 'tick',
      value: completedUnits,
      targetValue: targetUnits,
      minutes: 0,
      eventCount: tickEntries.length,
      nonTimedEventCount: tickEntries.length,
      completedDays: doneDaySet.size,
      totalDays: targetUnits,
      subHabitDone: 0,
      subHabitTotal: 0,
      subHabitPct: 0,
      formattedValue,
      formattedTarget,
      pct,
    };
  }

  if (metricKind === 'subhabits' && matchedHabit) {
    const stats = computeSubHabitRangeStats(matchingEntries, matchedHabit, startYmd, endYmd);
    const targetPct = 100;
    return {
      metricKind: 'subhabits',
      value: stats.pct,
      targetValue: targetPct,
      minutes: 0,
      eventCount: stats.eventCount,
      nonTimedEventCount: stats.eventCount,
      completedDays: stats.activeDays,
      totalDays:
        freq === 'weekly'
          ? countIsoWeeksTouchingRange(startYmd, endYmd)
          : totalDays,
      subHabitDone: stats.doneSteps,
      subHabitTotal: stats.totalSteps,
      subHabitPct: stats.pct,
      formattedValue:
        stats.totalSteps > 0
          ? `${stats.doneSteps}/${stats.totalSteps} steps (${stats.pct}%)`
          : `${stats.doneSteps} steps`,
      formattedTarget: `${stats.totalSteps} steps`,
      pct: stats.pct,
    };
  }

  // Timed duration (or fallback events if duration=0 across entries)
  const dailyTargetMins = activity.dailyTargetMinutes;
  const weeklyTargetMins = activity.weeklyTargetMinutes;
  let targetMinutes = dailyTargetMins * totalDays;
  if (weeklyTargetMins && freq === 'weekly') {
    if (totalDays <= 7) {
      targetMinutes = weeklyTargetMins;
    } else {
      targetMinutes = Math.round(weeklyTargetMins * (totalDays / 7));
    }
  }

  // Count distinct days with meaningful duration (at least 50% of 30m/daily target)
  const dayDurationMap = new Map<string, number>();
  for (const e of matchingEntries) {
    const ymd = getEntryAssignedDate(e);
    if (!ymd) continue;
    const mins = getEntryDurationMins(e, habits);
    dayDurationMap.set(ymd, (dayDurationMap.get(ymd) || 0) + mins);
  }
  let completedDays = 0;
  for (const mins of dayDurationMap.values()) {
    if (dailyTargetMins > 0 && mins >= Math.min(30, dailyTargetMins * 0.5)) {
      completedDays += 1;
    }
  }

  const hasEventsOnly = totalMinutes === 0 && matchingEntries.length > 0;
  if (hasEventsOnly && activity.id !== 'all') {
    return {
      metricKind: 'events',
      value: matchingEntries.length,
      targetValue: Math.max(1, totalDays),
      minutes: 0,
      eventCount: matchingEntries.length,
      nonTimedEventCount,
      completedDays: activeDates.size,
      totalDays,
      subHabitDone: 0,
      subHabitTotal: 0,
      subHabitPct: 0,
      formattedValue: `${matchingEntries.length} ${matchingEntries.length === 1 ? 'log' : 'logs'}`,
      formattedTarget: `${activeDates.size} active ${activeDates.size === 1 ? 'day' : 'days'}`,
      pct: Math.min(100, Math.round((activeDates.size / Math.max(1, totalDays)) * 100)),
    };
  }

  const pct =
    targetMinutes > 0 ? Math.min(100, Math.round((totalMinutes / targetMinutes) * 100)) : 0;

  return {
    metricKind: 'duration',
    value: totalMinutes,
    targetValue: targetMinutes,
    minutes: totalMinutes,
    eventCount: matchingEntries.length,
    nonTimedEventCount,
    completedDays,
    totalDays,
    subHabitDone: 0,
    subHabitTotal: 0,
    subHabitPct: 0,
    formattedValue: formatMinutesHm(totalMinutes),
    formattedTarget: formatMinutesHm(targetMinutes),
    pct,
  };
}

export function isVirtualDeskEntry(entry: TimeEntry): boolean {
  return entry.id === '__live_desk_session__' || entry.id.startsWith('__legacy_desk_');
}

export function computeEntryEfficiencyPct(entry: TimeEntry, habits: CustomHabit[] = []): number | null {
  if (!entry || entry.source === 'manual' || isVirtualDeskEntry(entry)) return null;
  if (entry.type === 'desk' || entry.type === 'day_boundary') return null;
  if (!entry.startTime || !entry.endTime) return null;

  const startMs = new Date(entry.startTime).getTime();
  const endMs = new Date(entry.endTime).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return null;

  const activeMins = getEntryDurationMins(entry, habits);
  if (activeMins < 5) return null;

  const wallMins = (endMs - startMs) / 60000;
  if (wallMins <= 0) return null;

  return Math.min(100, Math.max(0, Math.round((activeMins / wallMins) * 100)));
}

export function computeEfficiencyStats(
  periodEntries: TimeEntry[],
  habits: CustomHabit[] = []
): {
  pct: number | null;
  qualifyingCount: number;
} {
  let totalActive = 0;
  let totalWall = 0;
  let qualifyingCount = 0;

  for (const entry of periodEntries) {
    if (!entry || entry.source === 'manual' || isVirtualDeskEntry(entry)) continue;
    if (entry.type === 'desk' || entry.type === 'day_boundary') continue;
    if (!entry.startTime || !entry.endTime) continue;

    const startMs = new Date(entry.startTime).getTime();
    const endMs = new Date(entry.endTime).getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) continue;

    const activeMins = getEntryDurationMins(entry, habits);
    if (activeMins <= 0) continue;

    const wallMins = (endMs - startMs) / 60000;
    if (wallMins <= 0) continue;

    totalActive += Math.min(wallMins, activeMins);
    totalWall += wallMins;
    qualifyingCount++;
  }

  if (qualifyingCount === 0 || totalWall <= 0) {
    return { pct: null, qualifyingCount: 0 };
  }

  return {
    pct: Math.min(100, Math.max(0, Math.round((totalActive / totalWall) * 100))),
    qualifyingCount,
  };
}

export function computeFocusHoursCount(buckets: ProgressBucket[]): number {
  return buckets.filter((b) => b.minutes >= 25).length;
}

export function computeLongestSession(
  periodEntries: TimeEntry[],
  habits: CustomHabit[] = []
): { entry: TimeEntry; minutes: number } | null {
  let best: { entry: TimeEntry; minutes: number } | null = null;
  for (const entry of periodEntries) {
    if (!entry || entry.type === 'day_boundary') continue;
    const mins = getEntryDurationMins(entry, habits);
    if (mins <= 0) continue;
    if (!best || mins > best.minutes) {
      best = { entry, minutes: mins };
    }
  }
  return best;
}

export interface VsUsualResult {
  hasHistory: boolean;
  currentMinutes: number;
  baselineMinutes: number;
  pctChange: number | null;
  direction: 'up' | 'down' | 'flat';
}

export function computeVsUsual(options: {
  entries: TimeEntry[];
  activityFilter: ActivityFilterId;
  habits: CustomHabit[];
  selectedDate: string;
  visibility?: ActivityVisibility;
  nowMs?: number;
}): VsUsualResult {
  const { entries, activityFilter, habits, selectedDate, visibility, nowMs = Date.now() } = options;
  const todayYmd = formatLocalYMD(new Date(nowMs));
  const anchor = parseLocalYMD(selectedDate);
  const cutoffMsFromMidnight =
    selectedDate === todayYmd ? Math.max(0, nowMs - parseLocalYMD(todayYmd).getTime()) : null;

  let earliestYmd: string | null = null;
  for (const e of entries) {
    if (e.type === 'day_boundary') continue;
    const d = getEntryAssignedDate(e);
    if (d && (!earliestYmd || d < earliestYmd)) {
      earliestYmd = d;
    }
  }

  const currentMinutes =
    cutoffMsFromMidnight !== null
      ? sumMinutesForDateUpToTimeOfDay(
          entries,
          activityFilter,
          habits,
          selectedDate,
          cutoffMsFromMidnight,
          visibility
        )
      : sumMinutesForRange(entries, activityFilter, habits, selectedDate, selectedDate, visibility);

  const sampleTotals: number[] = [];
  for (let w = 1; w <= 4; w++) {
    const pastD = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - w * 7);
    const pastYmd = formatLocalYMD(pastD);
    if (!earliestYmd || pastYmd < earliestYmd) continue;
    const mins =
      cutoffMsFromMidnight !== null
        ? sumMinutesForDateUpToTimeOfDay(
            entries,
            activityFilter,
            habits,
            pastYmd,
            cutoffMsFromMidnight,
            visibility
          )
        : sumMinutesForRange(entries, activityFilter, habits, pastYmd, pastYmd, visibility);
    sampleTotals.push(mins);
  }

  if (sampleTotals.length === 0) {
    return {
      hasHistory: false,
      currentMinutes,
      baselineMinutes: 0,
      pctChange: null,
      direction: 'flat',
    };
  }

  const baselineMinutes = Math.round(
    sampleTotals.reduce((a, b) => a + b, 0) / sampleTotals.length
  );

  if (currentMinutes === 0) {
    return {
      hasHistory: true,
      currentMinutes: 0,
      baselineMinutes,
      pctChange: null,
      direction: 'flat',
    };
  }

  const delta = computeDelta(currentMinutes, baselineMinutes);
  return {
    hasHistory: true,
    currentMinutes,
    baselineMinutes,
    pctChange: delta.pctChange,
    direction: delta.direction,
  };
}

export interface PlanAdherenceResult {
  pct: number;
  plannedMinutes: number;
  actualMinutes: number;
  periodCount: number;
}

export function computePlanAdherence(
  entries: TimeEntry[],
  ymd: string,
  timetablePeriods?: TimetablePeriod[],
  habits: CustomHabit[] = []
): PlanAdherenceResult | null {
  if (!Array.isArray(timetablePeriods) || timetablePeriods.length === 0) return null;
  const dayPeriods = getPeriodsForDate(timetablePeriods, ymd);
  if (dayPeriods.length === 0) return null;

  let plannedMinutes = 0;
  let actualMatchedCapped = 0;
  let actualMinutes = 0;

  for (const period of dayPeriods) {
    const pDur = getPeriodDurationMinutes(period);
    if (pDur <= 0) continue;
    const act = computePeriodActualMinutes(period, ymd, entries, habits);
    plannedMinutes += pDur;
    actualMinutes += act;
    actualMatchedCapped += Math.min(pDur, act);
  }

  if (plannedMinutes <= 0) return null;

  return {
    pct: Math.min(100, Math.round((actualMatchedCapped / plannedMinutes) * 100)),
    plannedMinutes,
    actualMinutes,
    periodCount: dayPeriods.length,
  };
}

export function buildProgressSeries(options: {
  entries: TimeEntry[];
  activityFilter: ActivityFilterId;
  timeframe: ProgressTimeframe;
  selectedDate: string;
  habits: CustomHabit[];
  visibility?: ActivityVisibility;
  nowMs?: number;
}): ProgressSeriesResult {
  const {
    entries,
    activityFilter,
    timeframe,
    selectedDate,
    habits,
    visibility,
    nowMs = Date.now(),
  } = options;
  const activityOptions = getActivityOptions(habits, visibility);
  const activity = activityOptions.find((a) => a.id === activityFilter) || activityOptions[0];
  const matchedHabit = activityFilter.startsWith('habit:')
    ? habits.find((h) => h.id === activityFilter.slice(6))
    : undefined;
  const declaredMetricKind: ProgressMetricKind = activity.metricKind || 'duration';
  const targetFrequency: 'daily' | 'weekly' = matchedHabit
    ? getHabitFrequency(matchedHabit)
    : activity.targetFrequency || 'daily';
  const unitLabel =
    declaredMetricKind === 'counter'
      ? matchedHabit?.unitLabel || activity.unitLabel || 'times'
      : declaredMetricKind === 'tick'
      ? targetFrequency === 'weekly'
        ? 'weeks'
        : 'days'
      : declaredMetricKind === 'subhabits'
      ? 'steps'
      : 'minutes';

  const filtered = entries.filter((e) => entryMatchesActivity(e, activityFilter, habits, visibility));
  const anchorDate = parseLocalYMD(selectedDate);
  const yesterdayDate = new Date(
    anchorDate.getFullYear(),
    anchorDate.getMonth(),
    anchorDate.getDate() - 1
  );
  const yesterdayYmd = formatLocalYMD(yesterdayDate);
  const todayYmd = formatLocalYMD(new Date(nowMs));

  const formatBucketValLabel = (
    kind: ProgressMetricKind,
    val: number,
    targetVal: number,
    eventCount: number,
    subDone: number,
    subTotal: number,
    subPct: number,
    freq: 'daily' | 'weekly'
  ): string => {
    if (kind === 'duration') return formatMinutesHm(val);
    if (kind === 'counter') {
      return `${Math.round(val).toLocaleString('en-US')} ${unitLabel}`;
    }
    if (kind === 'tick') {
      if (timeframe === 'hours') {
        return eventCount === 1 ? '1 check-off' : `${eventCount} check-offs`;
      }
      if (timeframe === 'week') {
        if (val <= 0) return 'Not logged';
        return eventCount > 1 ? `Done · ${eventCount} logs` : 'Done';
      }
      if (freq === 'weekly') {
        return val > 0 ? (eventCount > 1 ? `Done (${eventCount} logs)` : 'Done') : 'Not logged';
      }
      return eventCount > val
        ? `${val}/${targetVal} days (${eventCount} logs)`
        : `${val}/${targetVal} days`;
    }
    if (kind === 'subhabits') {
      return subTotal > 0 ? `${subDone}/${subTotal} (${subPct}%)` : `${subDone} steps`;
    }
    return eventCount === 1 ? '1 log' : `${eventCount} logs`;
  };

  let rawBuckets: Omit<
    ProgressBucket,
    'vsPrevDiffMins' | 'vsPrevPct' | 'vsPrevDirection' | 'comparisonStatus'
  >[] = [];
  let visibleStartYmd = selectedDate;
  let visibleEndYmd = selectedDate;

  if (timeframe === 'hours') {
    const [y, m, d] = selectedDate.split('-').map(Number);
    const currentHour = selectedDate === todayYmd ? new Date(nowMs).getHours() : -1;
    visibleStartYmd = selectedDate;
    visibleEndYmd = selectedDate;

    rawBuckets = Array.from({ length: 24 }).map((_, h) => {
      const slotStartMs = new Date(y, m - 1, d, h, 0, 0, 0).getTime();
      const slotEndMs = slotStartMs + 3600 * 1000;
      const breakdown = createEmptyBreakdown();
      const slotEntries: TimeEntry[] = [];
      let totalMins = 0;
      let nonTimedCount = 0;
      let counterSum = 0;

      filtered.forEach((entry) => {
        const isNonTimed = isNonTimedHabitEntry(entry, habits);
        const dur = getEntryDurationMins(entry, habits);

        if (dur > 0 && !isNonTimed) {
          const entryYmd = getEntryAssignedDate(entry);
          if (entryYmd && entryYmd !== selectedDate && (entry.assignedDate || entry.type !== 'sleep')) {
            return;
          }
          const startMs = new Date(entry.startTime).getTime();
          if (isNaN(startMs)) return;
          const endMs = entry.endTime ? new Date(entry.endTime).getTime() : startMs + dur * 60000;
          const overlapMs = Math.max(0, Math.min(endMs, slotEndMs) - Math.max(startMs, slotStartMs));
          if (overlapMs > 0) {
            const overlapMins = Math.round(overlapMs / 60000);
            if (overlapMins <= 0) return;
            totalMins += overlapMins;
            breakdown[classifyBreakdownKey(entry)] += overlapMins;
            slotEntries.push(entry);
          }
        } else {
          const placement = resolveHourPlacementYmdAndHour(entry, selectedDate);
          if (placement.onSelectedDay && placement.hour === h) {
            slotEntries.push(entry);
            if (isNonTimed) {
              nonTimedCount += 1;
              if (getEntryTrackingMode(entry, habits) === 'counter') {
                counterSum += getEntryCounterAmount(entry);
              }
            }
          }
        }
      });

      const capped = Math.min(60, totalMins);
      let val = capped;
      let targetVal = 60;
      let subDone = 0;
      let subTotal = matchedHabit?.subHabits?.length || 0;
      let subPct = 0;

      if (declaredMetricKind === 'counter') {
        val = counterSum;
        targetVal = Math.max(1, activity.dailyTargetCount || 1);
      } else if (declaredMetricKind === 'tick') {
        val = slotEntries.length;
        targetVal = 1;
      } else if (declaredMetricKind === 'subhabits' && matchedHabit) {
        const subStats = computeSubHabitRangeStats(slotEntries, matchedHabit, selectedDate, selectedDate);
        subDone = subStats.doneSteps;
        subTotal = subStats.totalSteps;
        subPct = subStats.pct;
        val = subPct;
        targetVal = 100;
      }

      const pctOfTarget =
        targetVal > 0 ? Math.min(100, Math.round((val / targetVal) * 100)) : 0;

      return {
        key: `h_${h}`,
        label: `${h.toString().padStart(2, '0')}`,
        subLabel: `${h.toString().padStart(2, '0')}:00 – ${((h + 1) % 24).toString().padStart(2, '0')}:00`,
        minutes: capped,
        hours: Math.round((capped / 60) * 10) / 10,
        targetMinutes: declaredMetricKind === 'duration' ? 60 : 0,
        pctOfTarget,
        value: val,
        targetValue: targetVal,
        valueLabel: formatBucketValLabel(
          declaredMetricKind,
          val,
          targetVal,
          slotEntries.length,
          subDone,
          subTotal,
          subPct,
          targetFrequency
        ),
        eventCount: slotEntries.length,
        nonTimedEventCount: nonTimedCount,
        completedDays: slotEntries.length > 0 ? 1 : 0,
        totalDays: 1,
        ...(declaredMetricKind === 'subhabits'
          ? { subHabitDone: subDone, subHabitTotal: subTotal, subHabitPct: subPct }
          : {}),
        isCurrent: h === currentHour,
        breakdown,
        entries: slotEntries,
      };
    });
  } else if (timeframe === 'week') {
    const dow = anchorDate.getDay();
    const diffToMon = dow === 0 ? -6 : 1 - dow;
    const monday = new Date(
      anchorDate.getFullYear(),
      anchorDate.getMonth(),
      anchorDate.getDate() + diffToMon
    );
    visibleStartYmd = formatLocalYMD(monday);
    visibleEndYmd = formatLocalYMD(
      new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6)
    );

    rawBuckets = Array.from({ length: 7 }).map((_, idx) => {
      const dayDate = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + idx);
      const ymd = formatLocalYMD(dayDate);
      const dayEntries = filtered.filter((e) => isEntryOnLocalDate(e, ymd));
      const breakdown = createEmptyBreakdown();
      let mins = 0;
      let nonTimedCount = 0;

      dayEntries.forEach((e) => {
        if (isNonTimedHabitEntry(e, habits)) {
          nonTimedCount += 1;
        } else {
          const d = getEntryDurationMins(e, habits);
          mins += d;
          breakdown[classifyBreakdownKey(e)] += d;
        }
      });

      const evalDay = evaluateActivityInRange({
        entries: dayEntries,
        activity,
        habits,
        startYmd: ymd,
        endYmd: ymd,
        visibility,
        timeframe: 'week',
      });

      const val =
        declaredMetricKind === 'duration'
          ? mins
          : declaredMetricKind === 'tick'
          ? evalDay.completedDays > 0
            ? 1
            : 0
          : evalDay.value;
      const targetVal =
        declaredMetricKind === 'duration'
          ? activity.weeklyTargetMinutes
            ? activity.weeklyTargetMinutes
            : activity.dailyTargetMinutes
          : declaredMetricKind === 'tick'
          ? 1
          : evalDay.targetValue;

      const dayTargetMins =
        declaredMetricKind === 'duration' ? activity.dailyTargetMinutes : 0;

      return {
        key: ymd,
        label: dayDate.toLocaleDateString('en-US', { weekday: 'short' }),
        subLabel: dayDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        minutes: mins,
        hours: Math.round((mins / 60) * 10) / 10,
        targetMinutes: dayTargetMins,
        pctOfTarget:
          targetVal > 0 ? Math.min(100, Math.round((val / targetVal) * 100)) : 0,
        value: val,
        targetValue: targetVal,
        valueLabel: formatBucketValLabel(
          declaredMetricKind,
          val,
          targetVal,
          dayEntries.length,
          evalDay.subHabitDone,
          evalDay.subHabitTotal,
          evalDay.subHabitPct,
          targetFrequency
        ),
        eventCount: dayEntries.length,
        nonTimedEventCount: nonTimedCount,
        completedDays: evalDay.completedDays,
        totalDays: 1,
        ...(declaredMetricKind === 'subhabits'
          ? {
              subHabitDone: evalDay.subHabitDone,
              subHabitTotal: evalDay.subHabitTotal,
              subHabitPct: evalDay.subHabitPct,
            }
          : {}),
        isCurrent: ymd === selectedDate,
        breakdown,
        entries: dayEntries,
      };
    });
  } else if (timeframe === 'weeks') {
    const dow = anchorDate.getDay();
    const diffToMon = dow === 0 ? -6 : 1 - dow;
    const anchorMonday = new Date(
      anchorDate.getFullYear(),
      anchorDate.getMonth(),
      anchorDate.getDate() + diffToMon
    );
    visibleStartYmd = formatLocalYMD(
      new Date(anchorMonday.getFullYear(), anchorMonday.getMonth(), anchorMonday.getDate() - 49)
    );
    visibleEndYmd = formatLocalYMD(
      new Date(anchorMonday.getFullYear(), anchorMonday.getMonth(), anchorMonday.getDate() + 6)
    );
    const weekTargetMins =
      declaredMetricKind === 'duration'
        ? activity.weeklyTargetMinutes || activity.dailyTargetMinutes * 7
        : 0;

    rawBuckets = Array.from({ length: 8 }).map((_, idx) => {
      const weeksBack = 7 - idx;
      const wStart = new Date(
        anchorMonday.getFullYear(),
        anchorMonday.getMonth(),
        anchorMonday.getDate() - weeksBack * 7
      );
      const wEnd = new Date(wStart.getFullYear(), wStart.getMonth(), wStart.getDate() + 6);
      const startYmd = formatLocalYMD(wStart);
      const endYmd = formatLocalYMD(wEnd);

      const breakdown = createEmptyBreakdown();
      const weekEntries: TimeEntry[] = [];
      let mins = 0;
      let nonTimedCount = 0;

      filtered.forEach((e) => {
        const eYmd = getEntryAssignedDate(e);
        if (!eYmd) return;
        if (eYmd >= startYmd && eYmd <= endYmd) {
          weekEntries.push(e);
          if (isNonTimedHabitEntry(e, habits)) {
            nonTimedCount += 1;
          } else {
            const d = getEntryDurationMins(e, habits);
            mins += d;
            breakdown[classifyBreakdownKey(e)] += d;
          }
        }
      });

      const evalWeek = evaluateActivityInRange({
        entries: weekEntries,
        activity,
        habits,
        startYmd,
        endYmd,
        visibility,
        timeframe: 'weeks',
      });

      const val = declaredMetricKind === 'duration' ? mins : evalWeek.value;
      const targetVal = declaredMetricKind === 'duration' ? weekTargetMins : evalWeek.targetValue;
      const rangeText = `${wStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${wEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;

      return {
        key: startYmd,
        label: weeksBack === 0 ? 'This Wk' : `-${weeksBack}w`,
        subLabel: rangeText,
        minutes: mins,
        hours: Math.round((mins / 60) * 10) / 10,
        targetMinutes: weekTargetMins,
        pctOfTarget: targetVal > 0 ? Math.min(100, Math.round((val / targetVal) * 100)) : 0,
        value: val,
        targetValue: targetVal,
        valueLabel: formatBucketValLabel(
          declaredMetricKind,
          val,
          targetVal,
          weekEntries.length,
          evalWeek.subHabitDone,
          evalWeek.subHabitTotal,
          evalWeek.subHabitPct,
          targetFrequency
        ),
        eventCount: weekEntries.length,
        nonTimedEventCount: nonTimedCount,
        completedDays: evalWeek.completedDays,
        totalDays: evalWeek.totalDays,
        ...(declaredMetricKind === 'subhabits'
          ? {
              subHabitDone: evalWeek.subHabitDone,
              subHabitTotal: evalWeek.subHabitTotal,
              subHabitPct: evalWeek.subHabitPct,
            }
          : {}),
        isCurrent: weeksBack === 0,
        breakdown,
        entries: weekEntries,
      };
    });
  } else if (timeframe === 'months') {
    const anchorYear = anchorDate.getFullYear();
    const anchorMonth = anchorDate.getMonth();
    visibleStartYmd = formatLocalYMD(new Date(anchorYear, anchorMonth - 11, 1));
    visibleEndYmd = formatLocalYMD(new Date(anchorYear, anchorMonth + 1, 0));

    rawBuckets = Array.from({ length: 12 }).map((_, idx) => {
      const monthsBack = 11 - idx;
      const mDate = new Date(anchorYear, anchorMonth - monthsBack, 1);
      const yr = mDate.getFullYear();
      const mo = mDate.getMonth();
      const daysInMonth = new Date(yr, mo + 1, 0).getDate();
      const mStartYmd = formatLocalYMD(new Date(yr, mo, 1));
      const mEndYmd = formatLocalYMD(new Date(yr, mo, daysInMonth));
      const monthTargetMins =
        declaredMetricKind === 'duration'
          ? activity.weeklyTargetMinutes
            ? Math.round(activity.weeklyTargetMinutes * (daysInMonth / 7))
            : activity.dailyTargetMinutes * daysInMonth
          : 0;

      const breakdown = createEmptyBreakdown();
      const monthEntries: TimeEntry[] = [];
      let mins = 0;
      let nonTimedCount = 0;

      filtered.forEach((e) => {
        const eYmd = getEntryAssignedDate(e);
        if (!eYmd) return;
        const [eYr, eMo] = eYmd.split('-').map(Number);
        if (eYr === yr && eMo - 1 === mo) {
          monthEntries.push(e);
          if (isNonTimedHabitEntry(e, habits)) {
            nonTimedCount += 1;
          } else {
            const d = getEntryDurationMins(e, habits);
            mins += d;
            breakdown[classifyBreakdownKey(e)] += d;
          }
        }
      });

      const evalMonth = evaluateActivityInRange({
        entries: monthEntries,
        activity,
        habits,
        startYmd: mStartYmd,
        endYmd: mEndYmd,
        visibility,
        timeframe: 'months',
      });

      const val = declaredMetricKind === 'duration' ? mins : evalMonth.value;
      const targetVal = declaredMetricKind === 'duration' ? monthTargetMins : evalMonth.targetValue;

      return {
        key: `${yr}-${mo + 1}`,
        label: mDate.toLocaleDateString('en-US', { month: 'short' }),
        subLabel: mDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
        minutes: mins,
        hours: Math.round((mins / 60) * 10) / 10,
        targetMinutes: monthTargetMins,
        pctOfTarget: targetVal > 0 ? Math.min(100, Math.round((val / targetVal) * 100)) : 0,
        value: val,
        targetValue: targetVal,
        valueLabel: formatBucketValLabel(
          declaredMetricKind,
          val,
          targetVal,
          monthEntries.length,
          evalMonth.subHabitDone,
          evalMonth.subHabitTotal,
          evalMonth.subHabitPct,
          targetFrequency
        ),
        eventCount: monthEntries.length,
        nonTimedEventCount: nonTimedCount,
        completedDays: evalMonth.completedDays,
        totalDays: evalMonth.totalDays,
        ...(declaredMetricKind === 'subhabits'
          ? {
              subHabitDone: evalMonth.subHabitDone,
              subHabitTotal: evalMonth.subHabitTotal,
              subHabitPct: evalMonth.subHabitPct,
            }
          : {}),
        isCurrent: monthsBack === 0,
        breakdown,
        entries: monthEntries,
      };
    });
  } else {
    const currentYear = anchorDate.getFullYear();
    let minEntryYear = currentYear;
    filtered.forEach((e) => {
      const eYmd = getEntryAssignedDate(e);
      if (eYmd) {
        const eYr = Number(eYmd.slice(0, 4));
        if (Number.isFinite(eYr) && eYr < minEntryYear) {
          minEntryYear = eYr;
        }
      }
    });
    const startYear = Math.min(currentYear - 4, Math.max(currentYear - 6, minEntryYear));
    const yearsCount = currentYear - startYear + 1;
    visibleStartYmd = `${startYear}-01-01`;
    visibleEndYmd = `${currentYear}-12-31`;

    rawBuckets = Array.from({ length: yearsCount }).map((_, idx) => {
      const yr = startYear + idx;
      const daysInYear = yr % 4 === 0 && (yr % 100 !== 0 || yr % 400 === 0) ? 366 : 365;
      const yearTargetMins =
        declaredMetricKind === 'duration'
          ? activity.weeklyTargetMinutes
            ? activity.weeklyTargetMinutes * 52
            : activity.dailyTargetMinutes * daysInYear
          : 0;
      const breakdown = createEmptyBreakdown();
      const yearEntries: TimeEntry[] = [];
      let mins = 0;
      let nonTimedCount = 0;

      filtered.forEach((e) => {
        const eYmd = getEntryAssignedDate(e);
        if (!eYmd) return;
        const eYr = Number(eYmd.slice(0, 4));
        if (eYr === yr) {
          yearEntries.push(e);
          if (isNonTimedHabitEntry(e, habits)) {
            nonTimedCount += 1;
          } else {
            const d = getEntryDurationMins(e, habits);
            mins += d;
            breakdown[classifyBreakdownKey(e)] += d;
          }
        }
      });

      const evalYear = evaluateActivityInRange({
        entries: yearEntries,
        activity,
        habits,
        startYmd: `${yr}-01-01`,
        endYmd: `${yr}-12-31`,
        visibility,
        timeframe: 'years',
      });

      const val = declaredMetricKind === 'duration' ? mins : evalYear.value;
      const targetVal = declaredMetricKind === 'duration' ? yearTargetMins : evalYear.targetValue;

      return {
        key: String(yr),
        label: String(yr),
        subLabel: `Full Year ${yr}`,
        minutes: mins,
        hours: Math.round((mins / 60) * 10) / 10,
        targetMinutes: yearTargetMins,
        pctOfTarget: targetVal > 0 ? Math.min(100, Math.round((val / targetVal) * 100)) : 0,
        value: val,
        targetValue: targetVal,
        valueLabel: formatBucketValLabel(
          declaredMetricKind,
          val,
          targetVal,
          yearEntries.length,
          evalYear.subHabitDone,
          evalYear.subHabitTotal,
          evalYear.subHabitPct,
          targetFrequency
        ),
        eventCount: yearEntries.length,
        nonTimedEventCount: nonTimedCount,
        completedDays: evalYear.completedDays,
        totalDays: evalYear.totalDays,
        ...(declaredMetricKind === 'subhabits'
          ? {
              subHabitDone: evalYear.subHabitDone,
              subHabitTotal: evalYear.subHabitTotal,
              subHabitPct: evalYear.subHabitPct,
            }
          : {}),
        isCurrent: yr === currentYear,
        breakdown,
        entries: yearEntries,
      };
    });
  }

  // Fallback to event-count plotting if a duration/all filter has 0 timed minutes AND >0 non-timed/zero-duration events
  const totalMinutesRaw = rawBuckets.reduce((sum, b) => sum + b.minutes, 0);
  const totalEventsRaw =
    timeframe === 'hours'
      ? rawBuckets.reduce((sum, b) => sum + b.eventCount, 0)
      : filtered.filter((e) => {
          const ymd = getEntryAssignedDate(e);
          return Boolean(ymd && ymd >= visibleStartYmd && ymd <= visibleEndYmd);
        }).length;
  const nonTimedEventsRaw =
    timeframe === 'hours'
      ? rawBuckets.reduce((sum, b) => sum + b.nonTimedEventCount, 0)
      : filtered.filter((e) => {
          const ymd = getEntryAssignedDate(e);
          return Boolean(
            ymd && ymd >= visibleStartYmd && ymd <= visibleEndYmd && isNonTimedHabitEntry(e, habits)
          );
        }).length;

  const effectiveMetricKind: ProgressMetricKind =
    declaredMetricKind === 'duration' && totalMinutesRaw === 0 && totalEventsRaw > 0
      ? 'events'
      : declaredMetricKind;

  if (effectiveMetricKind === 'events') {
    rawBuckets = rawBuckets.map((b) => ({
      ...b,
      value: b.eventCount,
      targetValue: timeframe === 'hours' ? 1 : Math.max(1, b.totalDays),
      pctOfTarget: b.eventCount > 0 ? 100 : 0,
      valueLabel: b.eventCount === 1 ? '1 log' : `${b.eventCount} logs`,
    }));
  }

  // Enrich each bucket with period-over-previous-bucket delta
  const buckets: ProgressBucket[] = rawBuckets.map((b, idx) => {
    if (idx === 0) {
      return {
        ...b,
        vsPrevDiffMins: null,
        vsPrevPct: null,
        vsPrevDirection: null,
        comparisonStatus: 'insufficient',
      };
    }
    const prev = rawBuckets[idx - 1];
    const delta = computeDelta(b.value, prev.value);
    return {
      ...b,
      vsPrevDiffMins: delta.diffMinutes,
      vsPrevPct: delta.pctChange,
      vsPrevDirection: delta.direction,
      comparisonStatus: delta.status,
    };
  });

  // Compute Day / Equivalent Period Comparisons cleanly in the activity's native metric
  const isViewingToday = selectedDate === todayYmd;
  const cutoffMsToday = Math.max(0, nowMs - parseLocalYMD(todayYmd).getTime());

  const compareEvaluatedRanges = (
    curStart: string,
    curEnd: string,
    prevStart: string,
    prevEnd: string,
    label: string,
    curCutoffMs: number | null,
    prevCutoffMs: number | null,
    cmpTimeframe: ProgressTimeframe
  ): YesterdayComparison => {
    const curEval = evaluateActivityInRange({
      entries,
      activity,
      habits,
      startYmd: curStart,
      endYmd: curEnd,
      visibility,
      timeframe: cmpTimeframe,
      cutoffMsOnEndDay: curCutoffMs,
    });
    const prevEval = evaluateActivityInRange({
      entries,
      activity,
      habits,
      startYmd: prevStart,
      endYmd: prevEnd,
      visibility,
      timeframe: cmpTimeframe,
      cutoffMsOnEndDay: prevCutoffMs,
    });

    const curVal =
      effectiveMetricKind === 'events' ? curEval.eventCount : curEval.value;
    const prevVal =
      effectiveMetricKind === 'events' ? prevEval.eventCount : prevEval.value;
    const delta = computeDelta(curVal, prevVal);
    const hasPriorHistory = filtered.some((e) => {
      const d = getEntryAssignedDate(e);
      return Boolean(d && d < curStart);
    });

    return {
      currentMinutes: curEval.minutes,
      previousMinutes: prevEval.minutes,
      diffMinutes: delta.diffMinutes,
      pctChange: delta.pctChange,
      direction: delta.direction,
      comparisonLabel: label,
      currentValue: curVal,
      previousValue: prevVal,
      diffValue: delta.diffMinutes,
      comparisonStatus: delta.status,
      hasPriorHistory,
      metricKind: effectiveMetricKind,
      unitLabel,
    };
  };

  // 1) yesterdayComparison (used by hours/day comparison & legacy consumers; respects weekly habits cleanly)
  const yesterdayComparison: YesterdayComparison = (() => {
    if (targetFrequency === 'weekly') {
      const curWk = getHabitPeriodBounds(selectedDate, 'weekly');
      const prevWk = getHabitPeriodBounds(shiftLocalYmd(curWk.startYmd, -7), 'weekly');
      return compareEvaluatedRanges(
        curWk.startYmd,
        curWk.endYmd,
        prevWk.startYmd,
        prevWk.endYmd,
        'vs Last week',
        null,
        null,
        'week'
      );
    }
    return compareEvaluatedRanges(
      selectedDate,
      selectedDate,
      yesterdayYmd,
      yesterdayYmd,
      isViewingToday ? 'vs Yesterday (by now)' : 'vs Yesterday',
      isViewingToday ? cutoffMsToday : null,
      isViewingToday ? cutoffMsToday : null,
      'hours'
    );
  })();

  // 2) timeframe-equivalent periodComparison
  const periodComparison: YesterdayComparison = (() => {
    if (timeframe === 'hours') {
      return yesterdayComparison;
    }
    if (timeframe === 'week') {
      const curWk = getHabitPeriodBounds(selectedDate, 'weekly');
      const prevWk = getHabitPeriodBounds(shiftLocalYmd(curWk.startYmd, -7), 'weekly');
      if (
        targetFrequency === 'daily' &&
        todayYmd >= curWk.startYmd &&
        todayYmd <= curWk.endYmd &&
        selectedDate === todayYmd
      ) {
        const elapsedDaysInWeek = Math.max(
          0,
          countCalendarDaysInclusive(curWk.startYmd, todayYmd) - 1
        );
        const equivPrevEnd = shiftLocalYmd(prevWk.startYmd, elapsedDaysInWeek);
        return compareEvaluatedRanges(
          curWk.startYmd,
          todayYmd,
          prevWk.startYmd,
          equivPrevEnd,
          'vs Last week (so far)',
          cutoffMsToday,
          cutoffMsToday,
          'week'
        );
      }
      return compareEvaluatedRanges(
        curWk.startYmd,
        curWk.endYmd,
        prevWk.startYmd,
        prevWk.endYmd,
        'vs Last week',
        null,
        null,
        'week'
      );
    }
    if (timeframe === 'weeks') {
      const curEnd = buckets[buckets.length - 1]?.key
        ? shiftLocalYmd(buckets[buckets.length - 1].key, 6)
        : visibleEndYmd;
      const cur4Start = buckets[4]?.key || visibleStartYmd;
      const prev4Start = buckets[0]?.key || shiftLocalYmd(cur4Start, -28);
      const prev4End = shiftLocalYmd(cur4Start, -1);
      return compareEvaluatedRanges(
        cur4Start,
        curEnd,
        prev4Start,
        prev4End,
        'vs Prior 4 weeks',
        null,
        null,
        'weeks'
      );
    }
    if (timeframe === 'months') {
      const yr = anchorDate.getFullYear();
      const mo = anchorDate.getMonth();
      const daysInCurMo = new Date(yr, mo + 1, 0).getDate();
      const curStart = formatLocalYMD(new Date(yr, mo, 1));
      const curEnd = formatLocalYMD(new Date(yr, mo, daysInCurMo));
      const prevMoDays = new Date(yr, mo, 0).getDate();
      const prevStart = formatLocalYMD(new Date(yr, mo - 1, 1));
      const prevEnd = formatLocalYMD(new Date(yr, mo - 1, prevMoDays));

      if (todayYmd >= curStart && todayYmd <= curEnd && selectedDate === todayYmd) {
        const dom = Math.min(anchorDate.getDate(), prevMoDays);
        const equivCurEnd = formatLocalYMD(new Date(yr, mo, anchorDate.getDate()));
        const equivPrevEnd = formatLocalYMD(new Date(yr, mo - 1, dom));
        return compareEvaluatedRanges(
          curStart,
          equivCurEnd,
          prevStart,
          equivPrevEnd,
          'vs Last month (so far)',
          cutoffMsToday,
          cutoffMsToday,
          'months'
        );
      }

      return compareEvaluatedRanges(
        curStart,
        curEnd,
        prevStart,
        prevEnd,
        'vs Last month',
        null,
        null,
        'months'
      );
    }
    // years
    const curYr = anchorDate.getFullYear();
    const prevYr = curYr - 1;
    return compareEvaluatedRanges(
      `${curYr}-01-01`,
      `${curYr}-12-31`,
      `${prevYr}-01-01`,
      `${prevYr}-12-31`,
      `vs ${prevYr}`,
      null,
      null,
      'years'
    );
  })();

  // Series totals in native units
  const totalMinutes = totalMinutesRaw;
  const totalHours = Math.round((totalMinutes / 60) * 10) / 10;
  const activeBuckets = buckets.filter((b) => b.minutes > 0 || b.value > 0 || b.eventCount > 0);
  const averageMinutesPerActive =
    buckets.filter((b) => b.minutes > 0).length > 0
      ? Math.round(totalMinutes / buckets.filter((b) => b.minutes > 0).length)
      : 0;
  const averageHoursPerBucket =
    buckets.length > 0 ? Math.round((totalMinutes / 60 / buckets.length) * 10) / 10 : 0;

  // Evaluate visible range holistically for non-double-counted series stats
  const fullRangeEval = evaluateActivityInRange({
    entries,
    activity,
    habits,
    startYmd: visibleStartYmd,
    endYmd: visibleEndYmd,
    visibility,
    timeframe,
  });

  // For weekly habits in 'hours' view, also know current Mon–Sun week progress
  const weekBoundsForHourly = getHabitPeriodBounds(selectedDate, 'weekly');
  const weeklyRangeEvalForHourly =
    targetFrequency === 'weekly' && timeframe === 'hours'
      ? evaluateActivityInRange({
          entries,
          activity,
          habits,
          startYmd: weekBoundsForHourly.startYmd,
          endYmd: weekBoundsForHourly.endYmd,
          visibility,
          timeframe: 'week',
        })
      : null;

  let totalValue = 0;
  let targetValue = 0;
  let totalLabel = '0m';
  let targetLabel = '';
  let completedDays = fullRangeEval.completedDays;
  let totalTargetDays = fullRangeEval.totalDays;
  const subHabitDone =
    weeklyRangeEvalForHourly && declaredMetricKind === 'subhabits'
      ? weeklyRangeEvalForHourly.subHabitDone
      : fullRangeEval.subHabitDone;
  const subHabitTotal =
    weeklyRangeEvalForHourly && declaredMetricKind === 'subhabits'
      ? weeklyRangeEvalForHourly.subHabitTotal
      : fullRangeEval.subHabitTotal;
  const subHabitPct =
    weeklyRangeEvalForHourly && declaredMetricKind === 'subhabits'
      ? weeklyRangeEvalForHourly.subHabitPct
      : fullRangeEval.subHabitPct;

  if (effectiveMetricKind === 'duration') {
    totalValue = totalMinutes;
    targetValue =
      timeframe === 'hours'
        ? targetFrequency === 'weekly' && activity.weeklyTargetMinutes
          ? activity.weeklyTargetMinutes
          : activity.dailyTargetMinutes
        : timeframe === 'week' && activity.weeklyTargetMinutes
        ? activity.weeklyTargetMinutes
        : buckets.reduce((sum, b) => sum + b.targetValue, 0);
    totalLabel = formatMinutesHm(totalMinutes);
    targetLabel = formatMinutesHm(targetValue);
  } else if (effectiveMetricKind === 'counter') {
    totalValue = fullRangeEval.value;
    targetValue =
      timeframe === 'hours' && targetFrequency === 'weekly'
        ? weeklyRangeEvalForHourly?.targetValue || fullRangeEval.targetValue
        : fullRangeEval.targetValue;
    totalLabel = `${Math.round(totalValue).toLocaleString('en-US')} ${unitLabel}`;
    targetLabel = `${Math.round(targetValue).toLocaleString('en-US')} ${unitLabel}`;
  } else if (effectiveMetricKind === 'tick') {
    if (timeframe === 'hours') {
      totalValue = fullRangeEval.completedDays > 0 ? 1 : 0;
      targetValue = 1;
      totalLabel = fullRangeEval.formattedValue;
      targetLabel = fullRangeEval.formattedTarget;
    } else {
      totalValue = fullRangeEval.value;
      targetValue = fullRangeEval.targetValue;
      completedDays = fullRangeEval.value;
      totalTargetDays = fullRangeEval.targetValue;
      totalLabel = fullRangeEval.formattedValue;
      targetLabel = fullRangeEval.formattedTarget;
    }
  } else if (effectiveMetricKind === 'subhabits') {
    totalValue = subHabitPct;
    targetValue = 100;
    totalLabel =
      subHabitTotal > 0
        ? `${subHabitDone}/${subHabitTotal} steps (${subHabitPct}%)`
        : `${subHabitDone} steps`;
    targetLabel = `${subHabitTotal} steps`;
  } else {
    // 'events'
    totalValue = totalEventsRaw;
    targetValue = Math.max(1, fullRangeEval.totalDays);
    totalLabel = totalEventsRaw === 1 ? '1 log' : `${totalEventsRaw} logs`;
    targetLabel = `${completedDays} active ${completedDays === 1 ? 'day' : 'days'}`;
  }

  const averageValuePerActive =
    activeBuckets.length > 0
      ? Math.round(
          buckets.reduce((sum, b) => sum + b.value, 0) / activeBuckets.length
        )
      : 0;

  let peakBucket: ProgressBucket | null = null;
  let maxBucketMinutes = 0;
  let maxBucketValue = 0;
  let targetHitCount = 0;

  buckets.forEach((b) => {
    if (b.minutes > maxBucketMinutes) {
      maxBucketMinutes = b.minutes;
    }
    if (b.value > maxBucketValue) {
      maxBucketValue = b.value;
      peakBucket = b;
    } else if (
      peakBucket === null &&
      effectiveMetricKind === 'duration' &&
      b.eventCount > 0 &&
      b.value === 0
    ) {
      peakBucket = b;
    }
    if (b.targetValue > 0 && b.value > 0 && b.value >= b.targetValue * 0.85) {
      targetHitCount++;
    }
  });

  // Compute individual Activity Growth Cards across ALL activities (except 'all') in current timeframe
  const individualActivities = activityOptions.filter((a) => a.id !== 'all');
  const activityCards: ActivityGrowthCardData[] = individualActivities.map((act) => {
    const actKind: ProgressMetricKind = act.metricKind || 'duration';
    const actFreq: 'daily' | 'weekly' = act.targetFrequency || 'daily';

    // Window bounds aligned with current timeframe for honest growth card values
    const curBounds: { startYmd: string; endYmd: string; prevStart: string; prevEnd: string; cmpLabel: string } = (() => {
      if (timeframe === 'hours') {
        if (actFreq === 'weekly') {
          const wk = getHabitPeriodBounds(selectedDate, 'weekly');
          const pWk = getHabitPeriodBounds(shiftLocalYmd(wk.startYmd, -7), 'weekly');
          return {
            startYmd: wk.startYmd,
            endYmd: wk.endYmd,
            prevStart: pWk.startYmd,
            prevEnd: pWk.endYmd,
            cmpLabel: 'vs last wk',
          };
        }
        return {
          startYmd: selectedDate,
          endYmd: selectedDate,
          prevStart: yesterdayYmd,
          prevEnd: yesterdayYmd,
          cmpLabel: 'vs yest',
        };
      }
      if (timeframe === 'week') {
        const wk = getHabitPeriodBounds(selectedDate, 'weekly');
        const pWk = getHabitPeriodBounds(shiftLocalYmd(wk.startYmd, -7), 'weekly');
        return {
          startYmd: wk.startYmd,
          endYmd: wk.endYmd,
          prevStart: pWk.startYmd,
          prevEnd: pWk.endYmd,
          cmpLabel: 'vs last wk',
        };
      }
      if (timeframe === 'weeks') {
        const curEnd = visibleEndYmd;
        const cur4Start = shiftLocalYmd(curEnd, -27);
        const prev4Start = shiftLocalYmd(cur4Start, -28);
        const prev4End = shiftLocalYmd(cur4Start, -1);
        return {
          startYmd: visibleStartYmd,
          endYmd: visibleEndYmd,
          prevStart: prev4Start,
          prevEnd: prev4End,
          cmpLabel: 'vs prior 4w',
        };
      }
      if (timeframe === 'months') {
        const yr = anchorDate.getFullYear();
        const mo = anchorDate.getMonth();
        const daysInMo = new Date(yr, mo + 1, 0).getDate();
        const prevMoDays = new Date(yr, mo, 0).getDate();
        return {
          startYmd: visibleStartYmd,
          endYmd: visibleEndYmd,
          prevStart: formatLocalYMD(new Date(yr, mo - 1, 1)),
          prevEnd: formatLocalYMD(new Date(yr, mo - 1, prevMoDays)),
          cmpLabel: 'vs last mo',
        };
      }
      const curYr = anchorDate.getFullYear();
      return {
        startYmd: visibleStartYmd,
        endYmd: visibleEndYmd,
        prevStart: `${curYr - 1}-01-01`,
        prevEnd: `${curYr - 1}-12-31`,
        cmpLabel: `vs ${curYr - 1}`,
      };
    })();

    const curEval = evaluateActivityInRange({
      entries,
      activity: act,
      habits,
      startYmd: curBounds.startYmd,
      endYmd: curBounds.endYmd,
      visibility,
      timeframe,
    });

    const cmpCurBounds =
      timeframe === 'months'
        ? {
            s: formatLocalYMD(new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1)),
            e: formatLocalYMD(
              new Date(
                anchorDate.getFullYear(),
                anchorDate.getMonth(),
                new Date(anchorDate.getFullYear(), anchorDate.getMonth() + 1, 0).getDate()
              )
            ),
          }
        : timeframe === 'years'
        ? {
            s: `${anchorDate.getFullYear()}-01-01`,
            e: `${anchorDate.getFullYear()}-12-31`,
          }
        : timeframe === 'weeks'
        ? { s: shiftLocalYmd(visibleEndYmd, -27), e: visibleEndYmd }
        : { s: curBounds.startYmd, e: curBounds.endYmd };

    const cmpCurEval = evaluateActivityInRange({
      entries,
      activity: act,
      habits,
      startYmd: cmpCurBounds.s,
      endYmd: cmpCurBounds.e,
      visibility,
      timeframe,
    });
    const prevEval = evaluateActivityInRange({
      entries,
      activity: act,
      habits,
      startYmd: curBounds.prevStart,
      endYmd: curBounds.prevEnd,
      visibility,
      timeframe,
    });

    const cardDelta = computeDelta(cmpCurEval.value, prevEval.value);

    return {
      activity: act,
      currentMinutes: curEval.minutes,
      previousMinutes: prevEval.minutes,
      targetMinutes: actKind === 'duration' ? curEval.targetValue : 0,
      pct: curEval.pct,
      diffMinutes: cardDelta.diffMinutes,
      pctChange: cardDelta.pctChange,
      direction: cardDelta.direction,
      daysHit: actKind === 'tick' ? curEval.value : curEval.completedDays,
      totalDays: actKind === 'tick' ? curEval.targetValue : curEval.totalDays,
      metricKind: curEval.metricKind,
      currentValue: curEval.value,
      previousValue: prevEval.value,
      targetValue: curEval.targetValue,
      formattedCurrent: curEval.formattedValue,
      formattedTarget: curEval.formattedTarget,
      eventCount: curEval.eventCount,
      comparisonStatus: cardDelta.status,
      comparisonLabel: curBounds.cmpLabel,
      ...(actKind === 'subhabits'
        ? {
            subHabitDone: curEval.subHabitDone,
            subHabitTotal: curEval.subHabitTotal,
          }
        : {}),
    };
  });

  // Mixed Activities Breakdown (for All Activities view — never sums incompatible units)
  const mixedActivities: MixedActivityBreakdownItem[] = activityCards
    .filter((c) => c.currentValue > 0 || c.eventCount > 0 || c.currentMinutes > 0)
    .map((c) => ({
      activity: c.activity,
      metricKind: c.metricKind,
      formattedValue: c.formattedCurrent,
      formattedTarget: c.formattedTarget,
      pct: c.pct,
      eventCount: c.eventCount,
      completedDays: c.daysHit,
    }));

  // Compute Multi-Activity Matrix Grid across all tracking modes
  const buildMatrix = (): ActivityMatrixData => {
    const toIntensity = (val: number, targetVal: number): { pct: number; intensity: 0 | 1 | 2 | 3 | 4 } => {
      if (val <= 0) return { pct: 0, intensity: 0 };
      const effectiveTarget = targetVal > 0 ? targetVal : val;
      const pct = Math.min(100, Math.round((val / Math.max(1, effectiveTarget)) * 100));
      if (pct >= 85) return { pct, intensity: 4 };
      if (pct >= 50) return { pct, intensity: 3 };
      if (pct >= 20) return { pct, intensity: 2 };
      return { pct, intensity: 1 };
    };

    const anchorYr = anchorDate.getFullYear();
    const anchorMo = anchorDate.getMonth();
    const anchorDay = anchorDate.getDate();

    let columns: ActivityMatrixColumn[] = [];
    let getCellEval: (
      act: ActivityMeta,
      colKey: string
    ) => {
      minutes: number;
      value: number;
      target: number;
      formattedValue: string;
      eventCount: number;
    };
    let scopeLabel = 'Month';
    let matrixPeriodCmp: ActivityMatrixData['periodComparison'] = {
      label: targetFrequency === 'weekly' ? 'last week' : 'yesterday',
      pctChange: yesterdayComparison.pctChange,
      direction: yesterdayComparison.direction,
      status: yesterdayComparison.comparisonStatus || 'insufficient',
    };

    if (timeframe === 'hours') {
      scopeLabel = 'Today (24h)';
      const currentHour = selectedDate === todayYmd ? new Date(nowMs).getHours() : -1;
      columns = Array.from({ length: 24 }).map((_, h) => ({
        key: String(h),
        label: h.toString().padStart(2, '0'),
        subLabel: `${h.toString().padStart(2, '0')}:00`,
        isCurrent: h === currentHour,
      }));
      getCellEval = (act, colKey) => {
        const h = parseInt(colKey, 10);
        const slotStartMs = new Date(anchorYr, anchorMo, anchorDay, h, 0, 0, 0).getTime();
        const slotEndMs = slotStartMs + 3600 * 1000;
        const kind = act.metricKind || 'duration';
        const matchedActHabit = act.id.startsWith('habit:')
          ? habits.find((hb) => hb.id === act.id.slice(6))
          : undefined;
        let mins = 0;
        let counterAmt = 0;
        let slotEvents = 0;
        const slotEntries: TimeEntry[] = [];

        entries.forEach((e) => {
          if (!entryMatchesActivity(e, act.id, habits, visibility)) return;
          const isNonTimed = isNonTimedHabitEntry(e, habits);
          const dur = getEntryDurationMins(e, habits);
          if (dur > 0 && !isNonTimed) {
            const entryYmd = getEntryAssignedDate(e);
            if (entryYmd && entryYmd !== selectedDate && (e.assignedDate || e.type !== 'sleep')) return;
            const startMs = new Date(e.startTime).getTime();
            if (isNaN(startMs)) return;
            const endMs = e.endTime ? new Date(e.endTime).getTime() : startMs + dur * 60000;
            const overlapMs = Math.max(0, Math.min(endMs, slotEndMs) - Math.max(startMs, slotStartMs));
            if (overlapMs > 0) {
              mins += Math.round(overlapMs / 60000);
              slotEvents += 1;
              slotEntries.push(e);
            }
          } else {
            const p = resolveHourPlacementYmdAndHour(e, selectedDate);
            if (p.onSelectedDay && p.hour === h) {
              slotEvents += 1;
              slotEntries.push(e);
              if (getEntryTrackingMode(e, habits) === 'counter') {
                counterAmt += getEntryCounterAmount(e);
              }
            }
          }
        });

        if (kind === 'counter') {
          const u = matchedActHabit?.unitLabel || act.unitLabel || 'units';
          const target = Math.max(1, act.dailyTargetCount || 1);
          return {
            minutes: 0,
            value: counterAmt,
            target,
            formattedValue: `${counterAmt.toLocaleString('en-US')} ${u}`,
            eventCount: slotEvents,
          };
        }
        if (kind === 'tick') {
          return {
            minutes: 0,
            value: slotEvents,
            target: 1,
            formattedValue: slotEvents > 0 ? `${slotEvents} check-off${slotEvents === 1 ? '' : 's'}` : '0',
            eventCount: slotEvents,
          };
        }
        if (kind === 'subhabits' && matchedActHabit) {
          const subStats = computeSubHabitRangeStats(slotEntries, matchedActHabit, selectedDate, selectedDate);
          return {
            minutes: 0,
            value: subStats.pct,
            target: 100,
            formattedValue:
              subStats.totalSteps > 0
                ? `${subStats.doneSteps}/${subStats.totalSteps} (${subStats.pct}%)`
                : `${subStats.doneSteps} steps`,
            eventCount: slotEvents,
          };
        }

        const cappedMins = Math.min(60, mins);
        if (cappedMins === 0 && slotEvents > 0) {
          return {
            minutes: 0,
            value: slotEvents,
            target: 1,
            formattedValue: `${slotEvents} ${slotEvents === 1 ? 'log' : 'logs'}`,
            eventCount: slotEvents,
          };
        }
        return {
          minutes: cappedMins,
          value: cappedMins,
          target: Math.min(60, act.dailyTargetMinutes),
          formattedValue: formatMinutesHm(cappedMins),
          eventCount: slotEvents,
        };
      };
    } else if (timeframe === 'week') {
      scopeLabel = 'This Week';
      const dow = anchorDate.getDay();
      const diffToMon = dow === 0 ? -6 : 1 - dow;
      const mon = new Date(anchorYr, anchorMo, anchorDay + diffToMon);
      columns = Array.from({ length: 7 }).map((_, idx) => {
        const d = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + idx);
        const ymd = formatLocalYMD(d);
        return {
          key: ymd,
          label: d.toLocaleDateString('en-US', { weekday: 'short' }),
          subLabel: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          isCurrent: ymd === selectedDate,
        };
      });
      getCellEval = (act, colKey) => {
        const ev = evaluateActivityInRange({
          entries,
          activity: act,
          habits,
          startYmd: colKey,
          endYmd: colKey,
          visibility,
          timeframe: 'week',
        });
        return {
          minutes: ev.minutes,
          value: ev.value,
          target: ev.targetValue,
          formattedValue: ev.formattedValue,
          eventCount: ev.eventCount,
        };
      };

      matrixPeriodCmp = {
        label: 'last week',
        pctChange: periodComparison.pctChange,
        direction: periodComparison.direction,
        status: periodComparison.comparisonStatus || 'insufficient',
      };
    } else if (timeframe === 'weeks') {
      scopeLabel = 'Last 8 Weeks';
      const dow = anchorDate.getDay();
      const diffToMon = dow === 0 ? -6 : 1 - dow;
      const anchorMon = new Date(anchorYr, anchorMo, anchorDay + diffToMon);
      columns = Array.from({ length: 8 }).map((_, idx) => {
        const weeksBack = 7 - idx;
        const wStart = new Date(anchorMon.getFullYear(), anchorMon.getMonth(), anchorMon.getDate() - weeksBack * 7);
        const wEnd = new Date(wStart.getFullYear(), wStart.getMonth(), wStart.getDate() + 6);
        const sYmd = formatLocalYMD(wStart);
        const eYmd = formatLocalYMD(wEnd);
        return {
          key: `${sYmd}|${eYmd}`,
          label: weeksBack === 0 ? 'Now' : `-${weeksBack}w`,
          subLabel: `${wStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${wEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`,
          isCurrent: weeksBack === 0,
        };
      });
      getCellEval = (act, colKey) => {
        const [sYmd, eYmd] = colKey.split('|');
        const ev = evaluateActivityInRange({
          entries,
          activity: act,
          habits,
          startYmd: sYmd,
          endYmd: eYmd,
          visibility,
          timeframe: 'weeks',
        });
        return {
          minutes: ev.minutes,
          value: ev.value,
          target: ev.targetValue,
          formattedValue: ev.formattedValue,
          eventCount: ev.eventCount,
        };
      };
      matrixPeriodCmp = {
        label: 'prior 4 wks',
        pctChange: periodComparison.pctChange,
        direction: periodComparison.direction,
        status: periodComparison.comparisonStatus || 'insufficient',
      };
    } else if (timeframe === 'months') {
      scopeLabel = anchorDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
      const daysInMonth = new Date(anchorYr, anchorMo + 1, 0).getDate();
      columns = Array.from({ length: daysInMonth }).map((_, idx) => {
        const dayNum = idx + 1;
        const d = new Date(anchorYr, anchorMo, dayNum);
        const ymd = formatLocalYMD(d);
        return {
          key: ymd,
          label: String(dayNum),
          subLabel: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          isCurrent: ymd === selectedDate,
        };
      });
      getCellEval = (act, colKey) => {
        const ev = evaluateActivityInRange({
          entries,
          activity: act,
          habits,
          startYmd: colKey,
          endYmd: colKey,
          visibility,
          timeframe: 'months',
        });
        return {
          minutes: ev.minutes,
          value: ev.value,
          target: ev.targetValue,
          formattedValue: ev.formattedValue,
          eventCount: ev.eventCount,
        };
      };
      matrixPeriodCmp = {
        label: 'last month',
        pctChange: periodComparison.pctChange,
        direction: periodComparison.direction,
        status: periodComparison.comparisonStatus || 'insufficient',
      };
    } else {
      scopeLabel = `Year ${anchorYr}`;
      columns = Array.from({ length: 12 }).map((_, moIdx) => {
        const d = new Date(anchorYr, moIdx, 1);
        const daysInMo = new Date(anchorYr, moIdx + 1, 0).getDate();
        const sYmd = formatLocalYMD(new Date(anchorYr, moIdx, 1));
        const eYmd = formatLocalYMD(new Date(anchorYr, moIdx, daysInMo));
        return {
          key: `${sYmd}|${eYmd}`,
          label: d.toLocaleDateString('en-US', { month: 'short' }),
          subLabel: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
          isCurrent: moIdx === anchorMo,
        };
      });
      getCellEval = (act, colKey) => {
        const [sYmd, eYmd] = colKey.split('|');
        const ev = evaluateActivityInRange({
          entries,
          activity: act,
          habits,
          startYmd: sYmd,
          endYmd: eYmd,
          visibility,
          timeframe: 'years',
        });
        return {
          minutes: ev.minutes,
          value: ev.value,
          target: ev.targetValue,
          formattedValue: ev.formattedValue,
          eventCount: ev.eventCount,
        };
      };
      matrixPeriodCmp = {
        label: `year ${anchorYr - 1}`,
        pctChange: periodComparison.pctChange,
        direction: periodComparison.direction,
        status: periodComparison.comparisonStatus || 'insufficient',
      };
    }

    // Matrix scope bounds for total row evaluation without double-counting subhabits or weekly ticks across day columns
    const matrixBounds = (() => {
      if (timeframe === 'hours') return { s: selectedDate, e: selectedDate };
      if (timeframe === 'week') {
        const wk = getHabitPeriodBounds(selectedDate, 'weekly');
        return { s: wk.startYmd, e: wk.endYmd };
      }
      if (timeframe === 'weeks') return { s: visibleStartYmd, e: visibleEndYmd };
      if (timeframe === 'months') {
        const daysInMo = new Date(anchorYr, anchorMo + 1, 0).getDate();
        return {
          s: formatLocalYMD(new Date(anchorYr, anchorMo, 1)),
          e: formatLocalYMD(new Date(anchorYr, anchorMo, daysInMo)),
        };
      }
      return { s: `${anchorYr}-01-01`, e: `${anchorYr}-12-31` };
    })();

    const rows: ActivityMatrixRow[] = individualActivities.map((act) => {
      let totalMinutes = 0;
      let totalEvents = 0;
      let activeColumns = 0;
      const cells: ActivityMatrixCell[] = columns.map((col) => {
        const cellEval = getCellEval(act, col.key);
        totalMinutes += cellEval.minutes;
        totalEvents += cellEval.eventCount;
        if (cellEval.value > 0 || cellEval.eventCount > 0) activeColumns += 1;
        const { pct, intensity } = toIntensity(cellEval.value, cellEval.target);
        return {
          key: col.key,
          minutes: cellEval.minutes,
          value: cellEval.value,
          targetValue: cellEval.target,
          formattedValue: cellEval.formattedValue,
          eventCount: cellEval.eventCount,
          pct,
          intensity,
        };
      });

      const rowEval = evaluateActivityInRange({
        entries,
        activity: act,
        habits,
        startYmd: matrixBounds.s,
        endYmd: matrixBounds.e,
        visibility,
        timeframe,
      });

      const actKind = rowEval.metricKind;
      const totalFormatted =
        actKind === 'duration'
          ? formatMinutesHm(totalMinutes)
          : actKind === 'counter'
          ? `${Math.round(rowEval.value).toLocaleString('en-US')} ${act.unitLabel || 'units'}`
          : actKind === 'tick'
          ? `${rowEval.value}/${rowEval.targetValue}${act.targetFrequency === 'weekly' && timeframe !== 'week' && timeframe !== 'hours' ? 'w' : 'd'}`
          : actKind === 'subhabits'
          ? `${rowEval.subHabitPct}%`
          : `${rowEval.eventCount} logs`;

      return {
        activity: act,
        cells,
        totalMinutes,
        totalValue: rowEval.value,
        totalFormatted,
        metricKind: actKind,
        activeColumns,
        totalEvents,
      };
    });

    return { columns, rows, scopeLabel, periodComparison: matrixPeriodCmp };
  };

  const activityMatrix = buildMatrix();

  return {
    activity,
    metricKind: declaredMetricKind,
    effectiveMetricKind,
    targetFrequency,
    unitLabel,
    buckets,
    totalMinutes,
    totalHours,
    totalValue,
    targetValue,
    totalLabel,
    targetLabel,
    totalEvents: totalEventsRaw,
    nonTimedEvents: nonTimedEventsRaw,
    completedDays,
    totalTargetDays,
    subHabitDone,
    subHabitTotal,
    subHabitPct,
    averageMinutesPerActive,
    averageHoursPerBucket,
    averageValuePerActive,
    peakBucket,
    targetHitCount,
    maxBucketMinutes,
    maxBucketValue,
    yesterdayComparison,
    periodComparison,
    activityCards,
    activityMatrix,
    mixedActivities,
  };
}
