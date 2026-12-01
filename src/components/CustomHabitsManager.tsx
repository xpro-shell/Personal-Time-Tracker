import {
  Book,
  CheckSquare,
  Clock,
  Code,
  Dumbbell,
  Flame,
  Hash,
  Heart,
  Moon,
  Music,
  Plus,
  RotateCcw,
  Sliders,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import { playDeskClick } from '../lib/audioAlert';
import { CustomHabit } from '../types/tracker';

const HABIT_LIBRARY: Array<{ name: string; mode: 'tick' | 'timed' | 'counter'; target: number; unit: string; frequency?: 'daily' | 'weekly'; icon: CustomHabit['iconType']; color: CustomHabit['colorTheme'] }> = [
  { name: 'Water Intake', mode: 'counter', target: 2000, unit: 'ml', frequency: 'daily', icon: 'heart', color: 'blue' },
  { name: 'Walking / Steps', mode: 'counter', target: 8000, unit: 'steps', icon: 'heart', color: 'emerald' },
  { name: 'Reading', mode: 'timed', target: 0.5, unit: 'hours', icon: 'book', color: 'blue' },
  { name: 'Meditation', mode: 'timed', target: 0.2, unit: 'hours', icon: 'sparkles', color: 'indigo' },
  { name: 'Workout', mode: 'timed', target: 1, unit: 'hours', icon: 'dumbbell', color: 'bronze' },
  { name: 'Music Practice', mode: 'timed', target: 1, unit: 'hours', icon: 'music', color: 'purple' },
  { name: 'English Practice', mode: 'timed', target: 0.5, unit: 'hours', icon: 'book', color: 'blue' },
  { name: 'Studying', mode: 'timed', target: 2, unit: 'hours', icon: 'flame', color: 'amber' },
  { name: 'Journaling', mode: 'tick', target: 1, unit: 'times', icon: 'book', color: 'rose' },
  { name: 'Stretching', mode: 'timed', target: 0.25, unit: 'hours', icon: 'heart', color: 'emerald' },
  { name: 'Yoga', mode: 'timed', target: 0.5, unit: 'hours', icon: 'heart', color: 'indigo' },
  { name: 'Coding', mode: 'timed', target: 1, unit: 'hours', icon: 'code', color: 'blue' },
  { name: 'Skincare', mode: 'tick', target: 1, unit: 'times', icon: 'sparkles', color: 'rose' },
  { name: 'Sleep Schedule', mode: 'tick', target: 1, unit: 'times', icon: 'moon', color: 'indigo' },
  { name: 'Outdoor Time', mode: 'timed', target: 0.5, unit: 'hours', icon: 'heart', color: 'emerald' },
];

export const DEFAULT_HABITS: CustomHabit[] = [
  {
    id: 'music',
    name: 'Riyaz (Music Practice)',
    shortcode: 'riyaz',
    defaultDurationHours: 3,
    dailyTargetMinutes: 180,
    colorTheme: 'purple',
    iconType: 'music',
    entryType: 'music',
    trackingMode: 'timed',
    isDefault: true,
  },
];

interface CustomHabitsManagerProps {
  isOpen: boolean;
  onClose: () => void;
  habits: CustomHabit[];
  onSaveHabits: (habits: CustomHabit[]) => void;
}

const HABIT_MODE_OPTIONS: Array<{
  id: 'tick' | 'timed' | 'counter';
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'tick', label: 'Tick', hint: '1-tap check-off', icon: CheckSquare },
  { id: 'timed', label: 'Hours', hint: 'Timer & duration', icon: Clock },
  { id: 'counter', label: 'Counter', hint: 'Daily count / reps', icon: Hash },
];

