import confetti from 'canvas-confetti';
import {
  Award,
  BarChart2,
  BookOpen,
  CheckCircle2,
  Clock,
  Flame,
  Lock,
  Pause,
  Play,
  Plus,
  Sparkles,
  Square,
  Sun,
  Target,
  Zap,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { playDeskClick, playEarnedChime } from '../lib/audioAlert';
import { formatLocalYMD } from '../lib/sessionRollover';
import { EntryType } from '../types/tracker';

interface StudyQuotaCardProps {
  completedStudyMinutesToday: number;
  isStudyActive: boolean;
  isSessionPaused?: boolean;
  activeStudyDurationSeconds: number;
  studyDeficitCarryForwardMinutes: number; // e.g. 120 mins from yesterday
  currentStreak: number;
  level: number;
  selectedDate?: string;
  catchUpMode?: 'weekend' | 'dayoff' | null;
  isDayOff?: boolean;
  canToggleDayOff?: boolean;
  onToggleDayOff?: () => void;
  isCosmicTheme?: boolean;
  isPearlTheme?: boolean;
  onStartStudy: (topic: string) => void;
  onPauseSession?: () => void;
  onResumeSession?: () => void;
  onStopSession: () => void;
  onLogPastStudy?: (options: {
    type: EntryType;
    topic: string;
    startTimeIso: string;
    endTimeIso: string;
    durationMinutes: number;
    assignedDate?: string;
    note?: string;
  }) => void;
  onOpenProgress?: () => void;
  onOpenGamesSettings?: () => void;
}

const QUICK_TOPICS = ['Deep Work', 'DSA / Coding', 'System Design', 'Revision'];
const STUDY_DURATION_CHIPS = [15, 30, 45, 60, 90, 120];

function formatHHMM(d: Date): string {
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
}

function addMinsToHHMM(timeStr: string, mins: number): string {
  const [h, m] = timeStr.split(':').map((v) => parseInt(v, 10) || 0);
  const totalMins = (h * 60 + m + mins) % 1440;
  return `${Math.floor(totalMins / 60).toString().padStart(2, '0')}:${(totalMins % 60).toString().padStart(2, '0')}`;
}

function subtractMinsFromHHMM(timeStr: string, mins: number): string {
  const [h, m] = timeStr.split(':').map((v) => parseInt(v, 10) || 0);
  const totalMins = (((h * 60 + m - mins) % 1440) + 1440) % 1440;
  return `${Math.floor(totalMins / 60).toString().padStart(2, '0')}:${(totalMins % 60).toString().padStart(2, '0')}`;
}

function diffMinsBetweenHHMM(startStr: string, endStr: string): number {
  const [h1, m1] = startStr.split(':').map((v) => parseInt(v, 10) || 0);
  const [h2, m2] = endStr.split(':').map((v) => parseInt(v, 10) || 0);
  let diff = h2 * 60 + m2 - (h1 * 60 + m1);
  if (diff <= 0) diff += 1440;
  return diff;
}

export const StudyQuotaCard: React.FC<StudyQuotaCardProps> = ({
  completedStudyMinutesToday,
  isStudyActive,
  isSessionPaused = false,
  activeStudyDurationSeconds,
  studyDeficitCarryForwardMinutes,
  currentStreak,
  level,
  selectedDate,
  catchUpMode = null,
  isDayOff = false,
  canToggleDayOff = false,
  onToggleDayOff,
  isCosmicTheme = false,
  isPearlTheme = false,
  onStartStudy,
  onPauseSession,
  onResumeSession,
  onStopSession,
  onLogPastStudy,
  onOpenProgress,
  onOpenGamesSettings,
}) => {
  const [studyTopicInput, setStudyTopicInput] = useState('');

  // Manual past-study state
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualTopic, setManualTopic] = useState('Deep Work');
  const [manualDate, setManualDate] = useState<string>(() => selectedDate || formatLocalYMD(new Date()));
  const [manualDurationMins, setManualDurationMins] = useState<number>(60);
  const [manualEnd, setManualEnd] = useState<string>(() => formatHHMM(new Date()));
  const [manualStart, setManualStart] = useState<string>(() => subtractMinsFromHHMM(formatHHMM(new Date()), 60));
  const [manualNote, setManualNote] = useState('');

  const BASE_TARGET_MINUTES = 6 * 60; // 360 mins (6h)
  const effectiveTargetMinutes = BASE_TARGET_MINUTES + Math.max(0, studyDeficitCarryForwardMinutes);

  const currentStudySeconds =
    completedStudyMinutesToday * 60 + (isStudyActive ? activeStudyDurationSeconds : 0);
  const currentStudyMinutes = Math.round(currentStudySeconds / 60);

  const remainingMinutes = Math.max(0, effectiveTargetMinutes - currentStudyMinutes);
  const isGoalReached = currentStudyMinutes >= effectiveTargetMinutes;

  const percentage = Math.min(100, Math.round((currentStudyMinutes / effectiveTargetMinutes) * 100));

  // Catch-Up Debt Clearance metrics (display-only)
  const isCatchUp = catchUpMode !== null && studyDeficitCarryForwardMinutes > 0;
  const debtMinutes = Math.max(0, studyDeficitCarryForwardMinutes);
  const clearedMinutes = isCatchUp ? Math.min(debtMinutes, currentStudyMinutes) : 0;
  const leftMinutes = isCatchUp ? Math.max(0, debtMinutes - clearedMinutes) : 0;
  const bonusMinutes = isCatchUp ? Math.max(0, currentStudyMinutes - debtMinutes) : 0;
  const catchUpPct =
    isCatchUp && debtMinutes > 0
      ? Math.min(100, Math.max(0, Math.round((clearedMinutes / debtMinutes) * 100)))
      : 0;
  const isCatchUpCleared = isCatchUp && leftMinutes === 0;

  // Fire celebration confetti & chime ONCE only when left transitions from > 0 to 0 in the same active Catch-Up view
  const prevCatchUpRef = useRef<{
    date: string;
    mode: 'weekend' | 'dayoff' | null;
    left: number;
  }>({
    date: selectedDate || '',
    mode: catchUpMode,
    left: isCatchUp ? leftMinutes : 0,
  });

  useEffect(() => {
    const currentDateKey = selectedDate || '';
    const prev = prevCatchUpRef.current;
    const isSameContext =
      prev.date === currentDateKey && prev.mode !== null && catchUpMode !== null;

    if (isSameContext && prev.left > 0 && leftMinutes === 0) {
      playEarnedChime();
      const prefersReduced =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!prefersReduced) {
        void confetti({
          particleCount: 55,
          spread: 62,
          origin: { y: 0.65 },
          colors: ['#34d399', '#10b981', '#fbbf24', '#a7f3d0'],
          disableForReducedMotion: true,
        });
      }
    }

    prevCatchUpRef.current = {
      date: currentDateKey,
      mode: catchUpMode,
      left: isCatchUp ? leftMinutes : 0,
    };
  }, [selectedDate, catchUpMode, isCatchUp, leftMinutes]);

  const formatHm = (totalMins: number) => {
    const h = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    return `${h}h ${m.toString().padStart(2, '0')}m`;
  };

  const catchUpMessage =
    catchUpPct === 0
      ? "Last week's debt is waiting. Let's clear it."
      : catchUpPct < 50
      ? 'Great start, every minute counts.'
      : catchUpPct < 100
      ? 'Over halfway, keep going.'
      : 'Debt cleared!';

  const handleStartStudyClick = () => {
    playDeskClick();
    onStartStudy(studyTopicInput.trim() || 'General Study');
    setStudyTopicInput('');
  };

  const handleOpenManualStudy = () => {
    playDeskClick();
    if (!showManualModal) {
      const nowStr = formatHHMM(new Date());
      setManualDate(selectedDate || formatLocalYMD(new Date()));
      setManualTopic(studyTopicInput.trim() || 'Deep Work');
      setManualDurationMins(60);
      setManualEnd(nowStr);
      setManualStart(subtractMinsFromHHMM(nowStr, 60));
      setManualNote('');
    }
    setShowManualModal((prev) => !prev);
  };

  const handleConfirmManualStudy = () => {
    if (!onLogPastStudy) return;
    const targetDate = manualDate || selectedDate || formatLocalYMD(new Date());
    const [y, m, d] = targetDate.split('-').map(Number);
    const [sH, sM] = manualStart.split(':').map((v) => parseInt(v, 10) || 0);
    const startDate = new Date(y, m - 1, d, sH, sM, 0, 0);
    const safeMins = Math.max(1, manualDurationMins);
    const endDate = new Date(startDate.getTime() + safeMins * 60000);

    playEarnedChime();
    onLogPastStudy({
      type: 'study',
      topic: manualTopic.trim() || 'General Study',
      startTimeIso: startDate.toISOString(),
      endTimeIso: endDate.toISOString(),
      durationMinutes: safeMins,
      assignedDate: targetDate,
      ...(manualNote.trim() ? { note: manualNote.trim() } : {}),
    });
    setShowManualModal(false);
  };

  const cardSurfaceClass = isCatchUp
    ? isCatchUpCleared
      ? isCosmicTheme
        ? 'bg-gradient-to-br from-[#0b2520] via-[#101826] to-[#11121c] border-emerald-400/70 shadow-[0_0_38px_-10px_rgba(16,185,129,0.48)]'
        : 'bg-gradient-to-br from-[#0d281f] via-[#101b18] to-[#121216] border-emerald-400/70 shadow-[0_0_38px_-10px_rgba(16,185,129,0.45)]'
      : isStudyActive
      ? isCosmicTheme
        ? 'bg-gradient-to-br from-[#1f1810] via-[#121320] to-[#0f101a] border-amber-400/70 shadow-[0_0_36px_-10px_rgba(251,191,36,0.42)]'
        : 'bg-gradient-to-br from-[#23180f] via-[#151314] to-[#121216] border-amber-400/70 shadow-[0_0_36px_-10px_rgba(245,158,11,0.4)]'
      : isCosmicTheme
      ? 'bg-gradient-to-br from-[#1b1512] via-[#12121d] to-[#0f1018] border-amber-500/35 hover:border-amber-400/55'
      : 'bg-gradient-to-br from-[#1c1411] via-[#131215] to-[#111318] border-amber-500/35 hover:border-amber-400/55'
    : isStudyActive
    ? 'bg-gradient-to-br from-[#0d241c] via-[#111817] to-[#121216] border-emerald-400/75 shadow-[0_0_38px_-10px_rgba(16,185,129,0.5)]'
    : isGoalReached
    ? 'bg-gradient-to-br from-[#0e221b] via-[#121616] to-[#121216] border-emerald-500/45 shadow-[0_12px_36px_-16px_rgba(16,185,129,0.35)]'
    : 'bg-gradient-to-br from-[#0c1a16] via-[#121215] to-[#111318] border-emerald-500/20 hover:border-emerald-400/50';

  const radianceBackground = isCatchUp
    ? isCatchUpCleared
      ? 'radial-gradient(circle, #34d399, transparent 70%)'
      : 'radial-gradient(circle, #f59e0b, transparent 70%)'
    : isStudyActive
    ? 'radial-gradient(circle, #34d399, transparent 70%)'
    : 'radial-gradient(circle, #10b981, transparent 70%)';

  const catchUpBarGradient = isCatchUpCleared
    ? 'bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-300 shadow-[0_0_16px_rgba(52,211,153,0.72)]'
    : catchUpPct >= 50
    ? 'bg-gradient-to-r from-amber-400 via-lime-400 to-emerald-400 shadow-[0_0_14px_rgba(163,230,53,0.45)]'
    : 'bg-gradient-to-r from-rose-500 via-amber-500 to-amber-300 shadow-[0_0_14px_rgba(245,158,11,0.5)]';

  return (
    <div
      className={`studio-card p-5 rounded-2xl border flex flex-col justify-between gap-4 relative overflow-hidden ${cardSurfaceClass}`}
    >
      {/* Subtle Ambient Corner Radiance */}
      <div
        className="pointer-events-none absolute -top-16 -right-16 w-40 h-40 rounded-full blur-3xl opacity-35"
        style={{ background: radianceBackground }}
      />

      {/* Header & Progress */}
      <div className="relative">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`p-2 rounded-lg border shrink-0 ${
                isCatchUp
                  ? isCatchUpCleared
                    ? 'bg-emerald-500/15 border-emerald-400/40'
                    : 'bg-amber-500/15 border-amber-400/35'
                  : 'bg-emerald-500/10 border-emerald-500/30'
              }`}
            >
              {isCatchUp ? (
                isCatchUpCleared ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                ) : (
                  <Sparkles className="w-4 h-4 text-amber-300" />
                )
              ) : (
                <BookOpen className="w-4 h-4 text-emerald-400" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="font-display text-lg sm:text-xl font-bold tracking-tight text-white truncate">
                  {isCatchUp
                    ? catchUpMode === 'weekend'
                      ? 'Weekend Catch-Up'
                      : 'Day-Off Catch-Up'
                    : '6-Hour Study Quota'}
                </h3>
                {isCatchUp && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold border ${
                      isCatchUpCleared
                        ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                        : 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                    }`}
                  >
                    {isCatchUpCleared
                      ? 'Debt Cleared'
                      : catchUpMode === 'weekend'
                      ? 'Weekend'
                      : 'Day Off'}
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-1.5 text-xs font-mono tabular-nums text-zinc-400 max-w-full ml-auto">
            {onOpenGamesSettings && (
              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  onOpenGamesSettings();
                }}
                title="Available in the next update"
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full border border-zinc-700/80 bg-zinc-900/80 text-[11px] font-mono text-zinc-300 hover:text-white hover:border-zinc-500 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Lock className="w-3 h-3 text-zinc-400 shrink-0" />
                <span>Game modes</span>
              </button>
            )}
            {canToggleDayOff && onToggleDayOff && (
              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  onToggleDayOff();
                }}
                aria-pressed={isDayOff}
                className={`interactive-press flex items-center gap-1 h-7 px-2.5 rounded-full border text-[11px] font-mono font-semibold transition-all cursor-pointer ${
                  isDayOff
                    ? 'bg-amber-400/20 border-amber-400/60 text-amber-200 shadow-[0_0_12px_-3px_rgba(251,191,36,0.45)]'
                    : 'bg-zinc-900/80 border-zinc-700/80 text-zinc-300 hover:border-amber-400/45 hover:text-amber-200'
                }`}
                title={
                  isDayOff
                    ? 'Unmark Day Off for this weekday'
                    : 'Mark today as Day Off so no study debt is added tonight'
                }
              >
                <Sun className={`w-3 h-3 ${isDayOff ? 'text-amber-300' : 'text-zinc-400'}`} />
                <span>Day Off</span>
              </button>
            )}
            <div className="hidden sm:flex items-center gap-1 text-amber-300 font-semibold">
              <Flame className="w-3.5 h-3.5 text-amber-400" />
              <span>{currentStreak}d</span>
            </div>
            <span aria-hidden="true" className="hidden sm:inline text-zinc-700">·</span>
            <div className="flex items-center gap-1 text-emerald-400 font-semibold">
              <Award className="w-3.5 h-3.5" />
              <span>Lv {level}</span>
            </div>
            {onOpenProgress && (
              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  onOpenProgress();
                }}
                className="p-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/25 hover:border-emerald-400/60 text-emerald-300 hover:text-white transition-all cursor-pointer"
                title="View Study progress graph (Hours, Weeks, Months, Years)"
                aria-label="View Study progress graph"
              >
                <BarChart2 className="w-3.5 h-3.5" />
              </button>
            )}
            {onLogPastStudy && (
              <button
                type="button"
                onClick={handleOpenManualStudy}
                className={`group interactive-press flex items-center justify-center rounded-lg border transition-all duration-200 ease-out cursor-pointer shrink-0 overflow-hidden ${
                  showManualModal
                    ? 'h-7 px-2.5 bg-emerald-400 text-zinc-950 border-emerald-300 font-bold'
                    : 'h-7 px-2 hover:px-2.5 bg-emerald-500/15 border-emerald-500/35 text-emerald-200 hover:border-emerald-400 hover:text-white'
                }`}
                title="Forgot to start timer? Log past study session anytime"
                aria-label="Log past study session"
              >
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span
                  className={`text-[11px] font-mono font-semibold whitespace-nowrap overflow-hidden transition-all duration-200 ${
                    showManualModal
                      ? 'max-w-[36px] opacity-100 ml-1'
                      : 'max-w-0 opacity-0 group-hover:max-w-[36px] group-hover:opacity-100 group-hover:ml-1'
                  }`}
                >
                  Log
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Day-Off Confirmation Badge (weekday marked Day Off) */}
        {isDayOff && (
          <div className="mt-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-400/30 text-[11px] font-mono text-amber-200">
            <Sun className="w-3 h-3 text-amber-300 shrink-0" />
            <span>Day Off - no debt will be added today</span>
          </div>
        )}

        {isCatchUp ? (
          /* Weekend & Day-Off Debt Clearance Mode */
          <div className="mt-3 space-y-3">
            <p className="text-xs font-sans text-zinc-300/90 leading-snug">
              {catchUpMode === 'weekend'
                ? "Clear last week's debt. Weekends never add new debt."
                : "Clear last week's debt. Day Off never adds new debt."}
            </p>

            {/* Live Left / Cleared Readout */}
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="min-w-0">
                <span
                  className={`label-scandi block mb-1 ${
                    isCatchUpCleared ? 'text-emerald-300/90' : 'text-amber-300/85'
                  }`}
                >
                  {isCatchUpCleared ? 'Carried Debt Cleared' : 'Remaining to Clear'}
                </span>
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span className={`text-2xl sm:text-3xl font-mono font-bold tracking-tight tabular-nums ${isPearlTheme ? 'pearl-hero-number' : 'text-white'}`}>
                    {isCatchUpCleared ? '0h 00m left' : `${formatHm(leftMinutes)} left`}
                  </span>
                  <span
                    className={`text-xs sm:text-sm font-mono font-semibold tabular-nums ${
                      isCatchUpCleared ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    {catchUpPct}% cleared
                  </span>
                </div>
              </div>

              <div className="text-right tabular-nums">
                <span className="label-scandi text-zinc-400 block mb-1">Progress</span>
                <span className="text-xs font-mono font-semibold text-zinc-200">
                  {formatHm(clearedMinutes)} / {formatHm(debtMinutes)}
                </span>
              </div>
            </div>

            {/* Thick Rounded Progress Bar (fills as debt clears) */}
            <div className="space-y-2">
              <div
                className={`w-full h-3.5 bg-zinc-950/90 border rounded-full overflow-hidden ${
                  isCatchUpCleared ? 'border-emerald-400/40' : 'border-amber-500/25'
                }`}
              >
                <div
                  className={`h-full rounded-full transition-all duration-500 ${catchUpBarGradient} ${
                    isStudyActive && !isSessionPaused ? 'progress-shimmer' : ''
                  }`}
                  style={{ width: `${catchUpPct}%` }}
                />
              </div>

              {/* 25%, 50%, 75%, 100% Milestone Markers */}
              <div className="grid grid-cols-4 gap-1.5 text-[10px] font-mono tabular-nums">
                {[25, 50, 75, 100].map((m) => {
                  const reached = catchUpPct >= m;
                  return (
                    <div
                      key={m}
                      className={`flex items-center justify-center gap-1 py-0.5 rounded border transition-colors ${
                        reached
                          ? isCatchUpCleared || m === 100
                            ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200 font-semibold'
                            : 'bg-amber-500/15 border-amber-400/45 text-amber-200 font-semibold'
                          : 'bg-zinc-950/60 border-zinc-800/80 text-zinc-500'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          reached
                            ? isCatchUpCleared || m === 100
                              ? 'bg-emerald-400'
                              : 'bg-amber-400'
                            : 'bg-zinc-700'
                        }`}
                      />
                      <span>{m}%</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Dynamic Encouraging One-Line Message */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <span
                className={`text-xs font-sans font-medium ${
                  isCatchUpCleared ? 'text-emerald-300' : 'text-amber-200/95'
                }`}
              >
                {catchUpMessage}
              </span>
              {isCatchUpCleared && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/40 text-[11px] font-mono font-semibold text-emerald-200 tabular-nums">
                  <CheckCircle2 className="w-3 h-3 text-emerald-300" />
                  <span>
                    +{bonusMinutes >= 60 ? formatHm(bonusMinutes) : `${bonusMinutes}m`} bonus study
                  </span>
                </span>
              )}
            </div>

            {isCatchUpCleared && (
              <p className="text-[11px] font-sans text-emerald-300/85">
                Bonus minutes still count toward your streak.
              </p>
            )}

            {/* Footer Note */}
            <p className="text-[11px] font-mono text-zinc-400 pt-1 border-t border-zinc-800/70">
              Minutes you study today come off your carried debt tonight.
            </p>
          </div>
        ) : (
          /* Standard Daily 6-Hour Study Quota View */
          <>
            {/* Study Target and Progress */}
            <div className="mt-4 flex items-baseline justify-between">
              <div>
                <span className="label-scandi text-emerald-300/80 block mb-1">
                  {isGoalReached ? 'Daily Target Completed' : 'Focus Hours Completed'}
                </span>
                <div className="flex items-baseline gap-2">
                  <span className={`text-3xl font-mono font-bold tracking-tight tabular-nums ${isPearlTheme ? 'pearl-hero-number' : 'text-white'}`}>
                    {formatHm(currentStudyMinutes)}
                  </span>
                  <span className="text-xs font-mono text-zinc-400 tabular-nums">
                    / {formatHm(effectiveTargetMinutes)}
                  </span>
                </div>
              </div>

              <div className="text-right">
                <span className="label-scandi text-zinc-400 block mb-1">Status</span>
                <span
                  className={`text-xs font-mono font-semibold tabular-nums ${
                    isGoalReached ? 'text-emerald-300' : 'text-emerald-400/90'
                  }`}
                >
                  {isGoalReached ? 'Quota Reached (+100 XP)' : `${formatHm(remainingMinutes)} left · ${percentage}%`}
                </span>
              </div>
            </div>

            {/* Luminous Shimmering Progress Bar */}
            <div className="mt-4 w-full h-2 bg-zinc-950 border border-emerald-500/20 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500 bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-300 progress-shimmer shadow-[0_0_12px_rgba(52,211,153,0.65)]"
                style={{ width: `${percentage}%` }}
              />
            </div>

            {/* Deficit notice if yesterday or Vault carried forward */}
            {studyDeficitCarryForwardMinutes > 0 && (
              <div className="mt-3 text-xs font-mono text-zinc-300 flex items-center justify-between tabular-nums">
                <div className="flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Carried forward debt:</span>
                </div>
                <span className="font-semibold text-emerald-400">+{formatHm(studyDeficitCarryForwardMinutes)}</span>
              </div>
            )}
          </>
        )}
      </div>

      {/* Expandable Manual Study Retroactive Logger */}
      {showManualModal && onLogPastStudy && (
        <div className="p-3.5 bg-zinc-950/95 border border-emerald-500/35 rounded-xl space-y-3 text-xs font-mono relative">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-emerald-200">
              Log Missed Study Session
            </span>
            <button
              type="button"
              onClick={() => setShowManualModal(false)}
              className="text-zinc-500 hover:text-zinc-300 cursor-pointer"
            >
              ✕
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={manualTopic}
              onChange={(e) => setManualTopic(e.target.value)}
              placeholder="Topic studied..."
              className="px-2.5 py-1.5 text-xs font-sans bg-zinc-900 border border-zinc-700 rounded text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
            />
            <input
              type="date"
              value={manualDate}
              onChange={(e) => e.target.value && setManualDate(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-mono bg-zinc-900 border border-zinc-700 rounded text-zinc-100 focus:outline-none focus:border-emerald-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block label-scandi text-zinc-500 mb-1">Start</label>
              <input
                type="time"
                value={manualStart}
                onChange={(e) => {
                  const v = e.target.value;
                  if (!v) return;
                  setManualStart(v);
                  setManualEnd(addMinsToHHMM(v, manualDurationMins));
                }}
                className="w-full px-2.5 py-1.5 text-xs bg-zinc-900 border border-zinc-700 rounded text-zinc-100 focus:outline-none focus:border-emerald-400"
              />
            </div>
            <div>
              <label className="block label-scandi text-zinc-500 mb-1">End</label>
              <input
                type="time"
                value={manualEnd}
                onChange={(e) => {
                  const v = e.target.value;
                  if (!v) return;
                  setManualEnd(v);
                  setManualDurationMins(diffMinsBetweenHHMM(manualStart, v));
                }}
                className="w-full px-2.5 py-1.5 text-xs bg-zinc-900 border border-zinc-700 rounded text-zinc-100 font-semibold focus:outline-none focus:border-emerald-400"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <label className="label-scandi text-zinc-500 shrink-0">Duration (Minutes)</label>
            <input
              type="number"
              min={1}
              max={960}
              value={manualDurationMins}
              onChange={(e) => {
                const val = Math.max(1, Math.min(960, parseInt(e.target.value, 10) || 15));
                setManualDurationMins(val);
                setManualEnd(addMinsToHHMM(manualStart, val));
              }}
              className="w-24 px-2.5 py-1 text-xs bg-zinc-900 border border-zinc-700 rounded text-zinc-100 focus:outline-none focus:border-emerald-400 text-right"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {STUDY_DURATION_CHIPS.map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => {
                  playDeskClick();
                  setManualDurationMins(mins);
                  setManualEnd(addMinsToHHMM(manualStart, mins));
                }}
                className={`px-2 py-0.5 text-[10px] rounded border cursor-pointer ${
                  manualDurationMins === mins
                    ? 'bg-emerald-400/20 border-emerald-400 text-emerald-200 font-bold'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                {mins >= 60 ? `${mins / 60}h` : `${mins}m`}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={manualNote}
            onChange={(e) => setManualNote(e.target.value)}
            placeholder="Optional session note..."
            className="w-full px-2.5 py-1.5 text-xs font-sans bg-zinc-900 border border-zinc-700 rounded text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
          />

          <div className="flex items-center justify-between pt-2 border-t border-zinc-800">
            <span className="text-[11px] text-emerald-400">
              {manualStart} → {manualEnd} ({manualDurationMins}m)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="px-2 py-1 text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmManualStudy}
                className="flex items-center gap-1 px-3 py-1 font-semibold text-zinc-950 bg-emerald-400 hover:bg-emerald-300 rounded cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Save Study</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Study Topic + Interactive Quick Chips + Study (S on) + Quick Shortcode Bar */}
      <div className="pt-3.5 border-t border-zinc-800/80 space-y-3 relative">
        {/* Interactive Quick Topic Selector */}
        {!isStudyActive && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="label-scandi text-zinc-400 flex items-center gap-1 mr-0.5">
              <Zap className="w-3 h-3 text-emerald-400" /> Quick:
            </span>
            {QUICK_TOPICS.map((topic) => (
              <button
                key={topic}
                type="button"
                onClick={() => {
                  playDeskClick();
                  setStudyTopicInput(topic);
                }}
                className={`interactive-press px-2.5 py-0.5 text-[11px] font-sans rounded-md border transition-all cursor-pointer ${
                  studyTopicInput === topic
                    ? 'bg-emerald-400/20 border-emerald-400 text-emerald-200 font-semibold shadow-[0_0_12px_-3px_rgba(52,211,153,0.6)]'
                    : 'bg-zinc-950/80 border-zinc-800 text-zinc-300 hover:text-emerald-200 hover:border-emerald-500/40'
                }`}
              >
                {topic}
              </button>
            ))}
          </div>
        )}

        {/* Study Topic + S on / Stop */}
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={studyTopicInput}
            onChange={(e) => setStudyTopicInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !isStudyActive) {
                e.preventDefault();
                handleStartStudyClick();
              }
            }}
            placeholder="Study Topic (e.g. Compiler Design)"
            className="flex-1 min-w-0 px-3 py-2 text-xs font-mono bg-zinc-950/90 border border-zinc-800 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400/30"
          />
          {isStudyActive ? (
            <div className="flex items-center gap-1.5 shrink-0">
              {onPauseSession && onResumeSession && (
                <button
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    if (isSessionPaused) onResumeSession();
                    else onPauseSession();
                  }}
                  className={`interactive-press flex items-center gap-1 px-2.5 py-2 text-xs font-bold rounded-lg border transition-all whitespace-nowrap cursor-pointer ${
                    isSessionPaused
                      ? 'bg-emerald-400 text-zinc-950 border-emerald-300'
                      : 'bg-amber-500/20 text-amber-200 border-amber-400/55 hover:bg-amber-500/30'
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
              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  onStopSession();
                }}
                className="interactive-press flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-gradient-to-r from-red-600 to-rose-600 rounded-lg hover:brightness-110 transition-all whitespace-nowrap cursor-pointer shadow-[0_0_16px_-4px_rgba(220,38,38,0.6)]"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Stop</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleStartStudyClick}
              className="interactive-press flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-zinc-950 bg-gradient-to-r from-emerald-400 to-teal-300 rounded-lg hover:brightness-110 transition-all whitespace-nowrap cursor-pointer shadow-[0_0_20px_-4px_rgba(52,211,153,0.65)]"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Study (S on)</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
