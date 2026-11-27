import { EntryType } from '../types/tracker';
import { formatLocalYMD, isValidYmd, parseLocalYmd } from './sessionRollover';

export const TIMETABLE_STORAGE_KEY = 'ptt_timetable_state_v1';
export const WORKSPACE_LAYOUT_STORAGE_KEY = 'ptt_workspace_layout_v1';
export const SMART_REMINDERS_STORAGE_KEY = 'ptt_smart_reminders_v1';

export type TimetableLayoutId = 'timeline' | 'blocks' | 'weekly' | 'queue';

export type TimetableCategory = 'study' | 'break' | 'habit' | 'life' | 'sleep' | 'custom';

export type TimetableColor = 'emerald' | 'cyan' | 'amber' | 'violet' | 'rose' | 'white';

export interface TimetablePeriod {
  id: string;
  title: string;
  category: TimetableCategory;
  linkedHabitId?: string;
  startTime: string; // HH:MM (24h)
  endTime: string; // HH:MM (24h)
  days: number[]; // 0=Sun..6=Sat
  specificDate?: string; // Optional YYYY-MM-DD for one-off day period
  color: TimetableColor;
  reminderMinutesBefore: number | null; // null = off, 0 = at start, 5/10/15
  note?: string;
}

export interface TimetableSnapshot {
  periods: TimetablePeriod[];
  layout: TimetableLayoutId;
  dayStartHour: number;
  dayEndHour: number;
}

export interface TimetableState extends TimetableSnapshot {
  completedOccurrenceKeys: string[]; // `${ymd}::${periodId}`
  historyPast: TimetableSnapshot[];
  historyFuture: TimetableSnapshot[];
}

export type WorkspaceSectionKey = 'command' | 'timetable' | 'triad' | 'habits' | 'progress';

export interface WorkspaceModulesConfig {
  deskTracker: boolean;
  timetable: boolean;
  focusQuota: boolean;
  breakBank: boolean;
  sleepTracker: boolean;
  habitsHub: boolean;
  lifeSection: boolean;
  progressSection: boolean;
  achievementTicker: boolean;
}

export type WorkspacePresetId = 'full' | 'pure_work' | 'timetable_focus' | 'custom';

export interface WorkspaceLayoutSnapshot {
  preset: WorkspacePresetId;
  modules: WorkspaceModulesConfig;
  sectionOrder: WorkspaceSectionKey[];
}

export interface WorkspaceLayoutState extends WorkspaceLayoutSnapshot {
  historyPast: WorkspaceLayoutSnapshot[];
  historyFuture: WorkspaceLayoutSnapshot[];
}

export interface SmartReminderSettings {
  enabled: boolean;
  studyMotivationMinutes: number; // 0 = Off
  breakReturnMinutes: number; // 0 = Off
  idleDeskNudgeMinutes: number; // 0 = Off
  timetableAlertsEnabled: boolean;
  soundEnabled: boolean;
  browserNotificationsEnabled: boolean;
}

export interface TimetableTemplateDefinition {
  id: string;
  name: string;
  subtitle: string;
  dayStartHour: number;
  dayEndHour: number;
  periods: Array<Omit<TimetablePeriod, 'id'>>;
}

