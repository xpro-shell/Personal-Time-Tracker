import {
  AlertTriangle,
  Bell,
  BellOff,
  BookOpen,
  Calendar,
  Check,
  Clock,
  Coffee,
  Columns3,
  Copy,
  Crosshair,
  Edit3,
  GripVertical,
  Heart,
  Layers,
  LayoutList,
  Moon,
  Plus,
  Sparkles,
  Sunrise,
  Sun,
  Sunset,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  playDeskClick,
  playEarnedChime,
  playReminderPreset,
} from '../lib/audioAlert';
import { formatLocalYMD, isValidYmd, parseLocalYmd } from '../lib/sessionRollover';
import {
  assignTimelineOverlapLanes,
  clampMinutesToBounds,
  computePeriodActualMinutes,
  CustomSoundClip,
  findOverlappingPeriodIds,
  formatDurationCompact,
  formatMinutesAsHHMM,
  getPeriodDurationMinutes,
  getPeriodsForDate,
  getTodayOccurrenceKey,
  parseHHMMToMinutes,
  ReminderSoundPreset,
  snapMinutesTo15,
  TIMETABLE_TEMPLATES,
  TimetableCategory,
  TimetableColor,
  TimetableLayoutId,
  TimetablePeriod,
  TimetableState,
} from '../lib/timetableAndWorkspace';
import { CustomHabit, TimeEntry } from '../types/tracker';
import {
  ActivityBankChip,
  buildActivityBankChips,
  TIMETABLE_COLOR_CHOICES,
  TimetableActivityBank,
  TimetableQuickEditPopover,
} from './TimetableActivityBank';

interface TimetableSectionProps {
  timetableState: TimetableState;
  selectedDate: string;
  currentSystemDate: string;
  habits: CustomHabit[];
  entries?: TimeEntry[];
  timetableAlertsEnabled: boolean;
  onToggleTimetableAlerts: () => void;
  reminderSound?: ReminderSoundPreset;
  customReminderSound?: CustomSoundClip | null;
  onChangeReminderSound?: (preset: ReminderSoundPreset) => void;
  onOpenReminderSoundSettings?: () => void;
  onChangeLayout: (layout: TimetableLayoutId) => void;
  onChangeDayBounds: (dayStartHour: number, dayEndHour: number) => void;
  onUpsertPeriod: (period: TimetablePeriod) => void;
  onDeletePeriod: (periodId: string) => void;
  onApplyTemplate: (templateId: string, mode?: 'replace' | 'add') => void;
  onTogglePeriodComplete: (occurrenceKey: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  isCosmicTheme?: boolean;
  isAmoledTheme?: boolean;
  isPearlTheme?: boolean;
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Mon..Sun

const COLOR_STYLES: Record<
  TimetableColor,
  {
    surface: string;
    border: string;
    accentText: string;
    dot: string;
    button: string;
  }
> = {
  emerald: {
    surface: 'bg-gradient-to-br from-emerald-950/60 to-zinc-950/90 hover:from-emerald-950/80',
    border: 'border-emerald-500/40',
    accentText: 'text-emerald-300',
    dot: 'bg-emerald-400',
    button: 'bg-emerald-400 text-zinc-950 hover:bg-emerald-300',
  },
  cyan: {
    surface: 'bg-gradient-to-br from-cyan-950/60 to-[#060d14]/90 hover:from-cyan-950/80',
    border: 'border-cyan-500/40',
    accentText: 'text-cyan-300',
    dot: 'bg-cyan-400',
    button: 'bg-cyan-400 text-zinc-950 hover:bg-cyan-300',
  },
  amber: {
    surface: 'bg-gradient-to-br from-amber-950/60 to-zinc-950/90 hover:from-amber-950/80',
    border: 'border-amber-500/40',
    accentText: 'text-amber-300',
    dot: 'bg-amber-400',
    button: 'bg-amber-400 text-zinc-950 hover:bg-amber-300',
  },
  violet: {
    surface: 'bg-gradient-to-br from-violet-950/65 via-[#130926]/85 to-fuchsia-950/40 hover:from-violet-950/85',
    border: 'border-violet-400/45',
    accentText: 'text-violet-300',
    dot: 'bg-violet-400',
    button: 'bg-violet-400 text-zinc-950 hover:bg-violet-300',
  },
  rose: {
    surface: 'bg-gradient-to-br from-rose-950/60 to-[#14080e]/90 hover:from-rose-950/80',
    border: 'border-rose-500/40',
    accentText: 'text-rose-300',
    dot: 'bg-rose-400',
    button: 'bg-rose-400 text-zinc-950 hover:bg-rose-300',
  },
  white: {
    surface: 'bg-black hover:bg-zinc-950',
    border: 'border-white/35',
    accentText: 'text-white',
    dot: 'bg-white',
    button: 'bg-white text-black hover:bg-zinc-200',
  },
  gold: {
    surface: 'bg-gradient-to-br from-[#231807]/95 via-[#140e05]/95 to-amber-950/45 hover:brightness-110',
    border: 'border-amber-400/50',
    accentText: 'text-amber-200',
    dot: 'bg-amber-300',
    button: 'bg-amber-300 text-zinc-950 hover:bg-amber-200',
  },
  royal: {
    surface: 'bg-gradient-to-br from-[#240a18]/95 via-[#140610]/95 to-amber-950/35 hover:brightness-110',
    border: 'border-yellow-400/45',
    accentText: 'text-amber-200',
    dot: 'bg-yellow-300',
    button: 'bg-yellow-300 text-zinc-950 hover:bg-yellow-200',
  },
  synth: {
    surface: 'bg-gradient-to-br from-fuchsia-950/75 via-[#120624]/95 to-cyan-950/55 hover:brightness-110',
    border: 'border-pink-400/55',
    accentText: 'text-pink-300',
    dot: 'bg-pink-400',
    button: 'bg-pink-400 text-zinc-950 hover:bg-pink-300',
  },
  solar: {
    surface: 'bg-gradient-to-br from-yellow-950/55 via-[#0e131d]/95 to-amber-950/45 hover:brightness-110',
    border: 'border-yellow-400/55',
    accentText: 'text-yellow-300',
    dot: 'bg-yellow-400',
    button: 'bg-yellow-400 text-zinc-950 hover:bg-yellow-300',
  },
  cosmic: {
    surface: 'bg-gradient-to-br from-[#0a0f2c]/95 via-[#130a2b]/95 to-cyan-950/45 hover:brightness-110',
    border: 'border-indigo-400/55',
    accentText: 'text-indigo-200',
    dot: 'bg-indigo-400',
    button: 'bg-indigo-400 text-zinc-950 hover:bg-indigo-300',
  },
};

const PEARL_COLOR_STYLES: Record<
  TimetableColor,
  {
    surface: string;
    border: string;
    accentText: string;
    dot: string;
    button: string;
  }
> = {
  emerald: {
    surface: 'bg-[#ecfdf5] hover:bg-[#d1fae5]',
    border: 'border-[#a7f3d0]',
    accentText: 'text-[#065f46]',
    dot: 'bg-[#059669]',
    button: 'bg-[#047857] text-[#ffffff] hover:bg-[#065f46]',
  },
  cyan: {
    surface: 'bg-[#ecfeff] hover:bg-[#cffafe]',
    border: 'border-[#a5f3fc]',
    accentText: 'text-[#155e75]',
    dot: 'bg-[#0e7490]',
    button: 'bg-[#0e7490] text-[#ffffff] hover:bg-[#155e75]',
  },
  amber: {
    surface: 'bg-[#fffbeb] hover:bg-[#fef3c7]',
    border: 'border-[#fde68a]',
    accentText: 'text-[#92400e]',
    dot: 'bg-[#b45309]',
    button: 'bg-[#b45309] text-[#ffffff] hover:bg-[#92400e]',
  },
  violet: {
    surface: 'bg-[#f5f3ff] hover:bg-[#ede9fe]',
    border: 'border-[#ddd6fe]',
    accentText: 'text-[#5b21b6]',
    dot: 'bg-[#6d28d9]',
    button: 'bg-[#6d28d9] text-[#ffffff] hover:bg-[#5b21b6]',
  },
  rose: {
    surface: 'bg-[#fff1f2] hover:bg-[#ffe4e6]',
    border: 'border-[#fecdd3]',
    accentText: 'text-[#9f1239]',
    dot: 'bg-[#be123c]',
    button: 'bg-[#be123c] text-[#ffffff] hover:bg-[#9f1239]',
  },
  white: {
    surface: 'bg-[#ffffff] hover:bg-[#fbf7f9]',
    border: 'border-[#e6d3dc]',
    accentText: 'text-[#2b1624]',
    dot: 'bg-[#be123c]',
    button: 'bg-[#2b1624] text-[#ffffff] hover:bg-[#3f2235]',
  },
  gold: {
    surface: 'bg-[#fefce8] hover:bg-[#fef9c3]',
    border: 'border-[#fde68a]',
    accentText: 'text-[#854d0e]',
    dot: 'bg-[#b45309]',
    button: 'bg-[#92400e] text-[#ffffff] hover:bg-[#78350f]',
  },
  royal: {
    surface: 'bg-[#fdf2f8] hover:bg-[#fce7f3]',
    border: 'border-[#fbcfe8]',
    accentText: 'text-[#9d174d]',
    dot: 'bg-[#be185d]',
    button: 'bg-[#9d174d] text-[#ffffff] hover:bg-[#831843]',
  },
  synth: {
    surface: 'bg-[#fdf4ff] hover:bg-[#fae8ff]',
    border: 'border-[#f5d0fe]',
    accentText: 'text-[#86198f]',
    dot: 'bg-[#a21caf]',
    button: 'bg-[#86198f] text-[#ffffff] hover:bg-[#701a75]',
  },
  solar: {
    surface: 'bg-[#fefce8] hover:bg-[#fef08a]',
    border: 'border-[#fde047]',
    accentText: 'text-[#854d0e]',
    dot: 'bg-[#a16207]',
    button: 'bg-[#854d0e] text-[#ffffff] hover:bg-[#713f12]',
  },
  cosmic: {
    surface: 'bg-[#eef2ff] hover:bg-[#e0e7ff]',
    border: 'border-[#c7d2fe]',
    accentText: 'text-[#3730a3]',
    dot: 'bg-[#4338ca]',
    button: 'bg-[#3730a3] text-[#ffffff] hover:bg-[#312e81]',
  },
};

const CATEGORY_OPTIONS: Array<{ id: TimetableCategory; label: string }> = [
  { id: 'study', label: 'Focus / Study' },
  { id: 'break', label: 'Break' },
  { id: 'habit', label: 'Habit / Practice' },
  { id: 'sleep', label: 'Sleep / Rest' },
  { id: 'life', label: 'Life / Errand' },
  { id: 'custom', label: 'Custom Block' },
];

const DURATION_CHIPS = [20, 30, 45, 60, 90, 120];

const REMINDER_LEAD_OPTIONS: Array<{ value: number | null; label: string }> = [
  { value: null, label: 'Off' },
  { value: 0, label: 'At start' },
  { value: 5, label: '5m before' },
  { value: 10, label: '10m before' },
  { value: 15, label: '15m before' },
];

const TIMETABLE_COLOR_HEX: Record<TimetableColor, string> = {
  emerald: '#34d399',
  cyan: '#22d3ee',
  amber: '#fbbf24',
  violet: '#c084fc',
  rose: '#fb7185',
  white: '#e4e4e7',
  gold: '#fcd34d',
  royal: '#fde047',
  synth: '#f472b6',
  solar: '#facc15',
  cosmic: '#818cf8',
};

const PEARL_TIMETABLE_COLOR_HEX: Record<TimetableColor, string> = {
  emerald: '#059669',
  cyan: '#0e7490',
  amber: '#b45309',
  violet: '#6d28d9',
  rose: '#be123c',
  white: '#2b1624',
  gold: '#b45309',
  royal: '#be185d',
  synth: '#a21caf',
  solar: '#a16207',
  cosmic: '#4338ca',
};

function renderPeriodCategoryIcon(category: TimetableCategory, className = 'w-3 h-3 shrink-0'): React.ReactNode {
  switch (category) {
    case 'study':
      return <BookOpen className={className} />;
    case 'break':
      return <Coffee className={className} />;
    case 'habit':
      return <Sparkles className={className} />;
    case 'sleep':
      return <Moon className={className} />;
    case 'life':
      return <Heart className={className} />;
    default:
      return <Layers className={className} />;
  }
}

function formatHourLabel(hour24: number): string {
  const h = ((hour24 % 24) + 24) % 24;
  if (h === 0) return '12 AM';
  if (h < 12) return `${h} AM`;
  if (h === 12) return '12 PM';
  return `${h - 12} PM`;
}

export const TimetableSection: React.FC<TimetableSectionProps> = ({
  timetableState,
  selectedDate,
  currentSystemDate,
  habits,
  entries = [],
  timetableAlertsEnabled,
  onToggleTimetableAlerts,
  reminderSound = 'chime',
  customReminderSound = null,
  onChangeReminderSound,
  onOpenReminderSoundSettings,
  onChangeLayout,
  onChangeDayBounds,
  onUpsertPeriod,
  onDeletePeriod,
  onApplyTemplate,
  onTogglePeriodComplete,
  onUndo,
  onRedo,
  isCosmicTheme = false,
  isAmoledTheme = false,
  isPearlTheme = false,
}) => {
  const paletteMap = isPearlTheme ? PEARL_COLOR_STYLES : COLOR_STYLES;
  const colorHexMap = isPearlTheme ? PEARL_TIMETABLE_COLOR_HEX : TIMETABLE_COLOR_HEX;
  const [weeklyColWidthPx, setWeeklyColWidthPx] = useState(112);
  const [nowClock, setNowClock] = useState(() => new Date());
  const [isTemplateMenuOpen, setIsTemplateMenuOpen] = useState(false);
  const [isSoundMenuOpen, setIsSoundMenuOpen] = useState(false);
  const [pendingTemplateId, setPendingTemplateId] = useState<string | null>(null);
  const [timelineZoom, setTimelineZoom] = useState<'compact' | 'normal' | 'tall'>('normal');
  const [templatePopoverPos, setTemplatePopoverPos] = useState<{
    top: number;
    left: number;
    maxHeight: number;
  } | null>(null);
  const [soundPopoverPos, setSoundPopoverPos] = useState<{
    top: number;
    left: number;
  } | null>(null);

  // Interactive Drag & Drop / Quick Edit state (Phase 4)
  const [armedChip, setArmedChip] = useState<ActivityBankChip | null>(null);
  const [selectedPeriodId, setSelectedPeriodId] = useState<string | null>(null);
  const [quickEditState, setQuickEditState] = useState<{
    periodId: string;
    targetDow: number;
  } | null>(null);
  const [dragPreview, setDragPreview] = useState<{
    mode: 'chip' | 'move' | 'resize' | 'remove';
    layout: 'timeline' | 'weekly';
    dow: number;
    startMins: number;
    endMins: number;
    title: string;
    color: TimetableColor;
    clientX: number;
    clientY: number;
  } | null>(null);

  const timelineColumnsRef = useRef<HTMLDivElement | null>(null);
  const weeklyColumnsRef = useRef<HTMLDivElement | null>(null);
  const desktopBankRef = useRef<HTMLElement | null>(null);
  const mobileBankDropRef = useRef<HTMLDivElement | null>(null);
  const templateBtnRef = useRef<HTMLButtonElement | null>(null);
  const emptyTemplateBtnRef = useRef<HTMLButtonElement | null>(null);
  const templatePopoverRef = useRef<HTMLDivElement | null>(null);
  const soundBtnRef = useRef<HTMLButtonElement | null>(null);
  const soundPopoverRef = useRef<HTMLDivElement | null>(null);
  const nowMarkerRef = useRef<HTMLDivElement | null>(null);
  const suppressClickRef = useRef(false);

  const dragSessionRef = useRef<{
    mode: 'chip' | 'move' | 'resize';
    layout: 'timeline' | 'weekly';
    startX: number;
    startY: number;
    hasMoved: boolean;
    chip?: ActivityBankChip;
    period?: TimetablePeriod;
    sourceDow: number;
    originalStartMins: number;
    originalDurationMins: number;
    grabOffsetMins: number;
  } | null>(null);
  const latestPreviewRef = useRef<typeof dragPreview>(null);

  // Modal state for Add / Modify Period (clean blank user-authored defaults)
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftCategory, setDraftCategory] = useState<TimetableCategory>('study');
  const [draftHabitId, setDraftHabitId] = useState<string>('');
  const [draftStart, setDraftStart] = useState('09:00');
  const [draftEnd, setDraftEnd] = useState('10:00');
  const [draftColor, setDraftColor] = useState<TimetableColor>('emerald');
  const [draftReminder, setDraftReminder] = useState<number | null>(null);
  const [draftDays, setDraftDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [draftSpecificDate, setDraftSpecificDate] = useState<string>('');
  const [draftNote, setDraftNote] = useState('');

  useEffect(() => {
    const id = window.setInterval(() => setNowClock(new Date()), 15000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const el = weeklyColumnsRef.current;
    if (!el || timetableState.layout !== 'weekly') return;
    const measure = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 0) setWeeklyColWidthPx(w / 7);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [timetableState.layout]);

  const updateTemplatePopoverPos = useCallback(() => {
    const btn = templateBtnRef.current;
    if (!btn || typeof window === 'undefined') return;
    const rect = btn.getBoundingClientRect();
    const popW = Math.min(390, window.innerWidth - 24);
    const spaceBelow = window.innerHeight - rect.bottom - 16;
    const maxHeight = Math.max(240, Math.min(480, spaceBelow >= 240 ? spaceBelow : window.innerHeight - 32));
    const top =
      spaceBelow >= 240
        ? rect.bottom + 8
        : Math.max(12, Math.min(rect.top - maxHeight - 8, window.innerHeight - maxHeight - 12));
    const left = Math.max(12, Math.min(window.innerWidth - popW - 12, rect.right - popW));
    setTemplatePopoverPos({ top, left, maxHeight });
  }, []);

  const updateSoundPopoverPos = useCallback(() => {
    const btn = soundBtnRef.current;
    if (!btn || typeof window === 'undefined') return;
    const rect = btn.getBoundingClientRect();
    const popW = Math.min(280, window.innerWidth - 24);
    const left = Math.max(12, Math.min(window.innerWidth - popW - 12, rect.left));
    const top = Math.min(window.innerHeight - 280, rect.bottom + 8);
    setSoundPopoverPos({ top: Math.max(12, top), left });
  }, []);

  useEffect(() => {
    if (!isTemplateMenuOpen) return;
    updateTemplatePopoverPos();
    const onResizeOrScroll = () => updateTemplatePopoverPos();
    const onDocPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        templatePopoverRef.current?.contains(target) ||
        templateBtnRef.current?.contains(target) ||
        emptyTemplateBtnRef.current?.contains(target)
      ) {
        return;
      }
      setIsTemplateMenuOpen(false);
    };
    window.addEventListener('resize', onResizeOrScroll);
    window.addEventListener('scroll', onResizeOrScroll);
    document.addEventListener('pointerdown', onDocPointerDown);
    return () => {
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll);
      document.removeEventListener('pointerdown', onDocPointerDown);
    };
  }, [isTemplateMenuOpen, updateTemplatePopoverPos]);

