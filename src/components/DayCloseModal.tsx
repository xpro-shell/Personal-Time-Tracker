import confetti from 'canvas-confetti';
import { Archive, Check, CheckCircle2, Clock, Trophy, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { playDeskClick, playEarnedChime } from '../lib/audioAlert';

export interface DailyCompletionStatus {
  studyCompleted: boolean;
  studyRemainingMinutes: number;
  sleepLogged: boolean;
  habitsStatus: Array<{ id: string; name: string; completed: boolean }>;
}

interface DayCloseModalProps {
  isOpen: boolean;
  onClose: () => void;
  studyMinutesToday: number;
  breakMinutesToday: number;
  studyDeficitMinutes: number; // >0 means shortfall
  breakSurplusMinutes: number; // >0 means unused break
  dailyCompletionStatus?: DailyCompletionStatus;
  onConfirmReconciliation: (data: {
    carryForwardApproved: boolean;
    reason: string;
    action: 'carry_forward' | 'send_to_vault';
  }) => void;
}

export const DayCloseModal: React.FC<DayCloseModalProps> = ({
  isOpen,
  onClose,
  studyMinutesToday,
  breakMinutesToday,
  studyDeficitMinutes,
  breakSurplusMinutes,
  dailyCompletionStatus,
  onConfirmReconciliation,
}) => {
  const [noteInput, setNoteInput] = useState('');

  const formatHm = (mins: number) => {
    const abs = Math.abs(mins);
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    return `${h}h ${m.toString().padStart(2, '0')}m`;
  };

  const pendingExtras: string[] = [];
  if (dailyCompletionStatus) {
    if (!dailyCompletionStatus.sleepLogged) {
      pendingExtras.push('Sleep');
    }
    dailyCompletionStatus.habitsStatus.forEach((h) => {
      if (!h.completed) {
        pendingExtras.push(h.name);
      }
    });
  }

  const hasDeficit = studyDeficitMinutes > 0;
  const isAllCompleted = !hasDeficit && pendingExtras.length === 0;

  useEffect(() => {
    if (isOpen && isAllCompleted) {
      playEarnedChime();
      confetti({
        particleCount: 80,
        spread: 75,
        origin: { y: 0.6 },
        colors: ['#fbbf24', '#10b981', '#ffffff', '#f59e0b'],
      });
    }
  }, [isOpen, isAllCompleted]);

  if (!isOpen) return null;

  const handleCarryForward = () => {
    playEarnedChime();
    onConfirmReconciliation({
      carryForwardApproved: true,
      reason:
        noteInput.trim() ||
        (hasDeficit ? 'Carried forward to tomorrow' : 'Day completed'),
      action: 'carry_forward',
    });
    setNoteInput('');
    onClose();
  };

  const handleMoveToVault = () => {
    playDeskClick();
    onConfirmReconciliation({
      carryForwardApproved: false,
      reason: noteInput.trim() || 'Saved to Vault of Lost Time',
      action: 'send_to_vault',
    });
    setNoteInput('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="day-close-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-[var(--surface-panel)] border border-zinc-800 rounded-2xl p-5 sm:p-6 shadow-2xl relative my-4 space-y-4">
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800/70 absolute top-4 right-4 cursor-pointer transition-colors"
          aria-label="Close Wrap Up modal"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="pr-8">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 shrink-0">
              {isAllCompleted ? (
                <Trophy className="w-4 h-4 text-emerald-400" />
              ) : (
                <Clock className="w-4 h-4 text-emerald-400" />
              )}
            </div>
            <div>
              <h2
                id="day-close-modal-title"
                className="font-display text-lg font-bold text-white tracking-tight"
              >
                Wrap Up Today
              </h2>
              <p className="text-xs font-sans text-zinc-400 mt-0.5">
                {isAllCompleted
                  ? 'Every daily goal and habit is complete.'
                  : hasDeficit
                  ? `${formatHm(studyDeficitMinutes)} left on today's 6h study goal.`
                  : '6h study goal complete. Ready to finish your day.'}
              </p>
            </div>
          </div>
        </div>

        {/* Clean 2-Card Summary */}
        <div className="grid grid-cols-2 gap-3 text-xs font-mono">
          <div className="p-3.5 bg-zinc-950/80 border border-zinc-800 rounded-xl">
            <span className="label-scandi text-zinc-500 block mb-1">Study</span>
            <div className="text-base font-bold text-white tabular-nums">
              {formatHm(studyMinutesToday)}{' '}
              <span className="text-xs font-normal text-zinc-500">/ 6h</span>
            </div>
            <span
              className={`block mt-1 text-[11px] ${
                hasDeficit ? 'text-zinc-400' : 'text-emerald-400'
              }`}
            >
              {hasDeficit ? `${formatHm(studyDeficitMinutes)} left` : 'Goal met'}
            </span>
          </div>

          <div className="p-3.5 bg-zinc-950/80 border border-zinc-800 rounded-xl">
            <span className="label-scandi text-zinc-500 block mb-1">Break</span>
            <div className="text-base font-bold text-white tabular-nums">
              {formatHm(breakMinutesToday)}{' '}
              <span className="text-xs font-normal text-zinc-500">/ 2h</span>
            </div>
            <span
              className={`block mt-1 text-[11px] ${
                breakSurplusMinutes > 0 ? 'text-emerald-400' : 'text-zinc-400'
              }`}
            >
              {breakSurplusMinutes > 0
                ? `${formatHm(breakSurplusMinutes)} saved`
                : 'Quota used'}
            </span>
          </div>
        </div>

        {/* Calm Optional Note or Completion Callout */}
        {isAllCompleted ? (
          <div className="p-3 rounded-xl bg-emerald-950/25 border border-emerald-500/35 flex items-center gap-2.5 text-xs font-sans text-zinc-200">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Great discipline today — your goals renew fresh at midnight.</span>
          </div>
        ) : (
          pendingExtras.length > 0 && (
            <div className="px-3 py-2 rounded-xl bg-zinc-950/60 border border-zinc-800/80 flex flex-wrap items-center gap-1.5 text-[11px] font-sans text-zinc-400">
              <span className="text-zinc-500">Not logged yet:</span>
              {pendingExtras.map((item) => (
                <span
                  key={item}
                  className="px-2 py-0.5 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-300 font-mono text-[10px]"
                >
                  {item}
                </span>
              ))}
            </div>
          )
        )}

        {hasDeficit && (
          <div className="space-y-1.5">
            <label
              htmlFor="day-close-note-input"
              className="block text-[11px] font-sans text-zinc-400"
            >
              Add an optional note before deciding what to do with {formatHm(studyDeficitMinutes)}:
            </label>
            <input
              id="day-close-note-input"
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Optional note (e.g. travel, classes, rest day)..."
              className="w-full px-3 py-2 text-xs font-sans bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-emerald-400"
            />
          </div>
        )}

        {/* Clear Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-zinc-800/80">
          {hasDeficit && (
            <button
              type="button"
              onClick={handleMoveToVault}
              className="interactive-press flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-zinc-300 hover:text-white bg-zinc-900 border border-zinc-800 hover:border-zinc-700 rounded-xl transition-colors cursor-pointer"
              title="Store today's unstudied time in the Vault so tomorrow starts fresh"
            >
              <Archive className="w-3.5 h-3.5 text-zinc-400" />
              <span>Move to Vault</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCarryForward}
            className="interactive-press flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl transition-colors cursor-pointer bg-emerald-400 text-zinc-950 hover:bg-emerald-300"
          >
            <Check className="w-3.5 h-3.5" />
            <span>
              {hasDeficit
                ? `Carry to Tomorrow (+${formatHm(studyDeficitMinutes)})`
                : 'Finish Day'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
