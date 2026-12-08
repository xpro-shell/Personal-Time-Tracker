import { TimeEntry } from '../types/tracker';
import {
  formatLocalYMD,
  getEntryAssignedDate,
  isFreeDay,
  isValidYmd,
  shiftYmd,
} from './sessionRollover';

export const STREAK_MIN_STUDY_MINUTES = 60;
export const STREAK_MIN_OVERALL_MINUTES = 120;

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
 * Computes the user's consecutive discipline streak dynamically from stored entries.
 * Harder qualification rule:
 * - A day qualifies when either Focus/Study + Content >= 60m OR combined logged productive/activity
 *   hours (Study, Content, Desk, Habits, Music) >= 120m.
 * - If today hasn't reached the minimum yet, the streak checks from yesterday
 *   so an active streak is not broken mid-day before logging.
 * - Saturday, Sunday, and any marked Day Off dates with no qualifying hours are skipped (neither break nor add).
 */
export function computeCurrentStreak(
  entries: TimeEntry[] | null | undefined,
  todayYmd: string,
  dayOffDates?: string[]
): number {
  if (!Array.isArray(entries) || entries.length === 0) return 0;

  const anchorToday = isValidYmd(todayYmd) ? todayYmd : formatLocalYMD(new Date());
  const dailyStudyMinutes = new Map<string, number>();
  const dailyOverallMinutes = new Map<string, number>();
  let earliestYmd: string | null = null;

  for (const entry of entries) {
    if (!entry || entry.type === 'day_boundary') continue;
    const assigned = getEntryAssignedDate(entry);
    if (!assigned || !isValidYmd(assigned) || assigned > anchorToday) continue;

    if (entry.type === 'study' || entry.type === 'content') {
      const mins = getSafeDurationMinutes(entry);
      if (mins <= 0) continue;
      dailyStudyMinutes.set(assigned, (dailyStudyMinutes.get(assigned) || 0) + mins);
      dailyOverallMinutes.set(assigned, (dailyOverallMinutes.get(assigned) || 0) + mins);
      if (!earliestYmd || assigned < earliestYmd) {
        earliestYmd = assigned;
      }
    } else if (
      entry.type === 'habit' ||
      entry.type === 'music' ||
      entry.type === 'desk'
    ) {
      const mins = getSafeDurationMinutes(entry);
      if (mins <= 0) continue;
      dailyOverallMinutes.set(assigned, (dailyOverallMinutes.get(assigned) || 0) + mins);
      if (!earliestYmd || assigned < earliestYmd) {
        earliestYmd = assigned;
      }
    }
  }

  if (!earliestYmd) return 0;

  const dayQualifies = (ymd: string): boolean => {
    const studyMins = dailyStudyMinutes.get(ymd) || 0;
    const overallMins = dailyOverallMinutes.get(ymd) || 0;
    return studyMins >= STREAK_MIN_STUDY_MINUTES || overallMins >= STREAK_MIN_OVERALL_MINUTES;
  };

  let streak = 0;
  let cursor = shiftYmd(anchorToday, -1);

  if (dayQualifies(anchorToday)) {
    streak += 1;
  }

  while (cursor >= earliestYmd) {
    const freeDay = isFreeDay(cursor, dayOffDates);

    if (dayQualifies(cursor)) {
      streak += 1;
    } else if (!freeDay) {
      break;
    }

    cursor = shiftYmd(cursor, -1);
  }

  return streak;
}
