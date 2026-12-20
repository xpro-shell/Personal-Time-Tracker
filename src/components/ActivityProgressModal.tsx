import { ArrowDownRight, BarChart3, ChevronLeft, ChevronRight, X } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { playDeskClick } from '../lib/audioAlert';
import { getEffectiveHabitMode } from '../lib/habitModes';
import { shiftYmd } from '../lib/sessionRollover';
import {
  ActiveDeskTelemetry,
  ActivityFilterId,
  ActivityVisibility,
  buildEffectiveEntriesWithDesk,
  buildProgressSeries,
  formatComparisonBadgeText,
  formatMetricDelta,
  formatMinutesHm,
  getActivityOptions,
  ProgressTemplateId,
  ProgressTimeframe,
} from '../lib/progressAnalytics';
import { CustomHabit, TimeEntry } from '../types/tracker';
import { ActivityProgressChart, PROGRESS_TEMPLATES } from './ActivityProgressChart';

interface ActivityProgressModalProps {
  activityFilter: ActivityFilterId | null;
  onClose: () => void;
  entries: TimeEntry[];
  habits: CustomHabit[];
  selectedDate: string;
  template: ProgressTemplateId;
  onChangeTemplate: (tpl: ProgressTemplateId) => void;
  onOpenFullSection: (activityFilter: ActivityFilterId) => void;
  onNavigateToActivity?: (activityFilter: ActivityFilterId) => void;
  activeDesk?: ActiveDeskTelemetry;
  visibility?: ActivityVisibility;
  isCosmicTheme?: boolean;
  isPearlTheme?: boolean;
}

const MODAL_TIMEFRAMES: Array<{ id: ProgressTimeframe; label: string }> = [
  { id: 'hours', label: 'Hours (24h)' },
  { id: 'week', label: 'This Week' },
  { id: 'weeks', label: '8 Weeks' },
  { id: 'months', label: '12 Months' },
  { id: 'years', label: 'Years' },
];

