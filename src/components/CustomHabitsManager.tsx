import {
  ArrowLeftRight,
  Book,
  CalendarDays,
  CheckSquare,
  Clock,
  Code,
  Dumbbell,
  Flame,
  Hash,
  Heart,
  Library,
  ListChecks,
  Moon,
  Music,
  Plus,
  RotateCcw,
  Sliders,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { playDeskClick } from '../lib/audioAlert';
import {
  generateUniqueHabitId,
  generateUniqueShortcode,
  HabitFrequency,
  HabitTrackingMode,
  sanitizeSubHabits,
} from '../lib/habitMatching';
import {
  formatHabitModeLabel,
  formatHabitSwitchDisplayDate,
  getEffectiveHabitMode,
  recordHabitModeChange,
  sanitizeHabitModeHistory,
} from '../lib/habitModes';
import { CustomHabit, SubHabitItem } from '../types/tracker';
import { formatLocalYMD } from './DateNavigator';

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
    targetFrequency: 'daily',
    isDefault: true,
  },
];

export interface HabitLibraryTemplate {
  id: string;
  name: string;
  trackingMode: HabitTrackingMode;
  targetFrequency: HabitFrequency;
  defaultDurationHours: number;
  dailyTargetMinutes: number;
  dailyTargetCount?: number;
  unitLabel?: string;
  iconType: CustomHabit['iconType'];
  colorTheme: CustomHabit['colorTheme'];
}

export const HABIT_LIBRARY_TEMPLATES: HabitLibraryTemplate[] = [
  {
    id: 'water_intake',
    name: 'Water intake',
    trackingMode: 'counter',
    targetFrequency: 'daily',
    defaultDurationHours: 0,
    dailyTargetMinutes: 0,
    dailyTargetCount: 2500,
    unitLabel: 'ml',
    iconType: 'sparkles',
    colorTheme: 'blue',
  },
  {
    id: 'walking_steps',
    name: 'Walking / steps',
    trackingMode: 'counter',
    targetFrequency: 'daily',
    defaultDurationHours: 0,
    dailyTargetMinutes: 0,
    dailyTargetCount: 10000,
    unitLabel: 'steps',
    iconType: 'flame',
    colorTheme: 'emerald',
  },
  {
    id: 'reading',
    name: 'Reading',
    trackingMode: 'timed',
    targetFrequency: 'daily',
    defaultDurationHours: 0.5,
    dailyTargetMinutes: 60,
    iconType: 'book',
    colorTheme: 'amber',
  },
  {
    id: 'meditation',
    name: 'Meditation',
    trackingMode: 'timed',
    targetFrequency: 'daily',
    defaultDurationHours: 0.25,
    dailyTargetMinutes: 30,
    iconType: 'sparkles',
    colorTheme: 'indigo',
  },
  {
    id: 'workout',
    name: 'Workout',
    trackingMode: 'timed',
    targetFrequency: 'weekly',
    defaultDurationHours: 1,
    dailyTargetMinutes: 240,
    iconType: 'dumbbell',
    colorTheme: 'bronze',
  },
  {
    id: 'music_practice',
    name: 'Music practice',
    trackingMode: 'timed',
    targetFrequency: 'daily',
    defaultDurationHours: 1,
    dailyTargetMinutes: 60,
    iconType: 'music',
    colorTheme: 'purple',
  },
  {
    id: 'english_practice',
    name: 'English practice',
    trackingMode: 'timed',
    targetFrequency: 'daily',
    defaultDurationHours: 0.5,
    dailyTargetMinutes: 30,
    iconType: 'book',
    colorTheme: 'blue',
  },
  {
    id: 'studying',
    name: 'Studying',
    trackingMode: 'timed',
    targetFrequency: 'daily',
    defaultDurationHours: 1.5,
    dailyTargetMinutes: 120,
    iconType: 'book',
    colorTheme: 'emerald',
  },
  {
    id: 'journaling',
    name: 'Journaling',
    trackingMode: 'tick',
    targetFrequency: 'daily',
    defaultDurationHours: 0,
    dailyTargetMinutes: 0,
    iconType: 'heart',
    colorTheme: 'amber',
  },
  {
    id: 'stretching',
    name: 'Stretching',
    trackingMode: 'tick',
    targetFrequency: 'daily',
    defaultDurationHours: 0,
    dailyTargetMinutes: 0,
    iconType: 'heart',
    colorTheme: 'emerald',
  },
  {
    id: 'yoga',
    name: 'Yoga',
    trackingMode: 'timed',
    targetFrequency: 'daily',
    defaultDurationHours: 0.5,
    dailyTargetMinutes: 30,
    iconType: 'heart',
    colorTheme: 'purple',
  },
  {
    id: 'coding',
    name: 'Coding',
    trackingMode: 'timed',
    targetFrequency: 'daily',
    defaultDurationHours: 1.5,
    dailyTargetMinutes: 120,
    iconType: 'code',
    colorTheme: 'indigo',
  },
  {
    id: 'skincare',
    name: 'Skincare',
    trackingMode: 'tick',
    targetFrequency: 'daily',
    defaultDurationHours: 0,
    dailyTargetMinutes: 0,
    iconType: 'sparkles',
    colorTheme: 'rose',
  },
  {
    id: 'sleep_schedule',
    name: 'Sleep schedule',
    trackingMode: 'tick',
    targetFrequency: 'daily',
    defaultDurationHours: 0,
    dailyTargetMinutes: 0,
    iconType: 'moon',
    colorTheme: 'indigo',
  },
  {
    id: 'outdoor_time',
    name: 'Outdoor time',
    trackingMode: 'timed',
    targetFrequency: 'weekly',
    defaultDurationHours: 1,
    dailyTargetMinutes: 300,
    iconType: 'flame',
    colorTheme: 'bronze',
  },
];

