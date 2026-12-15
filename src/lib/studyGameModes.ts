import {
  BASE_BREAK_QUOTA_MINUTES,
  BASE_STUDY_TARGET_MINUTES,
  formatLocalYMD,
  isValidYmd,
  shiftYmd,
} from './sessionRollover';
import { ActiveSession } from '../types/tracker';

export type StudyGameModeId =
  | 'bank'
  | 'active_recall'
  | 'spaced_repetition'
  | 'pomodoro'
  | 'kaizen'
  | 'hansei';

export type PomodoroPresetId = 'classic' | 'study_sprint' | 'exam_routine';
export type PomodoroPhase = 'focus' | 'short_break' | 'long_break';

export interface RecallCheckEntry {
  id: string;
  date: string; // YYYY-MM-DD
  topic: string;
  elapsedMinutes: number;
  recallSummary: string;
  confidence: 'solid' | 'partial' | 'needs_review';
  notesHidden: boolean;
  createdAt: string;
}

export interface SpacedTopic {
  id: string;
  title: string;
  subject: string;
  intervalsDays: number[];
  intervalIndex: number;
  nextReviewDate: string; // YYYY-MM-DD
  sessionMinutes: number; // 20..40
  createdAt: string;
  lastReviewedDate?: string;
  completedReviews: number;
  snoozedCount: number;
  partialReviewDate?: string;
  partialReviewSeconds?: number;
}

export interface PomodoroProfileConfig {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  cyclesBeforeLongBreak: number;
}

export interface KaizenPendingIncrease {
  fromMinutes: number;
  toMinutes: number;
  qualifyingDate: string; // YYYY-MM-DD
}

export interface HanseiReflection {
  id: string;
  date: string; // YYYY-MM-DD
  sessionTopic?: string;
  learned: string;
  difficulty: string;
  nextTry: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudyGameModesState {
  version: 1;
  activeMode: StudyGameModeId;
  seenGuides: StudyGameModeId[];
  activeRecall: {
    focusMinutes: number; // 25..50
    breakMinutes: number; // 5..10
    customDailyTargetMinutes: number | null;
    hideNotesConfirmed: boolean;
    recentChecks: RecallCheckEntry[];
    partialFocusDate?: string;
    partialFocusSeconds?: number;
  };
  spacedRepetition: {
    defaultSessionMinutes: number; // 20..40
    defaultIntervalsDays: number[];
    customDailyTargetMinutes: number | null;
    topics: SpacedTopic[];
    quickPartialDate?: string;
    quickPartialSeconds?: number;
  };
  pomodoro: {
    preset: PomodoroPresetId;
    classic: PomodoroProfileConfig;
    studySprint: PomodoroProfileConfig;
    examRoutine: PomodoroProfileConfig;
    customDailyTargetMinutes: number | null;
    cycleDate: string; // YYYY-MM-DD
    completedCyclesToday: number;
    nextPhase: PomodoroPhase;
    partialFocusSeconds?: number;
  };
  kaizen: {
    dailyTargetMinutes: number; // user-chosen gradual target e.g. 30..480
    stepMinutes: number; // e.g. 5..45
    sessionMinutes: number; // 30..60
    breakMinutes: number; // 5..10
    isPacePaused: boolean;
    lastEvaluatedDate?: string;
    pendingIncrease: KaizenPendingIncrease | null;
    partialBlockDate?: string;
    partialBlockSeconds?: number;
  };
  hansei: {
    reflectionTimerMinutes: number; // 2..15 (default 5)
    customDailyTargetMinutes: number | null;
    promptEndOfSession: boolean;
    promptEndOfDay: boolean;
    entries: HanseiReflection[];
  };
}

export interface StudyModeMeta {
  id: StudyGameModeId;
  title: string;
  shortLabel: string;
  deskSectionHeading: string;
  tagline: string;
  description: string;
  howToPlay: {
    goal: string;
    sessionRules: string[];
    breakRules: string[];
    howProgressCounts: string;
    reminderNote: string;
    disclaimer?: string;
  };
}

export const ALL_STUDY_GAME_MODE_IDS: StudyGameModeId[] = [
  'bank',
  'active_recall',
  'spaced_repetition',
  'pomodoro',
  'kaizen',
  'hansei',
];

export const DEFAULT_POMODORO_CLASSIC: PomodoroProfileConfig = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 20,
  cyclesBeforeLongBreak: 4,
};

export const DEFAULT_POMODORO_STUDY_SPRINT: PomodoroProfileConfig = {
  focusMinutes: 45,
  shortBreakMinutes: 10,
  longBreakMinutes: 20,
  cyclesBeforeLongBreak: 3,
};

export const DEFAULT_POMODORO_EXAM_ROUTINE: PomodoroProfileConfig = {
  focusMinutes: 50,
  shortBreakMinutes: 10,
  longBreakMinutes: 25,
  cyclesBeforeLongBreak: 3,
};