export const CustomHabitsManager: React.FC<CustomHabitsManagerProps> = ({
  isOpen,
  onClose,
  habits,
  onSaveHabits,
}) => {
  const [editingHabit, setEditingHabit] = useState<CustomHabit | null>(null);
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);

  // Form state
  const [formName, setFormName] = useState('');
  const [formShortcode, setFormShortcode] = useState('');
  const [formTrackingMode, setFormTrackingMode] = useState<'tick' | 'timed' | 'counter'>('timed');
  const [formDurationHours, setFormDurationHours] = useState(3);
  const [formTargetHours, setFormTargetHours] = useState(3);
  const [formTargetCount, setFormTargetCount] = useState(3);
  const [formUnitLabel, setFormUnitLabel] = useState('times');
  const [formFrequency, setFormFrequency] = useState<'daily' | 'weekly'>('daily');
  const [formColorTheme, setFormColorTheme] = useState<CustomHabit['colorTheme']>('purple');
  const [formIconType, setFormIconType] = useState<CustomHabit['iconType']>('music');

  if (!isOpen) return null;

  const handleStartEdit = (habit: CustomHabit) => {
    playDeskClick();
    setEditingHabit(habit);
    setIsAddingNew(false);
    setFormName(habit.name);
    setFormShortcode(habit.shortcode);
    setFormTrackingMode(habit.trackingMode || 'timed');
    setFormDurationHours(habit.defaultDurationHours);
    setFormTargetHours(Math.round((habit.dailyTargetMinutes / 60) * 10) / 10);
    setFormTargetCount(habit.dailyTargetCount || 3);
    setFormUnitLabel(habit.unitLabel || 'times');
    setFormFrequency(habit.targetFrequency || 'daily');
    setFormColorTheme(habit.colorTheme);
    setFormIconType(habit.iconType);
  };

  const handleStartAdd = () => {
    playDeskClick();
    setShowLibrary(true);
    setEditingHabit(null);
    setIsAddingNew(false);
  };

  const handleChooseTemplate = (template: typeof HABIT_LIBRARY[number]) => {
    setIsAddingNew(true);
    setEditingHabit(null);
    setShowLibrary(false);
    setFormName(template.name);
    setFormShortcode(template.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'));
    setFormTrackingMode(template.mode);
    setFormDurationHours(template.mode === 'timed' ? template.target : 1);
    setFormTargetHours(template.mode === 'timed' ? template.target : 1);
    setFormTargetCount(template.target);
    setFormUnitLabel(template.unit);
    setFormFrequency(template.frequency || 'daily');
    setFormColorTheme(template.color);
    setFormIconType(template.icon);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;

    const resolvedDurationHours =
      formTrackingMode === 'tick'
        ? 0.25
        : formTrackingMode === 'counter'
        ? 0.25
        : formDurationHours || 1;
    const resolvedTargetMinutes =
      formTrackingMode === 'tick'
        ? 15
        : formTrackingMode === 'counter'
        ? Math.max(1, Math.round(formTargetCount || 1)) * 15
        : Math.round((formTargetHours || 1) * 60);

    if (isAddingNew) {
      const newHabit: CustomHabit = {
        id: `habit_${Date.now()}`,
        name: formName.trim(),
        shortcode: formShortcode.trim().toLowerCase() || 'habit',
        defaultDurationHours: resolvedDurationHours,
        dailyTargetMinutes: resolvedTargetMinutes,
        colorTheme: formColorTheme,
        iconType: formIconType,
        entryType: 'habit',
        trackingMode: formTrackingMode,
        targetFrequency: formFrequency,
        ...(formTrackingMode === 'counter'
          ? {
              dailyTargetCount: Math.max(1, Math.round(formTargetCount || 1)),
              unitLabel: formUnitLabel.trim() || 'times',
            }
          : {}),
        isDefault: false,
      };
      onSaveHabits([...habits, newHabit]);
    } else if (editingHabit) {
      const updated = habits.map((h) => {
        if (h.id === editingHabit.id) {
          return {
            ...h,
            name: formName.trim(),
            shortcode: formShortcode.trim().toLowerCase() || h.shortcode,
            defaultDurationHours: resolvedDurationHours,
            dailyTargetMinutes: resolvedTargetMinutes,
            colorTheme: formColorTheme,
            iconType: formIconType,
            trackingMode: formTrackingMode,
            targetFrequency: formFrequency,
            ...(formTrackingMode === 'counter'
              ? {
                  dailyTargetCount: Math.max(1, Math.round(formTargetCount || 1)),
                  unitLabel: formUnitLabel.trim() || 'times',
                }
              : {
                  dailyTargetCount: undefined,
                  unitLabel: undefined,
                }),
          };
        }
        return h;
      });
      onSaveHabits(updated);
    }

    setEditingHabit(null);
    setIsAddingNew(false);
  };

  const handleDeleteHabit = (id: string) => {
    playDeskClick();
    onSaveHabits(habits.filter((h) => h.id !== id));
    if (editingHabit?.id === id) {
      setEditingHabit(null);
    }
  };

  const handleResetDefaults = () => {
    playDeskClick();
    onSaveHabits(DEFAULT_HABITS);
    setEditingHabit(null);
    setIsAddingNew(false);
  };

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-xl bg-[var(--surface-panel)] border border-zinc-800 rounded-2xl p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-zinc-400 hover:text-white p-1 rounded-md cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2.5 mb-2">
          <Sliders className="w-5 h-5 text-emerald-400" />
          <h2 className="font-display text-lg font-semibold text-white tracking-tight">
            Habits
          </h2>
        </div>
        <p className="text-xs text-zinc-400 mb-5">
          Build your routine from a template or create a custom habit. Set your own target, unit, and frequency.
        </p>

        {/* Existing Habits List */}
        {showLibrary && (
          <div className="space-y-3 mb-6">
            <div className="flex items-center justify-between"><span className="label-scandi text-zinc-300">Habit Library</span><button type="button" onClick={() => setShowLibrary(false)} className="text-xs text-zinc-400 hover:text-white">Back</button></div>
            <p className="text-[11px] text-zinc-500">Choose a starting point; customize its settings before adding.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[55vh] overflow-y-auto">
              {HABIT_LIBRARY.map((template) => <button key={template.name} type="button" onClick={() => handleChooseTemplate(template)} className="p-3 text-left rounded-xl border border-zinc-800 bg-zinc-950/70 hover:border-emerald-400/60 hover:bg-zinc-900"><span className="block text-sm text-zinc-100 font-semibold">{template.name}</span><span className="block text-[11px] text-zinc-400 mt-1">{template.mode === 'timed' ? `${template.target} hours / day` : `${template.target} ${template.unit} / day`}</span></button>)}
            </div>
            <button type="button" onClick={() => { setShowLibrary(false); setIsAddingNew(true); setFormName(''); setFormShortcode(''); setFormTrackingMode('timed'); setFormTargetCount(1); setFormUnitLabel('times'); }} className="w-full py-2 text-xs font-semibold text-emerald-300 border border-emerald-500/30 rounded-lg">Create a custom habit</button>
          </div>
        )}

        {!showLibrary && !editingHabit && !isAddingNew && (
          <div className="space-y-3 mb-6">
            <div className="flex items-center justify-between">
              <span className="label-scandi text-zinc-400">
                Active Habits ({habits.length})
              </span>
              <button
                type="button"
                onClick={handleStartAdd}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-zinc-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Habit</span>
              </button>
            </div>

            <div className="divide-y divide-zinc-800/80 border border-zinc-800 rounded-xl bg-zinc-950/60 overflow-hidden">
              {habits.map((habit) => {
                const mode = habit.trackingMode || 'timed';
                const modeSummary =
                  mode === 'tick'
                    ? `Tick · ${habit.targetFrequency === 'weekly' ? 'Weekly' : 'Daily'} check-off`
                    : mode === 'counter'
                    ? `Counter · ${habit.dailyTargetCount || 3} ${habit.unitLabel || 'times'}/${habit.targetFrequency === 'weekly' ? 'week' : 'day'}`
                    : `Hours · ${Math.round((habit.dailyTargetMinutes / 60) * 10) / 10}h/${habit.targetFrequency === 'weekly' ? 'week' : 'day'}`;

                return (
                  <div
                    key={habit.id}
                    className="p-3.5 flex items-center justify-between gap-3 hover:bg-zinc-900/40 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-700/80 flex items-center justify-center text-emerald-400">
                        {habit.iconType === 'music' && <Music className="w-4 h-4" />}
                        {habit.iconType === 'dumbbell' && <Dumbbell className="w-4 h-4" />}
                        {habit.iconType === 'book' && <Book className="w-4 h-4" />}
                        {habit.iconType === 'flame' && <Flame className="w-4 h-4" />}
                        {habit.iconType === 'sparkles' && <Sparkles className="w-4 h-4" />}
                        {habit.iconType === 'code' && <Code className="w-4 h-4" />}
                        {habit.iconType === 'heart' && <Heart className="w-4 h-4" />}
                        {habit.iconType === 'moon' && <Moon className="w-4 h-4" />}
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-zinc-100 flex items-center gap-2">
                          <span>{habit.name}</span>
                          {habit.isDefault && (
                            <span className="label-scandi text-[9px] text-zinc-400 bg-zinc-900 px-1.5 py-0.5 rounded border border-zinc-800">
                              Primary
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-zinc-400 mt-0.5">
                          {modeSummary}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStartEdit(habit)}
                        className="px-2.5 py-1 text-xs font-medium text-zinc-300 hover:text-white bg-zinc-900 border border-zinc-800 rounded hover:bg-zinc-800 transition-colors cursor-pointer"
                      >
                        Edit
                      </button>
                      {!habit.isDefault && (
                        <button
                          type="button"
                          onClick={() => handleDeleteHabit(habit.id)}
                          className="p-1.5 text-zinc-500 hover:text-red-400 hover:bg-red-950/40 rounded transition-colors cursor-pointer"
                          title="Delete Habit"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-2 flex justify-between items-center text-xs">
              <button
                type="button"
                onClick={handleResetDefaults}
                className="flex items-center gap-1.5 text-[11px] font-mono text-zinc-500 hover:text-zinc-300 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset to Default (Riyaz)</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 text-xs font-semibold text-zinc-950 bg-zinc-100 hover:bg-white rounded-lg transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}

        {/* Edit or Add Habit Form */}
        {(editingHabit || isAddingNew) && (
          <form onSubmit={handleSaveForm} className="space-y-4">
            <div className="p-3 bg-zinc-900/80 border border-zinc-800 rounded-xl mb-3">
              <h3 className="label-scandi text-zinc-200 mb-1">
                {isAddingNew ? 'Create New Habit' : `Edit: ${editingHabit?.name}`}
              </h3>
              <p className="text-[11px] text-zinc-400">
                Choose how to track it, then set the name and target.
              </p>
            </div>

            {/* Compact Habit Type Options */}
            <div>
              <label className="label-scandi block text-zinc-400 mb-1.5">
                Tracking Type
              </label>
              <div className="grid grid-cols-3 gap-2">
                {HABIT_MODE_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = formTrackingMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        playDeskClick();
                        setFormTrackingMode(opt.id);
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'border-emerald-400 bg-emerald-500/12 text-white shadow-sm'
                          : 'border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-emerald-400' : 'text-zinc-500'}`} />
                        <span>{opt.label}</span>
                      </div>
                      <div className="text-[10px] text-zinc-400 mt-0.5 leading-tight">
                        {opt.hint}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Name */}
              <div className="col-span-1 sm:col-span-2">
                <label className="label-scandi block text-zinc-400 mb-1.5">
                  Habit / Activity Name <span className="text-emerald-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Guitar Practice, Gym Workout, Hydration"
                  className="w-full px-3 py-2 text-xs font-mono bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                />
              </div>

              {/* Icon Type */}
              <div className={formTrackingMode === 'tick' ? 'col-span-1 sm:col-span-2' : ''}>
                <label className="label-scandi block text-zinc-400 mb-1.5">
                  Icon
                </label>
                <select
                  value={formIconType}
                  onChange={(e) => setFormIconType(e.target.value as CustomHabit['iconType'])}
                  className="w-full px-3 py-2 text-xs font-mono bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                >
                  <option value="music">Music / Riyaz</option>
                  <option value="dumbbell">Dumbbell / Gym</option>
                  <option value="book">Book / Reading</option>
                  <option value="flame">Flame / High Energy</option>
                  <option value="sparkles">Sparkles / Creative</option>
                  <option value="code">Code / Development</option>
                  <option value="heart">Heart / Health</option>
                  <option value="moon">Moon / Night</option>
                </select>
              </div>

              {formTrackingMode === 'timed' && (
                <>
                  {/* Default Duration (Auto Extension) */}
                  <div>
                    <label className="label-scandi block text-zinc-400 mb-1.5">
                      Default Session (Hours)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      max="12"
                      value={formDurationHours}
                      onChange={(e) => setFormDurationHours(parseFloat(e.target.value) || 1)}
                      className="w-full px-3 py-2 text-xs font-mono bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                    />
                  </div>

                  {/* Daily Target Hours */}
                  <div>
                    <label className="label-scandi block text-zinc-400 mb-1.5">
                      Daily Quota Target (Hours)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      max="12"
                      value={formTargetHours}
                      onChange={(e) => setFormTargetHours(parseFloat(e.target.value) || 1)}
                      className="w-full px-3 py-2 text-xs font-mono bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                </>
              )}

              {formTrackingMode === 'counter' && (
                <>
                  <div>
                    <label className="label-scandi block text-zinc-400 mb-1.5">
                      Daily Target Count
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={formTargetCount}
                      step="any"
                      onChange={(e) => setFormTargetCount(Math.max(0.01, parseFloat(e.target.value) || 0.01))}
                      className="w-full px-3 py-2 text-xs font-mono bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                  <div>
                    <label className="label-scandi block text-zinc-400 mb-1.5">
                      Unit Label
                    </label>
                    <input
                      type="text"
                      maxLength={14}
                      value={formUnitLabel}
                      onChange={(e) => setFormUnitLabel(e.target.value)}
                      placeholder="sets, pages, cups"
                      className="w-full px-3 py-2 text-xs font-mono bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="label-scandi block text-zinc-400 mb-1.5">Target frequency</label>
                <select value={formFrequency} onChange={(e) => setFormFrequency(e.target.value as 'daily' | 'weekly')} className="w-full px-3 py-2 text-xs font-mono bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100"><option value="daily">Per day</option><option value="weekly">Per week</option></select>
              </div>

              {/* Color Theme */}
              <div className="col-span-1 sm:col-span-2">
                <label className="label-scandi block text-zinc-400 mb-1.5">
                  Card Color
                </label>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                  {(['purple', 'bronze', 'amber', 'emerald', 'blue', 'rose', 'indigo'] as const).map((color) => (
                    <button
                      type="button"
                      key={color}
                      onClick={() => setFormColorTheme(color)}
                      className={`p-2 rounded-lg border text-xs capitalize transition-all cursor-pointer ${
                        formColorTheme === color
                          ? 'border-emerald-400 bg-zinc-800 font-semibold text-white shadow-sm'
                          : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {color}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => {
                  setEditingHabit(null);
                  setIsAddingNew(false);
                }}
                className="px-3.5 py-1.5 text-xs text-zinc-400 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-zinc-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors cursor-pointer"
              >
                {isAddingNew ? 'Create Habit' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
