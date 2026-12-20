import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpDown,
  BarChart3,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Heart,
  Laptop,
  LayoutGrid,
  Moon,
  MoreHorizontal,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { playDeskClick } from '../lib/audioAlert';
import {
  findHabitForEntry,
  getEffectiveEntryDurationMinutes,
  getEntryCounterAmount,
  getEntryTrackingMode,
  getHabitProgressOnDate,
  isNonTimedHabitEntry,
} from '../lib/habitMatching';
import { formatHabitModeLabel, getEffectiveHabitMode } from '../lib/habitModes';
import {
  ActiveDeskTelemetry,
  ActivityFilterId,
  ActivityMeta,
  ActivityVisibility,
  buildEffectiveEntriesWithDesk,
  buildProgressSeries,
  entryMatchesActivity,
  formatMinutesHm,
  formatNumberCompact,
  getActivityOptions,
  isVirtualDeskEntry,
  ProgressBucket,
  ProgressTemplateId,
  ProgressTimeframe,
} from '../lib/progressAnalytics';
import {
  computeDataRepresentation,
  PROGRESS_DATA_LENSES,
  PROGRESS_METRIC_CATALOG,
  ProgressDataLensId,
  ProgressMetricId,
} from '../lib/progressSummary';
import { getEntryAssignedDate, isEntryOnLocalDate } from '../lib/sessionRollover';
import { TimetablePeriod } from '../lib/timetableAndWorkspace';
import { CustomHabit, TimeEntry, UserProfile, VaultEntry } from '../types/tracker';
import { ActivityProgressChart, PROGRESS_TEMPLATES } from './ActivityProgressChart';
import { AnchoredPopover } from './AnchoredPopover';
import { formatLocalYMD } from './DateNavigator';
import { RankPulseChatbot } from './RankPulseChatbot';
import { UniverseBlackHoleCanvas } from './UniverseBlackHoleCanvas';

const SNAPSHOT_GRID_CLASSES: Record<number, string> = {
  2: 'grid-cols-2',
  3: 'grid-cols-2 sm:grid-cols-3',
  4: 'grid-cols-2 sm:grid-cols-4',
  5: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5',
  6: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6',
  7: 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-7',
};

interface ActivityProgressStudioProps {
  entries: TimeEntry[];
  habits: CustomHabit[];
  selectedDate: string;
  activeActivityFilter?: ActivityFilterId;
  onChangeActivityFilter?: (filterId: ActivityFilterId) => void;
  template: ProgressTemplateId;
  onChangeTemplate: (template: ProgressTemplateId) => void;
  onDeleteEntry?: (id: string) => void;
  onReassignEntryToPrevDay?: (id: string) => void;
  activeDesk?: ActiveDeskTelemetry;
  vaultEntries?: VaultEntry[];
  achievementsCount?: number;
  profile?: UserProfile;
  activeDate?: string;
  currentStreak?: number;
  dayOffDates?: string[];
  isCosmicTheme?: boolean;
  isAmoledTheme?: boolean;
  isPearlTheme?: boolean;
  visibility?: ActivityVisibility;
  rankPulseEnabled?: boolean;
  timetablePeriods?: TimetablePeriod[];
  onNavigateToActivity?: (filterId: ActivityFilterId) => void;
}

const TIMEFRAME_TABS: Array<{ id: ProgressTimeframe; label: string }> = [
  { id: 'hours', label: 'Each Hour (24h)' },
  { id: 'week', label: 'This Week (7d)' },
  { id: 'weeks', label: 'Weeks (8w)' },
  { id: 'months', label: 'Months (12m)' },
  { id: 'years', label: 'Years' },
];

function parseYmdLocal(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

function formatMinuteOfDay(minOfDay: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(minOfDay)));
  if (clamped === 1440) return '24:00';
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function stepViewDate(ymd: string, timeframe: ProgressTimeframe, delta: -1 | 1): string {
  const base = parseYmdLocal(ymd);
  if (timeframe === 'hours') {
    return formatLocalYMD(new Date(base.getFullYear(), base.getMonth(), base.getDate() + delta));
  }
  if (timeframe === 'week' || timeframe === 'weeks') {
    return formatLocalYMD(new Date(base.getFullYear(), base.getMonth(), base.getDate() + delta * 7));
  }
  if (timeframe === 'months') {
    const targetMonth = base.getMonth() + delta;
    const targetYear = base.getFullYear();
    const maxDayInMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
    const clampedDay = Math.min(base.getDate(), maxDayInMonth);
    return formatLocalYMD(new Date(targetYear, targetMonth, clampedDay));
  }
  const targetYear = base.getFullYear() + delta;
  const maxDayInFeb = new Date(targetYear, base.getMonth() + 1, 0).getDate();
  return formatLocalYMD(new Date(targetYear, base.getMonth(), Math.min(base.getDate(), maxDayInFeb)));
}

