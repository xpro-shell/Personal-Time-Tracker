import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import React, { useRef } from 'react';

interface DateNavigatorProps {
  selectedDate: string; // YYYY-MM-DD
  onSelectDate: (date: string) => void;
  unreconciledCount?: number;
  isCosmicTheme?: boolean;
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

export const DateNavigator: React.FC<DateNavigatorProps> = ({
  selectedDate,
  onSelectDate,
  isCosmicTheme = false,
}) => {
  const dateInputRef = useRef<HTMLInputElement>(null);

  const parseDate = (dStr: string) => {
    const [y, m, d] = dStr.split('-').map(Number);
    return new Date(y, m - 1, d);
  };

  const currentDateObj = parseDate(selectedDate);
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

  const openNativePicker = () => {
    const input = dateInputRef.current;
    if (!input) return;
    try {
      if (typeof input.showPicker === 'function') {
        input.showPicker();
      } else {
        input.focus();
        input.click();
      }
    } catch {
      input.focus();
    }
  };

  const containerClasses = isCosmicTheme
    ? 'cosmic-surface bg-[#070a18]/72 border border-violet-400/20 shadow-[0_12px_36px_-20px_rgba(79,70,229,0.28)]'
    : 'cosmic-surface bg-[#121216]/85 border border-zinc-800/75';

  const segmentedShellClasses = isCosmicTheme
    ? 'bg-[#040611]/70 border border-violet-400/15'
    : 'bg-zinc-950/65 border border-zinc-800/80';

  const activeSegmentClasses = isCosmicTheme
    ? 'bg-violet-500/20 text-violet-100 border border-violet-400/30 shadow-xs'
    : 'bg-zinc-800/90 text-zinc-100 border border-zinc-700/70 shadow-xs';

  const inactiveSegmentClasses = isCosmicTheme
    ? 'text-zinc-400 hover:text-violet-100 hover:bg-violet-400/10 border border-transparent'
    : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/45 border border-transparent';

  return (
    <nav
      aria-label="Date Navigation"
      className={`${containerClasses} font-sans rounded-2xl px-4 py-3 sm:px-5 sm:py-3.5 backdrop-blur-md transition-colors duration-300 flex flex-col md:flex-row md:items-center justify-between gap-3.5`}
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
          <span>{isWeekend ? 'Weekend rest' : '6h daily goal'}</span>
        </span>

        {/* Compact Segmented Control: Yesterday / Today / Pick Date */}
        <div
          role="group"
          aria-label="Quick date selection"
          className={`${segmentedShellClasses} inline-flex items-center p-1 rounded-xl gap-0.5`}
        >
          <button
            type="button"
            onClick={() => onSelectDate(yesterdayIso)}
            aria-pressed={isYesterday}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              isYesterday ? activeSegmentClasses : inactiveSegmentClasses
            }`}
          >
            Yesterday
          </button>

          <button
            type="button"
            onClick={() => onSelectDate(todayIso)}
            aria-pressed={isToday}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              isToday ? activeSegmentClasses : inactiveSegmentClasses
            }`}
          >
            Today
          </button>

          <label
            onClick={(e) => {
              // Ensure desktop browsers open picker smoothly even if clicking padding
              if (e.target !== dateInputRef.current) {
                openNativePicker();
              }
            }}
            title="Choose a specific date"
            className={`relative px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
              isCustomDate ? activeSegmentClasses : inactiveSegmentClasses
            }`}
          >
            <span>Pick Date</span>
            <input
              ref={dateInputRef}
              type="date"
              value={selectedDate}
              aria-label="Pick Date"
              onChange={(e) => e.target.value && onSelectDate(e.target.value)}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
          </label>
        </div>
      </div>
    </nav>
  );
};
