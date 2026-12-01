import { Archive, ArrowRight, ChevronDown, Clock, StickyNote, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { playDeskClick, playEarnedChime } from '../lib/audioAlert';
import { BASE_STUDY_TARGET_MINUTES } from '../lib/sessionRollover';
import { StudyDecisionItem } from '../lib/studyDecisions';
import { StudioThemeId } from '../types/tracker';

interface DayCloseModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: StudyDecisionItem[];
  currentCarryMinutes: number;
  onKeepCarried: (item: StudyDecisionItem, note?: string) => void;
  onSendToVault: (item: StudyDecisionItem, note?: string) => void;
  onApplyAll?: (action: 'keep' | 'vault') => void;
  studioTheme?: StudioThemeId;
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
  items,
  currentCarryMinutes,
  onKeepCarried,
  onSendToVault,
  onApplyAll,
  studioTheme = 'emerald',
}) => {
  const [openNoteDates, setOpenNoteDates] = useState<Record<string, boolean>>({});
  const [notesByDate, setNotesByDate] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isOpen) {
      setOpenNoteDates({});
      setNotesByDate({});
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || items.length === 0) return null;

  const isPearl = studioTheme === 'pearl';
  const isAmoled = studioTheme === 'amoled';

  const getKeepResultGoal = (item: StudyDecisionItem): number => {
    const baseAndCarry = BASE_STUDY_TARGET_MINUTES + Math.max(0, currentCarryMinutes);
    return item.origin === 'pending' ? baseAndCarry : baseAndCarry + item.deficitMinutes;
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="yesterday-check-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          playDeskClick();
          onClose();
        }
      }}
    >
      <div
        className={`w-full max-w-md max-h-[90vh] flex flex-col rounded-2xl shadow-2xl relative my-2 border overflow-hidden ${
          isPearl
            ? 'bg-[#ffffff] border-[#e6d3dc] text-[#2b1624]'
            : isAmoled
            ? 'bg-[#000000] border-white/20 text-white'
            : 'bg-[var(--surface-panel)] border-zinc-800 text-zinc-100'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 pt-5 pb-3.5 border-b border-zinc-800/80 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`p-2 rounded-xl border shrink-0 ${
                isPearl
                  ? 'bg-[#fff1f2] border-[#fda4af] text-[#be123c]'
                  : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-400'
              }`}
            >
              <Clock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="yesterday-check-title"
                className="font-display text-lg font-bold tracking-tight text-white truncate"
              >
                Yesterday check
              </h2>
              <p className="text-xs font-sans text-zinc-400 mt-0.5">
                {items.length === 1
                  ? 'Decide what to do with your unfinished study hours.'
                  : `${items.length} days waiting for a decision.`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playDeskClick();
              onClose();
            }}
            className={`p-1.5 rounded-lg cursor-pointer transition-colors shrink-0 ${
              isPearl
                ? 'text-[#735265] hover:text-[#2b1624] hover:bg-[#fdf2f6]'
                : 'text-zinc-400 hover:text-white hover:bg-zinc-800/70'
            }`}
            aria-label="Decide later"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Cards List */}
        <div className="p-4 sm:p-5 space-y-3 overflow-y-auto flex-1">
          {items.map((item) => {
            const studiedLabel = formatHm(item.loggedStudyMinutes);
            const leftLabel = formatHm(item.deficitMinutes);
            const pct = Math.min(
              100,
              Math.round((Math.max(0, item.loggedStudyMinutes) / BASE_STUDY_TARGET_MINUTES) * 100)
            );
            const goalIfKept = formatHm(getKeepResultGoal(item));
            const isNoteOpen = !!openNoteDates[item.date];
            const noteVal = notesByDate[item.date] || '';

            return (
              <div
                key={item.date}
                className={`p-4 rounded-xl border space-y-3 ${
                  isPearl
                    ? 'bg-[#fbf7f9] border-[#e6d3dc]'
                    : isAmoled
                    ? 'bg-black border-white/15'
                    : 'bg-zinc-950/75 border-zinc-800/90'
                }`}
              >
                {/* Date + Studied Summary + Big Left Over */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-sans font-semibold text-zinc-200 truncate">
                      {item.dayLabel}
                    </div>
                    <div className="text-[11px] font-sans text-zinc-400 mt-0.5 tabular-nums">
                      Studied {studiedLabel} of 6h
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`text-lg sm:text-xl font-bold font-mono tabular-nums leading-tight ${
                        isPearl ? 'text-[#be123c]' : 'text-emerald-400'
                      }`}
                    >
                      {leftLabel} left
                    </div>
                  </div>
                </div>

                {/* Thin Progress Bar */}
                <div
                  className={`h-1.5 w-full rounded-full overflow-hidden ${
                    isPearl ? 'bg-[#f0e2e9]' : 'bg-zinc-900'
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
                    style={{ width: `${Math.max(item.loggedStudyMinutes > 0 ? 4 : 0, pct)}%` }}
                  />
                </div>

                {/* Two Clear Choices */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      playEarnedChime();
                      onKeepCarried(item, noteVal.trim() || undefined);
                    }}
                    className={`interactive-press p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      isPearl
                        ? 'bg-[#be123c] hover:bg-[#9f1239] border-[#be123c] text-[#ffffff]'
                        : isAmoled
                        ? 'bg-white hover:bg-zinc-200 border-white text-black'
                        : 'bg-emerald-400 hover:bg-emerald-300 border-emerald-300 text-zinc-950'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5 text-xs font-bold">
                      <span>Keep carried forward</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                    </div>
                    <div
                      className={`text-[11px] mt-0.5 tabular-nums ${
                        isPearl
                          ? 'text-white/90'
                          : isAmoled
                          ? 'text-black/80'
                          : 'text-zinc-950/80'
                      }`}
                    >
                      Today&apos;s goal becomes {goalIfKept}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      onSendToVault(item, noteVal.trim() || undefined);
                    }}
                    className={`interactive-press p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      isPearl
                        ? 'bg-[#ffffff] hover:bg-[#fdf2f6] border-[#e6d3dc] text-[#2b1624]'
                        : isAmoled
                        ? 'bg-black hover:bg-white/[0.06] border-white/25 text-white'
                        : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-700/80 text-zinc-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5 text-xs font-bold">
                      <span>Send to Vault</span>
                      <Archive className="w-3.5 h-3.5 shrink-0 text-zinc-400" />
                    </div>
                    <div className="text-[11px] mt-0.5 text-zinc-400">
                      Counts as lost
                    </div>
                  </button>
                </div>

                {/* Collapsible Add a Note (off by default) */}
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      setOpenNoteDates((prev) => ({
                        ...prev,
                        [item.date]: !prev[item.date],
                      }));
                    }}
                    className="inline-flex items-center gap-1.5 text-[11px] font-sans text-zinc-400 hover:text-zinc-200 cursor-pointer transition-colors"
                  >
                    <StickyNote className="w-3 h-3" />
                    <span>Add a note</span>
                    <ChevronDown
                      className={`w-3 h-3 transition-transform ${
                        isNoteOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {isNoteOpen && (
                    <input
                      type="text"
                      value={noteVal}
                      onChange={(e) =>
                        setNotesByDate((prev) => ({
                          ...prev,
                          [item.date]: e.target.value,
                        }))
                      }
                      placeholder="Optional note (e.g. travel, classes, rest day)..."
                      className="mt-2 w-full px-3 py-1.5 text-xs font-sans bg-zinc-900 border border-zinc-800 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer with Apply to All (>1 day) + Decide later */}
        <div className="px-5 py-3.5 border-t border-zinc-800/80 flex flex-wrap items-center justify-between gap-2.5">
          {items.length > 1 && onApplyAll ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-sans text-zinc-400 mr-0.5">
                Apply to all:
              </span>
              <button
                type="button"
                onClick={() => {
                  playEarnedChime();
                  onApplyAll('keep');
                }}
                className="px-2.5 py-1 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-[11px] font-semibold text-zinc-100 cursor-pointer transition-colors"
              >
                Keep all
              </button>
              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  onApplyAll('vault');
                }}
                className="px-2.5 py-1 rounded-lg border border-zinc-800 bg-zinc-950 hover:bg-zinc-900 text-[11px] font-semibold text-zinc-300 hover:text-white cursor-pointer transition-colors"
              >
                Vault all
              </button>
            </div>
          ) : (
            <span />
          )}

          <button
            type="button"
            onClick={() => {
              playDeskClick();
              onClose();
            }}
            className="px-3.5 py-1.5 text-xs font-medium text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800/60 transition-colors cursor-pointer ml-auto"
          >
            Decide later
          </button>
        </div>
      </div>
    </div>
  );
};
