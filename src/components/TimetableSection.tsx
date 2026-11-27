import {
  Bell,
  BellOff,
  Calendar,
  Check,
  Clock,
  Columns3,
  Copy,
  Edit3,
  LayoutList,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Sparkles,
  Sunrise,
  Sun,
  Sunset,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { playDeskClick, playEarnedChime } from '../lib/audioAlert';
import { formatLocalYMD, isValidYmd, parseLocalYmd } from '../lib/sessionRollover';
import {
  formatDurationCompact,
  formatMinutesAsHHMM,
  getPeriodDurationMinutes,
  getPeriodsForDate,
  getTodayOccurrenceKey,
  parseHHMMToMinutes,
  TIMETABLE_TEMPLATES,
  TimetableCategory,
  TimetableColor,
  TimetableLayoutId,
  TimetablePeriod,
  TimetableState,
} from '../lib/timetableAndWorkspace';
import { CustomHabit } from '../types/tracker';

interface TimetableSectionProps {
  timetableState: TimetableState;
  selectedDate: string;
  currentSystemDate: string;
  habits: CustomHabit[];
  timetableAlertsEnabled: boolean;
  onToggleTimetableAlerts: () => void;
  onChangeLayout: (layout: TimetableLayoutId) => void;
  onChangeDayBounds: (dayStartHour: number, dayEndHour: number) => void;
  onUpsertPeriod: (period: TimetablePeriod) => void;
  onDeletePeriod: (periodId: string) => void;
  onApplyTemplate: (templateId: string) => void;
  onTogglePeriodComplete: (occurrenceKey: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onStartPeriodTimer: (period: TimetablePeriod) => void;
  isCosmicTheme?: boolean;
  isAmoledTheme?: boolean;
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
    surface: 'bg-emerald-950/35 hover:bg-emerald-950/50',
    border: 'border-emerald-500/35',
    accentText: 'text-emerald-300',
    dot: 'bg-emerald-400',
    button: 'bg-emerald-400 text-zinc-950 hover:bg-emerald-300',
  },
  cyan: {
    surface: 'bg-cyan-950/35 hover:bg-cyan-950/50',
    border: 'border-cyan-500/35',
    accentText: 'text-cyan-300',
    dot: 'bg-cyan-400',
    button: 'bg-cyan-400 text-zinc-950 hover:bg-cyan-300',
  },
  amber: {
    surface: 'bg-amber-950/35 hover:bg-amber-950/50',
    border: 'border-amber-500/35',
    accentText: 'text-amber-300',
    dot: 'bg-amber-400',
    button: 'bg-amber-400 text-zinc-950 hover:bg-amber-300',
  },
  violet: {
    surface: 'bg-violet-950/35 hover:bg-violet-950/50',
    border: 'border-violet-500/35',
    accentText: 'text-violet-300',
    dot: 'bg-violet-400',
    button: 'bg-violet-400 text-zinc-950 hover:bg-violet-300',
  },
  rose: {
    surface: 'bg-rose-950/35 hover:bg-rose-950/50',
    border: 'border-rose-500/35',
    accentText: 'text-rose-300',
    dot: 'bg-rose-400',
    button: 'bg-rose-400 text-zinc-950 hover:bg-rose-300',
  },
  white: {
    surface: 'bg-zinc-900/75 hover:bg-zinc-900',
    border: 'border-white/25',
    accentText: 'text-white',
    dot: 'bg-white',
    button: 'bg-white text-black hover:bg-zinc-200',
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

const QUICK_TITLE_PRESETS: Array<{ title: string; category: TimetableCategory; color: TimetableColor; mins: number }> = [
  { title: 'Deep Study', category: 'study', color: 'emerald', mins: 90 },
  { title: 'Short Break', category: 'break', color: 'amber', mins: 20 },
  { title: 'Skill Practice', category: 'habit', color: 'violet', mins: 60 },
  { title: 'Revision Sprint', category: 'study', color: 'cyan', mins: 60 },
  { title: 'Workout / Walk', category: 'habit', color: 'rose', mins: 45 },
  { title: 'Wind-Down', category: 'sleep', color: 'white', mins: 30 },
];

const DURATION_CHIPS = [20, 30, 45, 60, 90, 120];

const REMINDER_LEAD_OPTIONS: Array<{ value: number | null; label: string }> = [
  { value: null, label: 'Off' },
  { value: 0, label: 'At start' },
  { value: 5, label: '5m before' },
  { value: 10, label: '10m before' },
  { value: 15, label: '15m before' },
];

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
  timetableAlertsEnabled,
  onToggleTimetableAlerts,
  onChangeLayout,
  onChangeDayBounds,
  onUpsertPeriod,
  onDeletePeriod,
  onApplyTemplate,
  onTogglePeriodComplete,
  onUndo,
  onRedo,
  onStartPeriodTimer,
  isCosmicTheme = false,
  isAmoledTheme = false,
}) => {
  const [nowClock, setNowClock] = useState(() => new Date());
  const [isTemplateMenuOpen, setIsTemplateMenuOpen] = useState(false);

  // Modal state for Quick Plot / Modify Period
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('Deep Study');
  const [draftCategory, setDraftCategory] = useState<TimetableCategory>('study');
  const [draftHabitId, setDraftHabitId] = useState<string>('');
  const [draftStart, setDraftStart] = useState('09:00');
  const [draftEnd, setDraftEnd] = useState('10:30');
  const [draftColor, setDraftColor] = useState<TimetableColor>('emerald');
  const [draftReminder, setDraftReminder] = useState<number | null>(5);
  const [draftDays, setDraftDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [draftSpecificDate, setDraftSpecificDate] = useState<string>('');
  const [draftNote, setDraftNote] = useState('');

  useEffect(() => {
    const id = window.setInterval(() => setNowClock(new Date()), 15000);
    return () => window.clearInterval(id);
  }, []);

  const periodsForSelectedDate = useMemo(
    () => getPeriodsForDate(timetableState.periods, selectedDate),
    [timetableState.periods, selectedDate]
  );

  const totalPlannedMinsToday = useMemo(
    () => periodsForSelectedDate.reduce((acc, p) => acc + getPeriodDurationMinutes(p), 0),
    [periodsForSelectedDate]
  );

  const completedSet = useMemo(
    () => new Set(timetableState.completedOccurrenceKeys),
    [timetableState.completedOccurrenceKeys]
  );

  const isViewingToday = selectedDate === currentSystemDate;
  const nowMinutesOfDay = nowClock.getHours() * 60 + nowClock.getMinutes();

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
    setDraftTitle('Deep Study');
    setDraftCategory('study');
    setDraftHabitId('');
    setDraftStart(fallbackStart);
    setDraftEnd(endStr);
    setDraftColor('emerald');
    setDraftReminder(5);
    if (opts?.onlyThisDate) {
      setDraftSpecificDate(selectedDate);
      setDraftDays([]);
    } else if (typeof opts?.dayOfWeek === 'number') {
      setDraftSpecificDate('');
      setDraftDays([opts.dayOfWeek]);
    } else {
      const selDow = isValidYmd(selectedDate) ? parseLocalYmd(selectedDate).getDay() : new Date().getDay();
      setDraftSpecificDate('');
      setDraftDays(selDow >= 1 && selDow <= 5 ? [1, 2, 3, 4, 5] : [0, 6]);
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

  const cardSurfaceClass = isAmoledTheme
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

  const HOUR_HEIGHT_PX = 56;
  const totalTimelineHeight = hoursRange.hrs.length * HOUR_HEIGHT_PX;
  const nowMarkerTopPx =
    ((nowMinutesOfDay - hoursRange.startH * 60) / 60) * HOUR_HEIGHT_PX;
  const showNowMarker =
    isViewingToday &&
    nowMinutesOfDay >= hoursRange.startH * 60 &&
    nowMinutesOfDay <= hoursRange.endH * 60;

  const canUndo = timetableState.historyPast.length > 0;
  const canRedo = timetableState.historyFuture.length > 0;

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

  return (
    <div className={`studio-card relative rounded-2xl border p-5 sm:p-6 space-y-5 ${cardSurfaceClass}`}>
      {/* Header Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-zinc-800/80">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
              Daily Timetable &amp; Built-In Alerts
            </h3>
          </div>
          {/* Quiet Zero-Pill Metadata Line */}
          <div className="flex flex-wrap items-center gap-2 text-xs font-sans text-zinc-400 tabular-nums">
            <span>
              {periodsForSelectedDate.length}{' '}
              {periodsForSelectedDate.length === 1 ? 'period' : 'periods'} on {selectedDate}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatDurationCompact(totalPlannedMinsToday)} scheduled</span>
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
              title="Toggle built-in timetable period reminders"
            >
              {timetableAlertsEnabled ? (
                <Bell className="w-3.5 h-3.5" />
              ) : (
                <BellOff className="w-3.5 h-3.5" />
              )}
              <span>{timetableAlertsEnabled ? 'Built-in alerts on' : 'Alerts muted'}</span>
            </button>
            {isViewingToday && activePeriod && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-cyan-300 font-medium">
                  Now: {activePeriod.title} ({activePeriod.startTime}–{activePeriod.endTime})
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

        {/* Controls: Layout Switcher + Undo/Redo + Templates + Add Period */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* 4 Customizable Paid-App Timetable Layouts */}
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

          {/* Undo & Redo Buttons (always visible so users can revert/redo anytime) */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onUndo();
              }}
              disabled={!canUndo}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900/90 text-xs font-medium text-zinc-300 hover:text-white hover:border-zinc-600 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
              title="Undo last timetable change"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Undo</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onRedo();
              }}
              disabled={!canRedo}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900/90 text-xs font-medium text-zinc-300 hover:text-white hover:border-zinc-600 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
              title="Redo timetable change"
            >
              <Redo2 className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Redo</span>
            </button>
          </div>

          {/* Templates & Hours Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                setIsTemplateMenuOpen((v) => !v);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900/90 hover:bg-zinc-800 text-xs font-medium text-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
              title="Apply schedule templates or adjust visible hours"
            >
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              <span>Templates</span>
            </button>

            {isTemplateMenuOpen && (
              <div className="absolute right-0 top-full mt-2 w-80 max-w-[90vw] z-40 p-4 rounded-xl bg-[#0e1015] border border-zinc-700/80 shadow-2xl space-y-4">
                <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
                  <span className="text-xs font-semibold text-white">
                    Starter Templates &amp; Day Hours
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsTemplateMenuOpen(false)}
                    className="p-1 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Day Hour Range Customization */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-mono text-zinc-400">
                    Timeline Visible Hours
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[11px] text-zinc-400 space-y-1">
                      <span>Day Starts</span>
                      <select
                        value={timetableState.dayStartHour}
                        onChange={(e) =>
                          onChangeDayBounds(Number(e.target.value), timetableState.dayEndHour)
                        }
                        className="w-full px-2 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-white"
                      >
                        {[0, 4, 5, 6, 7, 8, 9, 10].map((h) => (
                          <option key={h} value={h}>
                            {formatHourLabel(h)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-[11px] text-zinc-400 space-y-1">
                      <span>Day Ends</span>
                      <select
                        value={timetableState.dayEndHour}
                        onChange={(e) =>
                          onChangeDayBounds(timetableState.dayStartHour, Number(e.target.value))
                        }
                        className="w-full px-2 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-white"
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

                {/* Templates List (all Undoable!) */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-mono text-zinc-400">
                    1-Click Templates (Undoable anytime)
                  </span>
                  <div className="space-y-1.5">
                    {TIMETABLE_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          playEarnedChime();
                          onApplyTemplate(tpl.id);
                          setIsTemplateMenuOpen(false);
                        }}
                        className="w-full text-left p-2.5 rounded-lg border border-zinc-800 bg-zinc-950/80 hover:border-cyan-400/50 hover:bg-zinc-900 transition-colors cursor-pointer"
                      >
                        <div className="text-xs font-semibold text-white">{tpl.name}</div>
                        <div className="text-[11px] text-zinc-400 mt-0.5">{tpl.subtitle}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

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

      {/* VIEW 1: VISUAL TIMELINE (Click any empty hour to plot!) */}
      {timetableState.layout === 'timeline' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] font-sans text-zinc-400">
            <span>Click any empty hour row to plot a period right at that time.</span>
            {periodsForSelectedDate.length === 0 && (
              <button
                type="button"
                onClick={() => openCreatePeriod({ startTime: '09:00' })}
                className="text-cyan-300 hover:text-cyan-200 font-medium cursor-pointer"
              >
                + Plot First Block
              </button>
            )}
          </div>

          <div className="relative rounded-xl border border-zinc-800/80 bg-zinc-950/60 overflow-x-auto">
            <div className="relative min-w-[320px]" style={{ height: `${totalTimelineHeight}px` }}>
              {/* Hour Grid Rows */}
              {hoursRange.hrs.map((hr, idx) => {
                const topPx = idx * HOUR_HEIGHT_PX;
                const hhmm = `${hr.toString().padStart(2, '0')}:00`;
                return (
                  <div
                    key={hr}
                    onClick={() => openCreatePeriod({ startTime: hhmm })}
                    style={{ top: `${topPx}px`, height: `${HOUR_HEIGHT_PX}px` }}
                    className="group absolute inset-x-0 border-b border-zinc-800/50 flex items-start hover:bg-white/[0.025] transition-colors cursor-pointer"
                    title={`Click to plot a period at ${hhmm}`}
                  >
                    <div className="w-16 sm:w-20 shrink-0 px-2.5 pt-1.5 text-[11px] font-mono tabular-nums text-zinc-500 select-none">
                      {formatHourLabel(hr)}
                    </div>
                    <div className="flex-1 h-full border-l border-zinc-800/60 flex items-center justify-end pr-3">
                      <span className="opacity-0 group-hover:opacity-100 text-[11px] font-sans text-cyan-300 transition-opacity">
                        + Plot {hhmm}
                      </span>
                    </div>
                  </div>
                );
              })}

              {/* Live "Now" Indicator Needle */}
              {showNowMarker && (
                <div
                  className="pointer-events-none absolute left-14 sm:left-16 right-0 z-20 flex items-center"
                  style={{ top: `${nowMarkerTopPx}px` }}
                >
                  <span className="px-1.5 py-0.5 rounded bg-emerald-400 text-zinc-950 font-mono text-[10px] font-bold tabular-nums -ml-2 shadow">
                    {formatMinutesAsHHMM(nowMinutesOfDay)}
                  </span>
                  <div className="flex-1 h-[1.5px] bg-emerald-400/80" />
                </div>
              )}

              {/* Plotted Period Cards */}
              {periodsForSelectedDate.map((period) => {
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
                const cStyle = COLOR_STYLES[period.color] || COLOR_STYLES.emerald;
                const occKey = getTodayOccurrenceKey(selectedDate, period.id);
                const isDone = completedSet.has(occKey);
                const isCurrent = activePeriod?.id === period.id;

                return (
                  <div
                    key={period.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      openEditPeriod(period);
                    }}
                    style={{ top: `${topPx}px`, height: `${heightPx}px` }}
                    className={`absolute left-[70px] sm:left-[86px] right-2.5 z-10 rounded-lg border px-3 py-1.5 flex items-center justify-between gap-2 transition-all cursor-pointer ${
                      cStyle.surface
                    } ${isCurrent ? 'ring-1 ring-white/60 border-white/60' : cStyle.border} ${
                      isDone ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          playDeskClick();
                          onTogglePeriodComplete(occKey);
                        }}
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                          isDone
                            ? 'bg-emerald-400 border-emerald-300 text-zinc-950'
                            : 'border-zinc-500 hover:border-white text-transparent'
                        }`}
                        title={isDone ? 'Mark uncompleted' : 'Mark period complete'}
                      >
                        <Check className="w-3 h-3 stroke-[3]" />
                      </button>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`text-xs sm:text-sm font-semibold text-white truncate ${
                              isDone ? 'line-through text-zinc-400' : ''
                            }`}
                          >
                            {period.title}
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-zinc-300 shrink-0">
                            {period.startTime}–{period.endTime}
                          </span>
                          {period.reminderMinutesBefore !== null && (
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
                        {heightPx >= 54 && period.note && (
                          <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                            {period.note}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          playDeskClick();
                          onStartPeriodTimer(period);
                        }}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${cStyle.button}`}
                        title={`Start live ${period.category} timer for "${period.title}"`}
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span className="hidden sm:inline">Start</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditPeriod(period);
                        }}
                        className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-black/30 cursor-pointer"
                        title="Modify period"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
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
                        const cStyle = COLOR_STYLES[period.color] || COLOR_STYLES.emerald;
                        const occKey = getTodayOccurrenceKey(selectedDate, period.id);
                        const isDone = completedSet.has(occKey);
                        return (
                          <div
                            key={period.id}
                            onClick={() => openEditPeriod(period)}
                            className={`p-3 rounded-lg border transition-colors cursor-pointer space-y-2 ${
                              cStyle.surface
                            } ${cStyle.border} ${isDone ? 'opacity-60' : ''}`}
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
                                      : 'border-zinc-500 hover:border-white text-transparent'
                                  }`}
                                >
                                  <Check className="w-3 h-3 stroke-[3]" />
                                </button>
                                <div className="min-w-0">
                                  <div
                                    className={`text-xs font-semibold text-white truncate ${
                                      isDone ? 'line-through text-zinc-400' : ''
                                    }`}
                                  >
                                    {period.title}
                                  </div>
                                  <div className="text-[11px] font-mono tabular-nums text-zinc-300 mt-0.5">
                                    {period.startTime} – {period.endTime} ·{' '}
                                    {formatDurationCompact(getPeriodDurationMinutes(period))}
                                  </div>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  playDeskClick();
                                  onStartPeriodTimer(period);
                                }}
                                className={`px-2 py-1 rounded text-[10px] font-bold shrink-0 cursor-pointer ${cStyle.button}`}
                                title="Start timer for this block"
                              >
                                Start
                              </button>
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

      {/* VIEW 3: WEEKLY PERIOD MATRIX (Mon–Sun Grid) */}
      {timetableState.layout === 'weekly' && (
        <div className="overflow-x-auto pb-1">
          <div className="grid grid-cols-7 gap-2 min-w-[780px]">
            {WEEKDAY_ORDER.map((dow) => {
              const isSelectedDay = dow === selectedDow;
              const dayPeriods = timetableState.periods
                .filter((p) => {
                  if (p.specificDate) {
                    return isValidYmd(p.specificDate) && parseLocalYmd(p.specificDate).getDay() === dow && p.specificDate === selectedDate;
                  }
                  return Array.isArray(p.days) && p.days.includes(dow);
                })
                .slice()
                .sort((a, b) => parseHHMMToMinutes(a.startTime) - parseHHMMToMinutes(b.startTime));

              return (
                <div
                  key={dow}
                  className={`rounded-xl border p-2.5 flex flex-col gap-2 min-h-[240px] ${
                    isSelectedDay
                      ? 'bg-zinc-900/80 border-cyan-400/50'
                      : 'bg-zinc-950/60 border-zinc-800/80'
                  }`}
                >
                  <div className="flex items-center justify-between pb-1.5 border-b border-zinc-800/80">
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
                      className="p-1 rounded text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
                      title={`Add period on ${WEEKDAY_SHORT[dow]}`}
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="space-y-1.5 flex-1">
                    {dayPeriods.length === 0 ? (
                      <div className="text-[11px] text-zinc-600 py-6 text-center">Free</div>
                    ) : (
                      dayPeriods.map((period) => {
                        const cStyle = COLOR_STYLES[period.color] || COLOR_STYLES.emerald;
                        return (
                          <div
                            key={`${dow}_${period.id}`}
                            onClick={() => openEditPeriod(period)}
                            className={`p-2 rounded-lg border text-left transition-colors cursor-pointer space-y-1 ${cStyle.surface} ${cStyle.border}`}
                          >
                            <div className="text-[10px] font-mono tabular-nums text-zinc-300">
                              {period.startTime}–{period.endTime}
                            </div>
                            <div className="text-xs font-semibold text-white truncate">
                              {period.title}
                            </div>
                            <div className="flex items-center justify-between pt-0.5">
                              <span className="text-[10px] text-zinc-400 capitalize">
                                {period.category}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  playDeskClick();
                                  onStartPeriodTimer(period);
                                }}
                                className="text-[10px] font-semibold text-cyan-300 hover:text-white cursor-pointer"
                              >
                                Start
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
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
                const cStyle = COLOR_STYLES[period.color] || COLOR_STYLES.emerald;
                const occKey = getTodayOccurrenceKey(selectedDate, period.id);
                const isDone = completedSet.has(occKey);
                const isCurrent = activePeriod?.id === period.id;

                return (
                  <div
                    key={period.id}
                    className={`px-4 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 transition-colors ${
                      isCurrent ? 'bg-white/[0.04]' : 'hover:bg-white/[0.02]'
                    } ${isDone ? 'opacity-60' : ''}`}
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
                            : 'border-zinc-500 hover:border-white text-transparent'
                        }`}
                      >
                        <Check className="w-3 h-3 stroke-[3]" />
                      </button>

                      <span className={`w-2 h-2 rounded-full shrink-0 ${cStyle.dot}`} />

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-sm font-semibold text-white ${
                              isDone ? 'line-through text-zinc-400' : ''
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
                          <span>{formatDurationCompact(getPeriodDurationMinutes(period))}</span>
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
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          playDeskClick();
                          onStartPeriodTimer(period);
                        }}
                        className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${cStyle.button}`}
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Start Timer</span>
                      </button>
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

      {/* Quick Plot / Modify Period Modal (Portaled to document.body) */}
      {editorOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="timetable-editor-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setEditorOpen(false);
            }}
          >
            <form
              onSubmit={handleSavePeriod}
              className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-[#111216] border border-zinc-700/80 p-5 sm:p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                <div>
                  <h4
                    id="timetable-editor-title"
                    className="font-display text-lg font-bold text-white"
                  >
                    {editingId ? 'Modify Timetable Period' : 'Plot New Period'}
                  </h4>
                  <p className="text-xs text-zinc-400">
                    Schedule work, study, break, or habit blocks with built-in alerts.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 1-Click Quick Suggestions when creating */}
              {!editingId && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-mono text-zinc-400">Quick Pick</span>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_TITLE_PRESETS.map((preset) => (
                      <button
                        key={preset.title}
                        type="button"
                        onClick={() => {
                          playDeskClick();
                          setDraftTitle(preset.title);
                          setDraftCategory(preset.category);
                          setDraftColor(preset.color);
                          applyDurationToDraft(preset.mins);
                        }}
                        className="px-2.5 py-1 rounded-md border border-zinc-800 bg-zinc-900 hover:border-cyan-400/50 text-xs text-zinc-200 cursor-pointer"
                      >
                        {preset.title} ({preset.mins}m)
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Title */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-300">Period Name</label>
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder="e.g. System Design, DSA Practice, Break..."
                  required
                  className="w-full px-3 py-2 text-sm rounded-lg bg-zinc-950 border border-zinc-800 text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              {/* Category + Optional Linked Habit */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-300">
                    Tracker Mode (on Start)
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
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-zinc-300">Accent Color</span>
                <div className="flex items-center gap-2">
                  {(['emerald', 'cyan', 'amber', 'violet', 'rose', 'white'] as TimetableColor[]).map(
                    (c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setDraftColor(c)}
                        className={`w-6 h-6 rounded-full border-2 transition-transform cursor-pointer ${
                          COLOR_STYLES[c].dot
                        } ${
                          draftColor === c ? 'border-white scale-110' : 'border-transparent opacity-70 hover:opacity-100'
                        }`}
                        aria-label={`Select ${c} color`}
                      />
                    )
                  )}
                </div>
              </div>

              {/* Motivation / Reminder Note */}
              <div className="space-y-1">
                <label className="block text-xs font-medium text-zinc-300">
                  Reminder Note (Optional)
                </label>
                <input
                  type="text"
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder="Shown inside the built-in reminder when this period starts..."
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
            </form>
          </div>,
          document.body
        )}
    </div>
  );
};
