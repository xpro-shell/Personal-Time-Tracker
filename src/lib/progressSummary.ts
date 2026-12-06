import { formatLocalYMD } from '../components/DateNavigator';
import { TimeEntry } from '../types/tracker';
import {
  formatMinutesHm,
  ProgressBucket,
  ProgressSeriesResult,
  ProgressTimeframe,
} from './progressAnalytics';

export interface ProgressSummaryCard {
  label: string;
  value: string;
}

export interface ProgressSummaryResult {
  totalMinutes: number;
  totalLabel: string;
  elapsedDays: number;
  dailyAverageMinutes: number;
  dailyAverageLabel: string;
  sessionCount: number;
  bestLabel: string;
  busiestHourLabel: string;
  hasAnyLogged: boolean;
  items: [ProgressSummaryCard, ProgressSummaryCard, ProgressSummaryCard];
}

export interface ComputeProgressSummaryOptions {
  series: ProgressSeriesResult;
  entries?: TimeEntry[];
  timeframe: ProgressTimeframe;
  viewDate: string;
  nowMs?: number;
}

function parseYmdLocal(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

function parseYmdUtcMs(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number);
  return Date.UTC(y || 1970, (m || 1) - 1, d || 1);
}

function countStartedDaysInRange(startYmd: string, endYmd: string, todayYmd: string): number {
  if (todayYmd < startYmd) return 0;
  const effectiveEnd = endYmd <= todayYmd ? endYmd : todayYmd;
  if (effectiveEnd < startYmd) return 0;
  const diffDays = Math.floor((parseYmdUtcMs(effectiveEnd) - parseYmdUtcMs(startYmd)) / 86400000);
  return Math.max(0, diffDays + 1);
}

function getVisibleCalendarBounds(
  timeframe: ProgressTimeframe,
  viewDate: string,
  buckets: ProgressBucket[]
): { startYmd: string; endYmd: string } {
  const anchor = parseYmdLocal(viewDate);

  if (timeframe === 'hours') {
    return { startYmd: viewDate, endYmd: viewDate };
  }

  if (timeframe === 'week') {
    const dow = anchor.getDay();
    const diffToMon = dow === 0 ? -6 : 1 - dow;
    const mon = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + diffToMon);
    const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
    return { startYmd: formatLocalYMD(mon), endYmd: formatLocalYMD(sun) };
  }

  if (timeframe === 'weeks') {
    const dow = anchor.getDay();
    const diffToMon = dow === 0 ? -6 : 1 - dow;
    const anchorMon = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + diffToMon);
    const startMon = new Date(anchorMon.getFullYear(), anchorMon.getMonth(), anchorMon.getDate() - 49);
    const endSun = new Date(anchorMon.getFullYear(), anchorMon.getMonth(), anchorMon.getDate() + 6);
    return { startYmd: formatLocalYMD(startMon), endYmd: formatLocalYMD(endSun) };
  }

  if (timeframe === 'months') {
    const firstMonth = new Date(anchor.getFullYear(), anchor.getMonth() - 11, 1);
    const lastDayAnchorMonth = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
    return { startYmd: formatLocalYMD(firstMonth), endYmd: formatLocalYMD(lastDayAnchorMonth) };
  }

  const fallbackYear = anchor.getFullYear();
  const firstYear = Number(buckets[0]?.key) || fallbackYear;
  const lastYear = Number(buckets[buckets.length - 1]?.key) || fallbackYear;
  return { startYmd: `${firstYear}-01-01`, endYmd: `${lastYear}-12-31` };
}

function formatHourRangeLabel(bucket: ProgressBucket): string {
  if (bucket.key.startsWith('h_')) {
    const h = Number(bucket.key.slice(2));
    if (Number.isFinite(h) && h >= 0 && h <= 23) {
      const start = String(h).padStart(2, '0');
      const end = String((h + 1) % 24).padStart(2, '0');
      return `${start}:00-${end}:00`;
    }
  }
  return bucket.subLabel;
}

function getBestFieldTitle(timeframe: ProgressTimeframe): string {
  if (timeframe === 'week') return 'Best day';
  if (timeframe === 'weeks') return 'Best week';
  if (timeframe === 'months') return 'Best month';
  return 'Best year';
}

export function computeProgressSummary(
  options: ComputeProgressSummaryOptions
): ProgressSummaryResult {
  const { series, timeframe, viewDate, nowMs = Date.now() } = options;
  const buckets = series.buckets || [];

  const totalMinutes = buckets.reduce((sum, b) => sum + b.minutes, 0);
  const totalLabel = formatMinutesHm(totalMinutes);
  const hasAnyLogged = totalMinutes > 0;

  // Count unique entries contributing to the visible range (ignoring desk and day_boundary)
  const seenIds = new Set<string>();
  for (const bucket of buckets) {
    for (const entry of bucket.entries) {
      if (!entry || entry.type === 'desk' || entry.type === 'day_boundary') continue;
      seenIds.add(entry.id);
    }
  }
  const sessionCount = seenIds.size;

  // Find peak bucket strictly > 0 minutes
  let bestBucket: ProgressBucket | null = null;
  for (const bucket of buckets) {
    if (bucket.minutes > 0 && (!bestBucket || bucket.minutes > bestBucket.minutes)) {
      bestBucket = bucket;
    }
  }

  const todayYmd = formatLocalYMD(new Date(nowMs));
  const { startYmd, endYmd } = getVisibleCalendarBounds(timeframe, viewDate, buckets);
  const elapsedDays = countStartedDaysInRange(startYmd, endYmd, todayYmd);
  const dailyAverageMinutes = elapsedDays > 0 ? Math.round(totalMinutes / elapsedDays) : 0;
  const dailyAverageLabel = formatMinutesHm(dailyAverageMinutes);

  const busiestHourLabel =
    timeframe === 'hours' && bestBucket
      ? `${formatHourRangeLabel(bestBucket)} - ${formatMinutesHm(bestBucket.minutes)}`
      : '-';

  const bestLabel =
    bestBucket ? `${bestBucket.label} (${formatMinutesHm(bestBucket.minutes)})` : '-';

  const items: [ProgressSummaryCard, ProgressSummaryCard, ProgressSummaryCard] =
    timeframe === 'hours'
      ? [
          { label: 'Total time', value: totalLabel },
          { label: 'Sessions', value: String(sessionCount) },
          { label: 'Busiest hour', value: busiestHourLabel },
        ]
      : [
          { label: 'Total time', value: totalLabel },
          { label: 'Daily average', value: dailyAverageLabel },
          { label: getBestFieldTitle(timeframe), value: bestLabel },
        ];

  return {
    totalMinutes,
    totalLabel,
    elapsedDays,
    dailyAverageMinutes,
    dailyAverageLabel,
    sessionCount,
    bestLabel,
    busiestHourLabel,
    hasAnyLogged,
    items,
  };
}
