import { formatLocalYMD } from '../components/DateNavigator';
import { CustomHabit, TimeEntry } from '../types/tracker';
import { entryMatchesHabit, getEffectiveEntryDurationMinutes } from './habitMatching';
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

export interface ActivityMeta {
  id: ActivityFilterId;
  label: string;
  shortLabel: string;
  colorHex: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  dailyTargetMinutes: number;
}

export interface ProgressBucket {
  key: string;
  label: string;
  subLabel: string;
  minutes: number;
  hours: number;
  targetMinutes: number;
  pctOfTarget: number;
  isCurrent?: boolean;
  vsPrevDiffMins: number | null;
  vsPrevPct: number | null;
  vsPrevDirection: 'up' | 'down' | 'flat' | null;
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
  pct: number;
  intensity: 0 | 1 | 2 | 3 | 4;
}

export interface ActivityMatrixRow {
  activity: ActivityMeta;
  cells: ActivityMatrixCell[];
  totalMinutes: number;
  activeColumns: number;
}

export interface ActivityMatrixData {
  columns: ActivityMatrixColumn[];
  rows: ActivityMatrixRow[];
  scopeLabel: string;
  periodComparison: {
    label: string;
    pctChange: number | null;
    direction: 'up' | 'down' | 'flat';
  };
}