export const STUDY_MODE_META: Record<StudyGameModeId, StudyModeMeta> = {
  bank: {
    id: 'bank',
    title: 'Bank Mode',
    shortLabel: 'Bank Mode',
    deskSectionHeading: 'Focus Quota (6h Target)',
    tagline: '6h study quota · 2h break bank · carry-forward',
    description:
      'Daily 6-hour Study Quota paired with your 2-hour Break Bank, weekend/day-off catch-up, and Vault reconciliation.',
    howToPlay: {
      goal: 'Complete 6 hours (plus any carried-forward debt) of deep focus each workday while keeping breaks inside your 2-hour Break Bank.',
      sessionRules: [
        'Choose a topic and start Study whenever you begin deep focus.',
        'Use Stop & Save to log actual elapsed minutes; use Discard only for accidental starts (0m).',
      ],
      breakRules: [
        'Use Break (bon) whenever you step away so break time deducts from your 2-hour daily Break Bank.',
        'Unused Break Bank resets fresh daily.',
      ],
      howProgressCounts:
        'Every saved focus minute deducts from today’s 6h + carried debt target. Any unmet weekday shortfall settles through Yesterday Check or Vault.',
      reminderNote:
        'Periodic focus check-ins and break return reminders respect your Reminders settings, quiet hours, and timezone.',
    },
  },
  active_recall: {
    id: 'active_recall',
    title: 'Active Recall Mode',
    shortLabel: 'Active Recall',
    deskSectionHeading: 'Active Recall Studio',
    tagline: 'Study -> hide notes -> self-test · 25–50m focus',
    description:
      'Focus for 25–50m, hide your notes, and check what you can recall cleanly without looking.',
    howToPlay: {
      goal: 'Strengthen long-term memory through deliberate retrieval practice instead of passive re-reading.',
      sessionRules: [
        'Pick a topic, run your chosen 25–50m study block, then flip "Hide Notes" before testing yourself.',
        'When finished, answer the self-check: "What can you explain without looking?"',
      ],
      breakRules: [
        'Take your configured 5–10m recovery break between recall blocks—no 2-hour break limit is enforced here.',
      ],
      howProgressCounts:
        'Only your completed study time and self-checks count toward your daily focus total (and any optional custom daily goal you set).',
      reminderNote:
        'Focus completion and break-end cues honor quiet hours, notification preferences, and can be dismissed or snoozed.',
      disclaimer:
        'Self-check reflection only: the app does not grade or automatically verify whether recall is accurate.',
    },
  },
  spaced_repetition: {
    id: 'spaced_repetition',
    title: 'Spaced Repetition Mode',
    shortLabel: 'Spaced Repetition',
    deskSectionHeading: 'Spaced Repetition Deck',
    tagline: '1, 3, 7+ day intervals · 20–40m subject reviews',
    description:
      'Add review topics with multi-day intervals, study due subjects in 20–40m sessions, or snooze and reschedule anytime.',
    howToPlay: {
      goal: 'Clear today’s due reviews by revisiting each topic right before it fades across 1, 3, 7+ day intervals.',
      sessionRules: [
        'Add topics you want to retain with review intervals like 1, 3, 7 days and 20–40m review sessions.',
        'Mark reviews Done to advance to the next interval, or Snooze / Reschedule across dates.',
      ],
      breakRules: [
        'Take light breathers between review subjects using the Review Breather timer—no 2-hour break bank cap.',
      ],
      howProgressCounts:
        'Your target is today’s due review queue (plus an optional custom daily study target if you configure one in Settings).',
      reminderNote:
        'Due-today review reminders are timezone-aware and obey quiet hours without duplicating.',
    },
  },
  pomodoro: {
    id: 'pomodoro',
    title: 'Pomodoro Mode',
    shortLabel: 'Pomodoro',
    deskSectionHeading: 'Pomodoro Rounds',
    tagline: 'Easy · Difficult · Super Hard pace presets',
    description:
      'Focus until the timer ends, take a short break, and unlock a longer recovery break after completing your rounds.',
    howToPlay: {
      goal: 'Stay consistent round by round—complete your chosen rounds cleanly to earn each long break.',
      sessionRules: [
        'Choose Classic (25/5×4), Study Sprint (45/10×3), or Exam Routine (50/10×3), or edit every timing freely.',
        'You can pause, resume, or stop anytime—nothing locks you to 25 minutes.',
      ],
      breakRules: [
        'Use your configured Short Break between rounds and Long Break after completing all rounds—no 2-hour Break Bank applies here.',
      ],
      howProgressCounts:
        'Only completed focus rounds advance your round counter; stopping early logs elapsed study time without counting a full round.',
      reminderNote:
        'Interval end and break return alerts respect OS notification settings, quiet hours, and snooze controls.',
    },
  },
  kaizen: {
    id: 'kaizen',
    title: 'Kaizen Mode',
    shortLabel: 'Kaizen',
    deskSectionHeading: 'Kaizen Daily Milestone',
    tagline: 'Small daily milestone + step-up confirmation',
    description:
      'Set a realistic small daily target and grow it gradually—Kaizen always asks your permission before stepping up.',
    howToPlay: {
      goal: 'Hit your approachable daily milestone with 30–60m focus sessions and step up gently only when you confirm.',
      sessionRules: [
        'Set your own daily minute goal and study in 30–60m focus blocks.',
        'When you hit your milestone, Kaizen prompts you to confirm, keep, or pause the next step-up.',
      ],
      breakRules: [
        'Pair sessions with 5–10m Kaizen recovery breaks—no 2-hour Break Bank cap applies here.',
      ],
      howProgressCounts:
        'Your progress measures directly against your Kaizen daily milestone with zero forced 6-hour quota or debt carry-forward.',
      reminderNote:
        'Block reminders respect quiet hours, timezone settings, and never force silent target jumps.',
    },
  },
  hansei: {
    id: 'hansei',
    title: 'Hansei Reflection Mode',
    shortLabel: 'Hansei Reflection',
    deskSectionHeading: 'Hansei Reflection',
    tagline: 'Private 5m study reflection · editable log',
    description:
      'Study at your own pace and close with a private, editable 5-minute reflection on what you learned and what to try next.',
    howToPlay: {
      goal: 'Build deliberate awareness after study sessions or at day’s end with calm, private reflection.',
      sessionRules: [
        'Focus freely on any topic, then run the optional 5-minute reflection timer when wrapping up.',
        'Record three editable prompts: What did I learn? What difficulty did I notice? What will I try next?',
      ],
      breakRules: [
        'Use unpressured pauses whenever you need to reset—no 2-hour Break Bank limits apply.',
      ],
      howProgressCounts:
        'Logs your study focus time alongside private reflections (plus any optional custom daily study target you enable).',
      reminderNote:
        'Optional reflection reminders send generic prompts only—your private reflection notes stay solely on your device.',
    },
  },
};

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  return Math.max(min, Math.min(max, Math.round(raw)));
}

function clampOptionalTarget(raw: unknown): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) return null;
  return Math.max(15, Math.min(720, Math.round(raw)));
}

function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001F\u007F]+/g, ' ').trim().slice(0, maxLen);
}

export function isValidStudyGameModeId(val: unknown): val is StudyGameModeId {
  return (
    val === 'bank' ||
    val === 'active_recall' ||
    val === 'spaced_repetition' ||
    val === 'pomodoro' ||
    val === 'kaizen' ||
    val === 'hansei'
  );
}

export function parseIntervalsInput(raw: string, fallback: number[] = [1, 3, 7, 14]): number[] {
  const nums = raw
    .split(/[\s,;]+/)
    .map((part) => parseInt(part.trim(), 10))
    .filter((n) => Number.isFinite(n) && n >= 1 && n <= 365);
  const unique = Array.from(new Set(nums)).sort((a, b) => a - b);
  return unique.length > 0 ? unique : [...fallback];
}

export function createDefaultStudyGameModesState(todayYmd = formatLocalYMD(new Date())): StudyGameModesState {
  return {
    version: 1,
    activeMode: 'bank',
    seenGuides: ['bank'],
    activeRecall: {
      focusMinutes: 30,
      breakMinutes: 5,
      customDailyTargetMinutes: null,
      hideNotesConfirmed: false,
      recentChecks: [],
      partialFocusDate: undefined,
      partialFocusSeconds: 0,
    },
    spacedRepetition: {
      defaultSessionMinutes: 25,
      defaultIntervalsDays: [1, 3, 7, 14],
      customDailyTargetMinutes: null,
      topics: [],
      quickPartialDate: undefined,
      quickPartialSeconds: 0,
    },
    pomodoro: {
      preset: 'classic',
      classic: { ...DEFAULT_POMODORO_CLASSIC },
      studySprint: { ...DEFAULT_POMODORO_STUDY_SPRINT },
      examRoutine: { ...DEFAULT_POMODORO_EXAM_ROUTINE },
      customDailyTargetMinutes: null,
      cycleDate: isValidYmd(todayYmd) ? todayYmd : formatLocalYMD(new Date()),
      completedCyclesToday: 0,
      nextPhase: 'focus',
      partialFocusSeconds: 0,
    },
    kaizen: {
      dailyTargetMinutes: 45,
      stepMinutes: 10,
      sessionMinutes: 35,
      breakMinutes: 5,
      isPacePaused: false,
      lastEvaluatedDate: undefined,
      pendingIncrease: null,
      partialBlockDate: undefined,
      partialBlockSeconds: 0,
    },
    hansei: {
      reflectionTimerMinutes: 5,
      customDailyTargetMinutes: null,
      promptEndOfSession: true,
      promptEndOfDay: true,
      entries: [],
    },
  };
}

