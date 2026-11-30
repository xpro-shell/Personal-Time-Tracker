import {
  Bell,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Coffee,
  Dumbbell,
  Edit3,
  Flame,
  Gamepad2,
  GripVertical,
  Heart,
  Layers,
  Moon,
  Music,
  Redo2,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { playDeskClick } from '../lib/audioAlert';
import { formatLocalYMD } from '../lib/sessionRollover';
import {
  formatDurationCompact,
  formatMinutesAsHHMM,
  getPeriodDurationMinutes,
  parseHHMMToMinutes,
  TimetableCategory,
  TimetableColor,
  TimetablePeriod,
} from '../lib/timetableAndWorkspace';
import { CustomHabit } from '../types/tracker';

export type ActivityBankIconKey =
  | 'study'
  | 'break'
  | 'habit'
  | 'life'
  | 'sleep'
  | 'custom'
  | 'dumbbell'
  | 'music'
  | 'flame'
  | 'code'
  | 'heart';

export interface ActivityBankChip {
  key: string;
  title: string;
  category: TimetableCategory;
  color: TimetableColor;
  defaultMins: number;
  linkedHabitId?: string;
  iconKey: ActivityBankIconKey;
}

const HABIT_COLOR_TO_TIMETABLE: Record<CustomHabit['colorTheme'], TimetableColor> = {
  purple: 'violet',
  amber: 'amber',
  emerald: 'emerald',
  blue: 'cyan',
  rose: 'rose',
  bronze: 'amber',
  indigo: 'cyan',
};

const HABIT_ICON_TO_KEY: Record<CustomHabit['iconType'], ActivityBankIconKey> = {
  music: 'music',
  dumbbell: 'dumbbell',
  book: 'study',
  flame: 'flame',
  sparkles: 'habit',
  code: 'code',
  heart: 'heart',
  moon: 'sleep',
};

export function buildActivityBankChips(habits: CustomHabit[]): ActivityBankChip[] {
  const habitChips: ActivityBankChip[] = habits.map((h) => ({
    key: `habit_${h.id}`,
    title: h.name,
    category: 'habit',
    color: HABIT_COLOR_TO_TIMETABLE[h.colorTheme] || 'violet',
    defaultMins: 30,
    linkedHabitId: h.id,
    iconKey: HABIT_ICON_TO_KEY[h.iconType] || 'habit',
  }));

  return [
    {
      key: 'study',
      title: 'Study',
      category: 'study',
      color: 'emerald',
      defaultMins: 60,
      iconKey: 'study',
    },
    {
      key: 'break',
      title: 'Break',
      category: 'break',
      color: 'amber',
      defaultMins: 15,
      iconKey: 'break',
    },
    ...habitChips,
    {
      key: 'life',
      title: 'Life / Leisure',
      category: 'life',
      color: 'rose',
      defaultMins: 60,
      iconKey: 'life',
    },
    {
      key: 'sleep',
      title: 'Sleep',
      category: 'sleep',
      color: 'white',
      defaultMins: 60,
      iconKey: 'sleep',
    },
    {
      key: 'custom',
      title: 'Custom',
      category: 'custom',
      color: 'cyan',
      defaultMins: 60,
      iconKey: 'custom',
    },
  ];
}

export function renderChipIcon(iconKey: ActivityBankIconKey, className = 'w-3.5 h-3.5') {
  switch (iconKey) {
    case 'study':
      return <BookOpen className={className} />;
    case 'break':
      return <Coffee className={className} />;
    case 'life':
      return <Gamepad2 className={className} />;
    case 'sleep':
      return <Moon className={className} />;
    case 'dumbbell':
      return <Dumbbell className={className} />;
    case 'music':
      return <Music className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'heart':
      return <Heart className={className} />;
    case 'habit':
      return <Sparkles className={className} />;
    case 'code':
    case 'custom':
    default:
      return <Layers className={className} />;
  }
}

const CHIP_COLORS: Record<TimetableColor, string> = {
  emerald: 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200 hover:border-emerald-400/70',
  cyan: 'border-cyan-500/40 bg-cyan-950/35 text-cyan-200 hover:border-cyan-400/70',
  amber: 'border-amber-500/40 bg-amber-950/35 text-amber-200 hover:border-amber-400/70',
  violet: 'border-violet-500/40 bg-violet-950/35 text-violet-200 hover:border-violet-400/70',
  rose: 'border-rose-500/40 bg-rose-950/35 text-rose-200 hover:border-rose-400/70',
  white: 'border-white/30 bg-black text-white hover:border-white/60',
  gold: 'border-amber-400/50 bg-[#1a1308] text-amber-200 hover:border-amber-300/80',
  royal: 'border-yellow-400/45 bg-[#1b0a14] text-amber-100 hover:border-yellow-300/80',
  synth: 'border-pink-500/50 bg-[#180822] text-pink-200 hover:border-pink-400/80',
  solar: 'border-yellow-400/55 bg-[#11151d] text-yellow-200 hover:border-yellow-300/80',
  cosmic: 'border-indigo-400/50 bg-[#080c22] text-indigo-100 hover:border-violet-400/80',
};

const PEARL_CHIP_COLORS: Record<TimetableColor, string> = {
  emerald: 'border-[#a7f3d0] bg-[#ecfdf5] text-[#065f46] hover:border-[#059669]',
  cyan: 'border-[#a5f3fc] bg-[#ecfeff] text-[#155e75] hover:border-[#0e7490]',
  amber: 'border-[#fde68a] bg-[#fffbeb] text-[#92400e] hover:border-[#b45309]',
  violet: 'border-[#ddd6fe] bg-[#f5f3ff] text-[#5b21b6] hover:border-[#6d28d9]',
  rose: 'border-[#fecdd3] bg-[#fff1f2] text-[#9f1239] hover:border-[#be123c]',
  white: 'border-[#e6d3dc] bg-[#ffffff] text-[#2b1624] hover:border-[#be123c]',
  gold: 'border-[#fde68a] bg-[#fefce8] text-[#854d0e] hover:border-[#b45309]',
  royal: 'border-[#fbcfe8] bg-[#fdf2f8] text-[#9d174d] hover:border-[#be185d]',
  synth: 'border-[#f5d0fe] bg-[#fdf4ff] text-[#86198f] hover:border-[#a21caf]',
  solar: 'border-[#fef08a] bg-[#fefce8] text-[#854d0e] hover:border-[#a16207]',
  cosmic: 'border-[#c7d2fe] bg-[#eef2ff] text-[#3730a3] hover:border-[#4338ca]',
};

const DOT_COLORS: Record<TimetableColor, string> = {
  emerald: 'bg-emerald-400',
  cyan: 'bg-cyan-400',
  amber: 'bg-amber-400',
  violet: 'bg-violet-400',
  rose: 'bg-rose-400',
  white: 'bg-white',
  gold: 'bg-amber-300',
  royal: 'bg-yellow-300',
  synth: 'bg-pink-400',
  solar: 'bg-yellow-400',
  cosmic: 'bg-indigo-400',
};

export const TIMETABLE_COLOR_CHOICES: Array<{ id: TimetableColor; name: string }> = [
  { id: 'emerald', name: 'Emerald' },
  { id: 'cyan', name: 'Cyan' },
  { id: 'violet', name: 'Violet' },
  { id: 'cosmic', name: 'Indigo' },
  { id: 'gold', name: 'Gold' },
  { id: 'royal', name: 'Crimson' },
  { id: 'synth', name: 'Neon Pink' },
  { id: 'rose', name: 'Rose' },
  { id: 'solar', name: 'Solar Yellow' },
  { id: 'amber', name: 'Amber' },
  { id: 'white', name: 'White' },
];

interface TimetableActivityBankProps {
  chips: ActivityBankChip[];
  armedChip: ActivityBankChip | null;
  onSelectArmedChip: (chip: ActivityBankChip | null) => void;
  onChipPointerDown: (chip: ActivityBankChip, e: React.PointerEvent<HTMLElement>) => void;
  desktopDropRef?: React.RefObject<HTMLElement | null>;
  mobileDropRef?: React.RefObject<HTMLDivElement | null>;
  isMovingPeriod?: boolean;
  isOverRemoveZone?: boolean;
  isDragging?: boolean;
  isAmoledTheme?: boolean;
  isPearlTheme?: boolean;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
}

export const TimetableActivityBank: React.FC<TimetableActivityBankProps> = ({
  chips,
  armedChip,
  onSelectArmedChip,
  onChipPointerDown,
  desktopDropRef,
  mobileDropRef,
  isMovingPeriod = false,
  isOverRemoveZone = false,
  isDragging = false,
  isAmoledTheme = false,
  isPearlTheme = false,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
}) => {
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  useEffect(() => {
    if (isDragging && mobileSheetOpen) {
      setMobileSheetOpen(false);
    }
  }, [isDragging, mobileSheetOpen]);

  const renderChipButton = (chip: ActivityBankChip, isMobile: boolean) => {
    const isArmed = armedChip?.key === chip.key;
    const palette = isPearlTheme ? PEARL_CHIP_COLORS : CHIP_COLORS;
    const colorCls = palette[chip.color] || palette.emerald;
    return (
      <button
        key={chip.key}
        type="button"
        onPointerDown={(e) => {
          onChipPointerDown(chip, e);
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (isMobile) setMobileSheetOpen(false);
        }}
        className={`touch-none select-none w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-left transition-all cursor-grab active:cursor-grabbing ${colorCls} ${
          isArmed ? 'ring-2 ring-white/80 brightness-110' : ''
        }`}
        title={`Drag "${chip.title}" (${chip.defaultMins}m) onto a slot, or tap to place`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <GripVertical className="w-3 h-3 opacity-60 shrink-0" />
          <span className="shrink-0">{renderChipIcon(chip.iconKey, 'w-3.5 h-3.5')}</span>
          <span className="text-xs font-semibold truncate">{chip.title}</span>
        </span>
        <span className="text-[10px] font-mono tabular-nums opacity-80 shrink-0">
          {chip.defaultMins}m
        </span>
      </button>
    );
  };

  return (
    <>
      {/* Desktop Right-Side Panel (also acts as Drag-Back Remove Zone!) */}
      <aside
        ref={desktopDropRef}
        aria-label="Activity Bank"
        className={`hidden lg:flex flex-col w-60 xl:w-64 shrink-0 rounded-xl border p-3.5 space-y-3 transition-all ${
          isOverRemoveZone
            ? 'bg-rose-950/55 border-rose-400 ring-2 ring-rose-400/70'
            : isMovingPeriod
            ? 'bg-zinc-950/90 border-dashed border-rose-400/60'
            : isAmoledTheme
            ? 'bg-black border-white/20'
            : isPearlTheme
            ? 'bg-[#fbf7f9] border-[#f0e2e9]'
            : 'bg-zinc-950/75 border-zinc-800/90'
        }`}
      >
        {isMovingPeriod ? (
          <div
            className={`rounded-lg border p-3 text-center space-y-1 transition-colors ${
              isOverRemoveZone
                ? 'bg-rose-500/20 border-rose-300 text-rose-100'
                : 'bg-rose-950/30 border-dashed border-rose-400/50 text-rose-200'
            }`}
          >
            <Trash2 className="w-4 h-4 mx-auto text-rose-300" />
            <div className="text-xs font-bold">
              {isOverRemoveZone ? 'Release to Remove' : 'Drop Here to Remove'}
            </div>
            <div className="text-[11px] opacity-85">
              Drag block back to return it from timetable
            </div>
          </div>
        ) : (
          <div className="space-y-0.5 pb-2 border-b border-zinc-800/80">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-mono uppercase tracking-wider font-semibold text-white">
                Activity Bank
              </h4>
              {armedChip && (
                <button
                  type="button"
                  onClick={() => onSelectArmedChip(null)}
                  className="text-[10px] font-mono text-cyan-300 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
            <p className="text-[11px] font-mono text-zinc-500">
              Drag to grid · Drop back to remove
            </p>
          </div>
        )}

        <div className="space-y-1.5 flex-1 max-h-[540px] overflow-y-auto pr-0.5">
          {chips.map((chip) => renderChipButton(chip, false))}
        </div>

        {(onUndo || onRedo) && (
          <div className="pt-2.5 mt-auto border-t border-zinc-800/80 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onUndo?.();
              }}
              disabled={!canUndo}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900/90 text-xs font-medium text-zinc-300 hover:text-white hover:border-zinc-600 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
              title="Undo"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onRedo?.();
              }}
              disabled={!canRedo}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900/90 text-xs font-medium text-zinc-300 hover:text-white hover:border-zinc-600 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
              title="Redo"
            >
              <span>Redo</span>
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </aside>

      {/* Mobile Collapsible Bottom Sheet Trigger (also acts as Drag-Back Remove Zone!) */}
      <div className="lg:hidden space-y-2">
        <div
          ref={mobileDropRef}
          className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 transition-all ${
            isOverRemoveZone
              ? 'bg-rose-950/75 border-rose-400 ring-2 ring-rose-400/70'
              : isMovingPeriod
              ? 'bg-rose-950/35 border-dashed border-rose-400/70'
              : isAmoledTheme
              ? 'bg-black border-white/20'
              : isPearlTheme
              ? 'bg-[#fbf7f9] border-[#f0e2e9]'
              : 'bg-zinc-950/80 border-zinc-800'
          }`}
        >
          {isMovingPeriod ? (
            <div className="w-full py-1 flex items-center justify-center gap-2 text-xs font-semibold text-rose-200">
              <Trash2 className="w-4 h-4 text-rose-300" />
              <span>
                {isOverRemoveZone
                  ? 'Release to remove from timetable'
                  : 'Drop here to return to Activity Bank (Remove)'}
              </span>
            </div>
          ) : (
            <>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">
                  Activity Bank
                  {armedChip ? ` · Placing "${armedChip.title}"` : ''}
                </div>
                <div className="text-[11px] text-zinc-400 truncate">
                  {armedChip
                    ? 'Tap any slot above to place, or cancel'
                    : 'Open to drag or tap-to-place blocks'}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {armedChip && (
                  <button
                    type="button"
                    onClick={() => onSelectArmedChip(null)}
                    className="px-2 py-1.5 rounded-lg border border-zinc-700 bg-zinc-900 text-[11px] text-zinc-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    setMobileSheetOpen((v) => !v);
                  }}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-400 text-zinc-950 text-xs font-bold cursor-pointer"
                >
                  <span>{mobileSheetOpen ? 'Close' : 'Chips'}</span>
                  {mobileSheetOpen ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronUp className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </>
          )}
        </div>

        {(onUndo || onRedo) && (
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onUndo?.();
              }}
              disabled={!canUndo}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900/90 text-xs font-medium text-zinc-300 hover:text-white disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              title="Undo"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onRedo?.();
              }}
              disabled={!canRedo}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900/90 text-xs font-medium text-zinc-300 hover:text-white disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              title="Redo"
            >
              <span>Redo</span>
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Collapsible Mobile Bottom Sheet (Portaled to document.body so parent hover transforms cannot shift it) */}
        {mobileSheetOpen &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              className="fixed inset-0 z-[65] bg-black/65 flex items-end"
              onClick={(e) => {
                if (e.target === e.currentTarget) setMobileSheetOpen(false);
              }}
            >
              <div
                className={`w-full rounded-t-2xl border-t p-4 pb-6 shadow-2xl max-h-[62vh] overflow-y-auto space-y-3 ${
                  isAmoledTheme
                    ? 'bg-black border-white/25'
                    : 'bg-[var(--surface-panel)] border-zinc-800'
                }`}
              >
                <div className="flex justify-center" aria-hidden="true">
                  <span className="w-10 h-1 rounded-full bg-zinc-700" />
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-white">Activity Bank</h4>
                    <p className="text-[11px] text-zinc-400">
                      Drag onto a slot or tap a chip, then tap any time cell.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileSheetOpen(false)}
                    className="p-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
                    aria-label="Close Activity Bank"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {chips.map((chip) => renderChipButton(chip, true))}
                </div>
              </div>
            </div>,
            document.body
          )}
      </div>
    </>
  );
};

interface TimetableQuickEditPopoverProps {
  period: TimetablePeriod;
  selectedDate: string;
  targetDow: number;
  onSave: (updated: TimetablePeriod) => void;
  onDelete: (periodId: string) => void;
  onOpenFullModal: (period: TimetablePeriod) => void;
  onClose: () => void;
  isAmoledTheme?: boolean;
  isPearlTheme?: boolean;
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const REMINDER_OPTIONS: Array<{ value: number | null; label: string }> = [
  { value: null, label: 'Off' },
  { value: 0, label: 'At start' },
  { value: 5, label: '5m' },
  { value: 10, label: '10m' },
  { value: 15, label: '15m' },
];

export const TimetableQuickEditPopover: React.FC<TimetableQuickEditPopoverProps> = ({
  period,
  selectedDate,
  targetDow,
  onSave,
  onDelete,
  onOpenFullModal,
  onClose,
  isAmoledTheme = false,
  isPearlTheme: _isPearlTheme = false,
}) => {
  const [title, setTitle] = useState(period.title);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setTitle(period.title);
    if (period.title === 'Custom') {
      window.setTimeout(() => {
        titleInputRef.current?.focus();
        titleInputRef.current?.select();
      }, 30);
    }
  }, [period.id, period.title]);

  const activeDateStr = selectedDate || formatLocalYMD(new Date());
  const isOnce = !!period.specificDate;
  const isEveryday =
    !isOnce && period.days.length === 7;
  const isWeekdays =
    !isOnce &&
    period.days.length === 5 &&
    [1, 2, 3, 4, 5].every((d) => period.days.includes(d));
  const isThisWeekday =
    !isOnce && period.days.length === 1 && period.days[0] === targetDow;

  const commitTitle = () => {
    const clean = title.trim().slice(0, 60);
    if (clean && clean !== period.title) {
      onSave({ ...period, title: clean });
    }
  };

  const shiftPeriodMinutes = (deltaMins: number) => {
    const startM = parseHHMMToMinutes(period.startTime);
    const durM = getPeriodDurationMinutes(period);
    const nextStart = Math.max(0, Math.min(24 * 60 - durM, startM + deltaMins));
    const nextEnd = nextStart + durM;
    playDeskClick();
    onSave({
      ...period,
      title: title.trim().slice(0, 60) || period.title,
      startTime: formatMinutesAsHHMM(nextStart),
      endTime: formatMinutesAsHHMM(nextEnd),
    });
  };

  const adjustPeriodDuration = (deltaMins: number) => {
    const startM = parseHHMMToMinutes(period.startTime);
    const durM = getPeriodDurationMinutes(period);
    const nextDur = Math.max(15, Math.min(24 * 60 - startM, durM + deltaMins));
    playDeskClick();
    onSave({
      ...period,
      title: title.trim().slice(0, 60) || period.title,
      endTime: formatMinutesAsHHMM(startM + nextDur),
    });
  };

  const currentDurMins = getPeriodDurationMinutes(period);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-label="Quick edit period"
      onClick={(e) => e.stopPropagation()}
      className={`fixed bottom-4 right-4 left-4 sm:left-auto sm:w-80 z-[60] rounded-2xl border p-4 shadow-2xl space-y-3 ${
        isAmoledTheme
          ? 'bg-black border-white/30'
          : 'bg-[var(--surface-panel)]/98 backdrop-blur-xl border-zinc-700/90'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11px] font-mono text-cyan-300 tabular-nums">
          {period.startTime} – {period.endTime} · {formatDurationCompact(currentDurMins)}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onOpenFullModal(period)}
            className="px-2 py-1 rounded-md text-[11px] text-zinc-300 hover:text-white hover:bg-zinc-800 flex items-center gap-1 cursor-pointer"
            title="Open full editor"
          >
            <Edit3 className="w-3 h-3" />
            <span>Details</span>
          </button>
          <button
            type="button"
            onClick={() => {
              commitTitle();
              onClose();
            }}
            className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
            aria-label="Close quick edit"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Title */}
      <input
        ref={titleInputRef}
        type="text"
        value={title}
        maxLength={60}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={commitTitle}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commitTitle();
            onClose();
          }
        }}
        placeholder="Period title"
        className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-zinc-950 border border-zinc-800 text-white focus:outline-none focus:border-cyan-400"
      />

      {/* 1-Tap Move & Length Controls */}
      <div className="grid grid-cols-2 gap-2">
        <div className="flex items-center justify-between rounded-lg bg-zinc-950 border border-zinc-800 px-2 py-1">
          <span className="text-[10px] font-mono text-zinc-400">Move</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => shiftPeriodMinutes(-15)}
              className="px-1.5 py-0.5 rounded bg-zinc-900 hover:bg-zinc-800 text-[10px] font-mono text-zinc-200 cursor-pointer"
            >
              -15m
            </button>
            <button
              type="button"
              onClick={() => shiftPeriodMinutes(15)}
              className="px-1.5 py-0.5 rounded bg-zinc-900 hover:bg-zinc-800 text-[10px] font-mono text-zinc-200 cursor-pointer"
            >
              +15m
            </button>
          </div>
        </div>
        <div className="flex items-center justify-between rounded-lg bg-zinc-950 border border-zinc-800 px-2 py-1">
          <span className="text-[10px] font-mono text-zinc-400">Len</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => adjustPeriodDuration(-15)}
              className="px-1.5 py-0.5 rounded bg-zinc-900 hover:bg-zinc-800 text-[10px] font-mono text-zinc-200 cursor-pointer"
            >
              -15m
            </button>
            <button
              type="button"
              onClick={() => adjustPeriodDuration(15)}
              className="px-1.5 py-0.5 rounded bg-zinc-900 hover:bg-zinc-800 text-[10px] font-mono text-zinc-200 cursor-pointer"
            >
              +15m
            </button>
          </div>
        </div>
      </div>

      {/* Colours */}
      <div className="space-y-1.5">
        <span className="text-[11px] text-zinc-400">Colour</span>
        <div className="flex flex-wrap items-center gap-1.5">
          {TIMETABLE_COLOR_CHOICES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                playDeskClick();
                onSave({ ...period, title: title.trim().slice(0, 60) || period.title, color: c.id });
              }}
              title={c.name}
              aria-label={`Color ${c.name}`}
              className={`w-5 h-5 rounded-full border-2 transition-transform cursor-pointer ${
                DOT_COLORS[c.id]
              } ${period.color === c.id ? 'border-white scale-110' : 'border-transparent opacity-65 hover:opacity-100'}`}
            />
          ))}
        </div>
      </div>

      {/* Reminder */}
      <div className="space-y-1">
        <div className="flex items-center gap-1 text-[11px] text-zinc-400">
          <Bell className="w-3 h-3" />
          <span>Reminder</span>
        </div>
        <div className="grid grid-cols-5 gap-1">
          {REMINDER_OPTIONS.map((opt) => {
            const active = period.reminderMinutesBefore === opt.value;
            return (
              <button
                key={String(opt.value)}
                type="button"
                onClick={() => {
                  playDeskClick();
                  onSave({
                    ...period,
                    title: title.trim().slice(0, 60) || period.title,
                    reminderMinutesBefore: opt.value,
                  });
                }}
                className={`py-1 rounded-md border text-[10px] font-mono cursor-pointer ${
                  active
                    ? 'bg-cyan-400 text-zinc-950 border-cyan-300 font-bold'
                    : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Repeat */}
      <div className="space-y-1">
        <div className="flex items-center gap-1 text-[11px] text-zinc-400">
          <Calendar className="w-3 h-3" />
          <span>Repeat</span>
        </div>
        <div className="grid grid-cols-4 gap-1">
          {(
            [
              {
                id: 'once',
                label: 'Once',
                active: isOnce,
                apply: () => ({
                  ...period,
                  title: title.trim().slice(0, 60) || period.title,
                  days: [],
                  specificDate: activeDateStr,
                }),
              },
              {
                id: 'weekday',
                label: WEEKDAY_SHORT[targetDow],
                active: isThisWeekday,
                apply: () => {
                  const next = {
                    ...period,
                    title: title.trim().slice(0, 60) || period.title,
                    days: [targetDow],
                  };
                  delete next.specificDate;
                  return next;
                },
              },
              {
                id: 'weekdays',
                label: 'Mon–Fri',
                active: isWeekdays,
                apply: () => {
                  const next = {
                    ...period,
                    title: title.trim().slice(0, 60) || period.title,
                    days: [1, 2, 3, 4, 5],
                  };
                  delete next.specificDate;
                  return next;
                },
              },
              {
                id: 'everyday',
                label: 'Every day',
                active: isEveryday,
                apply: () => {
                  const next = {
                    ...period,
                    title: title.trim().slice(0, 60) || period.title,
                    days: [0, 1, 2, 3, 4, 5, 6],
                  };
                  delete next.specificDate;
                  return next;
                },
              },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                playDeskClick();
                onSave(opt.apply());
              }}
              className={`py-1 px-1 rounded-md border text-[10px] font-medium truncate cursor-pointer ${
                opt.active
                  ? 'bg-emerald-400 text-zinc-950 border-emerald-300 font-bold'
                  : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between pt-2 border-t border-zinc-800">
        <button
          type="button"
          onClick={() => {
            playDeskClick();
            onDelete(period.id);
            onClose();
          }}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-500/40 bg-red-950/30 text-[11px] font-medium text-red-300 hover:bg-red-950/50 cursor-pointer"
        >
          <Trash2 className="w-3 h-3" />
          <span>Delete</span>
        </button>
        <button
          type="button"
          onClick={() => {
            commitTitle();
            onClose();
          }}
          className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-zinc-950 text-xs font-bold cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" />
          <span>Done</span>
        </button>
      </div>
    </div>,
    document.body
  );
};
