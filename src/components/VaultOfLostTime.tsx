import {
  AlertTriangle,
  Archive,
  ArrowRightCircle,
  Calendar,
  Check,
  Edit3,
  History,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { playDeskClick, playEarnedChime } from '../lib/audioAlert';
import { formatLocalYMD, shiftYmd } from '../lib/sessionRollover';
import {
  getLocalWeekMondayYmd,
  getWeekRangeLabel,
  normalizeVaultEntryYmd,
  roundHours2,
} from '../lib/vaultSummary';
import { StudyDecisionItem } from '../lib/studyDecisions';
import { VaultEntry, VaultWeekSummary } from '../types/tracker';
import { UnreconciledPastDay } from './PastDayAuditBanner';
import { StudyDebtBubbleChart } from './StudyDebtBubbleChart';

interface VaultOfLostTimeProps {
  vaultEntries: VaultEntry[];
  vaultWeeklySummaries?: VaultWeekSummary[];
  currentSystemDate?: string;
  decisionItems?: StudyDecisionItem[];
  onKeepCarriedDecision?: (item: StudyDecisionItem, reason?: string) => void;
  onVaultDecision?: (item: StudyDecisionItem, reason?: string) => void;
  unreconciledDays?: UnreconciledPastDay[];
  onVaultPastDay?: (day: UnreconciledPastDay, reason?: string) => void;
  onCarryForwardPastDay?: (day: UnreconciledPastDay, reason: string) => void;
  onCarryForwardVaultEntry?: (entry: VaultEntry, reason: string) => void;
  onUpdateVaultNote?: (entryId: string, newReason: string) => void;
  onReopenTodayVaultEntry?: (entry: VaultEntry) => void;
}

type VaultScope = 'week' | 'last_week' | 'all_time';

function getCurrentWeekRange(): {
  weekStartYmd: string;
  weekEndYmd: string;
  weekLabel: string;
} {
  const now = new Date();
  const dow = now.getDay(); // 0=Sun .. 6=Sat
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday);
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  const fmt = (d: Date) =>
    d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
  return {
    weekStartYmd: formatLocalYMD(monday),
    weekEndYmd: formatLocalYMD(sunday),
    weekLabel: `${fmt(monday)} – ${fmt(sunday)}`,
  };
}