export const TIMETABLE_TEMPLATES: TimetableTemplateDefinition[] = [
  {
    id: 'deep_sprint',
    name: 'Deep Work & Exam Sprint',
    subtitle: 'High-focus 6h study cadence with spaced breaks & habit block',
    dayStartHour: 7,
    dayEndHour: 23,
    periods: [
      {
        title: 'Deep Focus Block I',
        category: 'study',
        startTime: '08:00',
        endTime: '10:30',
        days: [1, 2, 3, 4, 5],
        color: 'emerald',
        reminderMinutesBefore: 5,
        note: 'Core hardest topic first — phone away.',
      },
      {
        title: 'Recharge & Walk Break',
        category: 'break',
        startTime: '10:30',
        endTime: '11:00',
        days: [1, 2, 3, 4, 5],
        color: 'amber',
        reminderMinutesBefore: 0,
        note: 'Step away from screen, hydrate.',
      },
      {
        title: 'Deep Focus Block II',
        category: 'study',
        startTime: '11:00',
        endTime: '13:00',
        days: [1, 2, 3, 4, 5],
        color: 'emerald',
        reminderMinutesBefore: 5,
        note: 'Practice & problem solving.',
      },
      {
        title: 'Afternoon Sprint & Review',
        category: 'study',
        startTime: '14:30',
        endTime: '16:30',
        days: [1, 2, 3, 4, 5],
        color: 'cyan',
        reminderMinutesBefore: 5,
      },
      {
        title: 'Daily Practice / Fitness',
        category: 'habit',
        startTime: '18:00',
        endTime: '19:00',
        days: [0, 1, 2, 3, 4, 5, 6],
        color: 'violet',
        reminderMinutesBefore: 10,
      },
      {
        title: 'Evening Wind-Down',
        category: 'sleep',
        startTime: '22:30',
        endTime: '23:00',
        days: [0, 1, 2, 3, 4, 5, 6],
        color: 'white',
        reminderMinutesBefore: 10,
        note: 'Wrap desk & prepare for 8h sleep.',
      },
    ],
  },
  {
    id: 'workday_9to5',
    name: 'Focused 9-to-5 Workday',
    subtitle: 'Structured weekday office/remote blocks with mid-day reset',
    dayStartHour: 8,
    dayEndHour: 21,
    periods: [
      {
        title: 'Morning Deep Execution',
        category: 'study',
        startTime: '09:00',
        endTime: '11:30',
        days: [1, 2, 3, 4, 5],
        color: 'emerald',
        reminderMinutesBefore: 5,
      },
      {
        title: 'Coffee & Stretch Break',
        category: 'break',
        startTime: '11:30',
        endTime: '11:50',
        days: [1, 2, 3, 4, 5],
        color: 'amber',
        reminderMinutesBefore: 0,
      },
      {
        title: 'Core Project Sprint',
        category: 'study',
        startTime: '12:00',
        endTime: '13:30',
        days: [1, 2, 3, 4, 5],
        color: 'cyan',
        reminderMinutesBefore: 5,
      },
      {
        title: 'Afternoon Build & Focus',
        category: 'study',
        startTime: '14:30',
        endTime: '16:30',
        days: [1, 2, 3, 4, 5],
        color: 'emerald',
        reminderMinutesBefore: 5,
      },
      {
        title: 'Wrap-up & Next-Day Plan',
        category: 'custom',
        startTime: '16:30',
        endTime: '17:15',
        days: [1, 2, 3, 4, 5],
        color: 'violet',
        reminderMinutesBefore: 5,
      },
    ],
  },
  {
    id: 'student_hybrid',
    name: 'Student & Creator Hybrid',
    subtitle: 'Morning craft habit, midday study blocks, evening revision',
    dayStartHour: 6,
    dayEndHour: 23,
    periods: [
      {
        title: 'Morning Practice / Riyaz',
        category: 'habit',
        startTime: '07:30',
        endTime: '08:30',
        days: [0, 1, 2, 3, 4, 5, 6],
        color: 'violet',
        reminderMinutesBefore: 5,
      },
      {
        title: 'Concept Study Session',
        category: 'study',
        startTime: '09:30',
        endTime: '11:30',
        days: [1, 2, 3, 4, 5, 6],
        color: 'emerald',
        reminderMinutesBefore: 5,
      },
      {
        title: 'Midday Break',
        category: 'break',
        startTime: '11:30',
        endTime: '12:00',
        days: [0, 1, 2, 3, 4, 5, 6],
        color: 'amber',
        reminderMinutesBefore: 0,
      },
      {
        title: 'Deep Creation / Coding',
        category: 'study',
        startTime: '14:00',
        endTime: '16:30',
        days: [1, 2, 3, 4, 5],
        color: 'cyan',
        reminderMinutesBefore: 10,
      },
      {
        title: 'Evening Active Revision',
        category: 'study',
        startTime: '20:00',
        endTime: '21:15',
        days: [0, 1, 2, 3, 4, 5, 6],
        color: 'emerald',
        reminderMinutesBefore: 5,
      },
    ],
  },
  {
    id: 'blank',
    name: 'Blank Canvas',
    subtitle: 'Clear all periods to plot your own custom schedule from zero',
    dayStartHour: 6,
    dayEndHour: 23,
    periods: [],
  },
];