export type HabitsManagerMode = 'customize' | 'add' | 'edit';

interface CustomHabitsManagerProps {
  isOpen: boolean;
  onClose: () => void;
  habits: CustomHabit[];
  onSaveHabits: (habits: CustomHabit[]) => void;
  mode?: HabitsManagerMode;
  initialEditHabit?: CustomHabit | null;
}

const HABIT_MODE_OPTIONS: Array<{
  id: HabitTrackingMode;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'tick', label: 'Tick', hint: '1-tap check-off', icon: CheckSquare },
  { id: 'timed', label: 'Hours', hint: 'Timer & duration', icon: Clock },
  { id: 'counter', label: 'Counter', hint: 'Numeric amount', icon: Hash },
  { id: 'subhabits', label: 'Sub-habits', hint: 'Equal % steps', icon: ListChecks },
];

const FREQUENCY_OPTIONS: Array<{
  id: HabitFrequency;
  label: string;
  hint: string;
}> = [
  { id: 'daily', label: 'Daily', hint: 'Resets each day' },
  { id: 'weekly', label: 'Weekly', hint: 'Mon–Sun goal' },
];

function renderHabitIcon(iconType: CustomHabit['iconType'], className = 'w-4 h-4') {
  switch (iconType) {
    case 'music':
      return <Music className={className} />;
    case 'dumbbell':
      return <Dumbbell className={className} />;
    case 'book':
      return <Book className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'code':
      return <Code className={className} />;
    case 'heart':
      return <Heart className={className} />;
    case 'moon':
      return <Moon className={className} />;
  }
}

