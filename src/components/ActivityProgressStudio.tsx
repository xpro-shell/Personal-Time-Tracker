import {
  Activity,
  ArrowLeft,
  ArrowUpDown,
  Award,
  BarChart3,
  Bell,
  BellOff,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Heart,
  Info,
  Laptop,
  LayoutTemplate,
  Moon,
  MoreHorizontal,
  Search,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { playDeskClick } from '../lib/audioAlert';
import {
  computeGaps,
  formatMinuteOfDay,
  ProgressPrefs,
  readProgressPrefs,
  writeProgressPrefs,
} from '../lib/gaps';
import {
  findHabitForEntry,
  getEffectiveEntryDurationMinutes,
  getEntryCounterAmount,
  getEntryTrackingMode,
  isNonTimedHabitEntry,
} from '../lib/habitMatching';
import {
  ActiveDeskTelemetry,
  ActivityFilterId,
  ActivityMeta,
  ActivityVisibility,
  buildEffectiveEntriesWithDesk,
  buildProgressSeries,
  computeEfficiencyStats,
  computeEntryEfficiencyPct,
  computeFocusHoursCount,
  computeLongestSession,
  computePlanAdherence,
  computeVsUsual,
  entryMatchesActivity,
  formatMinutesHm,
  getActivityOptions,
  isVirtualDeskEntry,
  ProgressBucket,
  ProgressTemplateId,
  ProgressTimeframe,
} from '../lib/progressAnalytics';
import { getEntryAssignedDate, isEntryOnLocalDate } from '../lib/sessionRollover';
import { TimetablePeriod } from '../lib/timetableAndWorkspace';
import { CustomHabit, TimeEntry, UserProfile, VaultEntry } from '../types/tracker';
import { ActivityProgressChart, PROGRESS_TEMPLATES } from './ActivityProgressChart';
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
    const short = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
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

function renderEntryIcon(type: TimeEntry['type'], colorHex: string) {
  const cls = 'w-3.5 h-3.5 shrink-0';
  if (type === 'study' || type === 'content') return <BookOpen className={cls} style={{ color: colorHex }} />;
  if (type === 'break') return <Coffee className={cls} style={{ color: colorHex }} />;
  if (type === 'sleep') return <Moon className={cls} style={{ color: colorHex }} />;
  if (type === 'life') return <Heart className={cls} style={{ color: colorHex }} />;
  if (type === 'desk') return <Laptop className={cls} style={{ color: colorHex }} />;
  return <Sparkles className={cls} style={{ color: colorHex }} />;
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

  const [timeframe, setTimeframe] = useState<ProgressTimeframe>('hours');
  const [selectedBucketKey, setSelectedBucketKey] = useState<string | null>(null);
  const [isTemplateMenuOpen, setIsTemplateMenuOpen] = useState(false);
  const [isMoreActivitiesOpen, setIsMoreActivitiesOpen] = useState(false);
  const [activitySearch, setActivitySearch] = useState('');
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState<{ year: number; month: number }>(() => {
    const d = parseYmdLocal(selectedDate);
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const [progressPrefs, setProgressPrefs] = useState<ProgressPrefs>(() => readProgressPrefs());
  const [openKpiInfoId, setOpenKpiInfoId] = useState<string | null>(null);
  const [sortNewestFirst, setSortNewestFirst] = useState(false);
  const [showAllSessions, setShowAllSessions] = useState(false);
  const [highlightedSessionId, setHighlightedSessionId] = useState<string | null>(null);
  const [openSessionMenuId, setOpenSessionMenuId] = useState<string | null>(null);
  const [liveTickMs, setLiveTickMs] = useState(() => Date.now());

  const studioRootRef = useRef<HTMLDivElement>(null);
  const templateMenuRef = useRef<HTMLDivElement>(null);
  const moreActivitiesRef = useRef<HTMLDivElement>(null);
  const calendarRef = useRef<HTMLDivElement>(null);

  // Keep live clock updated for Active Desk & current hour/gaps clipping
  useEffect(() => {
    const intervalMs = deskEnabled && activeDesk?.isDeskLoggedIn && !activeDesk.isDeskTimerPaused ? 30000 : 60000;
    const t = window.setInterval(() => setLiveTickMs(Date.now()), intervalMs);
    return () => window.clearInterval(t);
  }, [deskEnabled, activeDesk?.isDeskLoggedIn, activeDesk?.isDeskTimerPaused]);

  // Sync waking-window & Non-Disturb prefs across SettingsPanel and ActivityProgressStudio
  useEffect(() => {
    const syncPrefs = () => setProgressPrefs(readProgressPrefs());
    window.addEventListener('ptt-progress-prefs-changed', syncPrefs);
    window.addEventListener('ptt-data-imported', syncPrefs);
    return () => {
      window.removeEventListener('ptt-progress-prefs-changed', syncPrefs);
      window.removeEventListener('ptt-data-imported', syncPrefs);
    };
  }, []);

  useEffect(() => {
    if (!isTemplateMenuOpen && !isMoreActivitiesOpen && !isCalendarOpen && !openSessionMenuId && !openKpiInfoId) {
      return;
    }
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (isTemplateMenuOpen && templateMenuRef.current && !templateMenuRef.current.contains(target)) {
        setIsTemplateMenuOpen(false);
      }
      if (isMoreActivitiesOpen && moreActivitiesRef.current && !moreActivitiesRef.current.contains(target)) {
        setIsMoreActivitiesOpen(false);
      }
      if (isCalendarOpen && calendarRef.current && !calendarRef.current.contains(target)) {
        setIsCalendarOpen(false);
      }
      if (openSessionMenuId && !(target as HTMLElement)?.closest?.('[data-session-menu-root]')) {
        setOpenSessionMenuId(null);
      }
      if (openKpiInfoId && !(target as HTMLElement)?.closest?.('[data-kpi-info-root]')) {
        setOpenKpiInfoId(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isTemplateMenuOpen, isMoreActivitiesOpen, isCalendarOpen, openSessionMenuId, openKpiInfoId]);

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

  // Reset pagination when scope changes
  useEffect(() => {
    setShowAllSessions(false);
    setHighlightedSessionId(null);
    setOpenSessionMenuId(null);
  }, [viewDate, timeframe, activityFilter]);

  // Quick Daily Snapshot across activities for viewDate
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

    todayItems.forEach((e) => {
      const d = getEntryDurationSafe(e, habits);
      if (e.type === 'desk') deskMins += d;
      else if (e.type === 'study' || e.type === 'content') study += d;
      else if (e.type === 'sleep') sleep += d;
      else if (e.type === 'break') brk += d;
      else if (e.type === 'life') life += d;
      else habitsMins += d;
    });

    const accounted = study + sleep + (breakBankEnabled ? brk : 0) + life + habitsMins;
    return { study, sleep, brk, habitsMins, life, deskMins, accounted, totalCount: todayItems.length };
  }, [effectiveEntries, viewDate, breakBankEnabled, habits]);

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

  // Session awards across periodSessions
  const sessionBadges = useMemo(() => {
    let bestId: string | null = null;
    let bestDur = 0;
    let mostEffId: string | null = null;
    let bestEff = -1;
    const deepIds = new Set<string>();

    for (const entry of periodSessions) {
      const dur = getEntryDurationSafe(entry, habits);
      if (dur >= 15 && dur > bestDur) {
        bestDur = dur;
        bestId = entry.id;
      }
      const eff = computeEntryEfficiencyPct(entry, habits);
      if (eff !== null) {
        if (eff >= 80 && eff > bestEff) {
          bestEff = eff;
          mostEffId = entry.id;
        }
        if (dur >= 45 && eff >= 85) {
          deepIds.add(entry.id);
        }
      }
    }
    return { bestId, mostEffId, deepIds };
  }, [periodSessions, habits]);

  // KPI computations
  const efficiencyStats = useMemo(() => computeEfficiencyStats(periodSessions, habits), [periodSessions, habits]);
  const longestSession = useMemo(() => computeLongestSession(periodSessions, habits), [periodSessions, habits]);
  const focusHoursCount = useMemo(
    () => (timeframe === 'hours' ? computeFocusHoursCount(series.buckets) : 0),
    [timeframe, series.buckets]
  );

  const vsUsual = useMemo(
    () =>
      computeVsUsual({
        entries: effectiveEntries,
        activityFilter,
        habits,
        selectedDate: viewDate,
        visibility,
        nowMs: liveTickMs,
      }),
    [effectiveEntries, activityFilter, habits, viewDate, visibility, liveTickMs]
  );

  const planAdherence = useMemo(
    () => computePlanAdherence(effectiveEntries, viewDate, timetablePeriods, habits),
    [effectiveEntries, viewDate, timetablePeriods, habits]
  );

  const effectiveGoalTarget = useMemo(() => {
    if (timeframe === 'hours') return series.activity.dailyTargetMinutes;
    return series.buckets.reduce((sum, b) => sum + b.targetMinutes, 0) || series.activity.dailyTargetMinutes;
  }, [timeframe, series.activity.dailyTargetMinutes, series.buckets]);

  const effectivenessPct =
    effectiveGoalTarget > 0
      ? Math.min(100, Math.round((series.totalMinutes / effectiveGoalTarget) * 100))
      : 0;

  // Gaps computations (single day + Mon..Sun week up to min(viewDate, today))
  const windowStartMin = progressPrefs.gapStartHour * 60;
  const windowEndMin = progressPrefs.gapEndHour * 60;

  const dayGaps = useMemo(
    () => computeGaps(effectiveEntries, viewDate, windowStartMin, windowEndMin, liveTickMs, habits),
    [effectiveEntries, viewDate, windowStartMin, windowEndMin, liveTickMs, habits]
  );

  const weekGapsData = useMemo(() => {
    const anchor = parseYmdLocal(viewDate);
    const dow = anchor.getDay();
    const diffToMon = dow === 0 ? -6 : 1 - dow;
    const mon = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + diffToMon);
    const capYmd = viewDate < todayYmd ? viewDate : todayYmd;

    let totalGapMinutes = 0;
    const days = Array.from({ length: 7 }).map((_, idx) => {
      const d = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + idx);
      const ymd = formatLocalYMD(d);
      const label = d.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2);
      const res = computeGaps(effectiveEntries, ymd, windowStartMin, windowEndMin, liveTickMs, habits);
      const isIncludedInTotal = ymd <= capYmd;
      if (isIncludedInTotal) {
        totalGapMinutes += res.gapMinutes;
      }
      return {
        ymd,
        label,
        gapMinutes: res.gapMinutes,
        windowMinutes: res.windowMinutes,
        trackedMinutes: res.trackedMinutes,
        isSelected: ymd === viewDate,
        isFuture: ymd > todayYmd,
      };
    });

    return { totalGapMinutes, days };
  }, [effectiveEntries, viewDate, todayYmd, windowStartMin, windowEndMin, liveTickMs, habits]);

  const topThreeGaps = useMemo(() => {
    return dayGaps.gaps
      .slice()
      .sort((a, b) => (b.endMin - b.startMin) - (a.endMin - a.startMin))
      .slice(0, 3);
  }, [dayGaps.gaps]);

  // 24h Waking-Window Timeline Strip segments (sessions + gaps)
  const dayStripSegments = useMemo(() => {
    if (timeframe !== 'hours' || windowEndMin <= windowStartMin) {
      return { sessionSegs: [] as Array<{ entry: TimeEntry; leftPct: number; widthPct: number; colorHex: string; startHour: number; label: string }>, gapSegs: [] as Array<{ startMin: number; endMin: number; leftPct: number; widthPct: number }> };
    }
    const dayStartMs = parseYmdLocal(viewDate).getTime();
    const winSpan = windowEndMin - windowStartMin;

    const gapSegs = dayGaps.gaps.map((g) => ({
      startMin: g.startMin,
      endMin: g.endMin,
      leftPct: ((g.startMin - windowStartMin) / winSpan) * 100,
      widthPct: Math.max(0.6, ((g.endMin - g.startMin) / winSpan) * 100),
    }));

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
      const sMin = Math.max(windowStartMin, sMinRaw);
      const eMin = Math.min(windowEndMin, eMinRaw);
      if (eMin <= sMin) continue;

      const meta = getActivityMetaForEntry(entry, activityOptions, habits);
      sessionSegs.push({
        entry,
        leftPct: ((sMin - windowStartMin) / winSpan) * 100,
        widthPct: Math.max(1.1, ((eMin - sMin) / winSpan) * 100),
        colorHex: meta.colorHex,
        startHour: Math.max(0, Math.min(23, Math.floor(sMin / 60))),
        label: `${entry.topic || meta.label} (${formatMinuteOfDay(sMin)}–${formatMinuteOfDay(eMin)})`,
      });
    }

    return { sessionSegs, gapSegs };
  }, [timeframe, windowStartMin, windowEndMin, viewDate, dayGaps.gaps, periodSessions, activityOptions, habits]);

  const activeTemplateObj =
    PROGRESS_TEMPLATES.find((t) => t.id === template) || PROGRESS_TEMPLATES[0];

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
      return "Daily quota complete — keep sharpening your lead.";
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
    : 'bg-[#090b12]/80 border-zinc-700/75';

  // Helper to render KPI card with 1-sentence (i) tooltip
  const renderKpiTooltip = (id: string, sentence: string) => {
    const isOpen = openKpiInfoId === id;
    return (
      <div className="relative shrink-0" data-kpi-info-root>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setOpenKpiInfoId((prev) => (prev === id ? null : id));
          }}
          title={sentence}
          aria-label={sentence}
          className="p-0.5 rounded text-zinc-400 hover:text-cyan-300 transition-colors cursor-pointer"
        >
          <Info className="w-3.5 h-3.5" />
        </button>
        {isOpen && (
          <div className="absolute right-0 bottom-full mb-1.5 w-52 p-2 rounded-lg bg-[var(--surface-panel)] border border-zinc-700/90 shadow-xl z-30 text-[11px] font-sans text-zinc-200 leading-snug">
            {sentence}
          </div>
        )}
      </div>
    );
  };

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
    const isNonTimed = entryMode === 'counter' || entryMode === 'tick';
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
    const effPct = isNonTimed ? null : computeEntryEfficiencyPct(entry, habits);
    const counterAmount = entryMode === 'counter' ? getEntryCounterAmount(entry) : 0;
    const counterUnit = entry.unit || matchedHabit?.unitLabel || 'units';
    const counterPct =
      entryMode === 'counter' && matchedHabit?.dailyTargetCount
        ? Math.min(999, Math.round((counterAmount / Math.max(1, matchedHabit.dailyTargetCount)) * 100))
        : null;
    const goalSharePct =
      !isNonTimed && meta.dailyTargetMinutes > 0
        ? Math.min(999, Math.round((durMins / meta.dailyTargetMinutes) * 100))
        : null;

    const isBest = !isNonTimed && sessionBadges.bestId === entry.id;
    const isMostEfficient = !isNonTimed && sessionBadges.mostEffId === entry.id;
    const isDeepFocus = !isNonTimed && sessionBadges.deepIds.has(entry.id);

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
                  : entryMode === 'tick'
                  ? 'Done'
                  : formatMinutesHm(durMins)}
              </span>
            </div>

            {/* Metadata row: Efficiency / Manual + Goal Share / Counter / Tick + Earned Badges */}
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono tabular-nums">
              {entryMode === 'counter' ? (
                <>
                  <span className="px-1.5 py-0.5 rounded bg-zinc-800/80 border border-zinc-700/80 text-zinc-300">
                    Counter · 0m timed
                  </span>
                  {counterPct !== null && matchedHabit ? (
                    <span className="px-1.5 py-0.5 rounded bg-zinc-900/75 border border-zinc-800 text-zinc-300">
                      {counterPct}% of {matchedHabit.name}{' '}
                      {matchedHabit.targetFrequency === 'weekly' ? 'weekly goal' : 'goal'} (
                      {matchedHabit.dailyTargetCount} {counterUnit})
                    </span>
                  ) : (
                    <span className="px-1.5 py-0.5 rounded bg-zinc-900/75 border border-zinc-800 text-zinc-300">
                      {meta.label}
                    </span>
                  )}
                </>
              ) : entryMode === 'tick' ? (
                <>
                  <span className="px-1.5 py-0.5 rounded bg-zinc-800/80 border border-zinc-700/80 text-zinc-300">
                    Check-off · 0m timed
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-zinc-900/75 border border-zinc-800 text-zinc-300">
                    {matchedHabit ? `${matchedHabit.name} goal` : meta.label}
                  </span>
                </>
              ) : (
                <>
                  {effPct !== null ? (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/12 border border-emerald-500/30 text-emerald-300">
                      {effPct}% eff
                    </span>
                  ) : entry.source === 'manual' && !isVirtualDesk ? (
                    <span className="px-1.5 py-0.5 rounded bg-zinc-800/80 border border-zinc-700/80 text-zinc-300">
                      Manual
                    </span>
                  ) : null}

                  {goalSharePct !== null && (
                    <span className="px-1.5 py-0.5 rounded bg-zinc-900/75 border border-zinc-800 text-zinc-300">
                      {goalSharePct}% of {meta.shortLabel} goal
                    </span>
                  )}
                </>
              )}

              {isDeepFocus && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-violet-500/15 border border-violet-400/35 text-violet-300">
                  <Zap className="w-2.5 h-2.5" />
                  <span>Deep focus</span>
                </span>
              )}
              {isBest && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/35 text-amber-300">
                  <Award className="w-2.5 h-2.5" />
                  <span>Best session</span>
                </span>
              )}
              {isMostEfficient && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/35 text-cyan-300">
                  <Activity className="w-2.5 h-2.5" />
                  <span>Most efficient</span>
                </span>
              )}
            </div>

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
                onClick={() => {
                  playDeskClick();
                  setOpenSessionMenuId((prev) => (prev === entry.id ? null : entry.id));
                }}
                aria-label="Session actions"
                title="Session actions"
                className="p-1.5 rounded-lg border border-zinc-800 bg-[var(--surface-sub)] text-zinc-300 hover:text-white hover:border-zinc-600 transition-colors cursor-pointer"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {isMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-48 p-1 rounded-xl bg-[var(--surface-panel)] border border-zinc-700/90 shadow-2xl z-30 space-y-0.5">
                  {onReassignEntryToPrevDay && (
                    <button
                      type="button"
                      onClick={() => {
                        playDeskClick();
                        setOpenSessionMenuId(null);
                        onReassignEntryToPrevDay(entry.id);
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
                        playDeskClick();
                        setOpenSessionMenuId(null);
                        onDeleteEntry(entry.id);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-rose-400 hover:bg-rose-500/15 transition-colors cursor-pointer text-left"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              )}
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

        {/* Top Header + Personalized Wish, Non-Disturb Toggle & Template Bar */}
        <div
          className={`relative flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-white/10 ${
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

          {/* Non-Disturb Toggle + Template Bar Dropdown */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                setProgressPrefs((prev) =>
                  writeProgressPrefs({ ...prev, showGapsCard: !prev.showGapsCard })
                );
              }}
              aria-pressed={!progressPrefs.showGapsCard}
              title={
                progressPrefs.showGapsCard
                  ? 'Waking-window gap alerts are visible. Click to switch to Non-Disturb mode.'
                  : 'Non-Disturb mode is active (unlogged gap alerts hidden). Click to show Gaps.'
              }
              className={`interactive-press flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shadow-sm ${
                !progressPrefs.showGapsCard
                  ? isPearlTheme
                    ? 'bg-[#fff1f2] border-[#fda4af] text-[#9f1239] hover:bg-[#ffe4e6]'
                    : isAmoledTheme
                    ? 'bg-black border-white/40 text-white hover:border-white'
                    : 'bg-emerald-500/12 border-emerald-400/45 text-emerald-200 hover:bg-emerald-500/20'
                  : isPearlTheme
                  ? 'bg-[#fbf7f9] border-[#e6d3dc] text-[#5b3f50] hover:border-[#be123c]/50'
                  : 'bg-zinc-900/90 border-zinc-700/80 text-zinc-200 hover:border-amber-400/60 hover:text-white'
              }`}
            >
              {!progressPrefs.showGapsCard ? (
                <>
                  <BellOff className="w-3.5 h-3.5 shrink-0" />
                  <span>Non-Disturb</span>
                </>
              ) : (
                <>
                  <Bell className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>Gaps: On</span>
                </>
              )}
            </button>

            <div className="relative shrink-0" ref={templateMenuRef}>
              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  setIsMoreActivitiesOpen(false);
                  setIsCalendarOpen(false);
                  setIsTemplateMenuOpen((o) => !o);
                }}
                className="interactive-press flex items-center gap-2 px-3.5 py-2 rounded-xl bg-zinc-900/90 hover:bg-zinc-800/90 border border-zinc-600/80 hover:border-cyan-400/70 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shadow-sm"
                title="Choose progress graph template"
              >
                <LayoutTemplate className="w-3.5 h-3.5 text-cyan-300" />
                <span>Template: {activeTemplateObj.name}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-zinc-300 transition-transform ${
                    isTemplateMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isTemplateMenuOpen && (
                <div className="absolute right-0 mt-2 w-80 p-2.5 rounded-2xl bg-[var(--surface-panel)] border border-zinc-700/90 shadow-2xl shadow-black/95 z-30 space-y-1.5">
                  <div className="px-2 py-1 flex items-center justify-between">
                    <span className="label-scandi text-zinc-300">Progress View Templates</span>
                    <span className="text-[10px] font-mono text-cyan-300">Instant switch</span>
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
                        className={`w-full text-left px-3 py-2.5 rounded-xl border transition-all flex items-start justify-between gap-2 cursor-pointer ${
                          isActive
                            ? 'bg-cyan-500/18 border-cyan-400/70 text-white'
                            : 'bg-zinc-950/75 border-zinc-800/90 text-zinc-200 hover:border-zinc-600 hover:text-white'
                        }`}
                      >
                        <div>
                          <div className="text-xs font-semibold flex items-center gap-1.5">
                            <span>{tpl.name}</span>
                            {tpl.id === 'clean-bars' && (
                              <span className="text-[10px] font-mono text-cyan-300 font-normal">
                                · Default
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-sans text-zinc-300 mt-0.5">
                            {tpl.tagline}
                          </div>
                        </div>
                        {isActive && <Check className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Multi-Activity Snapshot Strip (Clickable Filters for viewDate) */}
        {(() => {
          const snapshotTiles = [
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
                    id: (habits[0] ? (`habit:${habits[0].id}` as ActivityFilterId) : 'all'),
                    label: 'Habits',
                    value: formatMinutesHm(todaySnapshot.habitsMins),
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
                      className={`font-mono text-base sm:text-lg font-bold tabular-nums mt-1 block ${tile.valueCls}`}
                    >
                      {tile.value}
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })()}

        {/* Control Row 1: Capped 6 Activity Chips + Searchable "More (N)" Popover */}
        <div
          className={`relative flex flex-wrap items-center gap-2 ${
            isMoreActivitiesOpen ? 'z-30' : 'z-10'
          }`}
        >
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
            <div className="relative" ref={moreActivitiesRef}>
              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  setIsTemplateMenuOpen(false);
                  setIsCalendarOpen(false);
                  setIsMoreActivitiesOpen((o) => !o);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border bg-zinc-950/75 text-zinc-200 border-zinc-700/80 hover:border-cyan-400/70 hover:text-white transition-colors cursor-pointer"
              >
                <span>More ({overflowActivities.length})</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isMoreActivitiesOpen ? 'rotate-180' : ''}`} />
              </button>

              {isMoreActivitiesOpen && (
                <div className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-72 p-2.5 rounded-2xl bg-[var(--surface-panel)] border border-zinc-700/90 shadow-2xl z-30 space-y-2">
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
                            <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                              {formatMinutesHm(act.dailyTargetMinutes)}
                            </span>
                          </button>
                        );
                      })
                    ) : (
                      <div className="py-3 text-center text-[11px] text-zinc-400">No matching activities</div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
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
          <div className="relative flex flex-wrap items-center gap-1.5 self-start lg:self-auto" ref={calendarRef}>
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
                type="button"
                onClick={() => {
                  playDeskClick();
                  const d = parseYmdLocal(viewDate);
                  setCalendarMonth({ year: d.getFullYear(), month: d.getMonth() });
                  setIsTemplateMenuOpen(false);
                  setIsMoreActivitiesOpen(false);
                  setIsCalendarOpen((o) => !o);
                }}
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

            {isCalendarOpen && (
              <div className="absolute right-0 top-full mt-2 w-64 p-3 rounded-2xl bg-[var(--surface-panel)] border border-zinc-700/90 shadow-2xl z-30 space-y-2.5">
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
              </div>
            )}
          </div>
        </div>

        {/* 6 Crisp KPI Cards (with 1-sentence (i) tooltip) */}
        <div
          className={`relative grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3 text-xs ${
            openKpiInfoId ? 'z-30' : 'z-10'
          }`}
        >
          {/* 1. Focus vs goal (includes Focus hours in 24h mode, replacing Goal Hit Periods) */}
          <div className={`p-3.5 rounded-xl border transition-colors ${cardSurfaceCls}`}>
            <div className="flex items-center justify-between gap-1">
              <span className="label-scandi text-zinc-200 truncate">Focus vs goal</span>
              {renderKpiTooltip(
                'focus_goal',
                'Total tracked time in the selected view compared against your target.'
              )}
            </div>
            <span className="font-mono text-lg font-bold text-white tabular-nums mt-1 block">
              {formatMinutesHm(series.totalMinutes)}
            </span>
            <div className="mt-1 flex items-center justify-between gap-1 text-[11px] font-mono text-zinc-400 tabular-nums">
              <span className="truncate">
                {timeframe === 'hours'
                  ? `Focus hours: ${focusHoursCount}/24`
                  : `${series.targetHitCount}/${series.buckets.length} hit`}
              </span>
              <span
                className={
                  series.yesterdayComparison.currentMinutes === 0
                    ? 'text-zinc-400'
                    : series.yesterdayComparison.direction === 'up'
                    ? 'text-emerald-300'
                    : series.yesterdayComparison.direction === 'down'
                    ? 'text-rose-400'
                    : 'text-zinc-300'
                }
                title={series.yesterdayComparison.comparisonLabel}
              >
                {series.yesterdayComparison.currentMinutes === 0
                  ? '-'
                  : series.yesterdayComparison.direction === 'up'
                  ? series.yesterdayComparison.pctChange === null
                    ? '↗ New'
                    : `↗ +${series.yesterdayComparison.pctChange}%`
                  : series.yesterdayComparison.direction === 'down'
                  ? `↘ ${series.yesterdayComparison.pctChange ?? 0}%`
                  : '0%'}
              </span>
            </div>
          </div>

          {/* 2. Efficiency */}
          <div className={`p-3.5 rounded-xl border transition-colors ${cardSurfaceCls}`}>
            <div className="flex items-center justify-between gap-1">
              <span className="label-scandi text-zinc-200 truncate">Efficiency</span>
              {renderKpiTooltip(
                'efficiency',
                'Active focus time divided by elapsed clock time across completed non-manual sessions.'
              )}
            </div>
            <span className="font-mono text-lg font-bold text-emerald-300 tabular-nums mt-1 block">
              {efficiencyStats.pct !== null ? `${efficiencyStats.pct}%` : 'n/a'}
            </span>
            <span className="mt-1 block text-[11px] font-mono text-zinc-400 truncate">
              {efficiencyStats.pct !== null
                ? `${efficiencyStats.qualifyingCount} timed session(s)`
                : 'No non-manual runs'}
            </span>
          </div>

          {/* 3. Effectiveness (+ Plan adherence when timetable has periods on viewDate) */}
          <div className={`p-3.5 rounded-xl border transition-colors ${cardSurfaceCls}`}>
            <div className="flex items-center justify-between gap-1">
              <span className="label-scandi text-zinc-200 truncate">Effectiveness</span>
              {renderKpiTooltip(
                'effectiveness',
                'Goal completion rate for the viewed range, plus timetable plan adherence when planned.'
              )}
            </div>
            <span className="font-mono text-lg font-bold text-cyan-300 tabular-nums mt-1 block">
              {effectivenessPct}%
            </span>
            <span className="mt-1 block text-[11px] font-mono text-zinc-400 truncate tabular-nums">
              {planAdherence
                ? `Plan adherence: ${planAdherence.pct}%`
                : `Goal: ${formatMinutesHm(effectiveGoalTarget)}`}
            </span>
          </div>

          {/* 4. Gaps (respects Non-Disturb toggle) */}
          <div className={`p-3.5 rounded-xl border transition-colors ${cardSurfaceCls}`}>
            <div className="flex items-center justify-between gap-1">
              <span className="label-scandi text-zinc-200 truncate">Gaps</span>
              {renderKpiTooltip(
                'gaps',
                'Unlogged minutes inside your waking window on the selected date. Can be hidden in Non-Disturb mode.'
              )}
            </div>
            {progressPrefs.showGapsCard ? (
              <>
                <span className="font-mono text-lg font-bold text-amber-300 tabular-nums mt-1 block">
                  {formatMinutesHm(dayGaps.gapMinutes)}
                </span>
                <span className="mt-1 block text-[11px] font-mono text-zinc-400 truncate tabular-nums">
                  {dayGaps.windowMinutes > 0
                    ? `${formatMinuteOfDay(windowStartMin)}–${formatMinuteOfDay(windowEndMin)}`
                    : 'No elapsed window'}
                </span>
              </>
            ) : (
              <>
                <span className="font-mono text-base sm:text-lg font-bold text-emerald-300 mt-1 block truncate">
                  Non-Disturb
                </span>
                <button
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    setProgressPrefs((prev) =>
                      writeProgressPrefs({ ...prev, showGapsCard: true })
                    );
                  }}
                  className="mt-1 block text-[11px] font-mono text-zinc-400 hover:text-cyan-300 truncate cursor-pointer text-left"
                >
                  Gaps hidden · Tap to show
                </button>
              </>
            )}
          </div>

          {/* 5. Longest focus */}
          <div className={`p-3.5 rounded-xl border transition-colors ${cardSurfaceCls}`}>
            <div className="flex items-center justify-between gap-1">
              <span className="label-scandi text-zinc-200 truncate">Longest focus</span>
              {renderKpiTooltip(
                'longest',
                'Duration of your single longest session in the viewed period and filter.'
              )}
            </div>
            <span className="font-mono text-lg font-bold text-violet-300 tabular-nums mt-1 block">
              {longestSession ? formatMinutesHm(longestSession.minutes) : 'None'}
            </span>
            <span className="mt-1 block text-[11px] font-mono text-zinc-400 truncate">
              {longestSession
                ? longestSession.entry.topic || longestSession.entry.type
                : 'No logs yet'}
            </span>
          </div>

          {/* 6. vs usual */}
          <div className={`p-3.5 rounded-xl border transition-colors ${cardSurfaceCls}`}>
            <div className="flex items-center justify-between gap-1">
              <span className="label-scandi text-zinc-200 truncate">vs usual</span>
              {renderKpiTooltip(
                'vs_usual',
                'Compares the selected day against the average of the previous 4 matching weekdays.'
              )}
            </div>
            <span
              className={`font-mono text-lg font-bold tabular-nums mt-1 block ${
                !vsUsual.hasHistory || vsUsual.currentMinutes === 0
                  ? 'text-zinc-400'
                  : vsUsual.direction === 'up'
                  ? 'text-emerald-300'
                  : vsUsual.direction === 'down'
                  ? 'text-rose-400'
                  : 'text-zinc-200'
              }`}
            >
              {!vsUsual.hasHistory || vsUsual.currentMinutes === 0
                ? '-'
                : vsUsual.direction === 'up'
                ? vsUsual.pctChange === null
                  ? '↗ New'
                  : `↗ +${vsUsual.pctChange}%`
                : vsUsual.direction === 'down'
                ? `↘ ${vsUsual.pctChange ?? 0}%`
                : '0%'}
            </span>
            <span className="mt-1 block text-[11px] font-mono text-zinc-400 truncate tabular-nums">
              {vsUsual.hasHistory
                ? `4-wk avg ${formatMinutesHm(vsUsual.baselineMinutes)}`
                : 'No prior history'}
            </span>
          </div>
        </div>

        {/* Interactive Graph Canvas */}
        <div className="relative z-10">
          <ActivityProgressChart
            series={series}
            timeframe={timeframe}
            template={template}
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
          />
        </div>

        {/* Waking-Window Gaps Card + 7-Day Mini Bars + Window Settings (Hidden in Non-Disturb mode) */}
        {progressPrefs.showGapsCard && (
          <div className="relative z-10 p-4 rounded-xl bg-[var(--surface-well)] border border-zinc-800/90 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-semibold text-white">Unlogged Waking-Window Gaps</h4>
                <p className="text-[11px] font-sans text-zinc-400">
                  Tracks open unlogged windows for {viewDate} and week-to-date
                </p>
              </div>

              {/* Waking-window settings persisted in ptt_progress_prefs_v1 */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[11px] font-mono text-zinc-400">Waking window:</span>
                <select
                  aria-label="Waking window start hour"
                  value={progressPrefs.gapStartHour}
                  onChange={(e) => {
                    const nextStart = Number(e.target.value);
                    const nextEnd =
                      progressPrefs.gapEndHour <= nextStart
                        ? Math.min(24, nextStart + 1)
                        : progressPrefs.gapEndHour;
                    setProgressPrefs(
                      writeProgressPrefs({ ...progressPrefs, gapStartHour: nextStart, gapEndHour: nextEnd })
                    );
                  }}
                  className="px-2 py-1 rounded-lg bg-[var(--surface-sub)] border border-zinc-700/80 text-xs font-mono text-zinc-100 focus:outline-none focus:border-cyan-400 cursor-pointer"
                >
                  {Array.from({ length: 23 }).map((_, h) => (
                    <option key={h} value={h}>
                      {String(h).padStart(2, '0')}:00
                    </option>
                  ))}
                </select>
                <span className="text-zinc-500">→</span>
                <select
                  aria-label="Waking window end hour"
                  value={progressPrefs.gapEndHour}
                  onChange={(e) => {
                    const nextEnd = Number(e.target.value);
                    const nextStart =
                      progressPrefs.gapStartHour >= nextEnd
                        ? Math.max(0, nextEnd - 1)
                        : progressPrefs.gapStartHour;
                    setProgressPrefs(
                      writeProgressPrefs({ ...progressPrefs, gapStartHour: nextStart, gapEndHour: nextEnd })
                    );
                  }}
                  className="px-2 py-1 rounded-lg bg-[var(--surface-sub)] border border-zinc-700/80 text-xs font-mono text-zinc-100 focus:outline-none focus:border-cyan-400 cursor-pointer"
                >
                  {Array.from({ length: 24 }).map((_, i) => {
                    const h = i + 1;
                    return (
                      <option key={h} value={h} disabled={h <= progressPrefs.gapStartHour}>
                        {String(h).padStart(2, '0')}:00
                      </option>
                    );
                  })}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    setProgressPrefs((prev) =>
                      writeProgressPrefs({ ...prev, showGapsCard: false })
                    );
                  }}
                  title="Switch to Non-Disturb mode to hide gap alerts"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-zinc-700/80 bg-[var(--surface-sub)] text-[11px] font-medium text-zinc-300 hover:text-white hover:border-zinc-500 transition-colors cursor-pointer"
                >
                  <BellOff className="w-3 h-3" />
                  <span>Hide</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              {/* Totals & Largest Gap */}
              <div className="md:col-span-5 grid grid-cols-3 gap-2.5 text-xs">
                <div className="p-2.5 rounded-lg bg-[var(--surface-sub)] border border-zinc-800/80">
                  <span className="label-scandi text-zinc-400 block">Day Gaps</span>
                  <span className="font-mono text-sm font-bold text-amber-300 tabular-nums mt-0.5 block">
                    {formatMinutesHm(dayGaps.gapMinutes)}
                  </span>
                  <span className="text-[10px] font-mono text-zinc-400 tabular-nums">
                    Tracked {formatMinutesHm(dayGaps.trackedMinutes)}
                  </span>
                </div>

                <div className="p-2.5 rounded-lg bg-[var(--surface-sub)] border border-zinc-800/80">
                  <span className="label-scandi text-zinc-400 block">Week Gaps</span>
                  <span className="font-mono text-sm font-bold text-zinc-100 tabular-nums mt-0.5 block">
                    {formatMinutesHm(weekGapsData.totalGapMinutes)}
                  </span>
                  <span className="text-[10px] font-mono text-zinc-400">Mon → Selected</span>
                </div>

                <div className="p-2.5 rounded-lg bg-[var(--surface-sub)] border border-zinc-800/80">
                  <span className="label-scandi text-zinc-400 block">Largest</span>
                  <span className="font-mono text-sm font-bold text-rose-300 tabular-nums mt-0.5 block truncate">
                    {dayGaps.largestGap
                      ? formatMinutesHm(dayGaps.largestGap.endMin - dayGaps.largestGap.startMin)
                      : '0m'}
                  </span>
                  <span className="text-[10px] font-mono text-zinc-400 tabular-nums truncate block">
                    {dayGaps.largestGap
                      ? `${formatMinuteOfDay(dayGaps.largestGap.startMin)}–${formatMinuteOfDay(dayGaps.largestGap.endMin)}`
                      : 'No gaps'}
                  </span>
                </div>
              </div>

              {/* 7 Tiny Mon-Sun Bars */}
              <div className="md:col-span-4 flex items-end gap-1.5 h-16 px-2 py-1.5 rounded-lg bg-[var(--surface-sub)] border border-zinc-800/80">
                {weekGapsData.days.map((d) => {
                  const ratio =
                    d.windowMinutes > 0
                      ? Math.round((d.gapMinutes / d.windowMinutes) * 100)
                      : 0;
                  const barPct = d.isFuture ? 4 : d.gapMinutes > 0 ? Math.max(12, ratio) : 6;
                  return (
                    <button
                      key={d.ymd}
                      type="button"
                      onClick={() => {
                        playDeskClick();
                        setViewDate(d.ymd);
                        setSelectedBucketKey(null);
                      }}
                      title={`${d.ymd}: ${d.isFuture ? 'Upcoming' : `${formatMinutesHm(d.gapMinutes)} gap`}`}
                      className="flex-1 h-full flex flex-col justify-end items-center gap-1 cursor-pointer"
                    >
                      <div
                        className={`w-full max-w-[20px] rounded-t transition-all ${
                          d.isFuture
                            ? 'bg-zinc-800/50'
                            : d.isSelected
                            ? 'bg-amber-400 ring-1 ring-amber-300'
                            : d.gapMinutes > 0
                            ? 'bg-amber-400/55 hover:bg-amber-400/80'
                            : 'bg-emerald-500/45'
                        }`}
                        style={{ height: `${barPct}%` }}
                      />
                      <span
                        className={`text-[9px] font-mono leading-none ${
                          d.isSelected ? 'text-white font-bold' : 'text-zinc-400'
                        }`}
                      >
                        {d.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Top 3 Gap Ranges for Selected Day */}
              <div className="md:col-span-3 space-y-1 text-[11px] font-mono">
                <span className="label-scandi text-zinc-400 block">Top Day Ranges</span>
                {topThreeGaps.length > 0 ? (
                  topThreeGaps.map((g, idx) => (
                    <div
                      key={`${g.startMin}-${g.endMin}-${idx}`}
                      className="flex items-center justify-between gap-2 text-zinc-200 tabular-nums"
                    >
                      <span>
                        {formatMinuteOfDay(g.startMin)}–{formatMinuteOfDay(g.endMin)}
                      </span>
                      <span className="text-amber-300 font-semibold">
                        {formatMinutesHm(g.endMin - g.startMin)}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="text-zinc-400 font-sans">No open gaps in this window</div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Phase 4: Premium Session List + 24h Waking-Window Day Strip */}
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

          {/* Single-day clickable waking-window timeline strip (sessions + hatched gaps) */}
          {timeframe === 'hours' && (
            <div className="p-3 rounded-xl bg-[var(--surface-well)] border border-zinc-800/85 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400 tabular-nums">
                <span>{formatMinuteOfDay(windowStartMin)}</span>
                <span>Waking Day Strip · click any block to highlight</span>
                <span>{formatMinuteOfDay(windowEndMin)}</span>
              </div>

              <div className="relative h-7 rounded-lg bg-zinc-950/65 border border-zinc-800 overflow-hidden">
                {/* Hatched gap blocks (only shown when Non-Disturb is off) */}
                {progressPrefs.showGapsCard &&
                  dayStripSegments.gapSegs.map((g, idx) => (
                    <div
                      key={`gap-${idx}`}
                      onClick={() => {
                        setSelectedBucketKey(`h_${Math.floor(g.startMin / 60)}`);
                        setHighlightedSessionId(null);
                      }}
                      title={`Unlogged gap: ${formatMinuteOfDay(g.startMin)}–${formatMinuteOfDay(g.endMin)} (${formatMinutesHm(g.endMin - g.startMin)})`}
                      className="absolute inset-y-0.5 rounded-sm cursor-pointer opacity-60 hover:opacity-90 transition-opacity"
                      style={{
                        left: `${g.leftPct}%`,
                        width: `${g.widthPct}%`,
                        backgroundImage: isPearlTheme
                          ? 'repeating-linear-gradient(45deg, rgba(190,18,60,0.08), rgba(190,18,60,0.08) 4px, transparent 4px, transparent 8px)'
                          : 'repeating-linear-gradient(45deg, rgba(251,191,36,0.16), rgba(251,191,36,0.16) 4px, transparent 4px, transparent 8px)',
                      }}
                    />
                  ))}

                {/* Session blocks colored by activity */}
                {dayStripSegments.sessionSegs.map((seg) => {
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

          {/* Session Cards (no fixed height scroll trap!) */}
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
                        {formatMinutesHm(group.dayTotalMins)}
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
            <div className="px-4 py-6 rounded-xl bg-[var(--surface-well)] border border-dashed border-zinc-800 text-center space-y-1">
              <div className="text-xs font-semibold text-zinc-200">
                No logged sessions match this view yet
              </div>
              <p className="text-[11px] font-sans text-zinc-400">
                Try switching dates, picking All Activities, or start tracking on the Desk tab.
              </p>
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
    </div>
  );
};
