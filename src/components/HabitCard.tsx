import confetti from 'canvas-confetti';
import {
  BarChart2,
  Book,
  Check,
  CheckCircle2,
  Clock,
  Code,
  Dumbbell,
  Flame,
  Heart,
  ListChecks,
  Moon,
  Music,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sliders,
  Sparkles,
  Square,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { playDeskClick, playEarnedChime } from '../lib/audioAlert';
import {
  getEffectiveEntryDurationMinutes,
  getEntryCounterAmount,
  getHabitEntriesInPeriod,
  getHabitFrequency,
} from '../lib/habitMatching';
import { computeHabitStreakStats } from '../lib/streak';
import { CustomHabit, HabitTrackingModeType, TimeEntry } from '../types/tracker';
import { ActivityStreakButton } from './ActivityStreakButton';

interface HabitCardProps {
  habit: CustomHabit;
  allHabits?: CustomHabit[];
  todayEntries: TimeEntry[];
  isHabitActive?: boolean;
  isSessionPaused?: boolean;
  activeHabitDurationSeconds?: number;
  onStartHabitTimer: (habit: CustomHabit) => void;
  onPauseSession?: () => void;
  onResumeSession?: () => void;
  onStopSession?: () => void;
  onLogCustomHabit: (
    habit: CustomHabit,
    options?: {
      startTimeIso?: string;
      endTimeIso?: string;
      durationMinutes?: number;
      replaceExisting?: boolean;
      habitAmount?: number;
      amount?: number;
      unit?: string;
      trackingMode?: HabitTrackingModeType;
      completedSubHabitIds?: string[];
    }
  ) => void;
  onUndoEntry?: (entryId: string) => void;
  onEditHabit: (habit: CustomHabit) => void;
  onOpenProgress?: (habit: CustomHabit) => void;
  selectedDate: string;
  anchorTodayYmd?: string;
  isPearlTheme?: boolean;
}

// Helpers for time arithmetic
function formatTimeHHMM(d: Date): string {
  const h = d.getHours().toString().padStart(2, '0');
  const m = d.getMinutes().toString().padStart(2, '0');
  return `${h}:${m}`;
}

function addHoursToHHMM(timeStr: string, hours: number): string {
  const [h, m] = timeStr.split(':').map((v) => parseInt(v, 10) || 0);
  const totalMins = (h * 60 + m + Math.round(hours * 60)) % 1440;
  const newH = Math.floor(totalMins / 60);
  const newM = totalMins % 60;
  return `${newH.toString().padStart(2, '0')}:${newM.toString().padStart(2, '0')}`;
}

function calculateDiffMinutes(startTimeStr: string, endTimeStr: string): number {
  const [h1, m1] = startTimeStr.split(':').map((v) => parseInt(v, 10) || 0);
  const [h2, m2] = endTimeStr.split(':').map((v) => parseInt(v, 10) || 0);
  let diff = h2 * 60 + m2 - (h1 * 60 + m1);
  if (diff <= 0) diff += 1440;
  return diff;
}

function formatTimer(totalSecs: number): string {
  const h = Math.floor(totalSecs / 3600);
  const m = Math.floor((totalSecs % 3600) / 60);
  const s = totalSecs % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export const HabitCard: React.FC<HabitCardProps> = ({
  habit,
  allHabits = [habit],
  todayEntries,
  isHabitActive = false,
  isSessionPaused = false,
  activeHabitDurationSeconds = 0,
  onStartHabitTimer,
  onPauseSession,
  onResumeSession,
  onStopSession,
  onLogCustomHabit,
  onUndoEntry,
  onEditHabit,
  onOpenProgress,
  selectedDate,
  anchorTodayYmd,
  isPearlTheme = false,
}) => {
  const trackingMode = habit.trackingMode || 'timed';
  const frequency = getHabitFrequency(habit);
  const isWeekly = frequency === 'weekly';
  const habitStreak = computeHabitStreakStats(
    habit,
    todayEntries,
    anchorTodayYmd || selectedDate,
    allHabits
  );

  // Find logged entries for the habit's active period (selected day or Mon-Sun week)
  const matchingEntries = getHabitEntriesInPeriod(habit, todayEntries, selectedDate, allHabits);
  const loggedEntry =
    trackingMode === 'subhabits'
      ? [...matchingEntries]
          .reverse()
          .find((e) => e.trackingMode === 'subhabits' || Array.isArray(e.completedSubHabitIds))
      : matchingEntries.length > 0
      ? matchingEntries[matchingEntries.length - 1]
      : undefined;

  const subHabitDefs = Array.isArray(habit.subHabits) ? habit.subHabits : [];
  const validSubIds = new Set(subHabitDefs.map((s) => s.id));
  const completedSubHabitIds = Array.isArray(loggedEntry?.completedSubHabitIds)
    ? Array.from(new Set(loggedEntry.completedSubHabitIds.filter((id) => validSubIds.has(id))))
    : [];
  const subHabitDoneCount = completedSubHabitIds.length;
  const subHabitTotalCount = subHabitDefs.length;
  const subHabitPct =
    subHabitTotalCount > 0
      ? Math.min(100, Math.round((subHabitDoneCount / subHabitTotalCount) * 100))
      : 0;
  const isSubHabitsAllDone = subHabitTotalCount > 0 && subHabitDoneCount >= subHabitTotalCount;

  const isTicked =
    trackingMode === 'subhabits' ? isSubHabitsAllDone : !!loggedEntry;

  const loggedMinutes = matchingEntries.reduce(
    (sum, e) => sum + getEffectiveEntryDurationMinutes(e, allHabits),
    0
  );
  const liveMinutes = trackingMode === 'timed' && isHabitActive ? Math.floor(activeHabitDurationSeconds / 60) : 0;
  const completedMinutes = loggedMinutes + liveMinutes;

  const safeDefaultHours = habit.defaultDurationHours || 1;
  const safeTargetMinutes = Math.max(
    15,
    habit.dailyTargetMinutes || Math.round(safeDefaultHours * 60) || 60
  );
  const targetHoursLabel = Math.round((safeTargetMinutes / 60) * 10) / 10;
  const targetCount = Math.max(1, Math.round(Number(habit.dailyTargetCount) || 1));
  const unitLabel = habit.unitLabel || 'times';
  const completedCount = matchingEntries.reduce((sum, e) => sum + getEntryCounterAmount(e), 0);

  const defaultCounterStep =
    targetCount >= 1000 ? 250 : targetCount >= 100 ? 50 : targetCount >= 20 ? 5 : 1;
  const [counterInputAmount, setCounterInputAmount] = useState<number>(defaultCounterStep);

  useEffect(() => {
    setCounterInputAmount(
      targetCount >= 1000 ? 250 : targetCount >= 100 ? 50 : targetCount >= 20 ? 5 : 1
    );
  }, [habit.id, targetCount]);

  // Custom Time Window state
  const [showCustomTime, setShowCustomTime] = useState(false);
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [startTime, setStartTime] = useState<string>(() => formatTimeHHMM(new Date()));
  const [durationHours, setDurationHours] = useState<number>(safeDefaultHours);
  const [endTime, setEndTime] = useState<string>(() =>
    addHoursToHHMM(formatTimeHHMM(new Date()), safeDefaultHours)
  );

  const handleStartTimeChange = (newStart: string) => {
    setStartTime(newStart);
    setEndTime(addHoursToHHMM(newStart, durationHours));
  };

  const handleDurationChange = (newHours: number) => {
    const val = Math.max(0.25, newHours);
    setDurationHours(val);
    setEndTime(addHoursToHHMM(startTime, val));
  };

  const handleEndTimeChange = (newEnd: string) => {
    setEndTime(newEnd);
    const diff = calculateDiffMinutes(startTime, newEnd);
    setDurationHours(Math.round((diff / 60) * 10) / 10);
  };

  const handleConfirmCustom = () => {
    playEarnedChime();
    confetti({
      particleCount: 42,
      spread: 60,
      origin: { y: 0.72 },
      colors: ['#a855f7', '#34d399', '#fbbf24', '#60a5fa', '#ffffff'],
    });
    const [startH, startM] = startTime.split(':').map((v) => parseInt(v, 10) || 0);
    const [endH, endM] = endTime.split(':').map((v) => parseInt(v, 10) || 0);

    const startObj = new Date(`${selectedDate}T00:00:00`);
    startObj.setHours(startH, startM, 0, 0);

    const endObj = new Date(`${selectedDate}T00:00:00`);
    endObj.setHours(endH, endM, 0, 0);
    if (endObj <= startObj) {
      endObj.setDate(endObj.getDate() + 1); // overnight
    }

    const totalDurationMins = Math.round(durationHours * 60);

    onLogCustomHabit(habit, {
      startTimeIso: startObj.toISOString(),
      endTimeIso: endObj.toISOString(),
      durationMinutes: totalDurationMins,
      replaceExisting,
      trackingMode: 'timed',
    });
    setShowCustomTime(false);
  };

  // Curated addictive studio shades per habit colorTheme
  const THEME_MAP: Record<CustomHabit['colorTheme'], {
    cardBg: string;
    border: string;
    iconBox: string;
    accentText: string;
    glowHex: string;
    btnActive: string;
    btnDefault: string;
    progressFill: string;
  }> = {
    purple: {
      cardBg: 'bg-gradient-to-br from-[#1b1128] via-[#121216] to-[#15101e]',
      border:
        isHabitActive || isTicked
          ? 'border-purple-400/70 shadow-[0_0_30px_-8px_rgba(168,85,247,0.45)]'
          : 'border-purple-500/25 hover:border-purple-400/55',
      iconBox: 'bg-purple-500/15 border-purple-500/35',
      accentText: 'text-purple-400',
      glowHex: '#a855f7',
      btnActive: 'bg-purple-500/20 border-purple-400/75 text-purple-100',
      btnDefault: 'bg-purple-500/15 border-purple-500/35 text-purple-100 hover:border-purple-400 hover:bg-purple-500/25',
      progressFill: 'bg-gradient-to-r from-purple-500 via-fuchsia-400 to-purple-300',
    },
    bronze: {
      cardBg: 'bg-gradient-to-br from-[#21150f] via-[#121215] to-[#17120e]',
      border:
        isHabitActive || isTicked
          ? 'border-orange-400/70 shadow-[0_0_30px_-8px_rgba(251,146,60,0.45)]'
          : 'border-orange-500/25 hover:border-orange-400/55',
      iconBox: 'bg-orange-500/15 border-orange-500/35',
      accentText: 'text-orange-400',
      glowHex: '#fb923c',
      btnActive: 'bg-orange-500/20 border-orange-400/75 text-orange-100',
      btnDefault: 'bg-orange-500/15 border-orange-500/35 text-orange-100 hover:border-orange-400 hover:bg-orange-500/25',
      progressFill: 'bg-gradient-to-r from-orange-500 via-amber-400 to-orange-300',
    },
    amber: {
      cardBg: 'bg-gradient-to-br from-[#1f170c] via-[#121215] to-[#17130d]',
      border:
        isHabitActive || isTicked
          ? 'border-amber-400/70 shadow-[0_0_30px_-8px_rgba(245,158,11,0.45)]'
          : 'border-amber-500/25 hover:border-amber-400/55',
      iconBox: 'bg-amber-500/15 border-amber-500/35',
      accentText: 'text-amber-400',
      glowHex: '#f59e0b',
      btnActive: 'bg-amber-500/20 border-amber-400/75 text-amber-100',
      btnDefault: 'bg-amber-500/15 border-amber-500/35 text-amber-100 hover:border-amber-400 hover:bg-amber-500/25',
      progressFill: 'bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-300',
    },
    emerald: {
      cardBg: 'bg-gradient-to-br from-[#0e211a] via-[#121215] to-[#0f1714]',
      border:
        isHabitActive || isTicked
          ? 'border-emerald-400/75 shadow-[0_0_30px_-8px_rgba(16,185,129,0.45)]'
          : 'border-emerald-500/25 hover:border-emerald-400/55',
      iconBox: 'bg-emerald-500/15 border-emerald-500/35',
      accentText: 'text-emerald-400',
      glowHex: '#10b981',
      btnActive: 'bg-emerald-500/20 border-emerald-400/75 text-emerald-100',
      btnDefault: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-100 hover:border-emerald-400 hover:bg-emerald-500/25',
      progressFill: 'bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-300',
    },
    blue: {
      cardBg: 'bg-gradient-to-br from-[#0f192b] via-[#121216] to-[#101520]',
      border:
        isHabitActive || isTicked
          ? 'border-sky-400/70 shadow-[0_0_30px_-8px_rgba(56,189,248,0.45)]'
          : 'border-sky-500/25 hover:border-sky-400/55',
      iconBox: 'bg-sky-500/15 border-sky-500/35',
      accentText: 'text-sky-400',
      glowHex: '#38bdf8',
      btnActive: 'bg-sky-500/20 border-sky-400/75 text-sky-100',
      btnDefault: 'bg-sky-500/15 border-sky-500/35 text-sky-100 hover:border-sky-400 hover:bg-sky-500/25',
      progressFill: 'bg-gradient-to-r from-blue-500 via-sky-400 to-cyan-300',
    },
    rose: {
      cardBg: 'bg-gradient-to-br from-[#231018] via-[#121215] to-[#1a1015]',
      border:
        isHabitActive || isTicked
          ? 'border-rose-400/70 shadow-[0_0_30px_-8px_rgba(244,63,94,0.45)]'
          : 'border-rose-500/25 hover:border-rose-400/55',
      iconBox: 'bg-rose-500/15 border-rose-500/35',
      accentText: 'text-rose-400',
      glowHex: '#f43f5e',
      btnActive: 'bg-rose-500/20 border-rose-400/75 text-rose-100',
      btnDefault: 'bg-rose-500/15 border-rose-500/35 text-rose-100 hover:border-rose-400 hover:bg-rose-500/25',
      progressFill: 'bg-gradient-to-r from-rose-500 via-pink-400 to-rose-300',
    },
    indigo: {
      cardBg: 'bg-gradient-to-br from-[#12152c] via-[#121216] to-[#141222]',
      border:
        isHabitActive || isTicked
          ? 'border-indigo-400/70 shadow-[0_0_30px_-8px_rgba(99,102,241,0.45)]'
          : 'border-indigo-500/25 hover:border-indigo-400/55',
      iconBox: 'bg-indigo-500/15 border-indigo-500/35',
      accentText: 'text-indigo-400',
      glowHex: '#6366f1',
      btnActive: 'bg-indigo-500/20 border-indigo-400/75 text-indigo-100',
      btnDefault: 'bg-indigo-500/15 border-indigo-500/35 text-indigo-100 hover:border-indigo-400 hover:bg-indigo-500/25',
      progressFill: 'bg-gradient-to-r from-indigo-500 via-violet-400 to-indigo-300',
    },
  };

  const colorStyles = THEME_MAP[habit.colorTheme] || THEME_MAP.purple;

  const progressPercent = Math.max(
    0,
    Math.min(100, Math.round((completedMinutes / safeTargetMinutes) * 100))
  );
  const formatHm = (m: number) => {
    const h = Math.floor(m / 60);
    const mins = m % 60;
    return `${h}h ${mins.toString().padStart(2, '0')}m`;
  };

  const existingTimeWindow = loggedEntry?.startTime
    ? `${new Date(loggedEntry.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} → ${
        loggedEntry.endTime
          ? new Date(loggedEntry.endTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          : 'ongoing'
      }`
    : '';

  return (
    <div className={`studio-card p-5 rounded-2xl border overflow-hidden ${colorStyles.cardBg} ${colorStyles.border}`}>
      {/* Corner Glow */}
      <div
        className="pointer-events-none absolute -top-14 -right-14 w-32 h-32 rounded-full blur-3xl opacity-30"
        style={{ background: `radial-gradient(circle, ${colorStyles.glowHex}, transparent 70%)` }}
      />

      {/* Top Header */}
      <div className="flex items-center justify-between pb-3 border-b border-zinc-800/70 relative gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shadow-sm shrink-0 ${colorStyles.iconBox}`}>
            {habit.iconType === 'music' && <Music className={`w-4 h-4 ${colorStyles.accentText}`} />}
            {habit.iconType === 'dumbbell' && <Dumbbell className={`w-4 h-4 ${colorStyles.accentText}`} />}
            {habit.iconType === 'book' && <Book className={`w-4 h-4 ${colorStyles.accentText}`} />}
            {habit.iconType === 'flame' && <Flame className={`w-4 h-4 ${colorStyles.accentText}`} />}
            {habit.iconType === 'sparkles' && <Sparkles className={`w-4 h-4 ${colorStyles.accentText}`} />}
            {habit.iconType === 'code' && <Code className={`w-4 h-4 ${colorStyles.accentText}`} />}
            {habit.iconType === 'heart' && <Heart className={`w-4 h-4 ${colorStyles.accentText}`} />}
            {habit.iconType === 'moon' && <Moon className={`w-4 h-4 ${colorStyles.accentText}`} />}
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-lg sm:text-xl font-bold tracking-tight text-white truncate">
              {habit.name}
            </h3>
            <span className="label-scandi text-zinc-400 block mt-0.5 truncate">
              {trackingMode === 'tick' ? (
                isWeekly ? (
                  'Weekly Check-off'
                ) : (
                  'Daily Check-off'
                )
              ) : trackingMode === 'subhabits' ? (
                <>
                  {isWeekly ? 'Weekly Sub-habits' : 'Daily Sub-habits'} ·{' '}
                  <span className={colorStyles.accentText}>
                    {subHabitTotalCount} {subHabitTotalCount === 1 ? 'step' : 'steps'}
                  </span>
                </>
              ) : trackingMode === 'counter' ? (
                <>
                  {isWeekly ? 'Weekly Target' : 'Daily Target'} ·{' '}
                  <span className={colorStyles.accentText}>
                    {targetCount} {unitLabel}
                  </span>
                </>
              ) : (
                <>
                  {isWeekly ? 'Weekly Target' : 'Daily Target'} ·{' '}
                  <span className={colorStyles.accentText}>{targetHoursLabel}h</span>
                </>
              )}
              {habit.xpEnabled === false && (
                <span className="ml-1.5 text-[10px] font-mono text-zinc-500">· No XP</span>
              )}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <ActivityStreakButton
            currentStreak={habitStreak.currentStreak}
            highestStreak={habitStreak.highestStreak}
            unit={habitStreak.unit}
            activityName={habit.name}
            isPearl={isPearlTheme}
            compact
          />
          {onOpenProgress && (
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onOpenProgress(habit);
              }}
              className="p-1.5 text-zinc-300 hover:text-white bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-800/80 rounded-lg transition-colors cursor-pointer"
              title={`View ${habit.name} progress graph (Hours, Weeks, Months, Years)`}
              aria-label={`View ${habit.name} progress graph`}
            >
              <BarChart2 className={`w-3.5 h-3.5 ${colorStyles.accentText}`} />
            </button>
          )}
          <button
            type="button"
            onClick={() => onEditHabit(habit)}
            className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800/80 rounded-lg transition-colors cursor-pointer"
            title="Edit Habit Configuration"
          >
            <Sliders className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Optional Habit Description */}
      {habit.description && (
        <p className="mt-2.5 text-xs font-sans text-zinc-300/90 leading-relaxed break-words">
          {habit.description}
        </p>
      )}

      {/* Live Timer Readout when active (Timed mode) */}
      {trackingMode === 'timed' && isHabitActive && (
        <div className="mt-3 p-3 rounded-xl bg-zinc-950/85 border border-zinc-800/90 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full ${
                isSessionPaused ? 'bg-amber-400' : 'bg-purple-400 animate-pulse'
              }`}
            />
            <span className={`label-scandi ${isSessionPaused ? 'text-amber-300' : colorStyles.accentText}`}>
              {isSessionPaused ? 'Timer Paused' : 'Live Timer Active'}
            </span>
          </div>
          <span className="text-lg font-mono font-bold text-white tabular-nums">
            {formatTimer(activeHabitDurationSeconds)}
          </span>
        </div>
      )}

      {/* Quota / Progress Bar */}
      {(() => {
        const displayPct =
          trackingMode === 'tick'
            ? isTicked
              ? 100
              : 0
            : trackingMode === 'subhabits'
            ? subHabitPct
            : trackingMode === 'counter'
            ? Math.max(0, Math.min(100, Math.round((completedCount / targetCount) * 100)))
            : progressPercent;

        return (
          <div className="my-4 relative space-y-2">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="label-scandi text-zinc-400">
                {trackingMode === 'tick'
                  ? isWeekly
                    ? 'Weekly Status'
                    : 'Daily Status'
                  : trackingMode === 'subhabits'
                  ? isWeekly
                    ? 'Weekly Steps'
                    : 'Daily Steps'
                  : trackingMode === 'counter'
                  ? isWeekly
                    ? 'Weekly Count'
                    : 'Daily Count'
                  : isWeekly
                  ? 'Weekly Quota'
                  : 'Daily Quota'}
              </span>
              <span className="text-zinc-100 tabular-nums font-semibold">
                {trackingMode === 'tick'
                  ? isTicked
                    ? isWeekly
                      ? 'Completed this week'
                      : 'Completed today'
                    : 'Not done yet'
                  : trackingMode === 'subhabits'
                  ? `${subHabitDoneCount} / ${subHabitTotalCount} (${subHabitPct}%)`
                  : trackingMode === 'counter'
                  ? `${completedCount} / ${targetCount} ${unitLabel} (${displayPct}%)`
                  : `${formatHm(completedMinutes)} / ${formatHm(safeTargetMinutes)} (${displayPct}%)`}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-zinc-950 border border-zinc-800/90 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 progress-shimmer ${colorStyles.progressFill}`}
                style={{ width: `${displayPct}%` }}
              />
            </div>

            {/* Latest logged entry status + optional undo */}
            {loggedEntry && (isTicked || (trackingMode === 'subhabits' && subHabitDoneCount > 0)) && (
              <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] font-mono text-zinc-400">
                <span className="flex items-center gap-1.5 text-zinc-300 truncate">
                  <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${colorStyles.accentText}`} />
                  <span className="truncate">
                    {trackingMode === 'tick'
                      ? isWeekly
                        ? 'Checked off this week'
                        : 'Checked off today'
                      : trackingMode === 'subhabits'
                      ? isSubHabitsAllDone
                        ? `All ${subHabitTotalCount} sub-habits done (100%)`
                        : `${subHabitDoneCount} of ${subHabitTotalCount} sub-habits (${subHabitPct}%)`
                      : trackingMode === 'counter'
                      ? `${completedCount} ${unitLabel} logged ${isWeekly ? 'this week' : 'today'}`
                      : `Logged (${existingTimeWindow || `${Math.round(((loggedEntry.durationMinutes || 0) / 60) * 10) / 10}h`})`}
                  </span>
                </span>
                {onUndoEntry && (
                  <button
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      onUndoEntry(loggedEntry.id);
                    }}
                    className="flex items-center gap-1 text-zinc-400 hover:text-red-400 transition-colors cursor-pointer shrink-0"
                    title="Undo latest logged entry"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Undo</span>
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* Main Action Bar */}
      {trackingMode === 'subhabits' ? (
        <div className="space-y-2.5">
          {subHabitDefs.length > 0 ? (
            <>
              <div className="space-y-1.5">
                {subHabitDefs.map((step) => {
                  const checked = completedSubHabitIds.includes(step.id);
                  const stepWeightPct = Math.round((100 / subHabitDefs.length) * 10) / 10;
                  return (
                    <button
                      key={step.id}
                      type="button"
                      onClick={() => {
                        const nextIds = checked
                          ? completedSubHabitIds.filter((id) => id !== step.id)
                          : [...completedSubHabitIds, step.id];
                        if (!checked && nextIds.length >= subHabitDefs.length) {
                          playEarnedChime();
                          confetti({
                            particleCount: 40,
                            spread: 60,
                            origin: { y: 0.72 },
                            colors: ['#a855f7', '#34d399', '#fbbf24', '#60a5fa', '#ffffff'],
                          });
                        } else {
                          playDeskClick();
                        }
                        onLogCustomHabit(habit, {
                          trackingMode: 'subhabits',
                          completedSubHabitIds: nextIds,
                        });
                      }}
                      className={`w-full text-left px-3 py-2 rounded-xl border transition-all flex items-start justify-between gap-2.5 cursor-pointer ${
                        checked
                          ? 'bg-emerald-500/12 border-emerald-400/50 text-zinc-100'
                          : 'bg-zinc-950/75 border-zinc-800/85 text-zinc-300 hover:border-zinc-600'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <span
                          className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                            checked
                              ? 'bg-emerald-400 border-emerald-300 text-zinc-950'
                              : 'border-zinc-600 bg-zinc-900'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div
                            className={`text-xs font-medium leading-snug ${
                              checked ? 'line-through text-zinc-400' : 'text-zinc-100'
                            }`}
                          >
                            {step.title}
                          </div>
                          {step.description && (
                            <p className="text-[11px] text-zinc-400 leading-snug mt-0.5 break-words">
                              {step.description}
                            </p>
                          )}
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-mono tabular-nums shrink-0 mt-0.5 ${
                          checked ? 'text-emerald-300 font-semibold' : 'text-zinc-500'
                        }`}
                      >
                        {stepWeightPct}%
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  const allIds = subHabitDefs.map((s) => s.id);
                  if (isSubHabitsAllDone) {
                    playDeskClick();
                    onLogCustomHabit(habit, {
                      trackingMode: 'subhabits',
                      completedSubHabitIds: [],
                    });
                  } else {
                    playEarnedChime();
                    confetti({
                      particleCount: 40,
                      spread: 60,
                      origin: { y: 0.72 },
                      colors: ['#a855f7', '#34d399', '#fbbf24', '#60a5fa', '#ffffff'],
                    });
                    onLogCustomHabit(habit, {
                      trackingMode: 'subhabits',
                      completedSubHabitIds: allIds,
                    });
                  }
                }}
                className={`interactive-press w-full flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
                  isSubHabitsAllDone ? colorStyles.btnActive : colorStyles.btnDefault
                }`}
              >
                <ListChecks className={`w-3.5 h-3.5 ${colorStyles.accentText}`} />
                <span>
                  {isSubHabitsAllDone
                    ? '100% Complete (Tap to Reset)'
                    : 'Complete All Steps (100%)'}
                </span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onEditHabit(habit)}
              className="w-full py-2.5 px-3 text-xs font-medium text-zinc-300 bg-zinc-950/80 border border-zinc-800 hover:border-emerald-400/50 rounded-xl cursor-pointer flex items-center justify-center gap-2"
            >
              <ListChecks className="w-3.5 h-3.5 text-emerald-400" />
              <span>Add sub-habit steps in Edit</span>
            </button>
          )}
        </div>
      ) : trackingMode === 'tick' ? (
        <div className="flex items-center gap-2 relative">
          <button
            type="button"
            onClick={() => {
              if (!isTicked) {
                playEarnedChime();
                confetti({
                  particleCount: 36,
                  spread: 55,
                  origin: { y: 0.72 },
                  colors: ['#a855f7', '#34d399', '#fbbf24', '#60a5fa', '#ffffff'],
                });
              } else {
                playDeskClick();
              }
              onLogCustomHabit(habit, { trackingMode: 'tick' });
            }}
            className={`interactive-press flex-1 flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
              isTicked ? colorStyles.btnActive : colorStyles.btnDefault
            }`}
          >
            <Check className={`w-3.5 h-3.5 ${colorStyles.accentText}`} />
            <span>
              {isTicked
                ? isWeekly
                  ? 'Done This Week (Tap to Undo)'
                  : 'Done Today (Tap to Undo)'
                : isWeekly
                ? 'Mark Done This Week'
                : 'Mark Done Today'}
            </span>
          </button>
        </div>
      ) : trackingMode === 'counter' ? (
        <div className="flex items-center gap-2 relative">
          <div className="flex items-center bg-zinc-950/90 border border-zinc-800 rounded-xl px-2.5 py-1.5 w-28 shrink-0">
            <input
              type="number"
              min={1}
              value={counterInputAmount}
              onChange={(e) => setCounterInputAmount(Math.max(1, Math.round(Number(e.target.value) || 1)))}
              aria-label={`${habit.name} amount in ${unitLabel}`}
              className="w-full bg-transparent text-xs font-mono font-semibold text-white focus:outline-none tabular-nums"
            />
            <span className="text-[10px] font-mono text-zinc-400 ml-1 shrink-0">{unitLabel}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              const safeAmount = Math.max(1, Math.round(counterInputAmount || 1));
              playEarnedChime();
              if (completedCount + safeAmount >= targetCount) {
                confetti({
                  particleCount: 40,
                  spread: 60,
                  origin: { y: 0.72 },
                  colors: ['#a855f7', '#34d399', '#fbbf24', '#60a5fa', '#ffffff'],
                });
              }
              onLogCustomHabit(habit, {
                trackingMode: 'counter',
                habitAmount: safeAmount,
                unit: unitLabel,
              });
            }}
            className={`interactive-press flex-1 flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
              completedCount >= targetCount ? colorStyles.btnActive : colorStyles.btnDefault
            }`}
          >
            <Plus className={`w-3.5 h-3.5 ${colorStyles.accentText}`} />
            <span>Log +{Math.max(1, Math.round(counterInputAmount || 1))} {unitLabel}</span>
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2 relative">
          {isHabitActive ? (
            <div className="flex-1 flex items-center gap-2">
              {onPauseSession && onResumeSession && (
                <button
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    if (isSessionPaused) onResumeSession();
                    else onPauseSession();
                  }}
                  className={`interactive-press flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                    isSessionPaused
                      ? 'bg-emerald-400 text-zinc-950 border-emerald-300'
                      : 'bg-amber-500/20 text-amber-100 border-amber-400/55 hover:bg-amber-500/30'
                  }`}
                >
                  {isSessionPaused ? (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Resume</span>
                    </>
                  ) : (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pause</span>
                    </>
                  )}
                </button>
              )}
              {onStopSession && (
                <button
                  type="button"
                  onClick={() => {
                    playEarnedChime();
                    onStopSession();
                  }}
                  className="interactive-press flex-1 flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-bold text-white bg-gradient-to-r from-red-600 to-rose-600 hover:brightness-110 rounded-xl transition-all shadow-[0_0_16px_-4px_rgba(220,38,38,0.55)] cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Stop &amp; Save</span>
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onStartHabitTimer(habit);
              }}
              className={`interactive-press flex-1 flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${colorStyles.btnDefault}`}
              title={`Start live timer for ${habit.name}`}
            >
              <Play className={`w-3.5 h-3.5 fill-current ${colorStyles.accentText}`} />
              <span>Start Timer</span>
            </button>
          )}

          {/* Custom manual / past time selector toggle */}
          <button
            type="button"
            onClick={() => {
              playDeskClick();
              setShowCustomTime((prev) => !prev);
            }}
            className={`group interactive-press flex items-center justify-center px-2.5 py-2 text-xs font-mono rounded-xl border transition-all duration-200 ease-out cursor-pointer shrink-0 overflow-hidden ${
              showCustomTime
                ? 'bg-emerald-400 text-zinc-950 border-emerald-300 font-bold px-3'
                : 'bg-zinc-900/90 text-zinc-300 border-zinc-800 hover:text-white hover:border-zinc-600 hover:px-3'
            }`}
            title="Forgot to start timer? Log custom start/end window"
            aria-label={`Log custom time for ${habit.name}`}
          >
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span
              className={`text-[11px] font-mono font-semibold whitespace-nowrap overflow-hidden transition-all duration-200 ${
                showCustomTime
                  ? 'max-w-[36px] opacity-100 ml-1'
                  : 'max-w-0 opacity-0 group-hover:max-w-[36px] group-hover:opacity-100 group-hover:ml-1'
              }`}
            >
              Log
            </span>
          </button>
        </div>
      )}

      {/* Expandable Manual Time Selector */}
      {showCustomTime && (
        <div className="mt-4 p-4 rounded-xl bg-zinc-950/90 border border-zinc-800 space-y-3 animate-in fade-in duration-150">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-200">
              Manual Time Measurement
            </span>
            <span className="text-[11px] font-mono text-zinc-400">
              Custom window
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block label-scandi text-zinc-500 mb-1">
                Start Time
              </label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => handleStartTimeChange(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-zinc-900 border border-zinc-700 rounded text-zinc-100 focus:outline-none focus:border-emerald-400"
              />
            </div>

            <div>
              <label className="block label-scandi text-zinc-500 mb-1">
                Duration (Hours)
              </label>
              <input
                type="number"
                step="0.5"
                min="0.25"
                max="12"
                value={durationHours}
                onChange={(e) => handleDurationChange(parseFloat(e.target.value) || 1)}
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-zinc-900 border border-zinc-700 rounded text-zinc-100 focus:outline-none focus:border-emerald-400"
              />
            </div>

            <div>
              <label className="block label-scandi text-zinc-500 mb-1">
                End Time
              </label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => handleEndTimeChange(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-zinc-900 border border-zinc-700 rounded text-zinc-100 focus:outline-none focus:border-emerald-400 font-semibold"
              />
            </div>
          </div>

          {isTicked && (
            <label className="flex items-center gap-2 text-[11px] font-sans text-zinc-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={replaceExisting}
                onChange={(e) => setReplaceExisting(e.target.checked)}
                className="accent-emerald-400 rounded cursor-pointer"
              />
              <span>Replace existing log instead of adding another session</span>
            </label>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-zinc-800">
            <div className="text-xs font-mono text-zinc-300">
              Window: <span className="text-white font-bold">{startTime} → {endTime}</span> ({durationHours}h)
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCustomTime(false)}
                className="px-2.5 py-1 text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmCustom}
                className="px-3.5 py-1 text-xs font-semibold text-zinc-950 bg-emerald-400 hover:bg-emerald-300 rounded transition-colors shadow-sm cursor-pointer"
              >
                Log Entry
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