function formatDateMoverLabel(viewDate: string, todayYmd: string, timeframe: ProgressTimeframe): string {
  const d = parseYmdLocal(viewDate);
  if (timeframe === 'hours') {
    const short = d.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    return viewDate === todayYmd ? `Today · ${short}` : short;
  }
  if (timeframe === 'week') {
    const dow = d.getDay();
    const diffToMon = dow === 0 ? -6 : 1 - dow;
    const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diffToMon);
    const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
    const s = mon.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const e = sun.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return `${s} – ${e}`;
  }
  if (timeframe === 'weeks') {
    return `8 Weeks ending ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
  }
  if (timeframe === 'months') {
    return `12 Months · ${d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}`;
  }
  return `Years · through ${d.getFullYear()}`;
}

function getEntryDurationSafe(entry: TimeEntry, habits: CustomHabit[] = []): number {
  return getEffectiveEntryDurationMinutes(entry, habits);
}

const GENERIC_HABIT_META: ActivityMeta = {
  id: 'all',
  label: 'Habit Log',
  shortLabel: 'Habit',
  colorHex: '#a78bfa',
  bgClass: 'bg-purple-400',
  textClass: 'text-purple-300',
  borderClass: 'border-purple-400/45',
  dailyTargetMinutes: 0,
};

function getActivityMetaForEntry(entry: TimeEntry, options: ActivityMeta[], habits: CustomHabit[]): ActivityMeta {
  if (entry.type === 'study' || entry.type === 'content') {
    return options.find((o) => o.id === 'study') || options[0];
  }
  if (entry.type === 'sleep') {
    return options.find((o) => o.id === 'sleep') || options[0];
  }
  if (entry.type === 'break') {
    return options.find((o) => o.id === 'break') || options[0];
  }
  if (entry.type === 'life') {
    return options.find((o) => o.id === 'life') || options[0];
  }
  if (entry.type === 'desk') {
    return options.find((o) => o.id === 'desk') || options[0];
  }
  const matchedHabit = findHabitForEntry(entry, habits);
  if (matchedHabit) {
    return options.find((o) => o.id === `habit:${matchedHabit.id}`) || GENERIC_HABIT_META;
  }
  return GENERIC_HABIT_META;
}

function formatActivityTargetBadge(act: ActivityMeta): string {
  const mode = act.trackingMode || 'timed';
  const freqSuffix = act.targetFrequency === 'weekly' ? '/wk' : '';
  if (mode === 'tick') {
    return act.targetFrequency === 'weekly' ? '1x/wk' : 'Check-off';
  }
  if (mode === 'counter') {
    const qty = formatNumberCompact(act.dailyTargetCount || 1);
    const unit = act.unitLabel || 'units';
    return `${qty} ${unit}${freqSuffix}`;
  }
  if (mode === 'subhabits') {
    const steps = act.subHabitCount || 0;
    return `${steps} ${steps === 1 ? 'step' : 'steps'}${freqSuffix}`;
  }
  if (act.weeklyTargetMinutes && act.targetFrequency === 'weekly') {
    return `${formatMinutesHm(act.weeklyTargetMinutes)}/wk`;
  }
  return formatMinutesHm(act.dailyTargetMinutes);
}

function formatSessionGroupSummary(
  items: TimeEntry[],
  dayTotalMins: number,
  habits: CustomHabit[]
): string {
  const nonTimed = items.filter((e) => isNonTimedHabitEntry(e, habits));
  if (dayTotalMins > 0 && nonTimed.length === 0) {
    return formatMinutesHm(dayTotalMins);
  }
  if (dayTotalMins > 0 && nonTimed.length > 0) {
    return `${formatMinutesHm(dayTotalMins)} + ${nonTimed.length} ${
      nonTimed.length === 1 ? 'habit log' : 'habit logs'
    }`;
  }
  if (items.length === 0) return '0m';

  const modes = new Set(items.map((e) => getEntryTrackingMode(e, habits)));
  if (modes.size === 1 && modes.has('counter')) {
    const units = new Set(
      items.map((e) => {
        const h = findHabitForEntry(e, habits);
        return (e.unit || h?.unitLabel || 'units').trim();
      })
    );
    if (units.size === 1) {
      const unit = Array.from(units)[0];
      const total = items.reduce((s, e) => s + getEntryCounterAmount(e), 0);
      return `${Math.round(total).toLocaleString('en-US')} ${unit}`;
    }
  }
  if (modes.size === 1 && modes.has('subhabits')) {
    const latest = items[items.length - 1];
    const h = findHabitForEntry(latest, habits);
    const total = Array.isArray(h?.subHabits) ? h!.subHabits!.length : 0;
    const done = Array.isArray(latest.completedSubHabitIds) ? latest.completedSubHabitIds.length : 0;
    if (total > 0) {
      const pct = Math.min(100, Math.round((done / total) * 100));
      return `${done}/${total} steps · ${pct}%`;
    }
    return `${done} steps`;
  }
  if (modes.size === 1 && modes.has('tick')) {
    return items.length === 1 ? 'Done (1 check-off)' : `${items.length} check-offs`;
  }
  return `${items.length} ${items.length === 1 ? 'log' : 'logs'}`;
}

function renderEntryIcon(type: TimeEntry['type'], colorHex: string) {
  const cls = 'w-3.5 h-3.5 shrink-0';
  if (type === 'study' || type === 'content') return <BookOpen className={cls} style={{ color: colorHex }} />;
  if (type === 'break') return <Coffee className={cls} style={{ color: colorHex }} />;
  if (type === 'sleep') return <Moon className={cls} style={{ color: colorHex }} />;
  if (type === 'life') return <Heart className={cls} style={{ color: colorHex }} />;
  if (type === 'desk') return <Laptop className={cls} style={{ color: colorHex }} />;
  return <Sparkles className={cls} style={{ color: colorHex }} />;
}

const PROGRESS_PREFS_STORAGE_KEY = 'ptt_progress_prefs_v1';
const DEFAULT_CUSTOM_METRICS: ProgressMetricId[] = [
  'effectiveness_pct',
  'days_done_week',
  'days_not_done_week',
];
const VALID_LENS_IDS = new Set<ProgressDataLensId>([
  ...PROGRESS_DATA_LENSES.map((l) => l.id),
  'custom',
]);
const VALID_METRIC_IDS = new Set<ProgressMetricId>(
  PROGRESS_METRIC_CATALOG.map((m) => m.id)
);

function validateCustomMetrics(raw: unknown): ProgressMetricId[] {
  if (!Array.isArray(raw)) return [...DEFAULT_CUSTOM_METRICS];
  const deduped: ProgressMetricId[] = [];
  for (const item of raw) {
    if (
      typeof item === 'string' &&
      VALID_METRIC_IDS.has(item as ProgressMetricId) &&
      !deduped.includes(item as ProgressMetricId)
    ) {
      deduped.push(item as ProgressMetricId);
      if (deduped.length >= 4) break;
    }
  }
  return deduped.length > 0 ? deduped : [...DEFAULT_CUSTOM_METRICS];
}

function loadProgressLensPrefs(): {
  lens: ProgressDataLensId;
  customMetrics: ProgressMetricId[];
} {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { lens: 'summary', customMetrics: [...DEFAULT_CUSTOM_METRICS] };
    }
    const raw = window.localStorage.getItem(PROGRESS_PREFS_STORAGE_KEY);
    if (!raw) {
      return { lens: 'summary', customMetrics: [...DEFAULT_CUSTOM_METRICS] };
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { lens: 'summary', customMetrics: [...DEFAULT_CUSTOM_METRICS] };
    }
    const rec = parsed as Record<string, unknown>;
    const hasValidCustomMetrics =
      Array.isArray(rec.customMetrics) &&
      rec.customMetrics.some(
        (m) => typeof m === 'string' && VALID_METRIC_IDS.has(m as ProgressMetricId)
      );
    const customMetrics = validateCustomMetrics(rec.customMetrics);
    let lens: ProgressDataLensId =
      typeof rec.lens === 'string' && VALID_LENS_IDS.has(rec.lens as ProgressDataLensId)
        ? (rec.lens as ProgressDataLensId)
        : 'summary';
    if (lens === 'custom' && !hasValidCustomMetrics) {
      lens = 'summary';
    }
    return { lens, customMetrics };
  } catch {
    return { lens: 'summary', customMetrics: [...DEFAULT_CUSTOM_METRICS] };
  }
}

function saveProgressLensPrefs(
  lens: ProgressDataLensId,
  customMetrics: ProgressMetricId[]
): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    let existing: Record<string, unknown> = {};
    const raw = window.localStorage.getItem(PROGRESS_PREFS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        existing = parsed as Record<string, unknown>;
      }
    }
    const validLens: ProgressDataLensId = VALID_LENS_IDS.has(lens) ? lens : 'summary';
    const validCustom = validateCustomMetrics(customMetrics);
    window.localStorage.setItem(
      PROGRESS_PREFS_STORAGE_KEY,
      JSON.stringify({
        ...existing,
        lens: validLens,
        customMetrics: validCustom,
      })
    );
  } catch {
    // ignore storage write failures
  }
}

export const ActivityProgressStudio: React.FC<ActivityProgressStudioProps> = ({
  entries,
  habits,
  selectedDate,
  activeActivityFilter,
  onChangeActivityFilter,
  template,
  onChangeTemplate,
  onDeleteEntry,
  onReassignEntryToPrevDay,
  activeDesk,
  vaultEntries = [],
  achievementsCount = 0,
  profile,
  activeDate,
  currentStreak,
  dayOffDates,
  isCosmicTheme = false,
  isAmoledTheme = false,
  isPearlTheme = false,
  visibility,
  rankPulseEnabled = true,
  timetablePeriods,
  onNavigateToActivity,
}) => {
  const deskEnabled = visibility?.deskTimer !== false;
  const breakBankEnabled = visibility?.breakBank !== false;
  const sleepEnabled = visibility?.sleep !== false;
  const habitsEnabled = visibility?.habits !== false;
  const lifeEnabled = visibility?.life !== false;

  const [internalActivity, setInternalActivity] = useState<ActivityFilterId>('all');
  const activityFilter = activeActivityFilter ?? internalActivity;
  const setActivityFilter = (id: ActivityFilterId) => {
    setInternalActivity(id);
    onChangeActivityFilter?.(id);
  };

  const [viewDate, setViewDate] = useState<string>(selectedDate);
  useEffect(() => {
    setViewDate(selectedDate);
  }, [selectedDate]);

  const [timeframe, setTimeframe] = useState<ProgressTimeframe>('week');
  const [selectedBucketKey, setSelectedBucketKey] = useState<string | null>(null);
  const [isTemplateMenuOpen, setIsTemplateMenuOpen] = useState(false);
  const [isDataLensOpen, setIsDataLensOpen] = useState(false);
  const initialLensPrefs = useMemo(() => loadProgressLensPrefs(), []);
  const [dataLensId, setDataLensId] = useState<ProgressDataLensId>(initialLensPrefs.lens);
  const [customMetrics, setCustomMetrics] = useState<ProgressMetricId[]>(
    initialLensPrefs.customMetrics
  );
  const lastPersistedLensRef = useRef<string>(
    JSON.stringify({ lens: initialLensPrefs.lens, customMetrics: initialLensPrefs.customMetrics })
  );
  useEffect(() => {
    const serialized = JSON.stringify({ lens: dataLensId, customMetrics });
    if (serialized === lastPersistedLensRef.current) return;
    lastPersistedLensRef.current = serialized;
    saveProgressLensPrefs(dataLensId, customMetrics);
  }, [dataLensId, customMetrics]);
  const [isMoreActivitiesOpen, setIsMoreActivitiesOpen] = useState(false);
  const [activitySearch, setActivitySearch] = useState('');
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState<{ year: number; month: number }>(() => {
    const d = parseYmdLocal(selectedDate);
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const [sortNewestFirst, setSortNewestFirst] = useState(false);
  const [showAllSessions, setShowAllSessions] = useState(false);
  const [highlightedSessionId, setHighlightedSessionId] = useState<string | null>(null);
  const [openSessionMenuId, setOpenSessionMenuId] = useState<string | null>(null);
  const [liveTickMs, setLiveTickMs] = useState(() => Date.now());

  const studioRootRef = useRef<HTMLDivElement>(null);
  const templateTriggerRef = useRef<HTMLButtonElement>(null);
  const dataLensTriggerRef = useRef<HTMLButtonElement>(null);
  const moreActivitiesTriggerRef = useRef<HTMLButtonElement>(null);
  const calendarTriggerRef = useRef<HTMLButtonElement>(null);
  const sessionMenuTriggerRef = useRef<HTMLButtonElement | null>(null);

  // Keep live clock updated for Active Desk & current hour marker
  useEffect(() => {
    const intervalMs = deskEnabled && activeDesk?.isDeskLoggedIn && !activeDesk.isDeskTimerPaused ? 30000 : 60000;
    const t = window.setInterval(() => setLiveTickMs(Date.now()), intervalMs);
    return () => window.clearInterval(t);
  }, [deskEnabled, activeDesk?.isDeskLoggedIn, activeDesk?.isDeskTimerPaused]);

  const effectiveEntries = useMemo(
    () => buildEffectiveEntriesWithDesk(entries, activeDesk, liveTickMs, deskEnabled),
    [entries, activeDesk, liveTickMs, deskEnabled]
  );

  const activityOptions = useMemo(
    () => getActivityOptions(habits, visibility),
    [habits, visibility]
  );

  useEffect(() => {
    if (!activityOptions.some((a) => a.id === activityFilter)) {
      setInternalActivity('all');
      onChangeActivityFilter?.('all');
    }
  }, [activityOptions, activityFilter, onChangeActivityFilter]);

  // Visible 6 chips + "More (N)" popover (pins selected filter into visible 6 if beyond index 5)
  const { visibleActivities, overflowActivities } = useMemo(() => {
    if (activityOptions.length <= 6) {
      return { visibleActivities: activityOptions, overflowActivities: [] as ActivityMeta[] };
    }
    const baseSix = activityOptions.slice(0, 6);
    const activeMeta = activityOptions.find((a) => a.id === activityFilter);
    if (activeMeta && !baseSix.some((a) => a.id === activeMeta.id)) {
      baseSix[5] = activeMeta;
    }
    const visibleSet = new Set(baseSix.map((a) => a.id));
    return {
      visibleActivities: baseSix,
      overflowActivities: activityOptions.filter((a) => !visibleSet.has(a.id)),
    };
  }, [activityOptions, activityFilter]);

  const filteredSearchActivities = useMemo(() => {
    const q = activitySearch.trim().toLowerCase();
    if (!q) return activityOptions;
    return activityOptions.filter((a) => a.label.toLowerCase().includes(q));
  }, [activityOptions, activitySearch]);

  const todayYmd = formatLocalYMD(new Date(liveTickMs));

  const series = useMemo(
    () =>
      buildProgressSeries({
        entries: effectiveEntries,
        activityFilter,
        timeframe,
        selectedDate: viewDate,
        habits,
        visibility,
        nowMs: liveTickMs,
      }),
    [effectiveEntries, activityFilter, timeframe, viewDate, habits, visibility, liveTickMs]
  );

  const representation = useMemo(
    () =>
      computeDataRepresentation({
        series,
        entries: effectiveEntries,
        timeframe,
        viewDate,
        nowMs: liveTickMs,
        activityFilter,
        habits,
        visibility,
        timetablePeriods,
        lensId: dataLensId,
        customMetrics,
        dayOffDates,
      }),
    [
      series,
      effectiveEntries,
      timeframe,
      viewDate,
      liveTickMs,
      activityFilter,
      habits,
      visibility,
      timetablePeriods,
      dataLensId,
      customMetrics,
      dayOffDates,
    ]
  );

  const activeTemplateDef =
    PROGRESS_TEMPLATES.find((t) => t.id === template) || PROGRESS_TEMPLATES[0];

  const handleToggleCustomMetric = (metricId: ProgressMetricId) => {
    playDeskClick();
    setDataLensId('custom');
    setCustomMetrics((prev) => {
      if (prev.includes(metricId)) {
        if (prev.length <= 1) return prev;
        return prev.filter((id) => id !== metricId);
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), metricId];
      }
      return [...prev, metricId];
    });
  };

  // Reset pagination when scope changes
  useEffect(() => {
    setShowAllSessions(false);
    setHighlightedSessionId(null);
    setOpenSessionMenuId(null);
  }, [viewDate, timeframe, activityFilter]);

  // Quick Daily Snapshot across activities for viewDate (never converts non-timed logs into minutes)
  const todaySnapshot = useMemo(() => {
    const todayItems = effectiveEntries.filter(
      (e) => e.type !== 'day_boundary' && isEntryOnLocalDate(e, viewDate)
    );
    let study = 0;
    let sleep = 0;
    let brk = 0;
    let life = 0;
    let habitsMins = 0;
    let deskMins = 0;
    let nonTimedHabitEvents = 0;

    todayItems.forEach((e) => {
      const d = getEntryDurationSafe(e, habits);
      if (e.type === 'desk') deskMins += d;
      else if (e.type === 'study' || e.type === 'content') study += d;
      else if (e.type === 'sleep') sleep += d;
      else if (e.type === 'break') brk += d;
      else if (e.type === 'life') life += d;
      else {
        habitsMins += d;
        if (isNonTimedHabitEntry(e, habits)) {
          nonTimedHabitEvents += 1;
        }
      }
    });

    const nonTimedHabits = habits.filter((h) => getEffectiveHabitMode(h) !== 'timed');
    let nonTimedHabitsDone = 0;
    let firstActiveHabitId = habits[0]?.id || '';
    let firstNonTimedSummary = '';

    for (const h of habits) {
      const prog = getHabitProgressOnDate(h, effectiveEntries, viewDate, habits, undefined, liveTickMs);
      if (prog.hasAnyActivity && firstActiveHabitId === (habits[0]?.id || '')) {
        firstActiveHabitId = h.id;
      }
      if (prog.mode !== 'timed') {
        if (prog.completed) nonTimedHabitsDone += 1;
        if (!firstNonTimedSummary && (nonTimedHabits.length === 1 || prog.hasAnyActivity)) {
          if (prog.mode === 'counter') {
            firstNonTimedSummary = `${formatNumberCompact(prog.completedCount)}/${formatNumberCompact(
              prog.targetCount
            )} ${h.unitLabel || 'units'}`;
          } else if (prog.mode === 'subhabits') {
            firstNonTimedSummary = `${prog.subHabitDone || 0}/${prog.subHabitTotal || 0} steps`;
          } else if (prog.mode === 'tick') {
            firstNonTimedSummary = prog.completed ? 'Checked off' : 'Not yet';
          }
        }
      }
    }

    const accounted = study + sleep + (breakBankEnabled ? brk : 0) + life + habitsMins;
    return {
      study,
      sleep,
      brk,
      habitsMins,
      life,
      deskMins,
      accounted,
      totalCount: todayItems.length,
      nonTimedHabitEvents,
      nonTimedHabitsDone,
      nonTimedHabitsTotal: nonTimedHabits.length,
      firstActiveHabitId,
      firstNonTimedSummary,
    };
  }, [effectiveEntries, viewDate, breakBankEnabled, habits, liveTickMs]);

  const activeBucket: ProgressBucket | undefined = useMemo(() => {
    return (
      series.buckets.find((b) => b.key === selectedBucketKey) ||
      series.buckets.find((b) => b.isCurrent) ||
      series.buckets[series.buckets.length - 1]
    );
  }, [series.buckets, selectedBucketKey]);

  // Deduplicated sessions across the entire currently viewed period (filtered by activityFilter)
  const periodSessions = useMemo(() => {
    const byId = new Map<string, TimeEntry>();
    if (timeframe === 'hours') {
      effectiveEntries.forEach((e) => {
        if (!entryMatchesActivity(e, activityFilter, habits, visibility)) return;
        if (!isEntryOnLocalDate(e, viewDate)) return;
        byId.set(e.id, e);
      });
    } else {
      series.buckets.forEach((b) => {
        b.entries.forEach((e) => {
          byId.set(e.id, e);
        });
      });
    }
    return Array.from(byId.values()).sort((a, b) => {
      const diff = new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
      return sortNewestFirst ? -diff : diff;
    });
  }, [effectiveEntries, activityFilter, habits, visibility, viewDate, timeframe, series.buckets, sortNewestFirst]);

  // IDs of sessions intersecting the selected hour/bucket for highlight sync
  const intersectingSessionIds = useMemo(() => {
    if (!activeBucket) return new Set<string>();
    return new Set(activeBucket.entries.map((e) => e.id));
  }, [activeBucket]);

  // 24h Day Strip segments (sessions only, spanning full 00:00–24:00)
  const dayStripSessionSegments = useMemo(() => {
    if (timeframe !== 'hours') {
      return [] as Array<{
        entry: TimeEntry;
        leftPct: number;
        widthPct: number;
        colorHex: string;
        startHour: number;
        label: string;
      }>;
    }
    const dayStartMs = parseYmdLocal(viewDate).getTime();
    const fullDaySpan = 1440;
    const sessionSegs: Array<{
      entry: TimeEntry;
      leftPct: number;
      widthPct: number;
      colorHex: string;
      startHour: number;
      label: string;
    }> = [];

    for (const entry of periodSessions) {
      if (entry.type === 'desk' || entry.type === 'day_boundary') continue;
      if (isNonTimedHabitEntry(entry, habits)) continue;
      const startMs = new Date(entry.startTime).getTime();
      if (!Number.isFinite(startMs)) continue;
      const dur = getEntryDurationSafe(entry, habits);
      if (dur <= 0) continue;
      const endMs = entry.endTime ? new Date(entry.endTime).getTime() : startMs + dur * 60000;
      if (!Number.isFinite(endMs) || endMs <= startMs) continue;

      const sMinRaw = (startMs - dayStartMs) / 60000;
      const eMinRaw = (endMs - dayStartMs) / 60000;
      const sMin = Math.max(0, sMinRaw);
      const eMin = Math.min(fullDaySpan, eMinRaw);
      if (eMin <= sMin) continue;

      const meta = getActivityMetaForEntry(entry, activityOptions, habits);
      sessionSegs.push({
        entry,
        leftPct: (sMin / fullDaySpan) * 100,
        widthPct: Math.max(1.1, ((eMin - sMin) / fullDaySpan) * 100),
        colorHex: meta.colorHex,
        startHour: Math.max(0, Math.min(23, Math.floor(sMin / 60))),
        label: `${entry.topic || meta.label} (${formatMinuteOfDay(sMin)}–${formatMinuteOfDay(eMin)})`,
      });
    }

    return sessionSegs;
  }, [timeframe, viewDate, periodSessions, activityOptions, habits]);

  const fallbackProfile: UserProfile = profile || {
    email: 'local@desktop.app',
    displayName: 'Focus Pilot',
    totalXp: 0,
    level: 1,
    currentStreak: currentStreak ?? 0,
    lastActiveDate: viewDate,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const pilotName = fallbackProfile.displayName?.trim() || 'Focus Pilot';

  const dayWish = (() => {
    const h = new Date(liveTickMs).getHours();
    if (h >= 5 && h < 12) return 'Good Morning';
    if (h >= 12 && h < 17) return 'Good Afternoon';
    if (h >= 17 && h < 22) return 'Good Evening';
    return 'Good Night';
  })();

  const motivationalLine = (() => {
    if (todaySnapshot.study >= 360) {
      return 'Daily quota complete — keep sharpening your lead.';
    }
    const lines = [
      "Keep going. You're doing great.",
      'Every focused block builds unstoppable momentum.',
      'Stay locked in — consistency beats intensity.',
      'Protect your deep work today, thank yourself tonight.',
    ];
    const dayNum = parseInt(viewDate.slice(-2), 10) || 0;
    return lines[dayNum % lines.length];
  })();

  const isCosmosTemplate = isCosmicTheme;
  const displayedSessions = showAllSessions ? periodSessions : periodSessions.slice(0, 8);
  const remainingSessionCount = Math.max(0, periodSessions.length - displayedSessions.length);

  // Calendar grid for compact popover
  const calendarDays = useMemo(() => {
    const { year, month } = calendarMonth;
    const first = new Date(year, month, 1);
    const offset = (first.getDay() + 6) % 7; // Mon=0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ ymd: string; day: number } | null> = [];
    for (let i = 0; i < offset; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push({
        ymd: formatLocalYMD(new Date(year, month, day)),
        day,
      });
    }
    return cells;
  }, [calendarMonth]);

  const cardSurfaceCls = isPearlTheme
    ? 'bg-[#fbf7f9] border-[#f0e2e9]'
    : isCosmosTemplate
    ? 'bg-[#060916]/65 border-cyan-400/25'
    : 'bg-[#090b12]/80 border-zinc-800/85';

  // Group sessions by day when in multi-day timeframes
  const groupedDisplayedSessions = useMemo(() => {
    if (timeframe === 'hours') {
      return [{ dayYmd: viewDate, dayLabel: '', dayTotalMins: 0, items: displayedSessions }];
    }
    const groups: Array<{ dayYmd: string; dayLabel: string; dayTotalMins: number; items: TimeEntry[] }> = [];
    const groupMap = new Map<string, { dayYmd: string; dayLabel: string; dayTotalMins: number; items: TimeEntry[] }>();

    for (const entry of displayedSessions) {
      const ymd = getEntryAssignedDate(entry) || formatLocalYMD(new Date(entry.startTime));
      let g = groupMap.get(ymd);
      if (!g) {
        const d = parseYmdLocal(ymd);
        g = {
          dayYmd: ymd,
          dayLabel: d.toLocaleDateString('en-US', {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          }),
          dayTotalMins: 0,
          items: [],
        };
        groupMap.set(ymd, g);
        groups.push(g);
      }
      g.items.push(entry);
      g.dayTotalMins += getEntryDurationSafe(entry, habits);
    }
    return groups;
  }, [timeframe, viewDate, displayedSessions, habits]);

  const renderSessionCard = (entry: TimeEntry) => {
    const startD = new Date(entry.startTime);
    const matchedHabit = findHabitForEntry(entry, habits);
    const entryMode = getEntryTrackingMode(entry, habits);
    const isNonTimed =
      entryMode === 'counter' || entryMode === 'tick' || entryMode === 'subhabits';
    const durMins = getEntryDurationSafe(entry, habits);
    const endD = entry.endTime
      ? new Date(entry.endTime)
      : new Date(startD.getTime() + durMins * 60000);
    const sStr = !isNaN(startD.getTime())
      ? startD.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : '--:--';
    const eStr = !isNaN(endD.getTime())
      ? endD.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : '--:--';
    const isVirtualDesk = isVirtualDeskEntry(entry);
    const meta = getActivityMetaForEntry(entry, activityOptions, habits);
    const counterAmount = entryMode === 'counter' ? getEntryCounterAmount(entry) : 0;
    const counterUnit = entry.unit || matchedHabit?.unitLabel || 'units';
    const subHabitTotal = Array.isArray(matchedHabit?.subHabits)
      ? matchedHabit!.subHabits!.length
      : 0;
    const subHabitDone = Array.isArray(entry.completedSubHabitIds)
      ? entry.completedSubHabitIds.length
      : 0;
    const subHabitPct =
      subHabitTotal > 0 ? Math.min(100, Math.round((subHabitDone / subHabitTotal) * 100)) : 100;
    const isManualTag = entry.source === 'manual' && !isVirtualDesk;

    const isBucketHighlighted =
      (selectedBucketKey !== null && intersectingSessionIds.has(entry.id)) ||
      highlightedSessionId === entry.id;

    const sessionNotesList =
      Array.isArray(entry.notes) && entry.notes.length > 0
        ? entry.notes.map((n) => n.text)
        : entry.note
        ? [entry.note]
        : [];

    const canAct =
      !isVirtualDesk &&
      entry.type !== 'day_boundary' &&
      (Boolean(onReassignEntryToPrevDay) || Boolean(onDeleteEntry));
    const isMenuOpen = openSessionMenuId === entry.id;
    const hasConversionHistory = Boolean(
      matchedHabit?.modeHistory && matchedHabit.modeHistory.length > 0
    );
    const currentHabitMode = matchedHabit ? getEffectiveHabitMode(matchedHabit) : null;
    const isConvertedPhaseEntry = Boolean(
      hasConversionHistory &&
        entryMode === 'timed' &&
        currentHabitMode &&
        currentHabitMode !== 'timed'
    );
    const hasTagRow =
      entryMode === 'counter' ||
      entryMode === 'tick' ||
      entryMode === 'subhabits' ||
      isManualTag ||
      isConvertedPhaseEntry;

    return (
      <div
        key={entry.id}
        id={`session-card-${entry.id}`}
        onClick={() => setHighlightedSessionId((prev) => (prev === entry.id ? null : entry.id))}
        className={`relative rounded-xl border transition-all duration-150 flex items-stretch overflow-visible cursor-pointer ${
          isMenuOpen ? 'z-30' : ''
        } ${
          isBucketHighlighted
            ? isPearlTheme
              ? 'bg-[#fff5f8] border-[#be123c]/60 ring-1 ring-[#be123c]/40'
              : 'bg-[var(--surface-panel)] border-cyan-400/70 ring-1 ring-cyan-400/40 shadow-[0_0_20px_-10px_rgba(34,211,238,0.45)]'
            : 'bg-[var(--surface-well)] border-zinc-800/85 hover:border-zinc-700'
        }`}
      >
        {/* Left Colored Activity Accent Rail */}
        <div
          aria-hidden="true"
          className="w-1 shrink-0 rounded-l-xl"
          style={{ backgroundColor: meta.colorHex }}
        />

        <div className="flex-1 min-w-0 px-3.5 py-3 flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            {/* Primary row: icon + title + time/amount */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
              {renderEntryIcon(entry.type, meta.colorHex)}
              <span className="text-xs sm:text-sm font-semibold text-zinc-100 truncate max-w-[220px] sm:max-w-xs">
                {entry.topic || meta.label}
              </span>
              <span aria-hidden="true" className="text-zinc-600">·</span>
              <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                {isNonTimed ? sStr : `${sStr} → ${eStr}`}
              </span>
              <span aria-hidden="true" className="text-zinc-600">·</span>
              <span
                className="text-xs font-mono font-bold tabular-nums"
                style={{ color: meta.colorHex }}
              >
                {entryMode === 'counter'
                  ? `+${counterAmount} ${counterUnit}`
                  : entryMode === 'subhabits'
                  ? subHabitTotal > 0
                    ? `${subHabitDone}/${subHabitTotal} · ${subHabitPct}%`
                    : `${subHabitDone} steps`
                  : entryMode === 'tick'
                  ? 'Done'
                  : formatMinutesHm(durMins)}
              </span>
            </div>

            {/* Metadata row: Manual tag / non-timed mode indicator / converted phase indicator */}
            {hasTagRow && (
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono tabular-nums">
                {entryMode === 'counter' ? (
                  <span className="px-1.5 py-0.5 rounded bg-zinc-800/80 border border-zinc-700/80 text-zinc-300">
                    Counter · 0m timed
                  </span>
                ) : entryMode === 'subhabits' ? (
                  <span className="px-1.5 py-0.5 rounded bg-zinc-800/80 border border-zinc-700/80 text-zinc-300">
                    Sub-habits · 0m timed
                  </span>
                ) : entryMode === 'tick' ? (
                  <span className="px-1.5 py-0.5 rounded bg-zinc-800/80 border border-zinc-700/80 text-zinc-300">
                    Check-off · 0m timed
                  </span>
                ) : isConvertedPhaseEntry && currentHabitMode ? (
                  <span
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-zinc-800/80 border border-zinc-700/80 text-zinc-300"
                    title={`Logged during Timed phase before converting to ${formatHabitModeLabel(currentHabitMode)}`}
                  >
                    <ArrowLeftRight className="w-2.5 h-2.5 text-cyan-400" />
                    <span>Hours phase · now {formatHabitModeLabel(currentHabitMode)}</span>
                  </span>
                ) : null}

                {isManualTag && (
                  <span className="px-1.5 py-0.5 rounded bg-zinc-800/80 border border-zinc-700/80 text-zinc-300">
                    Manual
                  </span>
                )}
              </div>
            )}

            {/* Quote-style Notes */}
            {sessionNotesList.length > 0 && (
              <blockquote className="text-[11px] font-sans italic text-zinc-300/90 pl-2.5 border-l-2 border-zinc-600/70 space-y-0.5">
                {sessionNotesList.map((txt, idx) => (
                  <p key={idx} className="break-words">
                    “{txt}”
                  </p>
                ))}
              </blockquote>
            )}
          </div>

          {/* Overflow "..." action menu */}
          {canAct && (
            <div
              className="relative shrink-0"
              data-session-menu-root
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={(e) => {
                  playDeskClick();
                  sessionMenuTriggerRef.current = e.currentTarget;
                  setOpenSessionMenuId((prev) => (prev === entry.id ? null : entry.id));
                }}
                aria-label="Session actions"
                title="Session actions"
                className="p-1.5 rounded-lg border border-zinc-800 bg-[var(--surface-sub)] text-zinc-300 hover:text-white hover:border-zinc-600 transition-colors cursor-pointer"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6" ref={studioRootRef}>
      {/* Main Studio Card */}
      <div
        className={`studio-card studio-card-static p-5 sm:p-7 rounded-2xl border space-y-6 relative overflow-x-clip transition-colors duration-300 ${
          isPearlTheme
            ? 'bg-[#ffffff] border-[#f0e2e9]'
            : isCosmosTemplate
            ? 'bg-[#04060d]/85 border-violet-400/35 shadow-[0_0_65px_-20px_rgba(139,92,246,0.38)]'
            : 'bg-gradient-to-br from-[#0e111a] via-[#10121a] to-[#0b0d14] border-zinc-700/75 shadow-[0_22px_50px_-24px_rgba(0,0,0,0.9)]'
        }`}
      >
        {/* Universe Black Hole / Subtle Starlight Animated Backdrop (skipped in AMOLED & Pearl) */}
        {!isAmoledTheme && !isPearlTheme && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
            <UniverseBlackHoleCanvas variant={isCosmosTemplate ? 'full' : 'subtle'} />
            <div
              className="pointer-events-none absolute -top-24 -left-20 w-72 h-72 rounded-full blur-3xl opacity-30 animate-studio-float"
              style={{
                background: isCosmosTemplate
                  ? 'radial-gradient(circle, rgba(56,189,248,0.45), transparent 70%)'
                  : 'radial-gradient(circle, rgba(34,211,238,0.28), transparent 70%)',
              }}
            />
            <div
              className="pointer-events-none absolute -bottom-24 -right-20 w-72 h-72 rounded-full blur-3xl opacity-25 animate-studio-float"
              style={{
                animationDelay: '-6s',
                background: isCosmosTemplate
                  ? 'radial-gradient(circle, rgba(168,85,247,0.38), transparent 70%)'
                  : 'radial-gradient(circle, rgba(168,85,247,0.25), transparent 70%)',
              }}
            />
          </div>
        )}

        {/* Top Header + Personalized Wish + Chart Template Control */}
        <div
          className={`relative flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-white/10 ${
            isTemplateMenuOpen ? 'z-30' : 'z-10'
          }`}
        >
          <div className="flex items-start gap-3.5">
            <div
              className={`p-3 rounded-xl border mt-0.5 shrink-0 transition-all duration-300 ${
                isCosmosTemplate
                  ? 'bg-cyan-400/15 border-cyan-300/50 shadow-[0_0_24px_-4px_rgba(34,211,238,0.65)]'
                  : 'bg-cyan-500/15 border-cyan-400/40 shadow-[0_0_20px_-6px_rgba(34,211,238,0.45)]'
              }`}
            >
              <BarChart3 className="w-5 h-5 text-cyan-300" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-2xl sm:text-[1.75rem] font-bold tracking-tight text-white drop-shadow-[0_2px_14px_rgba(255,255,255,0.24)]">
                {dayWish}, {pilotName}!
              </h3>
              <p className="text-sm sm:text-[15px] font-sans font-medium text-zinc-100 leading-snug">
                {motivationalLine}
              </p>
              <p className="text-xs font-mono font-semibold text-cyan-200/95 tracking-wide pt-0.5 tabular-nums">
                {viewDate}
              </p>
            </div>
          </div>

          {/* Right Control: Chart Template Dropdown */}
          <div className="flex flex-col items-stretch sm:items-end shrink-0">
            <div className="relative">
              <button
                ref={templateTriggerRef}
                type="button"
                onClick={() => {
                  playDeskClick();
                  setIsDataLensOpen(false);
                  setIsMoreActivitiesOpen(false);
                  setIsCalendarOpen(false);
                  setIsTemplateMenuOpen((o) => !o);
                }}
                aria-expanded={isTemplateMenuOpen}
                className={`w-full sm:w-auto flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                  isPearlTheme
                    ? 'bg-[#fbf7f9] border-[#e6d3dc] text-[#2b1624] hover:border-[#be123c]/60'
                    : 'bg-zinc-950/85 border-zinc-700/80 text-zinc-200 hover:border-cyan-400/60 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <LayoutGrid className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span className="text-zinc-400">Template:</span>
                  <span className="font-semibold text-white truncate">{activeTemplateDef.name}</span>
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-zinc-400 shrink-0 transition-transform ${
                    isTemplateMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <AnchoredPopover
                isOpen={isTemplateMenuOpen}
                anchorRef={templateTriggerRef}
                onClose={() => setIsTemplateMenuOpen(false)}
                align="right"
                widthPx={288}
                className="p-2 rounded-2xl bg-[var(--surface-panel)] border border-zinc-700/90 shadow-2xl space-y-1"
              >
                <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                  Chart Templates
                </div>
                {PROGRESS_TEMPLATES.map((tpl) => {
                  const isActive = tpl.id === template;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        playDeskClick();
                        onChangeTemplate(tpl.id);
                        setIsTemplateMenuOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2 rounded-xl border transition-colors flex items-start justify-between gap-2 cursor-pointer ${
                        isActive
                          ? isPearlTheme
                            ? 'bg-[#fff5f8] border-[#be123c]/60 text-[#2b1624]'
                            : 'bg-cyan-500/15 border-cyan-400/50 text-white'
                          : 'border-transparent hover:bg-zinc-900/75 text-zinc-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold">{tpl.name}</div>
                        <div className="text-[11px] text-zinc-400 leading-snug mt-0.5">
                          {tpl.tagline}
                        </div>
                      </div>
                      {isActive && <Check className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />}
                    </button>
                  );
                })}
              </AnchoredPopover>
            </div>
          </div>
        </div>

        {/* Multi-Activity Snapshot Strip (Clickable Filters for viewDate) */}
        {(() => {
          const habitsTileValue =
            todaySnapshot.habitsMins > 0
              ? formatMinutesHm(todaySnapshot.habitsMins)
              : todaySnapshot.nonTimedHabitsTotal > 0
              ? todaySnapshot.nonTimedHabitsTotal === 1 && todaySnapshot.firstNonTimedSummary
                ? todaySnapshot.firstNonTimedSummary
                : `${todaySnapshot.nonTimedHabitsDone}/${todaySnapshot.nonTimedHabitsTotal} done`
              : formatMinutesHm(0);

          const habitsTileSub =
            todaySnapshot.habitsMins > 0 && todaySnapshot.nonTimedHabitsTotal > 0
              ? `${todaySnapshot.nonTimedHabitsDone}/${todaySnapshot.nonTimedHabitsTotal} non-timed`
              : todaySnapshot.nonTimedHabitEvents > 0 && todaySnapshot.habitsMins === 0
              ? `${todaySnapshot.nonTimedHabitEvents} ${
                  todaySnapshot.nonTimedHabitEvents === 1 ? 'log' : 'logs'
                }`
              : undefined;

          const totalTileSub =
            todaySnapshot.nonTimedHabitEvents > 0
              ? `+${todaySnapshot.nonTimedHabitEvents} habit ${
                  todaySnapshot.nonTimedHabitEvents === 1 ? 'log' : 'logs'
                }`
              : undefined;

          const snapshotTiles: Array<{
            id: ActivityFilterId;
            label: string;
            value: string;
            subValue?: string;
            labelCls: string;
            valueCls: string;
            borderActive: string;
            borderDefault: string;
          }> = [
            ...(deskEnabled
              ? [
                  {
                    id: 'desk' as ActivityFilterId,
                    label: 'Desk Presence',
                    value: formatMinutesHm(todaySnapshot.deskMins),
                    labelCls: 'text-teal-300',
                    valueCls: 'text-teal-100',
                    borderActive:
                      'border-teal-400/80 shadow-[0_0_24px_-8px_rgba(45,212,191,0.55)]',
                    borderDefault: 'border-teal-500/35 hover:border-teal-400/75',
                  },
                ]
              : []),
            {
              id: 'study' as ActivityFilterId,
              label: 'Study Focus',
              value: formatMinutesHm(todaySnapshot.study),
              labelCls: 'text-emerald-300',
              valueCls: 'text-white',
              borderActive: 'border-emerald-400/80 shadow-[0_0_24px_-8px_rgba(52,211,153,0.55)]',
              borderDefault: 'border-zinc-700/75 hover:border-emerald-400/65',
            },
            ...(sleepEnabled
              ? [
                  {
                    id: 'sleep' as ActivityFilterId,
                    label: 'Sleep',
                    value: formatMinutesHm(todaySnapshot.sleep),
                    labelCls: 'text-indigo-300',
                    valueCls: 'text-white',
                    borderActive:
                      'border-indigo-400/80 shadow-[0_0_24px_-8px_rgba(129,140,248,0.55)]',
                    borderDefault: 'border-zinc-700/75 hover:border-indigo-400/65',
                  },
                ]
              : []),
            ...(breakBankEnabled
              ? [
                  {
                    id: 'break' as ActivityFilterId,
                    label: 'Break Bank',
                    value: formatMinutesHm(todaySnapshot.brk),
                    labelCls: 'text-amber-300',
                    valueCls: 'text-white',
                    borderActive:
                      'border-amber-400/80 shadow-[0_0_24px_-8px_rgba(251,191,36,0.55)]',
                    borderDefault: 'border-zinc-700/75 hover:border-amber-400/65',
                  },
                ]
              : []),
            ...(habitsEnabled
              ? [
                  {
                    id: (todaySnapshot.firstActiveHabitId
                      ? (`habit:${todaySnapshot.firstActiveHabitId}` as ActivityFilterId)
                      : 'all'),
                    label: 'Habits',
                    value: habitsTileValue,
                    subValue: habitsTileSub,
                    labelCls: 'text-purple-300',
                    valueCls: 'text-white',
                    borderActive:
                      'border-purple-400/80 shadow-[0_0_24px_-8px_rgba(192,132,252,0.55)]',
                    borderDefault: 'border-zinc-700/75 hover:border-purple-400/65',
                  },
                ]
              : []),
            ...(lifeEnabled
              ? [
                  {
                    id: 'life' as ActivityFilterId,
                    label: 'Life / Leisure',
                    value: formatMinutesHm(todaySnapshot.life),
                    labelCls: 'text-pink-300',
                    valueCls: 'text-white',
                    borderActive:
                      'border-pink-400/80 shadow-[0_0_24px_-8px_rgba(244,114,182,0.55)]',
                    borderDefault: 'border-zinc-700/75 hover:border-pink-400/65',
                  },
                ]
              : []),
            {
              id: 'all' as ActivityFilterId,
              label: 'Total Logged',
              value: formatMinutesHm(todaySnapshot.accounted),
              subValue: totalTileSub,
              labelCls: 'text-cyan-300',
              valueCls: 'text-cyan-100',
              borderActive: 'border-cyan-400/80 shadow-[0_0_24px_-8px_rgba(34,211,238,0.55)]',
              borderDefault: 'border-zinc-700/75 hover:border-cyan-400/65',
            },
          ];

          const gridCls =
            SNAPSHOT_GRID_CLASSES[snapshotTiles.length] || 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-7';

          return (
            <div className={`relative z-10 grid ${gridCls} gap-3 text-xs`}>
              {snapshotTiles.map((tile) => {
                const isSelectedTile = activityFilter === tile.id;
                return (
                  <button
                    key={tile.label}
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      setActivityFilter(tile.id);
                      setSelectedBucketKey(null);
                    }}
                    className={`text-left px-3.5 py-3 rounded-xl border transition-colors duration-150 cursor-pointer ${
                      isPearlTheme
                        ? 'bg-[#fbf7f9]'
                        : isCosmosTemplate
                        ? 'bg-[#060916]/75'
                        : 'bg-[#090b12]/85'
                    } ${isSelectedTile ? tile.borderActive : tile.borderDefault}`}
                    title={`Click to view ${tile.label} chart`}
                  >
                    <span className={`label-scandi block ${tile.labelCls}`}>{tile.label}</span>
                    <span
                      className={`font-mono text-base sm:text-lg font-bold tabular-nums mt-1 block truncate ${tile.valueCls}`}
                    >
                      {tile.value}
                    </span>
                    {tile.subValue && (
                      <span className="text-[10px] font-mono text-zinc-400 tabular-nums mt-0.5 block truncate">
                        {tile.subValue}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })()}

        {/* Control Row 1: Activity Chips (Left) + Analyzing Channels Selector (Right, directly above Date Today) */}
        <div
          className={`relative flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 ${
            isMoreActivitiesOpen || isDataLensOpen ? 'z-40' : 'z-10'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <div
              role="tablist"
              aria-label="Filter progress by activity"
              className="flex flex-wrap items-center gap-2 min-w-0"
            >
              {visibleActivities.map((act) => {
                const isSelected = activityFilter === act.id;
                return (
                  <button
                    key={act.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    title={act.label}
                    onClick={() => {
                      playDeskClick();
                      setActivityFilter(act.id);
                      setSelectedBucketKey(null);
                    }}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border transition-all duration-150 active:scale-[0.97] max-w-[145px] sm:max-w-[175px] cursor-pointer ${
                      isSelected
                        ? isPearlTheme
                          ? 'bg-[#be123c] text-[#ffffff] border-[#be123c] font-semibold shadow-xs'
                          : 'bg-white text-zinc-950 border-white font-semibold shadow-[0_2px_14px_rgba(255,255,255,0.22)]'
                        : 'bg-zinc-950/60 text-zinc-200 border-zinc-700/80 hover:bg-zinc-900/90 hover:text-white hover:border-zinc-500'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: isSelected && isPearlTheme ? '#ffffff' : act.colorHex }}
                    />
                    <span className="truncate">{act.label}</span>
                  </button>
                );
              })}
            </div>

            {overflowActivities.length > 0 && (
              <div className="relative">
                <button
                  ref={moreActivitiesTriggerRef}
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    setIsCalendarOpen(false);
                    setIsDataLensOpen(false);
                    setIsTemplateMenuOpen(false);
                    setIsMoreActivitiesOpen((o) => !o);
                  }}
                  aria-expanded={isMoreActivitiesOpen}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border bg-zinc-950/75 text-zinc-200 border-zinc-700/80 hover:border-cyan-400/70 hover:text-white transition-colors cursor-pointer"
                >
                  <span>More ({overflowActivities.length})</span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isMoreActivitiesOpen ? 'rotate-180' : ''}`} />
                </button>

                <AnchoredPopover
                  isOpen={isMoreActivitiesOpen}
                  anchorRef={moreActivitiesTriggerRef}
                  onClose={() => setIsMoreActivitiesOpen(false)}
                  align="left"
                  widthPx={288}
                  className="p-2.5 rounded-2xl bg-[var(--surface-panel)] border border-zinc-700/90 shadow-2xl space-y-2"
                >
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={activitySearch}
                      onChange={(e) => setActivitySearch(e.target.value)}
                      placeholder="Search activities..."
                      className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-[var(--surface-well)] border border-zinc-700/80 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                  <div className="max-h-56 overflow-y-auto space-y-1 pr-0.5">
                    {filteredSearchActivities.length > 0 ? (
                      filteredSearchActivities.map((act) => {
                        const isSel = act.id === activityFilter;
                        return (
                          <button
                            key={act.id}
                            type="button"
                            onClick={() => {
                              playDeskClick();
                              setActivityFilter(act.id);
                              setSelectedBucketKey(null);
                              setIsMoreActivitiesOpen(false);
                              setActivitySearch('');
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                              isSel
                                ? 'bg-cyan-500/18 text-white font-semibold'
                                : 'text-zinc-200 hover:bg-zinc-900/70'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: act.colorHex }}
                              />
                              <span className="truncate">{act.label}</span>
                            </div>
                            <span className="text-[10px] font-mono text-zinc-400 shrink-0 tabular-nums">
                              {formatActivityTargetBadge(act)}
                            </span>
                          </button>
                        );
                      })
                    ) : (
                      <div className="py-3 text-center text-[11px] text-zinc-400">No matching activities</div>
                    )}
                  </div>
                </AnchoredPopover>
              </div>
            )}
          </div>

          {/* Analyzing Channels (Data Representation Selector) positioned right above the Date Today bar */}
          <div className="relative self-start lg:self-auto shrink-0">
            <button
              ref={dataLensTriggerRef}
              type="button"
              onClick={() => {
                playDeskClick();
                setIsTemplateMenuOpen(false);
                setIsMoreActivitiesOpen(false);
                setIsCalendarOpen(false);
                setIsDataLensOpen((o) => !o);
              }}
              aria-expanded={isDataLensOpen}
              className={`group flex items-center justify-between gap-2.5 px-3.5 py-1.5 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                dataLensId !== 'summary'
                  ? isPearlTheme
                    ? 'bg-[#fff5f8] border-[#be123c]/65 text-[#2b1624] shadow-xs'
                    : 'bg-gradient-to-r from-emerald-500/14 via-cyan-500/12 to-zinc-950/90 border-emerald-400/50 text-white shadow-[0_0_20px_-10px_rgba(52,211,153,0.55)]'
                  : isPearlTheme
                  ? 'bg-[#fbf7f9] border-[#e6d3dc] text-[#2b1624] hover:border-[#be123c]/60'
                  : 'bg-zinc-950/90 border-zinc-700/85 text-zinc-200 hover:border-emerald-400/55 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <span className="w-5 h-5 rounded-lg bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center shrink-0">
                  <SlidersHorizontal className="w-3 h-3 text-emerald-400" />
                </span>
                <span className="text-zinc-400 whitespace-nowrap">Analyzing channels:</span>
                <span className="font-semibold text-white truncate max-w-[165px]">
                  {representation.lensName}
                </span>
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-zinc-400 shrink-0 transition-transform duration-150 ${
                  isDataLensOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <AnchoredPopover
              isOpen={isDataLensOpen}
              anchorRef={dataLensTriggerRef}
              onClose={() => setIsDataLensOpen(false)}
              align="right"
              widthPx={400}
              maxHeightPx={540}
              className="p-3.5 rounded-2xl bg-[var(--surface-panel)] border border-zinc-700/90 shadow-2xl space-y-3.5"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-800/85">
                <div>
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Analyzing Channels</span>
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Choose a preset view or customize your insight cards
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    setDataLensId('summary');
                  }}
                  className={`px-2 py-1 rounded-lg text-[10px] font-mono border transition-colors cursor-pointer shrink-0 ${
                    dataLensId === 'summary'
                      ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300 font-semibold'
                      : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:text-white'
                  }`}
                >
                  Auto · Summary
                </button>
              </div>

              {/* Presets */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                  Preset Channels
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {PROGRESS_DATA_LENSES.map((lens) => {
                    const isActive = dataLensId === lens.id;
                    return (
                      <button
                        key={lens.id}
                        type="button"
                        onClick={() => {
                          playDeskClick();
                          setDataLensId(lens.id);
                          setIsDataLensOpen(false);
                        }}
                        className={`w-full text-left p-2.5 rounded-xl border transition-all flex items-center justify-between gap-2 cursor-pointer ${
                          isActive
                            ? isPearlTheme
                              ? 'bg-[#fff5f8] border-[#be123c]/70 text-[#2b1624]'
                              : 'bg-zinc-900 border-cyan-400/65 text-white'
                            : 'bg-zinc-950/70 border-zinc-800/80 text-zinc-300 hover:border-zinc-600 hover:text-white'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold">{lens.name}</div>
                          <div className="text-[11px] text-zinc-400 leading-snug mt-0.5">
                            {lens.tagline}
                          </div>
                        </div>
                        {isActive && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Mix */}
              <div className="pt-2 border-t border-zinc-800/85 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                    Custom Mix (Pick 1–4 Metrics)
                  </span>
                  <span className="text-[10px] font-mono text-cyan-300">
                    {dataLensId === 'custom' ? `${customMetrics.length} selected` : 'Click to customize'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {PROGRESS_METRIC_CATALOG.map((m) => {
                    const isIncluded =
                      dataLensId === 'custom'
                        ? customMetrics.includes(m.id)
                        : representation.cards.some((c) => c.id === m.id);
                    const preview = representation.metricValues[m.id];
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleToggleCustomMetric(m.id)}
                        className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                          dataLensId === 'custom' && isIncluded
                            ? isPearlTheme
                              ? 'bg-[#fff5f8] border-[#be123c]/70 text-[#2b1624]'
                              : 'bg-zinc-800/90 border-cyan-400/65 text-white'
                            : isIncluded
                            ? 'bg-zinc-900/90 border-emerald-500/35 text-zinc-100'
                            : 'bg-zinc-950/70 border-zinc-800 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-semibold truncate">{m.label}</span>
                          {dataLensId === 'custom' && isIncluded && (
                            <Check className="w-3 h-3 text-cyan-400 shrink-0" />
                          )}
                        </div>
                        <div className="text-[11px] font-mono font-bold text-emerald-400 truncate mt-0.5 tabular-nums">
                          {preview?.value || '-'}
                        </div>
                        <div className="text-[9px] text-zinc-500 truncate mt-0.5">{m.hint}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </AnchoredPopover>
          </div>
        </div>

        {/* Control Row 2 (Dedicated Row): Timeframe Tabs + Independent Date Mover */}
        <div
          className={`relative flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
            isCalendarOpen ? 'z-30' : 'z-10'
          }`}
        >
          {/* Timeframe Switcher */}
          <div className="flex items-center gap-1 p-1 bg-zinc-950/90 border border-zinc-700/80 rounded-xl overflow-x-auto scrollbar-none">
            {TIMEFRAME_TABS.map((tf) => {
              const isActive = timeframe === tf.id;
              return (
                <button
                  key={tf.id}
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    setTimeframe(tf.id);
                    setSelectedBucketKey(null);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-cyan-400 text-zinc-950 font-bold shadow-[0_0_14px_-2px_rgba(34,211,238,0.65)]'
                      : 'text-zinc-200 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {tf.label}
                </button>
              );
            })}
          </div>

          {/* Independent Date Mover */}
          <div className="relative flex flex-wrap items-center gap-1.5 self-start lg:self-auto">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-950/85 border border-zinc-700/80">
              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  setViewDate((prev) => stepViewDate(prev, timeframe, -1));
                  setSelectedBucketKey(null);
                }}
                aria-label="Previous period"
                title="Previous period"
                className="p-1.5 rounded-lg text-zinc-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <button
                ref={calendarTriggerRef}
                type="button"
                onClick={() => {
                  playDeskClick();
                  const d = parseYmdLocal(viewDate);
                  setCalendarMonth({ year: d.getFullYear(), month: d.getMonth() });
                  setIsMoreActivitiesOpen(false);
                  setIsDataLensOpen(false);
                  setIsTemplateMenuOpen(false);
                  setIsCalendarOpen((o) => !o);
                }}
                aria-expanded={isCalendarOpen}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono font-semibold text-zinc-100 hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
                title="Pick a date"
              >
                <Calendar className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                <span>{formatDateMoverLabel(viewDate, todayYmd, timeframe)}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  setViewDate((prev) => stepViewDate(prev, timeframe, 1));
                  setSelectedBucketKey(null);
                }}
                aria-label="Next period"
                title="Next period"
                className="p-1.5 rounded-lg text-zinc-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                playDeskClick();
                setViewDate(todayYmd);
                setSelectedBucketKey(null);
                setIsCalendarOpen(false);
              }}
              disabled={viewDate === todayYmd}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                viewDate === todayYmd
                  ? 'bg-zinc-900/50 border-zinc-800 text-zinc-500 cursor-default'
                  : 'bg-cyan-500/15 border-cyan-400/45 text-cyan-200 hover:bg-cyan-500/25 cursor-pointer'
              }`}
            >
              Today
            </button>

            <AnchoredPopover
              isOpen={isCalendarOpen}
              anchorRef={calendarTriggerRef}
              onClose={() => setIsCalendarOpen(false)}
              align="right"
              widthPx={264}
              className="p-3 rounded-2xl bg-[var(--surface-panel)] border border-zinc-700/90 shadow-2xl space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setCalendarMonth((prev) => {
                      const dt = new Date(prev.year, prev.month - 1, 1);
                      return { year: dt.getFullYear(), month: dt.getMonth() };
                    })
                  }
                  className="p-1 rounded-lg hover:bg-zinc-800 text-zinc-300 cursor-pointer"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-mono font-semibold text-white">
                  {new Date(calendarMonth.year, calendarMonth.month, 1).toLocaleDateString('en-US', {
                    month: 'long',
                    year: 'numeric',
                  })}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setCalendarMonth((prev) => {
                      const dt = new Date(prev.year, prev.month + 1, 1);
                      return { year: dt.getFullYear(), month: dt.getMonth() };
                    })
                  }
                  className="p-1 rounded-lg hover:bg-zinc-800 text-zinc-300 cursor-pointer"
                  aria-label="Next month"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-mono text-zinc-400">
                {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {calendarDays.map((cell, idx) =>
                  cell ? (
                    <button
                      key={cell.ymd}
                      type="button"
                      onClick={() => {
                        playDeskClick();
                        setViewDate(cell.ymd);
                        setSelectedBucketKey(null);
                        setIsCalendarOpen(false);
                      }}
                      className={`h-7 rounded-lg text-[11px] font-mono tabular-nums transition-colors cursor-pointer ${
                        cell.ymd === viewDate
                          ? 'bg-cyan-400 text-zinc-950 font-bold'
                          : cell.ymd === todayYmd
                          ? 'border border-cyan-400/60 text-cyan-300 font-semibold hover:bg-zinc-800'
                          : 'text-zinc-200 hover:bg-zinc-800'
                      }`}
                    >
                      {cell.day}
                    </button>
                  ) : (
                    <span key={`empty-${idx}`} />
                  )
                )}
              </div>
            </AnchoredPopover>
          </div>
        </div>

        {/* Analyzing Channels Quick Switcher + Representation Insight Cards */}
        <div className="relative z-10 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <SlidersHorizontal className="w-3 h-3 text-emerald-400" />
              <span>Analyzing channels · {representation.lensName}</span>
            </span>

            <div className="flex flex-wrap items-center gap-1">
              {PROGRESS_DATA_LENSES.map((lens) => {
                const isSelectedLens = dataLensId === lens.id;
                const shortLabel =
                  lens.id === 'summary'
                    ? 'Summary'
                    : lens.id === 'effectiveness'
                    ? 'Effectiveness'
                    : lens.id === 'attendance'
                    ? 'Done / Not Done'
                    : 'Focus';
                return (
                  <button
                    key={lens.id}
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      setDataLensId(lens.id);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                      isSelectedLens
                        ? isPearlTheme
                          ? 'bg-[#be123c] text-[#ffffff] border-[#be123c] font-semibold'
                          : 'bg-cyan-400/18 text-cyan-200 border-cyan-400/55 font-semibold'
                        : 'bg-zinc-950/60 text-zinc-400 border-zinc-800/80 hover:text-zinc-200 hover:border-zinc-700'
                    }`}
                  >
                    {shortLabel}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  setIsTemplateMenuOpen(false);
                  setIsDataLensOpen(true);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                  dataLensId === 'custom'
                    ? isPearlTheme
                      ? 'bg-[#be123c] text-[#ffffff] border-[#be123c] font-semibold'
                      : 'bg-emerald-400/18 text-emerald-200 border-emerald-400/55 font-semibold'
                    : 'bg-zinc-950/60 text-zinc-400 border-zinc-800/80 hover:text-zinc-200 hover:border-zinc-700'
                }`}
              >
                {dataLensId === 'custom' ? `Custom (${customMetrics.length})` : 'Customize'}
              </button>
            </div>
          </div>

          <div
            className={`grid grid-cols-1 ${
              representation.cards.length >= 4 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'
            } gap-2.5 sm:gap-3 text-xs`}
          >
            {representation.cards.map((item) => {
              const valueToneCls =
                item.tone === 'positive'
                  ? 'text-emerald-400'
                  : item.tone === 'warning'
                  ? 'text-amber-300'
                  : item.tone === 'accent'
                  ? 'text-cyan-300'
                  : 'text-white';

              return (
                <div
                  key={item.id || item.label}
                  className={`px-4 py-3 rounded-xl border space-y-1.5 transition-colors ${cardSurfaceCls}`}
                >
                  <div className="flex items-center justify-between gap-2 sm:block">
                    <span className="label-scandi text-zinc-400 block shrink-0">{item.label}</span>
                    <span
                      className={`font-mono text-base sm:text-lg font-semibold tabular-nums sm:mt-1 block truncate ${valueToneCls}`}
                    >
                      {item.value}
                    </span>
                  </div>

                  {item.sublabel && (
                    <div className="text-[11px] font-sans text-zinc-400 truncate">
                      {item.sublabel}
                    </div>
                  )}

                  {typeof item.progressPct === 'number' && (
                    <div className="h-1 w-full rounded-full bg-zinc-900 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.min(100, Math.max(0, item.progressPct))}%`,
                          backgroundColor: series.activity.colorHex,
                        }}
                      />
                    </div>
                  )}

                  {item.weekDots && item.weekDots.length === 7 && (
                    <div className="flex items-start gap-1 pt-0.5">
                      {item.weekDots.map((dot) => (
                        <div
                          key={dot.ymd}
                          title={`${dot.dayShort} (${dot.ymd}): ${
                            dot.status === 'done'
                              ? 'Done'
                              : dot.status === 'missed'
                              ? 'Not done'
                              : dot.status === 'open'
                              ? 'Today (Open)'
                              : dot.status === 'rest'
                              ? 'Rest day'
                              : 'Upcoming'
                          }`}
                          className="flex-1 flex flex-col items-center gap-0.5"
                        >
                          <span
                            className={`h-1.5 w-full rounded-full ${
                              dot.status === 'done'
                                ? 'bg-emerald-400'
                                : dot.status === 'missed'
                                ? 'bg-rose-400/55'
                                : dot.status === 'open'
                                ? 'border border-cyan-400/90 bg-transparent'
                                : dot.status === 'rest'
                                ? 'border border-dashed border-zinc-500/85 bg-transparent'
                                : 'bg-zinc-800'
                            }`}
                          />
                          <span className="text-[8px] font-mono text-zinc-500 leading-none">
                            {dot.dayShort.slice(0, 1)}
                          </span>
                          {dot.status === 'open' && (
                            <span className="text-[7px] font-mono font-semibold text-cyan-300 leading-none">
                              Today
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Interactive Graph Canvas with Easy-to-Hover Side Period Arrows */}
        <div className="relative z-10 flex items-stretch gap-1.5 sm:gap-2 group/chart">
          <button
            type="button"
            onClick={() => {
              playDeskClick();
              setViewDate((prev) => stepViewDate(prev, timeframe, -1));
              setSelectedBucketKey(null);
            }}
            aria-label={
              timeframe === 'hours'
                ? 'Previous day'
                : timeframe === 'week'
                ? 'Previous week'
                : timeframe === 'weeks'
                ? 'Previous 8 weeks'
                : timeframe === 'months'
                ? 'Previous month'
                : 'Previous year'
            }
            title={
              timeframe === 'hours'
                ? 'Previous day'
                : timeframe === 'week'
                ? 'Previous week'
                : timeframe === 'weeks'
                ? 'Previous 8 weeks'
                : timeframe === 'months'
                ? 'Previous month'
                : 'Previous year'
            }
            className={`w-7 sm:w-9 shrink-0 self-center h-24 sm:h-32 rounded-xl border flex items-center justify-center transition-all duration-150 active:scale-95 cursor-pointer ${
              isPearlTheme
                ? 'bg-[#fbf7f9]/90 border-[#e6d3dc] text-[#7a5c6d] hover:bg-[#fff1f2] hover:border-[#be123c]/70 hover:text-[#be123c]'
                : 'bg-zinc-950/75 border-zinc-800/85 text-zinc-400 hover:bg-cyan-500/15 hover:border-cyan-400/70 hover:text-cyan-200 hover:shadow-[0_0_16px_-4px_rgba(34,211,238,0.5)]'
            }`}
          >
            <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          <div className="flex-1 min-w-0">
            <ActivityProgressChart
              series={series}
              timeframe={timeframe}
              template={template}
              habits={habits}
              entries={effectiveEntries}
              isCosmicTheme={isCosmosTemplate}
              isPearlTheme={isPearlTheme}
              viewDate={viewDate}
              nowMs={liveTickMs}
              selectedBucketKey={activeBucket?.key || null}
              onSelectBucket={(b) => setSelectedBucketKey(b.key)}
              onSelectActivity={(actId) => {
                playDeskClick();
                setActivityFilter(actId);
                setSelectedBucketKey(null);
              }}
              onChangeTimeframe={(tf) => {
                playDeskClick();
                setTimeframe(tf);
                setSelectedBucketKey(null);
              }}
              onNavigateToActivity={onNavigateToActivity}
            />
          </div>

          <button
            type="button"
            disabled={viewDate >= todayYmd}
            onClick={() => {
              playDeskClick();
              setViewDate((prev) => {
                const next = stepViewDate(prev, timeframe, 1);
                return next > todayYmd ? todayYmd : next;
              });
              setSelectedBucketKey(null);
            }}
            aria-label={
              timeframe === 'hours'
                ? 'Next day'
                : timeframe === 'week'
                ? 'Next week'
                : timeframe === 'weeks'
                ? 'Next 8 weeks'
                : timeframe === 'months'
                ? 'Next month'
                : 'Next year'
            }
            title={
              viewDate >= todayYmd
                ? 'Already at latest period'
                : timeframe === 'hours'
                ? 'Next day'
                : timeframe === 'week'
                ? 'Next week'
                : timeframe === 'weeks'
                ? 'Next 8 weeks'
                : timeframe === 'months'
                ? 'Next month'
                : 'Next year'
            }
            className={`w-7 sm:w-9 shrink-0 self-center h-24 sm:h-32 rounded-xl border flex items-center justify-center transition-all duration-150 ${
              viewDate >= todayYmd
                ? isPearlTheme
                  ? 'bg-[#fbf7f9]/50 border-[#e6d3dc]/60 text-[#c9b0bc] cursor-default'
                  : 'bg-zinc-950/35 border-zinc-800/50 text-zinc-600 cursor-default'
                : isPearlTheme
                ? 'bg-[#fbf7f9]/90 border-[#e6d3dc] text-[#7a5c6d] hover:bg-[#fff1f2] hover:border-[#be123c]/70 hover:text-[#be123c] active:scale-95 cursor-pointer'
                : 'bg-zinc-950/75 border-zinc-800/85 text-zinc-400 hover:bg-cyan-500/15 hover:border-cyan-400/70 hover:text-cyan-200 hover:shadow-[0_0_16px_-4px_rgba(34,211,238,0.5)] active:scale-95 cursor-pointer'
            }`}
          >
            <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>

        {/* Session List + Full 00:00–24:00 Day Strip (sessions only) */}
        <div className="relative z-10 pt-3 border-t border-white/10 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-zinc-100 font-medium">
              {timeframe === 'hours' ? (
                <Clock className="w-3.5 h-3.5 text-cyan-300" />
              ) : (
                <Calendar className="w-3.5 h-3.5 text-cyan-300" />
              )}
              <span>Logged Sessions ({periodSessions.length})</span>
              {activeBucket && selectedBucketKey !== null && (
                <button
                  type="button"
                  onClick={() => setSelectedBucketKey(null)}
                  className="text-[11px] font-mono text-cyan-300 hover:underline cursor-pointer"
                >
                  · Highlighted: {activeBucket.subLabel} (Clear)
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                playDeskClick();
                setSortNewestFirst((s) => !s);
              }}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--surface-well)] border border-zinc-800 text-[11px] font-mono text-zinc-300 hover:text-white hover:border-zinc-600 transition-colors cursor-pointer"
            >
              <ArrowUpDown className="w-3 h-3" />
              <span>{sortNewestFirst ? 'Newest first' : 'Chronological'}</span>
            </button>
          </div>

          {/* Single-day clickable 24h timeline strip (sessions only, 00:00–24:00) */}
          {timeframe === 'hours' && (
            <div className="p-3 rounded-xl bg-[var(--surface-well)] border border-zinc-800/85 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400 tabular-nums">
                <span>00:00</span>
                <span>24h Day Strip · click any block to highlight</span>
                <span>24:00</span>
              </div>

              <div className="relative h-7 rounded-lg bg-zinc-950/65 border border-zinc-800 overflow-hidden">
                {dayStripSessionSegments.map((seg) => {
                  const isSel = highlightedSessionId === seg.entry.id;
                  return (
                    <button
                      key={`seg-${seg.entry.id}`}
                      type="button"
                      onClick={() => {
                        playDeskClick();
                        setHighlightedSessionId(seg.entry.id);
                        setSelectedBucketKey(`h_${seg.startHour}`);
                        const cardEl = document.getElementById(`session-card-${seg.entry.id}`);
                        cardEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                      }}
                      title={seg.label}
                      aria-label={seg.label}
                      className={`absolute inset-y-0.5 rounded-sm cursor-pointer transition-all ${
                        isSel ? 'ring-2 ring-white z-10' : 'hover:brightness-110'
                      }`}
                      style={{
                        left: `${seg.leftPct}%`,
                        width: `${seg.widthPct}%`,
                        backgroundColor: seg.colorHex,
                      }}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* Session Cards */}
          {periodSessions.length > 0 ? (
            <div className="space-y-4">
              {groupedDisplayedSessions.map((group) => (
                <div key={group.dayYmd} className="space-y-2">
                  {timeframe !== 'hours' && (
                    <div className="flex items-center justify-between gap-2 px-1 pt-1">
                      <span className="text-xs font-mono font-semibold text-zinc-300">
                        {group.dayLabel}
                      </span>
                      <span className="text-[11px] font-mono font-semibold text-cyan-300 tabular-nums">
                        {formatSessionGroupSummary(group.items, group.dayTotalMins, habits)}
                      </span>
                    </div>
                  )}
                  <div className="space-y-2">
                    {group.items.map((entry) => renderSessionCard(entry))}
                  </div>
                </div>
              ))}

              {periodSessions.length > 8 && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      setShowAllSessions((prev) => !prev);
                    }}
                    className="px-4 py-2 rounded-xl bg-[var(--surface-well)] border border-zinc-700/80 hover:border-cyan-400/70 text-xs font-semibold text-zinc-200 hover:text-white transition-colors cursor-pointer"
                  >
                    {showAllSessions
                      ? 'Show fewer sessions'
                      : `Show more (${remainingSessionCount} more)`}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="px-4 py-6 rounded-xl bg-[var(--surface-well)] border border-dashed border-zinc-800 text-center space-y-2">
              <div className="text-xs font-semibold text-zinc-200">
                No {series.activity.label.toLowerCase()} logs match this view yet
              </div>
              <p className="text-[11px] font-sans text-zinc-400">
                Switch dates, pick All Activities, or record your first entry on the Desk tab.
              </p>
              {onNavigateToActivity && (
                <div className="pt-1 flex justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      onNavigateToActivity(activityFilter);
                    }}
                    className="px-3.5 py-1.5 rounded-lg text-[11px] font-semibold bg-cyan-500/15 border border-cyan-400/45 text-cyan-200 hover:bg-cyan-500/25 transition-colors cursor-pointer"
                  >
                    Go to {series.activity.id === 'all' ? 'Desk' : series.activity.shortLabel}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Circular Gaming-Growth AI Chatbot Launcher (In Beta · In Testing) inside Progress & Graphs */}
        {rankPulseEnabled && (
          <div className="relative z-10 pt-3 border-t border-white/10">
            <RankPulseChatbot
              entries={entries}
              habits={habits}
              vaultEntries={vaultEntries}
              achievementsCount={achievementsCount}
              profile={fallbackProfile}
              selectedDate={viewDate}
              activeDate={activeDate}
              currentStreak={currentStreak}
              dayOffDates={dayOffDates}
              activeDesk={activeDesk}
              visibility={visibility}
            />
          </div>
        )}
      </div>

      {/* Portal Session "..." Action Menu */}
      <AnchoredPopover
        isOpen={!!openSessionMenuId}
        anchorRef={sessionMenuTriggerRef}
        onClose={() => setOpenSessionMenuId(null)}
        align="right"
        widthPx={192}
        className="p-1 rounded-xl bg-[var(--surface-panel)] border border-zinc-700/90 shadow-2xl space-y-0.5"
      >
        {openSessionMenuId && (
          <>
            {onReassignEntryToPrevDay && (
              <button
                type="button"
                onClick={() => {
                  const targetId = openSessionMenuId;
                  playDeskClick();
                  setOpenSessionMenuId(null);
                  onReassignEntryToPrevDay(targetId);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-cyan-300 hover:bg-cyan-500/15 transition-colors cursor-pointer text-left"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                <span>Move to previous day</span>
              </button>
            )}
            {onDeleteEntry && (
              <button
                type="button"
                onClick={() => {
                  const targetId = openSessionMenuId;
                  playDeskClick();
                  setOpenSessionMenuId(null);
                  onDeleteEntry(targetId);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-rose-400 hover:bg-rose-500/15 transition-colors cursor-pointer text-left"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>Delete</span>
              </button>
            )}
          </>
        )}
      </AnchoredPopover>
    </div>
  );
};
