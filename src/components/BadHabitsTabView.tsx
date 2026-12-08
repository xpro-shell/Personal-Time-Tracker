import {
  Check,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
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
  computeAvoidedStreakDays,
  getBadHabitOccurrenceCount,
  getBadHabitStatusOnDate,
  logBadHabitOccurrence,
  removeBadHabitItem,
  undoBadHabitOccurrence,
  updateBadHabitItem,
} from '../lib/badHabits';
import { shiftYmd } from '../lib/sessionRollover';
import { StudioThemeId } from '../types/tracker';

interface BadHabitsTabViewProps {
  state: BadHabitsState;
  onChangeState: (next: BadHabitsState) => void;
  selectedDate: string;
  todayYmd: string;
  studioTheme: StudioThemeId;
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
    ? 'bg-[#ffffff] border-[#e6d3dc] text-[#2b1624]'
    : isAmoled
    ? 'bg-[#050709] border-white/20 text-white'
    : 'bg-[var(--surface-panel)] border-zinc-800/90 text-zinc-100';

  const wellCls = isPearl
    ? 'bg-[#fbf7f9] border-[#e6d3dc]'
    : isAmoled
    ? 'bg-black border-white/15'
    : 'bg-zinc-950/75 border-zinc-800/80';

  const mutedTextCls = isPearl ? 'text-[#73485c]' : 'text-zinc-400';

