import { ChevronRight, Clock } from 'lucide-react';
import React from 'react';
import { playDeskClick } from '../lib/audioAlert';
import { StudyDecisionItem } from '../lib/studyDecisions';
import { StudioThemeId } from '../types/tracker';

export interface UnreconciledPastDay {
  date: string; // YYYY-MM-DD
  dayLabel: string; // e.g. "Monday, 9 Nov 2026"
  loggedStudyMinutes: number;
  studyQuotaMinutes: number; // 360 (6h)
  deficitMinutes: number;
}

export interface SubsequentDayTrackedInfo {
  count: number;
  studyMinutes: number;
  totalMinutes: number;
  sourceDate: string;
}

interface PastDayAuditBannerProps {
  decisionItems: StudyDecisionItem[];
  onOpenDecisionModal: () => void;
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

export const PastDayAuditBanner: React.FC<PastDayAuditBannerProps> = ({
  decisionItems,
  onOpenDecisionModal,
  studioTheme = 'emerald',
}) => {
  if (decisionItems.length === 0) return null;

  const isPearl = studioTheme === 'pearl';
  const isAmoled = studioTheme === 'amoled';

  const totalDeficitMinutes = decisionItems.reduce((acc, d) => acc + d.deficitMinutes, 0);
  const count = decisionItems.length;
  const label =
    count === 1
      ? `1 day needs a decision · ${formatHm(totalDeficitMinutes)} left`
      : `${count} days need a decision · ${formatHm(totalDeficitMinutes)} left`;

  return (
    <div
      role="region"
      aria-label="Yesterday check reminder"
      className={`studio-card px-4 py-2.5 rounded-xl border flex items-center justify-between gap-3 animate-in fade-in duration-150 ${
        isPearl
          ? 'bg-[#ffffff] border-[#e6d3dc]'
          : isAmoled
          ? 'bg-[#000000] border-white/20'
          : 'bg-[var(--surface-card)] border-zinc-800/90'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className={`p-1.5 rounded-lg border shrink-0 ${
            isPearl
              ? 'bg-[#fff1f2] border-[#fda4af] text-[#be123c]'
              : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-400'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
        </div>
        <span className="text-xs font-sans font-medium text-zinc-200 truncate">
          {label}
        </span>
      </div>

      <button
        type="button"
        onClick={() => {
          playDeskClick();
          onOpenDecisionModal();
        }}
        className={`interactive-press inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 cursor-pointer transition-colors ${
          isPearl
            ? 'bg-[#be123c] hover:bg-[#9f1239] text-[#ffffff]'
            : isAmoled
            ? 'bg-white hover:bg-zinc-200 text-black'
            : 'bg-emerald-400 hover:bg-emerald-300 text-zinc-950'
        }`}
      >
        <span>Review</span>
        <ChevronRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
