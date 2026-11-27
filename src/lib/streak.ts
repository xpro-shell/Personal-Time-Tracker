import { TimeEntry } from '../types/tracker';
import {
  formatLocalYMD,
  getEntryAssignedDate,
  isFreeDay,
  isValidYmd,
  shiftYmd,
} from './sessionRollover';

export const STREAK_MIN_STUDY_MINUTES = 30;

function getSafeDurationMinutes(entry: TimeEntry): number {
  if (
    typeof entry.durationMinutes === 'number' &&
    Number.isFinite(entry.durationMinutes) &&
    entry.durationMinutes > 0
  ) {
    return entry.durationMinutes;
  }
  if (entry.startTime && entry.endTime) {
    const startMs = Date.parse(entry.startTime);
    const endMs = Date.parse(entry.endTime);
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs) {
      return Math.round((endMs - startMs) / 60000);
    }
  }
  return 0;
}

/**
 * Computes the user's consecutive study streak dynamically from stored entries.
 * - A day qualifies when study + content minutes >= STREAK_MIN_STUDY_MINUTES (30m).
 * - If today hasn't reached the minimum yet, the streak starts checking from yesterday
 *   so an active streak is not broken mid-day before studying.
 * - Saturday, Sunday, and any marked Day Off dates with no qualifying study are skipped (neither break nor add).
 */
export function computeCurrentStreak(
  entries: TimeEntry[] | null | undefined,
  todayYmd: string,
  dayOffDates?: string[]
): number {
  if (!Array.isArray(entries) || entries.length === 0) return 0;

  const anchorToday = isValidYmd(todayYmd) ? todayYmd : formatLocalYMD(new Date());
  const dailyStudyMinutes = new Map<string, number>();
  let earliestYmd: string | null = null;

  for (const entry of entries) {
    if (!entry || entry.type === 'day_boundary') continue;
    if (entry.type !== 'study' && entry.type !== 'content') continue;
    const assigned = getEntryAssignedDate(entry);
    if (!assigned || !isValidYmd(assigned) || assigned > anchorToday) continue;
    const mins = getSafeDurationMinutes(entry);
    if (mins <= 0) continue;

    dailyStudyMinutes.set(assigned, (dailyStudyMinutes.get(assigned) || 0) + mins);
    if (!earliestYmd || assigned < earliestYmd) {
      earliestYmd = assigned;
    }
  }

  if (!earliestYmd) return 0;

  let streak = 0;
  let cursor = shiftYmd(anchorToday, -1);

  const todayMinutes = dailyStudyMinutes.get(anchorToday) || 0;
  if (todayMinutes >= STREAK_MIN_STUDY_MINUTES) {
    streak += 1;
  }

  while (cursor >= earliestYmd) {
    const mins = dailyStudyMinutes.get(cursor) || 0;
    const freeDay = isFreeDay(cursor, dayOffDates);

    if (mins >= STREAK_MIN_STUDY_MINUTES) {
      streak += 1;
    } else if (!freeDay) {
      break;
    }

    cursor = shiftYmd(cursor, -1);
  }

  return streak;
}
