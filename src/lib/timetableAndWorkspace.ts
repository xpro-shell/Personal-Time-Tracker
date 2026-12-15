import { CustomHabit, EntryType, TimeEntry } from '../types/tracker';
import { isNonTimedHabitEntry } from './habitMatching';
import { formatLocalYMD, getEntryAssignedDate, isValidYmd, parseLocalYmd } from './sessionRollover';

export const TIMETABLE_STORAGE_KEY = 'ptt_timetable_state_v1';
export const SMART_REMINDERS_STORAGE_KEY = 'ptt_smart_reminders_v1';

export type TimetableLayoutId = 'timeline' | 'blocks' | 'weekly' | 'queue';

export type TimetableCategory = 'study' | 'break' | 'habit' | 'life' | 'sleep' | 'custom';

export type TimetableColor =
  | 'emerald'
  | 'cyan'
  | 'amber'
  | 'violet'
  | 'rose'
  | 'white'
  | 'gold'
  | 'royal'
  | 'synth'
  | 'solar'
  | 'cosmic';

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

export type ReminderSoundPreset = 'chime' | 'crystal' | 'cosmic' | 'zen' | 'alert' | 'custom';
export type TapSoundPreset = 'desk' | 'mechanical' | 'wood' | 'bubble' | 'mute' | 'custom';
export type IntroSoundPreset = 'chime' | 'cosmic' | 'rise' | 'mute' | 'custom';

export interface CustomSoundClip {
  name: string;
  durationSec: number;
  dataUrl: string;
}

export interface SmartReminderSettings {
  enabled: boolean;
  studyMotivationMinutes: number; // 0 = Off
  breakReturnMinutes: number; // 0 = Off
  idleDeskNudgeMinutes: number; // 0 = Off
  timetableAlertsEnabled: boolean;
  soundEnabled: boolean;
  browserNotificationsEnabled: boolean;
  /** Tracks explicit user toggle ('on' | 'off') so default-on persists across restarts unless manually disabled. */
  browserNotificationsUserChoice?: 'on' | 'off';
  quietHoursEnabled: boolean;
  quietHoursStart: string; // HH:MM (24h)
  quietHoursEnd: string; // HH:MM (24h)
  timeZone: string; // '' = system default, or valid IANA time zone
  reminderSound: ReminderSoundPreset;
  tapSound: TapSoundPreset;
  introSound: IntroSoundPreset;
  customReminderSound: CustomSoundClip | null;
  customTapSound: CustomSoundClip | null;
  customIntroSound: CustomSoundClip | null;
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
  periods: [],
  completedOccurrenceKeys: [],
  historyPast: [],
  historyFuture: [],
};

export const DEFAULT_SMART_REMINDER_SETTINGS: SmartReminderSettings = {
  enabled: true,
  studyMotivationMinutes: 45,
  breakReturnMinutes: 15,
  idleDeskNudgeMinutes: 0,
  timetableAlertsEnabled: true,
  soundEnabled: true,
  browserNotificationsEnabled: true,
  quietHoursEnabled: false,
  quietHoursStart: '22:00',
  quietHoursEnd: '07:00',
  timeZone: '',
  reminderSound: 'chime',
  tapSound: 'bubble',
  introSound: 'chime',
  customReminderSound: null,
  customTapSound: null,
  customIntroSound: null,
};

const VALID_TIMETABLE_CATEGORIES: ReadonlySet<TimetableCategory> = new Set([
  'study',
  'break',
  'habit',
  'life',
  'sleep',
  'custom',
]);

const VALID_TIMETABLE_COLORS: ReadonlySet<TimetableColor> = new Set([
  'emerald',
  'cyan',
  'amber',
  'violet',
  'rose',
  'white',
  'gold',
  'royal',
  'synth',
  'solar',
  'cosmic',
]);

const VALID_REMINDER_SOUNDS: ReadonlySet<ReminderSoundPreset> = new Set([
  'chime',
  'crystal',
  'cosmic',
  'zen',
  'alert',
  'custom',
]);

const VALID_TAP_SOUNDS: ReadonlySet<TapSoundPreset> = new Set([
  'desk',
  'mechanical',
  'wood',
  'bubble',
  'mute',
  'custom',
]);

const VALID_INTRO_SOUNDS: ReadonlySet<IntroSoundPreset> = new Set([
  'chime',
  'cosmic',
  'rise',
  'mute',
  'custom',
]);