  if (!state.enabled) {
    return (
      <div className={`rounded-2xl border p-6 text-center space-y-3 ${cardSurfaceCls}`}>
        <div className="mx-auto w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-400/30 flex items-center justify-center text-emerald-400">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="space-y-1 max-w-md mx-auto">
          <h3 className="font-display text-lg font-bold tracking-tight">
            Optional Bad Habits Tracker
          </h3>
          <p className={`text-xs font-sans leading-relaxed ${mutedTextCls}`}>
            Keep gentle awareness of habits you want to avoid. Nothing needs to be checked off on good days—each habit starts as <strong className="font-semibold text-emerald-400">Avoided</strong> automatically, never affects XP or levels, and never triggers nagging reminders.
          </p>
        </div>
        <div className="pt-1">
          <button
            type="button"
            onClick={() => {
              playDeskClick();
              onChangeState({ ...state, enabled: true });
            }}
            className="interactive-press inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-zinc-950 text-xs font-bold cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Enable Bad Habits Tracker</span>
          </button>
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

  const avoidedCount = state.habits.filter(
    (h) => getBadHabitStatusOnDate(state, h.id, activeDate) === 'avoided'
  ).length;

  return (
    <div className="space-y-4">
      {/* Top Summary & Actions Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className={`text-xs font-sans ${mutedTextCls}`}>
          <span>Starts each day as </span>
          <span className="font-semibold text-emerald-400">Avoided</span>
          <span aria-hidden="true"> · </span>
          <span className="font-mono tabular-nums">
            {avoidedCount}/{state.habits.length} avoided on {activeDate === todayYmd ? 'today' : activeDate}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              playDeskClick();
              setIsAdding((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-zinc-950 text-xs font-bold cursor-pointer transition-colors"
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
            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${wellCls} ${mutedTextCls} hover:text-current`}
            title="Hide Bad Habits tracker without erasing saved records"
          >
            Hide tracker
          </button>
        </div>
      </div>

      {/* Quick Undo Toast for Deliberate Logs */}
      {lastUndoNotice && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border ${wellCls}`}
        >
          <span className="text-xs font-sans">
            Logged <strong>{lastUndoNotice.name}</strong> for {lastUndoNotice.date}. Every new day resets calmly to Avoided.
          </span>
          <button
            type="button"
            onClick={() => handleUndoOccurrence(lastUndoNotice.habitId, lastUndoNotice.date)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-400/40 bg-amber-500/10 text-amber-300 text-xs font-semibold hover:bg-amber-500/20 cursor-pointer shrink-0"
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
          className={`rounded-xl border p-3.5 space-y-2.5 ${cardSurfaceCls}`}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Habit to avoid (e.g., Late-night scrolling)"
              aria-label="Habit name"
              autoFocus
              maxLength={60}
              className={`px-3 py-2 rounded-lg border text-xs focus:outline-none focus:border-emerald-400 ${wellCls}`}
            />
            <input
              type="text"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder="Supportive note or replacement cue (optional)"
              aria-label="Habit note"
              maxLength={140}
              className={`px-3 py-2 rounded-lg border text-xs focus:outline-none focus:border-emerald-400 ${wellCls}`}
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsAdding(false)}
              className={`px-3 py-1.5 rounded-lg border text-xs cursor-pointer ${wellCls} ${mutedTextCls}`}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-zinc-950 text-xs font-bold cursor-pointer"
            >
              Save Habit
            </button>
          </div>
        </form>
      )}

      {/* Habits Grid */}
      {state.habits.length === 0 ? (
        <div className={`rounded-2xl border p-6 text-center space-y-2 ${cardSurfaceCls}`}>
          <p className="text-sm font-medium">No habits listed yet</p>
          <p className={`text-xs font-sans ${mutedTextCls}`}>
            Add any habit you prefer to avoid. Unlogged days count as Avoided automatically—zero pressure and no XP penalties.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {state.habits.map((item) => {
            const status = getBadHabitStatusOnDate(state, item.id, activeDate);
            const count = getBadHabitOccurrenceCount(state, item.id, activeDate);
            const avoidedStreak = computeAvoidedStreakDays(state, item, activeDate);
            const isEditing = editingId === item.id;

            return (
              <div
                key={item.id}
                className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-colors ${cardSurfaceCls}`}
              >
                {isEditing ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      maxLength={60}
                      aria-label="Edit habit name"
                      className={`w-full px-2.5 py-1.5 rounded-lg border text-xs focus:outline-none focus:border-emerald-400 ${wellCls}`}
                    />
                    <input
                      type="text"
                      value={editNote}
                      onChange={(e) => setEditNote(e.target.value)}
                      placeholder="Optional note"
                      maxLength={140}
                      aria-label="Edit habit note"
                      className={`w-full px-2.5 py-1.5 rounded-lg border text-xs focus:outline-none focus:border-emerald-400 ${wellCls}`}
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className={`p-1.5 rounded-lg border cursor-pointer ${wellCls}`}
                        aria-label="Cancel edit"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(item.id)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-400 text-zinc-950 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Save</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <h3 className="text-sm font-semibold leading-snug truncate">
                          {item.name}
                        </h3>
                        {item.note && (
                          <p className={`text-[11px] font-sans leading-snug ${mutedTextCls}`}>
                            {item.note}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(item)}
                          aria-label={`Edit ${item.name}`}
                          className={`p-1.5 rounded-lg hover:bg-zinc-800/60 cursor-pointer ${mutedTextCls}`}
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
                          className={`p-1.5 rounded-lg hover:text-rose-400 hover:bg-zinc-800/60 cursor-pointer ${mutedTextCls}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Status + 7-Day Passive History */}
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                      <span
                        className={
                          status === 'avoided'
                            ? 'text-emerald-400 font-semibold'
                            : isPearl
                            ? 'text-amber-700 font-semibold'
                            : 'text-amber-300 font-semibold'
                        }
                      >
                        {status === 'avoided'
                          ? `Avoided · ${avoidedStreak}d clear`
                          : `Did it (${count}×)`}
                      </span>

                      <div
                        className="flex items-center gap-1"
                        title="Past 7 days (green = avoided, amber = logged)"
                      >
                        {recentDates.map((d) => {
                          const dayDid = getBadHabitStatusOnDate(state, item.id, d) === 'did_it';
                          return (
                            <span
                              key={d}
                              aria-label={`${d}: ${dayDid ? 'Did it' : 'Avoided'}`}
                              className={`w-2 h-2 rounded-sm ${
                                dayDid
                                  ? 'bg-amber-400/90'
                                  : isPearl
                                  ? 'bg-emerald-500/45'
                                  : 'bg-emerald-500/35'
                              }`}
                            />
                          );
                        })}
                      </div>
                    </div>

                    {/* Deliberate Action Row */}
                    <div className="flex items-center gap-2 pt-1 border-t border-zinc-800/60">
                      <button
                        type="button"
                        onClick={() => handleLogOccurrence(item)}
                        className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${wellCls} hover:border-amber-400/50`}
                      >
                        {status === 'did_it' ? 'Log another' : 'Log Did it'}
                      </button>
                      {status === 'did_it' && (
                        <button
                          type="button"
                          onClick={() => handleUndoOccurrence(item.id, activeDate)}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl border border-amber-400/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <RotateCcw className="w-3 h-3" />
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
