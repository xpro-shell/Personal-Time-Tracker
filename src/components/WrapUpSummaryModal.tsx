import { CheckCircle2, LogOut, Moon, Sparkles, X } from 'lucide-react';
import React, { useEffect } from 'react';
import { playDeskClick, playDeskLogoutBeep } from '../lib/audioAlert';
import { BASE_STUDY_TARGET_MINUTES } from '../lib/sessionRollover';
import { StudioThemeId } from '../types/tracker';

interface WrapUpSummaryModalProps {
  isOpen: boolean;
  onCancel: () => void;
  onConfirmLogout: () => void;
  studiedMinutes: number;
  sleepMinutes: number;
  habitCompletedCount: number;
  habitTotalCount: number;
  showSleepLine?: boolean;
  showHabitsLine?: boolean;
  studioTheme?: StudioThemeId;
}

function formatHm(totalMins: number): string {
  const safe = Math.max(0, Math.round(totalMins));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m.toString().padStart(2, '0')}m`;
}

export const WrapUpSummaryModal: React.FC<WrapUpSummaryModalProps> = ({
  isOpen,
  onCancel,
  onConfirmLogout,
  studiedMinutes,
  sleepMinutes,
  habitCompletedCount,
  habitTotalCount,
  showSleepLine = true,
  showHabitsLine = true,
  studioTheme = 'emerald',
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  const isPearl = studioTheme === 'pearl';
  const isAmoled = studioTheme === 'amoled';

  const leftMinutes = Math.max(0, BASE_STUDY_TARGET_MINUTES - Math.max(0, studiedMinutes));
  const studiedLabel = formatHm(studiedMinutes);
  const leftLabel = formatHm(leftMinutes);
  const pct = Math.min(100, Math.round((Math.max(0, studiedMinutes) / BASE_STUDY_TARGET_MINUTES) * 100));

  return (
    <div
      className="fixed inset-0 z-[72] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wrap-up-summary-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          playDeskClick();
          onCancel();
        }
      }}
    >
      <div
        className={`w-full max-w-sm rounded-2xl p-5 shadow-2xl relative space-y-4 my-4 border ${
          isPearl
            ? 'bg-[#ffffff] border-[#e6d3dc] text-[#2b1624]'
            : isAmoled
            ? 'bg-[#000000] border-white/20 text-white'
            : 'bg-[var(--surface-panel)] border-zinc-800 text-zinc-100'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => {
            playDeskClick();
            onCancel();
          }}
          className={`p-1.5 rounded-lg absolute top-4 right-4 cursor-pointer transition-colors ${
            isPearl
              ? 'text-[#735265] hover:text-[#2b1624] hover:bg-[#fdf2f6]'
              : 'text-zinc-400 hover:text-white hover:bg-zinc-800/70'
          }`}
          aria-label="Cancel desk logout"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Title */}
        <div className="pr-8">
          <h2
            id="wrap-up-summary-title"
            className="font-display text-lg font-bold tracking-tight text-white"
          >
            Wrap Up Today
          </h2>
          <p className="text-xs font-sans text-zinc-400 mt-1">
            Studied <span className="font-mono font-semibold text-zinc-100">{studiedLabel}</span> of 6h,{' '}
            <span className="font-mono font-semibold text-emerald-400">{leftLabel} left</span>
          </p>
        </div>

        {/* Thin progress bar */}
        <div
          className={`h-1.5 w-full rounded-full overflow-hidden ${
            isPearl ? 'bg-[#f3e8ee]' : 'bg-zinc-900'
          }`}
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              isPearl
                ? 'bg-[#be123c]'
                : isAmoled
                ? 'bg-white'
                : 'bg-emerald-400'
            }`}
            style={{ width: `${Math.max(studiedMinutes > 0 ? 4 : 0, pct)}%` }}
          />
        </div>

        {/* Calm tomorrow line when shortfall exists */}
        {leftMinutes > 0 && (
          <p
            className={`text-xs font-sans leading-relaxed px-3 py-2.5 rounded-xl border ${
              isPearl
                ? 'bg-[#fbf7f9] border-[#e6d3dc] text-[#5b3f50]'
                : isAmoled
                ? 'bg-black border-white/15 text-zinc-300'
                : 'bg-zinc-950/75 border-zinc-800/90 text-zinc-300'
            }`}
          >
            Tomorrow you&apos;ll choose to carry it forward or send it to the Vault.
          </p>
        )}

        {/* Short Sleep & Habit Lines */}
        {(showSleepLine || (showHabitsLine && habitTotalCount > 0)) && (
          <div className="space-y-1.5 text-xs font-sans text-zinc-400">
            {showSleepLine && (
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <Moon className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                  <span>Sleep</span>
                </span>
                <span className="font-mono text-zinc-200 tabular-nums">
                  {sleepMinutes > 0 ? `${formatHm(sleepMinutes)} logged` : 'Not logged'}
                </span>
              </div>
            )}
            {showHabitsLine && habitTotalCount > 0 && (
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                  <span>Habits</span>
                </span>
                <span className="font-mono text-zinc-200 tabular-nums flex items-center gap-1">
                  {habitCompletedCount >= habitTotalCount && (
                    <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                  )}
                  <span>
                    {habitCompletedCount}/{habitTotalCount} done
                  </span>
                </span>
              </div>
            )}
          </div>
        )}

        {/* Single Primary Button */}
        <button
          type="button"
          onClick={() => {
            playDeskLogoutBeep();
            onConfirmLogout();
          }}
          className={`interactive-press w-full py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            isPearl
              ? 'bg-[#be123c] hover:bg-[#9f1239] text-[#ffffff]'
              : isAmoled
              ? 'bg-white hover:bg-zinc-200 text-black'
              : 'bg-emerald-400 hover:bg-emerald-300 text-zinc-950'
          }`}
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Log out of Desk</span>
        </button>
      </div>
    </div>
  );
};
