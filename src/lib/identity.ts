import { CustomHabit, TimeEntry } from '../types/tracker';
import {
  ActivityVisibility,
  computeEntryEfficiencyPct,
  entryMatchesActivity,
  formatMinutesHm,
  getActivityOptions,
  getEntryDurationMins,
} from './progressAnalytics';
import {
  formatLocalYMD,
  getEntryAssignedDate,
  isFreeDay,
  isValidYmd,
  parseLocalYmd,
  shiftYmd,
} from './sessionRollover';
import { Task } from './tasks';
import { getLocalWeekMondayYmd } from './vaultSummary';

export interface NextRankInfo {
  title: string;
  targetLevel: number;
  levelsToGo: number;
}

export interface FocusTraitResult {
  label: string;
  avgPct: number;
  countedDays: number;
}

export interface ActivityStrengthItem {
  id: string;
  label: string;
  shortLabel: string;
  totalMinutes: number;
  avgPct: number;
}

export interface IdentityLifetimeStats {
  lifetimeFocusMinutes: number;
  lifetimeFocusHours: number;
  thisWeekMinutes: number;
  thisWeekHours: number;
  bestDay: { date: string; minutes: number } | null;
  longestSession: {
    type: string;
    topic: string;
    minutes: number;
    date: string;
  } | null;
}

export interface IdentityBadge {
  id: string;
  title: string;
  rule: string;
  unlocked: boolean;
  progressText: string;
}

const RANK_TIERS: Array<{ minLevel: number; title: string }> = [
  { minLevel: 1, title: 'Starter' },
  { minLevel: 3, title: 'Apprentice' },
  { minLevel: 5, title: 'Focused' },
  { minLevel: 7, title: 'Dedicated' },
  { minLevel: 10, title: 'Grinder' },
  { minLevel: 15, title: 'Master' },
  { minLevel: 20, title: 'Legend' },
];

export function getRank(level: number): string {
  const safeLevel = Number.isFinite(level) ? Math.max(1, Math.floor(level)) : 1;
  let currentTitle = RANK_TIERS[0].title;
  for (const tier of RANK_TIERS) {
    if (safeLevel >= tier.minLevel) {
      currentTitle = tier.title;
    }
  }
  return currentTitle;
}

export function getNextRank(level: number): NextRankInfo | null {
  const safeLevel = Number.isFinite(level) ? Math.max(1, Math.floor(level)) : 1;
  for (const tier of RANK_TIERS) {
    if (tier.minLevel > safeLevel) {
      return {
        title: tier.title,
        targetLevel: tier.minLevel,
        levelsToGo: tier.minLevel - safeLevel,
      };
    }
  }
  return null;
}

function isFocusType(type: TimeEntry['type']): boolean {
  return type === 'study' || type === 'content';
}

export function computeFocusTrait(
  entries: TimeEntry[],
  todayYmd: string,
  dayOffDates?: string[]
): FocusTraitResult | null {
  if (!Array.isArray(entries) || entries.length === 0) return null;

  const anchorToday = isValidYmd(todayYmd) ? todayYmd : formatLocalYMD(new Date());
  const windowStart = shiftYmd(anchorToday, -29);
  const dailyFocus = new Map<string, number>();
  let earliestYmd: string | null = null;

  for (const entry of entries) {
    if (!entry || entry.type === 'day_boundary') continue;
    const assigned = getEntryAssignedDate(entry);
    if (!assigned || !isValidYmd(assigned) || assigned > anchorToday) continue;
    if (!earliestYmd || assigned < earliestYmd) {
      earliestYmd = assigned;
    }
    if (!isFocusType(entry.type)) continue;
    const mins = getEntryDurationMins(entry);
    if (mins <= 0) continue;
    dailyFocus.set(assigned, (dailyFocus.get(assigned) || 0) + mins);
  }

  if (!earliestYmd) return null;
  const scanStart = earliestYmd > windowStart ? earliestYmd : windowStart;

  let countedDays = 0;
  let sumPct = 0;
  let cursor = scanStart;

  while (cursor <= anchorToday) {
    const dayMins = dailyFocus.get(cursor) || 0;
    const free = isFreeDay(cursor, dayOffDates);
    const isTodayEmpty = cursor === anchorToday && dayMins <= 0;

    if (!free && !isTodayEmpty) {
      countedDays += 1;
      sumPct += Math.min(100, (dayMins / 360) * 100);
    }
    cursor = shiftYmd(cursor, 1);
  }

  if (countedDays < 7) return null;

  const avgPct = Math.round(sumPct / countedDays);
  let label = 'Warming Up';
  if (avgPct >= 95) label = 'Goal Crusher';
  else if (avgPct >= 75) label = 'Deep Worker';
  else if (avgPct >= 50) label = 'Steady Studier';
  else if (avgPct >= 25) label = 'Building Habit';

  return { label, avgPct, countedDays };
}

