import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface DateNavigatorProps {
  selectedDate: string; // YYYY-MM-DD
  onSelectDate: (date: string) => void;
  unreconciledCount?: number;
  goalLabel?: string;
  isCosmicTheme?: boolean;
  isAmoledTheme?: boolean;
  isPearlTheme?: boolean;
}

export function formatLocalYMD(date: Date): string {
  const y = date.getFullYear();
  const m = (date.getMonth() + 1).toString().padStart(2, '0');
  const d = date.getDate().toString().padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isSameLocalDate(isoOrDateStr: string | undefined, targetYmd: string): boolean {
  if (!isoOrDateStr) return false;
  const d = new Date(isoOrDateStr);
  if (!isNaN(d.getTime())) {
    return formatLocalYMD(d) === targetYmd;
  }
  return isoOrDateStr.startsWith(targetYmd);
}

function parseLocalDateSafe(dStr: string): Date {
  if (typeof dStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dStr)) {
    const [y, m, d] = dStr.split('-').map(Number);
    const parsed = new Date(y, m - 1, d);
    if (!isNaN(parsed.getTime())) return parsed;
  }
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export const DateNavigator: React.FC<DateNavigatorProps> = ({
  selectedDate,
  onSelectDate,
  goalLabel,
  isCosmicTheme = false,
  isAmoledTheme = false,
  isPearlTheme = false,
}) => {
  const pickerContainerRef = useRef<HTMLDivElement>(null);
  const pickerButtonRef = useRef<HTMLButtonElement>(null);
  const calendarDialogRef = useRef<HTMLDivElement>(null);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [popoverCoords, setPopoverCoords] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });

  const currentDateObj = parseLocalDateSafe(selectedDate);
  const [viewMonth, setViewMonth] = useState<{ year: number; month: number }>(() => ({
    year: currentDateObj.getFullYear(),
    month: currentDateObj.getMonth(),
  }));

  // Sync viewed calendar month whenever selectedDate changes externally
  useEffect(() => {
    const d = parseLocalDateSafe(selectedDate);
    setViewMonth({ year: d.getFullYear(), month: d.getMonth() });
  }, [selectedDate]);

  // Compute viewport-clamped position for the portaled calendar popover
  useLayoutEffect(() => {
    if (!isPickerOpen) return;
    const updatePosition = () => {
      const anchor = pickerButtonRef.current || pickerContainerRef.current;
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();
      const width = Math.min(292, window.innerWidth - 16);
      const estimatedHeight = 356;
      const preferredLeft = rect.right - width;
      const clampedLeft = Math.max(8, Math.min(preferredLeft, window.innerWidth - width - 8));
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const top =
        spaceBelow >= estimatedHeight || rect.top < estimatedHeight
          ? rect.bottom + 8
          : Math.max(8, rect.top - estimatedHeight - 8);
      setPopoverCoords({ top, left: clampedLeft });
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isPickerOpen]);

  // Close calendar popover on outside click or Escape
  useEffect(() => {
    if (!isPickerOpen) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (
        (pickerContainerRef.current && pickerContainerRef.current.contains(target)) ||
        (calendarDialogRef.current && calendarDialogRef.current.contains(target))
      ) {
        return;
      }
      setIsPickerOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isPickerOpen]);

  const dayOfWeek = currentDateObj.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

  const shortDayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const fullMonthNames = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];

  // Dynamic real-time local Today and Yesterday
  const todayObj = new Date();
  const todayIso = formatLocalYMD(todayObj);

  const yesterdayObj = new Date(todayObj);
  yesterdayObj.setDate(yesterdayObj.getDate() - 1);
  const yesterdayIso = formatLocalYMD(yesterdayObj);

  const isToday = selectedDate === todayIso;
  const isYesterday = selectedDate === yesterdayIso;
  const isCustomDate = !isToday && !isYesterday;

  const primaryDateLabel = `${shortDayNames[dayOfWeek]}, ${currentDateObj.getDate()} ${fullMonthNames[currentDateObj.getMonth()]}`;

  const relativeLabel = isToday
    ? 'Today'
    : isYesterday
      ? 'Yesterday'
      : isWeekend
        ? 'Weekend'
        : null;

  const secondaryDateContext = relativeLabel
    ? `${currentDateObj.getFullYear()} · ${relativeLabel}`
    : `${currentDateObj.getFullYear()}`;

  const shiftDate = (offsetDays: number) => {
    const newD = new Date(currentDateObj);
    newD.setDate(newD.getDate() + offsetDays);
    onSelectDate(formatLocalYMD(newD));
  };

  const shiftCalendarMonth = (delta: number) => {
    setViewMonth((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewMonth.year, viewMonth.month, 1);
    const startDow = firstOfMonth.getDay(); // 0..6
    const gridStart = new Date(viewMonth.year, viewMonth.month, 1 - startDow);
    const cells: Array<{ ymd: string; dayNum: number; inCurrentMonth: boolean }> = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      cells.push({
        ymd: formatLocalYMD(d),
        dayNum: d.getDate(),
        inCurrentMonth: d.getMonth() === viewMonth.month,
      });
    }
    return cells;
  }, [viewMonth.year, viewMonth.month]);

  const handleTogglePicker = () => {
    if (!isPickerOpen) {
      const d = parseLocalDateSafe(selectedDate);
      setViewMonth({ year: d.getFullYear(), month: d.getMonth() });
    }
    setIsPickerOpen((prev) => !prev);
  };

  const handlePickDate = (ymd: string) => {
    if (!ymd) return;
    onSelectDate(ymd);
    setIsPickerOpen(false);
  };

  const containerClasses = isPearlTheme
    ? 'cosmic-surface bg-[#ffffff] border border-[#f0e2e9]'
    : isCosmicTheme
    ? 'cosmic-surface bg-[#070a18]/72 border border-violet-400/20 shadow-[0_12px_36px_-20px_rgba(79,70,229,0.28)]'
    : isAmoledTheme
    ? 'cosmic-surface bg-black border border-white/15'
    : 'cosmic-surface bg-[#121216]/85 border border-zinc-800/75';

  const segmentedShellClasses = isPearlTheme
    ? 'bg-[#f5ebf0] border border-[#e6d3dc]'
    : isCosmicTheme
    ? 'bg-[#040611]/70 border border-violet-400/15'
    : isAmoledTheme
    ? 'bg-black border border-white/15'
    : 'bg-zinc-950/65 border border-zinc-800/80';

  const activeSegmentClasses = isPearlTheme
    ? 'bg-[#ffffff] text-[#be123c] font-semibold border border-[#e6d3dc] shadow-xs'
    : isCosmicTheme
    ? 'bg-violet-500/20 text-violet-100 border border-violet-400/30 shadow-xs'
    : isAmoledTheme
    ? 'bg-white text-black font-semibold border border-white'
    : 'bg-zinc-800/90 text-zinc-100 border border-zinc-700/70 shadow-xs';

  const inactiveSegmentClasses = isPearlTheme
    ? 'text-[#5b3f50] hover:text-[#2b1624] hover:bg-[#ffffff]/70 border border-transparent'
    : isCosmicTheme
    ? 'text-zinc-400 hover:text-violet-100 hover:bg-violet-400/10 border border-transparent'
    : isAmoledTheme
    ? 'text-zinc-300 hover:text-white hover:bg-white/10 border border-transparent'
    : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/45 border border-transparent';

  return (
    <nav
      aria-label="Date Navigation"
      className={`${containerClasses} relative z-[35] font-sans rounded-2xl px-4 py-3 sm:px-5 sm:py-3.5 backdrop-blur-md transition-colors duration-300 flex flex-col md:flex-row md:items-center justify-between gap-3.5`}
    >
      {/* Left section: Prev arrow · Calendar + Elegant Date + Year/Context · Next arrow */}
      <div className="flex items-center justify-between md:justify-start gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={() => shiftDate(-1)}
          aria-label="Previous Day"
          title="Previous Day"
          className={`p-2 rounded-xl transition-colors cursor-pointer shrink-0 ${
            isCosmicTheme
              ? 'text-zinc-400 hover:text-violet-100 hover:bg-violet-400/10'
              : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/60'
          }`}
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3 min-w-0 px-1">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${
              isCosmicTheme
                ? 'bg-violet-500/10 border-violet-400/20 text-violet-300'
                : isAmoledTheme
                ? 'bg-black border-white/20 text-white'
                : 'bg-zinc-900/80 border-zinc-800/80 text-[var(--studio-accent)]'
            }`}
          >
            <Calendar className="w-4 h-4" />
          </div>

          <div className="min-w-0">
            <div className="text-sm sm:text-[15px] font-semibold text-zinc-100 tracking-tight leading-snug truncate">
              {primaryDateLabel}
            </div>
            <div className="text-[11px] text-zinc-400/90 leading-tight mt-0.5 truncate">
              {secondaryDateContext}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => shiftDate(1)}
          aria-label="Next Day"
          title="Next Day"
          className={`p-2 rounded-xl transition-colors cursor-pointer shrink-0 ${
            isCosmicTheme
              ? 'text-zinc-400 hover:text-violet-100 hover:bg-violet-400/10'
              : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/60'
          }`}
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Right side: Informational daily goal indicator (non-clickable) + Compact segmented control */}
      <div className="flex flex-wrap items-center justify-between md:justify-end gap-3 sm:gap-4 shrink-0">
        {/* Subtle non-interactive informational goal badge, separated from date controls */}
        <span
          className={`select-none pointer-events-none inline-flex items-center gap-1.5 text-xs font-medium tracking-normal px-2.5 py-1 rounded-full ${
            isCosmicTheme
              ? 'text-violet-200/75 bg-violet-500/[0.07]'
              : 'text-zinc-400 bg-zinc-800/40'
          }`}
        >
          <span
            aria-hidden="true"
            className={isCosmicTheme ? 'text-violet-300/90' : 'text-[var(--studio-accent)]'}
          >
            ✦
          </span>
          <span>{goalLabel || (isWeekend ? 'Weekend rest' : '6h daily goal')}</span>
        </span>

        {/* Compact Segmented Control: Yesterday / Today / Pick Date */}
        <div
          ref={pickerContainerRef}
          role="group"
          aria-label="Quick date selection"
          className={`${segmentedShellClasses} relative inline-flex items-center p-1 rounded-xl gap-0.5`}
        >
          <button
            type="button"
            onClick={() => {
              setIsPickerOpen(false);
              onSelectDate(yesterdayIso);
            }}
            aria-pressed={isYesterday}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              isYesterday ? activeSegmentClasses : inactiveSegmentClasses
            }`}
          >
            Yesterday
          </button>

          <button
            type="button"
            onClick={() => {
              setIsPickerOpen(false);
              onSelectDate(todayIso);
            }}
            aria-pressed={isToday}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              isToday ? activeSegmentClasses : inactiveSegmentClasses
            }`}
          >
            Today
          </button>

          <button
            ref={pickerButtonRef}
            type="button"
            onClick={handleTogglePicker}
            aria-expanded={isPickerOpen}
            aria-haspopup="dialog"
            title="Choose a specific date"
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
              isCustomDate || isPickerOpen ? activeSegmentClasses : inactiveSegmentClasses
            }`}
          >
            <Calendar className="w-3.5 h-3.5 opacity-80" />
            <span>Pick Date</span>
          </button>

          {/* Interactive Calendar Popover (portaled above sticky headers with opaque surface) */}
          {isPickerOpen &&
            typeof document !== 'undefined' &&
            createPortal(
              <div
                ref={calendarDialogRef}
                role="dialog"
                aria-label="Pick a calendar date"
                style={{
                  position: 'fixed',
                  top: `${popoverCoords.top}px`,
                  left: `${popoverCoords.left}px`,
                }}
                className={`w-[276px] sm:w-[292px] max-w-[calc(100vw-1rem)] rounded-2xl p-3.5 shadow-2xl border z-[85] ${
                  isPearlTheme
                    ? 'bg-[#ffffff] border-[#e6d3dc] shadow-xl'
                    : isCosmicTheme
                    ? 'bg-[#090c1e] border-violet-400/35 shadow-[0_20px_50px_-12px_rgba(79,70,229,0.55)]'
                    : isAmoledTheme
                    ? 'bg-black border-white/30 shadow-[0_16px_44px_-12px_rgba(255,255,255,0.14)]'
                    : 'bg-[#121216] border-zinc-700/90 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.95)]'
                }`}
              >
              {/* Month Navigation Header */}
              <div className="flex items-center justify-between gap-2 pb-2.5 mb-2 border-b border-zinc-800/80">
                <button
                  type="button"
                  onClick={() => shiftCalendarMonth(-1)}
                  aria-label="Previous month"
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800/70 transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-semibold text-zinc-100 tracking-tight">
                  {fullMonthNames[viewMonth.month]} {viewMonth.year}
                </span>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => shiftCalendarMonth(1)}
                    aria-label="Next month"
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800/70 transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPickerOpen(false)}
                    aria-label="Close calendar"
                    className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800/70 transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Weekday Labels */}
              <div className="grid grid-cols-7 gap-1 mb-1 text-center text-[10px] font-mono uppercase text-zinc-500">
                {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((wd) => (
                  <span key={wd} className="py-0.5">
                    {wd}
                  </span>
                ))}
              </div>

              {/* 6-Week Calendar Grid */}
              <div className="grid grid-cols-7 gap-1 text-xs font-mono tabular-nums">
                {calendarCells.map((cell) => {
                  const isSelectedCell = cell.ymd === selectedDate;
                  const isTodayCell = cell.ymd === todayIso;
                  return (
                    <button
                      key={cell.ymd}
                      type="button"
                      onClick={() => handlePickDate(cell.ymd)}
                      className={`h-8 w-full rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                        isSelectedCell
                          ? isPearlTheme
                            ? 'bg-[#be123c] text-[#ffffff] font-bold'
                            : isCosmicTheme
                            ? 'bg-violet-400 text-zinc-950 font-bold shadow-[0_0_12px_rgba(167,139,250,0.55)]'
                            : 'bg-emerald-400 text-zinc-950 font-bold shadow-[0_0_12px_rgba(52,211,153,0.5)]'
                          : isTodayCell
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/45 font-semibold hover:bg-emerald-500/25'
                          : cell.inCurrentMonth
                          ? 'text-zinc-200 hover:bg-zinc-800/80 hover:text-white'
                          : 'text-zinc-600 hover:bg-zinc-800/40 hover:text-zinc-400'
                      }`}
                    >
                      {cell.dayNum}
                    </button>
                  );
                })}
              </div>

              {/* Quick Footer: Today + Direct Date Input */}
              <div className="mt-3 pt-2.5 border-t border-zinc-800/80 flex items-center justify-between gap-2">
                <input
                  type="date"
                  value={selectedDate}
                  aria-label="Enter exact date"
                  onChange={(e) => {
                    if (e.target.value) handlePickDate(e.target.value);
                  }}
                  className="px-2 py-1 text-[11px] font-mono bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-200 focus:outline-none focus:border-emerald-400 min-w-0"
                />
                <button
                  type="button"
                  onClick={() => handlePickDate(todayIso)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold cursor-pointer transition-colors shrink-0 ${
                    isCosmicTheme
                      ? 'bg-violet-500/20 text-violet-200 hover:bg-violet-500/30 border border-violet-400/30'
                      : 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 border border-emerald-500/30'
                  }`}
                >
                  Today
                </button>
              </div>
            </div>,
              document.body
            )}
        </div>
      </div>
    </nav>
  );
};