export const DEFAULT_TIMETABLE_STATE: TimetableState = {
  layout: 'timeline',
  dayStartHour: 6,
  dayEndHour: 23,
  periods: [
    {
      id: 'tt_default_1',
      title: 'Morning Deep Focus',
      category: 'study',
      startTime: '09:00',
      endTime: '11:30',
      days: [1, 2, 3, 4, 5],
      color: 'emerald',
      reminderMinutesBefore: 5,
      note: 'High-priority study or build session.',
    },
    {
      id: 'tt_default_2',
      title: 'Mid-Morning Break',
      category: 'break',
      startTime: '11:30',
      endTime: '11:50',
      days: [1, 2, 3, 4, 5],
      color: 'amber',
      reminderMinutesBefore: 0,
      note: 'Stretch, hydrate, then return fresh.',
    },
    {
      id: 'tt_default_3',
      title: 'Afternoon Work Sprint',
      category: 'study',
      startTime: '14:00',
      endTime: '16:30',
      days: [1, 2, 3, 4, 5],
      color: 'cyan',
      reminderMinutesBefore: 5,
    },
    {
      id: 'tt_default_4',
      title: 'Evening Skill / Habit',
      category: 'habit',
      startTime: '18:00',
      endTime: '19:00',
      days: [0, 1, 2, 3, 4, 5, 6],
      color: 'violet',
      reminderMinutesBefore: 10,
    },
  ],
  completedOccurrenceKeys: [],
  historyPast: [],
  historyFuture: [],
};

export const WORKSPACE_PRESETS: Record<
  Exclude<WorkspacePresetId, 'custom'>,
  {
    name: string;
    description: string;
    snapshot: WorkspaceLayoutSnapshot;
  }
> = {
  full: {
    name: 'Full Observatory',
    description: 'Every module active: Desk Timer, Timetable, Focus, Break, Sleep, Habits, Life & Progress.',
    snapshot: {
      preset: 'full',
      modules: {
        deskTracker: true,
        timetable: true,
        focusQuota: true,
        breakBank: true,
        sleepTracker: true,
        habitsHub: true,
        lifeSection: true,
        progressSection: true,
        achievementTicker: true,
      },
      sectionOrder: ['command', 'timetable', 'triad', 'habits', 'progress'],
    },
  },
  pure_work: {
    name: 'Pure Work Focus',
    description: 'Removes Desk Elapsed timer, Life/Gaming drawer, Sleep & Ticker — zero distractions.',
    snapshot: {
      preset: 'pure_work',
      modules: {
        deskTracker: false,
        timetable: true,
        focusQuota: true,
        breakBank: true,
        sleepTracker: false,
        habitsHub: false,
        lifeSection: false,
        progressSection: true,
        achievementTicker: false,
      },
      sectionOrder: ['timetable', 'triad', 'progress', 'command', 'habits'],
    },
  },
  timetable_focus: {
    name: 'Timetable-First Studio',
    description: 'Puts your Daily Timetable at the top alongside Desk Timer, Focus Quota & Break Bank.',
    snapshot: {
      preset: 'timetable_focus',
      modules: {
        deskTracker: true,
        timetable: true,
        focusQuota: true,
        breakBank: true,
        sleepTracker: false,
        habitsHub: false,
        lifeSection: false,
        progressSection: true,
        achievementTicker: false,
      },
      sectionOrder: ['timetable', 'command', 'triad', 'progress', 'habits'],
    },
  },
};

export const DEFAULT_WORKSPACE_LAYOUT_STATE: WorkspaceLayoutState = {
  ...WORKSPACE_PRESETS.full.snapshot,
  historyPast: [],
  historyFuture: [],
};

export const DEFAULT_SMART_REMINDER_SETTINGS: SmartReminderSettings = {
  enabled: true,
  studyMotivationMinutes: 45,
  breakReturnMinutes: 15,
  idleDeskNudgeMinutes: 20,
  timetableAlertsEnabled: true,
  soundEnabled: true,
  browserNotificationsEnabled: false,
};

export function parseHHMMToMinutes(hhmm: string): number {
  const [hRaw, mRaw] = hhmm.split(':');
  const h = parseInt(hRaw || '0', 10);
  const m = parseInt(mRaw || '0', 10);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return Math.max(0, Math.min(24 * 60, h * 60 + m));
}

