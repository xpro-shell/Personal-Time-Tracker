import { Archive, ArrowLeft, ArrowRight, Calendar, Clock } from 'lucide-react';
import React, { useState } from 'react';
import { playDeskClick, playEarnedChime } from '../lib/audioAlert';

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
  unreconciledDays: UnreconciledPastDay[];
  onVaultPastDay: (day: UnreconciledPastDay, reason?: string) => void;
  onCarryForwardPastDay: (day: UnreconciledPastDay, reason: string) => void;
  onVaultAllPastDays: () => void;
  subsequentTrackedMap?: Record<string, SubsequentDayTrackedInfo>;
  onReassignSubsequentToPastDay?: (day: UnreconciledPastDay) => void;
  onOpenPastDay?: (day: UnreconciledPastDay) => void;
}

function formatHm(totalMins: number): string {
  const safe = Math.max(0, Math.round(totalMins));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}h ${m.toString().padStart(2, '0')}m`;
}

export const PastDayAuditBanner: React.FC<PastDayAuditBannerProps> = ({
  unreconciledDays,
  onVaultPastDay,
  onCarryForwardPastDay,
  onVaultAllPastDays,
  subsequentTrackedMap = {},
  onReassignSubsequentToPastDay,
  onOpenPastDay,
}) => {
  const [activeDayForCarry, setActiveDayForCarry] = useState<UnreconciledPastDay | null>(null);
  const [carryReason, setCarryReason] = useState('');

  if (unreconciledDays.length === 0) return null;

  const totalDeficitMinutes = unreconciledDays.reduce((acc, d) => acc + d.deficitMinutes, 0);
  const totalDeficitLabel = formatHm(totalDeficitMinutes);

  const handleConfirmCarry = () => {
    if (!activeDayForCarry) return;
    playEarnedChime();
    onCarryForwardPastDay(
      activeDayForCarry,
      carryReason.trim() || 'Carried forward from previous day'
    );
    setActiveDayForCarry(null);
    setCarryReason('');
  };

  return (
    <section
      aria-label="Previous Day Balance"
      className="studio-card p-4 sm:p-5 rounded-2xl bg-[var(--surface-card)] border border-zinc-800/90 shadow-xl space-y-3.5 animate-in fade-in duration-200"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 shrink-0 mt-0.5">
            <Clock className="w-4 h-4 text-emerald-400" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-sm sm:text-base font-bold text-white tracking-tight">
                Previous Day Balance
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 tabular-nums">
                {unreconciledDays.length} {unreconciledDays.length === 1 ? 'day' : 'days'} ·{' '}
                {totalDeficitLabel} open
              </span>
            </div>
            <p className="text-xs font-sans text-zinc-400 mt-0.5">
              Carry unfinished study hours into today or store them cleanly in your Vault.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            playDeskClick();
            onVaultAllPastDays();
          }}
          className="interactive-press flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-zinc-200 hover:text-white bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 rounded-xl transition-colors cursor-pointer shrink-0 self-start sm:self-center"
          title="Move all unfinished past hours to the Vault so today starts fresh"
        >
          <Archive className="w-3.5 h-3.5 text-emerald-400" />
          <span>
            {unreconciledDays.length > 1
              ? `Vault All (-${totalDeficitLabel})`
              : `Move to Vault (-${totalDeficitLabel})`}
          </span>
        </button>
      </div>

      {/* Days List */}
      <div className="space-y-2">
        {unreconciledDays.map((day) => {
          const loggedLabel = formatHm(day.loggedStudyMinutes);
          const deficitLabel = formatHm(day.deficitMinutes);
          const subsequentInfo = subsequentTrackedMap[day.date];
          const hasSubsequentTime = !!subsequentInfo && subsequentInfo.totalMinutes > 0;

          return (
            <div
              key={day.date}
              className="p-3 bg-zinc-950/70 border border-zinc-800/90 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2 font-mono">
                <span className="text-zinc-100 font-semibold">{day.dayLabel}</span>
                <span aria-hidden="true" className="text-zinc-700">·</span>
                <span className="text-zinc-400 tabular-nums">{loggedLabel} / 6h 00m</span>
                <span className="px-2 py-0.5 rounded-md bg-zinc-900 border border-zinc-800 text-emerald-400 font-semibold text-[11px] tabular-nums">
                  {deficitLabel} left
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {hasSubsequentTime && onReassignSubsequentToPastDay && (
                  <button
                    type="button"
                    onClick={() => {
                      playEarnedChime();
                      onReassignSubsequentToPastDay(day);
                    }}
                    className="interactive-press flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-950 bg-cyan-300 hover:bg-cyan-200 rounded-lg transition-colors cursor-pointer"
                    title={`Move ${subsequentInfo.count} log(s) (+${subsequentInfo.totalMinutes}m) from ${subsequentInfo.sourceDate} back to ${day.date}`}
                  >
                    <ArrowLeft className="w-3 h-3" />
                    <span>
                      Move {subsequentInfo.sourceDate} (+{subsequentInfo.totalMinutes}m)
                    </span>
                  </button>
                )}

                {onOpenPastDay && (
                  <button
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      onOpenPastDay(day);
                    }}
                    className="interactive-press flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 hover:text-white bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-lg transition-colors cursor-pointer"
                    title={`Open ${day.date} to finish logging`}
                  >
                    <Calendar className="w-3 h-3 text-emerald-400" />
                    <span>Open Day</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    onVaultPastDay(day);
                  }}
                  className="interactive-press flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-zinc-300 hover:text-white bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-lg transition-colors cursor-pointer"
                  title="Store in Vault of Lost Time"
                >
                  <Archive className="w-3 h-3 text-zinc-400" />
                  <span>Vault</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveDayForCarry(day);
                    setCarryReason('');
                  }}
                  className="interactive-press flex items-center gap-1 px-3 py-1.5 text-[11px] font-bold text-zinc-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors cursor-pointer"
                  title="Add leftover hours into today's study goal"
                >
                  <ArrowRight className="w-3 h-3" />
                  <span>Carry to Today (+{deficitLabel})</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Sleek Optional Carry-Over Confirmation */}
      {activeDayForCarry && (
        <div className="p-3.5 bg-zinc-950/90 border border-emerald-500/35 rounded-xl space-y-2.5 text-xs animate-in fade-in duration-150">
          <div className="flex items-center justify-between gap-2">
            <span className="font-sans font-semibold text-zinc-100">
              Carry +{formatHm(activeDayForCarry.deficitMinutes)} from{' '}
              {activeDayForCarry.dayLabel} into today
            </span>
            <button
              type="button"
              onClick={() => setActiveDayForCarry(null)}
              className="text-zinc-500 hover:text-zinc-200 text-[11px] font-sans cursor-pointer"
            >
              Cancel
            </button>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={carryReason}
              onChange={(e) => setCarryReason(e.target.value)}
              placeholder="Optional note (e.g. travel day, forgot to log)..."
              className="flex-1 px-3 py-1.5 text-xs font-sans bg-zinc-900 border border-zinc-800 rounded-lg text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-emerald-400"
            />
            <button
              type="button"
              onClick={handleConfirmCarry}
              className="interactive-press px-3.5 py-1.5 text-xs font-bold text-zinc-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg cursor-pointer shrink-0"
            >
              Confirm Carry Over
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
