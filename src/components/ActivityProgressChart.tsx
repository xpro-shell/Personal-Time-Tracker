import { ArrowLeft, ArrowLeftRight, CalendarRange, CheckSquare, ChevronDown, ListChecks, TrendingDown, TrendingUp } from 'lucide-react';
import React, { useState } from 'react';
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
  formatComparisonBadgeText,
  formatHoursDecimal,
  formatMetricDelta,
  formatMinutesHm,
  formatNumberCompact,
  ProgressBucket,
  ProgressMetricKind,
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
  onNavigateToActivity?: (activityId: ActivityFilterId) => void;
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

function formatDurationBucketValue(minutes: number, timeframe: ProgressTimeframe): string {
  if (minutes <= 0) return '0m';
  if (timeframe === 'hours') return `${minutes}m`;
  if (minutes < 60) return `${minutes}m`;
  return formatHoursDecimal(minutes);
}

function formatBarTopValue(
  bucket: ProgressBucket,
  metricKind: ProgressMetricKind,
  timeframe: ProgressTimeframe,
  targetFrequency: 'daily' | 'weekly'
): string {
  const hasAny = bucket.value > 0 || bucket.minutes > 0 || bucket.eventCount > 0;
  if (!hasAny) return '';
  if (metricKind === 'duration') {
    return formatDurationBucketValue(bucket.minutes, timeframe);
  }
  if (metricKind === 'counter') {
    return formatNumberCompact(bucket.value);
  }
  if (metricKind === 'tick') {
    if (timeframe === 'hours') {
      return `${bucket.eventCount}x`;
    }
    if (timeframe === 'week' || (targetFrequency === 'weekly' && timeframe === 'weeks')) {
      return bucket.eventCount > 1 ? `${bucket.eventCount}x` : '✓';
    }
    return `${bucket.value}/${bucket.targetValue}`;
  }
  if (metricKind === 'subhabits') {
    const pct = bucket.subHabitPct ?? bucket.value;
    return `${pct}%`;
  }
  return `${bucket.eventCount}x`;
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
  selectedBucketKey,
  onSelectBucket,
  onSelectActivity,
  onChangeTimeframe,
  onNavigateToActivity,
  compact = false,
  isCosmicTheme = false,
  isPearlTheme = false,
  viewDate,
  nowMs,
}) => {
  const [conversionNoteOpen, setConversionNoteOpen] = useState(false);

  const {
    activity,
    effectiveMetricKind,
    targetFrequency,
    unitLabel,
    buckets,
    maxBucketValue,
    activityCards,
    activityMatrix,
    periodComparison,
    mixedActivities,
  } = series;

  const isNonTimedKind = effectiveMetricKind !== 'duration';
  const showWeeklyBannerTarget =
    targetFrequency === 'weekly' && (timeframe === 'hours' || timeframe === 'week');

  // Scale reference for bar height + optional dashed goal guide line
  const rawBucketTarget = buckets[0]?.targetValue || 60;
  let goalLineValue: number | null = null;
  let goalLineLabel = '';
  let chartCeilingVal = Math.max(1, maxBucketValue);

  if (effectiveMetricKind === 'duration') {
    if (showWeeklyBannerTarget && timeframe === 'week') {
      const avgDaily = Math.max(15, Math.round((activity.weeklyTargetMinutes || rawBucketTarget) / 7));
      goalLineValue = avgDaily;
      goalLineLabel = `Weekly goal ${formatMinutesHm(activity.weeklyTargetMinutes || rawBucketTarget)} (~${formatMinutesHm(avgDaily)}/d)`;
      chartCeilingVal = Math.max(avgDaily, maxBucketValue, 60);
    } else {
      goalLineValue = timeframe === 'hours' ? 60 : buckets[0]?.targetMinutes || 60;
      goalLineLabel =
        timeframe === 'hours' ? '60m' : `Goal ${formatMinutesHm(goalLineValue)}`;
      chartCeilingVal = Math.max(goalLineValue, maxBucketValue, 60);
    }
  } else if (effectiveMetricKind === 'counter') {
    if (timeframe === 'hours') {
      goalLineValue = null;
      chartCeilingVal = Math.max(1, maxBucketValue);
    } else if (showWeeklyBannerTarget) {
      const weeklyTotalGoal = Math.max(1, activity.dailyTargetCount || rawBucketTarget);
      const pace = Math.max(1, Math.round(weeklyTotalGoal / 7));
      goalLineValue = pace;
      goalLineLabel = `Weekly goal ${weeklyTotalGoal.toLocaleString('en-US')} ${unitLabel}`;
      chartCeilingVal = Math.max(pace, maxBucketValue, 1);
    } else {
      goalLineValue = rawBucketTarget;
      goalLineLabel = `Goal ${rawBucketTarget.toLocaleString('en-US')} ${unitLabel}`;
      chartCeilingVal = Math.max(rawBucketTarget, maxBucketValue, 1);
    }
  } else if (effectiveMetricKind === 'tick') {
    goalLineValue = timeframe === 'hours' ? null : rawBucketTarget;
    goalLineLabel =
      rawBucketTarget === 1
        ? targetFrequency === 'weekly'
          ? 'Goal 1 wk'
          : 'Goal 1d'
        : `Goal ${rawBucketTarget} ${targetFrequency === 'weekly' ? 'wks' : 'days'}`;
    chartCeilingVal = Math.max(goalLineValue || 1, maxBucketValue, 1);
  } else if (effectiveMetricKind === 'subhabits') {
    goalLineValue = 100;
    goalLineLabel = 'Goal 100% steps';
    chartCeilingVal = 100;
  } else {
    goalLineValue = null;
    chartCeilingVal = Math.max(1, maxBucketValue);
  }

  const effectiveNow = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
  const nowDateObj = new Date(effectiveNow);
  const todayYmd = formatLocalYMD(nowDateObj);
  const effectiveViewDate = viewDate || todayYmd;
  const nowHour = nowDateObj.getHours();
  const nowMonthKey = `${nowDateObj.getFullYear()}-${nowDateObj.getMonth() + 1}`;
  const nowYearKey = String(nowDateObj.getFullYear());
  const isViewingTodayHours = timeframe === 'hours' && effectiveViewDate === todayYmd;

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

  // Descriptive subtitle explaining exactly what is being measured + units + goal
  const measurementContextText = (() => {
    if (activity.id === 'all') {
      const hasNonTimed = mixedActivities.some((m) => m.metricKind !== 'duration');
      if (effectiveMetricKind === 'events') {
        return 'Measuring logged habit events & check-ins (no timed duration recorded)';
      }
      return hasNonTimed
        ? 'Measuring timed hours (min/hrs) · Non-timed habits listed separately in native units'
        : 'Measuring combined timed hours across enabled activities (minutes / hours)';
    }
    if (effectiveMetricKind === 'counter') {
      const freqWord = targetFrequency === 'weekly' ? 'Weekly' : 'Daily';
      const targetAmt = (activity.dailyTargetCount || 1).toLocaleString('en-US');
      return `Measuring quantity (${unitLabel}) · ${freqWord} goal: ${targetAmt} ${unitLabel}`;
    }
    if (effectiveMetricKind === 'tick') {
      return targetFrequency === 'weekly'
        ? 'Measuring weekly check-offs & completion frequency (Goal: 1 check-off / week)'
        : 'Measuring completed days & check-off count (Goal: 1 check-off / day)';
    }
    if (effectiveMetricKind === 'subhabits') {
      const totalSteps = activity.subHabitCount || series.subHabitTotal || 0;
      const freqWord = targetFrequency === 'weekly' ? 'Weekly' : 'Daily';
      return `Measuring sub-habit routine steps (${totalSteps} steps · ${freqWord} completion %)`;
    }
    if (effectiveMetricKind === 'events') {
      return 'Measuring logged entries & active days (no timed duration recorded)';
    }
    if (targetFrequency === 'weekly' && activity.weeklyTargetMinutes) {
      return `Measuring timed hours · Weekly quota: ${formatMinutesHm(activity.weeklyTargetMinutes)}`;
    }
    return `Measuring timed hours · Daily goal: ${formatMinutesHm(activity.dailyTargetMinutes)}`;
  })();

  const cmpBadgeText = formatComparisonBadgeText({
    status: periodComparison.comparisonStatus,
    pctChange: periodComparison.pctChange,
    direction: periodComparison.direction,
  });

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
            . Past logs stay intact in their original tracking method.
          </div>
        )}
      </div>
    );
  };

  // Growth Cards Template View (works natively across ALL tracking modes & timeframes)
  if (template === 'growth-cards') {
    const cardsToRender = activityCards || [];
    if (cardsToRender.length === 0) {
      return (
        <div
          className={`py-10 px-4 text-center rounded-xl border space-y-2.5 ${
            isPearlTheme
              ? 'bg-[var(--surface-well)] border-[#f0e2e9]'
              : isCosmicTheme
              ? 'bg-[#060916]/60 border-violet-400/25'
              : 'bg-[var(--surface-well)] border-zinc-800/85'
          }`}
        >
          <p className="text-sm font-medium text-zinc-200">No activities enabled to display</p>
          <p className="text-xs font-sans text-zinc-400">
            Enable an activity in Settings or add a custom habit on the Desk tab.
          </p>
          {onNavigateToActivity && (
            <button
              type="button"
              onClick={() => onNavigateToActivity(activity.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-400/15 border border-cyan-400/45 text-cyan-200 hover:bg-cyan-400/25 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Go to Desk</span>
            </button>
          )}
        </div>
      );
    }

    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] font-sans text-zinc-400">
          <span>
            Each card shows its own real unit and pace · {timeframe === 'hours' ? 'Daily view' : timeframe === 'week' ? 'Mon–Sun week' : timeframe === 'weeks' ? '8-week window' : timeframe === 'months' ? '12-month window' : 'Yearly view'}
          </span>
        </div>

        {hasConversionHistory && renderConversionDisclosureBanner()}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {cardsToRender.map((card) => {
            const isSelectedCard = card.activity.id === activity.id;
            const matchedCardHabit = card.activity.id.startsWith('habit:')
              ? habits.find((h) => h.id === card.activity.id.slice(6))
              : undefined;
            const cardHistory = sanitizeHabitModeHistory(matchedCardHabit?.modeHistory);
            const cardSwitch = cardHistory[cardHistory.length - 1];
            const cardFreq = card.activity.targetFrequency || 'daily';
            const cardBarPct = Math.min(100, Math.max(0, card.pct));
            const cardCmpText = formatComparisonBadgeText({
              status: card.comparisonStatus,
              pctChange: card.pctChange,
              direction: card.direction,
            });

            const leftFooterLabel = (() => {
              if (card.metricKind === 'tick') {
                if (timeframe === 'hours' && cardFreq === 'daily') {
                  return card.eventCount > 1
                    ? `${card.eventCount} check-offs today`
                    : card.currentValue > 0
                    ? 'Checked off today'
                    : 'Not checked today';
                }
                return card.eventCount > card.daysHit
                  ? `${card.daysHit}/${card.totalDays}${cardFreq === 'weekly' && timeframe !== 'week' && timeframe !== 'hours' ? 'w' : 'd'} · ${card.eventCount} logs`
                  : `${card.daysHit} / ${card.totalDays} ${cardFreq === 'weekly' && timeframe !== 'week' && timeframe !== 'hours' ? 'wks' : 'days'} hit`;
              }
              if (card.metricKind === 'subhabits') {
                return card.subHabitTotal
                  ? `${card.subHabitDone}/${card.subHabitTotal} steps (${cardBarPct}%)`
                  : `${card.subHabitDone || 0} steps logged`;
              }
              if (card.metricKind === 'counter') {
                return `${cardBarPct}% · ${card.eventCount} log${card.eventCount === 1 ? '' : 's'}`;
              }
              if (card.metricKind === 'events') {
                return `${card.daysHit} active day${card.daysHit === 1 ? '' : 's'}`;
              }
              return `${card.daysHit} / ${card.totalDays}d hit`;
            })();

            const rightTargetLabel =
              card.metricKind === 'tick'
                ? cardFreq === 'weekly'
                  ? 'Weekly tick'
                  : 'Daily tick'
                : card.metricKind === 'subhabits'
                ? cardFreq === 'weekly'
                  ? 'Weekly routine'
                  : 'Daily routine'
                : card.metricKind === 'events'
                ? 'Logged events'
                : `/ ${card.formattedTarget}`;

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
                    className="font-mono text-lg font-bold tabular-nums leading-none truncate"
                    style={{ color: card.activity.colorHex }}
                  >
                    {card.formattedCurrent}
                  </span>
                  <span className="text-[11px] font-mono text-zinc-400 tabular-nums shrink-0">
                    {rightTargetLabel}
                  </span>
                </div>

                {/* Bounded 0-100% Progress Bar */}
                <div className="h-1.5 w-full rounded-full bg-zinc-900/90 overflow-hidden border border-zinc-800/80">
                  <div
                    className="h-full rounded-full progress-stripe-overlay transition-all duration-300"
                    style={{
                      width: `${cardBarPct}%`,
                      backgroundColor: card.activity.colorHex,
                    }}
                  />
                </div>

                {/* Footer Row */}
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-zinc-400 tabular-nums">
                  <span className="truncate">{leftFooterLabel}</span>

                  <span
                    title={`${cardCmpText} (${card.comparisonLabel})`}
                    className={`inline-flex items-center gap-0.5 font-semibold shrink-0 ${
                      card.comparisonStatus === 'insufficient'
                        ? 'text-zinc-500'
                        : card.direction === 'up'
                        ? 'text-emerald-400'
                        : card.direction === 'down'
                        ? 'text-rose-400'
                        : 'text-zinc-400'
                    }`}
                  >
                    {card.comparisonStatus !== 'insufficient' && card.direction === 'up' && (
                      <TrendingUp className="w-3 h-3" />
                    )}
                    {card.comparisonStatus !== 'insufficient' && card.direction === 'down' && (
                      <TrendingDown className="w-3 h-3" />
                    )}
                    <span>{cardCmpText}</span>
                  </span>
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
          className={`py-10 px-4 text-center rounded-xl border space-y-2.5 ${
            isPearlTheme
              ? 'bg-[var(--surface-well)] border-[#f0e2e9]'
              : isCosmicTheme
              ? 'bg-[#060916]/60 border-violet-400/25'
              : 'bg-[var(--surface-well)] border-zinc-800/85'
          }`}
        >
          <p className="text-sm font-medium text-zinc-200">No matrix data in this view</p>
          <p className="text-xs font-sans text-zinc-400">
            Try switching timeframes or logging an activity on the Desk tab first.
          </p>
          {onNavigateToActivity && (
            <button
              type="button"
              onClick={() => onNavigateToActivity(activity.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-400/15 border border-cyan-400/45 text-cyan-200 hover:bg-cyan-400/25 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Go to Desk</span>
            </button>
          )}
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

    const matrixCmpText = formatComparisonBadgeText({
      status: matrix.periodComparison.status,
      pctChange: matrix.periodComparison.pctChange,
      direction: matrix.periodComparison.direction,
    });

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
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-white">{matrix.scopeLabel} Density Matrix</span>
              <span
                className={`text-[11px] font-mono px-1.5 py-0.5 rounded border ${
                  matrix.periodComparison.status === 'insufficient'
                    ? 'text-zinc-400 border-zinc-700 bg-zinc-900/60'
                    : matrix.periodComparison.direction === 'up'
                    ? 'text-emerald-300 border-emerald-500/35 bg-emerald-500/10'
                    : matrix.periodComparison.direction === 'down'
                    ? 'text-rose-300 border-rose-500/35 bg-rose-500/10'
                    : 'text-zinc-400 border-zinc-700 bg-zinc-900/60'
                }`}
              >
                {matrix.periodComparison.status === 'insufficient'
                  ? `Not enough data (${matrix.periodComparison.label})`
                  : `${matrixCmpText} vs ${matrix.periodComparison.label}`}
              </span>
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
            <div className="min-w-[540px] space-y-1.5">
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
                <div className="w-20 shrink-0 text-right text-[10px] font-mono text-zinc-500 uppercase tracking-wider">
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
                        const cellTitle = `${row.activity.label} · ${col?.subLabel || cell.key}: ${cell.formattedValue}${cell.pct > 0 && row.metricKind !== 'subhabits' ? ` (${cell.pct}%)` : ''}`;
                        return (
                          <button
                            key={cell.key}
                            type="button"
                            onClick={() => {
                              onSelectActivity?.(row.activity.id);
                              if (matchingBucket) onSelectBucket(matchingBucket);
                            }}
                            title={cellTitle}
                            aria-label={cellTitle}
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

                    <div className="w-20 shrink-0 text-right font-mono text-[11px] font-semibold text-zinc-200 tabular-nums truncate">
                      {row.totalFormatted}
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

  // Minimal Bars Empty State (when zero time, zero units, and zero logged events exist in period)
  const hasAnyChartData =
    buckets.length > 0 &&
    (series.totalMinutes > 0 || series.totalValue > 0 || series.totalEvents > 0);

  if (!hasAnyChartData) {
    const emptyHeadline =
      effectiveMetricKind === 'counter'
        ? `No ${unitLabel} logged for ${activity.label} in this period`
        : effectiveMetricKind === 'tick'
        ? `No check-offs recorded for ${activity.label} yet`
        : effectiveMetricKind === 'subhabits'
        ? `No sub-habit steps checked for ${activity.label} yet`
        : `No ${activity.id === 'all' ? 'activity' : activity.label} data logged in this period`;

    const emptyDetail =
      selectedHabit
        ? targetFrequency === 'weekly'
          ? `${selectedHabit.name} is set to a weekly ${formatHabitModeLabel(currentHabitMode).toLowerCase()} goal. Log it on the Desk tab or widen the range to 8 Weeks.`
          : `${selectedHabit.name} tracks as ${formatHabitModeLabel(currentHabitMode)}. Log progress on the Desk tab or inspect another date.`
        : 'Switch dates, widen the timeframe, or log a block on the Desk tab.';

    return (
      <div
        className={`py-8 px-4 text-center rounded-xl border space-y-3 ${
          isPearlTheme
            ? 'bg-[var(--surface-well)] border-[#f0e2e9]'
            : isCosmicTheme
            ? 'bg-[#060916]/60 border-violet-400/25'
            : 'bg-[var(--surface-well)] border-zinc-800/85'
        }`}
      >
        <div className="space-y-1.5 max-w-md mx-auto">
          <p className="text-sm font-semibold text-zinc-200">{emptyHeadline}</p>
          <p className="text-xs font-sans text-zinc-400 leading-relaxed">{emptyDetail}</p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
          {onNavigateToActivity && (
            <button
              type="button"
              onClick={() => onNavigateToActivity(activity.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-400/15 border border-cyan-400/45 text-cyan-200 hover:bg-cyan-400/25 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>
                {selectedHabit
                  ? `Back to ${selectedHabit.name}`
                  : activity.id === 'all'
                  ? 'Go to Desk'
                  : `Back to ${activity.shortLabel}`}
              </span>
            </button>
          )}

          {onChangeTimeframe && (timeframe === 'hours' || timeframe === 'week') && (
            <button
              type="button"
              onClick={() => onChangeTimeframe('weeks')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-900/75 border border-zinc-700/80 text-zinc-200 hover:border-zinc-500 transition-colors cursor-pointer"
            >
              <CalendarRange className="w-3.5 h-3.5" />
              <span>View 8 Weeks</span>
            </button>
          )}

          {onSelectActivity && activity.id !== 'all' && (
            <button
              type="button"
              onClick={() => onSelectActivity('all')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-900/75 border border-zinc-700/80 text-zinc-300 hover:border-zinc-500 transition-colors cursor-pointer"
            >
              <span>All Activities</span>
            </button>
          )}
        </div>

        {hasConversionHistory && (
          <div className="pt-1 flex flex-col items-center">
            {renderConversionDisclosureBanner()}
          </div>
        )}
      </div>
    );
  }

  const barAreaHeight = timeframe === 'hours' ? (compact ? 116 : 138) : compact ? 140 : 185;

  const activeBucketFormattedDelta =
    activeBucket && activeBucket.vsPrevDiffMins !== null && activeBucket.comparisonStatus === 'comparable'
      ? formatMetricDelta(
          activeBucket.vsPrevDiffMins,
          effectiveMetricKind,
          unitLabel,
          targetFrequency
        )
      : null;

  return (
    <div className="space-y-3">
      {/* Measurement Clarity Header + Equivalent Period Comparison */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1.5 text-[11px] font-sans text-zinc-400">
          {effectiveMetricKind === 'subhabits' ? (
            <ListChecks className="w-3.5 h-3.5 shrink-0" style={{ color: activity.colorHex }} />
          ) : effectiveMetricKind === 'tick' ? (
            <CheckSquare className="w-3.5 h-3.5 shrink-0" style={{ color: activity.colorHex }} />
          ) : null}
          <span>{measurementContextText}</span>
        </div>

        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-mono tabular-nums ${
            periodComparison.comparisonStatus === 'insufficient'
              ? 'border-zinc-800 bg-zinc-900/60 text-zinc-400'
              : periodComparison.direction === 'up'
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
              : periodComparison.direction === 'down'
              ? 'border-rose-500/35 bg-rose-500/10 text-rose-300'
              : 'border-zinc-700 bg-zinc-900/60 text-zinc-300'
          }`}
        >
          <span>{periodComparison.comparisonLabel}:</span>
          <span className="font-semibold">{cmpBadgeText}</span>
        </span>
      </div>

      {/* Selected Bucket Line + Legend + Breakdown */}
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
                  {activeBucket.valueLabel}
                </span>
              )}

              {!activeIsUpcoming &&
                isNonTimedKind &&
                activeBucket.targetValue > 0 &&
                effectiveMetricKind === 'counter' && (
                  <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                    of {activeBucket.targetValue.toLocaleString('en-US')} {unitLabel} ({activeBucket.pctOfTarget}%)
                  </span>
                )}

              {!activeIsUpcoming &&
                effectiveMetricKind === 'duration' &&
                activity.id === 'all' &&
                activeBucket.nonTimedEventCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-purple-500/15 border border-purple-400/35 text-[10px] font-mono text-purple-200 tabular-nums">
                    +{activeBucket.nonTimedEventCount} habit check-in{activeBucket.nonTimedEventCount === 1 ? '' : 's'}
                  </span>
                )}

              {activeBucketFormattedDelta && (
                <span className="text-[10px] font-mono text-zinc-400 tabular-nums">
                  ({activeBucketFormattedDelta})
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

              {/* Legend: Selected & Today */}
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
        {/* Goal guide line in native metric */}
        {goalLineValue !== null && goalLineValue > 0 && chartCeilingVal > 0 && (
          <div
            className="pointer-events-none absolute left-4 right-4 border-t border-dashed border-zinc-700/75 z-0 flex justify-end"
            style={{
              bottom: `${
                44 + Math.min(1, goalLineValue / chartCeilingVal) * barAreaHeight
              }px`,
            }}
          >
            <span className="text-[10px] font-mono text-zinc-400 bg-[var(--surface-well)] px-1.5 -mt-2.5 rounded tabular-nums">
              {goalLineLabel}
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
            const hasBarValue = bucket.value > 0 || bucket.eventCount > 0;
            const barValueForHeight =
              bucket.value > 0 ? bucket.value : bucket.eventCount > 0 ? 1 : 0;
            const heightPct =
              barValueForHeight > 0
                ? Math.max(8, Math.min(100, Math.round((barValueForHeight / Math.max(1, chartCeilingVal)) * 100)))
                : upcoming
                ? 4
                : 3;

            const isAllStacked =
              activity.id === 'all' &&
              effectiveMetricKind === 'duration' &&
              bucket.minutes > 0;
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

            const nonTimedMixedNote =
              activity.id === 'all' && bucket.nonTimedEventCount > 0
                ? ` (+${bucket.nonTimedEventCount} habit logs)`
                : '';

            const barTooltip = upcoming
              ? `${compactHourRange} · Upcoming`
              : `${timeframe === 'hours' ? compactHourRange : bucket.subLabel}: ${bucket.valueLabel}${nonTimedMixedNote}${isToday ? ' · Today' : ''}${switchNote}`;

            const topLabel = formatBarTopValue(
              bucket,
              effectiveMetricKind,
              timeframe,
              targetFrequency
            );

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
                    !hasBarValue
                      ? 'opacity-0'
                      : isSelected || buckets.length <= 12
                      ? 'opacity-100 text-zinc-200 font-semibold'
                      : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 text-zinc-200 font-semibold'
                  }`}
                >
                  {topLabel}
                </span>

                {/* Bar track */}
                <div
                  className={`w-full max-w-[34px] rounded-t-md transition-all duration-150 overflow-hidden flex flex-col-reverse relative ${
                    upcoming
                      ? 'bg-zinc-900/35 border border-dashed border-zinc-800/60 opacity-50'
                      : !hasBarValue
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
                      hasBarValue && !isAllStacked
                        ? isSelected
                          ? activity.colorHex
                          : `${activity.colorHex}b3`
                        : undefined,
                  }}
                >
                  {isAllStacked && (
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

      {/* Per-Activity Native Breakdown Tray in Mixed ('all') View */}
      {activity.id === 'all' &&
        mixedActivities.some((item) => item.metricKind !== 'duration') && (
          <div
            className={`px-3.5 py-2.5 rounded-xl border space-y-2 ${
              isPearlTheme
                ? 'bg-[var(--surface-well)] border-[#f0e2e9]'
                : 'bg-[var(--surface-well)] border-zinc-800/85'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-zinc-400">
              <span>Per-Activity Breakdown (Native Units)</span>
              <span>Not combined across units</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {mixedActivities.map((item) => (
                <button
                  key={item.activity.id}
                  type="button"
                  onClick={() => onSelectActivity?.(item.activity.id)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-900/75 border border-zinc-800/85 hover:border-cyan-400/50 text-[11px] font-mono transition-colors cursor-pointer"
                  title={`Filter chart to ${item.activity.label}`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: item.activity.colorHex }}
                  />
                  <span className="font-sans font-medium text-zinc-200">
                    {item.activity.label}:
                  </span>
                  <span className="font-bold tabular-nums" style={{ color: item.activity.colorHex }}>
                    {item.formattedValue}
                  </span>
                  {item.eventCount > 1 && item.metricKind === 'tick' && (
                    <span className="text-[10px] text-zinc-400">({item.eventCount} logs)</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
    </div>
  );
};