export function sanitizePomodoroProfile(
  raw: unknown,
  fallback: PomodoroProfileConfig
): PomodoroProfileConfig {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const obj = raw as Record<string, unknown>;
  return {
    focusMinutes: clampInt(obj.focusMinutes, 5, 180, fallback.focusMinutes),
    shortBreakMinutes: clampInt(obj.shortBreakMinutes, 1, 45, fallback.shortBreakMinutes),
    longBreakMinutes: clampInt(obj.longBreakMinutes, 10, 60, fallback.longBreakMinutes),
    cyclesBeforeLongBreak: clampInt(obj.cyclesBeforeLongBreak, 1, 8, fallback.cyclesBeforeLongBreak),
  };
}

export function sanitizeStudyGameModesState(
  raw: unknown,
  fallbackTodayYmd = formatLocalYMD(new Date())
): StudyGameModesState {
  const base = createDefaultStudyGameModesState(fallbackTodayYmd);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return base;
  }
  const obj = raw as Record<string, unknown>;

  const activeMode: StudyGameModeId = isValidStudyGameModeId(obj.activeMode)
    ? obj.activeMode
    : 'bank';

  const seenSet = new Set<StudyGameModeId>(['bank']);
  if (Array.isArray(obj.seenGuides)) {
    for (const id of obj.seenGuides) {
      if (isValidStudyGameModeId(id)) seenSet.add(id);
    }
  }

  // Active Recall
  const arRaw = (obj.activeRecall && typeof obj.activeRecall === 'object' ? obj.activeRecall : {}) as Record<
    string,
    unknown
  >;
  const recentChecks: RecallCheckEntry[] = Array.isArray(arRaw.recentChecks)
    ? arRaw.recentChecks
        .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
        .slice(0, 40)
        .map((item) => ({
          id: cleanText(item.id, 64) || `rc_${Date.now()}`,
          date: isValidYmd(item.date) ? item.date : fallbackTodayYmd,
          topic: cleanText(item.topic, 80) || 'General Study',
          elapsedMinutes: clampInt(item.elapsedMinutes, 1, 960, 25),
          recallSummary: cleanText(item.recallSummary, 800),
          confidence:
            item.confidence === 'solid' ||
            item.confidence === 'partial' ||
            item.confidence === 'needs_review'
              ? item.confidence
              : 'partial',
          notesHidden: Boolean(item.notesHidden),
          createdAt: cleanText(item.createdAt, 40) || new Date().toISOString(),
        }))
    : [];

  // Spaced Repetition
  const srRaw = (
    obj.spacedRepetition && typeof obj.spacedRepetition === 'object' ? obj.spacedRepetition : {}
  ) as Record<string, unknown>;
  const defaultIntervalsDays = Array.isArray(srRaw.defaultIntervalsDays)
    ? parseIntervalsInput(srRaw.defaultIntervalsDays.join(','))
    : [1, 3, 7, 14];
  const topics: SpacedTopic[] = Array.isArray(srRaw.topics)
    ? srRaw.topics
        .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
        .slice(0, 120)
        .map((item, idx) => {
          const intervals = Array.isArray(item.intervalsDays)
            ? parseIntervalsInput(item.intervalsDays.join(','), defaultIntervalsDays)
            : [...defaultIntervalsDays];
          const maxIdx = Math.max(0, intervals.length - 1);
          return {
            id: cleanText(item.id, 64) || `sr_${idx}_${Date.now()}`,
            title: cleanText(item.title, 80) || 'Review Topic',
            subject: cleanText(item.subject, 50) || 'General',
            intervalsDays: intervals,
            intervalIndex: clampInt(item.intervalIndex, 0, maxIdx, 0),
            nextReviewDate: isValidYmd(item.nextReviewDate) ? item.nextReviewDate : fallbackTodayYmd,
            sessionMinutes: clampInt(item.sessionMinutes, 10, 90, 25),
            createdAt: cleanText(item.createdAt, 40) || new Date().toISOString(),
            ...(isValidYmd(item.lastReviewedDate) ? { lastReviewedDate: item.lastReviewedDate } : {}),
            completedReviews: clampInt(item.completedReviews, 0, 5000, 0),
            snoozedCount: clampInt(item.snoozedCount, 0, 5000, 0),
            ...(isValidYmd(item.partialReviewDate) ? { partialReviewDate: item.partialReviewDate } : {}),
            partialReviewSeconds: clampInt(item.partialReviewSeconds, 0, 7200, 0),
          };
        })
    : [];

  // Pomodoro
  const pomRaw = (obj.pomodoro && typeof obj.pomodoro === 'object' ? obj.pomodoro : {}) as Record<
    string,
    unknown
  >;
  const preset: PomodoroPresetId =
    pomRaw.preset === 'exam_routine'
      ? 'exam_routine'
      : pomRaw.preset === 'study_sprint'
      ? 'study_sprint'
      : 'classic';
  const nextPhase: PomodoroPhase =
    pomRaw.nextPhase === 'short_break' || pomRaw.nextPhase === 'long_break'
      ? pomRaw.nextPhase
      : 'focus';
  const cycleDate = isValidYmd(pomRaw.cycleDate) ? pomRaw.cycleDate : fallbackTodayYmd;

  // Kaizen
  const kzRaw = (obj.kaizen && typeof obj.kaizen === 'object' ? obj.kaizen : {}) as Record<
    string,
    unknown
  >;
  const dailyTargetMinutes = clampInt(kzRaw.dailyTargetMinutes, 15, 720, 45);
  const stepMinutes = clampInt(kzRaw.stepMinutes, 5, 45, 10);
  let pendingIncrease: KaizenPendingIncrease | null = null;
  if (kzRaw.pendingIncrease && typeof kzRaw.pendingIncrease === 'object') {
    const pi = kzRaw.pendingIncrease as Record<string, unknown>;
    const fromM = clampInt(pi.fromMinutes, 15, 720, dailyTargetMinutes);
    const toM = clampInt(
      pi.toMinutes,
      fromM + 1,
      720,
      Math.min(720, fromM + stepMinutes)
    );
    if (toM > fromM && isValidYmd(pi.qualifyingDate)) {
      pendingIncrease = {
        fromMinutes: fromM,
        toMinutes: toM,
        qualifyingDate: pi.qualifyingDate,
      };
    }
  }

  // Hansei
  const hsRaw = (obj.hansei && typeof obj.hansei === 'object' ? obj.hansei : {}) as Record<
    string,
    unknown
  >;
  const hanseiEntries: HanseiReflection[] = Array.isArray(hsRaw.entries)
    ? hsRaw.entries
        .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
        .slice(0, 150)
        .map((item, idx) => ({
          id: cleanText(item.id, 64) || `hansei_${idx}_${Date.now()}`,
          date: isValidYmd(item.date) ? item.date : fallbackTodayYmd,
          ...(typeof item.sessionTopic === 'string' && item.sessionTopic.trim()
            ? { sessionTopic: cleanText(item.sessionTopic, 80) }
            : {}),
          learned: cleanText(item.learned, 1200),
          difficulty: cleanText(item.difficulty, 1200),
          nextTry: cleanText(item.nextTry, 1200),
          createdAt: cleanText(item.createdAt, 40) || new Date().toISOString(),
          updatedAt: cleanText(item.updatedAt, 40) || new Date().toISOString(),
        }))
    : [];

  return {
    version: 1,
    activeMode,
    seenGuides: Array.from(seenSet),
    activeRecall: {
      focusMinutes: clampInt(arRaw.focusMinutes, 25, 50, 30),
      breakMinutes: clampInt(arRaw.breakMinutes, 5, 10, 5),
      customDailyTargetMinutes: clampOptionalTarget(arRaw.customDailyTargetMinutes),
      hideNotesConfirmed: Boolean(arRaw.hideNotesConfirmed),
      recentChecks,
      ...(isValidYmd(arRaw.partialFocusDate) ? { partialFocusDate: arRaw.partialFocusDate } : {}),
      partialFocusSeconds: clampInt(arRaw.partialFocusSeconds, 0, 10800, 0),
    },
    spacedRepetition: {
      defaultSessionMinutes: clampInt(srRaw.defaultSessionMinutes, 20, 40, 25),
      defaultIntervalsDays,
      customDailyTargetMinutes: clampOptionalTarget(srRaw.customDailyTargetMinutes),
      topics,
      ...(isValidYmd(srRaw.quickPartialDate) ? { quickPartialDate: srRaw.quickPartialDate } : {}),
      quickPartialSeconds: clampInt(srRaw.quickPartialSeconds, 0, 10800, 0),
    },
    pomodoro: {
      preset,
      classic: sanitizePomodoroProfile(pomRaw.classic, DEFAULT_POMODORO_CLASSIC),
      studySprint: sanitizePomodoroProfile(pomRaw.studySprint, DEFAULT_POMODORO_STUDY_SPRINT),
      examRoutine: sanitizePomodoroProfile(pomRaw.examRoutine, DEFAULT_POMODORO_EXAM_ROUTINE),
      customDailyTargetMinutes: clampOptionalTarget(pomRaw.customDailyTargetMinutes),
      cycleDate,
      completedCyclesToday: clampInt(pomRaw.completedCyclesToday, 0, 200, 0),
      nextPhase,
      partialFocusSeconds: clampInt(pomRaw.partialFocusSeconds, 0, 10800, 0),
    },
    kaizen: {
      dailyTargetMinutes,
      stepMinutes,
      sessionMinutes: clampInt(kzRaw.sessionMinutes, 30, 60, 35),
      breakMinutes: clampInt(kzRaw.breakMinutes, 5, 10, 5),
      isPacePaused: Boolean(kzRaw.isPacePaused),
      ...(isValidYmd(kzRaw.lastEvaluatedDate)
        ? { lastEvaluatedDate: kzRaw.lastEvaluatedDate }
        : {}),
      pendingIncrease,
      ...(isValidYmd(kzRaw.partialBlockDate) ? { partialBlockDate: kzRaw.partialBlockDate } : {}),
      partialBlockSeconds: clampInt(kzRaw.partialBlockSeconds, 0, 10800, 0),
    },
    hansei: {
      reflectionTimerMinutes: clampInt(hsRaw.reflectionTimerMinutes, 2, 15, 5),
      customDailyTargetMinutes: clampOptionalTarget(hsRaw.customDailyTargetMinutes),
      promptEndOfSession:
        typeof hsRaw.promptEndOfSession === 'boolean' ? hsRaw.promptEndOfSession : true,
      promptEndOfDay: typeof hsRaw.promptEndOfDay === 'boolean' ? hsRaw.promptEndOfDay : true,
      entries: hanseiEntries,
    },
  };
}