export function formatMinutesAsHHMM(totalMins: number): string {
  const clamped = ((Math.round(totalMins) % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
}

export function formatDurationCompact(mins: number): string {
  const safe = Math.max(0, Math.round(mins));
  if (safe < 60) return `${safe}m`;
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function getPeriodDurationMinutes(period: Pick<TimetablePeriod, 'startTime' | 'endTime'>): number {
  const start = parseHHMMToMinutes(period.startTime);
  let end = parseHHMMToMinutes(period.endTime);
  if (end <= start) end += 1440;
  return Math.max(5, end - start);
}

export function isPeriodActiveOnDate(period: TimetablePeriod, ymd: string): boolean {
  if (!isValidYmd(ymd)) return false;
  if (period.specificDate) {
    return period.specificDate === ymd;
  }
  const dow = parseLocalYmd(ymd).getDay();
  return Array.isArray(period.days) && period.days.includes(dow);
}

export function getPeriodsForDate(periods: TimetablePeriod[], ymd: string): TimetablePeriod[] {
  return periods
    .filter((p) => isPeriodActiveOnDate(p, ymd))
    .slice()
    .sort((a, b) => parseHHMMToMinutes(a.startTime) - parseHHMMToMinutes(b.startTime));
}

export function mapTimetableCategoryToEntryType(category: TimetableCategory): EntryType {
  switch (category) {
    case 'study':
      return 'study';
    case 'break':
      return 'break';
    case 'habit':
      return 'habit';
    case 'life':
      return 'life';
    case 'sleep':
      return 'sleep';
    default:
      return 'study';
  }
}

export function buildTimetableSnapshot(state: TimetableSnapshot): TimetableSnapshot {
  return {
    layout: state.layout,
    dayStartHour: state.dayStartHour,
    dayEndHour: state.dayEndHour,
    periods: state.periods.map((p) => ({ ...p, days: [...p.days] })),
  };
}

export function pushTimetableHistory(
  prev: TimetableState,
  updater: (curr: TimetableState) => TimetableSnapshot
): TimetableState {
  const prevSnap = buildTimetableSnapshot(prev);
  const nextSnap = updater(prev);
  return {
    ...prev,
    ...nextSnap,
    historyPast: [...prev.historyPast.slice(-19), prevSnap],
    historyFuture: [],
  };
}

export function undoTimetableState(prev: TimetableState): TimetableState {
  if (prev.historyPast.length === 0) return prev;
  const target = prev.historyPast[prev.historyPast.length - 1];
  const currentSnap = buildTimetableSnapshot(prev);
  return {
    ...prev,
    ...target,
    historyPast: prev.historyPast.slice(0, -1),
    historyFuture: [currentSnap, ...prev.historyFuture.slice(0, 19)],
  };
}

export function redoTimetableState(prev: TimetableState): TimetableState {
  if (prev.historyFuture.length === 0) return prev;
  const target = prev.historyFuture[0];
  const currentSnap = buildTimetableSnapshot(prev);
  return {
    ...prev,
    ...target,
    historyPast: [...prev.historyPast.slice(-19), currentSnap],
    historyFuture: prev.historyFuture.slice(1),
  };
}

export function cloneLayoutSnapshot(snap: WorkspaceLayoutSnapshot): WorkspaceLayoutSnapshot {
  return {
    preset: snap.preset,
    modules: { ...snap.modules },
    sectionOrder: [...snap.sectionOrder],
  };
}

export function pushWorkspaceLayoutHistory(
  prev: WorkspaceLayoutState,
  nextSnap: WorkspaceLayoutSnapshot
): WorkspaceLayoutState {
  const currentSnap = cloneLayoutSnapshot(prev);
  return {
    ...cloneLayoutSnapshot(nextSnap),
    historyPast: [...prev.historyPast.slice(-19), currentSnap],
    historyFuture: [],
  };
}

export function undoWorkspaceLayoutState(prev: WorkspaceLayoutState): WorkspaceLayoutState {
  if (prev.historyPast.length === 0) return prev;
  const target = prev.historyPast[prev.historyPast.length - 1];
  const currentSnap = cloneLayoutSnapshot(prev);
  return {
    ...cloneLayoutSnapshot(target),
    historyPast: prev.historyPast.slice(0, -1),
    historyFuture: [currentSnap, ...prev.historyFuture.slice(0, 19)],
  };
}

export function redoWorkspaceLayoutState(prev: WorkspaceLayoutState): WorkspaceLayoutState {
  if (prev.historyFuture.length === 0) return prev;
  const target = prev.historyFuture[0];
  const currentSnap = cloneLayoutSnapshot(prev);
  return {
    ...cloneLayoutSnapshot(target),
    historyPast: [...prev.historyPast.slice(-19), currentSnap],
    historyFuture: prev.historyFuture.slice(1),
  };
}

export function readTimetableState(): TimetableState {
  try {
    const raw = localStorage.getItem(TIMETABLE_STORAGE_KEY);
    if (!raw) return DEFAULT_TIMETABLE_STATE;
    const parsed = JSON.parse(raw) as Partial<TimetableState>;
    const validLayout: TimetableLayoutId =
      parsed.layout === 'timeline' ||
      parsed.layout === 'blocks' ||
      parsed.layout === 'weekly' ||
      parsed.layout === 'queue'
        ? parsed.layout
        : 'timeline';
    return {
      layout: validLayout,
      dayStartHour:
        typeof parsed.dayStartHour === 'number' && parsed.dayStartHour >= 0 && parsed.dayStartHour <= 12
          ? parsed.dayStartHour
          : 6,
      dayEndHour:
        typeof parsed.dayEndHour === 'number' && parsed.dayEndHour >= 16 && parsed.dayEndHour <= 24
          ? parsed.dayEndHour
          : 23,
      periods: Array.isArray(parsed.periods) ? parsed.periods : DEFAULT_TIMETABLE_STATE.periods,
      completedOccurrenceKeys: Array.isArray(parsed.completedOccurrenceKeys)
        ? parsed.completedOccurrenceKeys.slice(-400)
        : [],
      historyPast: Array.isArray(parsed.historyPast) ? parsed.historyPast.slice(-20) : [],
      historyFuture: Array.isArray(parsed.historyFuture) ? parsed.historyFuture.slice(-20) : [],
    };
  } catch {
    return DEFAULT_TIMETABLE_STATE;
  }
}

export function writeTimetableState(state: TimetableState): void {
  try {
    localStorage.setItem(TIMETABLE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage write errors
  }
}

export function readWorkspaceLayoutState(): WorkspaceLayoutState {
  try {
    const raw = localStorage.getItem(WORKSPACE_LAYOUT_STORAGE_KEY);
    if (!raw) return DEFAULT_WORKSPACE_LAYOUT_STATE;
    const parsed = JSON.parse(raw) as Partial<WorkspaceLayoutState>;
    const defaults = DEFAULT_WORKSPACE_LAYOUT_STATE;
    const validOrderKeys: WorkspaceSectionKey[] = ['command', 'timetable', 'triad', 'habits', 'progress'];
    const rawOrder = Array.isArray(parsed.sectionOrder) ? parsed.sectionOrder : defaults.sectionOrder;
    const cleanedOrder = rawOrder.filter((k): k is WorkspaceSectionKey =>
      validOrderKeys.includes(k as WorkspaceSectionKey)
    );
    validOrderKeys.forEach((k) => {
      if (!cleanedOrder.includes(k)) cleanedOrder.push(k);
    });

    return {
      preset:
        parsed.preset === 'full' ||
        parsed.preset === 'pure_work' ||
        parsed.preset === 'timetable_focus' ||
        parsed.preset === 'custom'
          ? parsed.preset
          : 'full',
      modules: {
        ...defaults.modules,
        ...(parsed.modules && typeof parsed.modules === 'object' ? parsed.modules : {}),
      },
      sectionOrder: cleanedOrder,
      historyPast: Array.isArray(parsed.historyPast) ? parsed.historyPast.slice(-20) : [],
      historyFuture: Array.isArray(parsed.historyFuture) ? parsed.historyFuture.slice(-20) : [],
    };
  } catch {
    return DEFAULT_WORKSPACE_LAYOUT_STATE;
  }
}

export function writeWorkspaceLayoutState(state: WorkspaceLayoutState): void {
  try {
    localStorage.setItem(WORKSPACE_LAYOUT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage write errors
  }
}

export function readSmartReminderSettings(): SmartReminderSettings {
  try {
    const raw = localStorage.getItem(SMART_REMINDERS_STORAGE_KEY);
    if (!raw) return DEFAULT_SMART_REMINDER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<SmartReminderSettings>;
    return {
      ...DEFAULT_SMART_REMINDER_SETTINGS,
      ...parsed,
    };
  } catch {
    return DEFAULT_SMART_REMINDER_SETTINGS;
  }
}

export function writeSmartReminderSettings(settings: SmartReminderSettings): void {
  try {
    localStorage.setItem(SMART_REMINDERS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage write errors
  }
}

export function getTodayOccurrenceKey(ymd: string, periodId: string): string {
  return `${ymd || formatLocalYMD(new Date())}::${periodId}`;
}
