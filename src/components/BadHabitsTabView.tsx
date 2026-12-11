import {
  AlertCircle,
  Check,
  CheckCircle2,
  EyeOff,
  Flame,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { playDeskClick } from '../lib/audioAlert';
import {
  addBadHabitItem,
  BadHabitItem,
  BadHabitsState,
  computeBadHabitStreakStats,
  getBadHabitOccurrenceCount,
  getBadHabitStatusOnDate,
  logBadHabitOccurrence,
  removeBadHabitItem,
  undoBadHabitOccurrence,
  updateBadHabitItem,
} from '../lib/badHabits';
import { shiftYmd } from '../lib/sessionRollover';
import { StudioThemeId } from '../types/tracker';
import { ActivityStreakButton } from './ActivityStreakButton';

interface BadHabitsTabViewProps {
  state: BadHabitsState;
  onChangeState: (next: BadHabitsState) => void;
  selectedDate: string;
  todayYmd: string;
  studioTheme: StudioThemeId;
}

const WEEKDAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function getShortDayInitial(ymd: string): string {
  const [y, m, d] = ymd.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d) return '·';
  const dt = new Date(y, m - 1, d);
  return WEEKDAY_INITIALS[dt.getDay()] ?? '·';
}

export const BadHabitsTabView: React.FC<BadHabitsTabViewProps> = ({
  state,
  onChangeState,
  selectedDate,
  todayYmd,
  studioTheme,
}) => {
  const [newName, setNewName] = useState('');
  const [newNote, setNewNote] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editNote, setEditNote] = useState('');
  const [lastUndoNotice, setLastUndoNotice] = useState<{
    habitId: string;
    name: string;
    date: string;
  } | null>(null);

  const isPearl = studioTheme === 'pearl';
  const isAmoled = studioTheme === 'amoled';
  const activeDate = selectedDate || todayYmd;

  const recentDates = useMemo(() => {
    const list: string[] = [];
    for (let i = -6; i <= 0; i++) {
      list.push(shiftYmd(activeDate, i));
    }
    return list;
  }, [activeDate]);

  const cardSurfaceCls = isPearl
    ? 'studio-card bg-[#ffffff] border-[#d5b4c4] text-[#1f0e19]'
    : isAmoled
    ? 'studio-card bg-[#050709] border-white/20 text-white'
    : 'studio-card bg-gradient-to-br from-[#0e2019] via-[#121215] to-[#0f1714] border-emerald-500/25 hover:border-emerald-400/50 text-zinc-100';

  const wellCls = isPearl
    ? 'bg-[#f3e6ed] border-[#d2b1c1] text-[#1f0e19]'
    : isAmoled
    ? 'bg-black border-white/15 text-zinc-100'
    : 'bg-zinc-950/80 border-zinc-800/90 text-zinc-100';

  const mutedTextCls = isPearl ? 'text-[#523346]' : 'text-zinc-400';
  const primaryTextCls = isPearl ? 'text-[#1f0e19]' : 'text-white';
  const emeraldInkCls = isPearl ? 'text-[#065f46]' : 'text-emerald-400';
  const amberInkCls = isPearl ? 'text-[#92400e]' : 'text-amber-300';

  if (!state.enabled) {
    return (
      <div
        className={`relative rounded-2xl border p-6 sm:p-7 overflow-hidden ${
          isPearl
            ? 'studio-card bg-[#ffffff] border-[#d5b4c4] text-[#1f0e19]'
            : isAmoled
            ? 'studio-card bg-[#050709] border-white/20 text-white'
            : 'studio-card bg-gradient-to-br from-[#0e211a] via-[#121215] to-[#0f1714] border-emerald-500/30 text-zinc-100'
        }`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-16 w-44 h-44 rounded-full blur-3xl opacity-25"
          style={{ background: 'radial-gradient(circle, #10b981, transparent 70%)' }}
        />

        <div className="relative flex flex-col items-center text-center space-y-4">
          <div
            className={`w-12 h-12 rounded-2xl border flex items-center justify-center shadow-sm ${
              isPearl
                ? 'bg-[#ecfdf5] border-[#6ee7b7] text-[#065f46]'
                : 'bg-emerald-500/15 border-emerald-400/40 text-emerald-400'
            }`}
          >
            <ShieldCheck className="w-6 h-6" />
          </div>

          <div className="space-y-1.5 max-w-lg">
            <span className={`label-scandi block ${emeraldInkCls}`}>
              Private Self-Awareness · Zero Pressure
            </span>
            <h3 className={`font-display text-xl sm:text-2xl font-bold tracking-tight ${primaryTextCls}`}>
              Optional Bad Habits Shield
            </h3>
            <p className={`text-xs sm:text-sm font-sans leading-relaxed ${mutedTextCls}`}>
              Stay mindful of habits you prefer to leave behind. Nothing needs to be checked off on good days—each habit begins every morning as{' '}
              <strong className={`font-semibold ${emeraldInkCls}`}>Avoided</strong> automatically.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 w-full max-w-2xl text-left">
            <div className={`p-3 rounded-xl border ${wellCls}`}>
              <div className={`flex items-center gap-1.5 text-xs font-semibold ${emeraldInkCls}`}>
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>Auto-Avoided Start</span>
              </div>
              <p className={`text-[11px] font-sans mt-1 leading-snug ${mutedTextCls}`}>
                Quiet by default—only log if an occurrence happens.
              </p>
            </div>
            <div className={`p-3 rounded-xl border ${wellCls}`}>
              <div className={`flex items-center gap-1.5 text-xs font-semibold ${amberInkCls}`}>
                <Undo2 className="w-3.5 h-3.5 shrink-0" />
                <span>Instant 1-Tap Undo</span>
              </div>
              <p className={`text-[11px] font-sans mt-1 leading-snug ${mutedTextCls}`}>
                Tapped by mistake? Reverse any entry immediately.
              </p>
            </div>
            <div className={`p-3 rounded-xl border ${wellCls}`}>
              <div className={`flex items-center gap-1.5 text-xs font-semibold ${primaryTextCls}`}>
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Private &amp; Zero XP Loss</span>
              </div>
              <p className={`text-[11px] font-sans mt-1 leading-snug ${mutedTextCls}`}>
                Never deducts XP, never nags, never shown in alerts.
              </p>
            </div>
          </div>

          <div className="pt-1">
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onChangeState({ ...state, enabled: true });
              }}
              className={`interactive-press inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-all shadow-sm ${
                isPearl
                  ? 'bg-[#065f46] hover:bg-[#047857] text-white'
                  : 'bg-gradient-to-r from-emerald-400 to-teal-300 hover:brightness-110 text-zinc-950 shadow-[0_0_18px_-4px_rgba(52,211,153,0.5)]'
              }`}
            >
              <Plus className="w-4 h-4" />
              <span>Enable Bad Habits Tracker</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleAddHabit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    playDeskClick();
    onChangeState(addBadHabitItem(state, newName, newNote));
    setNewName('');
    setNewNote('');
    setIsAdding(false);
  };

  const handleStartEdit = (item: BadHabitItem) => {
    playDeskClick();
    setEditingId(item.id);
    setEditName(item.name);
    setEditNote(item.note || '');
  };

  const handleSaveEdit = (habitId: string) => {
    if (!editName.trim()) return;
    playDeskClick();
    onChangeState(updateBadHabitItem(state, habitId, { name: editName, note: editNote }));
    setEditingId(null);
  };

  const handleLogOccurrence = (item: BadHabitItem) => {
    playDeskClick();
    onChangeState(logBadHabitOccurrence(state, item.id, activeDate));
    setLastUndoNotice({ habitId: item.id, name: item.name, date: activeDate });
  };

  const handleUndoOccurrence = (habitId: string, dateYmd: string) => {
    playDeskClick();
    onChangeState(undoBadHabitOccurrence(state, habitId, dateYmd));
    if (lastUndoNotice?.habitId === habitId && lastUndoNotice.date === dateYmd) {
      setLastUndoNotice(null);
    }
  };

  const totalCount = state.habits.length;
  const avoidedCount = state.habits.filter(
    (h) => getBadHabitStatusOnDate(state, h.id, activeDate) === 'avoided'
  ).length;
  const clearRatioPct = totalCount > 0 ? Math.round((avoidedCount / totalCount) * 100) : 100;

  return (
    <div className="space-y-4">
      {/* Premium Habits-Matched Overview Strip */}
      <div
        className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${cardSurfaceCls}`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
              isPearl
                ? 'bg-[#ecfdf5] border-[#6ee7b7] text-[#065f46]'
                : 'bg-emerald-500/15 border-emerald-400/35 text-emerald-400'
            }`}
          >
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`font-display text-base font-bold tracking-tight ${primaryTextCls}`}>
                {totalCount === 0
                  ? 'Habit Shield Ready'
                  : `${avoidedCount} of ${totalCount} Avoided`}
              </span>
              {totalCount > 0 && (
                <span
                  className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-semibold tabular-nums ${
                    isPearl
                      ? 'bg-[#ecfdf5] border-[#6ee7b7] text-[#065f46]'
                      : 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                  }`}
                >
                  {clearRatioPct}% clear · {activeDate === todayYmd ? 'today' : activeDate}
                </span>
              )}
            </div>
            <p className={`text-[11px] font-sans mt-0.5 truncate ${mutedTextCls}`}>
              Resets cleanly to Avoided each day · private &amp; zero XP impact
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              playDeskClick();
              setIsAdding((v) => !v);
            }}
            className={`interactive-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
              isPearl
                ? 'bg-[#065f46] hover:bg-[#047857] text-white shadow-xs'
                : 'bg-gradient-to-r from-emerald-400 to-teal-300 hover:brightness-110 text-zinc-950 font-bold shadow-[0_0_16px_-4px_rgba(52,211,153,0.5)]'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Habit to Avoid</span>
          </button>
          <button
            type="button"
            onClick={() => {
              playDeskClick();
              onChangeState({ ...state, enabled: false });
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${wellCls} ${mutedTextCls} hover:text-current`}
            title="Hide Bad Habits tracker without erasing saved records"
          >
            <EyeOff className="w-3.5 h-3.5" />
            <span>Hide</span>
          </button>
        </div>
      </div>

      {/* Quick Undo Toast for Deliberate Logs */}
      {lastUndoNotice && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border ${
            isPearl
              ? 'bg-[#fffbeb] border-[#d97706]/50 text-[#1f0e19]'
              : 'bg-amber-500/10 border-amber-400/40 text-zinc-100'
          }`}
        >
          <span className="text-xs font-sans">
            Logged <strong>{lastUndoNotice.name}</strong> for {lastUndoNotice.date}. Every new day resets calmly to Avoided.
          </span>
          <button
            type="button"
            onClick={() => handleUndoOccurrence(lastUndoNotice.habitId, lastUndoNotice.date)}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer shrink-0 transition-colors ${
              isPearl
                ? 'border-[#d97706]/60 bg-white text-[#92400e] hover:bg-[#fef3c7]'
                : 'border-amber-400/45 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
            }`}
          >
            <Undo2 className="w-3 h-3" />
            <span>Undo</span>
          </button>
        </div>
      )}

      {/* Add Form */}
      {isAdding && (
        <form
          onSubmit={handleAddHabit}
          className={`rounded-2xl border p-4 space-y-3 ${cardSurfaceCls}`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className={`label-scandi ${emeraldInkCls}`}>New Habit to Leave Behind</span>
            <button
              type="button"
              onClick={() => setIsAdding(false)}
              className={`p-1 rounded-lg cursor-pointer ${mutedTextCls} hover:text-current`}
              aria-label="Close form"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Habit to avoid (e.g., Late-night scrolling)"
              aria-label="Habit name"
              autoFocus
              maxLength={60}
              className={`px-3 py-2 rounded-xl border text-xs focus:outline-none focus:border-emerald-400 ${wellCls}`}
            />
            <input
              type="text"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder="Supportive note or replacement cue (optional)"
              aria-label="Habit note"
              maxLength={140}
              className={`px-3 py-2 rounded-xl border text-xs focus:outline-none focus:border-emerald-400 ${wellCls}`}
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsAdding(false)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-medium cursor-pointer ${wellCls} ${mutedTextCls}`}
            >
              Cancel
            </button>
            <button
              type="submit"
              className={`px-4 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                isPearl
                  ? 'bg-[#065f46] hover:bg-[#047857] text-white'
                  : 'bg-emerald-400 hover:bg-emerald-300 text-zinc-950'
              }`}
            >
              Save Habit
            </button>
          </div>
        </form>
      )}

      {/* Habits Grid */}
      {state.habits.length === 0 ? (
        <div className={`rounded-2xl border p-7 text-center space-y-2 ${cardSurfaceCls}`}>
          <p className={`font-display text-lg font-bold ${primaryTextCls}`}>No habits listed yet</p>
          <p className={`text-xs font-sans max-w-md mx-auto leading-relaxed ${mutedTextCls}`}>
            Add any habit you prefer to avoid. Unlogged days count as Avoided automatically—zero pressure and no XP penalties.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {state.habits.map((item) => {
            const status = getBadHabitStatusOnDate(state, item.id, activeDate);
            const isAvoided = status === 'avoided';
            const count = getBadHabitOccurrenceCount(state, item.id, activeDate);
            const badStreakStats = computeBadHabitStreakStats(state, item, activeDate);
            const isEditing = editingId === item.id;
            const sevenDayAvoidedCount = recentDates.filter(
              (d) => getBadHabitStatusOnDate(state, item.id, d) === 'avoided'
            ).length;
            const sevenDayClearPct = Math.round((sevenDayAvoidedCount / recentDates.length) * 100);

            const perCardBgCls = isPearl
              ? isAvoided
                ? 'studio-card bg-[#ffffff] border-[#d5b4c4] hover:border-[#047857]/60 text-[#1f0e19]'
                : 'studio-card bg-[#ffffff] border-[#d97706]/55 hover:border-[#d97706] text-[#1f0e19]'
              : isAmoled
              ? isAvoided
                ? 'studio-card bg-[#050709] border-white/25 hover:border-emerald-400/60 text-white'
                : 'studio-card bg-[#050709] border-amber-400/50 text-white'
              : isAvoided
              ? 'studio-card bg-gradient-to-br from-[#0e211a] via-[#121215] to-[#0f1714] border-emerald-500/35 hover:border-emerald-400/65 text-zinc-100'
              : 'studio-card bg-gradient-to-br from-[#1f170c] via-[#121215] to-[#17130d] border-amber-400/50 hover:border-amber-300/75 text-zinc-100';

            return (
              <div
                key={item.id}
                className={`p-5 rounded-2xl border overflow-hidden relative flex flex-col justify-between gap-4 transition-all ${perCardBgCls}`}
              >
                {/* Ambient Corner Glow (dark themes; automatically hidden in Pearl via .studio-card CSS) */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-14 -right-14 w-32 h-32 rounded-full blur-3xl opacity-30"
                  style={{
                    background: `radial-gradient(circle, ${isAvoided ? '#10b981' : '#f59e0b'}, transparent 70%)`,
                  }}
                />

                {isEditing ? (
                  <div className="space-y-2.5 relative">
                    <div className={`label-scandi ${mutedTextCls}`}>Edit Habit</div>
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      maxLength={60}
                      aria-label="Edit habit name"
                      className={`w-full px-3 py-2 rounded-xl border text-xs focus:outline-none focus:border-emerald-400 ${wellCls}`}
                    />
                    <input
                      type="text"
                      value={editNote}
                      onChange={(e) => setEditNote(e.target.value)}
                      placeholder="Optional supportive note or cue"
                      maxLength={140}
                      aria-label="Edit habit note"
                      className={`w-full px-3 py-2 rounded-xl border text-xs focus:outline-none focus:border-emerald-400 ${wellCls}`}
                    />
                    <div className="flex items-center justify-end gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className={`p-2 rounded-xl border cursor-pointer ${wellCls}`}
                        aria-label="Cancel edit"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(item.id)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1 ${
                          isPearl
                            ? 'bg-[#065f46] text-white hover:bg-[#047857]'
                            : 'bg-emerald-400 text-zinc-950 hover:bg-emerald-300'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Save</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Top Card Header (matches HabitCard anatomy) */}
                    <div
                      className={`flex items-center justify-between pb-3 border-b relative gap-2 ${
                        isPearl ? 'border-[#e2c8d5]' : 'border-zinc-800/70'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl border flex items-center justify-center shadow-xs shrink-0 ${
                            isAvoided
                              ? isPearl
                                ? 'bg-[#ecfdf5] border-[#6ee7b7] text-[#065f46]'
                                : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                              : isPearl
                              ? 'bg-[#fef3c7] border-[#d97706]/55 text-[#92400e]'
                              : 'bg-amber-500/15 border-amber-500/40 text-amber-400'
                          }`}
                        >
                          {isAvoided ? (
                            <ShieldCheck className="w-4 h-4" />
                          ) : (
                            <AlertCircle className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <h3
                            className={`font-display text-lg sm:text-xl font-bold tracking-tight truncate ${primaryTextCls}`}
                          >
                            {item.name}
                          </h3>
                          <span className={`label-scandi block mt-0.5 truncate ${mutedTextCls}`}>
                            {isAvoided ? (
                              <>
                                Avoided today
                              </>
                            ) : (
                              <>
                                Logged ·{' '}
                                <span className={amberInkCls}>{count}× on {activeDate}</span>
                              </>
                            )}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <ActivityStreakButton
                          currentStreak={badStreakStats.currentStreak}
                          highestStreak={badStreakStats.highestStreak}
                          unit="d"
                          labelSuffix="clear"
                          activityName={`${item.name} Avoided`}
                          isPearl={isPearl}
                          compact
                        />
                        <button
                          type="button"
                          onClick={() => handleStartEdit(item)}
                          aria-label={`Edit ${item.name}`}
                          title="Edit habit"
                          className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                            isPearl
                              ? 'bg-[#f3e6ed] border-[#d2b1c1] text-[#523346] hover:text-[#1f0e19] hover:border-[#b894a6]'
                              : 'bg-zinc-900/80 border-zinc-800/80 text-zinc-400 hover:text-white hover:bg-zinc-800'
                          }`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            playDeskClick();
                            onChangeState(removeBadHabitItem(state, item.id));
                          }}
                          aria-label={`Remove ${item.name}`}
                          title="Remove habit"
                          className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                            isPearl
                              ? 'bg-[#f3e6ed] border-[#d2b1c1] text-[#523346] hover:text-[#be123c] hover:border-[#be123c]/50'
                              : 'bg-zinc-900/80 border-zinc-800/80 text-zinc-400 hover:text-rose-400 hover:bg-zinc-800'
                          }`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Optional Supportive Note */}
                    {item.note && (
                      <p
                        className={`text-xs font-sans leading-relaxed break-words -mt-1 ${
                          isPearl ? 'text-[#3a1f30]' : 'text-zinc-300/90'
                        }`}
                      >
                        {item.note}
                      </p>
                    )}

                    {/* Metric Progress + 7-Day Rhythm Tray */}
                    <div className="space-y-2.5 relative">
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className={`label-scandi ${mutedTextCls}`}>7-Day Clarity</span>
                        <span className={`tabular-nums font-semibold ${primaryTextCls}`}>
                          {sevenDayAvoidedCount} / {recentDates.length} days ({sevenDayClearPct}%)
                        </span>
                      </div>

                      <div
                        className={`w-full h-2 rounded-full border overflow-hidden ${
                          isPearl
                            ? 'bg-[#f3e6ed] border-[#d2b1c1]'
                            : 'bg-zinc-950 border-zinc-800/90'
                        }`}
                      >
                        <div
                          className={`h-full rounded-full transition-all duration-500 progress-shimmer ${
                            isAvoided
                              ? isPearl
                                ? 'bg-gradient-to-r from-[#065f46] to-[#10b981]'
                                : 'bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-300'
                              : isPearl
                              ? 'bg-gradient-to-r from-[#d97706] to-[#f59e0b]'
                              : 'bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-300'
                          }`}
                          style={{ width: `${sevenDayClearPct}%` }}
                        />
                      </div>

                      {/* Tactile 7-Day Rhythm Matrix Tray */}
                      <div
                        className={`grid grid-cols-7 gap-1.5 p-2 rounded-xl border ${wellCls}`}
                        title="Past 7 days (green = avoided, amber = logged)"
                      >
                        {recentDates.map((d) => {
                          const dayDid = getBadHabitStatusOnDate(state, item.id, d) === 'did_it';
                          const isCurrentDay = d === activeDate;
                          return (
                            <div
                              key={d}
                              aria-label={`${d}: ${dayDid ? 'Did it' : 'Avoided'}`}
                              title={`${d}: ${dayDid ? 'Did it' : 'Avoided'}`}
                              className={`flex flex-col items-center gap-1 py-1 rounded-lg ${
                                isCurrentDay
                                  ? isPearl
                                    ? 'bg-[#ffffff] ring-1 ring-[#be123c]/35'
                                    : 'bg-white/[0.06] ring-1 ring-white/25'
                                  : ''
                              }`}
                            >
                              <span className={`text-[9px] font-mono font-semibold ${mutedTextCls}`}>
                                {getShortDayInitial(d)}
                              </span>
                              <span
                                className={`w-full max-w-[18px] h-1.5 rounded-full ${
                                  dayDid
                                    ? isPearl
                                      ? 'bg-[#d97706]'
                                      : 'bg-amber-400'
                                    : isPearl
                                    ? 'bg-[#059669]'
                                    : 'bg-emerald-400/85'
                                }`}
                              />
                            </div>
                          );
                        })}
                      </div>

                      {/* Quiet Status Line */}
                      <div className="flex items-center justify-between text-[11px] font-mono">
                        <span
                          className={`flex items-center gap-1.5 font-semibold ${
                            isAvoided ? emeraldInkCls : amberInkCls
                          }`}
                        >
                          {isAvoided ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <Flame className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>
                            {isAvoided
                              ? `Clean on ${activeDate === todayYmd ? 'today' : activeDate}`
                              : `Logged ${count}× · Undo anytime`}
                          </span>
                        </span>
                      </div>
                    </div>

                    {/* Deliberate Action Row */}
                    <div
                      className={`flex items-center gap-2 pt-3 border-t ${
                        isPearl ? 'border-[#e2c8d5]' : 'border-zinc-800/70'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleLogOccurrence(item)}
                        className={`interactive-press flex-1 min-h-[38px] px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-all ${
                          isPearl
                            ? 'bg-[#f3e6ed] border-[#d2b1c1] text-[#1f0e19] hover:border-[#d97706] hover:bg-[#fef3c7]'
                            : 'bg-zinc-950/80 border-zinc-800 text-zinc-200 hover:border-amber-400/55 hover:text-amber-200'
                        }`}
                      >
                        {status === 'did_it' ? 'Log another' : 'Log Did it'}
                      </button>
                      {status === 'did_it' && (
                        <button
                          type="button"
                          onClick={() => handleUndoOccurrence(item.id, activeDate)}
                          className={`interactive-press min-h-[38px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors ${
                            isPearl
                              ? 'border-[#d97706]/55 bg-[#fef3c7] text-[#78350f] hover:bg-[#fde68a]'
                              : 'border-amber-400/45 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                          }`}
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Undo</span>
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
