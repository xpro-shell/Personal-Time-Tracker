import React from 'react';
import {
  ActivityFilterId,
  formatHoursDecimal,
  formatMinutesHm,
  ProgressBucket,
  ProgressSeriesResult,
  ProgressTemplateId,
  ProgressTimeframe,
} from '../lib/progressAnalytics';
import { formatLocalYMD } from './DateNavigator';

interface ActivityProgressChartProps {
  series: ProgressSeriesResult;
  timeframe: ProgressTimeframe;
  template?: ProgressTemplateId;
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

export const ActivityProgressChart: React.FC<ActivityProgressChartProps> = ({
  series,
  timeframe,
  template: _template = 'clean-bars',
  selectedBucketKey,
  onSelectBucket,
  compact = false,
  isCosmicTheme = false,
  isPearlTheme = false,
  viewDate,
  nowMs,
}) => {
  // Always render the single Minimal Bars chart regardless of any saved template id
  void _template;

  const { activity, buckets, maxBucketMinutes } = series;
  const targetRefMins = buckets[0]?.targetMinutes || 60;
  const chartCeilingMins = Math.max(targetRefMins, maxBucketMinutes, 60);

  const effectiveNow = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now();
  const nowDateObj = new Date(effectiveNow);
  const todayYmd = formatLocalYMD(nowDateObj);
  const nowHour = nowDateObj.getHours();
  const nowMonthKey = `${nowDateObj.getFullYear()}-${nowDateObj.getMonth() + 1}`;
  const nowYearKey = String(nowDateObj.getFullYear());
  const isViewingTodayHours = timeframe === 'hours' && (viewDate ? viewDate === todayYmd : true);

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

  if (buckets.length === 0 || series.totalMinutes === 0) {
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
        <p className="text-sm font-medium text-zinc-200">No time logged in this period</p>
        <p className="text-xs font-sans text-zinc-400">
          Switch dates, pick All Activities, or track time on the Desk tab.
        </p>
      </div>
    );
  }

  const barAreaHeight = timeframe === 'hours' ? (compact ? 116 : 138) : compact ? 140 : 185;

  return (
    <div className="space-y-3">
      {/* Calm Selected Bucket Line (minutes only, no percentages or trend deltas) + Legend */}
      {activeBucket && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2.5 px-4 py-3 rounded-xl border text-xs transition-colors ${
            isPearlTheme
              ? 'bg-[var(--surface-well)] border-[#f0e2e9]'
              : isCosmicTheme
              ? 'bg-[#060916]/60 border-violet-400/25'
              : 'bg-[#0b0e16]/85 border-zinc-800/90'
          }`}
        >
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

            const barTooltip = upcoming
              ? `${compactHourRange} · Upcoming`
              : timeframe === 'hours'
              ? `${compactHourRange} · ${bucket.minutes}m${isToday ? ' · Today' : ''}`
              : `${bucket.subLabel}: ${formatMinutesHm(bucket.minutes)}${isToday ? ' · Today' : ''}`;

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

                {/* X-axis label + Selected pill + Today tag */}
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
                  <div className="h-2.5 flex items-center justify-center relative overflow-visible">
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