  useEffect(() => {
    if (!isSoundMenuOpen) return;
    updateSoundPopoverPos();
    const onResizeOrScroll = () => updateSoundPopoverPos();
    const onDocPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (soundPopoverRef.current?.contains(target) || soundBtnRef.current?.contains(target)) {
        return;
      }
      setIsSoundMenuOpen(false);
    };
    window.addEventListener('resize', onResizeOrScroll);
    window.addEventListener('scroll', onResizeOrScroll);
    document.addEventListener('pointerdown', onDocPointerDown);
    return () => {
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll);
      document.removeEventListener('pointerdown', onDocPointerDown);
    };
  }, [isSoundMenuOpen, updateSoundPopoverPos]);

  const activityBankChips = useMemo(() => buildActivityBankChips(habits), [habits]);

  const quickEditPeriod = useMemo(
    () =>
      quickEditState
        ? timetableState.periods.find((p) => p.id === quickEditState.periodId) || null
        : null,
    [timetableState.periods, quickEditState]
  );

  const periodsForSelectedDate = useMemo(
    () => getPeriodsForDate(timetableState.periods, selectedDate),
    [timetableState.periods, selectedDate]
  );

  const totalPlannedMinsToday = useMemo(
    () => periodsForSelectedDate.reduce((acc, p) => acc + getPeriodDurationMinutes(p), 0),
    [periodsForSelectedDate]
  );

  // Phase 5: Read-only Planned vs Actual overlap calculation per period (never mutates entries)
  const actualMinutesByPeriodId = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of periodsForSelectedDate) {
      map.set(p.id, computePeriodActualMinutes(p, selectedDate, entries));
    }
    return map;
  }, [periodsForSelectedDate, selectedDate, entries]);

  const totalActualMinsToday = useMemo(() => {
    let total = 0;
    for (const p of periodsForSelectedDate) {
      total += actualMinutesByPeriodId.get(p.id) || 0;
    }
    return total;
  }, [periodsForSelectedDate, actualMinutesByPeriodId]);

  const completedSet = useMemo(
    () => new Set(timetableState.completedOccurrenceKeys),
    [timetableState.completedOccurrenceKeys]
  );

  const isViewingToday = selectedDate === currentSystemDate;
  const isPastDate = isValidYmd(selectedDate) && isValidYmd(currentSystemDate) && selectedDate < currentSystemDate;
  const nowMinutesOfDay = nowClock.getHours() * 60 + nowClock.getMinutes();

  const handleRequestApplyTemplate = (templateId: string) => {
    setIsTemplateMenuOpen(false);
    if (timetableState.periods.length === 0) {
      playEarnedChime();
      onApplyTemplate(templateId, 'replace');
      return;
    }
    playDeskClick();
    setPendingTemplateId(templateId);
  };

  const { activePeriod, nextPeriod, nextStartsInMins } = useMemo(() => {
    if (!isViewingToday || periodsForSelectedDate.length === 0) {
      return {
        activePeriod: null as TimetablePeriod | null,
        nextPeriod: periodsForSelectedDate[0] || null,
        nextStartsInMins: null as number | null,
      };
    }

    let current: TimetablePeriod | null = null;
    let upcoming: TimetablePeriod | null = null;
    let upcomingDelta: number | null = null;

    for (const p of periodsForSelectedDate) {
      const startM = parseHHMMToMinutes(p.startTime);
      const dur = getPeriodDurationMinutes(p);
      const endM = startM + dur;
      if (nowMinutesOfDay >= startM && nowMinutesOfDay < endM) {
        current = p;
      } else if (startM > nowMinutesOfDay && upcoming === null) {
        upcoming = p;
        upcomingDelta = startM - nowMinutesOfDay;
      }
    }

    return { activePeriod: current, nextPeriod: upcoming, nextStartsInMins: upcomingDelta };
  }, [isViewingToday, periodsForSelectedDate, nowMinutesOfDay]);

  const openCreatePeriod = (opts?: { startTime?: string; dayOfWeek?: number; onlyThisDate?: boolean }) => {
    playDeskClick();
    const fallbackStart = opts?.startTime || formatMinutesAsHHMM(Math.ceil((nowMinutesOfDay + 15) / 30) * 30);
    const startMins = parseHHMMToMinutes(fallbackStart);
    const endStr = formatMinutesAsHHMM(startMins + 60);

    setEditingId(null);
    setDraftTitle('');
    setDraftCategory('study');
    setDraftHabitId('');
    setDraftStart(fallbackStart);
    setDraftEnd(endStr);
    setDraftColor('emerald');
    setDraftReminder(null);
    if (opts?.onlyThisDate) {
      setDraftSpecificDate(selectedDate);
      setDraftDays([]);
    } else if (typeof opts?.dayOfWeek === 'number') {
      setDraftSpecificDate('');
      setDraftDays([opts.dayOfWeek]);
    } else {
      const selDow = isValidYmd(selectedDate) ? parseLocalYmd(selectedDate).getDay() : new Date().getDay();
      setDraftSpecificDate('');
      setDraftDays([selDow]);
    }
    setDraftNote('');
    setEditorOpen(true);
  };

  const openEditPeriod = (period: TimetablePeriod) => {
    playDeskClick();
    setEditingId(period.id);
    setDraftTitle(period.title);
    setDraftCategory(period.category);
    setDraftHabitId(period.linkedHabitId || '');
    setDraftStart(period.startTime);
    setDraftEnd(period.endTime);
    setDraftColor(period.color);
    setDraftReminder(period.reminderMinutesBefore);
    setDraftDays(period.days || []);
    setDraftSpecificDate(period.specificDate || '');
    setDraftNote(period.note || '');
    setEditorOpen(true);
  };

  const handleSavePeriod = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = draftTitle.trim() || 'Focus Block';
    const nextPeriodObj: TimetablePeriod = {
      id: editingId || `tt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: cleanTitle,
      category: draftCategory,
      ...(draftCategory === 'habit' && draftHabitId ? { linkedHabitId: draftHabitId } : {}),
      startTime: draftStart || '09:00',
      endTime: draftEnd || '10:00',
      days: draftSpecificDate ? [] : draftDays.length > 0 ? draftDays : [0, 1, 2, 3, 4, 5, 6],
      ...(draftSpecificDate ? { specificDate: draftSpecificDate } : {}),
      color: draftColor,
      reminderMinutesBefore: draftReminder,
      ...(draftNote.trim() ? { note: draftNote.trim() } : {}),
    };
    playEarnedChime();
    onUpsertPeriod(nextPeriodObj);
    setEditorOpen(false);
  };

  const handleDuplicatePeriod = () => {
    const startMins = parseHHMMToMinutes(draftEnd);
    const dur = Math.max(15, getPeriodDurationMinutes({ startTime: draftStart, endTime: draftEnd }));
    const copyObj: TimetablePeriod = {
      id: `tt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: `${draftTitle.trim() || 'Period'} (Copy)`,
      category: draftCategory,
      ...(draftCategory === 'habit' && draftHabitId ? { linkedHabitId: draftHabitId } : {}),
      startTime: draftEnd,
      endTime: formatMinutesAsHHMM(startMins + dur),
      days: draftSpecificDate ? [] : draftDays.length > 0 ? draftDays : [0, 1, 2, 3, 4, 5, 6],
      ...(draftSpecificDate ? { specificDate: draftSpecificDate } : {}),
      color: draftColor,
      reminderMinutesBefore: draftReminder,
      ...(draftNote.trim() ? { note: draftNote.trim() } : {}),
    };
    playEarnedChime();
    onUpsertPeriod(copyObj);
    setEditorOpen(false);
  };

  const applyDurationToDraft = (mins: number) => {
    playDeskClick();
    const startM = parseHHMMToMinutes(draftStart);
    setDraftEnd(formatMinutesAsHHMM(startM + mins));
  };

  const toggleDaySelection = (dow: number) => {
    setDraftSpecificDate('');
    setDraftDays((prev) =>
      prev.includes(dow) ? prev.filter((d) => d !== dow) : [...prev, dow]
    );
  };

  const cardSurfaceClass = isPearlTheme
    ? 'bg-[#ffffff] border-[#f0e2e9]'
    : isAmoledTheme
    ? 'bg-black border-white/20'
    : isCosmicTheme
    ? 'bg-[#070a18]/80 border-violet-400/25'
    : 'bg-gradient-to-br from-[#0e141b] via-[#121216] to-[#111218] border-cyan-500/20';

  const hoursRange = useMemo(() => {
    const startH = Math.max(0, Math.min(12, timetableState.dayStartHour));
    const endH = Math.max(startH + 4, Math.min(24, timetableState.dayEndHour));
    const hrs: number[] = [];
    for (let h = startH; h < endH; h++) hrs.push(h);
    return { startH, endH, hrs };
  }, [timetableState.dayStartHour, timetableState.dayEndHour]);

  const HOUR_HEIGHT_PX = timelineZoom === 'compact' ? 44 : timelineZoom === 'tall' ? 78 : 56;
  const WEEKLY_HOUR_HEIGHT_PX = timelineZoom === 'compact' ? 36 : timelineZoom === 'tall' ? 58 : 44;
  const totalTimelineHeight = hoursRange.hrs.length * HOUR_HEIGHT_PX;
  const totalWeeklyHeight = hoursRange.hrs.length * WEEKLY_HOUR_HEIGHT_PX;
  const nowMarkerTopPx =
    ((nowMinutesOfDay - hoursRange.startH * 60) / 60) * HOUR_HEIGHT_PX;
  const showNowMarker =
    isViewingToday &&
    nowMinutesOfDay >= hoursRange.startH * 60 &&
    nowMinutesOfDay <= hoursRange.endH * 60;

  const canUndo = timetableState.historyPast.length > 0;
  const canRedo = timetableState.historyFuture.length > 0;

  const timelineOverlaps = useMemo(
    () => findOverlappingPeriodIds(periodsForSelectedDate),
    [periodsForSelectedDate]
  );
  const timelineLanes = useMemo(
    () => assignTimelineOverlapLanes(periodsForSelectedDate),
    [periodsForSelectedDate]
  );

  // Group periods for Day Blocks layout
  const dayBlocksGrouped = useMemo(() => {
    const morning: TimetablePeriod[] = [];
    const afternoon: TimetablePeriod[] = [];
    const evening: TimetablePeriod[] = [];
    for (const p of periodsForSelectedDate) {
      const m = parseHHMMToMinutes(p.startTime);
      if (m < 12 * 60) morning.push(p);
      else if (m < 17 * 60) afternoon.push(p);
      else evening.push(p);
    }
    return { morning, afternoon, evening };
  }, [periodsForSelectedDate]);

  const selectedDow = isValidYmd(selectedDate)
    ? parseLocalYmd(selectedDate).getDay()
    : new Date().getDay();

  // Clear armed chip & quick-edit when switching away from interactive grids
  useEffect(() => {
    if (timetableState.layout !== 'timeline' && timetableState.layout !== 'weekly') {
      setArmedChip(null);
      setDragPreview(null);
      dragSessionRef.current = null;
      latestPreviewRef.current = null;
    }
  }, [timetableState.layout]);

  const createPeriodFromChip = useCallback(
    (
      chip: ActivityBankChip,
      startMins: number,
      endMins: number,
      targetDow: number,
      layoutMode: 'timeline' | 'weekly'
    ): TimetablePeriod => {
      const minM = hoursRange.startH * 60;
      const maxM = hoursRange.endH * 60;
      const safeDur = Math.max(15, endMins - startMins);
      const clampedStart = clampMinutesToBounds(startMins, minM, Math.max(minM, maxM - 15));
      const clampedEnd = Math.min(maxM, Math.max(clampedStart + 15, clampedStart + safeDur));

      return {
        id: `tt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: chip.title,
        category: chip.category,
        ...(chip.linkedHabitId ? { linkedHabitId: chip.linkedHabitId } : {}),
        startTime: formatMinutesAsHHMM(clampedStart),
        endTime: formatMinutesAsHHMM(clampedEnd),
        days: layoutMode === 'weekly' ? [targetDow] : [],
        ...(layoutMode === 'timeline' ? { specificDate: selectedDate } : {}),
        color: chip.color,
        reminderMinutesBefore: 5,
      };
    },
    [hoursRange.startH, hoursRange.endH, selectedDate]
  );

  const buildMovedOrResizedPeriod = useCallback(
    (
      period: TimetablePeriod,
      startMins: number,
      endMins: number,
      sourceDow: number,
      targetDow: number,
      layoutMode: 'timeline' | 'weekly'
    ): TimetablePeriod => {
      const next: TimetablePeriod = {
        ...period,
        startTime: formatMinutesAsHHMM(startMins),
        endTime: formatMinutesAsHHMM(endMins),
        days: [...(period.days || [])],
      };

      if (layoutMode === 'weekly' && targetDow !== sourceDow) {
        if (next.specificDate) {
          delete next.specificDate;
          next.days = [targetDow];
        } else if (next.days.length <= 1) {
          next.days = [targetDow];
        } else {
          const replaced = next.days.map((d) => (d === sourceDow ? targetDow : d));
          next.days = Array.from(new Set(replaced));
        }
      }
      return next;
    },
    []
  );

  const computeDragPreviewFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const session = dragSessionRef.current;
      if (!session) return null;

      // Check drag-back-to-bank removal drop zone when moving an existing period
      if (session.mode === 'move' && session.period) {
        const dropTargets = [desktopBankRef.current, mobileBankDropRef.current];
        for (const targetEl of dropTargets) {
          if (!targetEl) continue;
          const bRect = targetEl.getBoundingClientRect();
          if (
            bRect.width > 0 &&
            bRect.height > 0 &&
            clientX >= bRect.left &&
            clientX <= bRect.right &&
            clientY >= bRect.top &&
            clientY <= bRect.bottom
          ) {
            return {
              mode: 'remove' as const,
              layout: session.layout,
              dow: session.sourceDow,
              startMins: session.originalStartMins,
              endMins: session.originalStartMins + session.originalDurationMins,
              title: session.period.title,
              color: session.period.color,
              clientX,
              clientY,
            };
          }
        }
      }

      const minM = hoursRange.startH * 60;
      const maxM = hoursRange.endH * 60;
      const container =
        session.layout === 'weekly' ? weeklyColumnsRef.current : timelineColumnsRef.current;
      const hourPx = session.layout === 'weekly' ? WEEKLY_HOUR_HEIGHT_PX : HOUR_HEIGHT_PX;
      if (!container) return null;

      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;

      if (session.mode === 'chip') {
        const insideX = clientX >= rect.left - 24 && clientX <= rect.right + 24;
        const insideY = clientY >= rect.top - 24 && clientY <= rect.bottom + 24;
        if (!insideX || !insideY) return null;
      }

      let dow = session.sourceDow;
      if (session.layout === 'weekly') {
        const colW = rect.width / 7;
        const colIdx = Math.max(0, Math.min(6, Math.floor((clientX - rect.left) / colW)));
        dow = WEEKDAY_ORDER[colIdx];
      }

      const relY = Math.max(0, Math.min(rect.height, clientY - rect.top));
      const rawMins = minM + (relY / hourPx) * 60;

      if (session.mode === 'chip' && session.chip) {
        const dur = Math.max(15, session.chip.defaultMins);
        const startMins = clampMinutesToBounds(
          snapMinutesTo15(rawMins),
          minM,
          Math.max(minM, maxM - 15)
        );
        const endMins = Math.min(maxM, startMins + dur);
        return {
          mode: 'chip' as const,
          layout: session.layout,
          dow,
          startMins,
          endMins: Math.max(startMins + 15, endMins),
          title: session.chip.title,
          color: session.chip.color,
          clientX,
          clientY,
        };
      }

      if (session.mode === 'move' && session.period) {
        const dur = Math.max(15, session.originalDurationMins);
        const targetStart = snapMinutesTo15(rawMins - session.grabOffsetMins);
        const startMins = clampMinutesToBounds(targetStart, minM, Math.max(minM, maxM - dur));
        const endMins = Math.min(maxM, startMins + dur);
        return {
          mode: 'move' as const,
          layout: session.layout,
          dow,
          startMins,
          endMins,
          title: session.period.title,
          color: session.period.color,
          clientX,
          clientY,
        };
      }

      if (session.mode === 'resize' && session.period) {
        const startMins = session.originalStartMins;
        const targetEnd = snapMinutesTo15(rawMins);
        const endMins = Math.max(startMins + 15, Math.min(maxM, targetEnd));
        return {
          mode: 'resize' as const,
          layout: session.layout,
          dow: session.sourceDow,
          startMins,
          endMins,
          title: session.period.title,
          color: session.period.color,
          clientX,
          clientY,
        };
      }

      return null;
    },
    [hoursRange.startH, hoursRange.endH, HOUR_HEIGHT_PX, WEEKLY_HOUR_HEIGHT_PX]
  );

  // Attach global pointermove / pointerup / pointercancel / Esc handlers during drag
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session) return;

      if (!session.hasMoved) {
        const dx = e.clientX - session.startX;
        const dy = e.clientY - session.startY;
        if (Math.hypot(dx, dy) < 6) return;
        session.hasMoved = true;
        setArmedChip(null);
      }

      const nextPreview = computeDragPreviewFromPointer(e.clientX, e.clientY);
      latestPreviewRef.current = nextPreview;
      setDragPreview(nextPreview);
    };

    const finishDrag = (commit: boolean) => {
      const session = dragSessionRef.current;
      const preview = latestPreviewRef.current;
      dragSessionRef.current = null;
      latestPreviewRef.current = null;
      setDragPreview(null);

      if (!session) return;

      if (!session.hasMoved) {
        if (commit && session.mode === 'chip' && session.chip) {
          playDeskClick();
          const clickedChip = session.chip;
          setArmedChip((prev) => (prev?.key === clickedChip.key ? null : clickedChip));
        }
        return;
      }

      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 120);

      if (!commit || !preview) return;

      if (preview.mode === 'remove' && session.period) {
        playDeskClick();
        onDeletePeriod(session.period.id);
        setSelectedPeriodId((curr) => (curr === session.period?.id ? null : curr));
        setQuickEditState((curr) => (curr?.periodId === session.period?.id ? null : curr));
        return;
      }

      if (session.mode === 'chip' && session.chip) {
        const created = createPeriodFromChip(
          session.chip,
          preview.startMins,
          preview.endMins,
          preview.dow,
          session.layout
        );
        playEarnedChime();
        onUpsertPeriod(created);
        setSelectedPeriodId(created.id);
        setQuickEditState({ periodId: created.id, targetDow: preview.dow });
      } else if (
        (session.mode === 'move' || session.mode === 'resize') &&
        session.period
      ) {
        const updated = buildMovedOrResizedPeriod(
          session.period,
          preview.startMins,
          preview.endMins,
          session.sourceDow,
          preview.dow,
          session.layout
        );
        const changed =
          updated.startTime !== session.period.startTime ||
          updated.endTime !== session.period.endTime ||
          JSON.stringify(updated.days) !== JSON.stringify(session.period.days) ||
          updated.specificDate !== session.period.specificDate;
        if (changed) {
          playEarnedChime();
          onUpsertPeriod(updated);
          setSelectedPeriodId(updated.id);
          setQuickEditState({ periodId: updated.id, targetDow: preview.dow });
        }
      }
    };

    const handlePointerUp = () => finishDrag(true);
    const handlePointerCancel = () => finishDrag(false);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (dragSessionRef.current) {
          e.preventDefault();
          finishDrag(false);
          return;
        }
        if (armedChip) setArmedChip(null);
        if (quickEditState) setQuickEditState(null);
        if (isTemplateMenuOpen) setIsTemplateMenuOpen(false);
        if (isSoundMenuOpen) setIsSoundMenuOpen(false);
        if (editorOpen) setEditorOpen(false);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [
    armedChip,
    quickEditState,
    isTemplateMenuOpen,
    isSoundMenuOpen,
    editorOpen,
    computeDragPreviewFromPointer,
    createPeriodFromChip,
    buildMovedOrResizedPeriod,
    onUpsertPeriod,
    onDeletePeriod,
  ]);

  const handleChipPointerDown = useCallback(
    (chip: ActivityBankChip, e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const layoutMode = timetableState.layout === 'weekly' ? 'weekly' : 'timeline';
      dragSessionRef.current = {
        mode: 'chip',
        layout: layoutMode,
        startX: e.clientX,
        startY: e.clientY,
        hasMoved: false,
        chip,
        sourceDow: selectedDow,
        originalStartMins: 0,
        originalDurationMins: chip.defaultMins,
        grabOffsetMins: 0,
      };
    },
    [timetableState.layout, selectedDow]
  );

  const handlePeriodPointerDown = useCallback(
    (
      mode: 'move' | 'resize',
      period: TimetablePeriod,
      sourceDow: number,
      layoutMode: 'timeline' | 'weekly',
      e: React.PointerEvent<HTMLElement>
    ) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.stopPropagation();

      const startM = parseHHMMToMinutes(period.startTime);
      const durM = getPeriodDurationMinutes(period);
      const container =
        layoutMode === 'weekly' ? weeklyColumnsRef.current : timelineColumnsRef.current;
      const hourPx = layoutMode === 'weekly' ? WEEKLY_HOUR_HEIGHT_PX : HOUR_HEIGHT_PX;
      let grabOffsetMins = 0;
      if (container && mode === 'move') {
        const rect = container.getBoundingClientRect();
        const relY = e.clientY - rect.top;
        const pointerMins = hoursRange.startH * 60 + (relY / hourPx) * 60;
        grabOffsetMins = Math.max(0, Math.min(durM, pointerMins - startM));
      }

      dragSessionRef.current = {
        mode,
        layout: layoutMode,
        startX: e.clientX,
        startY: e.clientY,
        hasMoved: false,
        period,
        sourceDow,
        originalStartMins: startM,
        originalDurationMins: durM,
        grabOffsetMins,
      };
    },
    [hoursRange.startH, HOUR_HEIGHT_PX, WEEKLY_HOUR_HEIGHT_PX]
  );

  const handlePeriodKeyDown = useCallback(
    (
      period: TimetablePeriod,
      sourceDow: number,
      layoutMode: 'timeline' | 'weekly',
      e: React.KeyboardEvent<HTMLElement>
    ) => {
      if (e.target !== e.currentTarget) return;
      const minM = hoursRange.startH * 60;
      const maxM = hoursRange.endH * 60;
      const startM = parseHHMMToMinutes(period.startTime);
      const durM = getPeriodDurationMinutes(period);

      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const delta = e.key === 'ArrowUp' ? -15 : 15;
        const nextStart = clampMinutesToBounds(startM + delta, minM, Math.max(minM, maxM - durM));
        const nextEnd = Math.min(maxM, nextStart + durM);
        if (nextStart !== startM) {
          playDeskClick();
          const updated = buildMovedOrResizedPeriod(
            period,
            nextStart,
            nextEnd,
            sourceDow,
            sourceDow,
            layoutMode
          );
          onUpsertPeriod(updated);
          setSelectedPeriodId(updated.id);
          setQuickEditState({ periodId: updated.id, targetDow: sourceDow });
        }
      } else if (layoutMode === 'weekly' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        const idx = WEEKDAY_ORDER.indexOf(sourceDow);
        if (idx === -1) return;
        const nextIdx = Math.max(0, Math.min(6, idx + (e.key === 'ArrowLeft' ? -1 : 1)));
        const targetDow = WEEKDAY_ORDER[nextIdx];
        if (targetDow !== sourceDow) {
          playDeskClick();
          const updated = buildMovedOrResizedPeriod(
            period,
            startM,
            startM + durM,
            sourceDow,
            targetDow,
            'weekly'
          );
          onUpsertPeriod(updated);
          setSelectedPeriodId(updated.id);
          setQuickEditState({ periodId: updated.id, targetDow });
        }
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        playDeskClick();
        setSelectedPeriodId(period.id);
        setQuickEditState({ periodId: period.id, targetDow: sourceDow });
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        playDeskClick();
        onDeletePeriod(period.id);
        setSelectedPeriodId(null);
        setQuickEditState(null);
      }
    },
    [hoursRange.startH, hoursRange.endH, buildMovedOrResizedPeriod, onUpsertPeriod, onDeletePeriod]
  );

  const handleSlotClick = useCallback(
    (startMins: number, targetDow: number, layoutMode: 'timeline' | 'weekly') => {
      if (suppressClickRef.current) return;
      if (armedChip) {
        const created = createPeriodFromChip(
          armedChip,
          startMins,
          startMins + armedChip.defaultMins,
          targetDow,
          layoutMode
        );
        playEarnedChime();
        onUpsertPeriod(created);
        setArmedChip(null);
        setSelectedPeriodId(created.id);
        setQuickEditState({ periodId: created.id, targetDow });
        return;
      }
      openCreatePeriod({
        startTime: formatMinutesAsHHMM(startMins),
        ...(layoutMode === 'weekly' ? { dayOfWeek: targetDow } : {}),
      });
    },
    [armedChip, createPeriodFromChip, onUpsertPeriod]
  );

  return (
    <div className={`studio-card studio-card-static relative rounded-2xl border p-5 sm:p-6 space-y-5 ${cardSurfaceClass}`}>
      {/* Header Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-zinc-800/80">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
              Daily Timetable &amp; Built-In Alerts
            </h3>
          </div>
          <p className="text-xs font-sans text-zinc-400">
            Plan your day and get reminders. Track time with your normal timers.
          </p>
          {/* Quiet Zero-Pill Metadata Line */}
          <div className="flex flex-wrap items-center gap-2 text-xs font-sans text-zinc-400 tabular-nums">
            <span>
              {periodsForSelectedDate.length}{' '}
              {periodsForSelectedDate.length === 1 ? 'period' : 'periods'} on {selectedDate}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {isViewingToday ? 'Today' : selectedDate}: planned{' '}
              {formatDurationCompact(totalPlannedMinsToday)}, done{' '}
              {formatDurationCompact(totalActualMinsToday)}
            </span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onToggleTimetableAlerts();
              }}
              className={`inline-flex items-center gap-1 transition-colors cursor-pointer ${
                timetableAlertsEnabled
                  ? 'text-emerald-300 hover:text-emerald-200'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
              title="Toggle built-in timetable reminders"
            >
              {timetableAlertsEnabled ? (
                <Bell className="w-3.5 h-3.5" />
              ) : (
                <BellOff className="w-3.5 h-3.5" />
              )}
              <span>{timetableAlertsEnabled ? 'Alerts on' : 'Alerts off'}</span>
            </button>
            <button
              ref={soundBtnRef}
              type="button"
              onClick={() => {
                playDeskClick();
                setIsTemplateMenuOpen(false);
                setIsSoundMenuOpen((v) => !v);
              }}
              className="inline-flex items-center gap-1 text-zinc-400 hover:text-cyan-300 transition-colors cursor-pointer"
              title="Reminder sound preset & custom sound"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span className="capitalize">
                {reminderSound === 'custom' && customReminderSound
                  ? customReminderSound.name.slice(0, 12)
                  : reminderSound}
              </span>
            </button>
            {isViewingToday && activePeriod && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5 text-cyan-300 font-medium">
                  <span>
                    Now: {activePeriod.title} ({activePeriod.startTime}–{activePeriod.endTime})
                  </span>
                </span>
              </>
            )}
            {isViewingToday && !activePeriod && nextPeriod && nextStartsInMins !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-300 font-medium">
                  Next: {nextPeriod.title} in {formatDurationCompact(nextStartsInMins)}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Controls: Layout Switcher + Zoom + Undo/Redo + Templates Popover + Add Period */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* 4 Customizable Timetable Layouts */}
          <div
            className="flex items-center p-1 rounded-lg bg-zinc-950/90 border border-zinc-800"
            role="tablist"
            aria-label="Timetable Layout View"
          >
            {(
              [
                { id: 'timeline', label: 'Timeline', icon: Clock },
                { id: 'blocks', label: 'Day Blocks', icon: Columns3 },
                { id: 'weekly', label: 'Weekly Grid', icon: Calendar },
                { id: 'queue', label: 'Focus Queue', icon: LayoutList },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = timetableState.layout === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    playDeskClick();
                    onChangeLayout(tab.id);
                  }}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? isAmoledTheme
                        ? 'bg-white text-black font-semibold'
                        : 'bg-cyan-400 text-zinc-950 font-semibold'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Grid Zoom S / M / L + Jump to Now */}
          {(timetableState.layout === 'timeline' || timetableState.layout === 'weekly') && (
            <div className="flex items-center gap-1">
              <div
                className="flex items-center p-0.5 rounded-lg bg-zinc-950/90 border border-zinc-800 text-[10px] font-mono"
                title="Row height zoom"
              >
                {(
                  [
                    { id: 'compact', label: 'S' },
                    { id: 'normal', label: 'M' },
                    { id: 'tall', label: 'L' },
                  ] as const
                ).map((z) => (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      setTimelineZoom(z.id);
                    }}
                    className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                      timelineZoom === z.id
                        ? 'bg-zinc-800 text-white font-bold'
                        : 'text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    {z.label}
                  </button>
                ))}
              </div>

              {timetableState.layout === 'timeline' && showNowMarker && (
                <button
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    nowMarkerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }}
                  className="p-1.5 rounded-lg border border-zinc-800 bg-zinc-900/90 text-emerald-300 hover:text-emerald-200 hover:border-emerald-500/40 transition-colors cursor-pointer"
                  title="Jump to current time"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Templates Side-Below Popover Trigger */}
          <button
            ref={templateBtnRef}
            type="button"
            aria-expanded={isTemplateMenuOpen}
            onClick={() => {
              playDeskClick();
              setIsSoundMenuOpen(false);
              setIsTemplateMenuOpen((v) => !v);
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              isTemplateMenuOpen
                ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                : 'border-zinc-800 bg-zinc-900/90 hover:bg-zinc-800 text-zinc-200'
            }`}
            title="Templates & visible hours"
          >
            <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
            <span>Templates</span>
          </button>

          {/* Primary CTA: Add Period */}
          <button
            type="button"
            onClick={() => openCreatePeriod()}
            className={`interactive-press flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              isAmoledTheme
                ? 'bg-white text-black hover:bg-zinc-200'
                : 'bg-gradient-to-r from-cyan-400 to-emerald-400 text-zinc-950 hover:brightness-110 shadow-[0_0_18px_-4px_rgba(34,211,238,0.45)]'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Period</span>
          </button>
        </div>
      </div>

      {/* Minimal Clean Empty State (action-focused, zero clutter) */}
      {timetableState.periods.length === 0 && (
        <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-950/55 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Clock className="w-4 h-4 text-cyan-300 shrink-0" />
            <span className="text-xs sm:text-sm font-semibold text-white">
              Empty timetable
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              ref={emptyTemplateBtnRef}
              type="button"
              onClick={() => {
                playDeskClick();
                setIsSoundMenuOpen(false);
                setIsTemplateMenuOpen((v) => !v);
              }}
              className="px-3 py-1.5 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 text-xs font-medium whitespace-nowrap cursor-pointer"
            >
              Templates
            </button>
            <button
              type="button"
              onClick={() => openCreatePeriod({ startTime: '09:00' })}
              className="px-3 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-zinc-950 text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              + Add Period
            </button>
          </div>
        </div>
      )}

      {/* Template Replace vs Add Confirmation Banner */}
      {pendingTemplateId && (
        <div
          role="alertdialog"
          aria-labelledby="template-apply-mode-title"
          className="rounded-xl border border-cyan-400/45 bg-cyan-950/25 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <div id="template-apply-mode-title" className="text-xs font-semibold text-white">
              Apply &ldquo;{TIMETABLE_TEMPLATES.find((t) => t.id === pendingTemplateId)?.name}&rdquo;
            </div>
            <p className="text-[11px] font-sans text-zinc-300 mt-0.5">
              {pendingTemplateId === 'blank'
                ? 'Clear all current timetable periods? You can undo this anytime.'
                : 'Replace your current periods or add the template periods alongside them?'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                playEarnedChime();
                onApplyTemplate(pendingTemplateId, 'replace');
                setPendingTemplateId(null);
              }}
              className="px-3 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-zinc-950 text-xs font-bold cursor-pointer"
            >
              {pendingTemplateId === 'blank' ? 'Clear All' : 'Replace'}
            </button>
            {pendingTemplateId !== 'blank' && (
              <button
                type="button"
                onClick={() => {
                  playEarnedChime();
                  onApplyTemplate(pendingTemplateId, 'add');
                  setPendingTemplateId(null);
                }}
                className="px-3 py-1.5 rounded-lg border border-cyan-400/50 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 text-xs font-semibold cursor-pointer"
              >
                Add to existing
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                setPendingTemplateId(null);
              }}
              className="px-3 py-1.5 rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-300 hover:text-white text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* VIEW 1: VISUAL TIMELINE (Drag from Activity Bank, click slot, resize & keyboard move) */}
      {timetableState.layout === 'timeline' && (
        <div className="flex flex-col lg:flex-row gap-4 items-stretch">
          <div className="min-w-0 flex-1 space-y-2">
            {armedChip && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-sans text-cyan-300 font-medium">
                <span>
                  Tap any slot below to place &ldquo;{armedChip.title}&rdquo; ({armedChip.defaultMins}m)
                </span>
                <button
                  type="button"
                  onClick={() => setArmedChip(null)}
                  className="text-zinc-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}

            <div className="relative rounded-xl border border-zinc-800/80 bg-zinc-950/60 overflow-x-auto">
              <div className="relative min-w-[300px]" style={{ height: `${totalTimelineHeight}px` }}>
                {/* Hour Label Gutter */}
                {hoursRange.hrs.map((hr, idx) => {
                  const topPx = idx * HOUR_HEIGHT_PX;
                  return (
                    <div
                      key={`lbl_${hr}`}
                      style={{ top: `${topPx}px`, height: `${HOUR_HEIGHT_PX}px` }}
                      className="pointer-events-none absolute left-0 w-16 sm:w-20 border-b border-zinc-800/50 px-2.5 pt-1.5 text-[11px] font-mono tabular-nums text-zinc-500 select-none"
                    >
                      {formatHourLabel(hr)}
                    </div>
                  );
                })}

                {/* Interactive Columns Area (measured for drag & drop) */}
                <div
                  ref={timelineColumnsRef}
                  className="absolute left-16 sm:left-20 right-0 top-0 bottom-0 border-l border-zinc-800/60"
                >
                  {/* Clickable Hour Rows */}
                  {hoursRange.hrs.map((hr, idx) => {
                    const topPx = idx * HOUR_HEIGHT_PX;
                    const hhmm = `${hr.toString().padStart(2, '0')}:00`;
                    return (
                      <div
                        key={hr}
                        onClick={() => handleSlotClick(hr * 60, selectedDow, 'timeline')}
                        style={{ top: `${topPx}px`, height: `${HOUR_HEIGHT_PX}px` }}
                        className={`group absolute inset-x-0 border-b border-zinc-800/50 flex items-center justify-end pr-3 transition-colors cursor-pointer ${
                          armedChip ? 'hover:bg-cyan-400/10' : 'hover:bg-white/[0.025]'
                        }`}
                        title={armedChip ? `Place "${armedChip.title}" at ${hhmm}` : `Click to plot a period at ${hhmm}`}
                      >
                        <span className="opacity-0 group-hover:opacity-100 text-[11px] font-sans text-cyan-300 transition-opacity">
                          {armedChip ? `+ Place ${armedChip.title} at ${hhmm}` : `+ Plot ${hhmm}`}
                        </span>
                      </div>
                    );
                  })}

                  {/* Drop Target Highlight */}
                  {dragPreview && dragPreview.layout === 'timeline' && (
                    <div
                      style={{
                        top: `${((dragPreview.startMins - hoursRange.startH * 60) / 60) * HOUR_HEIGHT_PX + 2}px`,
                        height: `${Math.max(22, ((dragPreview.endMins - dragPreview.startMins) / 60) * HOUR_HEIGHT_PX - 4)}px`,
                      }}
                      className="pointer-events-none absolute left-1.5 right-1.5 z-30 rounded-lg border-2 border-dashed border-cyan-300 bg-cyan-400/15 flex items-center justify-between px-3 text-xs font-mono text-cyan-200"
                    >
                      <span className="font-semibold truncate">{dragPreview.title}</span>
                      <span>
                        {formatMinutesAsHHMM(dragPreview.startMins)}–{formatMinutesAsHHMM(dragPreview.endMins)}
                      </span>
                    </div>
                  )}

                  {/* Plotted Period Cards (Top-level first, then nested depth-2 children inset inside parent) */}
                  {periodsForSelectedDate
                    .slice()
                    .sort((a, b) => {
                      const aChild = timelineLanes.get(a.id)?.parentId ? 1 : 0;
                      const bChild = timelineLanes.get(b.id)?.parentId ? 1 : 0;
                      if (aChild !== bChild) return aChild - bChild;
                      return parseHHMMToMinutes(a.startTime) - parseHHMMToMinutes(b.startTime);
                    })
                    .map((period) => {
                    const startM = parseHHMMToMinutes(period.startTime);
                    const durM = getPeriodDurationMinutes(period);
                    const windowStartM = hoursRange.startH * 60;
                    const windowEndM = hoursRange.endH * 60;
                    const clampedStart = Math.max(windowStartM, startM);
                    const clampedEnd = Math.min(windowEndM, startM + durM);
                    if (clampedEnd <= windowStartM || clampedStart >= windowEndM) return null;

                    const topPx = ((clampedStart - windowStartM) / 60) * HOUR_HEIGHT_PX + 2;
                    const heightPx = Math.max(
                      36,
                      ((clampedEnd - clampedStart) / 60) * HOUR_HEIGHT_PX - 4
                    );
                    const cStyle = paletteMap[period.color] || paletteMap.emerald;
                    const occKey = getTodayOccurrenceKey(selectedDate, period.id);
                    const isDone = completedSet.has(occKey);
                    const doneMins = actualMinutesByPeriodId.get(period.id) || 0;
                    const autoDoneByLog = durM > 0 && doneMins >= durM * 0.8;
                    const visuallyDone = isDone || autoDoneByLog;
                    const progressPct = durM > 0 ? Math.min(100, Math.round((doneMins / durM) * 100)) : 0;
                    const isCurrent = activePeriod?.id === period.id;
                    const isSelected = selectedPeriodId === period.id;
                    const lane = timelineLanes.get(period.id) || {
                      laneIndex: 0,
                      laneCount: 1,
                      parentId: null,
                      parentTitle: null,
                      parentColor: null,
                      isParent: false,
                      childLaneIndex: 0,
                      childLaneCount: 1,
                      isPartialOverlap: false,
                    };
                    const isNestedChild = lane.parentId !== null;
                    const isParent = lane.isParent;
                    const isOverlapping = !isNestedChild && timelineOverlaps.has(period.id);

                    const parentLeftPct = (lane.laneIndex / lane.laneCount) * 100;
                    const parentWidthPct = 100 / lane.laneCount;
                    const childAreaStartPct = parentLeftPct + parentWidthPct * 0.38;
                    const childAreaWidthPct = parentWidthPct * 0.62;
                    const childSpanPct = childAreaWidthPct / Math.max(1, lane.childLaneCount);
                    const childLeftPct = childAreaStartPct + lane.childLaneIndex * childSpanPct;

                    const boxLeftStyle = isNestedChild
                      ? lane.childLaneCount > 1 && lane.childLaneIndex > 0
                        ? `calc(${childLeftPct}% + 2px)`
                        : `${childLeftPct}%`
                      : `calc(${parentLeftPct}% + 6px)`;
                    const boxWidthStyle = isNestedChild
                      ? lane.childLaneCount > 1
                        ? `calc(${childSpanPct}% - 5px)`
                        : `calc(${childSpanPct}% - 8px)`
                      : `calc(${parentWidthPct}% - 12px)`;

                    const childHex = colorHexMap[period.color] || colorHexMap.emerald;
                    const parentHex = lane.parentColor
                      ? colorHexMap[lane.parentColor] || colorHexMap.emerald
                      : childHex;

                    return (
                      <div
                        key={period.id}
                        tabIndex={0}
                        onKeyDown={(e) => handlePeriodKeyDown(period, selectedDow, 'timeline', e)}
                        onPointerDown={(e) => {
                          if (e.pointerType !== 'mouse') return;
                          if ((e.target as HTMLElement).closest('button')) return;
                          handlePeriodPointerDown('move', period, selectedDow, 'timeline', e);
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (suppressClickRef.current) return;
                          playDeskClick();
                          setSelectedPeriodId(period.id);
                          setQuickEditState({ periodId: period.id, targetDow: selectedDow });
                        }}
                        style={{
                          top: `${topPx}px`,
                          height: `${heightPx}px`,
                          left: boxLeftStyle,
                          width: boxWidthStyle,
                          ...(isNestedChild
                            ? {
                                backgroundColor: `color-mix(in srgb, ${parentHex} 14%, transparent)`,
                                borderLeftWidth: '3px',
                                borderLeftColor: childHex,
                                backdropFilter: 'blur(3px)',
                              }
                            : {}),
                        }}
                        title={
                          isNestedChild && lane.parentTitle
                            ? `${period.title} (${period.startTime}–${period.endTime}) · in ${lane.parentTitle} · Planned ${formatDurationCompact(durM)} - Done ${formatDurationCompact(doneMins)}`
                            : `Planned ${formatDurationCompact(durM)} - Done ${formatDurationCompact(doneMins)}`
                        }
                        className={`group/block absolute rounded-lg border transition-colors cursor-grab active:cursor-grabbing focus:outline-none focus:ring-2 focus:ring-cyan-400/70 ${
                          isNestedChild
                            ? 'z-20 px-2 py-1 flex items-center justify-between gap-1.5 shadow-sm'
                            : isParent
                            ? 'z-10 px-2.5 py-2 flex items-start justify-start gap-2'
                            : 'z-10 px-2.5 py-1.5 flex items-center justify-between gap-2'
                        } ${
                          isNestedChild
                            ? isPearlTheme
                              ? 'border-[#e6d3dc] hover:border-[#cfaebb]'
                              : 'border-white/20 hover:border-white/35'
                            : cStyle.surface
                        } ${
                          isSelected
                            ? 'ring-2 ring-cyan-300/80 border-cyan-300'
                            : isCurrent
                            ? 'ring-1 ring-white/60 border-white/60'
                            : autoDoneByLog && !isDone
                            ? 'border-emerald-400/55'
                            : !isNestedChild
                            ? cStyle.border
                            : ''
                        } ${visuallyDone ? 'opacity-75' : ''}`}
                      >
                        <div
                          className={`flex items-center gap-1.5 min-w-0 ${
                            isParent ? 'w-[36%] pr-1 flex-col items-start gap-1' : 'flex-1 sm:gap-2'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0 w-full">
                            {/* Touch + Mouse Drag Grip */}
                            <span
                              onPointerDown={(e) =>
                                handlePeriodPointerDown('move', period, selectedDow, 'timeline', e)
                              }
                              className="touch-none p-0.5 text-zinc-400 hover:text-white cursor-grab active:cursor-grabbing shrink-0"
                              title="Drag to move (or focus block & press Up/Down arrows)"
                            >
                              <GripVertical className="w-3.5 h-3.5" />
                            </span>

                            <button
                              type="button"
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                playDeskClick();
                                onTogglePeriodComplete(occKey);
                              }}
                              className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                                isDone
                                  ? 'bg-emerald-400 border-emerald-300 text-zinc-950'
                                  : autoDoneByLog
                                  ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-300'
                                  : 'border-zinc-500 hover:border-white text-transparent'
                              }`}
                              title={isDone ? 'Mark uncompleted' : 'Mark period complete'}
                            >
                              <Check className="w-3 h-3 stroke-[3]" />
                            </button>

                            {isNestedChild && (
                              <span
                                className="shrink-0"
                                style={{ color: childHex }}
                                aria-hidden="true"
                              >
                                {renderPeriodCategoryIcon(period.category, 'w-3 h-3')}
                              </span>
                            )}

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className={`${
                                    isNestedChild ? 'text-xs' : 'text-xs sm:text-sm'
                                  } font-semibold text-white truncate ${
                                    visuallyDone ? 'line-through text-zinc-300' : ''
                                  }`}
                                >
                                  {period.title}
                                </span>
                                {!isParent && (
                                  <span className="text-[11px] font-mono tabular-nums text-zinc-300 shrink-0">
                                    {period.startTime}–{period.endTime}
                                  </span>
                                )}
                                {!isNestedChild && !isParent && heightPx < 52 && (
                                  <span className="hidden sm:inline text-[10px] font-mono tabular-nums text-zinc-400 shrink-0">
                                    · Planned {formatDurationCompact(durM)} - Done {formatDurationCompact(doneMins)}
                                  </span>
                                )}
                                {isNestedChild && lane.parentTitle && (
                                  <span
                                    className="hidden sm:inline text-[10px] font-sans text-zinc-400 truncate max-w-[110px]"
                                    title={`Inside ${lane.parentTitle}`}
                                  >
                                    · in {lane.parentTitle}
                                  </span>
                                )}
                                {isOverlapping && (
                                  <span
                                    className="inline-flex items-center text-amber-300 shrink-0"
                                    title="Overlaps with another scheduled period"
                                  >
                                    <AlertTriangle className="w-3.5 h-3.5" />
                                  </span>
                                )}
                                {!isNestedChild && period.reminderMinutesBefore !== null && (
                                  <span
                                    className={`hidden md:inline-flex items-center gap-1 text-[10px] font-mono ${cStyle.accentText} shrink-0`}
                                    title={`Reminder: ${
                                      period.reminderMinutesBefore === 0
                                        ? 'At start'
                                        : `${period.reminderMinutesBefore}m before`
                                    }`}
                                  >
                                    <Bell className="w-3 h-3" />
                                    {period.reminderMinutesBefore === 0
                                      ? '0m'
                                      : `-${period.reminderMinutesBefore}m`}
                                  </span>
                                )}
                              </div>
                              {!isParent && heightPx >= 52 && (
                                <div className="flex items-center gap-2 text-[10px] font-mono tabular-nums text-zinc-300/90 mt-0.5 truncate">
                                  {isNestedChild && lane.parentTitle ? (
                                    <span className="sm:hidden text-zinc-400 truncate">
                                      in {lane.parentTitle} ·
                                    </span>
                                  ) : null}
                                  <span className={autoDoneByLog ? 'text-emerald-300 font-semibold' : ''}>
                                    Planned {formatDurationCompact(durM)} - Done {formatDurationCompact(doneMins)}
                                  </span>
                                  {!isNestedChild && period.note && (
                                    <span className="text-zinc-400 truncate">· {period.note}</span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          {isParent && (
                            <div className="pl-1 space-y-1 min-w-0 max-w-full">
                              <div className="text-[11px] font-mono tabular-nums text-zinc-300 truncate">
                                {period.startTime}–{period.endTime}
                              </div>
                              {heightPx >= 68 && (
                                <div
                                  className={`text-[10px] font-mono tabular-nums truncate ${
                                    autoDoneByLog ? 'text-emerald-300 font-semibold' : 'text-zinc-400'
                                  }`}
                                >
                                  {formatDurationCompact(doneMins)} / {formatDurationCompact(durM)}
                                </div>
                              )}
                              <div className="flex items-center gap-0.5 pt-0.5">
                                <button
                                  type="button"
                                  onPointerDown={(e) => e.stopPropagation()}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openEditPeriod(period);
                                  }}
                                  className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-black/30 cursor-pointer"
                                  title="Open full editor"
                                >
                                  <Edit3 className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onPointerDown={(e) => e.stopPropagation()}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    playDeskClick();
                                    onDeletePeriod(period.id);
                                    if (selectedPeriodId === period.id) setSelectedPeriodId(null);
                                    if (quickEditState?.periodId === period.id) setQuickEditState(null);
                                  }}
                                  className="hidden sm:inline-flex p-1 rounded-md text-zinc-400 hover:text-rose-300 hover:bg-black/30 opacity-0 group-hover/block:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                                  title="Remove period"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        {!isParent && (
                          <div className="flex items-center gap-1 shrink-0">
                            {!isNestedChild && (
                              <button
                                type="button"
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const endM = parseHHMMToMinutes(period.endTime);
                                  const nextEnd = Math.min(24 * 60, endM + durM);
                                  if (nextEnd <= endM) return;
                                  playEarnedChime();
                                  onUpsertPeriod({
                                    ...period,
                                    id: `tt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                                    startTime: formatMinutesAsHHMM(endM),
                                    endTime: formatMinutesAsHHMM(nextEnd),
                                  });
                                }}
                                className="hidden sm:inline-flex p-1 rounded-md text-zinc-400 hover:text-cyan-300 hover:bg-black/30 opacity-0 group-hover/block:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                                title="Clone block right after"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditPeriod(period);
                              }}
                              className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-black/30 cursor-pointer"
                              title="Open full editor"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                playDeskClick();
                                onDeletePeriod(period.id);
                                if (selectedPeriodId === period.id) setSelectedPeriodId(null);
                                if (quickEditState?.periodId === period.id) setQuickEditState(null);
                              }}
                              className="hidden sm:inline-flex p-1 rounded-md text-zinc-400 hover:text-rose-300 hover:bg-black/30 opacity-0 group-hover/block:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                              title="Remove period"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}

                        {/* Thin Planned vs Actual Progress Bar */}
                        <div className="pointer-events-none absolute left-1.5 right-1.5 bottom-0.5 h-1 rounded-full bg-black/40 overflow-hidden">
                          <div
                            style={{ width: `${progressPct}%` }}
                            className={`h-full transition-all duration-300 ${
                              visuallyDone ? 'bg-emerald-400' : 'bg-cyan-400'
                            }`}
                          />
                        </div>

                        {/* Bottom-edge Resize Handle */}
                        <div
                          onPointerDown={(e) =>
                            handlePeriodPointerDown('resize', period, selectedDow, 'timeline', e)
                          }
                          onClick={(e) => e.stopPropagation()}
                          className="touch-none absolute inset-x-2 -bottom-1 h-2.5 cursor-ns-resize flex items-center justify-center"
                          title="Drag bottom edge to resize"
                        >
                          <span className="w-8 h-0.5 rounded-full bg-white/25 group-hover/block:bg-cyan-300/80 transition-colors" />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Live "Now" Indicator Needle */}
                {showNowMarker && (
                  <div
                    ref={nowMarkerRef}
                    className="pointer-events-none absolute left-14 sm:left-16 right-0 z-20 flex items-center"
                    style={{ top: `${nowMarkerTopPx}px` }}
                  >
                    <span className="px-1.5 py-0.5 rounded bg-emerald-400 text-zinc-950 font-mono text-[10px] font-bold tabular-nums -ml-2 shadow">
                      {formatMinutesAsHHMM(nowMinutesOfDay)}
                    </span>
                    <div className="flex-1 h-[1.5px] bg-emerald-400/80" />
                  </div>
                )}
              </div>
            </div>
          </div>

          <TimetableActivityBank
            chips={activityBankChips}
            armedChip={armedChip}
            onSelectArmedChip={setArmedChip}
            onChipPointerDown={handleChipPointerDown}
            desktopDropRef={desktopBankRef}
            mobileDropRef={mobileBankDropRef}
            isMovingPeriod={dragPreview?.mode === 'move' || dragPreview?.mode === 'remove'}
            isOverRemoveZone={dragPreview?.mode === 'remove'}
            isDragging={!!dragPreview}
            isAmoledTheme={isAmoledTheme}
            isPearlTheme={isPearlTheme}
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={onUndo}
            onRedo={onRedo}
          />
        </div>
      )}

      {/* VIEW 2: DAY BLOCKS (Morning · Afternoon · Evening Sunsama-style Columns) */}
      {timetableState.layout === 'blocks' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(
            [
              {
                key: 'morning',
                label: 'Morning',
                sub: 'Before 12:00',
                defaultStart: '09:00',
                icon: Sunrise,
                list: dayBlocksGrouped.morning,
              },
              {
                key: 'afternoon',
                label: 'Afternoon',
                sub: '12:00 – 17:00',
                defaultStart: '14:00',
                icon: Sun,
                list: dayBlocksGrouped.afternoon,
              },
              {
                key: 'evening',
                label: 'Evening & Night',
                sub: '17:00 onwards',
                defaultStart: '19:00',
                icon: Sunset,
                list: dayBlocksGrouped.evening,
              },
            ] as const
          ).map((col) => {
            const Icon = col.icon;
            return (
              <div
                key={col.key}
                className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-3.5 flex flex-col justify-between gap-3"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-zinc-800/80">
                    <div className="flex items-center gap-2">
                      <Icon className="w-4 h-4 text-cyan-300" />
                      <div>
                        <div className="text-sm font-semibold text-white">{col.label}</div>
                        <div className="text-[11px] font-mono text-zinc-400">{col.sub}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openCreatePeriod({ startTime: col.defaultStart })}
                      className="p-1.5 rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-300 hover:text-white hover:border-cyan-400/50 transition-colors cursor-pointer"
                      title={`Add period in ${col.label}`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {col.list.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => openCreatePeriod({ startTime: col.defaultStart })}
                      className="w-full py-6 rounded-lg border border-dashed border-zinc-800 hover:border-cyan-500/40 text-xs text-zinc-500 hover:text-zinc-300 transition-colors cursor-pointer"
                    >
                      + Plot {col.label.toLowerCase()} block
                    </button>
                  ) : (
                    <div className="space-y-2">
                      {col.list.map((period) => {
                        const cStyle = paletteMap[period.color] || paletteMap.emerald;
                        const occKey = getTodayOccurrenceKey(selectedDate, period.id);
                        const isDone = completedSet.has(occKey);
                        const plannedMins = getPeriodDurationMinutes(period);
                        const doneMins = actualMinutesByPeriodId.get(period.id) || 0;
                        const autoDoneByLog = plannedMins > 0 && doneMins >= plannedMins * 0.8;
                        const visuallyDone = isDone || autoDoneByLog;
                        const progressPct =
                          plannedMins > 0 ? Math.min(100, Math.round((doneMins / plannedMins) * 100)) : 0;

                        return (
                          <div
                            key={period.id}
                            onClick={() => openEditPeriod(period)}
                            className={`p-3 rounded-lg border transition-colors cursor-pointer space-y-2 ${
                              cStyle.surface
                            } ${autoDoneByLog && !isDone ? 'border-emerald-400/55' : cStyle.border} ${
                              visuallyDone ? 'opacity-75' : ''
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2 min-w-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    playDeskClick();
                                    onTogglePeriodComplete(occKey);
                                  }}
                                  className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 cursor-pointer ${
                                    isDone
                                      ? 'bg-emerald-400 border-emerald-300 text-zinc-950'
                                      : autoDoneByLog
                                      ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-300'
                                      : 'border-zinc-500 hover:border-white text-transparent'
                                  }`}
                                >
                                  <Check className="w-3 h-3 stroke-[3]" />
                                </button>
                                <div className="min-w-0">
                                  <div
                                    className={`text-xs font-semibold text-white truncate ${
                                      visuallyDone ? 'line-through text-zinc-300' : ''
                                    }`}
                                  >
                                    {period.title}
                                  </div>
                                  <div className="text-[11px] font-mono tabular-nums text-zinc-300 mt-0.5">
                                    {period.startTime} – {period.endTime}
                                  </div>
                                  <div
                                    className={`text-[10px] font-mono tabular-nums mt-0.5 ${
                                      autoDoneByLog ? 'text-emerald-300 font-semibold' : 'text-zinc-400'
                                    }`}
                                  >
                                    Planned {formatDurationCompact(plannedMins)} - Done{' '}
                                    {formatDurationCompact(doneMins)}
                                  </div>
                                </div>
                              </div>
                            </div>
                            <div className="h-1 w-full rounded-full bg-black/45 overflow-hidden">
                              <div
                                style={{ width: `${progressPct}%` }}
                                className={`h-full transition-all duration-300 ${
                                  visuallyDone ? 'bg-emerald-400' : 'bg-cyan-400'
                                }`}
                              />
                            </div>
                            {period.note && (
                              <p className="text-[11px] text-zinc-400 truncate">{period.note}</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* VIEW 3: WEEKLY HOURLY TIME-GRID (Mon–Sun with Drag, Resize, Overlap & Activity Bank) */}
      {timetableState.layout === 'weekly' && (
        <div className="flex flex-col lg:flex-row gap-4 items-stretch">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-sans text-zinc-400">
              <span>
                {armedChip ? (
                  <span className="text-cyan-300 font-medium">
                    Tap any day/hour cell to place &ldquo;{armedChip.title}&rdquo; ({armedChip.defaultMins}m), or press Esc to cancel.
                  </span>
                ) : (
                  'Drag Activity Bank chips onto any day column, move across days, resize bottom edges, or focus & use arrow keys.'
                )}
              </span>
            </div>

            <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 overflow-x-auto">
              <div className="min-w-[780px]">
                {/* Header Row: Hour gutter + 7 weekday headers */}
                <div className="flex border-b border-zinc-800/80 bg-zinc-950/90">
                  <div className="w-14 shrink-0 px-2 py-2 text-[10px] font-mono text-zinc-500">
                    Hour
                  </div>
                  <div className="flex-1 grid grid-cols-7 divide-x divide-zinc-800/60 border-l border-zinc-800/60">
                    {WEEKDAY_ORDER.map((dow) => {
                      const isSelectedDay = dow === selectedDow;
                      return (
                        <div
                          key={dow}
                          className={`px-2 py-2 flex items-center justify-between ${
                            isSelectedDay ? 'bg-cyan-500/10' : ''
                          }`}
                        >
                          <span
                            className={`text-xs font-mono font-bold ${
                              isSelectedDay ? 'text-cyan-300' : 'text-zinc-300'
                            }`}
                          >
                            {WEEKDAY_SHORT[dow]}
                          </span>
                          <button
                            type="button"
                            onClick={() => openCreatePeriod({ dayOfWeek: dow })}
                            className="p-0.5 rounded text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
                            title={`Add period on ${WEEKDAY_SHORT[dow]}`}
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Body: Left hour labels + 7-column measured interactive matrix */}
                <div className="relative flex" style={{ height: `${totalWeeklyHeight}px` }}>
                  <div className="w-14 shrink-0 relative select-none">
                    {hoursRange.hrs.map((hr, idx) => (
                      <div
                        key={`w_lbl_${hr}`}
                        style={{
                          top: `${idx * WEEKLY_HOUR_HEIGHT_PX}px`,
                          height: `${WEEKLY_HOUR_HEIGHT_PX}px`,
                        }}
                        className="absolute inset-x-0 border-b border-zinc-800/50 px-1.5 pt-1 text-[10px] font-mono tabular-nums text-zinc-500"
                      >
                        {formatHourLabel(hr)}
                      </div>
                    ))}
                  </div>

                  <div
                    ref={weeklyColumnsRef}
                    className="relative flex-1 grid grid-cols-7 divide-x divide-zinc-800/60 border-l border-zinc-800/60"
                  >
                    {WEEKDAY_ORDER.map((dow) => {
                      const isSelectedDay = dow === selectedDow;
                      const dayPeriods = timetableState.periods
                        .filter((p) => {
                          if (p.specificDate) {
                            return (
                              isValidYmd(p.specificDate) &&
                              parseLocalYmd(p.specificDate).getDay() === dow &&
                              p.specificDate === selectedDate
                            );
                          }
                          return Array.isArray(p.days) && p.days.includes(dow);
                        })
                        .slice()
                        .sort(
                          (a, b) =>
                            parseHHMMToMinutes(a.startTime) - parseHHMMToMinutes(b.startTime)
                        );
                      const dayOverlaps = findOverlappingPeriodIds(dayPeriods);
                      const dayLanes = assignTimelineOverlapLanes(dayPeriods);

                      return (
                        <div
                          key={dow}
                          className={`relative h-full ${isSelectedDay ? 'bg-cyan-500/[0.03]' : ''}`}
                        >
                          {/* Clickable Hour Cells */}
                          {hoursRange.hrs.map((hr, idx) => (
                            <div
                              key={`${dow}_${hr}`}
                              onClick={() => handleSlotClick(hr * 60, dow, 'weekly')}
                              style={{
                                top: `${idx * WEEKLY_HOUR_HEIGHT_PX}px`,
                                height: `${WEEKLY_HOUR_HEIGHT_PX}px`,
                              }}
                              className={`absolute inset-x-0 border-b border-zinc-800/40 transition-colors cursor-pointer ${
                                armedChip ? 'hover:bg-cyan-400/15' : 'hover:bg-white/[0.03]'
                              }`}
                              title={
                                armedChip
                                  ? `Place "${armedChip.title}" on ${WEEKDAY_SHORT[dow]} at ${formatHourLabel(hr)}`
                                  : `Add period on ${WEEKDAY_SHORT[dow]} at ${formatHourLabel(hr)}`
                              }
                            />
                          ))}

                          {/* Drop Target Highlight inside this Day Column */}
                          {dragPreview &&
                            dragPreview.layout === 'weekly' &&
                            dragPreview.dow === dow && (
                              <div
                                style={{
                                  top: `${((dragPreview.startMins - hoursRange.startH * 60) / 60) * WEEKLY_HOUR_HEIGHT_PX + 1}px`,
                                  height: `${Math.max(18, ((dragPreview.endMins - dragPreview.startMins) / 60) * WEEKLY_HOUR_HEIGHT_PX - 2)}px`,
                                }}
                                className="pointer-events-none absolute inset-x-1 z-30 rounded-md border-2 border-dashed border-cyan-300 bg-cyan-400/20 px-1.5 py-0.5 text-[10px] font-mono text-cyan-100 truncate"
                              >
                                {dragPreview.title}
                              </div>
                            )}

                          {/* Scheduled Day Period Blocks (parents first, nested depth-2 children inset inside parent) */}
                          {dayPeriods
                            .slice()
                            .sort((a, b) => {
                              const aChild = dayLanes.get(a.id)?.parentId ? 1 : 0;
                              const bChild = dayLanes.get(b.id)?.parentId ? 1 : 0;
                              if (aChild !== bChild) return aChild - bChild;
                              return parseHHMMToMinutes(a.startTime) - parseHHMMToMinutes(b.startTime);
                            })
                            .map((period) => {
                            const startM = parseHHMMToMinutes(period.startTime);
                            const durM = getPeriodDurationMinutes(period);
                            const windowStartM = hoursRange.startH * 60;
                            const windowEndM = hoursRange.endH * 60;
                            const clampedStart = Math.max(windowStartM, startM);
                            const clampedEnd = Math.min(windowEndM, startM + durM);
                            if (clampedEnd <= windowStartM || clampedStart >= windowEndM) {
                              return null;
                            }

                            const topPx =
                              ((clampedStart - windowStartM) / 60) * WEEKLY_HOUR_HEIGHT_PX + 1;
                            const heightPx = Math.max(
                              26,
                              ((clampedEnd - clampedStart) / 60) * WEEKLY_HOUR_HEIGHT_PX - 2
                            );
                            const cStyle = paletteMap[period.color] || paletteMap.emerald;
                            const lane = dayLanes.get(period.id) || {
                              laneIndex: 0,
                              laneCount: 1,
                              parentId: null,
                              parentTitle: null,
                              parentColor: null,
                              isParent: false,
                              childLaneIndex: 0,
                              childLaneCount: 1,
                              isPartialOverlap: false,
                            };
                            const isNestedChild = lane.parentId !== null;
                            const isParent = lane.isParent;
                            const isOverlapping = !isNestedChild && dayOverlaps.has(period.id);
                            const isSelected = selectedPeriodId === period.id;

                            const parentLeftPct = (lane.laneIndex / lane.laneCount) * 100;
                            const parentWidthPct = 100 / lane.laneCount;
                            const childAreaStartPct = parentLeftPct + parentWidthPct * 0.38;
                            const childAreaWidthPct = parentWidthPct * 0.62;
                            const childSpanPct = childAreaWidthPct / Math.max(1, lane.childLaneCount);
                            const childLeftPct = childAreaStartPct + lane.childLaneIndex * childSpanPct;

                            const wLeftStyle = isNestedChild
                              ? `${childLeftPct}%`
                              : `calc(${parentLeftPct}% + 2px)`;
                            const wWidthStyle = isNestedChild
                              ? `calc(${childSpanPct}% - 3px)`
                              : `calc(${parentWidthPct}% - 4px)`;

                            const widthPct = isNestedChild ? childSpanPct : parentWidthPct;
                            const estimatedWidthPx = (weeklyColWidthPx * widthPct) / 100 - 4;
                            const isNarrowInset = isNestedChild && estimatedWidthPx < 90;

                            const childHex = colorHexMap[period.color] || colorHexMap.emerald;
                            const parentHex = lane.parentColor
                              ? colorHexMap[lane.parentColor] || colorHexMap.emerald
                              : childHex;

                            return (
                              <div
                                key={`${dow}_${period.id}`}
                                tabIndex={0}
                                onKeyDown={(e) =>
                                  handlePeriodKeyDown(period, dow, 'weekly', e)
                                }
                                onPointerDown={(e) => {
                                  if (e.pointerType !== 'mouse') return;
                                  if ((e.target as HTMLElement).closest('button')) return;
                                  handlePeriodPointerDown('move', period, dow, 'weekly', e);
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (suppressClickRef.current) return;
                                  playDeskClick();
                                  setSelectedPeriodId(period.id);
                                  setQuickEditState({ periodId: period.id, targetDow: dow });
                                }}
                                style={{
                                  top: `${topPx}px`,
                                  height: `${heightPx}px`,
                                  left: wLeftStyle,
                                  width: wWidthStyle,
                                  ...(isNestedChild
                                    ? {
                                        backgroundColor: `color-mix(in srgb, ${parentHex} 14%, transparent)`,
                                        borderLeftWidth: '3px',
                                        borderLeftColor: childHex,
                                        backdropFilter: 'blur(2px)',
                                      }
                                    : {}),
                                }}
                                title={
                                  isNestedChild && lane.parentTitle
                                    ? `${period.title} (${period.startTime}–${period.endTime}) · in ${lane.parentTitle}`
                                    : `${period.title} (${period.startTime}–${period.endTime})`
                                }
                                className={`group/wblock absolute rounded-md border flex flex-col justify-between overflow-hidden transition-colors cursor-grab active:cursor-grabbing focus:outline-none focus:ring-2 focus:ring-cyan-400/80 ${
                                  isNestedChild
                                    ? 'z-20 px-1 py-0.5 shadow-sm'
                                    : 'z-10 px-1.5 py-1'
                                } ${
                                  isNestedChild
                                    ? isPearlTheme
                                      ? 'border-[#e6d3dc] hover:border-[#cfaebb]'
                                      : 'border-white/20 hover:border-white/35'
                                    : cStyle.surface
                                } ${
                                  isSelected
                                    ? 'ring-2 ring-cyan-300/80 border-cyan-300'
                                    : !isNestedChild
                                    ? cStyle.border
                                    : ''
                                }`}
                              >
                                {isNarrowInset ? (
                                  <div className="flex items-center justify-center h-full min-h-0">
                                    <span style={{ color: childHex }} aria-hidden="true">
                                      {renderPeriodCategoryIcon(period.category, 'w-3 h-3')}
                                    </span>
                                  </div>
                                ) : (
                                  <>
                                    <div
                                      className={`flex items-start justify-between gap-1 min-w-0 ${
                                        isParent ? 'max-w-[36%]' : ''
                                      }`}
                                    >
                                      <div className="flex items-center gap-0.5 min-w-0">
                                        {!isNestedChild && (
                                          <span
                                            onPointerDown={(e) =>
                                              handlePeriodPointerDown('move', period, dow, 'weekly', e)
                                            }
                                            className="touch-none text-zinc-400 hover:text-white cursor-grab shrink-0"
                                            title="Drag to move"
                                          >
                                            <GripVertical className="w-2.5 h-2.5" />
                                          </span>
                                        )}
                                        {isNestedChild && (
                                          <span
                                            className="shrink-0 mr-0.5"
                                            style={{ color: childHex }}
                                            aria-hidden="true"
                                          >
                                            {renderPeriodCategoryIcon(period.category, 'w-2.5 h-2.5')}
                                          </span>
                                        )}
                                        <span className="text-[11px] font-semibold text-white truncate">
                                          {period.title}
                                        </span>
                                      </div>
                                      {isOverlapping && (
                                        <span
                                          className="text-amber-300 shrink-0"
                                          title="Overlaps with another period on this day"
                                        >
                                          <AlertTriangle className="w-3 h-3" />
                                        </span>
                                      )}
                                    </div>

                                    {heightPx >= 38 && (
                                      <div
                                        className={`flex items-center justify-between gap-1 text-[9px] font-mono text-zinc-300 ${
                                          isParent ? 'max-w-[36%]' : ''
                                        }`}
                                      >
                                        <span className="truncate">
                                          {isNestedChild && lane.parentTitle
                                            ? `${period.startTime} · in ${lane.parentTitle}`
                                            : `${period.startTime}–${period.endTime}`}
                                        </span>
                                      </div>
                                    )}
                                  </>
                                )}

                                {/* Bottom-edge Resize Handle */}
                                <div
                                  onPointerDown={(e) =>
                                    handlePeriodPointerDown('resize', period, dow, 'weekly', e)
                                  }
                                  onClick={(e) => e.stopPropagation()}
                                  className="touch-none absolute inset-x-1 -bottom-0.5 h-2 cursor-ns-resize flex items-center justify-center"
                                  title="Drag bottom edge to resize"
                                >
                                  <span className="w-5 h-0.5 rounded-full bg-white/20 group-hover/wblock:bg-cyan-300/80" />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <TimetableActivityBank
            chips={activityBankChips}
            armedChip={armedChip}
            onSelectArmedChip={setArmedChip}
            onChipPointerDown={handleChipPointerDown}
            desktopDropRef={desktopBankRef}
            mobileDropRef={mobileBankDropRef}
            isMovingPeriod={dragPreview?.mode === 'move' || dragPreview?.mode === 'remove'}
            isOverRemoveZone={dragPreview?.mode === 'remove'}
            isDragging={!!dragPreview}
            isAmoledTheme={isAmoledTheme}
            isPearlTheme={isPearlTheme}
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={onUndo}
            onRedo={onRedo}
          />
        </div>
      )}

      {/* VIEW 4: FOCUS QUEUE (Minimal Sequential Run-Sheet) */}
      {timetableState.layout === 'queue' && (
        <div className="space-y-3">
          {periodsForSelectedDate.length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed border-zinc-800 text-center space-y-2">
              <p className="text-xs text-zinc-400">
                No periods scheduled for {selectedDate} yet.
              </p>
              <button
                type="button"
                onClick={() => openCreatePeriod({ startTime: '09:00' })}
                className="px-3.5 py-1.5 rounded-lg bg-cyan-400 text-zinc-950 text-xs font-bold cursor-pointer"
              >
                + Plot Your First Period
              </button>
            </div>
          ) : (
            <div className="divide-y divide-zinc-800/80 border border-zinc-800/80 rounded-xl bg-zinc-950/60 overflow-hidden">
              {periodsForSelectedDate.map((period) => {
                const cStyle = paletteMap[period.color] || paletteMap.emerald;
                const occKey = getTodayOccurrenceKey(selectedDate, period.id);
                const isDone = completedSet.has(occKey);
                const plannedMins = getPeriodDurationMinutes(period);
                const doneMins = actualMinutesByPeriodId.get(period.id) || 0;
                const autoDoneByLog = plannedMins > 0 && doneMins >= plannedMins * 0.8;
                const visuallyDone = isDone || autoDoneByLog;
                const progressPct =
                  plannedMins > 0 ? Math.min(100, Math.round((doneMins / plannedMins) * 100)) : 0;
                const isCurrent = activePeriod?.id === period.id;

                return (
                  <div
                    key={period.id}
                    className={`px-4 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 transition-colors ${
                      isCurrent ? 'bg-white/[0.04]' : 'hover:bg-white/[0.02]'
                    } ${visuallyDone ? 'opacity-75' : ''}`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => {
                          playDeskClick();
                          onTogglePeriodComplete(occKey);
                        }}
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 cursor-pointer ${
                          isDone
                            ? 'bg-emerald-400 border-emerald-300 text-zinc-950'
                            : autoDoneByLog
                            ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-300'
                            : 'border-zinc-500 hover:border-white text-transparent'
                        }`}
                      >
                        <Check className="w-3 h-3 stroke-[3]" />
                      </button>

                      <span className={`w-2 h-2 rounded-full shrink-0 ${cStyle.dot}`} />

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-sm font-semibold text-white ${
                              visuallyDone ? 'line-through text-zinc-300' : ''
                            }`}
                          >
                            {period.title}
                          </span>
                          {isCurrent && (
                            <span className="text-[11px] font-mono font-semibold text-emerald-300">
                              · Active Now
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-zinc-400 mt-0.5">
                          <span>
                            {period.startTime} – {period.endTime}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className={autoDoneByLog ? 'text-emerald-300 font-semibold' : ''}>
                            Planned {formatDurationCompact(plannedMins)} - Done{' '}
                            {formatDurationCompact(doneMins)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{period.category}</span>
                          {period.reminderMinutesBefore !== null && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className={cStyle.accentText}>
                                Alert{' '}
                                {period.reminderMinutesBefore === 0
                                  ? 'at start'
                                  : `${period.reminderMinutesBefore}m before`}
                              </span>
                            </>
                          )}
                        </div>
                        <div className="mt-1.5 h-1 w-full max-w-sm rounded-full bg-zinc-800/90 overflow-hidden">
                          <div
                            style={{ width: `${progressPct}%` }}
                            className={`h-full transition-all duration-300 ${
                              visuallyDone ? 'bg-emerald-400' : 'bg-cyan-400'
                            }`}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditPeriod(period)}
                        className="p-1.5 rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white cursor-pointer"
                        title="Edit period"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Floating Drag Ghost Preview */}
      {dragPreview &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            style={{
              left: `${Math.min(window.innerWidth - 210, Math.max(8, dragPreview.clientX + 12))}px`,
              top: `${Math.max(8, dragPreview.clientY - 20)}px`,
            }}
            className={`pointer-events-none fixed z-[9998] px-3 py-1.5 rounded-lg border text-xs font-mono text-white shadow-2xl flex items-center gap-2 ${
              dragPreview.mode === 'remove'
                ? 'border-rose-400 bg-rose-950/95 text-rose-100'
                : isPearlTheme
                ? 'border-[#e6d3dc] bg-[#ffffff]'
                : 'border-cyan-300/80 bg-[#0d1218]/95'
            }`}
          >
            {dragPreview.mode === 'remove' ? (
              <>
                <Trash2 className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                <span className="font-sans font-semibold max-w-[140px] truncate">
                  Remove: {dragPreview.title}
                </span>
              </>
            ) : (
              <>
                <span className={`w-2 h-2 rounded-full ${(COLOR_STYLES[dragPreview.color] || COLOR_STYLES.emerald).dot}`} />
                <span className="font-sans font-semibold max-w-[120px] truncate">
                  {dragPreview.title}
                </span>
                <span className="text-cyan-300 tabular-nums">
                  {WEEKDAY_SHORT[dragPreview.dow]} {formatMinutesAsHHMM(dragPreview.startMins)}–
                  {formatMinutesAsHHMM(dragPreview.endMins)}
                </span>
              </>
            )}
          </div>,
          document.body
        )}

      {/* Anchored Side-Below Templates & Day Tools Popover (Non-blocking — lets user still view/use page) */}
      {isTemplateMenuOpen &&
        templatePopoverPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={templatePopoverRef}
            role="dialog"
            aria-label="Timetable Templates and Day Tools"
            style={{
              top: `${templatePopoverPos.top}px`,
              left: `${templatePopoverPos.left}px`,
              maxHeight: `${templatePopoverPos.maxHeight}px`,
            }}
            className={`fixed z-[80] w-[calc(100vw-24px)] sm:w-[390px] overflow-y-auto rounded-2xl border p-4 shadow-2xl space-y-4 ${
              isAmoledTheme
                ? 'bg-black border-white/30'
                : 'bg-[var(--surface-panel)]/98 backdrop-blur-xl border-zinc-700/85'
            }`}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-800">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
                <span>Templates &amp; Day Hours</span>
              </div>
              <button
                type="button"
                onClick={() => setIsTemplateMenuOpen(false)}
                className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
                aria-label="Close templates popover"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* 1. Schedule Templates */}
            <div className="space-y-2">
              {TIMETABLE_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleRequestApplyTemplate(tpl.id)}
                  className="w-full text-left p-2.5 rounded-xl border border-zinc-800 bg-zinc-950/90 hover:border-cyan-400/55 hover:bg-zinc-900 transition-colors cursor-pointer space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">{tpl.name}</span>
                    <span className="text-[10px] font-mono text-cyan-300 shrink-0">
                      {tpl.periods.length} {tpl.periods.length === 1 ? 'period' : 'periods'}
                    </span>
                  </div>
                  <div className="text-[11px] font-sans text-zinc-400 leading-snug">
                    {tpl.subtitle}
                  </div>
                </button>
              ))}
            </div>

            {/* 2. Timeline Visible Hours */}
            <div className="space-y-1.5 pt-2 border-t border-zinc-800">
              <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400 block">
                Visible Hours
              </span>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[11px] text-zinc-400 space-y-1">
                  <span>Start</span>
                  <select
                    value={timetableState.dayStartHour}
                    onChange={(e) =>
                      onChangeDayBounds(Number(e.target.value), timetableState.dayEndHour)
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-white"
                  >
                    {[0, 4, 5, 6, 7, 8, 9, 10].map((h) => (
                      <option key={h} value={h}>
                        {formatHourLabel(h)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-[11px] text-zinc-400 space-y-1">
                  <span>End</span>
                  <select
                    value={timetableState.dayEndHour}
                    onChange={(e) =>
                      onChangeDayBounds(timetableState.dayStartHour, Number(e.target.value))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-white"
                  >
                    {[18, 19, 20, 21, 22, 23, 24].map((h) => (
                      <option key={h} value={h}>
                        {h === 24 ? '12 AM (End)' : formatHourLabel(h)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Side-Below Reminder Sound Quick Picker Popover */}
      {isSoundMenuOpen &&
        soundPopoverPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={soundPopoverRef}
            role="dialog"
            aria-label="Reminder Sound Picker"
            style={{ top: `${soundPopoverPos.top}px`, left: `${soundPopoverPos.left}px` }}
            className={`fixed z-[80] w-[270px] rounded-2xl border p-3.5 shadow-2xl space-y-2.5 ${
              isAmoledTheme
                ? 'bg-black border-white/30'
                : 'bg-[var(--surface-panel)]/98 backdrop-blur-xl border-zinc-700/85'
            }`}
          >
            <div className="flex items-center justify-between pb-1.5 border-b border-zinc-800">
              <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5 text-cyan-300" />
                <span>Reminder Sound</span>
              </span>
              <button
                type="button"
                onClick={() => setIsSoundMenuOpen(false)}
                className="p-1 rounded text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'chime', label: 'Classic Chime' },
                  { id: 'crystal', label: 'Crystal Bell' },
                  { id: 'cosmic', label: 'Cosmic Pulse' },
                  { id: 'zen', label: 'Zen Bowl' },
                  { id: 'alert', label: 'Crisp Ping' },
                  ...(customReminderSound
                    ? [{ id: 'custom' as const, label: customReminderSound.name.slice(0, 14) }]
                    : []),
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-no-tap-sound="true"
                  onClick={() => {
                    playReminderPreset(opt.id, customReminderSound, 'timetable');
                    onChangeReminderSound?.(opt.id);
                  }}
                  className={`px-2 py-1.5 rounded-lg border text-[11px] font-medium truncate text-left cursor-pointer transition-colors ${
                    reminderSound === opt.id
                      ? 'bg-cyan-400/20 border-cyan-400 text-cyan-200 font-semibold'
                      : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {onOpenReminderSoundSettings && (
              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  setIsSoundMenuOpen(false);
                  onOpenReminderSoundSettings();
                }}
                className="w-full py-1.5 px-2.5 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-[11px] font-medium text-cyan-300 cursor-pointer"
              >
                Import Custom 3–4s / Tap Sounds...
              </button>
            )}
          </div>,
          document.body
        )}

      {/* Quick-Edit Popover */}
      {quickEditPeriod && quickEditState && (
        <TimetableQuickEditPopover
          period={quickEditPeriod}
          selectedDate={selectedDate}
          targetDow={quickEditState.targetDow}
          onSave={onUpsertPeriod}
          onDelete={(id) => {
            onDeletePeriod(id);
            setQuickEditState(null);
            if (selectedPeriodId === id) setSelectedPeriodId(null);
          }}
          onOpenFullModal={(p) => {
            setQuickEditState(null);
            openEditPeriod(p);
          }}
          onClose={() => setQuickEditState(null)}
          isAmoledTheme={isAmoledTheme}
          isPearlTheme={isPearlTheme}
        />
      )}

      {/* Add / Modify Period Side Panel (Non-blocking — lets user still view/use timetable & page) */}
      {editorOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <form
            onSubmit={handleSavePeriod}
            role="dialog"
            aria-labelledby="timetable-editor-title"
            className={`fixed bottom-3 left-3 right-3 sm:left-auto sm:bottom-auto sm:top-20 sm:right-4 z-[85] w-auto sm:w-[400px] max-h-[75vh] sm:max-h-[calc(100vh-96px)] overflow-y-auto rounded-2xl border p-5 shadow-2xl space-y-4 ${
              isAmoledTheme
                ? 'bg-black border-white/30'
                : 'bg-[var(--surface-panel)]/98 backdrop-blur-xl border-zinc-700/85'
            }`}
          >
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                <div>
                  <h4
                    id="timetable-editor-title"
                    className="font-display text-lg font-bold text-white"
                  >
                    {editingId ? 'Modify Period' : 'Add Period'}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Title */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-300">Period Name</label>
                <input
                  type="text"
                  autoFocus={!editingId}
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder="Enter period name..."
                  required
                  className="w-full px-3 py-2 text-sm rounded-lg bg-zinc-950 border border-zinc-800 text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              {/* Category + Optional Linked Habit */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-300">
                    Category
                  </label>
                  <select
                    value={draftCategory}
                    onChange={(e) => setDraftCategory(e.target.value as TimetableCategory)}
                    className="w-full px-3 py-2 text-xs rounded-lg bg-zinc-950 border border-zinc-800 text-white focus:outline-none focus:border-cyan-400"
                  >
                    {CATEGORY_OPTIONS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                {draftCategory === 'habit' && habits.length > 0 ? (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-300">
                      Link Custom Habit
                    </label>
                    <select
                      value={draftHabitId}
                      onChange={(e) => setDraftHabitId(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg bg-zinc-950 border border-zinc-800 text-white focus:outline-none focus:border-cyan-400"
                    >
                      <option value="">General Habit</option>
                      {habits.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-300">
                      Built-In Reminder
                    </label>
                    <select
                      value={draftReminder === null ? 'off' : String(draftReminder)}
                      onChange={(e) =>
                        setDraftReminder(e.target.value === 'off' ? null : Number(e.target.value))
                      }
                      className="w-full px-3 py-2 text-xs rounded-lg bg-zinc-950 border border-zinc-800 text-white focus:outline-none focus:border-cyan-400"
                    >
                      {REMINDER_LEAD_OPTIONS.map((opt) => (
                        <option
                          key={String(opt.value)}
                          value={opt.value === null ? 'off' : String(opt.value)}
                        >
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {draftCategory === 'habit' && habits.length > 0 && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-300">
                    Built-In Reminder
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {REMINDER_LEAD_OPTIONS.map((opt) => (
                      <button
                        key={String(opt.value)}
                        type="button"
                        onClick={() => setDraftReminder(opt.value)}
                        className={`px-2.5 py-1 rounded-md border text-xs cursor-pointer ${
                          draftReminder === opt.value
                            ? 'bg-cyan-400/20 border-cyan-400 text-cyan-200 font-semibold'
                            : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Start / End Time + Quick Duration Chips */}
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-zinc-300">Start Time</label>
                    <input
                      type="time"
                      value={draftStart}
                      onChange={(e) => setDraftStart(e.target.value)}
                      required
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-zinc-950 border border-zinc-800 text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-zinc-300">End Time</label>
                    <input
                      type="time"
                      value={draftEnd}
                      onChange={(e) => setDraftEnd(e.target.value)}
                      required
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-zinc-950 border border-zinc-800 text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-mono text-zinc-400 mr-1">Length:</span>
                  {DURATION_CHIPS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => applyDurationToDraft(m)}
                      className="px-2 py-1 rounded border border-zinc-800 bg-zinc-950 hover:border-cyan-400/50 text-[11px] font-mono text-zinc-300 cursor-pointer"
                    >
                      {formatDurationCompact(m)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Repeat Days or Selected Date Only */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-300">Schedule Days</span>
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setDraftSpecificDate('');
                        setDraftDays([1, 2, 3, 4, 5]);
                      }}
                      className="text-cyan-300 hover:underline cursor-pointer"
                    >
                      Weekdays
                    </button>
                    <span className="text-zinc-700">·</span>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftSpecificDate('');
                        setDraftDays([0, 1, 2, 3, 4, 5, 6]);
                      }}
                      className="text-cyan-300 hover:underline cursor-pointer"
                    >
                      Everyday
                    </button>
                    <span className="text-zinc-700">·</span>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftSpecificDate(selectedDate || formatLocalYMD(new Date()));
                        setDraftDays([]);
                      }}
                      className={`hover:underline cursor-pointer ${
                        draftSpecificDate ? 'text-emerald-300 font-semibold' : 'text-zinc-400'
                      }`}
                    >
                      Only {selectedDate}
                    </button>
                  </div>
                </div>

                {draftSpecificDate ? (
                  <div className="px-3 py-2 rounded-lg bg-emerald-950/30 border border-emerald-500/35 flex items-center justify-between text-xs text-emerald-200">
                    <span>One-time period on {draftSpecificDate}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftSpecificDate('');
                        setDraftDays([1, 2, 3, 4, 5]);
                      }}
                      className="text-zinc-300 hover:text-white underline cursor-pointer"
                    >
                      Make Recurring
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-7 gap-1.5">
                    {WEEKDAY_ORDER.map((dow) => {
                      const active = draftDays.includes(dow);
                      return (
                        <button
                          key={dow}
                          type="button"
                          onClick={() => toggleDaySelection(dow)}
                          className={`py-1.5 rounded-lg border text-xs font-mono transition-colors cursor-pointer ${
                            active
                              ? 'bg-cyan-400 text-zinc-950 border-cyan-300 font-bold'
                              : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
                          }`}
                        >
                          {WEEKDAY_SHORT[dow]}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Color Accent */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-300">Color</span>
                  <span className="text-[11px] font-mono text-zinc-400">
                    {TIMETABLE_COLOR_CHOICES.find((c) => c.id === draftColor)?.name || draftColor}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {TIMETABLE_COLOR_CHOICES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setDraftColor(c.id)}
                      title={c.name}
                      className={`w-6 h-6 rounded-full border-2 transition-transform cursor-pointer ${
                        COLOR_STYLES[c.id].dot
                      } ${
                        draftColor === c.id ? 'border-white scale-110' : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                      aria-label={`Select ${c.name}`}
                    />
                  ))}
                </div>
              </div>

              {/* Motivation / Reminder Note */}
              <div className="space-y-1">
                <label className="block text-xs font-medium text-zinc-300">
                  Note (Optional)
                </label>
                <input
                  type="text"
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder="Optional note..."
                  className="w-full px-3 py-2 text-xs rounded-lg bg-zinc-950 border border-zinc-800 text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              {/* Footer Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800">
                <div className="flex items-center gap-2">
                  {editingId && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          playDeskClick();
                          onDeletePeriod(editingId);
                          setEditorOpen(false);
                        }}
                        className="flex items-center gap-1 px-2.5 py-2 rounded-lg border border-red-500/40 bg-red-950/30 text-xs font-medium text-red-300 hover:bg-red-950/60 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDuplicatePeriod}
                        className="flex items-center gap-1 px-2.5 py-2 rounded-lg border border-zinc-700 bg-zinc-900 text-xs font-medium text-zinc-200 hover:border-zinc-500 cursor-pointer"
                        title="Create next consecutive copy"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Duplicate</span>
                      </button>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setEditorOpen(false)}
                    className="px-3.5 py-2 rounded-lg border border-zinc-800 bg-zinc-900 text-xs font-medium text-zinc-300 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-zinc-950 text-xs font-bold cursor-pointer"
                  >
                    {editingId ? 'Save Changes' : 'Add to Timetable'}
                  </button>
                </div>
              </div>
            </form>,
          document.body
        )}
    </div>
  );
};