export function computeStrengths(
  entries: TimeEntry[],
  habits: CustomHabit[],
  visibility: ActivityVisibility | undefined,
  todayYmd: string
): ActivityStrengthItem[] {
  if (!Array.isArray(entries) || entries.length === 0) return [];
  const anchorToday = isValidYmd(todayYmd) ? todayYmd : formatLocalYMD(new Date());
  const windowStart = shiftYmd(anchorToday, -13);

  const options = getActivityOptions(habits, visibility).filter(
    (act) => act.id !== 'all' && act.id !== 'desk' && act.id !== 'break' && act.dailyTargetMinutes > 0
  );

  const items: ActivityStrengthItem[] = [];

  for (const act of options) {
    let totalMinutes = 0;
    for (const entry of entries) {
      if (!entry || entry.type === 'day_boundary') continue;
      if (!entryMatchesActivity(entry, act.id, habits, visibility)) continue;
      const assigned = getEntryAssignedDate(entry);
      if (!assigned || assigned < windowStart || assigned > anchorToday) continue;
      totalMinutes += getEntryDurationMins(entry, habits);
    }
    if (totalMinutes <= 0) continue;

    const avgPct = Math.round((totalMinutes / (14 * act.dailyTargetMinutes)) * 100);
    items.push({
      id: act.id,
      label: act.label,
      shortLabel: act.shortLabel,
      totalMinutes,
      avgPct,
    });
  }

  items.sort((a, b) => (b.avgPct !== a.avgPct ? b.avgPct - a.avgPct : b.totalMinutes - a.totalMinutes));
  return items.slice(0, 2);
}

export function computeLifetimeStats(
  entries: TimeEntry[],
  todayYmd: string,
  habits: CustomHabit[] = []
): IdentityLifetimeStats {
  const anchorToday = isValidYmd(todayYmd) ? todayYmd : formatLocalYMD(new Date());
  const weekMonday = getLocalWeekMondayYmd(anchorToday);

  let lifetimeFocusMinutes = 0;
  let thisWeekMinutes = 0;
  const dailyFocusTotals = new Map<string, number>();
  let longestSession: IdentityLifetimeStats['longestSession'] = null;

  if (Array.isArray(entries)) {
    for (const entry of entries) {
      if (!entry || entry.type === 'day_boundary') continue;
      const assigned = getEntryAssignedDate(entry);
      const mins = getEntryDurationMins(entry, habits);
      if (mins <= 0) continue;

      if (isFocusType(entry.type)) {
        lifetimeFocusMinutes += mins;
        if (assigned && assigned >= weekMonday && assigned <= anchorToday) {
          thisWeekMinutes += mins;
        }
        if (assigned && isValidYmd(assigned)) {
          dailyFocusTotals.set(assigned, (dailyFocusTotals.get(assigned) || 0) + mins);
        }
      }

      if (
        entry.type === 'study' ||
        entry.type === 'content' ||
        entry.type === 'habit' ||
        entry.type === 'music'
      ) {
        if (!longestSession || mins > longestSession.minutes) {
          longestSession = {
            type: entry.type,
            topic: entry.topic?.trim() || entry.type,
            minutes: mins,
            date: assigned || '',
          };
        }
      }
    }
  }

  let bestDay: IdentityLifetimeStats['bestDay'] = null;
  for (const [date, minutes] of dailyFocusTotals.entries()) {
    if (minutes <= 0) continue;
    if (!bestDay || minutes > bestDay.minutes || (minutes === bestDay.minutes && date > bestDay.date)) {
      bestDay = { date, minutes };
    }
  }

  return {
    lifetimeFocusMinutes,
    lifetimeFocusHours: Math.round((lifetimeFocusMinutes / 60) * 10) / 10,
    thisWeekMinutes,
    thisWeekHours: Math.round((thisWeekMinutes / 60) * 10) / 10,
    bestDay,
    longestSession,
  };
}