export function getCustomDailyTargetMinutes(state: StudyGameModesState): number | null {
  switch (state.activeMode) {
    case 'active_recall':
      return state.activeRecall.customDailyTargetMinutes;
    case 'spaced_repetition':
      return state.spacedRepetition.customDailyTargetMinutes;
    case 'pomodoro':
      return state.pomodoro.customDailyTargetMinutes;
    case 'kaizen':
      return state.kaizen.dailyTargetMinutes;
    case 'hansei':
      return state.hansei.customDailyTargetMinutes;
    case 'bank':
    default:
      return BASE_STUDY_TARGET_MINUTES;
  }
}

export function getActiveModeDisplayMeta(state: StudyGameModesState): {
  modeId: StudyGameModeId;
  title: string;
  shortLabel: string;
  deskSectionHeading: string;
  breakSectionHeading: string;
  subtitle: string;
  isDefaultBank: boolean;
} {
  const meta = STUDY_MODE_META[state.activeMode] || STUDY_MODE_META.bank;
  if (state.activeMode === 'pomodoro') {
    const profile = resolveActivePomodoroProfile(state.pomodoro);
    const title =
      profile.preset === 'exam_routine'
        ? 'Pomodoro · Exam Routine'
        : profile.preset === 'study_sprint'
        ? 'Pomodoro · Study Sprint'
        : 'Pomodoro · Classic';
    return {
      modeId: 'pomodoro',
      title,
      shortLabel: profile.label,
      deskSectionHeading: title,
      breakSectionHeading: 'Cycle Breaks',
      subtitle: `${profile.focusMinutes}m study · ${profile.shortBreakMinutes}m break × ${profile.cyclesBeforeLongBreak} -> ${profile.longBreakMinutes}m long break`,
      isDefaultBank: false,
    };
  }
  const breakHeadingMap: Record<StudyGameModeId, string> = {
    bank: 'Break Bank & Alerts',
    active_recall: 'Recovery Break',
    spaced_repetition: 'Review Breather',
    pomodoro: 'Cycle Breaks',
    kaizen: 'Kaizen Break',
    hansei: 'Mindful Pause',
  };
  return {
    modeId: meta.id,
    title: meta.id === 'bank' ? 'Bank Mode' : meta.title,
    shortLabel: meta.shortLabel,
    deskSectionHeading: meta.deskSectionHeading,
    breakSectionHeading: breakHeadingMap[meta.id] || 'Break Timer',
    subtitle: meta.tagline,
    isDefaultBank: meta.id === 'bank',
  };
}

export interface ModeBreakRuleInfo {
  appliesTwoHourCap: boolean;
  cardTitle: string;
  subtitle: string;
  primaryMinutes: number;
  secondaryMinutes?: number;
  primaryLabel: string;
  secondaryLabel?: string;
}