export const CustomHabitsManager: React.FC<CustomHabitsManagerProps> = ({
  isOpen,
  onClose,
  habits,
  onSaveHabits,
  mode = 'customize',
  initialEditHabit = null,
}) => {
  const [activeView, setActiveView] = useState<'list' | 'library'>('list');
  const [editingHabit, setEditingHabit] = useState<CustomHabit | null>(null);
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [selectedLibraryTitle, setSelectedLibraryTitle] = useState<string | null>(null);

  // Form state
  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formShortcode, setFormShortcode] = useState('');
  const [formTrackingMode, setFormTrackingMode] = useState<HabitTrackingMode>('timed');
  const [formTargetFrequency, setFormTargetFrequency] = useState<HabitFrequency>('daily');
  const [formDurationHours, setFormDurationHours] = useState(1);
  const [formTargetHours, setFormTargetHours] = useState(1);
  const [formTargetCount, setFormTargetCount] = useState(3);
  const [formUnitLabel, setFormUnitLabel] = useState('times');
  const [formSubHabits, setFormSubHabits] = useState<SubHabitItem[]>([]);
  const [newSubTitle, setNewSubTitle] = useState('');
  const [newSubDesc, setNewSubDesc] = useState('');
  const [formColorTheme, setFormColorTheme] = useState<CustomHabit['colorTheme']>('purple');
  const [formIconType, setFormIconType] = useState<CustomHabit['iconType']>('music');
  const [formXpEnabled, setFormXpEnabled] = useState(true);
  const [showBackfillSwitch, setShowBackfillSwitch] = useState(false);
  const [backfillSwitchDate, setBackfillSwitchDate] = useState('');
  const [backfillFromMode, setBackfillFromMode] = useState<HabitTrackingMode>('timed');

  const todayYmd = formatLocalYMD(new Date());

  const populateEditForm = (habit: CustomHabit, presetMode?: HabitTrackingMode) => {
    const currentMode = getEffectiveHabitMode(habit);
    const nextMode = presetMode || currentMode;
    setEditingHabit(habit);
    setIsAddingNew(false);
    setSelectedLibraryTitle(null);
    setFormName(habit.name);
    setFormDescription(habit.description || '');
    setFormShortcode(habit.shortcode);
    setFormTrackingMode(nextMode);
    setFormTargetFrequency(habit.targetFrequency === 'weekly' ? 'weekly' : 'daily');
    setFormDurationHours(habit.defaultDurationHours || 1);
    setFormTargetHours(Math.round(((habit.dailyTargetMinutes || 60) / 60) * 100) / 100);
    setFormTargetCount(Math.max(1, habit.dailyTargetCount || 3));
    setFormUnitLabel(habit.unitLabel || 'times');
    setFormSubHabits(sanitizeSubHabits(habit.subHabits));
    setNewSubTitle('');
    setNewSubDesc('');
    setFormColorTheme(habit.colorTheme);
    setFormIconType(habit.iconType);
    setFormXpEnabled(habit.xpEnabled !== false);
    setShowBackfillSwitch(false);
    setBackfillSwitchDate(formatLocalYMD(new Date()));
    setBackfillFromMode(currentMode === 'timed' ? 'tick' : 'timed');
  };

  useEffect(() => {
    if (!isOpen) return;
    if (mode === 'edit' && initialEditHabit) {
      populateEditForm(initialEditHabit);
      setActiveView('list');
    } else if (mode === 'add') {
      setEditingHabit(null);
      setIsAddingNew(false);
      setSelectedLibraryTitle(null);
      setShowBackfillSwitch(false);
      setActiveView('library');
    } else {
      setEditingHabit(null);
      setIsAddingNew(false);
      setSelectedLibraryTitle(null);
      setShowBackfillSwitch(false);
      setActiveView('list');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, mode, initialEditHabit?.id]);

  if (!isOpen) return null;

  const handleStartEdit = (habit: CustomHabit, presetMode?: HabitTrackingMode) => {
    playDeskClick();
    populateEditForm(habit, presetMode);
  };

  const handleStartAddCustom = () => {
    playDeskClick();
    setIsAddingNew(true);
    setEditingHabit(null);
    setSelectedLibraryTitle(null);
    setFormName('');
    setFormDescription('');
    setFormShortcode('');
    setFormTrackingMode('timed');
    setFormTargetFrequency('daily');
    setFormDurationHours(1);
    setFormTargetHours(1);
    setFormTargetCount(10);
    setFormUnitLabel('times');
    setFormSubHabits([]);
    setNewSubTitle('');
    setNewSubDesc('');
    setFormColorTheme('emerald');
    setFormIconType('sparkles');
    setFormXpEnabled(true);
    setShowBackfillSwitch(false);
  };

  const handleSelectLibraryTemplate = (tpl: HabitLibraryTemplate) => {
    playDeskClick();
    setIsAddingNew(true);
    setEditingHabit(null);
    setSelectedLibraryTitle(tpl.name);
    setFormName(tpl.name);
    setFormDescription('');
    setFormShortcode('');
    setFormTrackingMode(tpl.trackingMode);
    setFormTargetFrequency(tpl.targetFrequency);
    setFormDurationHours(tpl.defaultDurationHours || 1);
    setFormTargetHours(
      tpl.trackingMode === 'timed'
        ? Math.round(((tpl.dailyTargetMinutes || 60) / 60) * 100) / 100
        : 1
    );
    setFormTargetCount(Math.max(1, tpl.dailyTargetCount || 1));
    setFormUnitLabel(tpl.unitLabel || 'times');
    setFormSubHabits([]);
    setNewSubTitle('');
    setNewSubDesc('');
    setFormColorTheme(tpl.colorTheme);
    setFormIconType(tpl.iconType);
    setFormXpEnabled(true);
    setShowBackfillSwitch(false);
  };

  const handleAddDraftSubHabit = () => {
    const cleanTitle = newSubTitle.trim().slice(0, 100);
    if (!cleanTitle || formSubHabits.length >= 20) return;
    const cleanDesc = newSubDesc.trim().slice(0, 300);
    playDeskClick();
    setFormSubHabits((prev) => [
      ...prev,
      {
        id: `sh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: cleanTitle,
        ...(cleanDesc ? { description: cleanDesc } : {}),
      },
    ]);
    setNewSubTitle('');
    setNewSubDesc('');
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = formName.trim();
    if (!trimmedName) return;

    const resolvedDurationHours =
      formTrackingMode === 'timed' ? Math.max(0.25, Number(formDurationHours) || 1) : 0;
    const resolvedTargetMinutes =
      formTrackingMode === 'timed' ? Math.max(15, Math.round((Number(formTargetHours) || 1) * 60)) : 0;
    const resolvedTargetCount = Math.max(1, Math.round(Number(formTargetCount) || 1));
    const resolvedUnitLabel = formUnitLabel.trim() || 'times';

    const resolvedDescription = formDescription.trim().slice(0, 400);
    // Include pending typed subhabit if user typed a step title and immediately hit Save
    const pendingDraft =
      formTrackingMode === 'subhabits' && newSubTitle.trim()
        ? [
            ...formSubHabits,
            {
              id: `sh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              title: newSubTitle.trim().slice(0, 100),
              ...(newSubDesc.trim() ? { description: newSubDesc.trim().slice(0, 300) } : {}),
            },
          ]
        : formSubHabits;
    const resolvedSubHabits = sanitizeSubHabits(pendingDraft);

    if (formTrackingMode === 'subhabits' && resolvedSubHabits.length === 0) {
      return;
    }

    if (isAddingNew) {
      const uniqueId = generateUniqueHabitId(habits);
      const uniqueShortcode = generateUniqueShortcode(trimmedName, habits);
      const newHabit: CustomHabit = {
        id: uniqueId,
        name: trimmedName,
        ...(resolvedDescription ? { description: resolvedDescription } : {}),
        shortcode: uniqueShortcode,
        defaultDurationHours: resolvedDurationHours,
        dailyTargetMinutes: resolvedTargetMinutes,
        colorTheme: formColorTheme,
        iconType: formIconType,
        entryType: 'habit',
        trackingMode: formTrackingMode,
        targetFrequency: formTargetFrequency,
        ...(formTrackingMode === 'counter'
          ? {
              dailyTargetCount: resolvedTargetCount,
              unitLabel: resolvedUnitLabel,
            }
          : {}),
        ...(resolvedSubHabits.length > 0 ? { subHabits: resolvedSubHabits } : {}),
        xpEnabled: formXpEnabled,
        isDefault: false,
      };
      onSaveHabits([...habits, newHabit]);
    } else if (editingHabit) {
      const desiredShortcode =
        editingHabit.isDefault && editingHabit.shortcode
          ? editingHabit.shortcode
          : generateUniqueShortcode(
              formShortcode.trim() && formShortcode.trim().toLowerCase() !== 'gym'
                ? formShortcode.trim()
                : trimmedName,
              habits,
              editingHabit.id
            );

      const existingMode = getEffectiveHabitMode(editingHabit);
      let nextModeHistory = sanitizeHabitModeHistory(editingHabit.modeHistory);
      if (existingMode !== formTrackingMode) {
        nextModeHistory =
          recordHabitModeChange(editingHabit, formTrackingMode, todayYmd) || [];
      } else if (
        showBackfillSwitch &&
        nextModeHistory.length === 0 &&
        backfillSwitchDate &&
        backfillFromMode !== existingMode
      ) {
        nextModeHistory = sanitizeHabitModeHistory([
          {
            date: backfillSwitchDate,
            from: backfillFromMode,
            to: existingMode,
          },
        ]);
      }

      const updated = habits.map((h) => {
        if (h.id === editingHabit.id) {
          const {
            modeHistory: _prevHistory,
            description: _prevDesc,
            subHabits: _prevSubs,
            ...restHabit
          } = h;
          return {
            ...restHabit,
            name: trimmedName,
            ...(resolvedDescription ? { description: resolvedDescription } : {}),
            shortcode: desiredShortcode,
            defaultDurationHours: resolvedDurationHours,
            dailyTargetMinutes: resolvedTargetMinutes,
            colorTheme: formColorTheme,
            iconType: formIconType,
            trackingMode: formTrackingMode,
            targetFrequency: formTargetFrequency,
            xpEnabled: formXpEnabled,
            ...(nextModeHistory.length > 0 ? { modeHistory: nextModeHistory } : {}),
            ...(resolvedSubHabits.length > 0 ? { subHabits: resolvedSubHabits } : {}),
            ...(formTrackingMode === 'counter'
              ? {
                  dailyTargetCount: resolvedTargetCount,
                  unitLabel: resolvedUnitLabel,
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
    setSelectedLibraryTitle(null);
    setShowBackfillSwitch(false);
    setNewSubTitle('');
    setNewSubDesc('');
    if (mode === 'edit' || mode === 'add') {
      onClose();
    } else {
      setActiveView('list');
    }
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
    setSelectedLibraryTitle(null);
  };

  const formatTemplateSummary = (tpl: HabitLibraryTemplate) => {
    const freqSuffix = tpl.targetFrequency === 'weekly' ? '/wk' : '/day';
    if (tpl.trackingMode === 'tick') {
      return tpl.targetFrequency === 'weekly' ? 'Tick · Weekly' : 'Tick · Daily';
    }
    if (tpl.trackingMode === 'counter') {
      return `${tpl.dailyTargetCount || 1} ${tpl.unitLabel || 'times'}${freqSuffix}`;
    }
    const hrs = Math.round(((tpl.dailyTargetMinutes || 60) / 60) * 100) / 100;
    return `${hrs}h${freqSuffix}`;
  };

  const freqLabelPrefix = formTargetFrequency === 'weekly' ? 'Weekly' : 'Daily';

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-xl bg-[var(--surface-panel)] border border-zinc-800 rounded-2xl p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-zinc-400 hover:text-white p-1 rounded-md cursor-pointer"
          aria-label="Close Habits manager"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2.5 mb-1.5">
          {mode === 'add' ? (
            <Plus className="w-5 h-5 text-emerald-400" />
          ) : (
            <Sliders className="w-5 h-5 text-emerald-400" />
          )}
          <h2 className="font-display text-lg font-semibold text-white tracking-tight">
            {mode === 'add'
              ? 'Add Habits'
              : mode === 'edit'
              ? 'Edit Habit Configuration'
              : 'Customize Habits'}
          </h2>
        </div>
        <p className="text-xs text-zinc-400 mb-4">
          {mode === 'add'
            ? 'Pick from the Habit Library or create a custom habit with daily or weekly goals.'
            : mode === 'edit'
            ? 'Update tracking mode, target, schedule, and preferences for this habit.'
            : 'Edit, convert, or remove your existing habits.'}
        </p>

        {/* Overview Content: Customize shows existing habits only; Add shows Library + Custom Habit */}
        {!editingHabit && !isAddingNew && mode !== 'edit' && (
          <div className="space-y-4">
            {mode === 'add' ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-xs font-medium">
                  <Library className="w-3.5 h-3.5" />
                  <span>Habit Library ({HABIT_LIBRARY_TEMPLATES.length})</span>
                </div>

                <button
                  type="button"
                  onClick={handleStartAddCustom}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-zinc-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Custom Habit</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-medium text-zinc-300">
                  Your Habits ({habits.length})
                </div>
              </div>
            )}

            {mode === 'customize' || activeView === 'list' ? (
              <div className="space-y-3">
                <div className="divide-y divide-zinc-800/80 border border-zinc-800 rounded-xl bg-zinc-950/60 overflow-hidden">
                  {habits.map((habit) => {
                    const mode = habit.trackingMode || 'timed';
                    const freq = habit.targetFrequency === 'weekly' ? 'weekly' : 'daily';
                    const freqUnit = freq === 'weekly' ? 'week' : 'day';
                    const modeSummary =
                      mode === 'tick'
                        ? `Tick · ${freq === 'weekly' ? 'Weekly' : 'Daily'} check-off`
                        : mode === 'subhabits'
                        ? `Sub-habits · ${habit.subHabits?.length || 0} steps (${
                            habit.subHabits?.length
                              ? `${Math.round((100 / habit.subHabits.length) * 10) / 10}% each`
                              : '0%'
                          })`
                        : mode === 'counter'
                        ? `Counter · ${habit.dailyTargetCount || 1} ${habit.unitLabel || 'times'}/${freqUnit}`
                        : `Hours · ${Math.round(((habit.dailyTargetMinutes || 60) / 60) * 100) / 100}h/${freqUnit}`;

                    const latestSwitch =
                      habit.modeHistory && habit.modeHistory.length > 0
                        ? habit.modeHistory[habit.modeHistory.length - 1]
                        : null;

                    return (
                      <div
                        key={habit.id}
                        className="p-3.5 flex items-center justify-between gap-3 hover:bg-zinc-900/40 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-700/80 flex items-center justify-center text-emerald-400 shrink-0">
                            {renderHabitIcon(habit.iconType)}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-zinc-100 flex items-center gap-2 truncate">
                              <span className="truncate">{habit.name}</span>
                              {habit.isDefault && (
                                <span className="label-scandi text-[9px] text-zinc-400 bg-zinc-900 px-1.5 py-0.5 rounded border border-zinc-800 shrink-0">
                                  Primary
                                </span>
                              )}
                            </div>
                            {habit.description && (
                              <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                                {habit.description}
                              </p>
                            )}
                            <div className="text-[11px] font-mono text-zinc-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span>{modeSummary}</span>
                              {latestSwitch && (
                                <span
                                  className="inline-flex items-center gap-1 text-[10px] text-zinc-400/90"
                                  title={`Converted ${formatHabitModeLabel(latestSwitch.from)} → ${formatHabitModeLabel(latestSwitch.to)} on ${latestSwitch.date}`}
                                >
                                  <ArrowLeftRight className="w-2.5 h-2.5 shrink-0" />
                                  <span>
                                    {formatHabitModeLabel(latestSwitch.from)} → {formatHabitModeLabel(latestSwitch.to)} · {formatHabitSwitchDisplayDate(latestSwitch.date)}
                                  </span>
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {mode !== 'subhabits' && (
                            <button
                              type="button"
                              onClick={() => handleStartEdit(habit, 'subhabits')}
                              className="px-2 py-1 text-[11px] font-medium text-emerald-300 hover:text-emerald-200 bg-emerald-500/10 border border-emerald-500/30 rounded hover:bg-emerald-500/20 transition-colors cursor-pointer"
                              title="Convert this habit into equal-split sub-habits"
                            >
                              Sub-habits
                            </button>
                          )}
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
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {HABIT_LIBRARY_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleSelectLibraryTemplate(tpl)}
                      className="p-3 rounded-xl border border-zinc-800 bg-zinc-950/75 hover:bg-zinc-900/90 hover:border-emerald-400/60 transition-all text-left flex items-center justify-between gap-2.5 cursor-pointer group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 group-hover:border-emerald-400/40 flex items-center justify-center text-emerald-400 shrink-0">
                          {renderHabitIcon(tpl.iconType)}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-zinc-100 truncate">
                            {tpl.name}
                          </div>
                          <div className="text-[11px] font-mono text-zinc-400 mt-0.5 truncate">
                            {formatTemplateSummary(tpl)}
                          </div>
                        </div>
                      </div>
                      <Plus className="w-3.5 h-3.5 text-zinc-500 group-hover:text-emerald-400 shrink-0" />
                    </button>
                  ))}
                </div>

                <div className="pt-2 flex justify-between items-center text-xs">
                  <span className="text-[11px] text-zinc-400">
                    Click any template to customize before adding.
                  </span>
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
          </div>
        )}

        {/* Edit or Add Habit Form */}
        {(editingHabit || isAddingNew) && (
          <form onSubmit={handleSaveForm} className="space-y-4">
            <div className="p-3 bg-zinc-900/80 border border-zinc-800 rounded-xl mb-3">
              <h3 className="label-scandi text-zinc-200 mb-1">
                {isAddingNew
                  ? selectedLibraryTitle
                    ? `Setup Habit: ${selectedLibraryTitle}`
                    : 'Create Custom Habit'
                  : `Edit: ${editingHabit?.name}`}
              </h3>
              <p className="text-[11px] text-zinc-400">
                Customize the name, tracking mode, target, unit, and frequency before saving.
              </p>
            </div>

            {/* Compact Habit Type / Convert Options */}
            {(() => {
              const originalMode = editingHabit ? getEffectiveHabitMode(editingHabit) : null;
              const isConverting = Boolean(editingHabit && originalMode && originalMode !== formTrackingMode);
              const canOfferBackfill = Boolean(
                editingHabit &&
                  !isConverting &&
                  (originalMode === 'tick' || originalMode === 'counter') &&
                  (!editingHabit.modeHistory || editingHabit.modeHistory.length === 0)
              );

              return (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="label-scandi block text-zinc-400">
                      {editingHabit ? 'Convert this habit to' : 'Tracking Type'}
                    </label>
                    {editingHabit && originalMode && (
                      <span className="text-[11px] font-mono text-zinc-400">
                        Current: {formatHabitModeLabel(originalMode)}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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

                  {isConverting && originalMode && (
                    <div className="px-3 py-2 rounded-xl border border-emerald-400/35 bg-emerald-500/8 text-[11px] text-zinc-200 flex items-start gap-2">
                      <ArrowLeftRight className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>
                        Past logs stay intact. From today, {formName.trim() || editingHabit?.name} tracks as{' '}
                        <span className="font-semibold text-white">
                          {formatHabitModeLabel(formTrackingMode)}
                        </span>
                        .
                      </span>
                    </div>
                  )}

                  {canOfferBackfill && originalMode && (
                    <div className="pt-0.5">
                      {!showBackfillSwitch ? (
                        <button
                          type="button"
                          onClick={() => {
                            playDeskClick();
                            setShowBackfillSwitch(true);
                            setBackfillSwitchDate(todayYmd);
                            setBackfillFromMode('timed');
                          }}
                          className="text-[11px] text-zinc-400 hover:text-emerald-300 underline-offset-2 hover:underline transition-colors cursor-pointer"
                        >
                          Previously tracked differently? Mark when you converted
                        </button>
                      ) : (
                        <div className="p-2.5 rounded-xl border border-zinc-800 bg-zinc-950/75 space-y-2">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-medium text-zinc-200">Conversion history note</span>
                            <button
                              type="button"
                              onClick={() => setShowBackfillSwitch(false)}
                              className="text-zinc-400 hover:text-white cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[10px] text-zinc-400 mb-1">
                                Converted from
                              </label>
                              <select
                                value={backfillFromMode}
                                onChange={(e) => setBackfillFromMode(e.target.value as HabitTrackingMode)}
                                className="w-full px-2.5 py-1.5 text-xs font-mono bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                              >
                                {(['timed', 'tick', 'counter', 'subhabits'] as const)
                                  .filter((m) => m !== originalMode)
                                  .map((m) => (
                                    <option key={m} value={m}>
                                      {formatHabitModeLabel(m)}
                                    </option>
                                  ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[10px] text-zinc-400 mb-1">
                                Date converted
                              </label>
                              <input
                                type="date"
                                max={todayYmd}
                                value={backfillSwitchDate}
                                onChange={(e) => setBackfillSwitchDate(e.target.value)}
                                className="w-full px-2.5 py-1.5 text-xs font-mono bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Frequency Selector (Daily / Weekly) */}
            <div>
              <label className="label-scandi block text-zinc-400 mb-1.5">
                Frequency
              </label>
              <div className="grid grid-cols-2 gap-2">
                {FREQUENCY_OPTIONS.map((opt) => {
                  const active = formTargetFrequency === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        playDeskClick();
                        setFormTargetFrequency(opt.id);
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        active
                          ? 'border-emerald-400 bg-emerald-500/12 text-white shadow-sm'
                          : 'border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-semibold">{opt.label}</div>
                        <div className="text-[10px] text-zinc-400">{opt.hint}</div>
                      </div>
                      <CalendarDays className={`w-4 h-4 shrink-0 ${active ? 'text-emerald-400' : 'text-zinc-600'}`} />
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
                  placeholder="e.g. Water intake, Morning routine, Guitar practice"
                  className="w-full px-3 py-2 text-xs font-mono bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                />
              </div>

              {/* Optional Habit Description */}
              <div className="col-span-1 sm:col-span-2">
                <label className="label-scandi block text-zinc-400 mb-1.5">
                  Description <span className="text-zinc-500">(optional)</span>
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="What counts as completing this habit or notes on intensity..."
                  className="w-full px-3 py-2 text-xs font-sans bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400 resize-y"
                />
              </div>

              {/* Icon Type */}
              <div className={formTrackingMode === 'tick' || formTrackingMode === 'subhabits' ? 'col-span-1 sm:col-span-2' : ''}>
                <label className="label-scandi block text-zinc-400 mb-1.5">
                  Icon
                </label>
                <select
                  value={formIconType}
                  onChange={(e) => setFormIconType(e.target.value as CustomHabit['iconType'])}
                  className="w-full px-3 py-2 text-xs font-mono bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                >
                  <option value="music">Music / Riyaz</option>
                  <option value="dumbbell">Dumbbell / Workout</option>
                  <option value="book">Book / Reading</option>
                  <option value="flame">Flame / High Energy</option>
                  <option value="sparkles">Sparkles / Wellness</option>
                  <option value="code">Code / Development</option>
                  <option value="heart">Heart / Health</option>
                  <option value="moon">Moon / Sleep</option>
                </select>
              </div>

              {formTrackingMode === 'timed' && (
                <>
                  {/* Default Session (Hours) */}
                  <div>
                    <label className="label-scandi block text-zinc-400 mb-1.5">
                      Default Session (Hours)
                    </label>
                    <input
                      type="number"
                      step="0.25"
                      min="0.25"
                      value={formDurationHours}
                      onChange={(e) => setFormDurationHours(parseFloat(e.target.value) || 0.5)}
                      className="w-full px-3 py-2 text-xs font-mono bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                    />
                  </div>

                  {/* Quota Target (Hours) */}
                  <div>
                    <label className="label-scandi block text-zinc-400 mb-1.5">
                      {freqLabelPrefix} Quota Target (Hours)
                    </label>
                    <input
                      type="number"
                      step="0.25"
                      min="0.25"
                      value={formTargetHours}
                      onChange={(e) => setFormTargetHours(parseFloat(e.target.value) || 0.5)}
                      className="w-full px-3 py-2 text-xs font-mono bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                </>
              )}

              {formTrackingMode === 'counter' && (
                <>
                  <div>
                    <label className="label-scandi block text-zinc-400 mb-1.5">
                      {freqLabelPrefix} Target Count
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={formTargetCount}
                      onChange={(e) => setFormTargetCount(Math.max(1, parseInt(e.target.value, 10) || 1))}
                      className="w-full px-3 py-2 text-xs font-mono bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                  <div>
                    <label className="label-scandi block text-zinc-400 mb-1.5">
                      Unit Label
                    </label>
                    <input
                      type="text"
                      maxLength={30}
                      value={formUnitLabel}
                      onChange={(e) => setFormUnitLabel(e.target.value)}
                      placeholder="ml, steps, pages, sets"
                      className="w-full px-3 py-2 text-xs font-mono bg-zinc-950 border border-zinc-800 rounded-lg text-zinc-100 focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                </>
              )}

              {formTrackingMode === 'subhabits' && (
                <div className="col-span-1 sm:col-span-2 p-3.5 rounded-xl border border-emerald-500/30 bg-zinc-950/75 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ListChecks className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="text-xs font-semibold text-white">
                        Sub-habits Checklist ({formSubHabits.length})
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-emerald-300 tabular-nums">
                      {formSubHabits.length > 0
                        ? `${Math.round((100 / formSubHabits.length) * 10) / 10}% per step · 100% when all done`
                        : 'Add 1+ steps'}
                    </span>
                  </div>

                  {formSubHabits.length > 0 && (
                    <div className="space-y-1.5">
                      {formSubHabits.map((step, idx) => {
                        const weightPct = Math.round((100 / formSubHabits.length) * 10) / 10;
                        return (
                          <div
                            key={step.id}
                            className="px-3 py-2 rounded-lg border border-zinc-800 bg-zinc-900/75 flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 text-xs text-zinc-100 font-medium">
                                <span className="text-[10px] font-mono text-zinc-500 tabular-nums">
                                  0{idx + 1}.
                                </span>
                                <span className="truncate">{step.title}</span>
                              </div>
                              {step.description && (
                                <p className="text-[11px] text-zinc-400 mt-0.5 break-words">
                                  {step.description}
                                </p>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-[10px] font-mono text-emerald-300 tabular-nums">
                                {weightPct}%
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  playDeskClick();
                                  setFormSubHabits((prev) => prev.filter((s) => s.id !== step.id));
                                }}
                                className="p-1 text-zinc-500 hover:text-red-400 rounded cursor-pointer"
                                title="Remove sub-habit"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Add New Sub-habit Row */}
                  <div className="space-y-2 pt-1 border-t border-zinc-800/80">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={100}
                        value={newSubTitle}
                        onChange={(e) => setNewSubTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddDraftSubHabit();
                          }
                        }}
                        placeholder="Add sub-habit step (e.g. Warm-up 15m, Raag Yaman)..."
                        className="flex-1 px-3 py-1.5 text-xs font-sans bg-zinc-900 border border-zinc-800 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
                      />
                      <button
                        type="button"
                        onClick={handleAddDraftSubHabit}
                        disabled={!newSubTitle.trim() || formSubHabits.length >= 20}
                        className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-40 cursor-pointer shrink-0"
                      >
                        + Step
                      </button>
                    </div>
                    <input
                      type="text"
                      maxLength={300}
                      value={newSubDesc}
                      onChange={(e) => setNewSubDesc(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddDraftSubHabit();
                        }
                      }}
                      placeholder="Optional step description..."
                      className="w-full px-3 py-1.5 text-[11px] font-sans bg-zinc-900/70 border border-zinc-800/80 rounded-lg text-zinc-300 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
                    />
                    {formSubHabits.length === 0 && !newSubTitle.trim() && (
                      <p className="text-[11px] text-amber-300/90">
                        Add at least 1 sub-habit step before saving.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Tiny XP Toggle */}
              <div className="col-span-1 sm:col-span-2 flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-zinc-950/75 border border-zinc-800/90">
                <span className="text-xs font-medium text-zinc-100">Earn XP</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={formXpEnabled}
                  aria-label="Earn XP"
                  onClick={() => {
                    playDeskClick();
                    setFormXpEnabled((prev) => !prev);
                  }}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                    formXpEnabled
                      ? 'bg-emerald-500 border-emerald-400'
                      : 'bg-zinc-800 border-zinc-700'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-[#ffffff] shadow transition-transform ${
                      formXpEnabled ? 'translate-x-[18px]' : 'translate-x-0.5'
                    }`}
                  />
                </button>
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
                  if (mode === 'edit') {
                    onClose();
                    return;
                  }
                  setEditingHabit(null);
                  setIsAddingNew(false);
                  setSelectedLibraryTitle(null);
                  setShowBackfillSwitch(false);
                }}
                className="px-3.5 py-1.5 text-xs text-zinc-400 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-zinc-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors cursor-pointer"
              >
                {isAddingNew
                  ? 'Add Habit'
                  : editingHabit && getEffectiveHabitMode(editingHabit) !== formTrackingMode
                  ? `Convert to ${formatHabitModeLabel(formTrackingMode)}`
                  : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
