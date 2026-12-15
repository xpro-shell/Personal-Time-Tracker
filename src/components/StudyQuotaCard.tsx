import confetti from 'canvas-confetti';
import {
  Award,
  BarChart2,
  BookCheck,
  BookOpen,
  CheckCircle2,
  Clock,
  Gamepad2,
  HelpCircle,
  Layers,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  Square,
  Sun,
  Target,
  Timer,
  TrendingUp,
  Zap,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { playDeskClick, playEarnedChime } from '../lib/audioAlert';
import { formatLocalYMD } from '../lib/sessionRollover';
import {
  computeBlockRemainder,
  createDefaultStudyGameModesState,
  formatRemainingFocusLabel,
  getActiveModeDisplayMeta,
  getCustomDailyTargetMinutes,
  getSpacedTopicBuckets,
  resolveActivePomodoroProfile,
  StudyGameModeId,
  StudyGameModesState,
} from '../lib/studyGameModes';
import { EntryType } from '../types/tracker';
import { StartStudyModePayload, StudyModePanel } from './StudyModePanel';
import { ActivityStreakButton } from './ActivityStreakButton';

interface StudyQuotaCardProps {
  completedStudyMinutesToday: number;
  isStudyActive: boolean;
  isSessionPaused?: boolean;
  activeStudyDurationSeconds: number;
  activePlannedMinutes?: number;
  activePlannedSeconds?: number;
  activeBlockTargetMinutes?: number;
  activeReviewTopicId?: string;
  studyDeficitCarryForwardMinutes: number; // e.g. 120 mins from yesterday
  currentStreak: number;
  highestStreak?: number;
  level: number;
  selectedDate?: string;
  catchUpMode?: 'weekend' | 'dayoff' | null;
  isDayOff?: boolean;
  canToggleDayOff?: boolean;
  onToggleDayOff?: () => void;
  isCosmicTheme?: boolean;
  isPearlTheme?: boolean;
  studyGameState?: StudyGameModesState;
  onUpdateStudyGameState?: React.Dispatch<React.SetStateAction<StudyGameModesState>>;
  onOpenStudyModeGuide?: (modeId: StudyGameModeId) => void;
  recallPromptSignal?: { nonce: number; topic: string; elapsedMinutes: number } | null;
  hanseiPromptSignal?: { nonce: number; topic: string } | null;
  onStartStudy: (topic: string) => void;
  onStartModeStudy?: (payload: StartStudyModePayload) => void;
  onStartModeBreak?: (plannedMinutes: number, gamePhase?: 'short_break' | 'long_break') => void;
  onPauseSession?: () => void;
  onResumeSession?: () => void;
  onStopSession: () => void;
  onDiscardSession?: () => void;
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

function getModeAccentStyle(modeId: StudyGameModeId, isPearlTheme: boolean) {
  switch (modeId) {
    case 'active_recall':
      return {
        icon: BookCheck,
        iconBox: isPearlTheme
          ? 'bg-[#ecfeff] border-[#a5f3fc] text-[#0e7490]'
          : 'bg-cyan-500/12 border-cyan-400/35 text-cyan-300',
        radiance: '#06b6d4',
        darkCardTint: 'from-[#0b1a20] via-[#11151b] to-[#111318] border-cyan-500/25 hover:border-cyan-400/55',
      };
    case 'spaced_repetition':
      return {
        icon: Layers,
        iconBox: isPearlTheme
          ? 'bg-[#eef2ff] border-[#c7d2fe] text-[#4338ca]'
          : 'bg-indigo-500/12 border-indigo-400/35 text-indigo-300',
        radiance: '#6366f1',
        darkCardTint: 'from-[#121324] via-[#12121a] to-[#111318] border-indigo-500/25 hover:border-indigo-400/55',
      };
    case 'pomodoro':
      return {
        icon: Timer,
        iconBox: isPearlTheme
          ? 'bg-[#fff1f2] border-[#fecdd3] text-[#be123c]'
          : 'bg-rose-500/12 border-rose-400/35 text-rose-300',
        radiance: '#f43f5e',
        darkCardTint: 'from-[#1f1116] via-[#141216] to-[#111318] border-rose-500/25 hover:border-rose-400/55',
      };
    case 'kaizen':
      return {
        icon: TrendingUp,
        iconBox: isPearlTheme
          ? 'bg-[#fffbeb] border-[#fde68a] text-[#b45309]'
          : 'bg-amber-500/12 border-amber-400/35 text-amber-300',
        radiance: '#f59e0b',
        darkCardTint: 'from-[#1b160e] via-[#131317] to-[#111318] border-amber-500/25 hover:border-amber-400/55',
      };
    case 'hansei':
      return {
        icon: Shield,
        iconBox: isPearlTheme
          ? 'bg-[#f0fdfa] border-[#99f6e4] text-[#0f766e]'
          : 'bg-teal-500/12 border-teal-400/35 text-teal-300',
        radiance: '#14b8a6',
        darkCardTint: 'from-[#0d1c1c] via-[#121417] to-[#111318] border-teal-500/25 hover:border-teal-400/55',
      };
    default:
      return {
        icon: BookOpen,
        iconBox: isPearlTheme
          ? 'bg-[#ecfdf5] border-[#a7f3d0] text-[#047857]'
          : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400',
        radiance: '#10b981',
        darkCardTint: 'from-[#0c1a16] via-[#121215] to-[#111318] border-emerald-500/20 hover:border-emerald-400/50',
      };
  }
}

export const StudyQuotaCard: React.FC<StudyQuotaCardProps> = ({
  completedStudyMinutesToday,
  isStudyActive,
  isSessionPaused = false,
  activeStudyDurationSeconds,
  activePlannedMinutes,
  activePlannedSeconds,
  activeBlockTargetMinutes,
  activeReviewTopicId,
  studyDeficitCarryForwardMinutes,
  currentStreak,
  highestStreak,
  level,
  selectedDate,
  catchUpMode = null,
  isDayOff = false,
  canToggleDayOff = false,
  onToggleDayOff,
  isCosmicTheme = false,
  isPearlTheme = false,
  studyGameState,
  onUpdateStudyGameState,
  onOpenStudyModeGuide,
  recallPromptSignal,
  hanseiPromptSignal,
  onStartStudy,
  onStartModeStudy,
  onStartModeBreak,
  onPauseSession,
  onResumeSession,
  onStopSession,
  onDiscardSession,
  onLogPastStudy,
  onOpenProgress,
  onOpenGamesSettings,
}) => {
  const effectiveGameState = useMemo(
    () => studyGameState || createDefaultStudyGameModesState(selectedDate),
    [studyGameState, selectedDate]
  );
  const displayMeta = useMemo(
    () => getActiveModeDisplayMeta(effectiveGameState),
    [effectiveGameState]
  );
  const modeAccent = useMemo(
    () => getModeAccentStyle(displayMeta.modeId, isPearlTheme),
    [displayMeta.modeId, isPearlTheme]
  );

  const pomProfile = resolveActivePomodoroProfile(effectiveGameState.pomodoro);
  const [pomodoroFocusMinutes, setPomodoroFocusMinutes] = useState<number>(pomProfile.focusMinutes);
  useEffect(() => {
    setPomodoroFocusMinutes(pomProfile.focusMinutes);
  }, [effectiveGameState.pomodoro.preset, pomProfile.focusMinutes]);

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
  const customModeTarget = getCustomDailyTargetMinutes(effectiveGameState);
  const effectiveTargetMinutes = displayMeta.isDefaultBank
    ? BASE_TARGET_MINUTES + Math.max(0, studyDeficitCarryForwardMinutes)
    : customModeTarget || 0;

  const currentStudySeconds =
    completedStudyMinutesToday * 60 + (isStudyActive ? activeStudyDurationSeconds : 0);
  const currentStudyMinutes = Math.round(currentStudySeconds / 60);

  const remainingMinutes =
    effectiveTargetMinutes > 0 ? Math.max(0, effectiveTargetMinutes - currentStudyMinutes) : 0;
  const isGoalReached =
    displayMeta.isDefaultBank
      ? currentStudyMinutes >= effectiveTargetMinutes
      : effectiveTargetMinutes > 0 && currentStudyMinutes >= effectiveTargetMinutes;

  const percentage =
    effectiveTargetMinutes > 0
      ? Math.min(100, Math.round((currentStudyMinutes / effectiveTargetMinutes) * 100))
      : 0;

  // Catch-Up Debt Clearance metrics apply strictly to Bank Mode
  const isCatchUp =
    displayMeta.isDefaultBank && catchUpMode !== null && studyDeficitCarryForwardMinutes > 0;
  const debtMinutes = displayMeta.isDefaultBank ? Math.max(0, studyDeficitCarryForwardMinutes) : 0;
  const clearedMinutes = isCatchUp ? Math.min(debtMinutes, currentStudyMinutes) : 0;
  const leftMinutes = isCatchUp ? Math.max(0, debtMinutes - clearedMinutes) : 0;
  const bonusMinutes = isCatchUp ? Math.max(0, currentStudyMinutes - debtMinutes) : 0;
  const catchUpPct =
    isCatchUp && debtMinutes > 0
      ? Math.min(100, Math.max(0, Math.round((clearedMinutes / debtMinutes) * 100)))
      : 0;
  const isCatchUpCleared = isCatchUp && leftMinutes === 0;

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

  const selectedToday = selectedDate || formatLocalYMD(new Date());
  const activeModeId = effectiveGameState.activeMode;
  const activeFocusSeconds = isStudyActive ? activeStudyDurationSeconds : 0;

  const pomRemainder = useMemo(
    () =>
      computeBlockRemainder(
        pomodoroFocusMinutes,
        effectiveGameState.pomodoro.cycleDate === selectedToday
          ? effectiveGameState.pomodoro.partialFocusSeconds || 0
          : 0,
        activeModeId === 'pomodoro' ? activeFocusSeconds : 0
      ),
    [
      pomodoroFocusMinutes,
      effectiveGameState.pomodoro.cycleDate,
      effectiveGameState.pomodoro.partialFocusSeconds,
      selectedToday,
      activeModeId,
      activeFocusSeconds,
    ]
  );

  const arRemainder = useMemo(
    () =>
      computeBlockRemainder(
        effectiveGameState.activeRecall.focusMinutes,
        effectiveGameState.activeRecall.partialFocusDate === selectedToday
          ? effectiveGameState.activeRecall.partialFocusSeconds || 0
          : 0,
        activeModeId === 'active_recall' ? activeFocusSeconds : 0
      ),
    [
      effectiveGameState.activeRecall.focusMinutes,
      effectiveGameState.activeRecall.partialFocusDate,
      effectiveGameState.activeRecall.partialFocusSeconds,
      selectedToday,
      activeModeId,
      activeFocusSeconds,
    ]
  );

  const kzRemainder = useMemo(
    () =>
      computeBlockRemainder(
        effectiveGameState.kaizen.sessionMinutes,
        effectiveGameState.kaizen.partialBlockDate === selectedToday
          ? effectiveGameState.kaizen.partialBlockSeconds || 0
          : 0,
        activeModeId === 'kaizen' ? activeFocusSeconds : 0
      ),
    [
      effectiveGameState.kaizen.sessionMinutes,
      effectiveGameState.kaizen.partialBlockDate,
      effectiveGameState.kaizen.partialBlockSeconds,
      selectedToday,
      activeModeId,
      activeFocusSeconds,
    ]
  );

  const srQuickRemainder = useMemo(
    () =>
      computeBlockRemainder(
        effectiveGameState.spacedRepetition.defaultSessionMinutes,
        effectiveGameState.spacedRepetition.quickPartialDate === selectedToday
          ? effectiveGameState.spacedRepetition.quickPartialSeconds || 0
          : 0,
        activeModeId === 'spaced_repetition' && !activeReviewTopicId ? activeFocusSeconds : 0
      ),
    [
      effectiveGameState.spacedRepetition.defaultSessionMinutes,
      effectiveGameState.spacedRepetition.quickPartialDate,
      effectiveGameState.spacedRepetition.quickPartialSeconds,
      selectedToday,
      activeModeId,
      activeReviewTopicId,
      activeFocusSeconds,
    ]
  );

  const triggerUnifiedStart = () => {
    playDeskClick();
    const trimmed = studyTopicInput.trim();

    if (displayMeta.isDefaultBank || !onStartModeStudy) {
      onStartStudy(trimmed || 'General Study');
      setStudyTopicInput('');
      return;
    }

    const modeId = effectiveGameState.activeMode;
    if (modeId === 'active_recall') {
      onStartModeStudy({
        topic: trimmed || 'Active Recall',
        plannedDurationMinutes: Math.max(1, Math.ceil(arRemainder.remainingSeconds / 60)),
        plannedDurationSeconds: arRemainder.remainingSeconds,
        blockTargetMinutes: effectiveGameState.activeRecall.focusMinutes,
        gameMode: 'active_recall',
        gamePhase: 'focus',
      });
    } else if (modeId === 'pomodoro') {
      onStartModeStudy({
        topic:
          trimmed ||
          (effectiveGameState.pomodoro.preset === 'exam_routine'
            ? 'Exam Routine Study'
            : effectiveGameState.pomodoro.preset === 'study_sprint'
            ? 'Study Sprint'
            : 'Pomodoro Focus'),
        plannedDurationMinutes: Math.max(1, Math.ceil(pomRemainder.remainingSeconds / 60)),
        plannedDurationSeconds: pomRemainder.remainingSeconds,
        blockTargetMinutes: pomodoroFocusMinutes,
        gameMode: 'pomodoro',
        gamePhase: 'focus',
      });
    } else if (modeId === 'kaizen') {
      onStartModeStudy({
        topic: trimmed || 'Kaizen Block',
        plannedDurationMinutes: Math.max(1, Math.ceil(kzRemainder.remainingSeconds / 60)),
        plannedDurationSeconds: kzRemainder.remainingSeconds,
        blockTargetMinutes: effectiveGameState.kaizen.sessionMinutes,
        gameMode: 'kaizen',
        gamePhase: 'focus',
      });
    } else if (modeId === 'spaced_repetition') {
      onStartModeStudy({
        topic: trimmed || 'Spaced Review',
        plannedDurationMinutes: Math.max(1, Math.ceil(srQuickRemainder.remainingSeconds / 60)),
        plannedDurationSeconds: srQuickRemainder.remainingSeconds,
        blockTargetMinutes: effectiveGameState.spacedRepetition.defaultSessionMinutes,
        gameMode: 'spaced_repetition',
        gamePhase: 'focus',
      });
    } else {
      onStartModeStudy({
        topic: trimmed || 'Focused Study',
        gameMode: modeId,
        gamePhase: 'focus',
      });
    }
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
    : `bg-gradient-to-br ${modeAccent.darkCardTint}`;

  const radianceBackground = isCatchUp
    ? isCatchUpCleared
      ? 'radial-gradient(circle, #34d399, transparent 70%)'
      : 'radial-gradient(circle, #f59e0b, transparent 70%)'
    : isStudyActive
    ? 'radial-gradient(circle, #34d399, transparent 70%)'
    : `radial-gradient(circle, ${modeAccent.radiance}, transparent 70%)`;

  const catchUpBarGradient = isCatchUpCleared
    ? 'bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-300 shadow-[0_0_16px_rgba(52,211,153,0.72)]'
    : catchUpPct >= 50
    ? 'bg-gradient-to-r from-amber-400 via-lime-400 to-emerald-400 shadow-[0_0_14px_rgba(163,230,53,0.45)]'
    : 'bg-gradient-to-r from-rose-500 via-amber-500 to-amber-300 shadow-[0_0_14px_rgba(245,158,11,0.5)]';

  const ModeHeaderIcon = modeAccent.icon;
  const hairlineClass = isPearlTheme ? 'border-[#e4cbd8]' : 'border-zinc-800/80';
  const utilityBtnClass = isPearlTheme
    ? 'bg-[#faf3f6] border-[#d8b8c8] text-[#3a1f30] hover:border-[#be123c] hover:text-[#9f1239]'
    : 'bg-zinc-900/75 border-zinc-700/80 text-zinc-300 hover:border-emerald-400/60 hover:text-white';

  const primaryStartBtnClass = isPearlTheme
    ? 'bg-[#047857] hover:bg-[#065f46] text-[#ffffff]'
    : 'bg-gradient-to-r from-emerald-400 to-teal-300 text-zinc-950 hover:brightness-110 shadow-[0_0_20px_-4px_rgba(52,211,153,0.65)]';

  // Footer mode-aware CTA resolution
  let startButtonLabel = 'Study (S on)';

  if (!displayMeta.isDefaultBank) {
    if (activeModeId === 'active_recall') {
      startButtonLabel = arRemainder.hasPartial
        ? `Resume ${formatRemainingFocusLabel(arRemainder.remainingSeconds)} Recall`
        : `Start ${effectiveGameState.activeRecall.focusMinutes}m Recall`;
    } else if (activeModeId === 'pomodoro') {
      startButtonLabel = pomRemainder.hasPartial
        ? `Resume ${formatRemainingFocusLabel(pomRemainder.remainingSeconds)}`
        : `Start ${pomodoroFocusMinutes}m`;
    } else if (activeModeId === 'kaizen') {
      startButtonLabel = kzRemainder.hasPartial
        ? `Resume ${formatRemainingFocusLabel(kzRemainder.remainingSeconds)}`
        : `Start ${effectiveGameState.kaizen.sessionMinutes}m`;
    } else if (activeModeId === 'spaced_repetition') {
      startButtonLabel = srQuickRemainder.hasPartial
        ? `Resume ${formatRemainingFocusLabel(srQuickRemainder.remainingSeconds)} Review`
        : 'Quick Review';
    } else {
      startButtonLabel = 'Start Study';
    }
  }

  return (
    <div
      className={`studio-card p-5 rounded-2xl border flex flex-col justify-between gap-4 relative overflow-hidden ${cardSurfaceClass}`}
    >
      {/* Subtle Ambient Corner Radiance */}
      <div
        className="pointer-events-none absolute -top-16 -right-16 w-40 h-40 rounded-full blur-3xl opacity-30"
        style={{ background: radianceBackground }}
      />

      {/* Top Section: Clean Header + Mode Workspace or Bank Hero */}
      <div className="relative space-y-3.5">
        {/* Clean 2-Line Header (Zero Pill Bloat / Zero Truncation Clutter) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`p-2 rounded-lg border shrink-0 ${modeAccent.iconBox}`}>
                {isCatchUp ? (
                  isCatchUpCleared ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )
                ) : (
                  <ModeHeaderIcon className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h3 className="font-display text-lg font-bold tracking-tight text-white truncate">
                    {isCatchUp
                      ? catchUpMode === 'weekend'
                        ? 'Weekend Catch-Up'
                        : 'Day-Off Catch-Up'
                      : displayMeta.isDefaultBank
                      ? '6-Hour Study Quota'
                      : displayMeta.title}
                  </h3>
                  {isCatchUp && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold border ${
                        isCatchUpCleared
                          ? isPearlTheme
                            ? 'bg-[#ecfdf5] border-[#6ee7b7] text-[#065f46]'
                            : 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                          : isPearlTheme
                          ? 'bg-[#fffbeb] border-[#fcd34d] text-[#92400e]'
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

            {/* Compact Right Utility Actions */}
            <div className="flex items-center gap-1.5 shrink-0">
              {onOpenStudyModeGuide && (
                <button
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    onOpenStudyModeGuide(displayMeta.modeId);
                  }}
                  title={`How to play ${displayMeta.shortLabel}`}
                  aria-label={`How to play ${displayMeta.shortLabel}`}
                  className={`inline-flex items-center justify-center w-7 h-7 rounded-lg border transition-colors cursor-pointer ${utilityBtnClass}`}
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                </button>
              )}
              {onOpenProgress && (
                <button
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    onOpenProgress();
                  }}
                  className={`inline-flex items-center justify-center w-7 h-7 rounded-lg border transition-colors cursor-pointer ${utilityBtnClass}`}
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
                  className={`inline-flex items-center justify-center h-7 px-2 rounded-lg border text-[11px] font-mono font-semibold transition-colors cursor-pointer ${
                    showManualModal ? primaryStartBtnClass : utilityBtnClass
                  }`}
                  title="Log past study session anytime"
                  aria-label="Log past study session"
                >
                  <Clock className="w-3.5 h-3.5 mr-1 shrink-0" />
                  <span>Log</span>
                </button>
              )}
            </div>
          </div>

          {/* Slim Telemetry & Mode Switch Strip */}
          <div className={`flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b ${hairlineClass} text-[11px] font-mono tabular-nums`}>
            <div className="flex items-center gap-2 min-w-0">
              {onOpenGamesSettings && (
                <button
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    onOpenGamesSettings();
                  }}
                  title="Switch study game mode in Settings → Games"
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-mono transition-colors cursor-pointer ${
                    isPearlTheme
                      ? 'bg-[#faf3f6] border-[#d8b8c8] text-[#1f0e19] hover:border-[#be123c]'
                      : 'bg-zinc-900/75 border-zinc-800 text-zinc-200 hover:border-emerald-400/50'
                  }`}
                >
                  <Gamepad2 className={`w-3 h-3 shrink-0 ${isPearlTheme ? 'text-[#be123c]' : 'text-emerald-400'}`} />
                  <span className="font-semibold">{displayMeta.shortLabel}</span>
                  <span className={isPearlTheme ? 'text-[#523346]' : 'text-zinc-400'}>· Switch</span>
                </button>
              )}
              {displayMeta.isDefaultBank && canToggleDayOff && onToggleDayOff && (
                <button
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    onToggleDayOff();
                  }}
                  aria-pressed={isDayOff}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-mono cursor-pointer transition-colors ${
                    isDayOff
                      ? isPearlTheme
                        ? 'bg-[#fffbeb] border-[#f59e0b] text-[#92400e] font-semibold'
                        : 'bg-amber-400/20 border-amber-400/60 text-amber-200 font-semibold'
                      : utilityBtnClass
                  }`}
                  title={
                    isDayOff
                      ? 'Unmark Day Off for this weekday'
                      : 'Mark today as Day Off so no study debt is added tonight'
                  }
                >
                  <Sun className="w-3 h-3" />
                  <span>Day Off</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0 ml-auto">
              <ActivityStreakButton
                currentStreak={currentStreak}
                highestStreak={highestStreak ?? currentStreak}
                unit="d"
                activityName="Study"
                isPearl={isPearlTheme}
                compact
              />
              <span aria-hidden="true" className={isPearlTheme ? 'text-[#b894a6]' : 'text-zinc-700'}>
                ·
              </span>
              <span className={`inline-flex items-center gap-1 font-semibold ${isPearlTheme ? 'text-[#047857]' : 'text-emerald-400'}`}>
                <Award className="w-3.5 h-3.5" />
                <span>Lv {level}</span>
              </span>
            </div>
          </div>
        </div>

        {/* Day-Off Confirmation Banner (Bank Mode only) */}
        {displayMeta.isDefaultBank && isDayOff && (
          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono ${
              isPearlTheme
                ? 'bg-[#fffbeb] border-[#fcd34d] text-[#92400e]'
                : 'bg-amber-500/10 border-amber-400/30 text-amber-200'
            }`}
          >
            <Sun className="w-3 h-3 shrink-0" />
            <span>Day Off — no debt will be added today</span>
          </div>
        )}

        {/* Catch-Up Hero (Weekend / Day Off Debt Clearance) */}
        {isCatchUp && (
          <div className="space-y-2.5">
            <p className={`text-xs font-sans leading-snug ${isPearlTheme ? 'text-[#3a1f30]' : 'text-zinc-300/90'}`}>
              {catchUpMode === 'weekend'
                ? "Clear last week's debt. Weekends never add new debt."
                : "Clear last week's debt. Day Off never adds new debt."}
            </p>

            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="min-w-0">
                <span
                  className={`label-scandi block mb-1 ${
                    isCatchUpCleared
                      ? isPearlTheme
                        ? 'text-[#047857]'
                        : 'text-emerald-300/90'
                      : isPearlTheme
                      ? 'text-[#b45309]'
                      : 'text-amber-300/85'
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
                      isCatchUpCleared
                        ? isPearlTheme
                          ? 'text-[#047857]'
                          : 'text-emerald-300'
                        : isPearlTheme
                        ? 'text-[#b45309]'
                        : 'text-amber-300'
                    }`}
                  >
                    {catchUpPct}% cleared
                  </span>
                </div>
              </div>

              <div className="text-right tabular-nums">
                <span className="label-scandi text-zinc-400 block mb-1">Progress</span>
                <span className={`text-xs font-mono font-semibold ${isPearlTheme ? 'text-[#1f0e19]' : 'text-zinc-200'}`}>
                  {formatHm(clearedMinutes)} / {formatHm(debtMinutes)}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div
                className={`w-full h-3 border rounded-full overflow-hidden ${
                  isPearlTheme
                    ? 'bg-[#efe1e8] border-[#d2b1c1]'
                    : isCatchUpCleared
                    ? 'bg-zinc-950/90 border-emerald-400/40'
                    : 'bg-zinc-950/90 border-amber-500/25'
                }`}
              >
                <div
                  className={`h-full rounded-full transition-all duration-500 ${catchUpBarGradient} ${
                    isStudyActive && !isSessionPaused ? 'progress-shimmer' : ''
                  }`}
                  style={{ width: `${catchUpPct}%` }}
                />
              </div>

              <div className="grid grid-cols-4 gap-1.5 text-[10px] font-mono tabular-nums">
                {[25, 50, 75, 100].map((m) => {
                  const reached = catchUpPct >= m;
                  return (
                    <div
                      key={m}
                      className={`flex items-center justify-center gap-1 py-0.5 rounded border transition-colors ${
                        reached
                          ? isCatchUpCleared || m === 100
                            ? isPearlTheme
                              ? 'bg-[#ecfdf5] border-[#6ee7b7] text-[#065f46] font-semibold'
                              : 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200 font-semibold'
                            : isPearlTheme
                            ? 'bg-[#fffbeb] border-[#fcd34d] text-[#92400e] font-semibold'
                            : 'bg-amber-500/15 border-amber-400/45 text-amber-200 font-semibold'
                          : isPearlTheme
                          ? 'bg-[#faf3f6] border-[#e2c6d4] text-[#523346]'
                          : 'bg-zinc-950/60 border-zinc-800/80 text-zinc-500'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          reached
                            ? isCatchUpCleared || m === 100
                              ? 'bg-emerald-400'
                              : 'bg-amber-400'
                            : isPearlTheme
                            ? 'bg-[#cfaec0]'
                            : 'bg-zinc-700'
                        }`}
                      />
                      <span>{m}%</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`text-xs font-sans font-medium ${
                  isCatchUpCleared
                    ? isPearlTheme
                      ? 'text-[#047857]'
                      : 'text-emerald-300'
                    : isPearlTheme
                    ? 'text-[#92400e]'
                    : 'text-amber-200/95'
                }`}
              >
                {catchUpMessage}
              </span>
              {isCatchUpCleared && (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-mono font-semibold tabular-nums ${
                    isPearlTheme
                      ? 'bg-[#ecfdf5] border-[#6ee7b7] text-[#065f46]'
                      : 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                  }`}
                >
                  <CheckCircle2 className="w-3 h-3" />
                  <span>
                    +{bonusMinutes >= 60 ? formatHm(bonusMinutes) : `${bonusMinutes}m`} bonus
                  </span>
                </span>
              )}
            </div>
          </div>
        )}

        {/* Bank Mode Hero (Classic 6-Hour Study Quota) */}
        {!isCatchUp && displayMeta.isDefaultBank && (
          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <div>
                <span className={`label-scandi block mb-1 ${isPearlTheme ? 'text-[#047857]' : 'text-emerald-300/80'}`}>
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
                    isPearlTheme
                      ? 'text-[#047857]'
                      : isGoalReached
                      ? 'text-emerald-300'
                      : 'text-emerald-400/90'
                  }`}
                >
                  {isGoalReached ? 'Quota Reached (+100 XP)' : `${formatHm(remainingMinutes)} left · ${percentage}%`}
                </span>
              </div>
            </div>

            <div
              className={`w-full h-2 border rounded-full overflow-hidden ${
                isPearlTheme ? 'bg-[#efe1e8] border-[#d2b1c1]' : 'bg-zinc-950 border-emerald-500/20'
              }`}
            >
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  isPearlTheme
                    ? 'bg-gradient-to-r from-[#047857] to-[#10b981]'
                    : 'bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-300 progress-shimmer shadow-[0_0_12px_rgba(52,211,153,0.65)]'
                }`}
                style={{ width: `${percentage}%` }}
              />
            </div>

            {studyDeficitCarryForwardMinutes > 0 && (
              <div className="text-xs font-mono text-zinc-300 flex items-center justify-between tabular-nums">
                <div className="flex items-center gap-1.5">
                  <Target className={`w-3.5 h-3.5 ${isPearlTheme ? 'text-[#047857]' : 'text-emerald-400'}`} />
                  <span>Carried forward debt:</span>
                </div>
                <span className={`font-semibold ${isPearlTheme ? 'text-[#047857]' : 'text-emerald-400'}`}>
                  +{formatHm(studyDeficitCarryForwardMinutes)}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Active Study Method Routine Workspace (Active Recall, Spaced Repetition, Pomodoro/Exam Routine, Kaizen, Hansei) */}
        {!displayMeta.isDefaultBank && onUpdateStudyGameState && (
          <div className={isCatchUp ? `pt-3 border-t ${hairlineClass}` : ''}>
            <StudyModePanel
              gameState={effectiveGameState}
              onUpdateGameState={onUpdateStudyGameState}
              liveStudyMinutes={currentStudyMinutes}
              selectedDate={selectedToday}
              isStudyActive={isStudyActive}
              activeStudyDurationSeconds={activeFocusSeconds}
              activeReviewTopicId={activeReviewTopicId}
              isPearlTheme={isPearlTheme}
              pomodoroFocusMinutes={pomodoroFocusMinutes}
              onChangePomodoroFocusMinutes={setPomodoroFocusMinutes}
              recallPromptSignal={recallPromptSignal}
              hanseiPromptSignal={hanseiPromptSignal}
              onStartModeStudy={(payload) => {
                if (onStartModeStudy) {
                  onStartModeStudy(payload);
                } else {
                  onStartStudy(payload.topic);
                }
              }}
              onStartModeBreak={onStartModeBreak}
            />

            {/* Mode-Specific Daily Target or Logged Progress Footer (no forced 6h quota outside Bank mode) */}
            {effectiveGameState.activeMode !== 'kaizen' && (
              <div className={`mt-3.5 pt-2.5 border-t ${hairlineClass} space-y-1.5`}>
                {customModeTarget !== null ? (
                  <>
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                      <span className={isPearlTheme ? 'text-[#523346]' : 'text-zinc-400'}>
                        Custom Daily Target
                      </span>
                      <span className={`font-semibold ${isPearlTheme ? 'text-[#1f0e19]' : 'text-zinc-200'}`}>
                        {formatHm(currentStudyMinutes)} / {formatHm(customModeTarget)} ·{' '}
                        <span className={isPearlTheme ? 'text-[#047857]' : 'text-emerald-400'}>
                          {percentage}%
                        </span>
                      </span>
                    </div>
                    <div
                      className={`w-full h-1.5 rounded-full overflow-hidden ${
                        isPearlTheme ? 'bg-[#efe1e8]' : 'bg-zinc-900'
                      }`}
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          isPearlTheme
                            ? 'bg-gradient-to-r from-[#047857] to-[#10b981]'
                            : 'bg-gradient-to-r from-emerald-500 to-teal-300'
                        }`}
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                  </>
                ) : (
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                    <span className={isPearlTheme ? 'text-[#523346]' : 'text-zinc-400'}>
                      {effectiveGameState.activeMode === 'active_recall'
                        ? 'Recall Focus Today'
                        : effectiveGameState.activeMode === 'spaced_repetition'
                        ? 'Review Focus Today'
                        : effectiveGameState.activeMode === 'pomodoro'
                        ? 'Focus Logged Today'
                        : 'Study Logged Today'}
                    </span>
                    <span className={`font-semibold ${isPearlTheme ? 'text-[#1f0e19]' : 'text-zinc-200'}`}>
                      {formatHm(currentStudyMinutes)} ·{' '}
                      <span className={isPearlTheme ? 'text-[#047857]' : 'text-emerald-400'}>
                        {effectiveGameState.activeMode === 'active_recall'
                          ? `${effectiveGameState.activeRecall.recentChecks.length} checks`
                          : effectiveGameState.activeMode === 'spaced_repetition'
                          ? `${
                              getSpacedTopicBuckets(
                                effectiveGameState.spacedRepetition.topics,
                                selectedToday
                              ).dueToday.length
                            } due${srQuickRemainder.hasPartial ? ` · ${formatRemainingFocusLabel(srQuickRemainder.liveRemainingSeconds)} left` : ''}`
                          : effectiveGameState.activeMode === 'pomodoro'
                          ? `${effectiveGameState.pomodoro.completedCyclesToday}/${pomProfile.cyclesBeforeLongBreak} rounds${
                              pomRemainder.hasPartial
                                ? ` · ${formatRemainingFocusLabel(pomRemainder.liveRemainingSeconds)} left`
                                : ''
                            }`
                          : `${effectiveGameState.hansei.entries.length} reflections`}
                      </span>
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Expandable Manual Study Retroactive Logger */}
      {showManualModal && onLogPastStudy && (
        <div
          className={`p-3.5 border rounded-xl space-y-3 text-xs font-mono relative ${
            isPearlTheme
              ? 'bg-[#faf3f6] border-[#d2b1c1] text-[#1f0e19]'
              : 'bg-zinc-950/95 border-emerald-500/35'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`font-semibold ${isPearlTheme ? 'text-[#047857]' : 'text-emerald-200'}`}>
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
              className={`px-2.5 py-1.5 text-xs font-sans rounded border focus:outline-none ${
                isPearlTheme
                  ? 'bg-[#ffffff] border-[#cfaec0] text-[#1f0e19] placeholder:text-[#7c5c6e] focus:border-[#be123c]'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-400'
              }`}
            />
            <input
              type="date"
              value={manualDate}
              onChange={(e) => e.target.value && setManualDate(e.target.value)}
              className={`px-2.5 py-1.5 text-xs font-mono rounded border focus:outline-none ${
                isPearlTheme
                  ? 'bg-[#ffffff] border-[#cfaec0] text-[#1f0e19] focus:border-[#be123c]'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-100 focus:border-emerald-400'
              }`}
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
                className={`w-full px-2.5 py-1.5 text-xs rounded border focus:outline-none ${
                  isPearlTheme
                    ? 'bg-[#ffffff] border-[#cfaec0] text-[#1f0e19] focus:border-[#be123c]'
                    : 'bg-zinc-900 border-zinc-700 text-zinc-100 focus:border-emerald-400'
                }`}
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
                className={`w-full px-2.5 py-1.5 text-xs rounded border font-semibold focus:outline-none ${
                  isPearlTheme
                    ? 'bg-[#ffffff] border-[#cfaec0] text-[#1f0e19] focus:border-[#be123c]'
                    : 'bg-zinc-900 border-zinc-700 text-zinc-100 focus:border-emerald-400'
                }`}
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
              className={`w-24 px-2.5 py-1 text-xs rounded border text-right focus:outline-none ${
                isPearlTheme
                  ? 'bg-[#ffffff] border-[#cfaec0] text-[#1f0e19] focus:border-[#be123c]'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-100 focus:border-emerald-400'
              }`}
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
                    ? isPearlTheme
                      ? 'bg-[#047857] border-[#047857] text-[#ffffff] font-bold'
                      : 'bg-emerald-400/20 border-emerald-400 text-emerald-200 font-bold'
                    : utilityBtnClass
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
            className={`w-full px-2.5 py-1.5 text-xs font-sans rounded border focus:outline-none ${
              isPearlTheme
                ? 'bg-[#ffffff] border-[#cfaec0] text-[#1f0e19] placeholder:text-[#7c5c6e] focus:border-[#be123c]'
                : 'bg-zinc-900 border-zinc-700 text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-400'
            }`}
          />

          <div className={`flex items-center justify-between pt-2 border-t ${hairlineClass}`}>
            <span className={`text-[11px] font-semibold ${isPearlTheme ? 'text-[#047857]' : 'text-emerald-400'}`}>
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
                className={`flex items-center gap-1 px-3 py-1 font-semibold rounded cursor-pointer ${primaryStartBtnClass}`}
              >
                <Plus className="w-3 h-3" />
                <span>Save Study</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unified Footer: Quick Topic Presets (Bank Mode) + Single Topic Input + Primary CTA / Active Controls */}
      <div className={`pt-3.5 border-t ${hairlineClass} space-y-2.5 relative`}>
        {/* Quick Topic Chips shown in classic Bank Mode when idle */}
        {!isStudyActive && displayMeta.isDefaultBank && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="label-scandi text-zinc-400 flex items-center gap-1 mr-0.5">
              <Zap className={`w-3 h-3 ${isPearlTheme ? 'text-[#047857]' : 'text-emerald-400'}`} /> Quick:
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
                    ? isPearlTheme
                      ? 'bg-[#047857] border-[#047857] text-[#ffffff] font-semibold'
                      : 'bg-emerald-400/20 border-emerald-400 text-emerald-200 font-semibold shadow-[0_0_12px_-3px_rgba(52,211,153,0.6)]'
                    : isPearlTheme
                    ? 'bg-[#ffffff] border-[#cfaec0] text-[#1f0e19] hover:border-[#be123c]'
                    : 'bg-zinc-950/80 border-zinc-800 text-zinc-300 hover:text-emerald-200 hover:border-emerald-500/40'
                }`}
              >
                {topic}
              </button>
            ))}
          </div>
        )}

        {/* Active Planned Block Countdown (when started from a study game mode) */}
        {(() => {
          const plannedTargetSecs =
            activePlannedSeconds && activePlannedSeconds > 0
              ? Math.round(activePlannedSeconds)
              : activePlannedMinutes && activePlannedMinutes > 0
              ? Math.round(activePlannedMinutes * 60)
              : 0;
          if (!isStudyActive || plannedTargetSecs <= 0) return null;
          const isResumedSlice =
            Boolean(activeBlockTargetMinutes && plannedTargetSecs < activeBlockTargetMinutes * 60);
          const remainingSecs = Math.max(0, plannedTargetSecs - activeStudyDurationSeconds);
          const overtimeSecs = Math.max(0, activeStudyDurationSeconds - plannedTargetSecs);
          return (
            <div
              className={`flex items-center justify-between px-3 py-1.5 rounded-lg border text-xs font-mono tabular-nums ${
                isPearlTheme
                  ? 'border-[#a7f3d0] bg-[#ecfdf5] text-[#065f46]'
                  : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
              }`}
            >
              <span className="font-semibold">
                {isResumedSlice
                  ? `${displayMeta.shortLabel} Resume: ${formatRemainingFocusLabel(plannedTargetSecs)} (${activeBlockTargetMinutes}m round)`
                  : `${displayMeta.shortLabel} Target: ${activePlannedMinutes ?? Math.ceil(plannedTargetSecs / 60)}m`}
              </span>
              <span
                className={
                  overtimeSecs > 0
                    ? isPearlTheme
                      ? 'text-[#b45309] font-bold'
                      : 'text-amber-300 font-bold'
                    : isPearlTheme
                    ? 'text-[#047857] font-bold'
                    : 'text-emerald-300 font-bold'
                }
              >
                {activeStudyDurationSeconds >= plannedTargetSecs
                  ? `+${Math.floor(overtimeSecs / 60)}m ${String(overtimeSecs % 60).padStart(2, '0')}s overtime`
                  : `${Math.floor(remainingSecs / 60)}m ${String(remainingSecs % 60).padStart(2, '0')}s left`}
              </span>
            </div>
          );
        })()}

        {/* Single Unified Input & Action Row */}
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={studyTopicInput}
            onChange={(e) => setStudyTopicInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !isStudyActive) {
                e.preventDefault();
                triggerUnifiedStart();
              }
            }}
            placeholder={
              displayMeta.isDefaultBank
                ? 'Study Topic (e.g. Compiler Design)'
                : `Topic for ${displayMeta.shortLabel}...`
            }
            className={`flex-1 min-w-[140px] px-3 py-2 text-xs font-mono rounded-lg border focus:outline-none ${
              isPearlTheme
                ? 'bg-[#ffffff] border-[#cfaec0] text-[#1f0e19] placeholder:text-[#7c5c6e] focus:border-[#be123c]'
                : 'bg-zinc-950/90 border-zinc-800 text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400/30'
            }`}
          />

          {isStudyActive ? (
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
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
                      ? primaryStartBtnClass + ' border-transparent'
                      : isPearlTheme
                      ? 'bg-[#fffbeb] text-[#92400e] border-[#fcd34d] hover:bg-[#fef3c7]'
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
                title={
                  displayMeta.isDefaultBank
                    ? 'Stop and save actual elapsed minutes toward your 6h quota'
                    : 'Stop and save actual elapsed minutes'
                }
                className="interactive-press flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-gradient-to-r from-red-600 to-rose-600 rounded-lg hover:brightness-110 transition-all whitespace-nowrap cursor-pointer shadow-[0_0_16px_-4px_rgba(220,38,38,0.6)]"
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
                  className={`interactive-press flex items-center gap-1 px-2.5 py-2 text-xs font-semibold rounded-lg border transition-all whitespace-nowrap cursor-pointer ${
                    isPearlTheme
                      ? 'bg-[#ffffff] border-[#cfaec0] text-[#3a1f30] hover:border-[#be123c] hover:text-[#be123c]'
                      : 'bg-zinc-900/90 border-zinc-700 text-zinc-300 hover:text-rose-200 hover:border-rose-400/50'
                  }`}
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Discard (0m)</span>
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={triggerUnifiedStart}
                className={`interactive-press flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg transition-all whitespace-nowrap cursor-pointer ${primaryStartBtnClass}`}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{startButtonLabel}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