export interface ProgressSeriesResult {
  activity: ActivityMeta;
  buckets: ProgressBucket[];
  totalMinutes: number;
  totalHours: number;
  averageMinutesPerActive: number;
  averageHoursPerBucket: number;
  peakBucket: ProgressBucket | null;
  targetHitCount: number;
  maxBucketMinutes: number;
  yesterdayComparison: YesterdayComparison;
  activityCards: ActivityGrowthCardData[];
  activityMatrix: ActivityMatrixData;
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
    });
  }

  const habitItems: ActivityMeta[] = showHabits
    ? habits.map((habit) => {
        const c = HABIT_COLORS[habit.colorTheme] || HABIT_COLORS.purple;
        const mode = habit.trackingMode || 'timed';
        const rawTargetMinutes = Math.max(15, habit.dailyTargetMinutes || 60);
        const normalizedDailyTarget =
          mode === 'timed'
            ? habit.targetFrequency === 'weekly'
              ? Math.max(15, Math.round(rawTargetMinutes / 7))
              : rawTargetMinutes
            : 0;
        return {
          id: `habit:${habit.id}`,
          label: habit.name,
          shortLabel: habit.name.split(' ')[0],
          colorHex: c.hex,
          bgClass: c.bgClass,
          textClass: c.textClass,
          borderClass: c.borderClass,
          dailyTargetMinutes: normalizedDailyTarget,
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

  // Pair legacy day_boundary start -> stop entries so historical Active Desk sessions appear too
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

  // Inject currently running live Active Desk session so today's Desk hours graph live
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
  // Keep 'desk' separate from 'all' so sitting at desk doesn't double-count Study/Habits/Break hours.
  // Also exclude 'break' from 'all' when Break Bank is disabled.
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

function parseLocalYMD(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

function createEmptyBreakdown() {
  return { study: 0, sleep: 0, break: 0, habit: 0, life: 0 };
}

function computeDelta(
  currentMins: number,
  previousMins: number,
  _fallbackTargetMins: number
): {
  diffMinutes: number;
  pctChange: number | null;
  direction: 'up' | 'down' | 'flat';
} {
  const diffMinutes = Math.round(currentMins - previousMins);
  if (diffMinutes === 0) {
    return { diffMinutes: 0, pctChange: 0, direction: 'flat' };
  }
  if (previousMins <= 0) {
    return {
      diffMinutes,
      pctChange: null,
      direction: diffMinutes > 0 ? 'up' : 'down',
    };
  }
  const pctChange = Math.round((diffMinutes / previousMins) * 100);
  return {
    diffMinutes,
    pctChange,
    direction: diffMinutes > 0 ? 'up' : 'down',
  };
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

    // If session starts before cutoff, include elapsed overlap up to cutoff proportionally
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

  const delta = computeDelta(currentMinutes, baselineMinutes, 60);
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

  const filtered = entries.filter((e) => entryMatchesActivity(e, activityFilter, habits, visibility));
  const anchorDate = parseLocalYMD(selectedDate);
  const yesterdayDate = new Date(
    anchorDate.getFullYear(),
    anchorDate.getMonth(),
    anchorDate.getDate() - 1
  );
  const yesterdayYmd = formatLocalYMD(yesterdayDate);
  const todayYmd = formatLocalYMD(new Date(nowMs));

  let rawBuckets: Omit<ProgressBucket, 'vsPrevDiffMins' | 'vsPrevPct' | 'vsPrevDirection'>[] = [];

  if (timeframe === 'hours') {
    const [y, m, d] = selectedDate.split('-').map(Number);
    const currentHour = selectedDate === todayYmd ? new Date(nowMs).getHours() : -1;

    rawBuckets = Array.from({ length: 24 }).map((_, h) => {
      const slotStartMs = new Date(y, m - 1, d, h, 0, 0, 0).getTime();
      const slotEndMs = slotStartMs + 3600 * 1000;
      const breakdown = createEmptyBreakdown();
      const slotEntries: TimeEntry[] = [];
      let totalMins = 0;

      filtered.forEach((entry) => {
        const entryYmd = getEntryAssignedDate(entry);
        // Strictly respect explicit assignedDate so post-midnight spillover doesn't leak onto next day's bars
        if (entryYmd && entryYmd !== selectedDate && (entry.assignedDate || entry.type !== 'sleep')) {
          return;
        }
        const startMs = new Date(entry.startTime).getTime();
        if (isNaN(startMs)) return;
        const dur = getEntryDurationMins(entry, habits);
        if (dur <= 0) return;
        const endMs = entry.endTime ? new Date(entry.endTime).getTime() : startMs + dur * 60000;
        const overlapMs = Math.max(0, Math.min(endMs, slotEndMs) - Math.max(startMs, slotStartMs));
        if (overlapMs > 0) {
          const overlapMins = Math.round(overlapMs / 60000);
          if (overlapMins <= 0) return;
          totalMins += overlapMins;
          breakdown[classifyBreakdownKey(entry)] += overlapMins;
          slotEntries.push(entry);
        }
      });

      const capped = Math.min(60, totalMins);
      return {
        key: `h_${h}`,
        label: `${h.toString().padStart(2, '0')}`,
        subLabel: `${h.toString().padStart(2, '0')}:00 – ${((h + 1) % 24).toString().padStart(2, '0')}:00`,
        minutes: capped,
        hours: Math.round((capped / 60) * 10) / 10,
        targetMinutes: 60,
        pctOfTarget: Math.min(100, Math.round((capped / 60) * 100)),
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

    rawBuckets = Array.from({ length: 7 }).map((_, idx) => {
      const dayDate = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + idx);
      const ymd = formatLocalYMD(dayDate);
      const dayEntries = filtered.filter((e) => isEntryOnLocalDate(e, ymd));
      const breakdown = createEmptyBreakdown();
      let mins = 0;

      dayEntries.forEach((e) => {
        const d = getEntryDurationMins(e, habits);
        mins += d;
        breakdown[classifyBreakdownKey(e)] += d;
      });

      return {
        key: ymd,
        label: dayDate.toLocaleDateString('en-US', { weekday: 'short' }),
        subLabel: dayDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        minutes: mins,
        hours: Math.round((mins / 60) * 10) / 10,
        targetMinutes: activity.dailyTargetMinutes,
        pctOfTarget:
          activity.dailyTargetMinutes > 0
            ? Math.min(100, Math.round((mins / activity.dailyTargetMinutes) * 100))
            : 0,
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
    const weekTarget = activity.dailyTargetMinutes * 7;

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

      filtered.forEach((e) => {
        const eYmd = getEntryAssignedDate(e);
        if (!eYmd) return;
        if (eYmd >= startYmd && eYmd <= endYmd) {
          const d = getEntryDurationMins(e, habits);
          mins += d;
          breakdown[classifyBreakdownKey(e)] += d;
          weekEntries.push(e);
        }
      });

      const rangeText = `${wStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${wEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
      return {
        key: startYmd,
        label: weeksBack === 0 ? 'This Wk' : `-${weeksBack}w`,
        subLabel: rangeText,
        minutes: mins,
        hours: Math.round((mins / 60) * 10) / 10,
        targetMinutes: weekTarget,
        pctOfTarget:
          weekTarget > 0 ? Math.min(100, Math.round((mins / weekTarget) * 100)) : 0,
        isCurrent: weeksBack === 0,
        breakdown,
        entries: weekEntries,
      };
    });
  } else if (timeframe === 'months') {
    const anchorYear = anchorDate.getFullYear();
    const anchorMonth = anchorDate.getMonth();

    rawBuckets = Array.from({ length: 12 }).map((_, idx) => {
      const monthsBack = 11 - idx;
      const mDate = new Date(anchorYear, anchorMonth - monthsBack, 1);
      const yr = mDate.getFullYear();
      const mo = mDate.getMonth();
      const daysInMonth = new Date(yr, mo + 1, 0).getDate();
      const monthTarget = activity.dailyTargetMinutes * daysInMonth;

      const breakdown = createEmptyBreakdown();
      const monthEntries: TimeEntry[] = [];
      let mins = 0;

      filtered.forEach((e) => {
        const eYmd = getEntryAssignedDate(e);
        if (!eYmd) return;
        const [eYr, eMo] = eYmd.split('-').map(Number);
        if (eYr === yr && eMo - 1 === mo) {
          const d = getEntryDurationMins(e, habits);
          mins += d;
          breakdown[classifyBreakdownKey(e)] += d;
          monthEntries.push(e);
        }
      });

      return {
        key: `${yr}-${mo + 1}`,
        label: mDate.toLocaleDateString('en-US', { month: 'short' }),
        subLabel: mDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
        minutes: mins,
        hours: Math.round((mins / 60) * 10) / 10,
        targetMinutes: monthTarget,
        pctOfTarget:
          monthTarget > 0 ? Math.min(100, Math.round((mins / monthTarget) * 100)) : 0,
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
    const yearTarget = activity.dailyTargetMinutes * 365;

    rawBuckets = Array.from({ length: yearsCount }).map((_, idx) => {
      const yr = startYear + idx;
      const breakdown = createEmptyBreakdown();
      const yearEntries: TimeEntry[] = [];
      let mins = 0;

      filtered.forEach((e) => {
        const eYmd = getEntryAssignedDate(e);
        if (!eYmd) return;
        const eYr = Number(eYmd.slice(0, 4));
        if (eYr === yr) {
          const d = getEntryDurationMins(e, habits);
          mins += d;
          breakdown[classifyBreakdownKey(e)] += d;
          yearEntries.push(e);
        }
      });

      return {
        key: String(yr),
        label: String(yr),
        subLabel: `Full Year ${yr}`,
        minutes: mins,
        hours: Math.round((mins / 60) * 10) / 10,
        targetMinutes: yearTarget,
        pctOfTarget:
          yearTarget > 0 ? Math.min(100, Math.round((mins / yearTarget) * 100)) : 0,
        isCurrent: yr === currentYear,
        breakdown,
        entries: yearEntries,
      };
    });
  }

  // Enrich each bucket with growth/degrowth delta compared to previous bucket
  const buckets: ProgressBucket[] = rawBuckets.map((b, idx) => {
    if (idx === 0) {
      return {
        ...b,
        vsPrevDiffMins: null,
        vsPrevPct: null,
        vsPrevDirection: null,
      };
    }
    const prev = rawBuckets[idx - 1];
    const delta = computeDelta(b.minutes, prev.minutes, b.targetMinutes);
    return {
      ...b,
      vsPrevDiffMins: delta.diffMinutes,
      vsPrevPct: delta.pctChange,
      vsPrevDirection: delta.direction,
    };
  });

  // Compute selectedDate vs Yesterday comparison (clip yesterday to same time-of-day when viewing today)
  const isViewingToday = selectedDate === todayYmd;
  const selectedDayMins = sumMinutesForRange(entries, activityFilter, habits, selectedDate, selectedDate, visibility);
  const yesterdayDayMins = isViewingToday
    ? sumMinutesForDateUpToTimeOfDay(
        entries,
        activityFilter,
        habits,
        yesterdayYmd,
        Math.max(0, nowMs - parseLocalYMD(todayYmd).getTime()),
        visibility
      )
    : sumMinutesForRange(entries, activityFilter, habits, yesterdayYmd, yesterdayYmd, visibility);

  const yDelta =
    selectedDayMins === 0
      ? {
          diffMinutes: Math.round(selectedDayMins - yesterdayDayMins),
          pctChange: null,
          direction: 'flat' as const,
        }
      : computeDelta(selectedDayMins, yesterdayDayMins, activity.dailyTargetMinutes);
  const yesterdayComparison: YesterdayComparison = {
    currentMinutes: selectedDayMins,
    previousMinutes: yesterdayDayMins,
    diffMinutes: yDelta.diffMinutes,
    pctChange: yDelta.pctChange,
    direction: yDelta.direction,
    comparisonLabel: isViewingToday ? 'vs Yesterday (by now)' : 'vs Yesterday',
  };

  // Compute individual Activity Growth Cards (all activities except 'all')
  // Shows selected timeframe's consistency OR selectedDate vs Yesterday!
  const individualActivities = activityOptions.filter((a) => a.id !== 'all');
  const activityCards: ActivityGrowthCardData[] = individualActivities.map((act) => {
    const todayActMins = sumMinutesForRange(entries, act.id, habits, selectedDate, selectedDate, visibility);
    const yesterdayActMins = sumMinutesForRange(entries, act.id, habits, yesterdayYmd, yesterdayYmd, visibility);
    const actDelta = computeDelta(todayActMins, yesterdayActMins, act.dailyTargetMinutes);

    // Count active days across last 30 days (up to selectedDate) for rich "X / 30 days" feel
    const windowDays = timeframe === 'week' ? 7 : 30;
    let daysHit = 0;
    let totalRangeMins = 0;
    for (let i = 0; i < windowDays; i++) {
      const d = new Date(
        anchorDate.getFullYear(),
        anchorDate.getMonth(),
        anchorDate.getDate() - i
      );
      const ymd = formatLocalYMD(d);
      const dayM = sumMinutesForRange(entries, act.id, habits, ymd, ymd, visibility);
      totalRangeMins += dayM;
      if (act.dailyTargetMinutes > 0 && dayM >= Math.min(30, act.dailyTargetMinutes * 0.5)) {
        daysHit++;
      }
    }

    // Percentage reflects today's target progress if logged today, else 30-day/week consistency %
    const periodTargetMins =
      timeframe === 'hours'
        ? act.dailyTargetMinutes
        : timeframe === 'week'
        ? act.dailyTargetMinutes * 7
        : timeframe === 'weeks'
        ? act.dailyTargetMinutes * 56
        : timeframe === 'months'
        ? act.dailyTargetMinutes * 30
        : act.dailyTargetMinutes * 365;

    const currentForView =
      timeframe === 'hours'
        ? todayActMins
        : timeframe === 'week'
        ? totalRangeMins
        : sumMinutesForRange(
            entries,
            act.id,
            habits,
            buckets[0]?.key && buckets[0].key.length === 10 ? buckets[0].key : yesterdayYmd,
            selectedDate,
            visibility
          ) || todayActMins;

    const pct =
      act.dailyTargetMinutes <= 0
        ? 0
        : timeframe === 'hours'
        ? Math.min(100, Math.round((todayActMins / Math.max(1, act.dailyTargetMinutes)) * 100))
        : Math.min(100, Math.round((daysHit / windowDays) * 100));

    return {
      activity: act,
      currentMinutes: timeframe === 'hours' ? todayActMins : Math.max(todayActMins, currentForView),
      previousMinutes: yesterdayActMins,
      targetMinutes: timeframe === 'hours' ? act.dailyTargetMinutes : periodTargetMins,
      pct,
      diffMinutes: actDelta.diffMinutes,
      pctChange: actDelta.pctChange,
      direction: actDelta.direction,
      daysHit,
      totalDays: windowDays,
    };
  });

  const totalMinutes = buckets.reduce((sum, b) => sum + b.minutes, 0);
  const totalHours = Math.round((totalMinutes / 60) * 10) / 10;
  const activeBuckets = buckets.filter((b) => b.minutes > 0);
  const averageMinutesPerActive =
    activeBuckets.length > 0 ? Math.round(totalMinutes / activeBuckets.length) : 0;
  const averageHoursPerBucket =
    buckets.length > 0 ? Math.round((totalMinutes / 60 / buckets.length) * 10) / 10 : 0;

  let peakBucket: ProgressBucket | null = null;
  let maxBucketMinutes = 0;
  let targetHitCount = 0;

  buckets.forEach((b) => {
    if (b.minutes > maxBucketMinutes) {
      maxBucketMinutes = b.minutes;
      peakBucket = b;
    }
    if (b.targetMinutes > 0 && b.minutes >= b.targetMinutes * 0.85 && b.minutes > 0) {
      targetHitCount++;
    }
  });

  // Compute multi-activity Matrix Grid (dynamically uses software colors & local user habits)
  const buildMatrix = (): ActivityMatrixData => {
    const toIntensity = (mins: number, targetMins: number): { pct: number; intensity: 0 | 1 | 2 | 3 | 4 } => {
      if (mins <= 0 || targetMins <= 0) return { pct: 0, intensity: 0 };
      const pct = Math.min(100, Math.round((mins / Math.max(1, targetMins)) * 100));
      if (pct >= 85) return { pct, intensity: 4 };
      if (pct >= 50) return { pct, intensity: 3 };
      if (pct >= 20) return { pct, intensity: 2 };
      return { pct, intensity: 1 };
    };

    const anchorYr = anchorDate.getFullYear();
    const anchorMo = anchorDate.getMonth();
    const anchorDay = anchorDate.getDate();

    let columns: ActivityMatrixColumn[] = [];
    let getCellMinutes: (act: ActivityMeta, colKey: string) => { mins: number; target: number };
    let scopeLabel = 'Month';
    let periodComparison: ActivityMatrixData['periodComparison'] = {
      label: 'yesterday',
      pctChange: yesterdayComparison.pctChange,
      direction: yesterdayComparison.direction,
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
      getCellMinutes = (act, colKey) => {
        const h = parseInt(colKey, 10);
        const slotStartMs = new Date(anchorYr, anchorMo, anchorDay, h, 0, 0, 0).getTime();
        const slotEndMs = slotStartMs + 3600 * 1000;
        let mins = 0;
        entries.forEach((e) => {
          if (!entryMatchesActivity(e, act.id, habits, visibility)) return;
          const entryYmd = getEntryAssignedDate(e);
          if (entryYmd && entryYmd !== selectedDate && (e.assignedDate || e.type !== 'sleep')) return;
          const startMs = new Date(e.startTime).getTime();
          if (isNaN(startMs)) return;
          const dur = getEntryDurationMins(e, habits);
          if (dur <= 0) return;
          const endMs = e.endTime ? new Date(e.endTime).getTime() : startMs + dur * 60000;
          const overlapMs = Math.max(0, Math.min(endMs, slotEndMs) - Math.max(startMs, slotStartMs));
          if (overlapMs > 0) mins += Math.round(overlapMs / 60000);
        });
        return { mins: Math.min(60, mins), target: Math.min(60, act.dailyTargetMinutes) };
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
      getCellMinutes = (act, colKey) => ({
        mins: sumMinutesForRange(entries, act.id, habits, colKey, colKey, visibility),
        target: act.dailyTargetMinutes,
      });

      const prevMon = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() - 7);
      const prevSun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() - 1);
      const curStart = columns[0].key;
      const curEnd = columns[columns.length - 1].key;
      const curTotal = sumMinutesForRange(entries, activityFilter, habits, curStart, curEnd, visibility);
      const prevTotal = sumMinutesForRange(
        entries,
        activityFilter,
        habits,
        formatLocalYMD(prevMon),
        formatLocalYMD(prevSun),
        visibility
      );
      const cmp = computeDelta(curTotal, prevTotal, activity.dailyTargetMinutes * 7);
      periodComparison = { label: 'last week', pctChange: cmp.pctChange, direction: cmp.direction };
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
      getCellMinutes = (act, colKey) => {
        const [sYmd, eYmd] = colKey.split('|');
        return {
          mins: sumMinutesForRange(entries, act.id, habits, sYmd, eYmd, visibility),
          target: act.dailyTargetMinutes * 7,
        };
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
      getCellMinutes = (act, colKey) => ({
        mins: sumMinutesForRange(entries, act.id, habits, colKey, colKey, visibility),
        target: act.dailyTargetMinutes,
      });

      const curMonthStart = formatLocalYMD(new Date(anchorYr, anchorMo, 1));
      const curMonthEnd = formatLocalYMD(new Date(anchorYr, anchorMo, daysInMonth));
      const prevMonthDays = new Date(anchorYr, anchorMo, 0).getDate();
      const prevMonthStart = formatLocalYMD(new Date(anchorYr, anchorMo - 1, 1));
      const prevMonthEnd = formatLocalYMD(new Date(anchorYr, anchorMo - 1, prevMonthDays));
      const curTotal = sumMinutesForRange(entries, activityFilter, habits, curMonthStart, curMonthEnd, visibility);
      const prevTotal = sumMinutesForRange(entries, activityFilter, habits, prevMonthStart, prevMonthEnd, visibility);
      const cmp = computeDelta(curTotal, prevTotal, activity.dailyTargetMinutes * 15);
      periodComparison = { label: 'last month', pctChange: cmp.pctChange, direction: cmp.direction };
    } else {
      scopeLabel = `Year ${anchorYr}`;
      columns = Array.from({ length: 12 }).map((_, moIdx) => {
        const d = new Date(anchorYr, moIdx, 1);
        const daysInMo = new Date(anchorYr, moIdx + 1, 0).getDate();
        const sYmd = formatLocalYMD(new Date(anchorYr, moIdx, 1));
        const eYmd = formatLocalYMD(new Date(anchorYr, moIdx, daysInMo));
        return {
          key: `${sYmd}|${eYmd}|${daysInMo}`,
          label: d.toLocaleDateString('en-US', { month: 'short' }),
          subLabel: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
          isCurrent: moIdx === anchorMo,
        };
      });
      getCellMinutes = (act, colKey) => {
        const [sYmd, eYmd, daysStr] = colKey.split('|');
        const daysInMo = parseInt(daysStr, 10) || 30;
        return {
          mins: sumMinutesForRange(entries, act.id, habits, sYmd, eYmd, visibility),
          target: act.dailyTargetMinutes * daysInMo,
        };
      };

      const curYrStart = `${anchorYr}-01-01`;
      const curYrEnd = `${anchorYr}-12-31`;
      const prevYrStart = `${anchorYr - 1}-01-01`;
      const prevYrEnd = `${anchorYr - 1}-12-31`;
      const curTotal = sumMinutesForRange(entries, activityFilter, habits, curYrStart, curYrEnd, visibility);
      const prevTotal = sumMinutesForRange(entries, activityFilter, habits, prevYrStart, prevYrEnd, visibility);
      const cmp = computeDelta(curTotal, prevTotal, activity.dailyTargetMinutes * 90);
      periodComparison = { label: 'last year', pctChange: cmp.pctChange, direction: cmp.direction };
    }

    const rows: ActivityMatrixRow[] = individualActivities.map((act) => {
      let totalMinutes = 0;
      let activeColumns = 0;
      const cells: ActivityMatrixCell[] = columns.map((col) => {
        const { mins, target } = getCellMinutes(act, col.key);
        totalMinutes += mins;
        if (mins > 0) activeColumns += 1;
        const { pct, intensity } = toIntensity(mins, target);
        return { key: col.key, minutes: mins, pct, intensity };
      });
      return { activity: act, cells, totalMinutes, activeColumns };
    });

    return { columns, rows, scopeLabel, periodComparison };
  };

  const activityMatrix = buildMatrix();

  return {
    activity,
    buckets,
    totalMinutes,
    totalHours,
    averageMinutesPerActive,
    averageHoursPerBucket,
    peakBucket,
    targetHitCount,
    maxBucketMinutes,
    yesterdayComparison,
    activityCards,
    activityMatrix,
  };
}