export function getModeBreakRuleInfo(state: StudyGameModesState): ModeBreakRuleInfo {
  switch (state.activeMode) {
    case 'bank':
      return {
        appliesTwoHourCap: true,
        cardTitle: '2-Hour Break Bank',
        subtitle: 'Resets 2h daily (no carry-forward)',
        primaryMinutes: 15,
        primaryLabel: 'Break (bon)',
      };
    case 'active_recall':
      return {
        appliesTwoHourCap: false,
        cardTitle: 'Recovery Break',
        subtitle: `${state.activeRecall.breakMinutes}m recovery break between recall blocks`,
        primaryMinutes: state.activeRecall.breakMinutes,
        primaryLabel: `Start ${state.activeRecall.breakMinutes}m Break`,
      };
    case 'spaced_repetition':
      return {
        appliesTwoHourCap: false,
        cardTitle: 'Review Breather',
        subtitle: 'Short open break between review topics',
        primaryMinutes: 5,
        secondaryMinutes: 10,
        primaryLabel: 'Start 5m Breather',
        secondaryLabel: '10m Reset',
      };
    case 'pomodoro': {
      const profile = resolveActivePomodoroProfile(state.pomodoro);
      const isLongDue = state.pomodoro.nextPhase === 'long_break';
      return {
        appliesTwoHourCap: false,
        cardTitle: 'Cycle Breaks',
        subtitle: `${profile.shortBreakMinutes}m short break · ${profile.longBreakMinutes}m after ${profile.cyclesBeforeLongBreak} rounds`,
        primaryMinutes: isLongDue ? profile.longBreakMinutes : profile.shortBreakMinutes,
        secondaryMinutes: isLongDue ? profile.shortBreakMinutes : profile.longBreakMinutes,
        primaryLabel: isLongDue
          ? `Long Break (${profile.longBreakMinutes}m)`
          : `Short Break (${profile.shortBreakMinutes}m)`,
        secondaryLabel: isLongDue
          ? `Short (${profile.shortBreakMinutes}m)`
          : `Long (${profile.longBreakMinutes}m)`,
      };
    }
    case 'kaizen':
      return {
        appliesTwoHourCap: false,
        cardTitle: 'Kaizen Break',
        subtitle: `${state.kaizen.breakMinutes}m recovery pause between gradual blocks`,
        primaryMinutes: state.kaizen.breakMinutes,
        primaryLabel: `Start ${state.kaizen.breakMinutes}m Break`,
      };
    case 'hansei':
      return {
        appliesTwoHourCap: false,
        cardTitle: 'Mindful Pause',
        subtitle: 'Unpressured pause before or after reflecting',
        primaryMinutes: 5,
        secondaryMinutes: 10,
        primaryLabel: 'Start 5m Pause',
        secondaryLabel: '10m Pause',
      };
  }
}

export function getDateNavigatorGoalLabel(
  state: StudyGameModesState,
  isWeekend: boolean,
  todayYmd = formatLocalYMD(new Date())
): string {
  const custom = getCustomDailyTargetMinutes(state);
  const formatCompactGoal = (mins: number) => {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h > 0 && m > 0) return `${h}h ${m}m goal`;
    if (h > 0) return `${h}h daily goal`;
    return `${m}m daily goal`;
  };

  switch (state.activeMode) {
    case 'bank':
      return isWeekend ? 'Weekend rest' : '6h daily goal';
    case 'active_recall':
      return custom ? formatCompactGoal(custom) : `Active Recall · ${state.activeRecall.focusMinutes}m blocks`;
    case 'spaced_repetition': {
      if (custom) return formatCompactGoal(custom);
      const dueCount = getSpacedTopicBuckets(state.spacedRepetition.topics, todayYmd).dueToday.length;
      return dueCount > 0 ? `Spaced Review · ${dueCount} due` : 'Spaced Repetition';
    }
    case 'pomodoro': {
      if (custom) return formatCompactGoal(custom);
      const p = resolveActivePomodoroProfile(state.pomodoro);
      return `${p.label} · ${p.cyclesBeforeLongBreak} rounds`;
    }
    case 'kaizen':
      return `Kaizen · ${state.kaizen.dailyTargetMinutes}m goal`;
    case 'hansei':
      return custom ? formatCompactGoal(custom) : `Hansei · ${state.hansei.reflectionTimerMinutes}m reflect`;
  }
}

export function markModeGuideSeen(
  state: StudyGameModesState,
  modeId: StudyGameModeId
): StudyGameModesState {
  if (state.seenGuides.includes(modeId)) return state;
  return {
    ...state,
    seenGuides: [...state.seenGuides, modeId],
  };
}

export function selectStudyGameMode(
  state: StudyGameModesState,
  modeId: StudyGameModeId
): { nextState: StudyGameModesState; shouldShowGuide: boolean } {
  const shouldShowGuide = modeId !== 'bank' && !state.seenGuides.includes(modeId);
  return {
    nextState: {
      ...state,
      activeMode: modeId,
    },
    shouldShowGuide,
  };
}

// --- Active Recall Helpers ---

export function recordActiveRecallCheck(
  state: StudyGameModesState,
  input: {
    date: string;
    topic: string;
    elapsedMinutes: number;
    recallSummary: string;
    confidence: 'solid' | 'partial' | 'needs_review';
    notesHidden: boolean;
  },
  now = new Date()
): StudyGameModesState {
  const entry: RecallCheckEntry = {
    id: `rc_${now.getTime()}_${Math.random().toString(36).slice(2, 6)}`,
    date: isValidYmd(input.date) ? input.date : formatLocalYMD(now),
    topic: cleanText(input.topic, 80) || 'General Study',
    elapsedMinutes: Math.max(1, Math.round(input.elapsedMinutes)),
    recallSummary: cleanText(input.recallSummary, 800),
    confidence: input.confidence,
    notesHidden: input.notesHidden,
    createdAt: now.toISOString(),
  };
  return {
    ...state,
    activeRecall: {
      ...state.activeRecall,
      recentChecks: [entry, ...state.activeRecall.recentChecks].slice(0, 40),
    },
  };
}

// --- Spaced Repetition Helpers ---

export function addSpacedTopic(
  state: StudyGameModesState,
  input: {
    title: string;
    subject?: string;
    sessionMinutes?: number;
    intervalsDays?: number[];
    todayYmd?: string;
  },
  now = new Date()
): StudyGameModesState {
  const today = input.todayYmd && isValidYmd(input.todayYmd) ? input.todayYmd : formatLocalYMD(now);
  const intervals =
    input.intervalsDays && input.intervalsDays.length > 0
      ? parseIntervalsInput(input.intervalsDays.join(','))
      : [...state.spacedRepetition.defaultIntervalsDays];
  const sessionMinutes = clampInt(
    input.sessionMinutes,
    20,
    40,
    state.spacedRepetition.defaultSessionMinutes
  );

  const topic: SpacedTopic = {
    id: `sr_${now.getTime()}_${Math.random().toString(36).slice(2, 6)}`,
    title: cleanText(input.title, 80) || 'Untitled Topic',
    subject: cleanText(input.subject, 50) || 'General',
    intervalsDays: intervals,
    intervalIndex: 0,
    nextReviewDate: today,
    sessionMinutes,
    createdAt: now.toISOString(),
    completedReviews: 0,
    snoozedCount: 0,
  };

  return {
    ...state,
    spacedRepetition: {
      ...state.spacedRepetition,
      topics: [topic, ...state.spacedRepetition.topics],
    },
  };
}

export function completeSpacedReview(
  state: StudyGameModesState,
  topicId: string,
  todayYmd = formatLocalYMD(new Date())
): StudyGameModesState {
  const safeToday = isValidYmd(todayYmd) ? todayYmd : formatLocalYMD(new Date());
  return {
    ...state,
    spacedRepetition: {
      ...state.spacedRepetition,
      topics: state.spacedRepetition.topics.map((t) => {
        if (t.id !== topicId) return t;
        const intervals = t.intervalsDays.length > 0 ? t.intervalsDays : [1, 3, 7, 14];
        const nextIdx =
          t.completedReviews === 0 && t.intervalIndex === 0
            ? 0
            : Math.min(intervals.length - 1, t.intervalIndex + 1);
        const daysToAdd = intervals[nextIdx] ?? intervals[intervals.length - 1] ?? 1;
        return {
          ...t,
          intervalIndex: nextIdx,
          lastReviewedDate: safeToday,
          nextReviewDate: shiftYmd(safeToday, daysToAdd),
          completedReviews: t.completedReviews + 1,
        };
      }),
    },
  };
}

