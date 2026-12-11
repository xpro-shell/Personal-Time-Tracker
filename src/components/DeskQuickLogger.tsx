import {
  AlertTriangle,
  BarChart2,
  Calendar,
  Clock,
  Command,
  LogIn,
  LogOut,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  ShieldAlert,
  Sparkles,
  Square,
  StickyNote,
  Timer,
  Wrench,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { playDeskClick } from '../lib/audioAlert';
import { formatLocalYMD, getSessionAssignedDate } from '../lib/sessionRollover';
import { ActiveSession, TimeEntry } from '../types/tracker';
import { ActivityStreakButton } from './ActivityStreakButton';
import { ObservatoryCardBlackHole } from './CosmicHeroObservatory';

interface DeskQuickLoggerProps {
  activeSession: ActiveSession | null;
  activeSessionSeconds: number;
  onPauseSession: () => void;
  onResumeSession: () => void;
  onStopSession: () => void;
  onDiscardSession?: () => void;
  onAddSessionNote?: (noteText: string) => void;
  onDayBoundary: (action: 'start' | 'stop') => void;
  isDeskLoggedIn: boolean;
  deskLoginTimestamp: string | null;
  deskPausedAt?: string | null;
  deskAccumulatedPausedMs?: number;
  deskElapsedSeconds: number;
  isDeskTimerPaused: boolean;
  onToggleDeskTimerPause: () => void;
  openDeskOriginDate?: string | null;
  currentSystemDate?: string;
  onResetOpenDeskToToday?: () => void;
  onOpenDeskProgress?: () => void;
  lastLoggedEntry?: TimeEntry | null;
  onUndoEntry?: (entryId: string) => void;
  isCosmicTheme?: boolean;
  isPearlTheme?: boolean;
  pilotName?: string;
  level?: number;
  totalXp?: number;
  currentStreak?: number;
  highestStreak?: number;
  onTrimDeskMinutes?: (minutes: number) => void;
  onAdjustDeskStartTime?: (newStartIso: string) => void;
  onCheckoutDeskAtCustomTime?: (endIso: string) => void;
  deskGuardMaxHours?: number;
  onChangeDeskGuardMaxHours?: (hours: number) => void;
  idleJumpDetectedMinutes?: number | null;
  deskWarningDismissed?: boolean;
  onDismissIdleWarning?: () => void;
  deskEnabled?: boolean;
  visibleSectionNumbers?: {
    study: string;
    break?: string;
    sleep?: string;
    habits?: string;
  };
}

type FixTabId = 'start' | 'end' | 'away';

function toLocalHHMM(d: Date): string {
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
}

function formatDurationReadable(totalSecs: number): string {
  const safe = Math.max(0, Math.floor(totalSecs));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${h}h ${m.toString().padStart(2, '0')}m ${s.toString().padStart(2, '0')}s`;
}

export const DeskQuickLogger: React.FC<DeskQuickLoggerProps> = ({
  activeSession,
  activeSessionSeconds,
  onPauseSession,
  onResumeSession,
  onStopSession,
  onDiscardSession,
  onAddSessionNote,
  onDayBoundary,
  isDeskLoggedIn,
  deskLoginTimestamp,
  deskPausedAt = null,
  deskAccumulatedPausedMs = 0,
  deskElapsedSeconds,
  isDeskTimerPaused,
  onToggleDeskTimerPause,
  openDeskOriginDate,
  currentSystemDate,
  onResetOpenDeskToToday,
  onOpenDeskProgress,
  lastLoggedEntry,
  onUndoEntry,
  isCosmicTheme = false,
  isPearlTheme = false,
  pilotName = 'Focus Pilot',
  level = 1,
  totalXp = 0,
  currentStreak = 0,
  highestStreak,
  onTrimDeskMinutes,
  onAdjustDeskStartTime,
  onCheckoutDeskAtCustomTime,
  deskGuardMaxHours = 12,
  onChangeDeskGuardMaxHours,
  idleJumpDetectedMinutes = null,
  deskWarningDismissed = false,
  onDismissIdleWarning,
  deskEnabled = true,
  visibleSectionNumbers,
}) => {
  const [noteInput, setNoteInput] = useState('');
  const [nowClock, setNowClock] = useState(() => new Date());

  // Compact "Fix Session" Modal State
  const [isFixModalOpen, setIsFixModalOpen] = useState(false);
  const [activeFixTab, setActiveFixTab] = useState<FixTabId>('start');
  const [showSafeguards, setShowSafeguards] = useState(false);

  // Option A: Correct Start Time (editable date + time)
  const [editStartDate, setEditStartDate] = useState(() => formatLocalYMD(new Date()));
  const [editStartTime, setEditStartTime] = useState('09:00');

  // Option B: End Session at a Past Time (editable date + time)
  const [checkoutDate, setCheckoutDate] = useState(() => formatLocalYMD(new Date()));
  const [checkoutTime, setCheckoutTime] = useState('18:00');

  // Option C: Remove Away Time (selected preset or custom minutes)
  const [awayMinutesInput, setAwayMinutesInput] = useState('30');

  const [fixFeedback, setFixFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowClock(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Pre-fill modal inputs once when Fix Session opens (never on every 1s timer tick)
  const openFixModal = (initialTab: FixTabId = 'start', expandSafeguards = false) => {
    setFixFeedback(null);
    setActiveFixTab(initialTab);
    setShowSafeguards(expandSafeguards);
    if (deskLoginTimestamp) {
      const loginDate = new Date(deskLoginTimestamp);
      if (!isNaN(loginDate.getTime())) {
        const loginYmd = formatLocalYMD(loginDate);
        const todayYmd = formatLocalYMD(new Date());
        setEditStartDate(loginYmd);
        setEditStartTime(toLocalHHMM(loginDate));
        setCheckoutDate(loginYmd);
        if (loginYmd < todayYmd) {
          const suggestedEnd = new Date(
            Math.min(
              loginDate.getTime() + 8 * 3600000,
              new Date(`${loginYmd}T23:45:00`).getTime()
            )
          );
          setCheckoutTime(toLocalHHMM(suggestedEnd));
        } else {
          setCheckoutTime(toLocalHHMM(new Date()));
        }
      }
    }
    const maxAwayMins = Math.floor(deskElapsedSeconds / 60);
    setAwayMinutesInput(maxAwayMins >= 30 ? '30' : String(Math.max(0, maxAwayMins)));
    setIsFixModalOpen(true);
  };

  // Close Fix Session modal on Escape key
  useEffect(() => {
    if (!isFixModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFixModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFixModalOpen]);

  // Close Fix Session modal automatically if Desk Timer is turned off
  useEffect(() => {
    if (!deskEnabled && isFixModalOpen) {
      setIsFixModalOpen(false);
    }
  }, [deskEnabled, isFixModalOpen]);

  const sessionAssignedDate = activeSession ? getSessionAssignedDate(activeSession) : null;
  const isExtendedPastMidnight =
    !!sessionAssignedDate && sessionAssignedDate !== formatLocalYMD(new Date());

  const handleSubmitNote = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = noteInput.trim();
    if (!trimmed || !onAddSessionNote) return;
    playDeskClick();
    onAddSessionNote(trimmed);
    setNoteInput('');
  };

  const formatTimer = (totalSecs: number) => {
    const safe = Math.max(0, Math.floor(totalSecs));
    const h = Math.floor(safe / 3600);
    const m = Math.floor((safe % 3600) / 60);
    const s = safe % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // When signed in, reflect active login timestamp; when signed out, show real live date/time cleanly
  const displayDateObj =
    isDeskLoggedIn && deskLoginTimestamp && !isNaN(new Date(deskLoginTimestamp).getTime())
      ? new Date(deskLoginTimestamp)
      : nowClock;

  const displayDateFormatted = displayDateObj.toLocaleDateString('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const liveClockFormatted = nowClock.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });

  const loginDateObj =
    isDeskLoggedIn && deskLoginTimestamp && !isNaN(new Date(deskLoginTimestamp).getTime())
      ? new Date(deskLoginTimestamp)
      : null;

  const loginTimeFormatted = loginDateObj
    ? loginDateObj.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      })
    : '--:--';

  const loginDateTimeReadable = loginDateObj
    ? `${loginDateObj.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })} · ${loginDateObj.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      })}`
    : 'Not active';

  const cosmicQuotes = [
    'Every moment creates your next chapter.',
    'Small focused orbits build unstoppable gravity.',
    'Protect deep work — your consistency compounds daily.',
    'One focused hour today reshapes tomorrow.',
  ];
  const cosmicLine = cosmicQuotes[nowClock.getDate() % cosmicQuotes.length];

  const isBreakSession = activeSession?.type === 'break';
  const isHabitSession = activeSession?.type === 'music' || activeSession?.type === 'habit';
  const isSleepSession = activeSession?.type === 'sleep';
  const activeSessionLabel = isHabitSession ? 'Habit' : activeSession?.type || '';
  const cycleMinutes = isBreakSession ? 30 : 60;
  const orbitPct = Math.min(1, ((activeSessionSeconds % (cycleMinutes * 60)) || 0) / (cycleMinutes * 60));
  const orbitRadius = 32;
  const orbitCircumference = 2 * Math.PI * orbitRadius;
  const orbitDashOffset = orbitCircumference * (1 - orbitPct);

  const exceedsGuardLimit =
    deskEnabled && isDeskLoggedIn && deskGuardMaxHours > 0 && deskElapsedSeconds >= deskGuardMaxHours * 3600;
  const hasIdleJump =
    deskEnabled && isDeskLoggedIn && !!idleJumpDetectedMinutes && idleJumpDetectedMinutes > 0;
  const showDeskGuardWarning = (exceedsGuardLimit || hasIdleJump) && !deskWarningDismissed;

  // --- Fix Session Modal Live Previews & Validation ---
  const parseLocalDateTime = (dateStr: string, timeStr: string): Date | null => {
    if (!dateStr || !timeStr) return null;
    const [y, m, d] = dateStr.split('-').map(Number);
    const [hh, mm] = timeStr.split(':').map(Number);
    if (!y || !m || !d || !Number.isFinite(hh) || !Number.isFinite(mm)) return null;
    const dt = new Date(y, m - 1, d, hh, mm, 0, 0);
    return isNaN(dt.getTime()) ? null : dt;
  };

  // Preview A: Correct Start Time
  const pausedEndMs =
    isDeskTimerPaused && deskPausedAt && !isNaN(new Date(deskPausedAt).getTime())
      ? new Date(deskPausedAt).getTime()
      : null;
  const effectivePreviewEndMs = pausedEndMs ?? nowClock.getTime();
  const candidateStartDateObj = parseLocalDateTime(editStartDate, editStartTime);
  const candidateStartValid =
    !!candidateStartDateObj && candidateStartDateObj.getTime() <= effectivePreviewEndMs;
  const previewStartElapsedSecs =
    candidateStartDateObj && candidateStartValid
      ? Math.max(
          0,
          Math.floor(
            (effectivePreviewEndMs -
              candidateStartDateObj.getTime() -
              (deskAccumulatedPausedMs > Math.max(0, effectivePreviewEndMs - candidateStartDateObj.getTime())
                ? 0
                : deskAccumulatedPausedMs)) /
              1000
          )
        )
      : null;

  // Preview B: End Session at a Past Time
  const candidateEndDateObj = parseLocalDateTime(checkoutDate, checkoutTime);
  const loginMs = loginDateObj ? loginDateObj.getTime() : NaN;
  const candidateEndError = (() => {
    if (!candidateEndDateObj) return 'Select a valid leave date and time.';
    if (Number.isFinite(loginMs) && candidateEndDateObj.getTime() <= loginMs) {
      return 'End time must be after your Desk start time.';
    }
    if (candidateEndDateObj.getTime() > nowClock.getTime()) {
      return 'End time cannot be in the future.';
    }
    return null;
  })();
  const previewFinalCheckoutSecs =
    candidateEndDateObj && !candidateEndError && Number.isFinite(loginMs)
      ? Math.max(
          0,
          Math.floor(
            (candidateEndDateObj.getTime() -
              loginMs -
              Math.min(deskAccumulatedPausedMs, Math.max(0, candidateEndDateObj.getTime() - loginMs))) /
              1000
          )
        )
      : null;

  // Preview C: Remove Away Time
  const parsedAwayMins = Math.max(0, Math.floor(Number(awayMinutesInput) || 0));
  const maxTrimmableMins = Math.floor(deskElapsedSeconds / 60);
  const awayExceedsSession = parsedAwayMins * 60 > deskElapsedSeconds;
  const previewAfterAwaySecs =
    parsedAwayMins > 0 && !awayExceedsSession
      ? Math.max(0, deskElapsedSeconds - parsedAwayMins * 60)
      : null;

  const handleSaveStartTime = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAdjustDeskStartTime || !candidateStartDateObj) {
      setFixFeedback({ kind: 'err', text: 'Please select a valid start date and time.' });
      return;
    }
    const maxStartMs =
      isDeskTimerPaused && deskPausedAt && !isNaN(new Date(deskPausedAt).getTime())
        ? new Date(deskPausedAt).getTime()
        : Date.now();
    if (candidateStartDateObj.getTime() > maxStartMs) {
      setFixFeedback({
        kind: 'err',
        text: isDeskTimerPaused
          ? 'Start time cannot be after the time you paused.'
          : 'Start time cannot be in the future.',
      });
      return;
    }
    playDeskClick();
    onAdjustDeskStartTime(candidateStartDateObj.toISOString());
    setFixFeedback({
      kind: 'ok',
      text: `Desk start updated to ${editStartDate} ${editStartTime}. Elapsed recalculated.`,
    });
  };

  const handleConfirmPastCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCheckoutDeskAtCustomTime || !candidateEndDateObj || candidateEndError) {
      setFixFeedback({ kind: 'err', text: candidateEndError || 'Invalid logout time.' });
      return;
    }
    playDeskClick();
    onCheckoutDeskAtCustomTime(candidateEndDateObj.toISOString());
    setIsFixModalOpen(false);
  };

  const handleApplyAwayRemoval = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onTrimDeskMinutes) return;
    if (parsedAwayMins <= 0) {
      setFixFeedback({ kind: 'err', text: 'Enter at least 1 minute of away time to remove.' });
      return;
    }
    if (awayExceedsSession) {
      setFixFeedback({
        kind: 'err',
        text: `Cannot remove ${parsedAwayMins}m — current session only has ${maxTrimmableMins}m.`,
      });
      return;
    }
    playDeskClick();
    onTrimDeskMinutes(parsedAwayMins);
    setFixFeedback({
      kind: 'ok',
      text: `Removed ${parsedAwayMins}m of away time cleanly.`,
    });
    setAwayMinutesInput('0');
  };

  return (
    <div
      className={`studio-card relative overflow-hidden p-5 sm:p-7 rounded-2xl border space-y-5 ${
        isPearlTheme
          ? 'bg-[#ffffff] border-[#f0e2e9] hover:border-[#e6d3dc]'
          : isCosmicTheme
          ? 'bg-[#060916]/82 border-violet-400/25 hover:border-violet-300/45 shadow-[0_24px_60px_-24px_rgba(99,102,241,0.38)]'
          : 'bg-gradient-to-br from-[#0e1c17] via-[#121216] to-[#101218] border-emerald-500/25 hover:border-emerald-400/50 shadow-[0_14px_40px_-18px_rgba(16,185,129,0.28)]'
      }`}
    >
      {/* Background Unobstructed 3D Black Hole when COSMIC — Beyond Time is active */}
      {isCosmicTheme && (
        <>
          <ObservatoryCardBlackHole />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-full sm:w-2/3 bg-gradient-to-r from-[#040610]/88 via-[#040610]/55 to-transparent"
          />
        </>
      )}

      {/* Top Header: Unified Hero Observatory in Cosmic OR Classic Desk Command Header */}
      <div className="relative z-10 flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-zinc-800/80">
        {isCosmicTheme ? (
          <div className="space-y-1.5 max-w-xl">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-indigo-200/90">
              <span className="inline-flex items-center gap-1.5 text-cyan-300 font-semibold tracking-wider uppercase">
                <Sparkles className="w-3.5 h-3.5" />
                <span>COSMIC — Beyond Time</span>
              </span>
              <span aria-hidden="true" className="text-indigo-500/60">·</span>
              <span className="text-slate-200 font-semibold">{pilotName}</span>
              <span aria-hidden="true" className="text-indigo-500/60">·</span>
              <span className="text-violet-300 font-semibold tabular-nums">
                Lv {level} · {totalXp} XP
              </span>
              <ActivityStreakButton
                currentStreak={currentStreak}
                highestStreak={highestStreak ?? currentStreak}
                unit="d"
                activityName="Focus"
                isPearl={isPearlTheme}
                compact
                alignPopover="left"
              />
            </div>
            <h3 className="font-sans text-2xl sm:text-[2rem] font-bold tracking-tight text-white leading-tight">
              Your Universe. Your Time.
            </h3>
            <p className="text-xs sm:text-sm font-sans text-slate-300/95">
              {cosmicLine}
            </p>
            {deskEnabled && (
              <p className="text-[11px] font-sans text-indigo-200/80">
                Desk Presence tracks how long you&apos;re sitting and working at your desk.
              </p>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 shadow-inner shadow-emerald-500/10">
              <Command className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h3 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
                Desk Presence
              </h3>
              <span className="text-xs font-sans text-zinc-400 block mt-0.5">
                {deskEnabled
                  ? "Tracks how long you're sitting and working at your desk."
                  : 'Quick controls for your active focus sessions.'}
              </span>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {!isCosmicTheme && (
            <ActivityStreakButton
              currentStreak={currentStreak}
              highestStreak={highestStreak ?? currentStreak}
              unit="d"
              activityName="Desk Focus"
              isPearl={isPearlTheme}
              compact
            />
          )}
          {/* Quick Undo last entry button if present */}
          {lastLoggedEntry && onUndoEntry && (
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onUndoEntry(lastLoggedEntry.id);
              }}
              className="interactive-press flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono text-zinc-300 hover:text-emerald-200 bg-zinc-900/90 border border-zinc-700/80 hover:border-emerald-400/60 hover:bg-emerald-950/30 rounded-lg transition-all cursor-pointer"
              title={`Undo last logged entry: ${lastLoggedEntry.topic || lastLoggedEntry.type}`}
            >
              <RotateCcw className="w-3.5 h-3.5 text-emerald-400" />
              <span>Undo Last: {lastLoggedEntry.topic || lastLoggedEntry.type}</span>
            </button>
          )}

          {deskEnabled && !isCosmicTheme && (
            <span className="text-xs font-mono text-zinc-400 hidden sm:inline">
              {isDeskLoggedIn ? 'Logged In' : 'Logged Out'}
            </span>
          )}

          {/* Logout vs Login */}
          {deskEnabled && (
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onDayBoundary(isDeskLoggedIn ? 'stop' : 'start');
              }}
              className={`interactive-press flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                isDeskLoggedIn
                  ? isPearlTheme
                    ? 'bg-[#fff1f2] border-[#fda4af] text-[#be123c] hover:bg-[#ffe4e6] hover:border-[#fb7185]'
                    : 'bg-zinc-900/90 border-zinc-700/80 text-zinc-200 hover:bg-red-500/15 hover:border-red-500/50 hover:text-red-200'
                  : isPearlTheme
                  ? 'bg-[#be123c] border-[#be123c] text-[#ffffff] hover:bg-[#9f1239]'
                  : isCosmicTheme
                  ? 'bg-cyan-400 border-cyan-300 text-zinc-950 hover:bg-cyan-300'
                  : 'bg-emerald-400 border-emerald-300 text-zinc-950 hover:bg-emerald-300'
              }`}
              title={
                isDeskLoggedIn
                  ? 'Wrap up today and log out of Desk Presence'
                  : 'Log in to start tracking time at your desk'
              }
            >
              {isDeskLoggedIn ? (
                <>
                  <LogOut
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isPearlTheme ? 'text-[#be123c]' : 'text-rose-400'
                    }`}
                  />
                  <span>Logout</span>
                </>
              ) : (
                <>
                  <LogIn className="w-3.5 h-3.5 shrink-0" />
                  <span>Login</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Single Clean Date, Live Clock & Active Desk Elapsed Bar */}
      {deskEnabled && (
      <div
        className={`relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl border ${
          isPearlTheme
            ? 'bg-[#fbf7f9] border-[#f0e2e9]'
            : isCosmicTheme
            ? 'bg-[#050816]/72 border-indigo-400/20 backdrop-blur-md shadow-lg shadow-black/40'
            : 'bg-gradient-to-r from-zinc-950/95 via-[#0f1614] to-zinc-950/95 border-emerald-500/20 shadow-lg shadow-black/40'
        }`}
      >
        <div>
          <div className="flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full ${
                !isDeskLoggedIn
                  ? 'bg-zinc-600'
                  : isDeskTimerPaused
                  ? 'bg-amber-400 shadow-[0_0_8px_#fbbf24]'
                  : isCosmicTheme
                  ? 'bg-cyan-400 animate-pulse shadow-[0_0_10px_#22d3ee]'
                  : 'bg-emerald-400 animate-pulse shadow-[0_0_10px_#34d399]'
              }`}
            />
            <span
              className={`label-scandi ${
                isCosmicTheme ? 'text-cyan-300/95' : 'text-emerald-400/90'
              }`}
            >
              {!isDeskLoggedIn
                ? 'Not at desk yet'
                : isDeskTimerPaused
                ? `Desk paused · Started ${loginTimeFormatted}`
                : `Sitting since ${loginTimeFormatted}`}
            </span>
          </div>
          <div className="font-sans text-sm sm:text-base font-medium text-zinc-200 tracking-tight mt-1 flex flex-wrap items-center gap-2 tabular-nums">
            <span>{displayDateFormatted}</span>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <span className={`font-mono text-xs sm:text-sm ${isCosmicTheme ? 'text-cyan-200 font-semibold' : 'text-zinc-400'}`}>
              {liveClockFormatted}
            </span>
          </div>
        </div>

        <div className="flex items-center sm:justify-end gap-2.5">
          <div className="sm:text-right">
            <span className="label-scandi text-zinc-400 flex sm:justify-end items-center gap-1.5">
              <Timer className={`w-3 h-3 ${isCosmicTheme ? 'text-cyan-400' : 'text-emerald-400'}`} />
              <span>Time at Desk</span>
            </span>
            <div
              className={`text-xl sm:text-2xl font-bold font-mono tracking-tight tabular-nums mt-0.5 ${
                !isDeskLoggedIn
                  ? 'text-zinc-600'
                  : isDeskTimerPaused
                  ? 'text-amber-300'
                  : isCosmicTheme
                  ? 'text-cyan-200 drop-shadow-[0_0_14px_rgba(34,211,238,0.3)]'
                  : 'text-emerald-300 drop-shadow-[0_0_14px_rgba(52,211,153,0.3)]'
              }`}
            >
              {isDeskLoggedIn ? formatTimer(deskElapsedSeconds) : '00:00:00'}
            </div>
          </div>

          {isDeskLoggedIn && (
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onToggleDeskTimerPause();
              }}
              className={`group interactive-press flex items-center justify-center rounded-full border transition-all duration-200 ease-out cursor-pointer shrink-0 overflow-hidden ${
                isDeskTimerPaused
                  ? 'h-6 px-2 hover:h-8 hover:px-3.5 hover:scale-105 bg-emerald-400 text-zinc-950 border-emerald-300 shadow-[0_0_12px_rgba(52,211,153,0.45)]'
                  : 'h-6 w-6 hover:w-auto hover:h-8 hover:px-3 hover:scale-105 bg-zinc-900/90 text-zinc-400 hover:text-amber-200 border-zinc-700/80 hover:border-amber-400/60 hover:bg-amber-500/15'
              }`}
              title={isDeskTimerPaused ? 'Resume desk elapsed timer' : 'Pause desk elapsed timer'}
              aria-label={isDeskTimerPaused ? 'Resume desk elapsed timer' : 'Pause desk elapsed timer'}
            >
              {isDeskTimerPaused ? (
                <>
                  <Play className="w-3 h-3 group-hover:w-3.5 group-hover:h-3.5 fill-current shrink-0 transition-all duration-200" />
                  <span className="max-w-0 opacity-0 group-hover:max-w-[68px] group-hover:opacity-100 group-hover:ml-1.5 text-xs font-semibold whitespace-nowrap overflow-hidden transition-all duration-200">
                    Resume
                  </span>
                </>
              ) : (
                <>
                  <Pause className="w-3 h-3 group-hover:w-3.5 group-hover:h-3.5 shrink-0 transition-all duration-200" />
                  <span className="max-w-0 opacity-0 group-hover:max-w-[60px] group-hover:opacity-100 group-hover:ml-1.5 text-xs font-semibold whitespace-nowrap overflow-hidden transition-all duration-200">
                    Pause
                  </span>
                </>
              )}
            </button>
          )}

          {/* Compact Icon-Only "Fix Session" Modal Trigger (reveals label on hover) */}
          <button
            type="button"
            onClick={() => {
              playDeskClick();
              openFixModal('start', !isDeskLoggedIn);
            }}
            className={`group relative interactive-press flex items-center justify-center h-7 w-7 hover:w-auto hover:px-2.5 rounded-lg border transition-all duration-200 ease-out cursor-pointer shrink-0 overflow-hidden ${
              showDeskGuardWarning
                ? 'bg-amber-500/15 border-amber-400/60 text-amber-200 hover:bg-amber-500/25'
                : 'bg-zinc-900/80 border-zinc-800 text-zinc-400 hover:text-white hover:border-zinc-700 hover:bg-zinc-800/90'
            }`}
            title="Fix Desk Session: correct start time, end at past time, remove away time, or set Desk Safeguards"
            aria-label="Fix Session"
          >
            <Wrench className="w-3.5 h-3.5 shrink-0" />
            <span className="max-w-0 opacity-0 group-hover:max-w-[84px] group-hover:opacity-100 group-hover:ml-1.5 text-[11px] font-mono whitespace-nowrap overflow-hidden transition-all duration-200">
              Fix Session
            </span>
            {showDeskGuardWarning && (
              <span className="absolute top-1 right-1 group-hover:static group-hover:ml-1.5 w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
            )}
          </button>

          {onOpenDeskProgress && (
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onOpenDeskProgress();
              }}
              className="p-1.5 text-zinc-400 hover:text-teal-300 bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-800 rounded-lg transition-colors cursor-pointer shrink-0"
              title="View Desk Presence progress graphs"
              aria-label="View Desk Presence progress graphs"
            >
              <BarChart2 className="w-3.5 h-3.5 text-teal-400" />
            </button>
          )}
        </div>
      </div>
      )}

      {/* Passive Long-Session Safeguard Notification Banner (never auto-modifies time) */}
      {deskEnabled && showDeskGuardWarning && (
        <div className="relative z-10 p-3.5 rounded-xl bg-amber-950/35 border border-amber-400/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 font-mono font-semibold text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                {hasIdleJump
                  ? `Desk session stayed open during ~${Math.floor((idleJumpDetectedMinutes || 0) / 60)}h ${(idleJumpDetectedMinutes || 0) % 60}m idle gap`
                  : `Desk session has been running for a long time (${formatTimer(deskElapsedSeconds)})`}
              </span>
            </div>
            <p className="text-zinc-300 font-sans">
              No time was changed automatically. Use <strong className="text-amber-200">Fix Session</strong> if you forgot to pause or log out.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                openFixModal('away', false);
              }}
              className="interactive-press px-3 py-1.5 text-xs font-bold text-zinc-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Fix Session
            </button>
            {onDismissIdleWarning && (
              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  onDismissIdleWarning();
                }}
                className="px-2.5 py-1.5 text-xs font-mono text-zinc-400 hover:text-zinc-200 bg-zinc-900/80 border border-zinc-800 rounded-lg cursor-pointer"
              >
                Dismiss
              </button>
            )}
          </div>
        </div>
      )}

      {/* Post-Midnight Open Desk Continuity Banner + Explicit Reset to Today */}
      {deskEnabled &&
        isDeskLoggedIn &&
        openDeskOriginDate &&
        currentSystemDate &&
        openDeskOriginDate < currentSystemDate && (
          <div className="relative z-10 p-3.5 rounded-xl bg-cyan-950/35 border border-cyan-400/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 font-mono font-semibold text-cyan-200">
                <Calendar className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span>
                  Desk Presence still open from {openDeskOriginDate}
                </span>
              </div>
              <p className="text-zinc-300 font-sans">
                Logs stay on <strong className="text-white">{openDeskOriginDate}</strong>. Use <strong className="text-amber-300">Fix Session</strong> if you left earlier, or reset to Today.
              </p>
            </div>
            {onResetOpenDeskToToday && (
              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  onResetOpenDeskToToday();
                }}
                className="interactive-press px-3 py-1.5 text-xs font-bold text-zinc-950 bg-cyan-300 hover:bg-cyan-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title={`Close ${openDeskOriginDate} desk day cleanly and activate Today (${currentSystemDate})`}
              >
                Reset to Today ({currentSystemDate})
              </button>
            )}
          </div>
        )}

      {/* Active Activity Session Live Timer with Assigned Date, Notes & Pause / Resume / Stop */}
      {activeSession ? (
        <div
          className={`relative z-10 p-4 sm:p-5 rounded-xl border space-y-3 ${
            isPearlTheme
              ? activeSession.isPaused
                ? 'bg-[#fffbeb] border-amber-300'
                : 'bg-[#fdf2f6] border-[#f4c6d7]'
              : isCosmicTheme
              ? activeSession.isPaused
                ? 'bg-[#0b0c1c]/85 border-amber-400/40'
                : isBreakSession
                ? 'bg-gradient-to-r from-[#140e24]/90 via-[#0a0c1d]/85 to-[#070b18]/90 border-amber-400/40 shadow-[0_0_30px_-10px_rgba(251,191,36,0.22)]'
                : 'bg-gradient-to-r from-[#090d22]/90 via-[#070b1a]/88 to-[#0b0920]/90 border-cyan-400/40 shadow-[0_0_32px_-10px_rgba(34,211,238,0.28)]'
              : activeSession.isPaused
              ? 'bg-gradient-to-r from-amber-950/40 via-[#151412] to-zinc-950 border-amber-400/55'
              : 'bg-gradient-to-r from-emerald-950/60 via-[#111c19] to-teal-950/40 border-emerald-400/55 shadow-[0_0_28px_-8px_rgba(16,185,129,0.4)]'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              {isCosmicTheme && (
                <div
                  className="relative w-20 h-20 shrink-0 flex items-center justify-center"
                  aria-hidden="true"
                >
                  {/* Outer slow dotted observatory orbit */}
                  <div
                    className={`absolute inset-0 rounded-full border border-dashed ${
                      activeSession.isPaused
                        ? 'border-amber-400/35'
                        : isBreakSession
                        ? 'border-amber-300/35 animate-cosmic-orbit-slow'
                        : 'border-violet-300/35 animate-cosmic-orbit-slow'
                    }`}
                  />
                  {/* Progress Ring SVG */}
                  <svg className="w-[74px] h-[74px] -rotate-90" viewBox="0 0 74 74">
                    <circle
                      cx="37"
                      cy="37"
                      r={orbitRadius}
                      stroke="rgba(148, 163, 184, 0.14)"
                      strokeWidth="3.5"
                      fill="rgba(3, 4, 12, 0.72)"
                    />
                    <circle
                      cx="37"
                      cy="37"
                      r={orbitRadius}
                      stroke={
                        activeSession.isPaused
                          ? '#fbbf24'
                          : isBreakSession
                          ? '#f59e0b'
                          : isHabitSession
                          ? '#c084fc'
                          : '#22d3ee'
                      }
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      strokeDasharray={orbitCircumference}
                      strokeDashoffset={orbitDashOffset}
                      fill="transparent"
                      style={{
                        transition: 'stroke-dashoffset 900ms cubic-bezier(0.22, 1, 0.36, 1)',
                        filter: activeSession.isPaused
                          ? 'none'
                          : isBreakSession
                          ? 'drop-shadow(0 0 6px rgba(251,191,36,0.45))'
                          : 'drop-shadow(0 0 7px rgba(34,211,238,0.5))',
                      }}
                    />
                  </svg>
                  {/* Slow orbiting satellite dot */}
                  <div
                    className={`absolute inset-1 pointer-events-none ${
                      activeSession.isPaused ? '' : 'animate-cosmic-orbit'
                    }`}
                  >
                    <span
                      className={`block w-2 h-2 rounded-full mx-auto ${
                        isBreakSession
                          ? 'bg-amber-300 shadow-[0_0_8px_#fbbf24]'
                          : isHabitSession
                          ? 'bg-purple-300 shadow-[0_0_8px_#c084fc]'
                          : 'bg-cyan-300 shadow-[0_0_8px_#22d3ee]'
                      }`}
                    />
                  </div>
                  <span className="absolute text-[10px] font-mono font-semibold text-slate-200 tracking-wider uppercase">
                    {isBreakSession ? 'BRK' : isHabitSession ? 'HBT' : isSleepSession ? 'SLP' : 'ORB'}
                  </span>
                </div>
              )}

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      activeSession.isPaused
                        ? 'bg-amber-400'
                        : isCosmicTheme && !isBreakSession
                        ? 'bg-cyan-300 animate-pulse shadow-[0_0_8px_#22d3ee]'
                        : isBreakSession
                        ? 'bg-amber-400 animate-pulse shadow-[0_0_8px_#fbbf24]'
                        : isHabitSession
                        ? 'bg-purple-400 animate-pulse shadow-[0_0_8px_#c084fc]'
                        : 'bg-emerald-400 animate-pulse shadow-[0_0_8px_#34d399]'
                    }`}
                  />
                  <span
                    className={`label-scandi ${
                      activeSession.isPaused
                        ? 'text-amber-300'
                        : isCosmicTheme && isBreakSession
                        ? 'text-amber-300'
                        : isCosmicTheme
                        ? 'text-cyan-300'
                        : isHabitSession
                        ? 'text-purple-300'
                        : 'text-emerald-300'
                    }`}
                  >
                    {activeSession.isPaused ? `Paused ${activeSessionLabel}` : `Active ${activeSessionLabel}`}
                  </span>
                  <span className="text-zinc-600" aria-hidden="true">·</span>
                  <span className="text-sm font-sans font-semibold text-white">
                    {activeSession.topic || activeSession.type}
                  </span>
                  {sessionAssignedDate && (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono border ${
                        isExtendedPastMidnight
                          ? 'bg-cyan-500/15 border-cyan-400/45 text-cyan-200'
                          : 'bg-zinc-900/80 border-zinc-800 text-zinc-400'
                      }`}
                      title="All time & notes for this session save to this original session date"
                    >
                      <Calendar className="w-3 h-3" />
                      <span>
                        {isExtendedPastMidnight
                          ? `Assigned: ${sessionAssignedDate} · Post-midnight`
                          : `Session Date: ${sessionAssignedDate}`}
                      </span>
                    </span>
                  )}
                </div>
                <div
                  className={`mt-1 text-2xl sm:text-3xl font-mono font-bold tabular-nums tracking-tight ${
                    activeSession.isPaused
                      ? 'text-amber-200'
                      : isPearlTheme
                      ? 'pearl-hero-number'
                      : isCosmicTheme && isBreakSession
                      ? 'text-amber-200 drop-shadow-[0_0_12px_rgba(251,191,36,0.28)]'
                      : isCosmicTheme
                      ? 'text-white drop-shadow-[0_0_14px_rgba(34,211,238,0.28)]'
                      : 'text-emerald-200 drop-shadow-[0_0_10px_rgba(52,211,153,0.25)]'
                  }`}
                >
                  {formatTimer(activeSessionSeconds)}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  if (activeSession.isPaused) onResumeSession();
                  else onPauseSession();
                }}
                className={`interactive-press flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg border transition-all cursor-pointer ${
                  activeSession.isPaused
                    ? 'bg-emerald-400 text-zinc-950 border-emerald-300 hover:brightness-110'
                    : 'bg-amber-500/20 text-amber-100 border-amber-400/60 hover:bg-amber-500/30'
                }`}
              >
                {activeSession.isPaused ? (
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

              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  onStopSession();
                }}
                title="Stop and save actual elapsed minutes"
                className="interactive-press flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-red-600 to-rose-600 rounded-lg hover:brightness-110 transition-all shadow-[0_0_18px_-4px_rgba(220,38,38,0.6)] cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Stop &amp; Save</span>
              </button>

              {onDiscardSession && (
                <button
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    onDiscardSession();
                  }}
                  title="Cancel and discard active session (logs 0 minutes)"
                  className="interactive-press flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-zinc-700 bg-zinc-900/85 text-zinc-300 hover:text-rose-200 hover:border-rose-400/50 transition-all cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Discard (0m)</span>
                </button>
              )}
            </div>
          </div>

          {/* Session Notes Anchored to Original Assigned Date */}
          {onAddSessionNote && (
            <div className="pt-2.5 border-t border-zinc-800/70 space-y-2">
              {activeSession.notes && activeSession.notes.length > 0 && (
                <div className="space-y-1 max-h-24 overflow-y-auto pr-1">
                  {activeSession.notes.map((n) => (
                    <div
                      key={n.id}
                      className="flex items-start justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-zinc-950/75 border border-zinc-800/80 text-xs"
                    >
                      <span className="text-zinc-200 font-sans flex items-start gap-1.5 min-w-0">
                        <StickyNote className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        <span className="break-words">{n.text}</span>
                      </span>
                      <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                        {n.assignedDate}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <form onSubmit={handleSubmitNote} className="flex items-center gap-2">
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder={`Add session note (saves to ${sessionAssignedDate || 'session date'})...`}
                  className="flex-1 min-w-0 px-3 py-1.5 text-xs font-sans bg-zinc-950/85 border border-zinc-800 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
                />
                <button
                  type="submit"
                  disabled={!noteInput.trim()}
                  className="interactive-press flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-zinc-900 border border-zinc-700/80 text-emerald-300 hover:border-emerald-400/60 hover:bg-emerald-500/15 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Note</span>
                </button>
              </form>
            </div>
          )}
        </div>
      ) : (
        <div
          className={`relative z-10 py-3 px-4 rounded-xl border text-xs font-sans flex flex-wrap items-center justify-between gap-2 ${
            isPearlTheme
              ? 'bg-[#fbf7f9] border-[#f0e2e9] text-[#5b3f50]'
              : isCosmicTheme
              ? 'bg-[#050816]/72 border-indigo-400/20 text-slate-300 backdrop-blur-md'
              : 'bg-zinc-950/70 border-zinc-800/80 text-zinc-400'
          }`}
        >
          <span>
            Ready — start Focus (
            <strong className="text-emerald-400 font-mono">
              {visibleSectionNumbers?.study || '02'}
            </strong>
            )
            {visibleSectionNumbers?.break ? (
              <>
                , Break (<strong className="text-amber-400 font-mono">{visibleSectionNumbers.break}</strong>)
              </>
            ) : null}
            {visibleSectionNumbers?.sleep ? (
              <>
                , Sleep (<strong className="text-indigo-400 font-mono">{visibleSectionNumbers.sleep}</strong>)
              </>
            ) : null}
            {visibleSectionNumbers?.habits ? (
              <>
                , or Habits (<strong className="text-purple-400 font-mono">{visibleSectionNumbers.habits}</strong>)
              </>
            ) : null}{' '}
            below.
          </span>
          <span className="label-scandi text-zinc-500">Standby</span>
        </div>
      )}

      {/* Compact "Fix Session" Modal (portaled outside .studio-card to avoid overflow-hidden / transform / backdrop-filter clipping) */}
      {deskEnabled && isFixModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fix-desk-session-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsFixModalOpen(false);
          }}
        >
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-[var(--surface-panel)] border border-zinc-800 rounded-2xl p-5 shadow-2xl relative space-y-4">
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-amber-400" />
                  <h2
                    id="fix-desk-session-title"
                    className="font-display text-lg font-bold tracking-tight text-white"
                  >
                    Fix Session
                  </h2>
                </div>
                <p className="text-[11px] font-mono text-zinc-400 mt-0.5">
                  {isDeskLoggedIn
                    ? `Current elapsed: ${formatTimer(deskElapsedSeconds)} · Started ${loginDateTimeReadable}`
                    : 'Desk is currently signed out'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  setIsFixModalOpen(false);
                }}
                className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800/80 rounded-lg transition-colors cursor-pointer"
                aria-label="Close Fix Session modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {fixFeedback && (
              <div
                className={`px-3 py-2 rounded-lg text-xs font-mono border ${
                  fixFeedback.kind === 'ok'
                    ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                    : 'bg-red-950/40 border-red-500/40 text-red-200'
                }`}
              >
                {fixFeedback.text}
              </div>
            )}

            {isDeskLoggedIn ? (
              <>
                {/* 3 Focused Correction Option Tabs */}
                <div
                  className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-zinc-950 border border-zinc-800/90"
                  role="tablist"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeFixTab === 'start'}
                    onClick={() => {
                      playDeskClick();
                      setFixFeedback(null);
                      setActiveFixTab('start');
                    }}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                      activeFixTab === 'start'
                        ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50'
                        : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                    }`}
                  >
                    Start Time
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeFixTab === 'end'}
                    onClick={() => {
                      playDeskClick();
                      setFixFeedback(null);
                      setActiveFixTab('end');
                    }}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                      activeFixTab === 'end'
                        ? 'bg-rose-500/20 text-rose-200 border border-rose-400/50'
                        : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                    }`}
                  >
                    End Past Time
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeFixTab === 'away'}
                    onClick={() => {
                      playDeskClick();
                      setFixFeedback(null);
                      setActiveFixTab('away');
                    }}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                      activeFixTab === 'away'
                        ? 'bg-amber-500/20 text-amber-200 border border-amber-400/50'
                        : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                    }`}
                  >
                    Away Time
                  </button>
                </div>

                {/* Option A: Correct Start Time */}
                {activeFixTab === 'start' && (
                  <form onSubmit={handleSaveStartTime} className="space-y-3 text-xs">
                    <div className="p-2.5 rounded-lg bg-zinc-950/80 border border-zinc-800/80 flex items-center justify-between gap-2">
                      <span className="text-zinc-400 font-sans">Recorded start</span>
                      <span className="font-mono text-zinc-200">{loginDateTimeReadable}</span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span className="text-[11px] font-mono text-zinc-400 block">Start Date</span>
                        <input
                          type="date"
                          value={editStartDate}
                          onChange={(e) => {
                            setEditStartDate(e.target.value);
                            setFixFeedback(null);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-100 font-mono text-xs focus:outline-none focus:border-cyan-400"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-mono text-zinc-400 block">Start Time</span>
                        <input
                          type="time"
                          value={editStartTime}
                          onChange={(e) => {
                            setEditStartTime(e.target.value);
                            setFixFeedback(null);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-100 font-mono text-xs focus:outline-none focus:border-cyan-400"
                        />
                      </label>
                    </div>

                    <div className="p-2.5 rounded-lg bg-zinc-900/70 border border-zinc-800 flex items-center justify-between">
                      <span className="text-zinc-400 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Recalculated elapsed</span>
                      </span>
                      <span className="font-mono font-bold text-cyan-200 tabular-nums">
                        {previewStartElapsedSecs !== null
                          ? formatDurationReadable(previewStartElapsedSecs)
                          : 'Invalid (future time)'}
                      </span>
                    </div>

                    <button
                      type="submit"
                      disabled={!candidateStartValid}
                      className="w-full py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:opacity-40 disabled:cursor-not-allowed text-zinc-950 font-bold text-xs cursor-pointer transition-colors"
                    >
                      Save Start Time
                    </button>
                  </form>
                )}

                {/* Option B: End Session at a Past Time */}
                {activeFixTab === 'end' && (
                  <form onSubmit={handleConfirmPastCheckout} className="space-y-3 text-xs">
                    <p className="text-[11px] font-sans text-zinc-400">
                      Ends only the active Desk session at your chosen past timestamp without affecting Study or Break records.
                    </p>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span className="text-[11px] font-mono text-zinc-400 block">Left Desk Date</span>
                        <input
                          type="date"
                          value={checkoutDate}
                          onChange={(e) => {
                            setCheckoutDate(e.target.value);
                            setFixFeedback(null);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-100 font-mono text-xs focus:outline-none focus:border-rose-400"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-mono text-zinc-400 block">Left Desk Time</span>
                        <input
                          type="time"
                          value={checkoutTime}
                          onChange={(e) => {
                            setCheckoutTime(e.target.value);
                            setFixFeedback(null);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-100 font-mono text-xs focus:outline-none focus:border-rose-400"
                        />
                      </label>
                    </div>

                    <div className="p-2.5 rounded-lg bg-zinc-900/70 border border-zinc-800 flex items-center justify-between">
                      <span className="text-zinc-400 flex items-center gap-1.5">
                        <LogOut className="w-3.5 h-3.5 text-rose-400" />
                        <span>Final desk duration</span>
                      </span>
                      <span className="font-mono font-bold text-rose-200 tabular-nums">
                        {previewFinalCheckoutSecs !== null
                          ? formatDurationReadable(previewFinalCheckoutSecs)
                          : candidateEndError || 'Invalid'}
                      </span>
                    </div>

                    <button
                      type="submit"
                      disabled={!!candidateEndError}
                      className="w-full py-2 rounded-xl bg-rose-500 hover:bg-rose-400 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-xs cursor-pointer transition-colors"
                    >
                      End Desk Session at This Time
                    </button>
                  </form>
                )}

                {/* Option C: Remove Away Time */}
                {activeFixTab === 'away' && (
                  <form onSubmit={handleApplyAwayRemoval} className="space-y-3 text-xs">
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { label: '30m', mins: 30 },
                        { label: '1h', mins: 60 },
                        { label: '2h', mins: 120 },
                        { label: '4h', mins: 240 },
                      ].map((preset) => {
                        const disabled = preset.mins * 60 > deskElapsedSeconds;
                        const selected = parsedAwayMins === preset.mins;
                        return (
                          <button
                            key={preset.mins}
                            type="button"
                            disabled={disabled}
                            onClick={() => {
                              playDeskClick();
                              setFixFeedback(null);
                              setAwayMinutesInput(String(preset.mins));
                            }}
                            className={`px-3 py-1.5 rounded-lg font-mono text-xs border transition-colors ${
                              disabled
                                ? 'bg-zinc-950/40 border-zinc-800/50 text-zinc-600 cursor-not-allowed'
                                : selected
                                ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-bold cursor-pointer'
                                : 'bg-zinc-950 border-zinc-800 text-amber-200 hover:border-amber-400/60 cursor-pointer'
                            }`}
                          >
                            -{preset.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="text-[11px] font-mono text-zinc-400 shrink-0" htmlFor="away-custom-mins">
                        Custom minutes:
                      </label>
                      <input
                        id="away-custom-mins"
                        type="number"
                        min={1}
                        max={Math.max(1, maxTrimmableMins)}
                        value={awayMinutesInput}
                        onChange={(e) => {
                          setAwayMinutesInput(e.target.value);
                          setFixFeedback(null);
                        }}
                        className="w-24 px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-100 font-mono text-xs focus:outline-none focus:border-amber-400"
                      />
                      <span className="text-[11px] font-mono text-zinc-500">
                        max {maxTrimmableMins}m
                      </span>
                    </div>

                    <div className="p-2.5 rounded-lg bg-zinc-900/70 border border-zinc-800 space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-zinc-400">
                        <span>Current desk time</span>
                        <span className="font-mono tabular-nums">{formatTimer(deskElapsedSeconds)}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-zinc-300 flex items-center gap-1.5">
                          <Scissors className="w-3.5 h-3.5 text-amber-400" />
                          <span>Resulting adjusted time</span>
                        </span>
                        <span
                          className={`font-mono font-bold tabular-nums ${
                            awayExceedsSession ? 'text-red-300' : 'text-amber-200'
                          }`}
                        >
                          {awayExceedsSession
                            ? 'Exceeds session time'
                            : previewAfterAwaySecs !== null
                            ? formatTimer(previewAfterAwaySecs)
                            : formatTimer(deskElapsedSeconds)}
                        </span>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={parsedAwayMins <= 0 || awayExceedsSession}
                      className="w-full py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 disabled:cursor-not-allowed text-zinc-950 font-bold text-xs cursor-pointer transition-colors"
                    >
                      Remove {parsedAwayMins > 0 ? `${parsedAwayMins}m ` : ''}Away Time
                    </button>
                  </form>
                )}
              </>
            ) : (
              <p className="text-xs font-sans text-zinc-400 p-3 rounded-xl bg-zinc-950/70 border border-zinc-800/80">
                Click <strong className="text-emerald-300">Login</strong> first to adjust your start time, end at a past time, or remove away time.
              </p>
            )}

            {/* Optional Compact Desk Safeguards Section */}
            <div className="pt-3 border-t border-zinc-800/80 space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  setShowSafeguards((prev) => !prev);
                }}
                className="w-full flex items-center justify-between text-xs font-mono text-zinc-300 hover:text-white cursor-pointer"
                aria-expanded={showSafeguards}
              >
                <span className="flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                  <span>Desk Safeguards</span>
                </span>
                <span className="text-[11px] text-amber-300">
                  Auto-warn: {deskGuardMaxHours === 0 ? 'Off' : `${deskGuardMaxHours}h`}
                </span>
              </button>

              {showSafeguards && (
                <div className="p-3 rounded-xl bg-zinc-950/80 border border-zinc-800/80 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-zinc-400">Auto-warn after:</span>
                    <div className="flex items-center gap-1.5">
                      {[8, 10, 12, 14, 0].map((hrs) => (
                        <button
                          key={hrs}
                          type="button"
                          onClick={() => {
                            playDeskClick();
                            onChangeDeskGuardMaxHours?.(hrs);
                          }}
                          className={`px-2 py-0.5 rounded text-[11px] font-mono border cursor-pointer transition-colors ${
                            deskGuardMaxHours === hrs
                              ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-bold'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {hrs === 0 ? 'Off' : `${hrs}h`}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="text-[11px] font-sans text-zinc-500">
                    Notifies you when your desk session runs long. Never logs you out or modifies recorded time automatically.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
