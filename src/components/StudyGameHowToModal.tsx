import { BookOpen, CheckCircle2, Clock, Gamepad2, HelpCircle, ShieldCheck, Sparkles, X } from 'lucide-react';
import React from 'react';
import { createPortal } from 'react-dom';
import { playDeskClick, playEarnedChime } from '../lib/audioAlert';
import {
  getActiveModeDisplayMeta,
  STUDY_MODE_META,
  StudyGameModeId,
  StudyGameModesState,
} from '../lib/studyGameModes';

interface StudyGameHowToModalProps {
  isOpen: boolean;
  modeId: StudyGameModeId;
  gameState: StudyGameModesState;
  isPearlTheme?: boolean;
  isAmoledTheme?: boolean;
  onSkip: () => void;
  onConfirm: () => void;
}

export const StudyGameHowToModal: React.FC<StudyGameHowToModalProps> = ({
  isOpen,
  modeId,
  gameState,
  isPearlTheme = false,
  isAmoledTheme = false,
  onSkip,
  onConfirm,
}) => {
  if (!isOpen || typeof document === 'undefined') return null;

  const meta = STUDY_MODE_META[modeId] || STUDY_MODE_META.bank;
  const display =
    modeId === gameState.activeMode
      ? getActiveModeDisplayMeta(gameState)
      : {
          title: meta.title,
          subtitle: meta.tagline,
        };

  return createPortal(
    <div
      className="fixed inset-0 z-[9995] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby="study-mode-guide-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          playDeskClick();
          onSkip();
        }
      }}
    >
      <div
        className={`w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border p-5 sm:p-6 shadow-2xl space-y-4 ${
          isPearlTheme
            ? 'bg-[#ffffff] border-[#d8b8c8] text-[#1f0e19]'
            : isAmoledTheme
            ? 'bg-black border-white/25 text-white'
            : 'bg-[var(--surface-panel)] border-zinc-800 text-zinc-100'
        }`}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`p-2.5 rounded-xl border shrink-0 ${
                isPearlTheme
                  ? 'bg-[#fff1f2] border-[#fecdd3] text-[#be123c]'
                  : 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
              }`}
            >
              <Gamepad2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-400 font-semibold">
                How to Play
              </div>
              <h2
                id="study-mode-guide-title"
                className="font-display text-xl font-bold tracking-tight text-white"
              >
                {display.title}
              </h2>
              <p className="text-xs font-sans text-zinc-400 mt-0.5">{display.subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playDeskClick();
              onSkip();
            }}
            aria-label="Skip guide"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800/70 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Goal */}
        <div
          className={`p-3.5 rounded-xl border space-y-1 ${
            isPearlTheme
              ? 'bg-[#faf5f7] border-[#e6d3dc]'
              : 'bg-zinc-950/75 border-zinc-800/80'
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs font-mono font-semibold text-emerald-400 uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Goal</span>
          </div>
          <p className="text-xs sm:text-sm font-sans text-zinc-200 leading-relaxed">
            {meta.howToPlay.goal}
          </p>
        </div>

        {/* Session Rules & Break Rules */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div
            className={`p-3 rounded-xl border space-y-2 ${
              isPearlTheme
                ? 'bg-[#ffffff] border-[#e6d3dc]'
                : 'bg-zinc-950/60 border-zinc-800/80'
            }`}
          >
            <div className="flex items-center gap-1.5 text-[11px] font-mono font-semibold text-zinc-200 uppercase tracking-wider">
              <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
              <span>Session Rules</span>
            </div>
            <ul className="space-y-1.5 text-xs font-sans text-zinc-300 leading-snug">
              {meta.howToPlay.sessionRules.map((line, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="font-mono font-bold text-emerald-400 shrink-0">{idx + 1}.</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div
            className={`p-3 rounded-xl border space-y-2 ${
              isPearlTheme
                ? 'bg-[#ffffff] border-[#e6d3dc]'
                : 'bg-zinc-950/60 border-zinc-800/80'
            }`}
          >
            <div className="flex items-center gap-1.5 text-[11px] font-mono font-semibold text-zinc-200 uppercase tracking-wider">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span>Break Rules</span>
            </div>
            <ul className="space-y-1.5 text-xs font-sans text-zinc-300 leading-snug">
              {meta.howToPlay.breakRules.map((line, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="font-mono font-bold text-amber-400 shrink-0">·</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* How Progress & 6h Quota Count */}
        <div
          className={`p-3.5 rounded-xl border space-y-1.5 ${
            isPearlTheme
              ? 'bg-[#fff1f2] border-[#fecdd3]'
              : 'bg-emerald-500/10 border-emerald-500/30'
          }`}
        >
          <div className="flex items-center gap-1.5 text-[11px] font-mono font-semibold text-emerald-400 uppercase tracking-wider">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              {modeId === 'bank' ? 'How Progress & 6h Quota Count' : 'How Progress & Targets Work'}
            </span>
          </div>
          <p className="text-xs font-sans text-zinc-200 leading-relaxed">
            {meta.howToPlay.howProgressCounts}
          </p>
          <p className="text-[11px] font-sans text-zinc-400 leading-snug">
            {meta.howToPlay.reminderNote}
          </p>
        </div>

        {meta.howToPlay.disclaimer && (
          <div
            className={`p-2.5 rounded-lg border flex items-start gap-2 text-[11px] font-sans ${
              isPearlTheme
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-amber-500/10 border-amber-400/35 text-amber-200'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{meta.howToPlay.disclaimer}</span>
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-800/70">
          <button
            type="button"
            onClick={() => {
              playDeskClick();
              onSkip();
            }}
            className={`px-3.5 py-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
              isPearlTheme
                ? 'bg-[#faf5f7] border-[#d8b8c8] text-[#5b3f50] hover:text-[#1f0e19]'
                : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:text-white'
            }`}
          >
            Skip for Now
          </button>
          <button
            type="button"
            onClick={() => {
              playEarnedChime();
              onConfirm();
            }}
            className={`interactive-press flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all ${
              isPearlTheme
                ? 'bg-[#be123c] text-[#ffffff] hover:bg-[#9f1239]'
                : 'bg-emerald-400 text-zinc-950 hover:bg-emerald-300'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Got It, Start</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