export function snoozeSpacedTopic(
  state: StudyGameModesState,
  topicId: string,
  snoozeDays = 1,
  todayYmd = formatLocalYMD(new Date())
): StudyGameModesState {
  const safeDays = clampInt(snoozeDays, 1, 30, 1);
  const safeToday = isValidYmd(todayYmd) ? todayYmd : formatLocalYMD(new Date());
  return {
    ...state,
    spacedRepetition: {
      ...state.spacedRepetition,
      topics: state.spacedRepetition.topics.map((t) => {
        if (t.id !== topicId) return t;
        const anchor = t.nextReviewDate > safeToday ? t.nextReviewDate : safeToday;
        return {
          ...t,
          nextReviewDate: shiftYmd(anchor, safeDays),
          snoozedCount: t.snoozedCount + 1,
        };
      }),
    },
  };
}

export function rescheduleSpacedTopic(
  state: StudyGameModesState,
  topicId: string,
  nextDateYmd: string
): StudyGameModesState {
  if (!isValidYmd(nextDateYmd)) return state;
  return {
    ...state,
    spacedRepetition: {
      ...state.spacedRepetition,
      topics: state.spacedRepetition.topics.map((t) =>
        t.id === topicId ? { ...t, nextReviewDate: nextDateYmd } : t
      ),
    },
  };
}

export function removeSpacedTopic(
  state: StudyGameModesState,
  topicId: string
): StudyGameModesState {
  return {
    ...state,
    spacedRepetition: {
      ...state.spacedRepetition,
      topics: state.spacedRepetition.topics.filter((t) => t.id !== topicId),
    },
  };
}

export function getSpacedTopicBuckets(
  topics: SpacedTopic[],
  todayYmd = formatLocalYMD(new Date())
): { dueToday: SpacedTopic[]; upcoming: SpacedTopic[] } {
  const dueToday: SpacedTopic[] = [];
  const upcoming: SpacedTopic[] = [];
  for (const t of topics) {
    if (t.nextReviewDate <= todayYmd) {
      dueToday.push(t);
    } else {
      upcoming.push(t);
    }
  }
  dueToday.sort((a, b) => a.nextReviewDate.localeCompare(b.nextReviewDate));
  upcoming.sort((a, b) => a.nextReviewDate.localeCompare(b.nextReviewDate));
  return { dueToday, upcoming };
}

// --- Pomodoro + Study Sprint + Exam Routine Helpers ---

export function resolveActivePomodoroProfile(
  pomodoro: StudyGameModesState['pomodoro']
): PomodoroProfileConfig & { preset: PomodoroPresetId; label: string; difficultyLabel: string } {
  if (pomodoro.preset === 'exam_routine') {
    return {
      ...pomodoro.examRoutine,
      preset: 'exam_routine',
      label: 'Exam Routine',
      difficultyLabel: 'Super Hard',
    };
  }
  if (pomodoro.preset === 'study_sprint') {
    return {
      ...pomodoro.studySprint,
      preset: 'study_sprint',
      label: 'Study Sprint',
      difficultyLabel: 'Difficult',
    };
  }
  return {
    ...pomodoro.classic,
    preset: 'classic',
    label: 'Classic Pomodoro',
    difficultyLabel: 'Easy',
  };
}

export interface BlockRemainderStatus {
  targetSeconds: number;
  savedPartialSeconds: number;
  hasPartial: boolean;
  remainingSeconds: number;
  liveElapsedSeconds: number;
  liveRemainingSeconds: number;
  progressRatio: number;
}

export function computeBlockRemainder(
  targetMinutes: number,
  partialSeconds = 0,
  liveActiveSeconds = 0
): BlockRemainderStatus {
  const safeTargetMinutes = Math.max(1, Math.round(targetMinutes));
  const targetSeconds = safeTargetMinutes * 60;
  const rawPartial = Math.max(0, Math.round(partialSeconds));
  const hasPartial = rawPartial > 0 && rawPartial < targetSeconds;
  const savedPartialSeconds = hasPartial ? rawPartial : 0;
  const remainingSeconds = hasPartial ? targetSeconds - savedPartialSeconds : targetSeconds;
  const liveActive = Math.max(0, Math.round(liveActiveSeconds));
  const liveElapsedSeconds = Math.min(targetSeconds, savedPartialSeconds + liveActive);
  const liveRemainingSeconds = Math.max(0, targetSeconds - (savedPartialSeconds + liveActive));
  const progressRatio = Math.max(0, Math.min(1, liveElapsedSeconds / targetSeconds));

  return {
    targetSeconds,
    savedPartialSeconds,
    hasPartial,
    remainingSeconds,
    liveElapsedSeconds,
    liveRemainingSeconds,
    progressRatio,
  };
}

