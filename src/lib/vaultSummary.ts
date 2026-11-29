import { VaultEntry, VaultWeekSummary } from '../types/tracker';
import { formatLocalYMD, isValidYmd, parseLocalYmd, shiftYmd } from './sessionRollover';

export const MAX_VAULT_SUMMARY_WEEKS = 156;
export const VAULT_COMPACT_CONFIRMED_KEY = 'ptt_vault_compact_confirmed_v1';
export const VAULT_COMPACT_SNOOZED_UNTIL_KEY = 'ptt_vault_compact_snoozed_until_v1';
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

export function roundHours2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function normalizeVaultEntryYmd(rawDate: string): string | null {
  if (typeof rawDate !== 'string') return null;
  const trimmed = rawDate.trim();
  if (!trimmed) return null;
  if (trimmed.length > 10) {
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      const ymd = formatLocalYMD(parsed);
      return isValidYmd(ymd) ? ymd : null;
    }
    return null;
  }
  return isValidYmd(trimmed) ? trimmed : null;
}

export function getLocalWeekMondayYmd(ymd: string): string {
  const base = isValidYmd(ymd) ? parseLocalYmd(ymd) : new Date();
  const dow = base.getDay(); // 0=Sun .. 6=Sat
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(base.getFullYear(), base.getMonth(), base.getDate() + diffToMonday);
  return formatLocalYMD(monday);
}

export function getWeekRangeLabel(weekStartYmd: string): string {
  const monday = parseLocalYmd(weekStartYmd);
  const sundayYmd = shiftYmd(weekStartYmd, 6);
  const sunday = parseLocalYmd(sundayYmd);
  const fmt = (d: Date) =>
    d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
  return `${fmt(monday)} – ${fmt(sunday)}`;
}

export function normalizeVaultWeeklySummaries(raw: unknown): VaultWeekSummary[] {
  if (!Array.isArray(raw)) return [];
  const byWeek = new Map<string, VaultWeekSummary>();

  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.weekStart !== 'string' || !isValidYmd(obj.weekStart)) continue;
    const weekStart = getLocalWeekMondayYmd(obj.weekStart);

    const total = typeof obj.totalHoursLost === 'number' && Number.isFinite(obj.totalHoursLost)
      ? Math.max(0, obj.totalHoursLost)
      : 0;
    const study = typeof obj.studyHoursLost === 'number' && Number.isFinite(obj.studyHoursLost)
      ? Math.max(0, obj.studyHoursLost)
      : 0;
    const brk = typeof obj.breakHoursLost === 'number' && Number.isFinite(obj.breakHoursLost)
      ? Math.max(0, obj.breakHoursLost)
      : 0;
    const count = typeof obj.entryCount === 'number' && Number.isFinite(obj.entryCount)
      ? Math.max(0, Math.round(obj.entryCount))
      : 0;

    const existing = byWeek.get(weekStart);
    if (existing) {
      existing.totalHoursLost = roundHours2(existing.totalHoursLost + total);
      existing.studyHoursLost = roundHours2(existing.studyHoursLost + study);
      existing.breakHoursLost = roundHours2(existing.breakHoursLost + brk);
      existing.entryCount += count;
    } else {
      byWeek.set(weekStart, {
        weekStart,
        totalHoursLost: roundHours2(total),
        studyHoursLost: roundHours2(study),
        breakHoursLost: roundHours2(brk),
        entryCount: count,
      });
    }
  }

  return Array.from(byWeek.values())
    .sort((a, b) => (a.weekStart > b.weekStart ? -1 : a.weekStart < b.weekStart ? 1 : 0))
    .slice(0, MAX_VAULT_SUMMARY_WEEKS);
}

export interface CompactVaultResult {
  nextEntries: VaultEntry[];
  nextSummaries: VaultWeekSummary[];
  compactedCount: number;
  compactedWeeksCount: number;
  compactedHoursTotal: number;
  didChange: boolean;
}

export function compactVaultEntries(
  entries: VaultEntry[],
  summaries: VaultWeekSummary[],
  todayYmd: string
): CompactVaultResult {
  const currentWeekMonday = getLocalWeekMondayYmd(todayYmd);
  const summaryMap = new Map<string, VaultWeekSummary>();

  for (const s of normalizeVaultWeeklySummaries(summaries)) {
    summaryMap.set(s.weekStart, { ...s });
  }

  const nextEntries: VaultEntry[] = [];
  const affectedWeeks = new Set<string>();
  let compactedCount = 0;
  let compactedHoursRaw = 0;

  for (const entry of entries) {
    const entryYmd = normalizeVaultEntryYmd(entry.date);
    if (!entryYmd || entryYmd >= currentWeekMonday) {
      nextEntries.push(entry);
      continue;
    }

    const weekStart = getLocalWeekMondayYmd(entryYmd);
    const hrs =
      typeof entry.hoursLost === 'number' && Number.isFinite(entry.hoursLost)
        ? Math.max(0, entry.hoursLost)
        : 0;
    const isStudy = entry.type === 'unreconciled_study_debt';
    const isBreak = entry.type === 'unreconciled_break';

    const existing = summaryMap.get(weekStart) || {
      weekStart,
      totalHoursLost: 0,
      studyHoursLost: 0,
      breakHoursLost: 0,
      entryCount: 0,
    };

    existing.totalHoursLost = roundHours2(existing.totalHoursLost + hrs);
    if (isStudy) {
      existing.studyHoursLost = roundHours2(existing.studyHoursLost + hrs);
    } else if (isBreak) {
      existing.breakHoursLost = roundHours2(existing.breakHoursLost + hrs);
    }
    existing.entryCount += 1;

    summaryMap.set(weekStart, existing);
    affectedWeeks.add(weekStart);
    compactedCount += 1;
    compactedHoursRaw += hrs;
  }

  const nextSummaries = Array.from(summaryMap.values())
    .sort((a, b) => (a.weekStart > b.weekStart ? -1 : a.weekStart < b.weekStart ? 1 : 0))
    .slice(0, MAX_VAULT_SUMMARY_WEEKS);

  return {
    nextEntries,
    nextSummaries,
    compactedCount,
    compactedWeeksCount: affectedWeeks.size,
    compactedHoursTotal: roundHours2(compactedHoursRaw),
    didChange: compactedCount > 0 || summaries.length > MAX_VAULT_SUMMARY_WEEKS,
  };
}

export function hasConfirmedVaultCompaction(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(VAULT_COMPACT_CONFIRMED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markVaultCompactionConfirmed(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(VAULT_COMPACT_CONFIRMED_KEY, 'true');
    localStorage.removeItem(VAULT_COMPACT_SNOOZED_UNTIL_KEY);
  } catch {
    // ignore storage write error
  }
}

export function isVaultCompactionSnoozed(nowMs = Date.now()): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    const raw = localStorage.getItem(VAULT_COMPACT_SNOOZED_UNTIL_KEY);
    if (!raw) return false;
    const until = Number(raw);
    return Number.isFinite(until) && until > nowMs;
  } catch {
    return false;
  }
}

export function snoozeVaultCompaction24h(nowMs = Date.now()): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(
      VAULT_COMPACT_SNOOZED_UNTIL_KEY,
      String(nowMs + TWENTY_FOUR_HOURS_MS)
    );
  } catch {
    // ignore storage write error
  }
}