const VALID_REMINDER_MINUTES: ReadonlySet<number> = new Set([0, 5, 10, 15]);
const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidHHMM(value: unknown): value is string {
  return typeof value === 'string' && HHMM_REGEX.test(value);
}

export function parseHHMMToMinutes(hhmm: string): number {
  if (typeof hhmm !== 'string') return 0;
  const trimmed = hhmm.trim();
  if (!/^\d{1,2}:\d{2}$/.test(trimmed)) return 0;
  const [hRaw, mRaw] = trimmed.split(':');
  const h = parseInt(hRaw || '0', 10);
  const m = parseInt(mRaw || '0', 10);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return 0;
  }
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

export function sanitizeTimetablePeriod(raw: unknown): TimetablePeriod | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const p = raw as Record<string, unknown>;

  if (typeof p.id !== 'string' || p.id.trim().length === 0) return null;
  if (typeof p.title !== 'string') return null;
  const cleanTitle = p.title.trim().slice(0, 60);
  if (cleanTitle.length === 0) return null;

  if (typeof p.category !== 'string' || !VALID_TIMETABLE_CATEGORIES.has(p.category as TimetableCategory)) {
    return null;
  }

  if (!isValidHHMM(p.startTime) || !isValidHHMM(p.endTime)) return null;

  if (typeof p.color !== 'string' || !VALID_TIMETABLE_COLORS.has(p.color as TimetableColor)) {
    return null;
  }

  const reminderVal = p.reminderMinutesBefore;
  if (
    reminderVal !== null &&
    (typeof reminderVal !== 'number' || !VALID_REMINDER_MINUTES.has(reminderVal))
  ) {
    return null;
  }

  let cleanSpecificDate: string | undefined;
  if (p.specificDate !== undefined && p.specificDate !== '') {
    if (typeof p.specificDate !== 'string' || !isValidYmd(p.specificDate)) {
      return null;
    }
    cleanSpecificDate = p.specificDate;
  }

  let cleanDays: number[] = [];
  if (Array.isArray(p.days)) {
    const seen = new Set<number>();
    for (const d of p.days) {
      if (typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6 && !seen.has(d)) {
        seen.add(d);
        cleanDays.push(d);
      }
    }
  } else if (!cleanSpecificDate) {
    return null;
  }

  if (!cleanSpecificDate && cleanDays.length === 0) {
    return null;
  }

  let cleanNote: string | undefined;
  if (p.note !== undefined) {
    if (typeof p.note !== 'string') return null;
    const sliced = p.note.slice(0, 200);
    if (sliced.length > 0) cleanNote = sliced;
  }

  const cleanHabitId =
    typeof p.linkedHabitId === 'string' && p.linkedHabitId.trim().length > 0
      ? p.linkedHabitId.trim()
      : undefined;

  return {
    id: p.id.trim(),
    title: cleanTitle,
    category: p.category as TimetableCategory,
    ...(cleanHabitId ? { linkedHabitId: cleanHabitId } : {}),
    startTime: p.startTime,
    endTime: p.endTime,
    days: cleanSpecificDate ? [] : cleanDays,
    ...(cleanSpecificDate ? { specificDate: cleanSpecificDate } : {}),
    color: p.color as TimetableColor,
    reminderMinutesBefore: reminderVal,
    ...(cleanNote ? { note: cleanNote } : {}),
  };
}

function sanitizeTimetableSnapshot(raw: unknown): TimetableSnapshot | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const s = raw as Record<string, unknown>;
  const validLayout: TimetableLayoutId =
    s.layout === 'timeline' ||
    s.layout === 'blocks' ||
    s.layout === 'weekly' ||
    s.layout === 'queue'
      ? s.layout
      : 'timeline';

  let dayStartHour =
    typeof s.dayStartHour === 'number' &&
    Number.isInteger(s.dayStartHour) &&
    s.dayStartHour >= 0 &&
    s.dayStartHour <= 12
      ? s.dayStartHour
      : 6;
  let dayEndHour =
    typeof s.dayEndHour === 'number' &&
    Number.isInteger(s.dayEndHour) &&
    s.dayEndHour >= 16 &&
    s.dayEndHour <= 24
      ? s.dayEndHour
      : 23;

  if (dayStartHour >= dayEndHour) {
    dayStartHour = 6;
    dayEndHour = 23;
  }

  const periods = Array.isArray(s.periods)
    ? s.periods.map(sanitizeTimetablePeriod).filter((p): p is TimetablePeriod => p !== null)
    : [];

  return {
    layout: validLayout,
    dayStartHour,
    dayEndHour,
    periods,
  };
}