export function computeIdentityBadges(options: {
  entries: TimeEntry[];
  tasks: Task[];
  currentStreak: number;
  maxAnyStreak?: number;
  level: number;
  todayYmd: string;
  habits?: CustomHabit[];
}): IdentityBadge[] {
  const { entries, tasks, currentStreak, maxAnyStreak, level, todayYmd, habits = [] } = options;
  const anchorToday = isValidYmd(todayYmd) ? todayYmd : formatLocalYMD(new Date());
  const start14 = shiftYmd(anchorToday, -13);
  const start30 = shiftYmd(anchorToday, -29);

  let focus14Total = 0;
  let before10Mins = 0;
  let nightOwlMins = 0;
  let deepFocusCount = 0;

  if (Array.isArray(entries)) {
    for (const entry of entries) {
      if (!entry || entry.type === 'day_boundary') continue;
      const assigned = getEntryAssignedDate(entry);
      if (!assigned || !isValidYmd(assigned) || assigned > anchorToday) continue;
      const mins = getEntryDurationMins(entry, habits);
      if (mins <= 0) continue;

      if (isFocusType(entry.type) && assigned >= start14) {
        focus14Total += mins;
        const parsedStart = new Date(entry.startTime);
        if (!Number.isNaN(parsedStart.getTime())) {
          const hour = parsedStart.getHours();
          if (hour < 10) before10Mins += mins;
          if (hour >= 22) nightOwlMins += mins;
        }
      }

      if (
        assigned >= start30 &&
        entry.source !== 'manual' &&
        (entry.type === 'study' || entry.type === 'content' || entry.type === 'music' || entry.type === 'habit') &&
        mins >= 45
      ) {
        const eff = computeEntryEfficiencyPct(entry, habits);
        if (eff !== null && eff >= 85) {
          deepFocusCount += 1;
        }
      }
    }
  }

  let completedTasks30d = 0;
  if (Array.isArray(tasks)) {
    for (const task of tasks) {
      if (!task?.done || !task.completedAt) continue;
      const d = new Date(task.completedAt);
      if (Number.isNaN(d.getTime())) continue;
      const completedYmd = formatLocalYMD(d);
      if (completedYmd >= start30 && completedYmd <= anchorToday) {
        completedTasks30d += 1;
      }
    }
  }

  const safeStreak = Math.max(0, currentStreak || 0);
  const safeMaxAnyStreak = Math.max(safeStreak, Math.round(maxAnyStreak || 0));
  const safeLevel = Math.max(1, level || 1);
  const earlyPct = focus14Total > 0 ? Math.round((before10Mins / focus14Total) * 100) : 0;
  const nightPct = focus14Total > 0 ? Math.round((nightOwlMins / focus14Total) * 100) : 0;

  return [
    {
      id: 'streak_7',
      title: '7-Day Streak',
      rule: 'Maintain a 7-day study streak',
      unlocked: safeStreak >= 7,
      progressText: `${Math.min(safeStreak, 7)}/7 days`,
    },
    {
      id: 'streak_30',
      title: '30-Day Streak',
      rule: 'Maintain a 30-day study streak',
      unlocked: safeStreak >= 30,
      progressText: `${Math.min(safeStreak, 30)}/30 days`,
    },
    {
      id: 'streak_50_master',
      title: '50-Streak Master',
      rule: 'Reach a 50-day streak on any habit or activity',
      unlocked: safeMaxAnyStreak >= 50,
      progressText: `${Math.min(safeMaxAnyStreak, 50)}/50 days`,
    },
    {
      id: 'early_bird',
      title: 'Early Bird',
      rule: '60%+ of 14-day focus before 10:00 (min 5h)',
      unlocked: focus14Total >= 300 && before10Mins / focus14Total >= 0.6,
      progressText:
        focus14Total < 300
          ? `${formatMinutesHm(focus14Total)} / 5h focus`
          : `${earlyPct}% before 10:00`,
    },
    {
      id: 'night_owl',
      title: 'Night Owl',
      rule: '60%+ of 14-day focus at or after 22:00 (min 5h)',
      unlocked: focus14Total >= 300 && nightOwlMins / focus14Total >= 0.6,
      progressText:
        focus14Total < 300
          ? `${formatMinutesHm(focus14Total)} / 5h focus`
          : `${nightPct}% after 22:00`,
    },
    {
      id: 'deep_focus',
      title: 'Deep Focus',
      rule: '5 timer sessions ≥45m with ≥85% efficiency in 30 days',
      unlocked: deepFocusCount >= 5,
      progressText: `${Math.min(deepFocusCount, 5)}/5 sessions`,
    },
    {
      id: 'task_slayer',
      title: 'Task Slayer',
      rule: 'Complete 20 tasks in the last 30 days',
      unlocked: completedTasks30d >= 20,
      progressText: `${Math.min(completedTasks30d, 20)}/20 tasks`,
    },
    {
      id: 'level_10',
      title: 'Level 10',
      rule: 'Reach Level 10 through consistent logs',
      unlocked: safeLevel >= 10,
      progressText: `Lv ${Math.min(safeLevel, 10)}/10`,
    },
    {
      id: 'level_20',
      title: 'Level 20',
      rule: 'Reach Level 20 through consistent logs',
      unlocked: safeLevel >= 20,
      progressText: `Lv ${Math.min(safeLevel, 20)}/20`,
    },
  ];
}

export function formatShortBadgeDate(ymd: string): string {
  if (!isValidYmd(ymd)) return '';
  return parseLocalYmd(ymd).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}