export function formatRemainingFocusLabel(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  if (safe < 60) return `${safe}s`;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (secs === 0) return `${mins}m`;
  if (mins >= 10) return `${Math.ceil(safe / 60)}m`;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export function syncPomodoroCycleDate(
  state: StudyGameModesState,
  todayYmd = formatLocalYMD(new Date())
): StudyGameModesState {
  if (!isValidYmd(todayYmd) || state.pomodoro.cycleDate === todayYmd) {
    return state;
  }
  return {
    ...state,
    pomodoro: {
      ...state.pomodoro,
      cycleDate: todayYmd,
      completedCyclesToday: 0,
      nextPhase: 'focus',
      partialFocusSeconds: 0,
    },
  };
}

export function recordCompletedPomodoroPhase(
  state: StudyGameModesState,
  phase: PomodoroPhase,
  todayYmd = formatLocalYMD(new Date()),
  completedFullBlock = true,
  elapsedSeconds = 0,
  targetBlockSeconds?: number
): StudyGameModesState {
  const synced = syncPomodoroCycleDate(state, todayYmd);
  const profile = resolveActivePomodoroProfile(synced.pomodoro);
  const threshold = Math.max(1, profile.cyclesBeforeLongBreak);

  if (phase === 'focus') {
    const safeElapsed = Math.max(0, Math.round(elapsedSeconds));
    const fullTargetSecs =
      targetBlockSeconds && targetBlockSeconds > 0 ? targetBlockSeconds : profile.focusMinutes * 60;
    const accumulated = Math.max(0, synced.pomodoro.partialFocusSeconds || 0) + safeElapsed;

    const didCompleteRound =
      completedFullBlock || (safeElapsed > 0 && accumulated >= fullTargetSecs);

    if (!didCompleteRound) {
      if (safeElapsed <= 0) return synced;
      return {
        ...synced,
        pomodoro: {
          ...synced.pomodoro,
          partialFocusSeconds: accumulated,
          nextPhase: 'focus',
        },
      };
    }

    const nextCompleted = synced.pomodoro.completedCyclesToday + 1;
    const isLongBreakDue = nextCompleted % threshold === 0;
    return {
      ...synced,
      pomodoro: {
        ...synced.pomodoro,
        completedCyclesToday: nextCompleted,
        nextPhase: isLongBreakDue ? 'long_break' : 'short_break',
        partialFocusSeconds: 0,
      },
    };
  }

  return {
    ...synced,
    pomodoro: {
      ...synced.pomodoro,
      nextPhase: 'focus',
    },
  };
}

export function recordStudyBlockStop(
  state: StudyGameModesState,
  input: {
    mode: StudyGameModeId;
    phase: 'focus' | 'short_break' | 'long_break' | 'reflection';
    sessionDate: string;
    elapsedSeconds: number;
    plannedDurationSeconds?: number;
    fullBlockTargetMinutes?: number;
    reviewTopicId?: string;
  }
): StudyGameModesState {
  const safeDate = isValidYmd(input.sessionDate)
    ? input.sessionDate
    : formatLocalYMD(new Date());
  const safeElapsed = Math.max(0, Math.round(input.elapsedSeconds));

  if (input.mode === 'pomodoro') {
    if (input.phase === 'short_break' || input.phase === 'long_break') {
      return recordCompletedPomodoroPhase(state, input.phase, safeDate, true);
    }
    const profile = resolveActivePomodoroProfile(state.pomodoro);
    const fullTargetMinutes = input.fullBlockTargetMinutes || profile.focusMinutes;
    const fullTargetSecs = fullTargetMinutes * 60;
    const plannedSecs =
      input.plannedDurationSeconds && input.plannedDurationSeconds > 0
        ? input.plannedDurationSeconds
        : fullTargetSecs;
    const completedThisRun = safeElapsed >= plannedSecs;
    return recordCompletedPomodoroPhase(
      state,
      'focus',
      safeDate,
      completedThisRun,
      safeElapsed,
      fullTargetSecs
    );
  }

  if (input.phase !== 'focus') return state;

  if (input.mode === 'active_recall') {
    const basePartial =
      state.activeRecall.partialFocusDate === safeDate
        ? Math.max(0, state.activeRecall.partialFocusSeconds || 0)
        : 0;
    const fullTargetSecs = (input.fullBlockTargetMinutes || state.activeRecall.focusMinutes) * 60;
    const plannedSecs =
      input.plannedDurationSeconds && input.plannedDurationSeconds > 0
        ? input.plannedDurationSeconds
        : fullTargetSecs;
    const accumulated = basePartial + safeElapsed;
    const completed = safeElapsed >= plannedSecs || accumulated >= fullTargetSecs;
    return {
      ...state,
      activeRecall: {
        ...state.activeRecall,
        partialFocusDate: safeDate,
        partialFocusSeconds: completed ? 0 : accumulated,
      },
    };
  }

  if (input.mode === 'spaced_repetition') {
    if (input.reviewTopicId) {
      const targetTopic = state.spacedRepetition.topics.find((t) => t.id === input.reviewTopicId);
      if (!targetTopic) return state;
      const basePartial =
        targetTopic.partialReviewDate === safeDate
          ? Math.max(0, targetTopic.partialReviewSeconds || 0)
          : 0;
      const fullTargetSecs = (input.fullBlockTargetMinutes || targetTopic.sessionMinutes) * 60;
      const plannedSecs =
        input.plannedDurationSeconds && input.plannedDurationSeconds > 0
          ? input.plannedDurationSeconds
          : fullTargetSecs;
      const accumulated = basePartial + safeElapsed;
      const completed = safeElapsed >= plannedSecs || accumulated >= fullTargetSecs;
      return {
        ...state,
        spacedRepetition: {
          ...state.spacedRepetition,
          topics: state.spacedRepetition.topics.map((t) =>
            t.id === input.reviewTopicId
              ? {
                  ...t,
                  partialReviewDate: safeDate,
                  partialReviewSeconds: completed ? 0 : accumulated,
                }
              : t
          ),
        },
      };
    }

    const baseQuick =
      state.spacedRepetition.quickPartialDate === safeDate
        ? Math.max(0, state.spacedRepetition.quickPartialSeconds || 0)
        : 0;
    const fullTargetSecs =
      (input.fullBlockTargetMinutes || state.spacedRepetition.defaultSessionMinutes) * 60;
    const plannedSecs =
      input.plannedDurationSeconds && input.plannedDurationSeconds > 0
        ? input.plannedDurationSeconds
        : fullTargetSecs;
    const accumulated = baseQuick + safeElapsed;
    const completed = safeElapsed >= plannedSecs || accumulated >= fullTargetSecs;
    return {
      ...state,
      spacedRepetition: {
        ...state.spacedRepetition,
        quickPartialDate: safeDate,
        quickPartialSeconds: completed ? 0 : accumulated,
      },
    };
  }

  if (input.mode === 'kaizen') {
    const basePartial =
      state.kaizen.partialBlockDate === safeDate
        ? Math.max(0, state.kaizen.partialBlockSeconds || 0)
        : 0;
    const fullTargetSecs = (input.fullBlockTargetMinutes || state.kaizen.sessionMinutes) * 60;
    const plannedSecs =
      input.plannedDurationSeconds && input.plannedDurationSeconds > 0
        ? input.plannedDurationSeconds
        : fullTargetSecs;
    const accumulated = basePartial + safeElapsed;
    const completed = safeElapsed >= plannedSecs || accumulated >= fullTargetSecs;
    return {
      ...state,
      kaizen: {
        ...state.kaizen,
        partialBlockDate: safeDate,
        partialBlockSeconds: completed ? 0 : accumulated,
      },
    };
  }

  return state;
}

export function resetStudyBlockPartial(
  state: StudyGameModesState,
  mode: StudyGameModeId,
  reviewTopicId?: string
): StudyGameModesState {
  if (mode === 'pomodoro') {
    return {
      ...state,
      pomodoro: {
        ...state.pomodoro,
        partialFocusSeconds: 0,
      },
    };
  }
  if (mode === 'active_recall') {
    return {
      ...state,
      activeRecall: {
        ...state.activeRecall,
        partialFocusSeconds: 0,
      },
    };
  }
  if (mode === 'spaced_repetition') {
    if (reviewTopicId) {
      return {
        ...state,
        spacedRepetition: {
          ...state.spacedRepetition,
          topics: state.spacedRepetition.topics.map((t) =>
            t.id === reviewTopicId ? { ...t, partialReviewSeconds: 0 } : t
          ),
        },
      };
    }
    return {
      ...state,
      spacedRepetition: {
        ...state.spacedRepetition,
        quickPartialSeconds: 0,
      },
    };
  }
  if (mode === 'kaizen') {
    return {
      ...state,
      kaizen: {
        ...state.kaizen,
        partialBlockSeconds: 0,
      },
    };
  }
  return state;
}

// --- Kaizen Helpers ---

export function evaluateKaizenProgression(
  state: StudyGameModesState,
  todayYmd: string,
  studyMinutesToday: number
): StudyGameModesState {
  if (!isValidYmd(todayYmd)) return state;
  const { kaizen } = state;
  if (kaizen.isPacePaused || kaizen.pendingIncrease) return state;
  if (kaizen.dailyTargetMinutes >= 720) return state;
  if (kaizen.lastEvaluatedDate === todayYmd) return state;

  if (studyMinutesToday >= kaizen.dailyTargetMinutes) {
    const proposedTo = Math.min(720, kaizen.dailyTargetMinutes + kaizen.stepMinutes);
    if (proposedTo <= kaizen.dailyTargetMinutes) return state;
    return {
      ...state,
      kaizen: {
        ...kaizen,
        lastEvaluatedDate: todayYmd,
        pendingIncrease: {
          fromMinutes: kaizen.dailyTargetMinutes,
          toMinutes: proposedTo,
          qualifyingDate: todayYmd,
        },
      },
    };
  }
  return state;
}

export function confirmKaizenIncrease(state: StudyGameModesState): StudyGameModesState {
  const pending = state.kaizen.pendingIncrease;
  if (!pending) return state;
  return {
    ...state,
    kaizen: {
      ...state.kaizen,
      dailyTargetMinutes: clampInt(pending.toMinutes, 15, 720, state.kaizen.dailyTargetMinutes),
      pendingIncrease: null,
    },
  };
}

export function dismissKaizenIncrease(state: StudyGameModesState): StudyGameModesState {
  if (!state.kaizen.pendingIncrease) return state;
  return {
    ...state,
    kaizen: {
      ...state.kaizen,
      pendingIncrease: null,
    },
  };
}

export function toggleKaizenPacePaused(state: StudyGameModesState): StudyGameModesState {
  const nextPaused = !state.kaizen.isPacePaused;
  return {
    ...state,
    kaizen: {
      ...state.kaizen,
      isPacePaused: nextPaused,
      ...(nextPaused ? { pendingIncrease: null } : {}),
    },
  };
}

export function adjustKaizenTarget(
  state: StudyGameModesState,
  nextTargetMinutes: number
): StudyGameModesState {
  const clamped = clampInt(nextTargetMinutes, 15, 720, state.kaizen.dailyTargetMinutes);
  return {
    ...state,
    kaizen: {
      ...state.kaizen,
      dailyTargetMinutes: clamped,
      pendingIncrease: null,
    },
  };
}

// --- Hansei Reflection Helpers ---

export function upsertHanseiReflection(
  state: StudyGameModesState,
  input: {
    id?: string;
    date: string;
    sessionTopic?: string;
    learned: string;
    difficulty: string;
    nextTry: string;
  },
  now = new Date()
): StudyGameModesState {
  const nowIso = now.toISOString();
  const safeDate = isValidYmd(input.date) ? input.date : formatLocalYMD(now);
  const learned = cleanText(input.learned, 1200);
  const difficulty = cleanText(input.difficulty, 1200);
  const nextTry = cleanText(input.nextTry, 1200);
  const sessionTopic = input.sessionTopic ? cleanText(input.sessionTopic, 80) : undefined;

  if (input.id) {
    return {
      ...state,
      hansei: {
        ...state.hansei,
        entries: state.hansei.entries.map((entry) =>
          entry.id === input.id
            ? {
                ...entry,
                date: safeDate,
                ...(sessionTopic ? { sessionTopic } : {}),
                learned,
                difficulty,
                nextTry,
                updatedAt: nowIso,
              }
            : entry
        ),
      },
    };
  }

  const created: HanseiReflection = {
    id: `hansei_${now.getTime()}_${Math.random().toString(36).slice(2, 6)}`,
    date: safeDate,
    ...(sessionTopic ? { sessionTopic } : {}),
    learned,
    difficulty,
    nextTry,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return {
    ...state,
    hansei: {
      ...state.hansei,
      entries: [created, ...state.hansei.entries].slice(0, 150),
    },
  };
}

export function deleteHanseiReflection(
  state: StudyGameModesState,
  entryId: string
): StudyGameModesState {
  return {
    ...state,
    hansei: {
      ...state.hansei,
      entries: state.hansei.entries.filter((e) => e.id !== entryId),
    },
  };
}

/**
 * Privacy-safe notification copy builder for Study Game Modes.
 * Never reads or leaks private Hansei reflection contents or Bad Habits data.
 */
export function buildSafeGameModeNotification(input: {
  kind: 'focus_complete' | 'break_complete' | 'spaced_due' | 'hansei_prompt';
  modeTitle: string;
  topic?: string;
  dueCount?: number;
  plannedMinutes?: number;
}): { title: string; body: string } {
  if (input.kind === 'spaced_due') {
    const count = Math.max(1, input.dueCount || 1);
    return {
      title: `${count} Review ${count === 1 ? 'Topic' : 'Topics'} Due`,
      body: 'Open Spaced Repetition to start a 20–40m review, snooze, or reschedule.',
    };
  }
  if (input.kind === 'hansei_prompt') {
    return {
      title: 'Optional 5m Hansei Reflection',
      body: 'Take a quiet moment to note what you learned and what to try next (saved privately).',
    };
  }
  if (input.kind === 'break_complete') {
    const mins = Math.max(1, input.plannedMinutes || 5);
    return {
      title: `${mins}m Break Complete`,
      body: `Ready to return to ${input.modeTitle}?`,
    };
  }
  const mins = Math.max(1, input.plannedMinutes || 25);
  const label = cleanText(input.topic, 50) || 'Focus block';
  return {
    title: `${mins}m ${input.modeTitle} Complete`,
    body: `Finished planned block for "${label}". Save your session or take a breather.`,
  };
}

/**
 * Computes active mode progress and Bank-only 6h / 2h metrics.
 * Non-Bank modes use their own target (or user's custom target) without enforcing 6h/2h Bank quotas.
 */
export function computeModeAndQuotaStatus(input: {
  gameState: StudyGameModesState;
  studyMinutesToday: number;
  breakMinutesToday: number;
  studyDeficitCarryForwardMinutes: number;
  activeSession: ActiveSession | null;
  activeSessionSeconds: number;
}) {
  const activeStudySecs =
    input.activeSession && (input.activeSession.type === 'study' || input.activeSession.type === 'content')
      ? input.activeSessionSeconds
      : 0;
  const activeBreakSecs =
    input.activeSession && input.activeSession.type === 'break' ? input.activeSessionSeconds : 0;

  const liveStudyMinutes = Math.round((input.studyMinutesToday * 60 + activeStudySecs) / 60);
  const isBankMode = input.gameState.activeMode === 'bank';

  const customOrModeTarget = getCustomDailyTargetMinutes(input.gameState);
  const effectiveQuotaTargetMinutes = isBankMode
    ? BASE_STUDY_TARGET_MINUTES + Math.max(0, input.studyDeficitCarryForwardMinutes)
    : customOrModeTarget;

  const remainingQuotaMinutes =
    effectiveQuotaTargetMinutes !== null
      ? Math.max(0, effectiveQuotaTargetMinutes - liveStudyMinutes)
      : null;
  const quotaPercentage =
    effectiveQuotaTargetMinutes !== null
      ? Math.min(100, Math.round((liveStudyMinutes / Math.max(1, effectiveQuotaTargetMinutes)) * 100))
      : null;

  const totalBreakSecondsUsed = Math.round(input.breakMinutesToday * 60) + activeBreakSecs;
  const remainingBreakBankSeconds = isBankMode
    ? BASE_BREAK_QUOTA_MINUTES * 60 - totalBreakSecondsUsed
    : null;

  const pomodoroProfile = resolveActivePomodoroProfile(input.gameState.pomodoro);
  const kaizenTarget = input.gameState.kaizen.dailyTargetMinutes;
  const kaizenPercentage = Math.min(100, Math.round((liveStudyMinutes / Math.max(1, kaizenTarget)) * 100));

  return {
    isBankMode,
    liveStudyMinutes,
    effectiveQuotaTargetMinutes,
    remainingQuotaMinutes,
    quotaPercentage,
    totalBreakSecondsUsed,
    remainingBreakBankSeconds,
    pomodoroProfile,
    kaizenTarget,
    kaizenPercentage,
    kaizenTargetMet: liveStudyMinutes >= kaizenTarget,
  };
}
