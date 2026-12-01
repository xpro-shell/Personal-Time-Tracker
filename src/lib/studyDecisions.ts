import { PendingStudyDecision, VaultEntry } from '../types/tracker';
import { formatLocalYMD, isValidYmd, shiftYmd } from './sessionRollover';

export interface StudyDecisionItem {
  date: string; // YYYY-MM-DD
  dayLabel: string;
  loggedStudyMinutes: number;
  studyQuotaMinutes: number; // 360
  deficitMinutes: number;
  origin: 'pending' | 'derived';
}

export interface ResolvePendingDecisionInput {
  date: string;
  action: 'keep' | 'vault';
  reason?: string;
  todayYmd?: string;
  pendingStudyDecisions: PendingStudyDecision[];
  studyDeficitCarryForwardMinutes: number;
  vaultEntries: VaultEntry[];
  reconciledDates: string[];
  rolledOverDates: string[];
  carriedDates: string[];
}

export interface ResolvePendingDecisionResult {
  nextPendingStudyDecisions: PendingStudyDecision[];
  nextStudyDeficitCarryForwardMinutes: number;
  nextVaultEntries: VaultEntry[];
  nextReconciledDates: string[];
  nextRolledOverDates: string[];
  nextCarriedDates: string[];
}

export function normalizePendingStudyDecisions(list: unknown): PendingStudyDecision[] {
  if (!Array.isArray(list)) return [];
  const byDate = new Map<string, PendingStudyDecision>();
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (!isValidYmd(rec.date)) continue;
    const mins = typeof rec.deficitMinutes === 'number' && Number.isFinite(rec.deficitMinutes)
      ? Math.round(rec.deficitMinutes)
      : 0;
    if (mins <= 0) continue;
    byDate.set(rec.date, { date: rec.date, deficitMinutes: mins });
  }
  return Array.from(byDate.values()).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

export function expireOldPendingDecisions(
  pendingStudyDecisions: PendingStudyDecision[],
  todayYmd: string,
  maxAgeDays = 7
): PendingStudyDecision[] {
  if (!Array.isArray(pendingStudyDecisions) || pendingStudyDecisions.length === 0) {
    return [];
  }
  const effectiveToday = isValidYmd(todayYmd) ? todayYmd : formatLocalYMD(new Date());
  const cutoffYmd = shiftYmd(effectiveToday, -Math.max(0, Math.floor(maxAgeDays)));
  return normalizePendingStudyDecisions(pendingStudyDecisions).filter(
    (d) => d.date >= cutoffYmd
  );
}

export function resolvePendingStudyDecision(
  input: ResolvePendingDecisionInput
): ResolvePendingDecisionResult {
  const {
    date,
    action,
    reason,
    todayYmd,
    pendingStudyDecisions = [],
    studyDeficitCarryForwardMinutes,
    vaultEntries = [],
    reconciledDates = [],
    rolledOverDates = [],
    carriedDates = [],
  } = input;

  const record = pendingStudyDecisions.find((d) => d.date === date);
  if (!record || !isValidYmd(date)) {
    return {
      nextPendingStudyDecisions: pendingStudyDecisions,
      nextStudyDeficitCarryForwardMinutes: studyDeficitCarryForwardMinutes,
      nextVaultEntries: vaultEntries,
      nextReconciledDates: reconciledDates,
      nextRolledOverDates: rolledOverDates,
      nextCarriedDates: carriedDates,
    };
  }

  const effectiveToday =
    todayYmd && isValidYmd(todayYmd) ? todayYmd : formatLocalYMD(new Date());

  const nextPendingStudyDecisions = pendingStudyDecisions.filter((d) => d.date !== date);
  const nextReconciledDates = reconciledDates.includes(date)
    ? reconciledDates
    : [...reconciledDates, date];
  const nextRolledOverDates = rolledOverDates.includes(date)
    ? rolledOverDates
    : [...rolledOverDates, date];

  if (action === 'keep') {
    const nextCarriedDates = carriedDates.includes(date) ? carriedDates : [...carriedDates, date];
    return {
      nextPendingStudyDecisions,
      nextStudyDeficitCarryForwardMinutes: studyDeficitCarryForwardMinutes,
      nextVaultEntries: vaultEntries,
      nextReconciledDates,
      nextRolledOverDates,
      nextCarriedDates,
    };
  }

  // action === 'vault'
  if (date >= effectiveToday) {
    return {
      nextPendingStudyDecisions: pendingStudyDecisions,
      nextStudyDeficitCarryForwardMinutes: studyDeficitCarryForwardMinutes,
      nextVaultEntries: vaultEntries,
      nextReconciledDates: reconciledDates,
      nextRolledOverDates: rolledOverDates,
      nextCarriedDates: carriedDates,
    };
  }

  const safeCarry = Math.max(0, studyDeficitCarryForwardMinutes);
  const amountToVault = Math.min(Math.max(0, record.deficitMinutes), safeCarry);
  const nextCarriedDates = carriedDates.filter((d) => d !== date);

  if (amountToVault <= 0) {
    return {
      nextPendingStudyDecisions,
      nextStudyDeficitCarryForwardMinutes: safeCarry,
      nextVaultEntries: vaultEntries,
      nextReconciledDates,
      nextRolledOverDates,
      nextCarriedDates,
    };
  }

  const nextCarry = Math.max(0, safeCarry - amountToVault);
  const hoursLost = Math.round((amountToVault / 60) * 100) / 100;
  const trimmedReason = reason?.trim();
  const nowIso = new Date().toISOString();

  const vaultItem: VaultEntry = {
    id: `local_v_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    userId: 'local_desktop_user',
    date,
    hoursLost,
    type: 'unreconciled_study_debt',
    note:
      trimmedReason ||
      `Unreconciled study deficit from ${date} sent to Vault of Lost Time.`,
    createdAt: nowIso,
  };

  const nextVaultEntries = [
    ...vaultEntries.filter((v) => !(v.date === date && v.type === 'unreconciled_study_debt')),
    vaultItem,
  ];

  return {
    nextPendingStudyDecisions,
    nextStudyDeficitCarryForwardMinutes: nextCarry,
    nextVaultEntries,
    nextReconciledDates,
    nextRolledOverDates,
    nextCarriedDates,
  };
}