export const ActivityProgressModal: React.FC<ActivityProgressModalProps> = ({
  activityFilter,
  onClose,
  entries,
  habits,
  selectedDate,
  template,
  onChangeTemplate,
  onOpenFullSection,
  onNavigateToActivity,
  activeDesk,
  visibility,
  isCosmicTheme = false,
  isPearlTheme = false,
}) => {
  const [timeframe, setTimeframe] = useState<ProgressTimeframe>('week');
  const [selectedBucketKey, setSelectedBucketKey] = useState<string | null>(null);
  const [viewDate, setViewDate] = useState<string>(selectedDate);
  const deskEnabled = visibility?.deskTimer !== false;

  useEffect(() => {
    setViewDate(selectedDate);
  }, [selectedDate, activityFilter]);

  const stepModalDate = (dir: -1 | 1) => {
    const deltaDays =
      timeframe === 'hours'
        ? 1
        : timeframe === 'week'
        ? 7
        : timeframe === 'weeks'
        ? 56
        : timeframe === 'months'
        ? 365
        : 365;
    setViewDate((prev) => {
      const next = shiftYmd(prev, dir * deltaDays);
      return next > selectedDate ? selectedDate : next;
    });
    setSelectedBucketKey(null);
  };

  const effectiveEntries = useMemo(
    () => buildEffectiveEntriesWithDesk(entries, activeDesk, Date.now(), deskEnabled),
    [entries, activeDesk, deskEnabled]
  );

  const activityMeta = useMemo(() => {
    if (!activityFilter) return null;
    const all = getActivityOptions(habits, visibility);
    return all.find((a) => a.id === activityFilter) || all[0];
  }, [activityFilter, habits, visibility]);

  const series = useMemo(() => {
    if (!activityFilter) return null;
    return buildProgressSeries({
      entries: effectiveEntries,
      activityFilter,
      timeframe,
      selectedDate: viewDate,
      habits,
      visibility,
    });
  }, [effectiveEntries, activityFilter, timeframe, viewDate, habits, visibility]);

  if (!activityFilter || !activityMeta || !series) return null;

  const cmp = series.periodComparison;
  const cmpBadge = formatComparisonBadgeText({
    status: cmp.comparisonStatus,
    pctChange: cmp.pctChange,
    direction: cmp.direction,
  });
  const cmpDeltaHint =
    cmp.comparisonStatus === 'comparable' && typeof cmp.diffValue === 'number'
      ? formatMetricDelta(
          cmp.diffValue,
          series.effectiveMetricKind,
          series.unitLabel,
          series.targetFrequency
        )
      : null;

  const periodTotalHeading =
    series.effectiveMetricKind === 'counter'
      ? `Period Total (${series.unitLabel})`
      : series.effectiveMetricKind === 'tick'
      ? timeframe === 'hours'
        ? 'Today Status'
        : 'Completed Frequency'
      : series.effectiveMetricKind === 'subhabits'
      ? 'Routine Progress'
      : series.effectiveMetricKind === 'events'
      ? 'Logged Events'
      : 'Period Total';

  const peakHasData = Boolean(
    series.peakBucket &&
      (series.peakBucket.value > 0 ||
        series.peakBucket.minutes > 0 ||
        series.peakBucket.eventCount > 0)
  );

  return (
    <div
      className="fixed inset-0 z-[65] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${activityMeta.label} Progress Graph`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-2xl bg-[var(--surface-elevated)] border border-zinc-700/80 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-zinc-800/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-9 h-9 rounded-xl border border-zinc-700/80 flex items-center justify-center shrink-0"
              style={{ backgroundColor: `${activityMeta.colorHex}18` }}
            >
              <BarChart3 className="w-4 h-4" style={{ color: activityMeta.colorHex }} />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-lg sm:text-xl font-bold text-white truncate">
                {activityMeta.label} Progress
              </h3>
              <p className="text-xs font-sans text-zinc-400">
                Inspect hourly, weekly, monthly &amp; yearly consistency in native units
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white transition-colors cursor-pointer"
            aria-label="Close progress modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {/* Controls: Timeframe + Quick Template Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-1 p-1 bg-zinc-950 border border-zinc-800 rounded-xl overflow-x-auto">
              {MODAL_TIMEFRAMES.map((tf) => {
                const isActive = timeframe === tf.id;
                return (
                  <button
                    key={tf.id}
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      setTimeframe(tf.id);
                      setSelectedBucketKey(null);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-all ${
                      isActive
                        ? 'bg-zinc-100 text-zinc-950 font-bold'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {tf.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1 p-1 bg-zinc-950 border border-zinc-800 rounded-xl overflow-x-auto scrollbar-none">
              {PROGRESS_TEMPLATES.map((tpl) => {
                const isActive = tpl.id === template;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      onChangeTemplate(tpl.id);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap cursor-pointer transition-all ${
                      isActive
                        ? 'bg-cyan-400 text-zinc-950 font-bold'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {tpl.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Summary Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[var(--surface-well)] border border-zinc-800/85">
              <span className="label-scandi text-zinc-400 block">{periodTotalHeading}</span>
              <span className="font-mono text-base sm:text-lg font-bold text-white tabular-nums mt-0.5 block truncate">
                {series.totalLabel}
              </span>
              {series.effectiveMetricKind === 'counter' && series.targetLabel && (
                <span className="text-[10px] font-mono text-zinc-400 mt-0.5 block">
                  Goal: {series.targetLabel}
                </span>
              )}
              {series.effectiveMetricKind === 'tick' && series.totalEvents > 0 && (
                <span className="text-[10px] font-mono text-zinc-400 mt-0.5 block">
                  {series.totalEvents} check-off{series.totalEvents === 1 ? '' : 's'} logged
                </span>
              )}
            </div>

            <div className="p-3 rounded-xl bg-[var(--surface-well)] border border-zinc-800/85">
              <span className="label-scandi text-zinc-400 block">{cmp.comparisonLabel}</span>
              <span
                className={`font-mono text-base sm:text-lg font-bold tabular-nums mt-0.5 block truncate ${
                  cmp.comparisonStatus === 'insufficient'
                    ? 'text-zinc-400 text-sm'
                    : cmp.direction === 'up'
                    ? 'text-emerald-300'
                    : cmp.direction === 'down'
                    ? 'text-rose-400'
                    : 'text-zinc-300'
                }`}
              >
                {cmp.comparisonStatus === 'new'
                  ? '↗ New'
                  : cmp.comparisonStatus === 'insufficient'
                  ? 'Not enough data'
                  : cmp.direction === 'up'
                  ? `↗ +${cmp.pctChange}%`
                  : cmp.direction === 'down'
                  ? `↘ ${cmp.pctChange}%`
                  : cmpBadge}
              </span>
              {cmpDeltaHint && (
                <span className="text-[10px] font-mono text-zinc-400 mt-0.5 block">
                  {cmpDeltaHint}
                </span>
              )}
            </div>

            <div className="p-3 rounded-xl bg-[var(--surface-well)] border border-zinc-800/85">
              <span className="label-scandi text-zinc-400 block">
                {timeframe === 'hours' ? 'Peak Hour' : 'Peak'}
              </span>
              <span
                className="font-mono text-base sm:text-lg font-bold tabular-nums mt-0.5 block truncate"
                style={{ color: activityMeta.colorHex }}
              >
                {peakHasData && series.peakBucket
                  ? `${series.peakBucket.label} (${series.peakBucket.valueLabel})`
                  : 'No data'}
              </span>
            </div>
          </div>

          {/* Chart with Easy-to-Hover Side Period Arrows */}
          <div className="flex items-stretch gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                stepModalDate(-1);
              }}
              aria-label="Previous timeframe"
              title="Previous timeframe"
              className={`w-7 sm:w-8 shrink-0 self-center h-20 sm:h-24 rounded-xl border flex items-center justify-center transition-all duration-150 active:scale-95 cursor-pointer ${
                isPearlTheme
                  ? 'bg-[#fbf7f9] border-[#e6d3dc] text-[#7a5c6d] hover:bg-[#fff1f2] hover:border-[#be123c]/70 hover:text-[#be123c]'
                  : 'bg-zinc-950/75 border-zinc-800/85 text-zinc-400 hover:bg-cyan-500/15 hover:border-cyan-400/70 hover:text-cyan-200'
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex-1 min-w-0">
              <ActivityProgressChart
                series={series}
                timeframe={timeframe}
                template={template}
                habits={habits}
                entries={effectiveEntries}
                isCosmicTheme={isCosmicTheme}
                isPearlTheme={isPearlTheme}
                viewDate={viewDate}
                selectedBucketKey={selectedBucketKey}
                onSelectBucket={(b) => setSelectedBucketKey(b.key)}
                onChangeTimeframe={(tf) => {
                  playDeskClick();
                  setTimeframe(tf);
                  setSelectedBucketKey(null);
                }}
                onNavigateToActivity={
                  onNavigateToActivity
                    ? (actId) => {
                        onClose();
                        onNavigateToActivity(actId);
                      }
                    : undefined
                }
                compact
              />
            </div>

            <button
              type="button"
              disabled={viewDate >= selectedDate}
              onClick={() => {
                playDeskClick();
                stepModalDate(1);
              }}
              aria-label="Next timeframe"
              title={viewDate >= selectedDate ? 'Already at latest period' : 'Next timeframe'}
              className={`w-7 sm:w-8 shrink-0 self-center h-20 sm:h-24 rounded-xl border flex items-center justify-center transition-all duration-150 ${
                viewDate >= selectedDate
                  ? isPearlTheme
                    ? 'bg-[#fbf7f9]/50 border-[#e6d3dc]/60 text-[#c9b0bc] cursor-default'
                    : 'bg-zinc-950/35 border-zinc-800/50 text-zinc-600 cursor-default'
                  : isPearlTheme
                  ? 'bg-[#fbf7f9] border-[#e6d3dc] text-[#7a5c6d] hover:bg-[#fff1f2] hover:border-[#be123c]/70 hover:text-[#be123c] active:scale-95 cursor-pointer'
                  : 'bg-zinc-950/75 border-zinc-800/85 text-zinc-400 hover:bg-cyan-500/15 hover:border-cyan-400/70 hover:text-cyan-200 active:scale-95 cursor-pointer'
              }`}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-zinc-800/80 bg-zinc-950/60 flex items-center justify-between gap-3">
          <span className="text-[11px] font-mono text-zinc-400">
            {(() => {
              const matched = activityFilter.startsWith('habit:')
                ? habits.find((h) => h.id === activityFilter.slice(6))
                : undefined;
              if (matched) {
                const mode = getEffectiveHabitMode(matched);
                const freqLabel = matched.targetFrequency === 'weekly' ? 'Weekly' : 'Daily';
                if (mode === 'counter') {
                  return `${freqLabel} Target: ${Math.max(1, matched.dailyTargetCount || 1).toLocaleString('en-US')} ${matched.unitLabel || 'times'}`;
                }
                if (mode === 'tick') {
                  return `${freqLabel} Check-off (0m timed)`;
                }
                if (mode === 'subhabits') {
                  const steps = matched.subHabits?.length || 0;
                  return `${freqLabel} Sub-habits · ${steps} ${steps === 1 ? 'step' : 'steps'}`;
                }
                if (matched.targetFrequency === 'weekly') {
                  return `Weekly Target: ${formatMinutesHm(Math.max(15, matched.dailyTargetMinutes || 60))}`;
                }
                return `Daily Target: ${formatMinutesHm(activityMeta.dailyTargetMinutes)}`;
              }
              return `Daily Target: ${formatMinutesHm(activityMeta.dailyTargetMinutes)}`;
            })()}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onOpenFullSection(activityFilter);
                onClose();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-400/15 border border-cyan-400/45 text-cyan-200 hover:bg-cyan-400/25 transition-colors cursor-pointer"
            >
              <span>Open in Full Progress Studio</span>
              <ArrowDownRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
