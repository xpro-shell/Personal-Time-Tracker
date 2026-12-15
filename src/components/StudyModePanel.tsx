import {
  ArrowRight,
  BookCheck,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  EyeOff,
  Layers,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { playDeskClick, playEarnedChime } from '../lib/audioAlert';
import { formatLocalYMD } from '../lib/sessionRollover';
import {
  addSpacedTopic,
  adjustKaizenTarget,
  completeSpacedReview,
  computeBlockRemainder,
  confirmKaizenIncrease,
  deleteHanseiReflection,
  dismissKaizenIncrease,
  formatRemainingFocusLabel,
  getSpacedTopicBuckets,
  HanseiReflection,
  parseIntervalsInput,
  PomodoroPresetId,
  recordActiveRecallCheck,
  removeSpacedTopic,
  rescheduleSpacedTopic,
  resetStudyBlockPartial,
  resolveActivePomodoroProfile,
  snoozeSpacedTopic,
  StudyGameModeId,
  StudyGameModesState,
  toggleKaizenPacePaused,
  upsertHanseiReflection,
} from '../lib/studyGameModes';

export interface StartStudyModePayload {
  topic: string;
  plannedDurationMinutes?: number;
  plannedDurationSeconds?: number;
  blockTargetMinutes?: number;
  gameMode: StudyGameModeId;
  gamePhase?: 'focus' | 'short_break' | 'long_break' | 'reflection';
  reviewTopicId?: string;
}

interface StudyModePanelProps {
  gameState: StudyGameModesState;
  onUpdateGameState: React.Dispatch<React.SetStateAction<StudyGameModesState>>;
  liveStudyMinutes: number;
  selectedDate: string;
  isStudyActive: boolean;
  activeStudyDurationSeconds?: number;
  activeReviewTopicId?: string;
  isPearlTheme?: boolean;
  isAmoledTheme?: boolean;
  pomodoroFocusMinutes?: number;
  onChangePomodoroFocusMinutes?: (mins: number) => void;
  recallPromptSignal?: { nonce: number; topic: string; elapsedMinutes: number } | null;
  hanseiPromptSignal?: { nonce: number; topic: string } | null;
  onStartModeStudy: (payload: StartStudyModePayload) => void;
  onStartModeBreak?: (plannedMinutes: number, gamePhase?: 'short_break' | 'long_break') => void;
}

function PartialCircleDot({
  ratio,
  isPearl,
  isActive,
  size = 14,
  title,
}: {
  ratio: number;
  isPearl: boolean;
  isActive?: boolean;
  size?: number;
  title?: string;
}) {
  const clamped = Math.max(0.04, Math.min(0.99, ratio));
  const r = 3.5;
  const c = 2 * Math.PI * r;
  const dashOffset = c * (1 - clamped);
  const fillColor = isPearl ? '#be123c' : '#34d399';
  const ringColor = isPearl ? '#be123c' : '#6ee7b7';
  const trackBg = isPearl ? '#ffffff' : '#09090b';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      role="img"
      aria-label={title || `${Math.round(clamped * 100)}% complete`}
      className={`shrink-0 ${isActive ? 'animate-pulse' : ''}`}
    >
      {title && <title>{title}</title>}
      <circle cx="8" cy="8" r="7" fill={trackBg} stroke={ringColor} strokeWidth="1.25" />
      <circle
        cx="8"
        cy="8"
        r={r}
        fill="none"
        stroke={fillColor}
        strokeWidth="7"
        strokeDasharray={c}
        strokeDashoffset={dashOffset}
        transform="rotate(-90 8 8)"
      />
    </svg>
  );
}

