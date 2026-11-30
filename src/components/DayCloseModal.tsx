import { Archive, ArrowRight, Clock, X } from 'lucide-react';
import React, { useState } from 'react';
import { playDeskClick, playEarnedChime } from '../lib/audioAlert';
import { UnreconciledPastDay } from './PastDayAuditBanner';

interface DayCloseModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetDay: UnreconciledPastDay | null;
  onSendToVault: (day: UnreconciledPastDay, reason?: string) => void;
  onCarryForward: (day: UnreconciledPastDay, reason: string) => void;
}

function formatHm(totalMins: number): string {
  const safe = Math.max(0, Math.round(totalMins));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}h ${m.toString().padStart(2, '0')}m`;
}

export const DayCloseModal: React.FC<DayCloseModalProps> = ({
  isOpen,
  onClose,
  targetDay,
  onSendToVault,
  onCarryForward,
}) => {
  const [noteInput, setNoteInput] = useState('');

  if (!isOpen || !targetDay || targetDay.deficitMinutes <= 0) return null;

  const handleCarryForward = () => {
    playEarnedChime();
    onCarryForward(
      targetDay,
      noteInput.trim() || `Carried forward from ${targetDay.dayLabel}`
    );
    setNoteInput('');
    onClose();
  };

  const handleMoveToVault = () => {
    playDeskClick();
    onSendToVault(
      targetDay,
      noteInput.trim() || `Unlogged study deficit from ${targetDay.dayLabel} archived to Vault.`
    );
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
          aria-label="Dismiss quota reminder for now"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="pr-8">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 shrink-0">
              <Clock className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <h2
                id="day-close-modal-title"
                className="font-display text-lg font-bold text-white tracking-tight"
              >
                Previous Day Study Quota
              </h2>
              <p className="text-xs font-sans text-zinc-400 mt-0.5">
                {targetDay.dayLabel} · {formatHm(targetDay.deficitMinutes)} left of 6h goal.
              </p>
            </div>
          </div>
        </div>

        {/* Clean 2-Card Summary */}
        <div className="grid grid-cols-2 gap-3 text-xs font-mono">
          <div className="p-3.5 bg-zinc-950/80 border border-zinc-800 rounded-xl">
            <span className="label-scandi text-zinc-500 block mb-1">Studied</span>
            <div className="text-base font-bold text-white tabular-nums">
              {formatHm(targetDay.loggedStudyMinutes)}
            </div>
            <span className="block mt-1 text-[11px] text-zinc-400">
              of 6h 00m target
            </span>
          </div>

          <div className="p-3.5 bg-zinc-950/80 border border-emerald-500/30 rounded-xl">
            <span className="label-scandi text-zinc-500 block mb-1">Left Over</span>
            <div className="text-base font-bold text-emerald-400 tabular-nums">
              {formatHm(targetDay.deficitMinutes)}
            </div>
            <span className="block mt-1 text-[11px] text-zinc-400">
              Choose Vault or Carry
            </span>
          </div>
        </div>

        {/* Optional Note */}
        <div className="space-y-1.5">
          <label
            htmlFor="day-close-note-input"
            className="block text-[11px] font-sans text-zinc-400"
          >
            Optional note before deciding what to do with {formatHm(targetDay.deficitMinutes)}:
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

        {/* Clear Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-zinc-800/80">
          <button
            type="button"
            onClick={handleMoveToVault}
            className="interactive-press flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:text-white bg-zinc-900 border border-zinc-800 hover:border-zinc-700 rounded-xl transition-colors cursor-pointer"
            title="Store unfinished hours in the Vault so today starts fresh at 6h"
          >
            <Archive className="w-3.5 h-3.5 text-zinc-400" />
            <span>Send to Vault (-{formatHm(targetDay.deficitMinutes)})</span>
          </button>

          <button
            type="button"
            onClick={handleCarryForward}
            className="interactive-press flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl transition-colors cursor-pointer bg-emerald-400 text-zinc-950 hover:bg-emerald-300"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>Carry Forward (+{formatHm(targetDay.deficitMinutes)})</span>
          </button>
        </div>
      </div>
    </div>
  );
};