export function readTimetableState(): TimetableState {
  try {
    const raw = localStorage.getItem(TIMETABLE_STORAGE_KEY);
    if (!raw) return DEFAULT_TIMETABLE_STATE;
    const parsed = JSON.parse(raw) as unknown;
    const snap = sanitizeTimetableSnapshot(parsed);
    if (!snap) return DEFAULT_TIMETABLE_STATE;
    const obj = parsed as Record<string, unknown>;

    const completedOccurrenceKeys = Array.isArray(obj.completedOccurrenceKeys)
      ? obj.completedOccurrenceKeys
          .filter((k): k is string => typeof k === 'string' && k.length > 0)
          .slice(-400)
      : [];

    const historyPast = Array.isArray(obj.historyPast)
      ? obj.historyPast
          .map(sanitizeTimetableSnapshot)
          .filter((s): s is TimetableSnapshot => s !== null)
          .slice(-20)
      : [];

    const historyFuture = Array.isArray(obj.historyFuture)
      ? obj.historyFuture
          .map(sanitizeTimetableSnapshot)
          .filter((s): s is TimetableSnapshot => s !== null)
          .slice(-20)
      : [];

    return {
      ...snap,
      completedOccurrenceKeys,
      historyPast,
      historyFuture,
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

function clampReminderMinutes(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(240, Math.round(value)));
}

function coerceReminderBoolean(value: unknown, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  return Boolean(value);
}

function sanitizeCustomSoundClip(
  raw: unknown,
  maxDurationSec = 4.5
): CustomSoundClip | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.dataUrl !== 'string' || !obj.dataUrl.startsWith('data:audio/')) {
    return null;
  }
  if (obj.dataUrl.length > 1_200_000) {
    return null;
  }
  const name =
    typeof obj.name === 'string' && obj.name.trim().length > 0
      ? obj.name.trim().slice(0, 60)
      : 'Custom Sound';
  const durationSec =
    typeof obj.durationSec === 'number' && Number.isFinite(obj.durationSec)
      ? Math.max(0.1, Math.min(maxDurationSec, Math.round(obj.durationSec * 10) / 10))
      : 3.0;
  return { name, durationSec, dataUrl: obj.dataUrl };
}

