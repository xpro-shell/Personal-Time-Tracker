import { ArrowLeftRight, ChevronDown, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import React, { useState } from 'react';
import { getHabitProgressOnDate } from '../lib/habitMatching';
import {
  formatHabitModeLabel,
  formatHabitModeUnitPhrase,
  formatHabitSwitchDisplayDate,
  getEffectiveHabitMode,
  getHabitModeChangesInRange,
  getHabitModeOnDate,
  sanitizeHabitModeHistory,
} from '../lib/habitModes';
import {
  ActivityFilterId,
  formatHoursDecimal,
  formatMinutesHm,
  ProgressBucket,
  ProgressSeriesResult,
  ProgressTemplateId,
  ProgressTimeframe,
} from '../lib/progressAnalytics';
import { CustomHabit, TimeEntry } from '../types/tracker';
import { formatLocalYMD } from './DateNavigator';

interface ActivityProgressChartProps {
  series: ProgressSeriesResult;
  timeframe: ProgressTimeframe;
  template?: ProgressTemplateId;
  habits?: CustomHabit[];
  entries?: TimeEntry[];
  selectedBucketKey: string | null;
  onSelectBucket: (bucket: ProgressBucket) => void;
  onSelectActivity?: (activityId: ActivityFilterId) => void;
  onChangeTimeframe?: (tf: ProgressTimeframe) => void;
  compact?: boolean;
  isCosmicTheme?: boolean;
  isPearlTheme?: boolean;
  viewDate?: string;
  nowMs?: number;
}

export const PROGRESS_TEMPLATES: Array<{
  id: ProgressTemplateId;
  name: string;
  tagline: string;
}> = [
  {
    id: 'clean-bars',
    name: 'Minimal Bars',
    tagline: 'Simple & accurate bars with goal line',
  },
  {
    id: 'growth-cards',
    name: 'Growth Cards',
    tagline: 'Activity pace, consistency & progress bars',
  },
  {
    id: 'studio-matrix',
    name: 'Studio Matrix',
    tagline: 'Multi-activity density heatmap grid',
  },
];

function formatBucketValue(minutes: number, timeframe: ProgressTimeframe): string {
  if (minutes <= 0) return '0m';
  if (timeframe === 'hours') return `${minutes}m`;
  if (minutes < 60) return `${minutes}m`;
  return formatHoursDecimal(minutes);
}

function addDaysToYmd(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y || 1970, (m || 1) - 1, (d || 1) + deltaDays);
  return formatLocalYMD(dt);
}

function getBucketCalendarBounds(
  bucket: ProgressBucket,
  timeframe: ProgressTimeframe,
  viewYmd: string
): { startYmd: string; endYmd: string } | null {
  if (timeframe === 'hours') {
    return { startYmd: viewYmd, endYmd: viewYmd };
  }
  if (timeframe === 'week' && /^\d{4}-\d{2}-\d{2}$/.test(bucket.key)) {
    return { startYmd: bucket.key, endYmd: bucket.key };
  }
  if (timeframe === 'weeks' && /^\d{4}-\d{2}-\d{2}$/.test(bucket.key)) {
    return { startYmd: bucket.key, endYmd: addDaysToYmd(bucket.key, 6) };
  }
  if (timeframe === 'months' && /^\d{4}-\d{1,2}$/.test(bucket.key)) {
    const [yr, mo] = bucket.key.split('-').map(Number);
    const start = formatLocalYMD(new Date(yr, mo - 1, 1));
    const end = formatLocalYMD(new Date(yr, mo, 0));
    return { startYmd: start, endYmd: end };
  }
  if (timeframe === 'years' && /^\d{4}$/.test(bucket.key)) {
    return { startYmd: `${bucket.key}-01-01`, endYmd: `${bucket.key}-12-31` };
  }
  return null;
}