function formatMinsCompact(mins: number): string {
  const safe = Math.max(0, Math.round(mins));
  if (safe < 60) return `${safe}m`;
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function formatSecMMSS(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const StudyModePanel: React.FC<StudyModePanelProps> = ({
  gameState,
  onUpdateGameState,
  liveStudyMinutes,
  selectedDate,
  isStudyActive,
  activeStudyDurationSeconds = 0,
  activeReviewTopicId,
  isPearlTheme = false,
  isAmoledTheme = false,
  pomodoroFocusMinutes,
  onChangePomodoroFocusMinutes,
  recallPromptSignal,
  hanseiPromptSignal,
  onStartModeStudy,
}) => {
  const todayYmd = selectedDate || formatLocalYMD(new Date());
  const mode = gameState.activeMode;

  // --- Active Recall Local UI ---
  const [showRecallDrawer, setShowRecallDrawer] = useState(false);
  const [recallTopic, setRecallTopic] = useState('General Study');
  const [recallElapsedMins, setRecallElapsedMins] = useState(25);
  const [recallSummary, setRecallSummary] = useState('');
  const [recallConfidence, setRecallConfidence] = useState<'solid' | 'partial' | 'needs_review'>('partial');

  useEffect(() => {
    if (!recallPromptSignal) return;
    setRecallTopic(recallPromptSignal.topic || 'General Study');
    setRecallElapsedMins(Math.max(1, recallPromptSignal.elapsedMinutes || 1));
    setRecallSummary('');
    setShowRecallDrawer(true);
  }, [recallPromptSignal]);

  // --- Spaced Repetition Local UI ---
  const [showAddTopic, setShowAddTopic] = useState(false);
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [newTopicSubject, setNewTopicSubject] = useState('');
  const [newTopicMins, setNewTopicMins] = useState<number>(
    gameState.spacedRepetition.defaultSessionMinutes
  );
  const [newTopicIntervals, setNewTopicIntervals] = useState<string>(
    gameState.spacedRepetition.defaultIntervalsDays.join(', ')
  );
  const [rescheduleTargetId, setRescheduleTargetId] = useState<string | null>(null);

  // --- Pomodoro Local UI ---
  const pomProfile = resolveActivePomodoroProfile(gameState.pomodoro);
  const [internalPomMinutes, setInternalPomMinutes] = useState<number>(pomProfile.focusMinutes);
  const effectivePomMinutes = pomodoroFocusMinutes ?? internalPomMinutes;

  useEffect(() => {
    setInternalPomMinutes(pomProfile.focusMinutes);
  }, [gameState.pomodoro.preset, pomProfile.focusMinutes]);

  const setPomMinutes = (mins: number) => {
    setInternalPomMinutes(mins);
    onChangePomodoroFocusMinutes?.(mins);
  };

  // --- Hansei Reflection Timer & Composer ---
  const defaultReflectionSecs = gameState.hansei.reflectionTimerMinutes * 60;
  const [reflectionRemainingSecs, setReflectionRemainingSecs] = useState<number>(defaultReflectionSecs);
  const [reflectionRunning, setReflectionRunning] = useState(false);
  const [showHanseiComposer, setShowHanseiComposer] = useState(false);
  const [editingHanseiId, setEditingHanseiId] = useState<string | undefined>(undefined);
  const [hanseiTopic, setHanseiTopic] = useState('');
  const [hanseiLearned, setHanseiLearned] = useState('');
  const [hanseiDifficulty, setHanseiDifficulty] = useState('');
  const [hanseiNextTry, setHanseiNextTry] = useState('');

  useEffect(() => {
    if (!reflectionRunning) {
      setReflectionRemainingSecs(gameState.hansei.reflectionTimerMinutes * 60);
    }
  }, [gameState.hansei.reflectionTimerMinutes, reflectionRunning]);

  useEffect(() => {
    if (!reflectionRunning) return;
    const id = window.setInterval(() => {
      setReflectionRemainingSecs((prev) => {
        if (prev <= 1) {
          setReflectionRunning(false);
          playEarnedChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [reflectionRunning]);

  useEffect(() => {
    if (!hanseiPromptSignal) return;
    setEditingHanseiId(undefined);
    setHanseiTopic(hanseiPromptSignal.topic || '');
    setHanseiLearned('');
    setHanseiDifficulty('');
    setHanseiNextTry('');
    setShowHanseiComposer(true);
  }, [hanseiPromptSignal]);

  if (mode === 'bank') {
    return null;
  }

  // Pearl-safe explicit surface/ink/button styles (avoids --color-white: #1f0e19 inversion)
  const inkPrimary = isPearlTheme ? 'text-[#1f0e19]' : 'text-zinc-100';
  const inkMuted = isPearlTheme ? 'text-[#523346]' : 'text-zinc-400';
  const hairlineBorder = isPearlTheme
    ? 'border-[#e4cbd8]'
    : isAmoledTheme
    ? 'border-white/15'
    : 'border-zinc-800/80';

  const subtleWellClass = isPearlTheme
    ? 'rounded-xl bg-[#faf3f6] border border-[#e2c6d4] p-3'
    : isAmoledTheme
    ? 'rounded-xl bg-black border border-white/20 p-3'
    : 'rounded-xl bg-zinc-950/65 border border-zinc-800/80 p-3';

  const chipIdleClass = isPearlTheme
    ? 'bg-[#ffffff] border-[#cfaec0] text-[#1f0e19] hover:border-[#be123c] hover:text-[#9f1239]'
    : isAmoledTheme
    ? 'bg-black border-white/25 text-zinc-200 hover:border-white hover:text-white'
    : 'bg-zinc-900/80 border-zinc-700/80 text-zinc-300 hover:text-white hover:border-zinc-500';

  const chipActiveEmerald = isPearlTheme
    ? 'bg-[#047857] border-[#047857] text-[#ffffff] font-semibold'
    : 'bg-emerald-500/20 border-emerald-400/75 text-emerald-200 font-semibold';

  const chipActiveRose = isPearlTheme
    ? 'bg-[#be123c] border-[#be123c] text-[#ffffff] font-semibold'
    : 'bg-emerald-400 border-emerald-400 text-zinc-950 font-bold';

  const chipActiveCyan = isPearlTheme
    ? 'bg-[#0e7490] border-[#0e7490] text-[#ffffff] font-semibold'
    : 'bg-cyan-500/20 border-cyan-400/75 text-cyan-200 font-semibold';

  const chipActiveAmber = isPearlTheme
    ? 'bg-[#b45309] border-[#b45309] text-[#ffffff] font-semibold'
    : 'bg-amber-500/20 border-amber-400/75 text-amber-200 font-semibold';

  const inputClass = isPearlTheme
    ? 'px-2.5 py-1.5 text-xs bg-[#ffffff] border border-[#cfaec0] rounded-lg text-[#1f0e19] placeholder:text-[#7c5c6e] focus:outline-none focus:border-[#be123c]'
    : 'px-2.5 py-1.5 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400';

  const primaryCtaEmerald = isPearlTheme
    ? 'bg-[#047857] hover:bg-[#065f46] text-[#ffffff]'
    : 'bg-emerald-400 hover:bg-emerald-300 text-zinc-950';

  // ============================================================================
  // 1. ACTIVE RECALL — 3-Stage Retrieval Loop Studio (Teal / Cyan Accent)
  // ============================================================================
  if (mode === 'active_recall') {
    const ar = gameState.activeRecall;

    const handleSaveRecallCheck = (e: React.FormEvent) => {
      e.preventDefault();
      playEarnedChime();
      onUpdateGameState((prev) =>
        recordActiveRecallCheck(prev, {
          date: todayYmd,
          topic: recallTopic.trim() || 'General Study',
          elapsedMinutes: recallElapsedMins,
          recallSummary: recallSummary.trim() || 'Completed retrieval check.',
          confidence: recallConfidence,
          notesHidden: ar.hideNotesConfirmed,
        })
      );
      setRecallSummary('');
      setShowRecallDrawer(false);
    };

    const step1Active = isStudyActive && !ar.hideNotesConfirmed;
    const step2Active = ar.hideNotesConfirmed && !showRecallDrawer;
    const step3Active = showRecallDrawer;

    return (
      <div className="space-y-3">
        {/* 3-Step Retrieval Rhythm Bar (clean hairline, zero boxes) */}
        <div className={`flex items-center justify-between gap-1 pb-2.5 border-b ${hairlineBorder} text-[11px] font-mono`}>
          <span
            className={`px-2 py-0.5 rounded-md transition-colors ${
              step1Active
                ? isPearlTheme
                  ? 'bg-[#ecfeff] text-[#0e7490] font-bold'
                  : 'bg-cyan-500/15 text-cyan-300 font-bold'
                : inkPrimary
            }`}
          >
            1. Study
          </span>
          <ArrowRight className={`w-3 h-3 shrink-0 ${inkMuted}`} />
          <span
            className={`px-2 py-0.5 rounded-md transition-colors ${
              step2Active
                ? isPearlTheme
                  ? 'bg-[#ecfdf5] text-[#065f46] font-bold'
                  : 'bg-emerald-500/20 text-emerald-300 font-bold'
                : inkPrimary
            }`}
          >
            2. Hide Notes
          </span>
          <ArrowRight className={`w-3 h-3 shrink-0 ${inkMuted}`} />
          <button
            type="button"
            onClick={() => {
              playDeskClick();
              setShowRecallDrawer((v) => !v);
            }}
            className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
              step3Active
                ? isPearlTheme
                  ? 'bg-[#0e7490] text-[#ffffff] font-bold'
                  : 'bg-cyan-400 text-zinc-950 font-bold'
                : isPearlTheme
                ? 'bg-[#faf3f6] text-[#0e7490] hover:bg-[#ecfeff] font-semibold'
                : 'bg-zinc-900 text-cyan-300 hover:bg-cyan-500/15 font-semibold'
            }`}
          >
            3. Self-Check
          </button>
        </div>

        {/* Notes Concealment Toggle Row */}
        <div
          className={`flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl border transition-colors ${
            ar.hideNotesConfirmed
              ? isPearlTheme
                ? 'bg-[#ecfdf5] border-[#6ee7b7]'
                : 'bg-emerald-500/12 border-emerald-400/50'
              : isPearlTheme
              ? 'bg-[#faf3f6] border-[#dec3d1]'
              : 'bg-zinc-900/60 border-zinc-800'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {ar.hideNotesConfirmed ? (
              <EyeOff className={`w-4 h-4 shrink-0 ${isPearlTheme ? 'text-[#047857]' : 'text-emerald-300'}`} />
            ) : (
              <Eye className={`w-4 h-4 shrink-0 ${isPearlTheme ? 'text-[#b45309]' : 'text-amber-300'}`} />
            )}
            <div className="min-w-0">
              <div className={`text-xs font-semibold truncate ${inkPrimary}`}>
                {ar.hideNotesConfirmed ? 'Notes Hidden — Recall Mode' : 'Hide Notes Before Testing'}
              </div>
              <div className={`text-[10.5px] font-sans truncate ${inkMuted}`}>
                {ar.hideNotesConfirmed
                  ? 'Ready to explain what you remember'
                  : 'Flip closed when you begin self-testing'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playDeskClick();
              onUpdateGameState((prev) => ({
                ...prev,
                activeRecall: {
                  ...prev.activeRecall,
                  hideNotesConfirmed: !prev.activeRecall.hideNotesConfirmed,
                },
              }));
            }}
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono cursor-pointer shrink-0 transition-colors ${
              ar.hideNotesConfirmed ? chipActiveEmerald : chipIdleClass
            }`}
          >
            {ar.hideNotesConfirmed ? 'Hidden ✓' : 'Hide Notes'}
          </button>
        </div>

        {/* Clean Duration Selectors (single tidy 2-column grid) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <span className={`text-[10.5px] font-mono uppercase tracking-wider block ${inkMuted}`}>
              Focus (25–50m)
            </span>
            <div className="grid grid-cols-4 gap-1.5">
              {[25, 35, 45, 50].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    onUpdateGameState((prev) => ({
                      ...prev,
                      activeRecall: { ...prev.activeRecall, focusMinutes: mins },
                    }));
                  }}
                  className={`py-1.5 rounded-lg border text-[11px] font-mono tabular-nums text-center cursor-pointer transition-colors ${
                    ar.focusMinutes === mins ? chipActiveCyan : chipIdleClass
                  }`}
                >
                  {mins}m
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className={`text-[10.5px] font-mono uppercase tracking-wider block ${inkMuted}`}>
              Break (5–10m)
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {[5, 8, 10].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    onUpdateGameState((prev) => ({
                      ...prev,
                      activeRecall: { ...prev.activeRecall, breakMinutes: mins },
                    }));
                  }}
                  className={`py-1.5 rounded-lg border text-[11px] font-mono tabular-nums text-center cursor-pointer transition-colors ${
                    ar.breakMinutes === mins ? chipActiveEmerald : chipIdleClass
                  }`}
                >
                  {mins}m
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Active Recall Block Remainder Bar (when stopped early or running) */}
        {(() => {
          const arPartialToday =
            ar.partialFocusDate === todayYmd ? ar.partialFocusSeconds || 0 : 0;
          const arRem = computeBlockRemainder(
            ar.focusMinutes,
            arPartialToday,
            isStudyActive ? activeStudyDurationSeconds : 0
          );
          if (!arRem.hasPartial && !isStudyActive) return null;
          const pct = Math.round(arRem.progressRatio * 100);
          return (
            <div
              className={`px-3 py-2 rounded-xl border space-y-1.5 ${
                isPearlTheme
                  ? 'bg-[#ecfeff] border-[#a5f3fc]'
                  : 'bg-cyan-500/10 border-cyan-400/35'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                <div className="flex items-center gap-1.5">
                  <PartialCircleDot
                    ratio={arRem.progressRatio}
                    isPearl={isPearlTheme}
                    isActive={isStudyActive}
                    size={13}
                  />
                  <span className={`font-semibold ${inkPrimary}`}>
                    {formatRemainingFocusLabel(arRem.liveElapsedSeconds)} / {ar.focusMinutes}m block
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={isPearlTheme ? 'text-[#0e7490] font-semibold' : 'text-cyan-300 font-semibold'}>
                    {arRem.liveRemainingSeconds > 0
                      ? `${formatRemainingFocusLabel(arRem.liveRemainingSeconds)} left`
                      : 'Block ready'}
                  </span>
                  {arRem.hasPartial && !isStudyActive && (
                    <button
                      type="button"
                      onClick={() => {
                        playDeskClick();
                        onUpdateGameState((prev) => resetStudyBlockPartial(prev, 'active_recall'));
                      }}
                      title="Reset partial block back to full duration"
                      className={`p-0.5 rounded hover:opacity-80 cursor-pointer ${inkMuted}`}
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
              <div
                className={`w-full h-1.5 rounded-full overflow-hidden ${
                  isPearlTheme ? 'bg-[#cffafe]' : 'bg-zinc-900'
                }`}
              >
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isPearlTheme ? 'bg-[#0e7490]' : 'bg-cyan-400'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })()}

        {/* Compact Self-Check Trigger / Drawer */}
        <div className="flex items-center justify-between gap-2">
          <div className={`flex items-center gap-1.5 text-[11px] font-sans ${inkMuted}`}>
            <BookCheck className={`w-3.5 h-3.5 shrink-0 ${isPearlTheme ? 'text-[#0e7490]' : 'text-cyan-400'}`} />
            <span>
              {ar.recentChecks.length > 0
                ? `${ar.recentChecks.length} self-checks saved`
                : 'Self-test after each block'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              playDeskClick();
              setShowRecallDrawer((v) => !v);
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-mono cursor-pointer transition-colors ${
              showRecallDrawer ? chipActiveCyan : chipIdleClass
            }`}
          >
            <Edit3 className="w-3 h-3" />
            <span>{showRecallDrawer ? 'Close Self-Check' : 'Open Self-Check'}</span>
          </button>
        </div>

        {showRecallDrawer && (
          <form onSubmit={handleSaveRecallCheck} className={`${subtleWellClass} space-y-2.5`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className={`text-xs font-bold ${isPearlTheme ? 'text-[#0e7490]' : 'text-cyan-200'}`}>
                  What can you explain without looking?
                </p>
                <p className={`text-[11px] font-sans mt-0.5 ${inkMuted}`}>
                  Self-check only — this app does not grade or automatically verify learning.
                </p>
              </div>
              <span className={`text-[10px] font-mono shrink-0 ${inkMuted}`}>
                {recallElapsedMins}m block
              </span>
            </div>
            <input
              type="text"
              value={recallTopic}
              onChange={(e) => setRecallTopic(e.target.value)}
              placeholder="Topic recalled..."
              className={`w-full ${inputClass}`}
            />
            <textarea
              rows={2}
              value={recallSummary}
              onChange={(e) => setRecallSummary(e.target.value)}
              placeholder="Write key concepts, steps, or gaps you recalled with notes closed..."
              className={`w-full resize-none ${inputClass}`}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {(['solid', 'partial', 'needs_review'] as const).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setRecallConfidence(level)}
                    className={`px-2 py-1 rounded-md text-[10.5px] font-mono border cursor-pointer ${
                      recallConfidence === level ? chipActiveCyan : chipIdleClass
                    }`}
                  >
                    {level === 'solid' ? 'Solid' : level === 'partial' ? 'Partial' : 'Needs Review'}
                  </button>
                ))}
              </div>
              <button
                type="submit"
                className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${primaryCtaEmerald}`}
              >
                <Check className="w-3.5 h-3.5" />
                <span>Save Check</span>
              </button>
            </div>
          </form>
        )}

        {ar.recentChecks.length > 0 && (
          <div className={`pt-2 border-t ${hairlineBorder} space-y-1.5`}>
            <span className={`text-[10px] font-mono uppercase tracking-wider block ${inkMuted}`}>
              Recent Self-Checks
            </span>
            <div className="space-y-1 max-h-24 overflow-y-auto pr-0.5">
              {ar.recentChecks.slice(0, 3).map((chk) => (
                <div
                  key={chk.id}
                  className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border text-[11px] ${
                    isPearlTheme
                      ? 'bg-[#faf3f6] border-[#e6d1dc]'
                      : 'bg-zinc-900/50 border-zinc-800/80'
                  }`}
                >
                  <div className="min-w-0 truncate">
                    <span className={`font-semibold ${inkPrimary}`}>{chk.topic}</span>
                    <span className={`ml-1.5 ${inkMuted}`}>— {chk.recallSummary}</span>
                  </div>
                  <span
                    className={`font-mono text-[10px] px-1.5 py-0.5 rounded shrink-0 ${
                      isPearlTheme
                        ? 'bg-[#ecfdf5] text-[#065f46] border border-[#a7f3d0]'
                        : 'bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    {chk.confidence === 'solid'
                      ? 'Solid'
                      : chk.confidence === 'partial'
                      ? 'Partial'
                      : 'Review'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // 2. SPACED REPETITION — Cue Deck Queue (Indigo / Violet Accent)
  // ============================================================================
  if (mode === 'spaced_repetition') {
    const sr = gameState.spacedRepetition;
    const { dueToday, upcoming } = getSpacedTopicBuckets(sr.topics, todayYmd);

    const handleCreateTopic = (e: React.FormEvent) => {
      e.preventDefault();
      if (!newTopicTitle.trim()) return;
      playEarnedChime();
      const parsedIntervals = parseIntervalsInput(newTopicIntervals, sr.defaultIntervalsDays);
      onUpdateGameState((prev) =>
        addSpacedTopic(prev, {
          title: newTopicTitle.trim(),
          subject: newTopicSubject.trim() || 'General',
          sessionMinutes: newTopicMins,
          intervalsDays: parsedIntervals,
          todayYmd,
        })
      );
      setNewTopicTitle('');
      setNewTopicSubject('');
      setShowAddTopic(false);
    };

    const renderTopicRow = (t: (typeof sr.topics)[number], isDue: boolean) => {
      const currentInterval = t.intervalsDays[t.intervalIndex] ?? t.intervalsDays[0] ?? 1;
      const isThisTopicActive = isStudyActive && activeReviewTopicId === t.id;
      const topicPartialToday =
        t.partialReviewDate === todayYmd ? t.partialReviewSeconds || 0 : 0;
      const topicRem = computeBlockRemainder(
        t.sessionMinutes,
        topicPartialToday,
        isThisTopicActive ? activeStudyDurationSeconds : 0
      );
      return (
        <div
          key={t.id}
          className={`py-2.5 first:pt-1 last:pb-1 space-y-2 border-b last:border-b-0 ${hairlineBorder}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                {topicRem.hasPartial || isThisTopicActive ? (
                  <PartialCircleDot
                    ratio={topicRem.progressRatio}
                    isPearl={isPearlTheme}
                    isActive={isThisTopicActive}
                    size={12}
                    title={`${formatRemainingFocusLabel(topicRem.liveRemainingSeconds)} left of ${t.sessionMinutes}m`}
                  />
                ) : (
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      isDue
                        ? isPearlTheme
                          ? 'bg-[#d97706]'
                          : 'bg-amber-400'
                        : isPearlTheme
                        ? 'bg-[#4338ca]'
                        : 'bg-indigo-400'
                    }`}
                  />
                )}
                <span className={`text-xs font-semibold truncate ${inkPrimary}`}>{t.title}</span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                    isPearlTheme
                      ? 'bg-[#f4e8ef] text-[#3a1f30]'
                      : 'bg-zinc-800 text-zinc-300'
                  }`}
                >
                  {t.subject}
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono border ${
                    isDue
                      ? isPearlTheme
                        ? 'bg-[#fffbeb] border-[#fcd34d] text-[#92400e] font-semibold'
                        : 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                      : isPearlTheme
                      ? 'bg-[#eef2ff] border-[#c7d2fe] text-[#3730a3]'
                      : 'bg-indigo-500/15 border-indigo-400/35 text-indigo-300'
                  }`}
                >
                  {currentInterval}d
                </span>
              </div>
              <div className={`text-[10.5px] font-mono mt-0.5 pl-3.5 flex flex-wrap items-center gap-1.5 ${inkMuted}`}>
                <span>
                  {isDue ? (
                    <span className={isPearlTheme ? 'text-[#b45309] font-semibold' : 'text-amber-300'}>
                      Due {t.nextReviewDate === todayYmd ? 'Today' : t.nextReviewDate}
                    </span>
                  ) : (
                    <span>Next: {t.nextReviewDate}</span>
                  )}{' '}
                  · {t.sessionMinutes}m · {t.completedReviews} done
                </span>
                {(topicRem.hasPartial || isThisTopicActive) && (
                  <span className={isPearlTheme ? 'text-[#4338ca] font-semibold' : 'text-indigo-300 font-semibold'}>
                    · {formatRemainingFocusLabel(topicRem.liveRemainingSeconds)} left
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onUpdateGameState((prev) => removeSpacedTopic(prev, t.id));
              }}
              className={`p-1 rounded cursor-pointer shrink-0 transition-colors ${
                isPearlTheme
                  ? 'text-[#7c5c6e] hover:text-[#be123c]'
                  : 'text-zinc-500 hover:text-rose-400'
              }`}
              aria-label={`Delete ${t.title}`}
              title="Remove topic"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pl-3.5">
            {!isStudyActive && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    onStartModeStudy({
                      topic: `${t.subject}: ${t.title}`,
                      plannedDurationMinutes: Math.max(1, Math.ceil(topicRem.remainingSeconds / 60)),
                      plannedDurationSeconds: topicRem.remainingSeconds,
                      blockTargetMinutes: t.sessionMinutes,
                      gameMode: 'spaced_repetition',
                      gamePhase: 'focus',
                      reviewTopicId: t.id,
                    });
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${primaryCtaEmerald}`}
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>
                    {topicRem.hasPartial
                      ? `Resume ${formatRemainingFocusLabel(topicRem.remainingSeconds)}`
                      : `Start ${t.sessionMinutes}m`}
                  </span>
                </button>
                {topicRem.hasPartial && (
                  <button
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      onUpdateGameState((prev) => resetStudyBlockPartial(prev, 'spaced_repetition', t.id));
                    }}
                    title="Reset partial progress back to full duration"
                    className={`p-1 rounded-md border cursor-pointer ${chipIdleClass}`}
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                )}
              </>
            )}
            <button
              type="button"
              onClick={() => {
                playEarnedChime();
                onUpdateGameState((prev) => completeSpacedReview(prev, t.id, todayYmd));
              }}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-mono cursor-pointer ${
                isPearlTheme
                  ? 'bg-[#ecfdf5] border-[#6ee7b7] text-[#065f46] hover:bg-[#d1fae5] font-semibold'
                  : 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/25'
              }`}
            >
              <CheckCircle2 className="w-3 h-3" />
              <span>Done</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onUpdateGameState((prev) => snoozeSpacedTopic(prev, t.id, 1, todayYmd));
              }}
              className={`px-2 py-1 rounded-md border text-[11px] font-mono cursor-pointer ${chipIdleClass}`}
            >
              Snooze +1d
            </button>
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                setRescheduleTargetId((prev) => (prev === t.id ? null : t.id));
              }}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-mono cursor-pointer ${chipIdleClass}`}
            >
              <Calendar className="w-3 h-3" />
              <span>Reschedule</span>
            </button>
          </div>

          {rescheduleTargetId === t.id && (
            <div className="flex items-center gap-2 pt-1 pl-3.5">
              <span className={`text-[10.5px] font-mono ${inkMuted}`}>Move to:</span>
              <input
                type="date"
                value={t.nextReviewDate}
                onChange={(e) => {
                  if (!e.target.value) return;
                  onUpdateGameState((prev) =>
                    rescheduleSpacedTopic(prev, t.id, e.target.value)
                  );
                  setRescheduleTargetId(null);
                }}
                className={inputClass}
              />
            </div>
          )}
        </div>
      );
    };

    return (
      <div className="space-y-3">
        {/* Queue Summary Bar */}
        <div className={`flex items-center justify-between gap-2 pb-2 border-b ${hairlineBorder}`}>
          <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
            <div className="flex items-center gap-1.5">
              <Layers className={`w-3.5 h-3.5 shrink-0 ${isPearlTheme ? 'text-[#4338ca]' : 'text-indigo-400'}`} />
              <span className={`font-bold ${inkPrimary}`}>{dueToday.length}</span>
              <span className={inkMuted}>due today</span>
            </div>
            <span className={inkMuted}>·</span>
            <div className="flex items-center gap-1">
              <span className={`font-semibold ${inkPrimary}`}>{upcoming.length}</span>
              <span className={inkMuted}>scheduled</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playDeskClick();
              setShowAddTopic((v) => !v);
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
              showAddTopic
                ? chipActiveEmerald
                : isPearlTheme
                ? 'bg-[#eef2ff] border-[#a5b4fc] text-[#3730a3] hover:bg-[#e0e7ff]'
                : 'bg-indigo-500/15 border-indigo-400/50 text-indigo-200 hover:bg-indigo-500/25'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showAddTopic ? 'Close' : 'Add Topic'}</span>
          </button>
        </div>

        {showAddTopic && (
          <form onSubmit={handleCreateTopic} className={`${subtleWellClass} space-y-2.5`}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={newTopicTitle}
                onChange={(e) => setNewTopicTitle(e.target.value)}
                placeholder="Topic name (e.g. Graph Traversal)"
                className={inputClass}
                required
              />
              <input
                type="text"
                value={newTopicSubject}
                onChange={(e) => setNewTopicSubject(e.target.value)}
                placeholder="Subject (e.g. Algorithms)"
                className={inputClass}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <span className={`text-[10px] font-mono block mb-1 ${inkMuted}`}>
                  Review block (20–40m)
                </span>
                <div className="grid grid-cols-4 gap-1">
                  {[20, 25, 30, 40].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setNewTopicMins(mins)}
                      className={`py-1 rounded border text-[11px] font-mono cursor-pointer ${
                        newTopicMins === mins ? chipActiveEmerald : chipIdleClass
                      }`}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className={`text-[10px] font-mono block mb-1 ${inkMuted}`}>
                  Intervals (days)
                </label>
                <input
                  type="text"
                  value={newTopicIntervals}
                  onChange={(e) => setNewTopicIntervals(e.target.value)}
                  placeholder="1, 3, 7, 14"
                  className={`w-full font-mono ${inputClass}`}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => setShowAddTopic(false)}
                className={`px-2.5 py-1 text-[11px] cursor-pointer ${inkMuted}`}
              >
                Cancel
              </button>
              <button
                type="submit"
                className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${primaryCtaEmerald}`}
              >
                Save Topic
              </button>
            </div>
          </form>
        )}

        {sr.topics.length === 0 ? (
          <div className={`${subtleWellClass} flex items-center justify-between gap-3`}>
            <p className={`text-xs font-sans leading-relaxed ${inkMuted}`}>
              Add study topics to auto-schedule 1, 3, and 7-day review cues across restarts.
            </p>
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                setShowAddTopic(true);
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer shrink-0 ${primaryCtaEmerald}`}
            >
              + Topic
            </button>
          </div>
        ) : (
          <div className="max-h-56 overflow-y-auto pr-0.5">
            {dueToday.map((t) => renderTopicRow(t, true))}
            {upcoming.slice(0, 4).map((t) => renderTopicRow(t, false))}
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // 3. POMODORO (+ EXAM ROUTINE PRESET) — Interval Cadence Bar
  // ============================================================================
  if (mode === 'pomodoro') {
    const pom = gameState.pomodoro;
    const cycleThreshold = Math.max(1, pomProfile.cyclesBeforeLongBreak);
    const cyclePos = pom.completedCyclesToday % cycleThreshold;
    const activeCycleDots =
      pom.nextPhase === 'long_break' && pom.completedCyclesToday > 0
        ? cycleThreshold
        : cyclePos;
    const pomPartialToday =
      pom.cycleDate === todayYmd ? Math.max(0, pom.partialFocusSeconds || 0) : 0;
    const pomRem = computeBlockRemainder(
      effectivePomMinutes,
      pomPartialToday,
      isStudyActive ? activeStudyDurationSeconds : 0
    );
    const showLiveOrPartialDot = pomRem.hasPartial || isStudyActive;

    const switchPreset = (preset: PomodoroPresetId) => {
      playDeskClick();
      onUpdateGameState((prev) => ({
        ...prev,
        pomodoro: {
          ...prev.pomodoro,
          preset,
        },
      }));
    };

    const durationChoices = Array.from(
      new Set([15, 25, 35, 50, 60, pomProfile.focusMinutes])
    ).sort((a, b) => a - b);

    return (
      <div className="space-y-3">
        {/* 3-Preset Pace Switcher (Easy · Difficult · Super Hard) */}
        <div
          className={`grid grid-cols-3 gap-1.5 p-1 rounded-xl border ${
            isPearlTheme
              ? 'bg-[#faf3f6] border-[#dec3d1]'
              : isAmoledTheme
              ? 'bg-black border-white/20'
              : 'bg-zinc-950/75 border-zinc-800'
          }`}
        >
          <button
            type="button"
            onClick={() => switchPreset('classic')}
            className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors truncate ${
              pom.preset === 'classic'
                ? chipActiveRose
                : isPearlTheme
                ? 'text-[#3a1f30] hover:bg-[#ffffff]'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            Classic ({pom.classic.focusMinutes}/{pom.classic.shortBreakMinutes})
          </button>
          <button
            type="button"
            onClick={() => switchPreset('study_sprint')}
            className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors truncate ${
              pom.preset === 'study_sprint'
                ? chipActiveRose
                : isPearlTheme
                ? 'text-[#3a1f30] hover:bg-[#ffffff]'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            Sprint ({pom.studySprint.focusMinutes}/{pom.studySprint.shortBreakMinutes})
          </button>
          <button
            type="button"
            onClick={() => switchPreset('exam_routine')}
            className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors truncate ${
              pom.preset === 'exam_routine'
                ? chipActiveRose
                : isPearlTheme
                ? 'text-[#3a1f30] hover:bg-[#ffffff]'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            Exam ({pom.examRoutine.focusMinutes}/{pom.examRoutine.shortBreakMinutes})
          </button>
        </div>

        {/* Cycle Progress Cadence Visualizer (fills smoothly on partial save & live focus) */}
        <div className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border ${hairlineBorder} ${isPearlTheme ? 'bg-[#faf3f6]' : 'bg-zinc-900/45'}`}>
          <div className="flex items-center gap-1.5">
            {Array.from({ length: cycleThreshold }).map((_, idx) => {
              const filled = idx < activeCycleDots;
              const isCurrentPartialDot =
                !filled &&
                idx === activeCycleDots &&
                showLiveOrPartialDot &&
                pomRem.progressRatio > 0;
              return (
                <React.Fragment key={idx}>
                  {isCurrentPartialDot ? (
                    <PartialCircleDot
                      ratio={pomRem.progressRatio}
                      isPearl={isPearlTheme}
                      isActive={isStudyActive}
                      size={14}
                      title={
                        pomRem.liveRemainingSeconds > 0
                          ? `${formatRemainingFocusLabel(pomRem.liveElapsedSeconds)} / ${effectivePomMinutes}m · ${formatRemainingFocusLabel(pomRem.liveRemainingSeconds)} left`
                          : `${effectivePomMinutes}m round ready`
                      }
                    />
                  ) : (
                    <span
                      className={`w-3.5 h-3.5 rounded-full border transition-all ${
                        filled
                          ? isPearlTheme
                            ? 'bg-[#be123c] border-[#9f1239]'
                            : 'bg-emerald-400 border-emerald-300 shadow-[0_0_8px_rgba(52,211,153,0.65)]'
                          : isPearlTheme
                          ? 'bg-[#ffffff] border-[#cfaec0]'
                          : 'bg-zinc-950 border-zinc-700'
                      }`}
                    />
                  )}
                  {idx < cycleThreshold - 1 && (
                    <span
                      className={`w-2.5 h-0.5 rounded-full ${
                        idx < activeCycleDots - 1
                          ? isPearlTheme
                            ? 'bg-[#be123c]'
                            : 'bg-emerald-400/70'
                          : isPearlTheme
                          ? 'bg-[#dec3d1]'
                          : 'bg-zinc-800'
                      }`}
                    />
                  )}
                </React.Fragment>
              );
            })}
          </div>
          <div className="flex items-center gap-1.5 text-right font-mono tabular-nums ml-auto">
            <span className={`text-[11px] font-semibold ${inkPrimary}`}>
              {pom.completedCyclesToday}/{cycleThreshold} rounds
            </span>
            {pomRem.hasPartial && (
              <span
                className={`text-[10.5px] font-semibold px-1.5 py-0.5 rounded ${
                  isPearlTheme
                    ? 'bg-[#fff1f2] text-[#be123c]'
                    : 'bg-emerald-500/15 text-emerald-300'
                }`}
              >
                {formatRemainingFocusLabel(pomRem.liveRemainingSeconds)} left
              </span>
            )}
            <span className={`text-[10.5px] ${inkMuted}`}>
              · {pomProfile.difficultyLabel} · {pom.nextPhase === 'long_break' ? `${pomProfile.longBreakMinutes}m long break` : `${pomProfile.shortBreakMinutes}m break`}
            </span>
            {pomRem.hasPartial && !isStudyActive && (
              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  onUpdateGameState((prev) => resetStudyBlockPartial(prev, 'pomodoro'));
                }}
                title="Reset current partial round back to full duration"
                aria-label="Reset current partial round"
                className={`p-0.5 rounded cursor-pointer hover:opacity-80 ${inkMuted}`}
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Flexible Focus Length Selector */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[10.5px] font-mono">
            <span className={inkMuted}>Focus duration (editable anytime)</span>
            <span className={`font-semibold ${inkPrimary}`}>
              {pomRem.hasPartial
                ? `${formatRemainingFocusLabel(pomRem.remainingSeconds)} left of ${effectivePomMinutes}m`
                : `${effectivePomMinutes}m selected`}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {durationChoices.map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => {
                  playDeskClick();
                  setPomMinutes(mins);
                }}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono tabular-nums cursor-pointer transition-colors ${
                  effectivePomMinutes === mins ? chipActiveEmerald : chipIdleClass
                }`}
              >
                {mins}m
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // 4. KAIZEN — Gradual Target Staircase (Amber / Emerald Milestone)
  // ============================================================================
  if (mode === 'kaizen') {
    const kz = gameState.kaizen;
    const pct = Math.min(100, Math.round((liveStudyMinutes / Math.max(1, kz.dailyTargetMinutes)) * 100));

    return (
      <div className="space-y-3">
        {/* Pending Step-Up Prompt (explicit user confirmation required) */}
        {kz.pendingIncrease && (
          <div
            className={`p-3 rounded-xl border space-y-2 ${
              isPearlTheme
                ? 'bg-[#fffbeb] border-[#f59e0b]'
                : 'bg-amber-500/15 border-amber-400/55'
            }`}
          >
            <div className="flex items-start gap-2">
              <Sparkles className={`w-4 h-4 shrink-0 mt-0.5 ${isPearlTheme ? 'text-[#b45309]' : 'text-amber-300'}`} />
              <div className="text-xs">
                <div className={`font-bold ${inkPrimary}`}>
                  Milestone hit — step up target to {formatMinsCompact(kz.pendingIncrease.toMinutes)}?
                </div>
                <p className={`text-[11px] mt-0.5 ${inkMuted}`}>
                  Current: {formatMinsCompact(kz.pendingIncrease.fromMinutes)} → Proposed: +
                  {kz.pendingIncrease.toMinutes - kz.pendingIncrease.fromMinutes}m. Nothing changes unless confirmed.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  playEarnedChime();
                  onUpdateGameState((prev) => confirmKaizenIncrease(prev));
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${primaryCtaEmerald}`}
              >
                Confirm +{kz.pendingIncrease.toMinutes - kz.pendingIncrease.fromMinutes}m
              </button>
              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  onUpdateGameState((prev) => dismissKaizenIncrease(prev));
                }}
                className={`px-2.5 py-1 rounded-lg border text-xs cursor-pointer ${chipIdleClass}`}
              >
                Keep {formatMinsCompact(kz.pendingIncrease.fromMinutes)}
              </button>
              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  onUpdateGameState((prev) => toggleKaizenPacePaused(prev));
                }}
                className={`px-2.5 py-1 rounded-lg border text-xs cursor-pointer ${chipActiveAmber}`}
              >
                Pause Pace
              </button>
            </div>
          </div>
        )}

        {/* Kaizen Milestone Metric & Bar */}
        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <TrendingUp className={`w-4 h-4 shrink-0 ${isPearlTheme ? 'text-[#047857]' : 'text-emerald-400'}`} />
              <div>
                <span className={`text-[10px] font-mono uppercase tracking-wider block ${inkMuted}`}>
                  Kaizen Daily Milestone
                </span>
                <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
                  <span className={`text-xl font-bold ${inkPrimary}`}>
                    {formatMinsCompact(liveStudyMinutes)}
                  </span>
                  <span className={`text-xs ${inkMuted}`}>
                    / {formatMinsCompact(kz.dailyTargetMinutes)}
                  </span>
                </div>
              </div>
            </div>
            <span
              className={`px-2 py-0.5 rounded-md border text-[10.5px] font-mono shrink-0 ${
                kz.isPacePaused ? chipActiveAmber : chipActiveEmerald
              }`}
            >
              {kz.isPacePaused ? 'Pace Paused' : `+${kz.stepMinutes}m step pace`}
            </span>
          </div>

          <div
            className={`w-full h-2.5 rounded-full overflow-hidden border ${
              isPearlTheme
                ? 'bg-[#efe1e8] border-[#d8b8c8]'
                : 'bg-zinc-950 border-zinc-800'
            }`}
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isPearlTheme
                  ? 'bg-gradient-to-r from-[#047857] to-[#10b981]'
                  : 'bg-gradient-to-r from-emerald-500 to-teal-300'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* Session Length Selector + Gentle Target Adjustment */}
        {(() => {
          const kzPartialToday =
            kz.partialBlockDate === todayYmd ? kz.partialBlockSeconds || 0 : 0;
          const kzRem = computeBlockRemainder(
            kz.sessionMinutes,
            kzPartialToday,
            isStudyActive ? activeStudyDurationSeconds : 0
          );
          return (
            <div className="space-y-2">
              {kzRem.hasPartial && (
                <div
                  className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] font-mono tabular-nums ${
                    isPearlTheme
                      ? 'bg-[#fffbeb] border-[#fcd34d] text-[#92400e]'
                      : 'bg-amber-500/10 border-amber-400/35 text-amber-200'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <PartialCircleDot
                      ratio={kzRem.progressRatio}
                      isPearl={isPearlTheme}
                      isActive={isStudyActive}
                      size={12}
                    />
                    <span>
                      {formatRemainingFocusLabel(kzRem.liveElapsedSeconds)} / {kz.sessionMinutes}m block ·{' '}
                      <strong>{formatRemainingFocusLabel(kzRem.liveRemainingSeconds)} left</strong>
                    </span>
                  </div>
                  {!isStudyActive && (
                    <button
                      type="button"
                      onClick={() => {
                        playDeskClick();
                        onUpdateGameState((prev) => resetStudyBlockPartial(prev, 'kaizen'));
                      }}
                      title="Reset partial block back to full duration"
                      className="p-0.5 rounded hover:opacity-80 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className={`text-[10.5px] font-mono ${inkMuted}`}>Block:</span>
                  {[30, 45, 60].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => {
                        playDeskClick();
                        onUpdateGameState((prev) => ({
                          ...prev,
                          kaizen: { ...prev.kaizen, sessionMinutes: mins },
                        }));
                      }}
                      className={`px-2 py-1 rounded-lg border text-[11px] font-mono tabular-nums cursor-pointer ${
                        kz.sessionMinutes === mins ? chipActiveEmerald : chipIdleClass
                      }`}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      onUpdateGameState((prev) =>
                        adjustKaizenTarget(prev, prev.kaizen.dailyTargetMinutes - 10)
                      );
                    }}
                    disabled={kz.dailyTargetMinutes <= 15}
                    className={`px-2 py-1 rounded-lg border text-[11px] font-mono disabled:opacity-40 cursor-pointer ${chipIdleClass}`}
                  >
                    -10m Goal
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      onUpdateGameState((prev) => toggleKaizenPacePaused(prev));
                    }}
                    className={`px-2 py-1 rounded-lg border text-[11px] font-mono cursor-pointer ${
                      kz.isPacePaused ? chipActiveAmber : chipIdleClass
                    }`}
                  >
                    {kz.isPacePaused ? 'Resume' : 'Pause Pace'}
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      </div>
    );
  }

  // ============================================================================
  // 5. HANSEI (REFLECTION) — Calm Private Study Journal
  // ============================================================================
  const hs = gameState.hansei;
  const recentEntries = hs.entries.slice(0, 5);

  const handleSaveHansei = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hanseiLearned.trim() && !hanseiDifficulty.trim() && !hanseiNextTry.trim()) return;
    playEarnedChime();
    onUpdateGameState((prev) =>
      upsertHanseiReflection(prev, {
        ...(editingHanseiId ? { id: editingHanseiId } : {}),
        date: todayYmd,
        ...(hanseiTopic.trim() ? { sessionTopic: hanseiTopic.trim() } : {}),
        learned: hanseiLearned,
        difficulty: hanseiDifficulty,
        nextTry: hanseiNextTry,
      })
    );
    setEditingHanseiId(undefined);
    setHanseiTopic('');
    setHanseiLearned('');
    setHanseiDifficulty('');
    setHanseiNextTry('');
    setShowHanseiComposer(false);
  };

  const startEditHansei = (entry: HanseiReflection) => {
    playDeskClick();
    setEditingHanseiId(entry.id);
    setHanseiTopic(entry.sessionTopic || '');
    setHanseiLearned(entry.learned);
    setHanseiDifficulty(entry.difficulty);
    setHanseiNextTry(entry.nextTry);
    setShowHanseiComposer(true);
  };

  return (
    <div className="space-y-3">
      {/* Reflection Countdown Bar */}
      <div className={`flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b ${hairlineBorder}`}>
        <div className="flex items-center gap-2">
          <Clock className={`w-4 h-4 shrink-0 ${isPearlTheme ? 'text-[#047857]' : 'text-emerald-400'}`} />
          <div className="font-mono tabular-nums">
            <span className={`text-[10.5px] uppercase tracking-wider mr-1.5 ${inkMuted}`}>
              {hs.reflectionTimerMinutes}m Reflection
            </span>
            <span
              className={`text-sm font-bold ${
                isPearlTheme ? 'text-[#1f0e19]' : 'text-emerald-300'
              }`}
            >
              {formatSecMMSS(reflectionRemainingSecs)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              playDeskClick();
              setReflectionRunning((v) => !v);
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
              reflectionRunning ? chipActiveAmber : chipIdleClass
            }`}
          >
            {reflectionRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 fill-current" />}
            <span>{reflectionRunning ? 'Pause' : 'Start 5m'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              playDeskClick();
              setReflectionRunning(false);
              setReflectionRemainingSecs(hs.reflectionTimerMinutes * 60);
            }}
            className={`p-1.5 rounded-lg border cursor-pointer ${chipIdleClass}`}
            title="Reset reflection timer"
            aria-label="Reset reflection timer"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => {
              playDeskClick();
              setEditingHanseiId(undefined);
              setShowHanseiComposer((v) => !v);
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${primaryCtaEmerald}`}
          >
            <Plus className="w-3 h-3" />
            <span>{showHanseiComposer ? 'Close' : 'Reflect'}</span>
          </button>
        </div>
      </div>

      {/* Private Notice */}
      <div className={`flex items-center gap-1.5 text-[10.5px] font-sans ${inkMuted}`}>
        <Shield className={`w-3.5 h-3.5 shrink-0 ${isPearlTheme ? 'text-[#047857]' : 'text-emerald-400'}`} />
        <span>Reflections remain strictly private and never appear in notifications or shared summaries.</span>
      </div>

      {showHanseiComposer && (
        <form onSubmit={handleSaveHansei} className={`${subtleWellClass} space-y-2`}>
          <input
            type="text"
            value={hanseiTopic}
            onChange={(e) => setHanseiTopic(e.target.value)}
            placeholder="Session or day focus (optional)"
            className={`w-full ${inputClass}`}
          />
          <div>
            <label className={`text-[10.5px] font-mono block mb-0.5 ${isPearlTheme ? 'text-[#065f46] font-semibold' : 'text-emerald-300'}`}>
              1. What did I learn?
            </label>
            <textarea
              rows={2}
              value={hanseiLearned}
              onChange={(e) => setHanseiLearned(e.target.value)}
              placeholder="Key insight or concept mastered..."
              className={`w-full resize-none ${inputClass}`}
            />
          </div>
          <div>
            <label className={`text-[10.5px] font-mono block mb-0.5 ${isPearlTheme ? 'text-[#92400e] font-semibold' : 'text-amber-300'}`}>
              2. What mistake or difficulty did I notice?
            </label>
            <textarea
              rows={2}
              value={hanseiDifficulty}
              onChange={(e) => setHanseiDifficulty(e.target.value)}
              placeholder="Where friction or confusion happened..."
              className={`w-full resize-none ${inputClass}`}
            />
          </div>
          <div>
            <label className={`text-[10.5px] font-mono block mb-0.5 ${isPearlTheme ? 'text-[#0e7490] font-semibold' : 'text-cyan-300'}`}>
              3. What will I try next?
            </label>
            <textarea
              rows={2}
              value={hanseiNextTry}
              onChange={(e) => setHanseiNextTry(e.target.value)}
              placeholder="One small adjustment for next session..."
              className={`w-full resize-none ${inputClass}`}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingHanseiId(undefined);
                setShowHanseiComposer(false);
              }}
              className={`px-2.5 py-1 text-[11px] cursor-pointer ${inkMuted}`}
            >
              Cancel
            </button>
            <button
              type="submit"
              className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${primaryCtaEmerald}`}
            >
              <Check className="w-3.5 h-3.5" />
              <span>{editingHanseiId ? 'Update Reflection' : 'Save Reflection'}</span>
            </button>
          </div>
        </form>
      )}

      {recentEntries.length > 0 && (
        <div className="max-h-44 overflow-y-auto pr-0.5">
          {recentEntries.map((entry) => (
            <div
              key={entry.id}
              className={`py-2 first:pt-0 last:pb-0 border-b last:border-b-0 ${hairlineBorder} space-y-1 text-[11px]`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`font-mono text-[10.5px] font-semibold ${isPearlTheme ? 'text-[#047857]' : 'text-emerald-300'}`}>
                  {entry.date}
                  {entry.sessionTopic ? ` · ${entry.sessionTopic}` : ''}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => startEditHansei(entry)}
                    className={`p-1 cursor-pointer ${inkMuted}`}
                    title="Edit reflection"
                    aria-label="Edit reflection"
                  >
                    <Edit3 className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      onUpdateGameState((prev) => deleteHanseiReflection(prev, entry.id));
                    }}
                    className={`p-1 cursor-pointer ${
                      isPearlTheme ? 'text-[#7c5c6e] hover:text-[#be123c]' : 'text-zinc-500 hover:text-rose-400'
                    }`}
                    title="Delete reflection"
                    aria-label="Delete reflection"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
              {entry.learned && (
                <p className={inkPrimary}>
                  <strong className={`${inkMuted} font-normal`}>Learned:</strong> {entry.learned}
                </p>
              )}
              {entry.difficulty && (
                <p className={inkPrimary}>
                  <strong className={`${inkMuted} font-normal`}>Friction:</strong> {entry.difficulty}
                </p>
              )}
              {entry.nextTry && (
                <p className={isPearlTheme ? 'text-[#065f46]' : 'text-emerald-200/90'}>
                  <strong className={`${inkMuted} font-normal`}>Next:</strong> {entry.nextTry}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