export const VaultOfLostTime: React.FC<VaultOfLostTimeProps> = ({
  vaultEntries,
  vaultWeeklySummaries = [],
  currentSystemDate,
  decisionItems,
  onKeepCarriedDecision,
  onVaultDecision,
  unreconciledDays = [],
  onVaultPastDay,
  onCarryForwardPastDay,
  onCarryForwardVaultEntry,
  onUpdateVaultNote,
  onReopenTodayVaultEntry,
}) => {
  const effectiveTodayYmd = currentSystemDate || formatLocalYMD(new Date());
  // Default to "This Week" lost time, with options for Last Week and All Time
  const [vaultScope, setVaultScope] = useState<VaultScope>('week');
  const [confirmReopenId, setConfirmReopenId] = useState<string | null>(null);

  const { weekStartYmd, weekEndYmd, weekLabel } = useMemo(() => getCurrentWeekRange(), []);
  const lastWeekStartYmd = useMemo(() => shiftYmd(weekStartYmd, -7), [weekStartYmd]);
  const lastWeekEndYmd = useMemo(() => shiftYmd(weekStartYmd, -1), [weekStartYmd]);
  const lastWeekLabel = useMemo(() => getWeekRangeLabel(lastWeekStartYmd), [lastWeekStartYmd]);

  const {
    thisWeekEntries,
    thisWeekHours,
    lastWeekSummary,
    allTimeTotalHours,
    allTimeStudyHours,
    allTimeBreakHours,
    allTimeWeeksCount,
    allTimeEntryCount,
  } = useMemo(() => {
    const weekList: VaultEntry[] = [];
    let weekHrs = 0;
    let rawTotalHrs = 0;
    let rawStudyHrs = 0;
    let rawBreakHrs = 0;
    let rawCount = 0;
    const weekMondays = new Set<string>();

    let lwTotal = 0;
    let lwStudy = 0;
    let lwBreak = 0;
    let lwCount = 0;

    for (const s of vaultWeeklySummaries) {
      rawTotalHrs += s.totalHoursLost || 0;
      rawStudyHrs += s.studyHoursLost || 0;
      rawBreakHrs += s.breakHoursLost || 0;
      rawCount += s.entryCount || 0;
      if (s.entryCount > 0 || s.totalHoursLost > 0) {
        weekMondays.add(s.weekStart);
      }
      if (s.weekStart === lastWeekStartYmd) {
        lwTotal += s.totalHoursLost || 0;
        lwStudy += s.studyHoursLost || 0;
        lwBreak += s.breakHoursLost || 0;
        lwCount += s.entryCount || 0;
      }
    }

    for (const entry of vaultEntries) {
      const hrs = entry.hoursLost || 0;
      const isStudy = entry.type === 'unreconciled_study_debt';
      const isBreak = entry.type === 'unreconciled_break';
      rawTotalHrs += hrs;
      if (isStudy) rawStudyHrs += hrs;
      else if (isBreak) rawBreakHrs += hrs;
      rawCount += 1;

      const normalizedYmd = normalizeVaultEntryYmd(entry.date || '');
      if (normalizedYmd) {
        weekMondays.add(getLocalWeekMondayYmd(normalizedYmd));
      }

      if (normalizedYmd && normalizedYmd >= weekStartYmd && normalizedYmd <= weekEndYmd) {
        weekList.push(entry);
        weekHrs += hrs;
      } else if (
        normalizedYmd &&
        normalizedYmd >= lastWeekStartYmd &&
        normalizedYmd <= lastWeekEndYmd
      ) {
        lwTotal += hrs;
        if (isStudy) lwStudy += hrs;
        else if (isBreak) lwBreak += hrs;
        lwCount += 1;
      }
    }

    return {
      thisWeekEntries: weekList,
      thisWeekHours: roundHours2(weekHrs),
      lastWeekSummary: {
        weekStart: lastWeekStartYmd,
        weekLabel: lastWeekLabel,
        totalHoursLost: roundHours2(lwTotal),
        studyHoursLost: roundHours2(lwStudy),
        breakHoursLost: roundHours2(lwBreak),
        entryCount: lwCount,
      },
      allTimeTotalHours: roundHours2(rawTotalHrs),
      allTimeStudyHours: roundHours2(rawStudyHrs),
      allTimeBreakHours: roundHours2(rawBreakHrs),
      allTimeWeeksCount: weekMondays.size,
      allTimeEntryCount: rawCount,
    };
  }, [
    vaultEntries,
    vaultWeeklySummaries,
    weekStartYmd,
    weekEndYmd,
    lastWeekStartYmd,
    lastWeekEndYmd,
    lastWeekLabel,
  ]);

  // Interactive state for editing reason or carrying forward an archived Vault entry
  const [activeVaultId, setActiveVaultId] = useState<string | null>(null);
  const [vaultMode, setVaultMode] = useState<'carry' | 'edit' | null>(null);
  const [vaultReasonInput, setVaultReasonInput] = useState('');
  const [vaultError, setVaultError] = useState('');

  // Interactive state for pending unreconciled past days
  const [activePastDate, setActivePastDate] = useState<string | null>(null);
  const [pastReasonInput, setPastReasonInput] = useState('');
  const [pastError, setPastError] = useState('');

  const handleOpenVaultAction = (entry: VaultEntry, mode: 'carry' | 'edit') => {
    playDeskClick();
    setActiveVaultId(entry.id);
    setVaultMode(mode);
    setVaultReasonInput(entry.note || '');
    setVaultError('');
  };

  const handleCloseVaultAction = () => {
    setActiveVaultId(null);
    setVaultMode(null);
    setVaultReasonInput('');
    setVaultError('');
  };

  const handleSubmitVaultAction = (entry: VaultEntry) => {
    const trimmed = vaultReasonInput.trim();
    if (!trimmed) {
      setVaultError('Please write a clear reason first.');
      return;
    }

    if (vaultMode === 'carry' && onCarryForwardVaultEntry) {
      playEarnedChime();
      onCarryForwardVaultEntry(entry, trimmed);
      handleCloseVaultAction();
    } else if (vaultMode === 'edit' && onUpdateVaultNote) {
      playDeskClick();
      onUpdateVaultNote(entry.id, trimmed);
      handleCloseVaultAction();
    }
  };

  const resolvedDecisionItems = useMemo<StudyDecisionItem[]>(() => {
    if (decisionItems) return decisionItems;
    return unreconciledDays.map((d) => ({ ...d, origin: 'derived' as const }));
  }, [decisionItems, unreconciledDays]);

  const handleSubmitPastCarryForward = (item: StudyDecisionItem) => {
    const trimmed = pastReasonInput.trim();
    if (!trimmed) {
      setPastError('A written reason is required to carry forward this deficit.');
      return;
    }
    if (onKeepCarriedDecision) {
      playEarnedChime();
      onKeepCarriedDecision(item, trimmed);
      setActivePastDate(null);
      setPastReasonInput('');
      setPastError('');
    } else if (onCarryForwardPastDay) {
      playEarnedChime();
      onCarryForwardPastDay(item, trimmed);
      setActivePastDate(null);
      setPastReasonInput('');
      setPastError('');
    }
  };

  return (
    <div className="space-y-6">
      {/* Overview Card */}
      <div className="studio-card p-6 rounded-2xl bg-[var(--surface-card)] border border-zinc-800/90 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800">
              <Archive className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                Vault of Lost Time
              </h2>
              <p className="label-scandi text-zinc-400 mt-1">
                This Week ({weekLabel}) · Older weeks summarized automatically
              </p>
            </div>
          </div>

          {/* Scope Switcher: This Week | Last Week | All Time */}
          <div
            role="tablist"
            aria-label="Vault time scope"
            className="flex items-center gap-1 p-1 bg-zinc-950 border border-zinc-800 rounded-xl text-xs font-mono shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={vaultScope === 'week'}
              onClick={() => {
                playDeskClick();
                setVaultScope('week');
              }}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                vaultScope === 'week'
                  ? 'bg-emerald-400 text-zinc-950 font-bold shadow-sm'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              This Week
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={vaultScope === 'last_week'}
              onClick={() => {
                playDeskClick();
                setVaultScope('last_week');
              }}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                vaultScope === 'last_week'
                  ? 'bg-amber-400 text-zinc-950 font-bold shadow-sm'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Last Week
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={vaultScope === 'all_time'}
              onClick={() => {
                playDeskClick();
                setVaultScope('all_time');
              }}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                vaultScope === 'all_time'
                  ? 'bg-zinc-100 text-zinc-950 font-bold shadow-sm'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              All Time
            </button>
          </div>
        </div>

        <p className="text-xs font-sans text-zinc-300/90 max-w-3xl leading-relaxed">
          Older weeks are summarized. Recover lost time within the week.
        </p>

        {/* Quick Overview Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 bg-zinc-950/80 border border-emerald-500/35 rounded-xl">
            <span className="label-scandi text-emerald-400 block mb-1.5">
              This Week
            </span>
            <div className="text-2xl sm:text-3xl font-bold font-mono text-white tabular-nums">
              {thisWeekHours} h
            </div>
            <span className="text-[11px] font-sans text-zinc-400">
              {thisWeekEntries.length} {thisWeekEntries.length === 1 ? 'entry' : 'entries'} recoverable
            </span>
          </div>

          <div className="p-4 bg-zinc-950/80 border border-zinc-800 rounded-xl">
            <span className="label-scandi text-amber-300 block mb-1.5">
              Last Week
            </span>
            <div className="text-2xl sm:text-3xl font-bold font-mono text-white tabular-nums">
              {lastWeekSummary.totalHoursLost} h
            </div>
            <span className="text-[11px] font-sans text-zinc-400">
              {lastWeekLabel} · {lastWeekSummary.entryCount}{' '}
              {lastWeekSummary.entryCount === 1 ? 'entry' : 'entries'}
            </span>
          </div>

          <div className="p-4 bg-zinc-950/80 border border-zinc-800 rounded-xl">
            <span className="label-scandi text-zinc-400 block mb-1.5">
              All Time
            </span>
            <div className="text-2xl sm:text-3xl font-bold font-mono text-white tabular-nums">
              {allTimeTotalHours} h
            </div>
            <span className="text-[11px] font-sans text-zinc-400">
              Across {allTimeWeeksCount} {allTimeWeeksCount === 1 ? 'week' : 'weeks'}
            </span>
          </div>
        </div>
      </div>

      {/* D3 Unreconciled Study Debt Bubble Visualization */}
      <StudyDebtBubbleChart
        vaultEntries={vaultEntries}
        activeVaultScope={vaultScope}
        weekStartYmd={weekStartYmd}
        weekEndYmd={weekEndYmd}
        lastWeekStartYmd={lastWeekStartYmd}
        lastWeekEndYmd={lastWeekEndYmd}
        onCarryForwardDateEntry={
          onCarryForwardVaultEntry
            ? (entry) => {
                const isThisWeek = thisWeekEntries.some((w) => w.id === entry.id);
                if (!isThisWeek) return;
                setVaultScope('week');
                handleOpenVaultAction(entry, 'carry');
              }
            : undefined
        }
      />

      {/* Pending Unarchived Past Days (This Week) */}
      {vaultScope === 'week' && resolvedDecisionItems.length > 0 && (
        <div className="studio-card p-5 rounded-2xl bg-[var(--surface-card)] border border-zinc-700 space-y-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-emerald-400 shrink-0" />
            <h3 className="font-display text-lg font-bold tracking-tight text-white">
              Pending Decisions: Previous Weekday Shortfalls
            </h3>
          </div>
          <p className="text-xs text-zinc-400 font-sans">
            These weekdays have uncompleted study quotas. Keep them carried forward in your active focus target, or send them to the Vault.
          </p>

          <div className="space-y-3">
            {resolvedDecisionItems.map((day) => {
              const deficitHm = `${Math.floor(day.deficitMinutes / 60)}h ${(day.deficitMinutes % 60).toString().padStart(2, '0')}m`;
              const loggedHm = `${Math.floor(day.loggedStudyMinutes / 60)}h ${(day.loggedStudyMinutes % 60).toString().padStart(2, '0')}m`;
              const isWritingReason = activePastDate === day.date;

              return (
                <div
                  key={day.date}
                  className="p-3.5 bg-zinc-950/90 border border-zinc-800 rounded-xl space-y-3 text-xs font-mono"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <span className="font-semibold text-zinc-100">{day.dayLabel}</span>
                      <span className="text-zinc-400 ml-2">
                        -{deficitHm} focus shortfall ({loggedHm} / 6h 00m logged)
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {(onKeepCarriedDecision || onCarryForwardPastDay) && (
                        <button
                          type="button"
                          onClick={() => {
                            playDeskClick();
                            setActivePastDate(isWritingReason ? null : day.date);
                            setPastReasonInput('');
                            setPastError('');
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-400 hover:bg-emerald-300 text-zinc-950 font-semibold rounded-lg text-xs transition-colors cursor-pointer"
                        >
                          <ArrowRightCircle className="w-3.5 h-3.5" />
                          <span>
                            {day.origin === 'pending'
                              ? 'Keep Carried Forward'
                              : 'Write Reason & Carry Forward'}
                          </span>
                        </button>
                      )}

                      {(onVaultDecision || onVaultPastDay) && (
                        <button
                          type="button"
                          onClick={() => {
                            const defaultNote = `Unlogged study deficit from ${day.dayLabel} archived to Vault to keep week clean`;
                            if (onVaultDecision) {
                              onVaultDecision(day, defaultNote);
                            } else if (onVaultPastDay) {
                              onVaultPastDay(day, defaultNote);
                            }
                          }}
                          className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-semibold rounded-lg text-xs transition-colors cursor-pointer"
                        >
                          Send to Vault (-{deficitHm})
                        </button>
                      )}
                    </div>
                  </div>

                  {isWritingReason && (
                    <div className="pt-3 border-t border-zinc-800 space-y-2 animate-in fade-in duration-150">
                      <label className="block label-scandi text-emerald-400">
                        Reason for Carrying Forward +{deficitHm} into Active Study Quota:
                      </label>
                      <textarea
                        rows={2}
                        value={pastReasonInput}
                        onChange={(e) => {
                          setPastReasonInput(e.target.value);
                          setPastError('');
                        }}
                        placeholder="e.g. Lab deadline, client work, sick day — making up these hours today..."
                        className="w-full px-3 py-2 text-xs font-mono bg-zinc-900 border border-zinc-700 rounded-lg text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-emerald-400"
                      />
                      {pastError && <p className="text-[11px] text-red-400">{pastError}</p>}
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setActivePastDate(null)}
                          className="px-3 py-1 text-xs text-zinc-400 hover:text-white cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSubmitPastCarryForward(day)}
                          className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold bg-emerald-400 hover:bg-emerald-300 text-zinc-950 rounded-lg transition-colors cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Confirm Carry Forward (+{deficitHm})</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Scope Content */}
      {vaultScope === 'week' && (
        <div className="studio-card p-6 rounded-2xl bg-[var(--surface-card)] border border-zinc-800/80">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="font-display text-lg sm:text-xl font-bold tracking-tight text-white">
              This Week&apos;s Write-Off Ledger ({thisWeekEntries.length})
            </h3>
            <span className="label-scandi text-zinc-500">
              Write a reason to reclaim &amp; carry forward any entry
            </span>
          </div>

          {thisWeekEntries.length > 0 ? (
            <div className="space-y-3">
              {thisWeekEntries.map((entry) => {
                const isSelected = activeVaultId === entry.id;
                const normalizedEntryDate = normalizeVaultEntryYmd(entry.date || '');
                const isDayStillOpen =
                  !!normalizedEntryDate && normalizedEntryDate >= effectiveTodayYmd;
                const isConfirmingReopen = confirmReopenId === entry.id;

                return (
                  <div
                    key={entry.id}
                    className="p-4 bg-zinc-950/60 hover:bg-zinc-900/40 border border-zinc-800/90 rounded-xl transition-colors space-y-3 text-xs font-mono"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-zinc-100 font-semibold">{entry.date}</span>
                          <span aria-hidden="true" className="text-zinc-700">·</span>
                          <span className="text-zinc-400 capitalize">
                            {entry.type.replace(/_/g, ' ')}
                          </span>
                          {isDayStillOpen && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-sans font-semibold bg-amber-500/15 border border-amber-400/40 text-amber-300">
                              Day still open
                            </span>
                          )}
                        </div>
                        <p className="text-zinc-300 font-sans text-xs leading-relaxed">
                          {entry.note || 'No reason written yet.'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 sm:justify-end shrink-0">
                        <div className="text-right mr-2">
                          <span className="text-sm font-bold text-white tabular-nums">
                            -{entry.hoursLost}h
                          </span>
                          <span className="label-scandi text-zinc-500 block">In Vault</span>
                        </div>

                        {isDayStillOpen && onReopenTodayVaultEntry && (
                          <button
                            type="button"
                            onClick={() => {
                              playDeskClick();
                              setConfirmReopenId(isConfirmingReopen ? null : entry.id);
                            }}
                            className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-amber-300 hover:text-amber-200 bg-amber-500/10 border border-amber-400/40 hover:border-amber-300/70 rounded-lg transition-colors cursor-pointer"
                            title="Remove this open-day entry from Vault so today can be tracked normally"
                          >
                            <span>Reopen today</span>
                          </button>
                        )}

                        {onUpdateVaultNote && (
                          <button
                            type="button"
                            onClick={() => handleOpenVaultAction(entry, 'edit')}
                            className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] text-zinc-300 hover:text-white bg-zinc-900 border border-zinc-700 hover:border-zinc-500 rounded-lg transition-colors cursor-pointer"
                            title="Write or edit reason"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Write Reason</span>
                          </button>
                        )}

                        {onCarryForwardVaultEntry && entry.hoursLost > 0 && !isDayStillOpen && (
                          <button
                            type="button"
                            onClick={() => handleOpenVaultAction(entry, 'carry')}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-zinc-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors cursor-pointer"
                            title="Write a reason and move these hours into your active Study Quota"
                          >
                            <ArrowRightCircle className="w-3.5 h-3.5" />
                            <span>Carry Forward (+{entry.hoursLost}h)</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Confirmation Step for Reopen Today */}
                    {isConfirmingReopen && isDayStillOpen && onReopenTodayVaultEntry && (
                      <div className="pt-3 border-t border-amber-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs font-sans animate-in fade-in duration-150">
                        <span className="text-amber-200">
                          Remove this entry from the Vault and reopen today&apos;s quota?
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setConfirmReopenId(null)}
                            className="px-3 py-1 text-xs text-zinc-400 hover:text-white cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              playEarnedChime();
                              onReopenTodayVaultEntry(entry);
                              setConfirmReopenId(null);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-zinc-950 font-bold text-xs cursor-pointer transition-colors"
                          >
                            Confirm Reopen
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Inline Write Reason / Carry Forward Form */}
                    {isSelected && (
                      <div className="pt-3 border-t border-zinc-800/80 space-y-2.5 animate-in fade-in duration-150">
                        <div className="flex items-center justify-between">
                          <label className="label-scandi text-emerald-400">
                            {vaultMode === 'carry'
                              ? `Write Reason & Carry Forward (+${entry.hoursLost}h to Active Focus Quota):`
                              : 'Write or Update Reason for Lost Time:'}
                          </label>
                          <button
                            type="button"
                            onClick={handleCloseVaultAction}
                            className="text-zinc-500 hover:text-white cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <textarea
                          rows={2}
                          value={vaultReasonInput}
                          onChange={(e) => {
                            setVaultReasonInput(e.target.value);
                            setVaultError('');
                          }}
                          placeholder="Explain why these hours were missed and why you're carrying them forward or keeping them archived..."
                          className="w-full px-3 py-2 text-xs font-mono bg-zinc-900 border border-zinc-700 rounded-lg text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-emerald-400"
                        />

                        {vaultError && <span className="text-[11px] text-red-400 block">{vaultError}</span>}

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={handleCloseVaultAction}
                            className="px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSubmitVaultAction(entry)}
                            className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                              vaultMode === 'carry'
                                ? 'bg-emerald-400 hover:bg-emerald-300 text-zinc-950'
                                : 'bg-zinc-100 hover:bg-white text-zinc-950'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>
                              {vaultMode === 'carry'
                                ? `Approve & Carry Forward (+${entry.hoursLost}h)`
                                : 'Save Reason'}
                            </span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-12 border border-dashed border-zinc-800 rounded-xl">
              <History className="w-8 h-8 text-emerald-400/50 mx-auto mb-2" />
              <p className="text-xs font-sans text-zinc-400">
                No lost time archived this week yet. Check Last Week or All Time for weekly summaries.
              </p>
            </div>
          )}
        </div>
      )}

      {vaultScope === 'last_week' && (
        <div className="studio-card p-6 sm:p-8 rounded-2xl bg-[var(--surface-card)] border border-amber-500/30 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="label-scandi text-amber-300 block mb-1">
                Last Week Summary
              </span>
              <h3 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                {lastWeekSummary.weekLabel}
              </h3>
            </div>
            <div className="text-right font-mono tabular-nums">
              <span className="label-scandi text-zinc-400 block mb-1">Entries</span>
              <span className="text-lg font-bold text-white">
                {lastWeekSummary.entryCount}
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pt-4 border-t border-zinc-800/80">
            <div>
              <span className="label-scandi text-zinc-400 block mb-1">
                Total Hours Lost
              </span>
              <div className="text-4xl sm:text-5xl font-mono font-bold tracking-tight text-white tabular-nums">
                {lastWeekSummary.totalHoursLost} <span className="text-xl text-zinc-400">h</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:gap-8 font-mono tabular-nums">
              <div>
                <span className="label-scandi text-emerald-400 block mb-1">Study Debt</span>
                <div className="text-xl font-bold text-zinc-100">
                  {lastWeekSummary.studyHoursLost} h
                </div>
              </div>
              <div>
                <span className="label-scandi text-amber-300 block mb-1">Break Overuse</span>
                <div className="text-xl font-bold text-zinc-100">
                  {lastWeekSummary.breakHoursLost} h
                </div>
              </div>
            </div>
          </div>

          <p className="text-xs font-sans text-zinc-400 pt-2 border-t border-zinc-800/70">
            Older weeks are summarized. Recover lost time within the week.
          </p>
        </div>
      )}

      {vaultScope === 'all_time' && (
        <div className="studio-card p-6 sm:p-8 rounded-2xl bg-[var(--surface-card)] border border-zinc-800/90 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="label-scandi text-emerald-400 block mb-1">
                All-Time Summary
              </span>
              <h3 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                Complete Vault History
              </h3>
            </div>
            <div className="text-right font-mono tabular-nums">
              <span className="label-scandi text-zinc-400 block mb-1">Weeks Tracked</span>
              <span className="text-lg font-bold text-white">
                {allTimeWeeksCount} {allTimeWeeksCount === 1 ? 'week' : 'weeks'}
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pt-4 border-t border-zinc-800/80">
            <div>
              <span className="label-scandi text-zinc-400 block mb-1">
                Total Hours Lost
              </span>
              <div className="text-4xl sm:text-5xl font-mono font-bold tracking-tight text-white tabular-nums">
                {allTimeTotalHours} <span className="text-xl text-zinc-400">h</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 sm:gap-6 font-mono tabular-nums">
              <div>
                <span className="label-scandi text-emerald-400 block mb-1">Study</span>
                <div className="text-lg font-bold text-zinc-100">{allTimeStudyHours} h</div>
              </div>
              <div>
                <span className="label-scandi text-amber-300 block mb-1">Break</span>
                <div className="text-lg font-bold text-zinc-100">{allTimeBreakHours} h</div>
              </div>
              <div>
                <span className="label-scandi text-zinc-400 block mb-1">Entries</span>
                <div className="text-lg font-bold text-zinc-100">{allTimeEntryCount}</div>
              </div>
            </div>
          </div>

          <p className="text-xs font-sans text-zinc-400 pt-2 border-t border-zinc-800/70">
            Older weeks are summarized. Recover lost time within the week.
          </p>
        </div>
      )}
    </div>
  );
};