export const ActivityProgressChart: React.FC<ActivityProgressChartProps> = ({
  series,
  timeframe,
  template = 'clean-bars',
  habits = [],
  entries = [],
  selectedBucketKey,
  onSelectBucket,
  onSelectActivity,
  compact = false,
  isCosmicTheme = false,
  isPearlTheme = false,
  viewDate,
  nowMs,
}) => {
  const [conversionNoteOpen, setConversionNoteOpen] = useState(false);

  const { activity, buckets, maxBucketMinutes, activityCards, activityMatrix } = series;
  const targetRefMins = buckets[0]?.targetMinutes || 60;
  const chartCeilingMins = Math.max(targetRefMins, maxBucketMinutes, 60);

  const effectiveNow = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
  const nowDateObj = new Date(effectiveNow);
  const todayYmd = formatLocalYMD(nowDateObj);
  const effectiveViewDate = viewDate || todayYmd;
  const nowHour = nowDateObj.getHours();
  const nowMonthKey = `${nowDateObj.getFullYear()}-${nowDateObj.getMonth() + 1}`;
  const nowYearKey = String(nowDateObj.getFullYear());
  const isViewingTodayHours = timeframe === 'hours' && effectiveViewDate === todayYmd;

  // Conversion history metadata if currently viewing a specific habit
  const selectedHabit = activity.id.startsWith('habit:')
    ? habits.find((h) => h.id === activity.id.slice(6))
    : undefined;
  const selectedModeHistory = sanitizeHabitModeHistory(selectedHabit?.modeHistory);
  const hasConversionHistory = Boolean(selectedHabit && selectedModeHistory.length > 0);
  const latestSwitch = hasConversionHistory
    ? selectedModeHistory[selectedModeHistory.length - 1]
    : null;
  const currentHabitMode = selectedHabit ? getEffectiveHabitMode(selectedHabit) : 'timed';

  const firstBounds = buckets[0]
    ? getBucketCalendarBounds(buckets[0], timeframe, effectiveViewDate)
    : null;
  const lastBounds = buckets[buckets.length - 1]
    ? getBucketCalendarBounds(buckets[buckets.length - 1], timeframe, effectiveViewDate)
    : null;
  const visibleStartYmd = firstBounds?.startYmd || effectiveViewDate;
  const visibleEndYmd = lastBounds?.endYmd || effectiveViewDate;
  const changesInRange =
    selectedHabit && hasConversionHistory
      ? getHabitModeChangesInRange(selectedHabit, visibleStartYmd, visibleEndYmd)
      : [];

  const nonTimedHabitProgress =
    selectedHabit && (currentHabitMode === 'tick' || currentHabitMode === 'counter') && entries.length > 0
      ? getHabitProgressOnDate(selectedHabit, entries, effectiveViewDate, habits, null, effectiveNow)
      : null;

  const isBucketUpcoming = (bucket: ProgressBucket): boolean => {
    if (!isViewingTodayHours) return false;
    if (!bucket.key.startsWith('h_')) return false;
    const hNum = parseInt(bucket.key.slice(2), 10);
    return Number.isFinite(hNum) && hNum > nowHour;
  };

  const isBucketToday = (bucket: ProgressBucket): boolean => {
    if (timeframe === 'hours') {
      return isViewingTodayHours && bucket.key === `h_${nowHour}`;
    }
    if (timeframe === 'week') {
      return bucket.key === todayYmd;
    }
    if (timeframe === 'weeks') {
      const endYmd = addDaysToYmd(bucket.key, 6);
      return todayYmd >= bucket.key && todayYmd <= endYmd;
    }
    if (timeframe === 'months') {
      return bucket.key === nowMonthKey;
    }
    return bucket.key === nowYearKey;
  };

  const activeBucket =
    buckets.find((b) => b.key === selectedBucketKey) ||
    buckets.find((b) => isBucketToday(b)) ||
    buckets.find((b) => b.isCurrent) ||
    buckets[buckets.length - 1];

  const activeIsUpcoming = activeBucket ? isBucketUpcoming(activeBucket) : false;
  const activeIsToday = activeBucket ? isBucketToday(activeBucket) : false;

  const activeBucketBounds = activeBucket
    ? getBucketCalendarBounds(activeBucket, timeframe, effectiveViewDate)
    : null;
  const activeBucketModePhase =
    selectedHabit && hasConversionHistory && activeBucketBounds
      ? getHabitModeOnDate(selectedHabit, activeBucketBounds.endYmd)
      : null;
  const activeBucketSwitches =
    selectedHabit && hasConversionHistory && activeBucketBounds && timeframe !== 'hours'
      ? getHabitModeChangesInRange(
          selectedHabit,
          activeBucketBounds.startYmd,
          activeBucketBounds.endYmd
        )
      : [];

  const renderConversionDisclosureBanner = () => {
    if (!hasConversionHistory || !latestSwitch || !selectedHabit) return null;
    const toggleLabel =
      changesInRange.length > 0
        ? `Converted to ${formatHabitModeLabel(currentHabitMode)} · ${formatHabitSwitchDisplayDate(latestSwitch.date)}`
        : `Now ${formatHabitModeLabel(currentHabitMode)} · Switched ${formatHabitSwitchDisplayDate(latestSwitch.date)}`;

    return (
      <div className="space-y-1.5">
        <button
          type="button"
          onClick={() => setConversionNoteOpen((prev) => !prev)}
          aria-expanded={conversionNoteOpen}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono transition-colors cursor-pointer ${
            isPearlTheme
              ? 'bg-[#fff5f8] border-[#e6d3dc] text-[#5b3f50] hover:border-[#be123c]/50 hover:text-[#2b1624]'
              : 'bg-zinc-900/80 border-zinc-700/80 text-zinc-300 hover:border-cyan-400/50 hover:text-white'
          }`}
        >
          <ArrowLeftRight className="w-3 h-3 text-cyan-400 shrink-0" />
          <span>{toggleLabel}</span>
          <ChevronDown
            className={`w-3 h-3 opacity-75 transition-transform duration-150 ${
              conversionNoteOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {conversionNoteOpen && (
          <div
            className={`px-3 py-2 rounded-xl border text-[11px] font-sans leading-relaxed ${
              isPearlTheme
                ? 'bg-[#fbf7f9] border-[#e6d3dc] text-[#5b3f50]'
                : 'bg-zinc-950/75 border-zinc-800 text-zinc-300'
            }`}
          >
            Tracked as{' '}
            <span className="font-semibold text-white">
              {formatHabitModeLabel(latestSwitch.from)}
            </span>{' '}
            ({formatHabitModeUnitPhrase(latestSwitch.from)}) before{' '}
            <span className="font-mono font-semibold text-cyan-300">
              {formatHabitSwitchDisplayDate(latestSwitch.date)}
            </span>
            , then converted to{' '}
            <span className="font-semibold text-emerald-300">
              {formatHabitModeLabel(latestSwitch.to)}
            </span>
            . Past logged hours remain intact on earlier days.
          </div>
        )}
      </div>
    );
  };

  // Growth Cards Template View
  if (template === 'growth-cards') {
    const cardsToRender = activityCards || [];
    if (cardsToRender.length === 0) {
      return (
        <div
          className={`py-10 px-4 text-center rounded-xl border space-y-1.5 ${
            isPearlTheme
              ? 'bg-[var(--surface-well)] border-[#f0e2e9]'
              : isCosmicTheme
              ? 'bg-[#060916]/60 border-violet-400/25'
              : 'bg-[var(--surface-well)] border-zinc-800/85'
          }`}
        >
          <p className="text-sm font-medium text-zinc-200">No activities enabled to display</p>
          <p className="text-xs font-sans text-zinc-400">
            Enable an activity or add a custom habit in Settings.
          </p>
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {hasConversionHistory && renderConversionDisclosureBanner()}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {cardsToRender.map((card) => {
            const isSelectedCard = card.activity.id === activity.id;
            const matchedHabit = card.activity.id.startsWith('habit:')
              ? habits.find((h) => h.id === card.activity.id.slice(6))
              : undefined;
            const cardHabitMode = matchedHabit ? getEffectiveHabitMode(matchedHabit) : 'timed';
            const cardHistory = sanitizeHabitModeHistory(matchedHabit?.modeHistory);
            const cardSwitch = cardHistory[cardHistory.length - 1];
            const isNonTimedHabit = cardHabitMode === 'tick' || cardHabitMode === 'counter';
            const nonTimedProg =
              matchedHabit && isNonTimedHabit && entries.length > 0
                ? getHabitProgressOnDate(matchedHabit, entries, effectiveViewDate, habits, null, effectiveNow)
                : null;

            const cardBarPct = nonTimedProg
              ? cardHabitMode === 'tick'
                ? nonTimedProg.completed
                  ? 100
                  : 0
                : Math.min(100, Math.round((nonTimedProg.completedCount / Math.max(1, nonTimedProg.targetCount)) * 100))
              : Math.min(100, Math.max(0, card.pct));

            return (
              <button
                key={card.activity.id}
                type="button"
                onClick={() => onSelectActivity?.(card.activity.id)}
                className={`text-left p-4 rounded-xl border transition-all duration-150 space-y-2.5 cursor-pointer ${
                  isSelectedCard
                    ? isPearlTheme
                      ? 'bg-[#fff5f8] border-[#be123c]/70 ring-1 ring-[#be123c]/30'
                      : 'bg-[var(--surface-panel)] border-cyan-400/70 ring-1 ring-cyan-400/35'
                    : isPearlTheme
                    ? 'bg-[var(--surface-well)] border-[#f0e2e9] hover:border-[#be123c]/40'
                    : 'bg-[var(--surface-well)] border-zinc-800/85 hover:border-zinc-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: card.activity.colorHex }}
                    />
                    <span className="text-xs font-semibold text-white truncate">
                      {card.activity.label}
                    </span>
                  </div>

                  {cardSwitch ? (
                    <span
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-zinc-900/90 border border-zinc-700/80 text-[10px] font-mono text-zinc-300 shrink-0"
                      title={`Converted from ${formatHabitModeLabel(cardSwitch.from)} to ${formatHabitModeLabel(cardSwitch.to)} on ${formatHabitSwitchDisplayDate(cardSwitch.date)}`}
                    >
                      <ArrowLeftRight className="w-2.5 h-2.5 text-cyan-400" />
                      <span>{formatHabitModeLabel(cardSwitch.to)}</span>
                    </span>
                  ) : (
                    <span className="text-[11px] font-mono font-bold tabular-nums text-zinc-200 shrink-0">
                      {cardBarPct}%
                    </span>
                  )}
                </div>

                {/* Primary Value Row */}
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className="font-mono text-lg font-bold tabular-nums leading-none"
                    style={{ color: card.activity.colorHex }}
                  >
                    {nonTimedProg
                      ? cardHabitMode === 'counter'
                        ? `${nonTimedProg.completedCount.toLocaleString()} ${matchedHabit?.unitLabel || 'units'}`
                        : nonTimedProg.completed
                        ? 'Done'
                        : 'Pending'
                      : formatMinutesHm(card.currentMinutes)}
                  </span>
                  <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                    {nonTimedProg
                      ? cardHabitMode === 'counter'
                        ? `/ ${nonTimedProg.targetCount.toLocaleString()} ${matchedHabit?.unitLabel || 'units'}`
                        : nonTimedProg.frequency === 'weekly'
                        ? 'Weekly tick'
                        : 'Daily tick'
                      : `Target ${formatMinutesHm(card.targetMinutes)}`}
                  </span>
                </div>

                {/* Bounded 0-100% Progress Bar */}
                <div className="h-1.5 w-full rounded-full bg-zinc-900/90 overflow-hidden border border-zinc-800/80">
                  <div
                    className="h-full rounded-full progress-stripe-overlay transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.max(0, cardBarPct))}%`,
                      backgroundColor: card.activity.colorHex,
                    }}
                  />
                </div>

                {/* Footer Row */}
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-zinc-400 tabular-nums">
                  {nonTimedProg ? (
                    <span>
                      {cardSwitch
                        ? `Past timed: ${formatMinutesHm(card.currentMinutes)}`
                        : cardHabitMode === 'counter'
                        ? `${cardBarPct}% of ${nonTimedProg.frequency} goal`
                        : nonTimedProg.completed
                        ? 'Completed'
                        : 'Not done yet'}
                    </span>
                  ) : (
                    <span>
                      {card.daysHit} / {card.totalDays}d hit
                    </span>
                  )}

                  {!isNonTimedHabit && card.currentMinutes > 0 && (
                    <span
                      className={`inline-flex items-center gap-0.5 font-semibold ${
                        card.direction === 'up'
                          ? 'text-emerald-400'
                          : card.direction === 'down'
                          ? 'text-rose-400'
                          : 'text-zinc-400'
                      }`}
                    >
                      {card.direction === 'up' && <TrendingUp className="w-3 h-3" />}
                      {card.direction === 'down' && <TrendingDown className="w-3 h-3" />}
                      <span>
                        {card.pctChange === null
                          ? 'New'
                          : `${card.pctChange > 0 ? '+' : ''}${card.pctChange}%`}
                      </span>
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // Studio Matrix Template View
  if (template === 'studio-matrix') {
    const matrix = activityMatrix;
    const cols = matrix?.columns || [];
    const rows = matrix?.rows || [];

    if (rows.length === 0 || cols.length === 0) {
      return (
        <div
          className={`py-10 px-4 text-center rounded-xl border space-y-1.5 ${
            isPearlTheme
              ? 'bg-[var(--surface-well)] border-[#f0e2e9]'
              : isCosmicTheme
              ? 'bg-[#060916]/60 border-violet-400/25'
              : 'bg-[var(--surface-well)] border-zinc-800/85'
          }`}
        >
          <p className="text-sm font-medium text-zinc-200">No matrix data in this view</p>
          <p className="text-xs font-sans text-zinc-400">
            Try switching timeframes or logging an activity first.
          </p>
        </div>
      );
    }

    const intensityOpacity: Record<0 | 1 | 2 | 3 | 4, string> = {
      0: '0',
      1: '0.28',
      2: '0.52',
      3: '0.76',
      4: '1',
    };

    return (
      <div className="space-y-3">
        {hasConversionHistory && renderConversionDisclosureBanner()}

        <div
          className={`rounded-xl border p-3.5 sm:p-4 space-y-3 ${
            isPearlTheme
              ? 'bg-[var(--surface-well)] border-[#f0e2e9]'
              : isCosmicTheme
              ? 'bg-[#060916]/60 border-violet-400/25'
              : 'bg-[var(--surface-well)] border-zinc-800/90'
          }`}
        >
          {/* Matrix Header Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-white">{matrix.scopeLabel} Density Matrix</span>
              {matrix.periodComparison.pctChange !== null && (
                <span
                  className={`text-[11px] font-mono px-1.5 py-0.5 rounded border ${
                    matrix.periodComparison.direction === 'up'
                      ? 'text-emerald-300 border-emerald-500/35 bg-emerald-500/10'
                      : matrix.periodComparison.direction === 'down'
                      ? 'text-rose-300 border-rose-500/35 bg-rose-500/10'
                      : 'text-zinc-400 border-zinc-700 bg-zinc-900/60'
                  }`}
                >
                  {matrix.periodComparison.pctChange > 0 ? '+' : ''}
                  {matrix.periodComparison.pctChange}% vs {matrix.periodComparison.label}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 text-[10px] font-mono text-zinc-400">
              <span>Less</span>
              {([0, 1, 2, 3, 4] as const).map((lvl) => (
                <span
                  key={lvl}
                  aria-hidden="true"
                  className="w-2.5 h-2.5 rounded-[3px] border border-zinc-700/60"
                  style={{
                    backgroundColor:
                      lvl === 0 ? 'var(--chart-cell-empty)' : activity.colorHex,
                    opacity: lvl === 0 ? 1 : Number(intensityOpacity[lvl]),
                  }}
                />
              ))}
              <span>More</span>
            </div>
          </div>

          {/* Scrollable Grid */}
          <div className="overflow-x-auto pb-1">
            <div className="min-w-[520px] space-y-1.5">
              {/* Column Header Row */}
              <div className="flex items-center gap-2">
                <div className="w-32 sm:w-36 shrink-0 text-[10px] font-mono text-zinc-500 uppercase tracking-wider">
                  Activity
                </div>
                <div
                  className="flex-1 grid gap-1"
                  style={{
                    gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr))`,
                  }}
                >
                  {cols.map((col, idx) => (
                    <div
                      key={col.key}
                      className={`text-center text-[9px] font-mono tabular-nums truncate ${
                        col.isCurrent ? 'text-cyan-300 font-bold' : 'text-zinc-500'
                      }`}
                      title={col.subLabel}
                    >
                      {cols.length > 20 ? (idx % 3 === 0 || col.isCurrent ? col.label : '') : col.label}
                    </div>
                  ))}
                </div>
                <div className="w-16 shrink-0 text-right text-[10px] font-mono text-zinc-500 uppercase tracking-wider">
                  Total
                </div>
              </div>

              {/* Rows */}
              {rows.map((row) => {
                const isRowSelected = row.activity.id === activity.id;
                const rowHabit = row.activity.id.startsWith('habit:')
                  ? habits.find((h) => h.id === row.activity.id.slice(6))
                  : undefined;
                const rowHistory = sanitizeHabitModeHistory(rowHabit?.modeHistory);
                return (
                  <div
                    key={row.activity.id}
                    className={`flex items-center gap-2 px-1.5 py-1 rounded-lg transition-colors ${
                      isRowSelected
                        ? isPearlTheme
                          ? 'bg-[#fff5f8] ring-1 ring-[#be123c]/35'
                          : 'bg-zinc-900/90 ring-1 ring-cyan-400/40'
                        : 'hover:bg-zinc-900/45'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectActivity?.(row.activity.id)}
                      className="w-32 sm:w-36 shrink-0 flex items-center gap-1.5 text-left min-w-0 cursor-pointer"
                      title={`Filter to ${row.activity.label}`}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: row.activity.colorHex }}
                      />
                      <span className="text-[11px] font-medium text-zinc-200 truncate">
                        {row.activity.label}
                      </span>
                      {rowHistory.length > 0 && (
                        <ArrowLeftRight
                          className="w-2.5 h-2.5 text-cyan-400 shrink-0"
                          aria-label="Converted habit"
                        />
                      )}
                    </button>

                    <div
                      className="flex-1 grid gap-1"
                      style={{
                        gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr))`,
                      }}
                    >
                      {row.cells.map((cell, cIdx) => {
                        const col = cols[cIdx];
                        const matchingBucket = buckets.find((b) => b.key === col?.key);
                        return (
                          <button
                            key={cell.key}
                            type="button"
                            onClick={() => {
                              onSelectActivity?.(row.activity.id);
                              if (matchingBucket) onSelectBucket(matchingBucket);
                            }}
                            title={`${row.activity.label} · ${col?.subLabel || cell.key}: ${formatMinutesHm(cell.minutes)}`}
                            className={`h-4 sm:h-5 rounded-[4px] border transition-transform hover:scale-105 cursor-pointer ${
                              col?.isCurrent
                                ? 'border-cyan-400/70'
                                : 'border-zinc-800/70'
                            }`}
                            style={{
                              backgroundColor:
                                cell.intensity === 0
                                  ? 'var(--chart-cell-empty)'
                                  : row.activity.colorHex,
                              opacity:
                                cell.intensity === 0 ? 1 : Number(intensityOpacity[cell.intensity]),
                            }}
                          />
                        );
                      })}
                    </div>

                    <div className="w-16 shrink-0 text-right font-mono text-[11px] font-semibold text-zinc-200 tabular-nums">
                      {formatMinutesHm(row.totalMinutes)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Minimal Bars Empty State (aware of converted or non-timed habits)
  if (buckets.length === 0 || series.totalMinutes === 0) {
    return (
      <div
        className={`py-8 px-4 text-center rounded-xl border space-y-2.5 ${
          isPearlTheme
            ? 'bg-[var(--surface-well)] border-[#f0e2e9]'
            : isCosmicTheme
            ? 'bg-[#060916]/60 border-violet-400/25'
            : 'bg-[var(--surface-well)] border-zinc-800/85'
        }`}
      >
        {nonTimedHabitProgress ? (
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-mono text-emerald-400">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {currentHabitMode === 'counter'
                  ? `Counter · ${nonTimedHabitProgress.completedCount.toLocaleString()} / ${nonTimedHabitProgress.targetCount.toLocaleString()} ${selectedHabit?.unitLabel || 'units'}`
                  : nonTimedHabitProgress.completed
                  ? 'Tick check-off completed'
                  : 'Tick habit · 0 timed minutes'}
              </span>
            </div>
            <p className="text-sm font-medium text-zinc-200">
              {selectedHabit?.name} tracks as {formatHabitModeLabel(currentHabitMode)}
            </p>
            <p className="text-xs font-sans text-zinc-400">
              Non-timed logs record 0 timed hours so daily time graphs stay accurate. Switch to Growth Cards or Week view to see history.
            </p>
          </div>
        ) : (
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-zinc-200">No time logged in this period</p>
            <p className="text-xs font-sans text-zinc-400">
              Switch dates, pick All Activities, or track time on the Desk tab.
            </p>
          </div>
        )}

        {hasConversionHistory && (
          <div className="pt-1 flex flex-col items-center">
            {renderConversionDisclosureBanner()}
          </div>
        )}
      </div>
    );
  }

  const barAreaHeight = timeframe === 'hours' ? (compact ? 116 : 138) : compact ? 140 : 185;

  return (
    <div className="space-y-3">
      {/* Calm Selected Bucket Line + Legend + Conversion Pill */}
      {activeBucket && (
        <div
          className={`flex flex-col gap-2 px-4 py-3 rounded-xl border text-xs transition-colors ${
            isPearlTheme
              ? 'bg-[var(--surface-well)] border-[#f0e2e9]'
              : isCosmicTheme
              ? 'bg-[#060916]/60 border-violet-400/25'
              : 'bg-[#0b0e16]/85 border-zinc-800/90'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: activity.colorHex }}
              />
              <span className="font-semibold text-white truncate">{activeBucket.subLabel}</span>
              {activeIsToday && (
                <>
                  <span aria-hidden="true" className="text-zinc-600">·</span>
                  <span className="font-mono font-semibold text-emerald-400">Today</span>
                </>
              )}
              <span aria-hidden="true" className="text-zinc-600">·</span>
              {activeIsUpcoming ? (
                <span className="font-mono font-medium text-zinc-400">Upcoming</span>
              ) : (
                <span className="font-mono font-bold tabular-nums" style={{ color: activity.colorHex }}>
                  {formatMinutesHm(activeBucket.minutes)}
                </span>
              )}

              {activeBucketModePhase && hasConversionHistory && timeframe !== 'hours' && (
                <span className="px-1.5 py-0.5 rounded bg-zinc-900/80 border border-zinc-700/80 text-[10px] font-mono text-zinc-300">
                  {activeBucketSwitches.length > 0
                    ? `Switched ${formatHabitModeLabel(activeBucketSwitches[activeBucketSwitches.length - 1].from)} → ${formatHabitModeLabel(activeBucketSwitches[activeBucketSwitches.length - 1].to)}`
                    : `${formatHabitModeLabel(activeBucketModePhase)} phase`}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {activity.id === 'all' && activeBucket.minutes > 0 && (
                <div className="hidden sm:flex flex-wrap items-center gap-2.5 text-[11px] font-mono tabular-nums text-zinc-300 border-r border-zinc-800 pr-3">
                  {activeBucket.breakdown.study > 0 && (
                    <span className="text-emerald-300">
                      Study {formatMinutesHm(activeBucket.breakdown.study)}
                    </span>
                  )}
                  {activeBucket.breakdown.sleep > 0 && (
                    <span className="text-indigo-300">
                      Sleep {formatMinutesHm(activeBucket.breakdown.sleep)}
                    </span>
                  )}
                  {activeBucket.breakdown.habit > 0 && (
                    <span className="text-purple-300">
                      Habits {formatMinutesHm(activeBucket.breakdown.habit)}
                    </span>
                  )}
                  {activeBucket.breakdown.life > 0 && (
                    <span className="text-pink-300">
                      Life {formatMinutesHm(activeBucket.breakdown.life)}
                    </span>
                  )}
                  {activeBucket.breakdown.break > 0 && (
                    <span className="text-amber-300">
                      Break {formatMinutesHm(activeBucket.breakdown.break)}
                    </span>
                  )}
                </div>
              )}

              {/* Tiny Legend: Selected & Today */}
              <div className="flex items-center gap-3 text-[11px] font-mono text-zinc-400 shrink-0">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                    style={{ backgroundColor: activity.colorHex }}
                  />
                  <span>Selected</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="w-2.5 h-2.5 rounded-[3px] border-2 border-emerald-400 shrink-0"
                  />
                  <span>Today</span>
                </span>
              </div>
            </div>
          </div>

          {hasConversionHistory && renderConversionDisclosureBanner()}
        </div>
      )}

      {/* Minimal Bars Chart */}
      <div
        className={`relative rounded-xl bg-[var(--surface-well)] border border-zinc-800/90 p-3 sm:p-4 ${
          timeframe === 'hours' ? (compact ? 'pt-5' : 'pt-6') : compact ? 'pt-6' : 'pt-7'
        }`}
      >
        {/* Faint 60m / Goal guide line */}
        {chartCeilingMins > 0 && (
          <div
            className="pointer-events-none absolute left-4 right-4 border-t border-dashed border-zinc-700/75 z-0 flex justify-end"
            style={{
              bottom: `${
                44 + Math.min(1, targetRefMins / chartCeilingMins) * barAreaHeight
              }px`,
            }}
          >
            <span className="text-[10px] font-mono text-zinc-400 bg-[var(--surface-well)] px-1.5 -mt-2.5 rounded">
              {timeframe === 'hours' ? '60m' : `Goal ${formatMinutesHm(targetRefMins)}`}
            </span>
          </div>
        )}

        <div
          className={`relative z-10 grid items-end gap-1 sm:gap-1.5 ${
            timeframe === 'hours'
              ? compact
                ? 'h-[144px]'
                : 'h-[168px]'
              : compact
              ? 'h-[168px]'
              : 'h-[218px]'
          }`}
          style={{
            gridTemplateColumns: `repeat(${buckets.length}, minmax(0, 1fr))`,
          }}
        >
          {buckets.map((bucket) => {
            const upcoming = isBucketUpcoming(bucket);
            const isToday = isBucketToday(bucket);
            const isSelected = activeBucket?.key === bucket.key;
            const heightPct =
              bucket.minutes > 0
                ? Math.max(7, Math.round((bucket.minutes / chartCeilingMins) * 100))
                : upcoming
                ? 4
                : 3;
            const isAll = activity.id === 'all' && bucket.minutes > 0;
            const total = Math.max(1, bucket.minutes);
            const hourNum = bucket.key.startsWith('h_') ? Number(bucket.label) : -1;
            const compactHourRange =
              hourNum >= 0
                ? `${String(hourNum).padStart(2, '0')}:00-${String((hourNum + 1) % 24).padStart(2, '0')}:00`
                : bucket.subLabel;

            const bucketBounds = getBucketCalendarBounds(bucket, timeframe, effectiveViewDate);
            const bucketSwitches =
              selectedHabit && hasConversionHistory && bucketBounds && timeframe !== 'hours'
                ? getHabitModeChangesInRange(
                    selectedHabit,
                    bucketBounds.startYmd,
                    bucketBounds.endYmd
                  )
                : [];
            const switchNote =
              bucketSwitches.length > 0
                ? ` · Switched ${formatHabitModeLabel(bucketSwitches[bucketSwitches.length - 1].from)} → ${formatHabitModeLabel(bucketSwitches[bucketSwitches.length - 1].to)}`
                : '';

            const barTooltip = upcoming
              ? `${compactHourRange} · Upcoming`
              : timeframe === 'hours'
              ? `${compactHourRange} · ${bucket.minutes}m${isToday ? ' · Today' : ''}`
              : `${bucket.subLabel}: ${formatMinutesHm(bucket.minutes)}${isToday ? ' · Today' : ''}${switchNote}`;

            return (
              <button
                key={bucket.key}
                type="button"
                onClick={() => onSelectBucket(bucket)}
                onMouseEnter={() => onSelectBucket(bucket)}
                onFocus={() => onSelectBucket(bucket)}
                className="group h-full flex flex-col justify-end items-center gap-1.5 cursor-pointer focus:outline-none min-w-0"
                title={barTooltip}
                aria-label={barTooltip}
              >
                {/* Value label above bar */}
                <span
                  className={`text-[9px] sm:text-[10px] font-mono tabular-nums transition-opacity leading-none whitespace-nowrap ${
                    bucket.minutes === 0
                      ? 'opacity-0'
                      : isSelected || buckets.length <= 12
                      ? 'opacity-100 text-zinc-200 font-semibold'
                      : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 text-zinc-200 font-semibold'
                  }`}
                >
                  {formatBucketValue(bucket.minutes, timeframe)}
                </span>

                {/* Bar track: Selected = filled accent colour; Today = outlined emerald ring; both cues shown when identical */}
                <div
                  className={`w-full max-w-[34px] rounded-t-md transition-all duration-150 overflow-hidden flex flex-col-reverse relative ${
                    upcoming
                      ? 'bg-zinc-900/35 border border-dashed border-zinc-800/60 opacity-50'
                      : bucket.minutes === 0
                      ? isSelected
                        ? isPearlTheme
                          ? 'bg-[#be123c]/20 border border-[#be123c]/80'
                          : 'bg-cyan-400/20 border border-cyan-400/80'
                        : 'bg-zinc-900/75 border border-zinc-800/70'
                      : isSelected
                      ? 'opacity-100'
                      : 'opacity-65 group-hover:opacity-95'
                  } ${
                    isToday
                      ? 'ring-2 ring-emerald-400 ring-offset-2 ring-offset-[var(--surface-well)]'
                      : ''
                  }`}
                  style={{
                    height: `${heightPct}%`,
                    background:
                      bucket.minutes > 0 && !isAll
                        ? isSelected
                          ? activity.colorHex
                          : `${activity.colorHex}b3`
                        : undefined,
                  }}
                >
                  {isAll && (
                    <>
                      {bucket.breakdown.study > 0 && (
                        <div
                          style={{
                            height: `${(bucket.breakdown.study / total) * 100}%`,
                            backgroundColor: '#34d399',
                          }}
                        />
                      )}
                      {bucket.breakdown.sleep > 0 && (
                        <div
                          style={{
                            height: `${(bucket.breakdown.sleep / total) * 100}%`,
                            backgroundColor: '#818cf8',
                          }}
                        />
                      )}
                      {bucket.breakdown.habit > 0 && (
                        <div
                          style={{
                            height: `${(bucket.breakdown.habit / total) * 100}%`,
                            backgroundColor: '#c084fc',
                          }}
                        />
                      )}
                      {bucket.breakdown.life > 0 && (
                        <div
                          style={{
                            height: `${(bucket.breakdown.life / total) * 100}%`,
                            backgroundColor: '#f472b6',
                          }}
                        />
                      )}
                      {bucket.breakdown.break > 0 && (
                        <div
                          style={{
                            height: `${(bucket.breakdown.break / total) * 100}%`,
                            backgroundColor: '#fbbf24',
                          }}
                        />
                      )}
                    </>
                  )}
                </div>

                {/* X-axis label + Selected pill + Today / Conversion tag */}
                <div className="flex flex-col items-center gap-0.5 leading-none h-6 w-full min-w-0">
                  <span
                    className={`text-[9px] sm:text-[10px] font-mono tabular-nums leading-none truncate max-w-full px-1 py-0.5 rounded ${
                      isSelected
                        ? isPearlTheme
                          ? 'bg-[#be123c] text-[#ffffff] font-bold'
                          : 'bg-cyan-400/20 text-cyan-200 font-bold'
                        : isToday
                        ? 'text-emerald-400 font-semibold'
                        : upcoming
                        ? 'text-zinc-600'
                        : 'text-zinc-400 group-hover:text-zinc-200'
                    }`}
                  >
                    {timeframe === 'hours' && buckets.length === 24
                      ? Number(bucket.label) % 3 === 0 || isSelected || isToday
                        ? bucket.label
                        : ''
                      : bucket.label}
                  </span>
                  <div className="h-2.5 flex items-center justify-center gap-0.5 relative overflow-visible">
                    {bucketSwitches.length > 0 && (
                      <ArrowLeftRight
                        className="w-2.5 h-2.5 text-cyan-400 shrink-0"
                        aria-label="Habit tracking mode converted"
                      />
                    )}
                    {isToday && (
                      <span className="text-[8px] font-mono font-semibold text-emerald-400 leading-none whitespace-nowrap">
                        Today
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