export function readSmartReminderSettings(): SmartReminderSettings {
  try {
    const raw = localStorage.getItem(SMART_REMINDERS_STORAGE_KEY);
    if (!raw) return DEFAULT_SMART_REMINDER_SETTINGS;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return DEFAULT_SMART_REMINDER_SETTINGS;
    }
    const obj = parsed as Record<string, unknown>;
    const customReminderSound = sanitizeCustomSoundClip(obj.customReminderSound, 4.5);
    const customTapSound = sanitizeCustomSoundClip(obj.customTapSound, 4.5);
    const customIntroSound = sanitizeCustomSoundClip(obj.customIntroSound, 5.5);

    const rawRemSound = obj.reminderSound as ReminderSoundPreset;
    const reminderSound: ReminderSoundPreset =
      typeof rawRemSound === 'string' && VALID_REMINDER_SOUNDS.has(rawRemSound)
        ? rawRemSound === 'custom' && !customReminderSound
          ? 'chime'
          : rawRemSound
        : DEFAULT_SMART_REMINDER_SETTINGS.reminderSound;

    const rawTapSound = obj.tapSound as TapSoundPreset;
    const tapSound: TapSoundPreset =
      typeof rawTapSound === 'string' && VALID_TAP_SOUNDS.has(rawTapSound)
        ? rawTapSound === 'custom' && !customTapSound
          ? 'desk'
          : rawTapSound
        : DEFAULT_SMART_REMINDER_SETTINGS.tapSound;

    const rawIntroSound = obj.introSound as IntroSoundPreset;
    const introSound: IntroSoundPreset =
      typeof rawIntroSound === 'string' && VALID_INTRO_SOUNDS.has(rawIntroSound)
        ? rawIntroSound === 'custom' && !customIntroSound
          ? 'chime'
          : rawIntroSound
        : DEFAULT_SMART_REMINDER_SETTINGS.introSound;

    const rawBrowserChoice: 'on' | 'off' | undefined =
      obj.browserNotificationsUserChoice === 'on' || obj.browserNotificationsUserChoice === 'off'
        ? obj.browserNotificationsUserChoice
        : undefined;

    const resolvedBrowserNotificationsEnabled =
      rawBrowserChoice !== undefined
        ? coerceReminderBoolean(obj.browserNotificationsEnabled, rawBrowserChoice === 'on')
        : true;

    const resolvedEnabled =
      rawBrowserChoice !== undefined
        ? coerceReminderBoolean(obj.enabled, DEFAULT_SMART_REMINDER_SETTINGS.enabled)
        : true;

    return {
      enabled: resolvedEnabled,
      studyMotivationMinutes: clampReminderMinutes(
        obj.studyMotivationMinutes,
        DEFAULT_SMART_REMINDER_SETTINGS.studyMotivationMinutes
      ),
      breakReturnMinutes: clampReminderMinutes(
        obj.breakReturnMinutes,
        DEFAULT_SMART_REMINDER_SETTINGS.breakReturnMinutes
      ),
      idleDeskNudgeMinutes: clampReminderMinutes(
        obj.idleDeskNudgeMinutes,
        DEFAULT_SMART_REMINDER_SETTINGS.idleDeskNudgeMinutes
      ),
      timetableAlertsEnabled: coerceReminderBoolean(
        obj.timetableAlertsEnabled,
        DEFAULT_SMART_REMINDER_SETTINGS.timetableAlertsEnabled
      ),
      soundEnabled: coerceReminderBoolean(
        obj.soundEnabled,
        DEFAULT_SMART_REMINDER_SETTINGS.soundEnabled
      ),
      browserNotificationsEnabled: resolvedBrowserNotificationsEnabled,
      ...(rawBrowserChoice ? { browserNotificationsUserChoice: rawBrowserChoice } : {}),
      quietHoursEnabled: coerceReminderBoolean(
        obj.quietHoursEnabled,
        DEFAULT_SMART_REMINDER_SETTINGS.quietHoursEnabled
      ),
      quietHoursStart: isValidHHMM(obj.quietHoursStart)
        ? obj.quietHoursStart
        : DEFAULT_SMART_REMINDER_SETTINGS.quietHoursStart,
      quietHoursEnd: isValidHHMM(obj.quietHoursEnd)
        ? obj.quietHoursEnd
        : DEFAULT_SMART_REMINDER_SETTINGS.quietHoursEnd,
      timeZone:
        typeof obj.timeZone === 'string' && obj.timeZone.trim().length <= 80
          ? obj.timeZone.trim()
          : DEFAULT_SMART_REMINDER_SETTINGS.timeZone,
      reminderSound,
      tapSound,
      introSound,
      customReminderSound,
      customTapSound,
      customIntroSound,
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

export function snapMinutesTo15(mins: number): number {
  return Math.round(mins / 15) * 15;
}

export function clampMinutesToBounds(mins: number, minMins: number, maxMins: number): number {
  return Math.max(minMins, Math.min(maxMins, mins));
}

export interface OverlapLaneInfo {
  laneIndex: number;
  laneCount: number;
  parentId: string | null;
  parentTitle: string | null;
  parentColor: TimetableColor | null;
  isParent: boolean;
  childLaneIndex: number;
  childLaneCount: number;
  isPartialOverlap: boolean;
}

export function assignTimelineOverlapLanes(
  periodsForDay: TimetablePeriod[]
): Map<string, OverlapLaneInfo> {
  const result = new Map<string, OverlapLaneInfo>();
  if (periodsForDay.length === 0) return result;

  interface IndexedPeriod {
    period: TimetablePeriod;
    idx: number;
    startM: number;
    endM: number;
    durM: number;
  }

  const items: IndexedPeriod[] = periodsForDay.map((period, idx) => {
    const startM = parseHHMMToMinutes(period.startTime);
    const durM = getPeriodDurationMinutes(period);
    return {
      period,
      idx,
      startM,
      endM: startM + durM,
      durM,
    };
  });

  // Step 1: Find smallest strictly-longer containing parent for each period
  const immediateParentById = new Map<string, string | null>();
  for (const child of items) {
    let bestParent: IndexedPeriod | null = null;
    for (const cand of items) {
      if (cand.period.id === child.period.id) continue;
      if (
        cand.durM > child.durM &&
        child.startM >= cand.startM &&
        child.endM <= cand.endM
      ) {
        if (
          !bestParent ||
          cand.durM < bestParent.durM ||
          (cand.durM === bestParent.durM &&
            (cand.startM < bestParent.startM ||
              (cand.startM === bestParent.startM && cand.idx < bestParent.idx)))
        ) {
          bestParent = cand;
        }
      }
    }
    immediateParentById.set(child.period.id, bestParent ? bestParent.period.id : null);
  }

  // Step 2: Flatten deeper nesting (>2 levels) directly to depth 2 under root ancestor
  const childrenByParentId = new Map<string, IndexedPeriod[]>();
  const topLevelItems: IndexedPeriod[] = [];

  for (const item of items) {
    let currId: string | null = immediateParentById.get(item.period.id) ?? null;
    const seen = new Set<string>([item.period.id]);
    let rootParentId: string | null = null;
    while (currId !== null && !seen.has(currId)) {
      seen.add(currId);
      rootParentId = currId;
      currId = immediateParentById.get(currId) ?? null;
    }

    if (rootParentId === null) {
      topLevelItems.push(item);
    } else {
      const list = childrenByParentId.get(rootParentId) || [];
      list.push(item);
      childrenByParentId.set(rootParentId, list);
    }
  }

  // Helper: interval greedy lane assignment for any list of sibling periods
  const computeSiblingLanes = (siblings: IndexedPeriod[]): Map<string, { laneIndex: number; laneCount: number }> => {
    const laneMap = new Map<string, { laneIndex: number; laneCount: number }>();
    if (siblings.length === 0) return laneMap;

    const sorted = siblings.slice().sort((a, b) => {
      if (a.startM !== b.startM) return a.startM - b.startM;
      if (b.durM !== a.durM) return b.durM - a.durM;
      return a.idx - b.idx;
    });

    const clusters: IndexedPeriod[][] = [];
    let currentCluster: IndexedPeriod[] = [];
    let clusterEnd = -1;

    for (const p of sorted) {
      if (currentCluster.length === 0 || p.startM < clusterEnd) {
        currentCluster.push(p);
        clusterEnd = Math.max(clusterEnd, p.endM);
      } else {
        clusters.push(currentCluster);
        currentCluster = [p];
        clusterEnd = p.endM;
      }
    }
    if (currentCluster.length > 0) clusters.push(currentCluster);

    for (const cluster of clusters) {
      const laneEnds: number[] = [];
      const assigned: Array<{ id: string; laneIndex: number }> = [];

      for (const p of cluster) {
        let placedLane = laneEnds.findIndex((endM) => endM <= p.startM);
        if (placedLane === -1) {
          placedLane = laneEnds.length;
          laneEnds.push(p.endM);
        } else {
          laneEnds[placedLane] = p.endM;
        }
        assigned.push({ id: p.period.id, laneIndex: placedLane });
      }

      const totalLanes = Math.max(1, laneEnds.length);
      for (const a of assigned) {
        laneMap.set(a.id, { laneIndex: a.laneIndex, laneCount: totalLanes });
      }
    }
    return laneMap;
  };

  // Step 3: Compute top-level lanes ONLY among top-level blocks (children never shrink parent)
  const topLanes = computeSiblingLanes(topLevelItems);

  // Determine partial overlap pairs among top-level blocks
  const partialOverlapIds = new Set<string>();
  for (let i = 0; i < topLevelItems.length; i++) {
    const a = topLevelItems[i];
    for (let j = i + 1; j < topLevelItems.length; j++) {
      const b = topLevelItems[j];
      if (a.startM < b.endM && b.startM < a.endM) {
        partialOverlapIds.add(a.period.id);
        partialOverlapIds.add(b.period.id);
      }
    }
  }

  for (const top of topLevelItems) {
    const lane = topLanes.get(top.period.id) || { laneIndex: 0, laneCount: 1 };
    const kids = childrenByParentId.get(top.period.id) || [];
    result.set(top.period.id, {
      laneIndex: lane.laneIndex,
      laneCount: lane.laneCount,
      parentId: null,
      parentTitle: null,
      parentColor: null,
      isParent: kids.length > 0,
      childLaneIndex: 0,
      childLaneCount: 1,
      isPartialOverlap: partialOverlapIds.has(top.period.id),
    });

    if (kids.length > 0) {
      const kidLanes = computeSiblingLanes(kids);
      for (const kid of kids) {
        const kLane = kidLanes.get(kid.period.id) || { laneIndex: 0, laneCount: 1 };
        result.set(kid.period.id, {
          laneIndex: lane.laneIndex,
          laneCount: lane.laneCount,
          parentId: top.period.id,
          parentTitle: top.period.title,
          parentColor: top.period.color,
          isParent: false,
          childLaneIndex: kLane.laneIndex,
          childLaneCount: kLane.laneCount,
          isPartialOverlap: false,
        });
      }
    }
  }

  // Defensive fallback for any orphan edge case
  for (const item of items) {
    if (!result.has(item.period.id)) {
      result.set(item.period.id, {
        laneIndex: 0,
        laneCount: 1,
        parentId: null,
        parentTitle: null,
        parentColor: null,
        isParent: false,
        childLaneIndex: 0,
        childLaneCount: 1,
        isPartialOverlap: false,
      });
    }
  }

  return result;
}

export function findOverlappingPeriodIds(periodsForDay: TimetablePeriod[]): Set<string> {
  const overlapping = new Set<string>();
  const layout = assignTimelineOverlapLanes(periodsForDay);
  for (const [id, info] of layout.entries()) {
    if (info.isPartialOverlap) {
      overlapping.add(id);
    }
  }
  return overlapping;
}

export function doesEntryMatchPeriod(entry: TimeEntry, period: TimetablePeriod): boolean {
  if (!entry || entry.type === 'desk' || entry.type === 'day_boundary') return false;
  switch (period.category) {
    case 'study':
    case 'custom':
      return entry.type === 'study' || entry.type === 'content';
    case 'break':
      return entry.type === 'break';
    case 'sleep':
      return entry.type === 'sleep';
    case 'life':
      return entry.type === 'life';
    case 'habit': {
      if (entry.type !== 'habit' && entry.type !== 'music') return false;
      if (!period.linkedHabitId) return true;
      return (
        entry.habitId === period.linkedHabitId ||
        (period.linkedHabitId === 'music' && entry.type === 'music' && !entry.habitId)
      );
    }
    default:
      return false;
  }
}

/**
 * Pure read-only overlap calculation between a timetable period on `ymd`
 * and completed TimeEntry records assigned to `ymd`. Never mutates entries.
 */
export function computePeriodActualMinutes(
  period: TimetablePeriod,
  ymd: string,
  entries: TimeEntry[],
  habits: CustomHabit[] = []
): number {
  if (!isValidYmd(ymd) || !Array.isArray(entries) || entries.length === 0) return 0;

  const dayMidnight = parseLocalYmd(ymd);
  const startMins = parseHHMMToMinutes(period.startTime);
  const durMins = getPeriodDurationMinutes(period);
  const periodStartMs = dayMidnight.getTime() + startMins * 60000;
  const periodEndMs = periodStartMs + durMins * 60000;

  let totalMinutes = 0;

  for (const entry of entries) {
    if (!entry || getEntryAssignedDate(entry) !== ymd) continue;
    if (isNonTimedHabitEntry(entry, habits)) continue;
    if (!doesEntryMatchPeriod(entry, period)) continue;

    const entryStartMs = new Date(entry.startTime).getTime();
    if (!Number.isFinite(entryStartMs)) continue;

    let entryEndMs = entry.endTime ? new Date(entry.endTime).getTime() : NaN;
    if (!Number.isFinite(entryEndMs) || entryEndMs <= entryStartMs) {
      const fallbackMins =
        typeof entry.durationMinutes === 'number' && Number.isFinite(entry.durationMinutes)
          ? Math.max(0, entry.durationMinutes)
          : 0;
      if (fallbackMins <= 0) continue;
      entryEndMs = entryStartMs + fallbackMins * 60000;
    }

    const overlapMs = Math.max(
      0,
      Math.min(periodEndMs, entryEndMs) - Math.max(periodStartMs, entryStartMs)
    );
    if (overlapMs <= 0) continue;

    const wallMins = (entryEndMs - entryStartMs) / 60000;
    const effectiveMins =
      typeof entry.durationMinutes === 'number' && Number.isFinite(entry.durationMinutes) && entry.durationMinutes >= 0
        ? Math.min(wallMins, entry.durationMinutes)
        : wallMins;
    const ratio = wallMins > 0 ? effectiveMins / wallMins : 1;

    totalMinutes += (overlapMs / 60000) * ratio;
  }

  return Math.max(0, Math.round(totalMinutes));
}


