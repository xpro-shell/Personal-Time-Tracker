import { Archive, ChevronDown, ChevronUp, GripVertical, Plus, Sliders, X } from 'lucide-react';
import { motion, MotionConfig, Reorder } from 'motion/react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AccountModal } from './components/AccountModal';
import { AchievementNewsTicker } from './components/AchievementNewsTicker';
import { AchievementsTab } from './components/AchievementsTab';
import { BadHabitsTabView } from './components/BadHabitsTabView';
import { BreakBankCard } from './components/BreakBankCard';
import { CornerClockTimer } from './components/CornerClockTimer';
import { CosmicObservatoryBackdrop } from './components/CosmicObservatoryBackdrop';
import {
  CustomHabitsManager,
  DEFAULT_HABITS,
  HabitsManagerMode,
} from './components/CustomHabitsManager';
import { DateNavigator } from './components/DateNavigator';
import { DayCloseModal } from './components/DayCloseModal';
import { DeskQuickLogger } from './components/DeskQuickLogger';
import { FirstTimeOnboardingModal } from './components/FirstTimeOnboardingModal';
import { HabitCard } from './components/HabitCard';
import { IntroAnimation } from './components/IntroAnimation';
import {
  KAIRA_PORTRAIT_URL,
  KairaWeeklyReviewPresentation,
} from './components/KairaWeeklyReviewPresentation';
import { LifeShortcodeDrawer } from './components/LifeShortcodeDrawer';
import { MotivationModal } from './components/MotivationModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PastDayAuditBanner, SubsequentDayTrackedInfo, UnreconciledPastDay } from './components/PastDayAuditBanner';
import { RobotTutorialModal } from './components/RobotTutorialModal';
import { ScreenTimeTab } from './components/ScreenTimeTab';
import { WeeklyReviewTab } from './components/WeeklyReviewTab';
import { SettingsPanel, SettingsTabId } from './components/SettingsPanel';
import { SleepTrackerCard } from './components/SleepTrackerCard';
import { WrapUpSummaryModal } from './components/WrapUpSummaryModal';
import { ReminderPreviewKind, SmartReminderOverlay } from './components/SmartReminderOverlay';
import { StudioDesignPicker, THEME_DEFAULT_TEXT_STYLE } from './components/StudioDesignPicker';
import { StudyGameHowToModal } from './components/StudyGameHowToModal';
import { StudyQuotaCard } from './components/StudyQuotaCard';
import { TaskBoardTab } from './components/TaskBoardTab';
import { TasksSection } from './components/TasksSection';
import { TimetableSection } from './components/TimetableSection';
import { ActivityProgressModal } from './components/ActivityProgressModal';
import { ActivityProgressStudio } from './components/ActivityProgressStudio';
import { TopBar } from './components/TopBar';
import {
  CURRENT_APP_VERSION,
  SEEN_VERSION_STORAGE_KEY,
  WhatsNewModal,
} from './components/WhatsNewModal';
import {
  AppTabId,
  HomeSectionId,
  LAYOUT_PRESETS,
  LayoutPrefs,
  LayoutPresetId,
  LayoutSectionKey,
  mergeVisibleOrder,
  readLayoutPrefs,
  useLayoutPrefs,
} from './hooks/useLayoutPrefs';
import {
  ActiveDeskTelemetry,
  ActivityFilterId,
  ActivityVisibility,
  formatMinutesHm,
  ProgressTemplateId,
} from './lib/progressAnalytics';
import { VaultOfLostTime } from './components/VaultOfLostTime';
import { useLocalProfile } from './context/LocalProfileContext';
import {
  BadHabitsState,
  DEFAULT_BAD_HABITS_STATE,
  sanitizeBadHabitsState,
} from './lib/badHabits';
import { ClockToolTab } from './lib/clockTools';
import { getTimePartsInZone, NotificationRouteTarget } from './lib/desktopNotifications';
import { getElectronDesktop } from './lib/electronBridge';
import {
  endGlobalPointerTapGesture,
  playDeskClick,
  playEarnedChime,
  playGlobalPointerTap,
  syncAudioSoundPreferences,
} from './lib/audioAlert';
import {
  readLocalAsync,
  readLocalSync,
  resetAllLocalAppData,
  STORAGE_KEYS,
  writeLocalData,
} from './lib/localDb';
import {
  getReleaseTutorialStepIds,
  getReleaseTutorialSteps,
  hasReleaseTutorial,
  markReleaseTutorialSeen,
  shouldShowReleaseTutorial,
} from './lib/releaseTutorials';
import {
  OnboardingAnswers,
  OnboardingRecommendation,
  OnboardingRecord,
  sanitizeOnboardingRecord,
  shouldLaunchFirstTimeOnboarding,
} from './lib/onboarding';
import {
  addNoteToActiveSession,
  BASE_BREAK_QUOTA_MINUTES,
  BASE_STUDY_TARGET_MINUTES,
  buildCompletedEntryFromSession,
  formatLocalYMD,
  getDeskOriginDate,
  getEffectiveWriteDate,
  getEntryAssignedDate,
  getSessionAssignedDate,
  getSessionElapsedMs,
  isEntryOnLocalDate,
  isFreeDay,
  isValidYmd,
  normalizeActiveSession,
  parseLocalYmd,
  processDailyRollover,
  reassignEntriesToDate,
  reconcileStudyDebtForDate,
  shiftYmd,
} from './lib/sessionRollover';
import {
  ActivityStreakStats,
  computeCoreActivityStreakStats,
  computeCurrentStreak,
  computeDisciplineStreakStats,
  computeHabitStreakStats,
} from './lib/streak';
import {
  expireOldPendingDecisions,
  normalizePendingStudyDecisions,
  resolvePendingStudyDecision,
  StudyDecisionItem,
} from './lib/studyDecisions';
import {
  evaluateKaizenProgression,
  getActiveModeDisplayMeta,
  getCustomDailyTargetMinutes,
  getDateNavigatorGoalLabel,
  markModeGuideSeen,
  PomodoroPhase,
  recordStudyBlockStop,
  sanitizeStudyGameModesState,
  selectStudyGameMode,
  StudyGameModeId,
  StudyGameModesState,
  syncPomodoroCycleDate,
} from './lib/studyGameModes';
import { readTasks, Task, writeTasks } from './lib/tasks';
import {
  pushTimetableHistory,
  readSmartReminderSettings,
  readTimetableState,
  redoTimetableState,
  ReminderSoundPreset,
  SmartReminderSettings,
  TIMETABLE_TEMPLATES,
  TimetableLayoutId,
  TimetablePeriod,
  TimetableState,
  undoTimetableState,
  writeSmartReminderSettings,
  writeTimetableState,
} from './lib/timetableAndWorkspace';
import {
  compactVaultEntries,
  hasConfirmedVaultCompaction,
  isVaultCompactionSnoozed,
  markVaultCompactionConfirmed,
  normalizeVaultWeeklySummaries,
  roundHours2,
  snoozeVaultCompaction24h,
} from './lib/vaultSummary';
import {
  activeSessionMatchesHabit,
  getEffectiveEntryDurationMinutes,
  getHabitEntriesInPeriod,
  getHabitProgressOnDate,
  normalizeAndDeduplicateHabits,
} from './lib/habitMatching';
import {
  AchievementItem,
  ActiveSession,
  CustomHabit,
  EntryType,
  GapItem,
  HabitTrackingModeType,
  PendingStudyDecision,
  StudioTextStyleId,
  StudioThemeId,
  TickerSettings,
  TimeEntry,
  VaultEntry,
  VaultWeekSummary,
  WeeklyReviewSnapshot,
  WeeklyReviewStoreState,
  XpLedgerState,
} from './types/tracker';
import {
  buildCurrentWeekPreviewSnapshot,
  DEFAULT_WEEKLY_REVIEW_STORE,
  deleteWeeklyReviewFromStore,
  markWeeklyReviewSeen,
  sanitizeWeeklyReviewStore,
  syncCompletedWeeklyReviews,
  undoDeleteWeeklyReviewInStore,
} from './lib/weeklyReview';
import {
  computeDayPiggybankEstimate,
  PiggybankDayEstimate,
  reconcileXpLedger,
} from './lib/xpLedger';

function normalizeDayOffDates(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const valid = list.filter((d): d is string => isValidYmd(d));
  return Array.from(new Set(valid)).sort();
}

interface PersistedAppState {
  activeSession: ActiveSession | null;
  activeDate?: string;
  lastRolloverDate?: string;
  rolledOverDates?: string[];
  reconciledDates?: string[];
  dayOffDates?: string[];
  pendingStudyDecisions?: PendingStudyDecision[];
  vaultWeeklySummaries?: VaultWeekSummary[];
  isDeskLoggedIn: boolean;
  deskLoginTimestamp: string | null;
  isDeskTimerPaused?: boolean;
  deskPausedAt?: string | null;
  deskAccumulatedPausedMs?: number;
  studyDeficitCarryForwardMinutes: number;
  bankedCarryForwardMinutes: number;
  carriedDates: string[];
  xpLedger?: XpLedgerState;
}

const getDefaultAppState = (): PersistedAppState => ({
  activeSession: null,
  activeDate: formatLocalYMD(new Date()),
  lastRolloverDate: '',
  rolledOverDates: [],
  reconciledDates: [],
  dayOffDates: [],
  pendingStudyDecisions: [],
  vaultWeeklySummaries: [],
  isDeskLoggedIn: true,
  deskLoginTimestamp: new Date().toISOString(),
  isDeskTimerPaused: false,
  deskPausedAt: null,
  deskAccumulatedPausedMs: 0,
  studyDeficitCarryForwardMinutes: 0,
  bankedCarryForwardMinutes: 0,
  carriedDates: [],
  xpLedger: undefined,
});

const DEFAULT_TICKER_SETTINGS: TickerSettings = {
  intervalSeconds: 120, // Default every 2 minutes
  fadeAfterSeconds: 20, // Default smooth fade-out after 20 seconds
  scrollSpeed: 'normal',
  enabled: true,
};

interface TutorialPrefs {
  doNotShowAgain: boolean;
  claimedBonus: boolean;
  seenFeatureTutorialVersions: string[];
  doNotShowFeatureUpdates: boolean;
}

const DEFAULT_TUTORIAL_PREFS: TutorialPrefs = {
  doNotShowAgain: false,
  claimedBonus: false,
  seenFeatureTutorialVersions: [],
  doNotShowFeatureUpdates: false,
};

function normalizeTutorialPrefs(raw?: Partial<TutorialPrefs> | null): TutorialPrefs {
  const merged = { ...DEFAULT_TUTORIAL_PREFS, ...raw };
  return {
    ...merged,
    doNotShowAgain: merged.doNotShowAgain === true,
    claimedBonus: merged.claimedBonus === true,
    seenFeatureTutorialVersions: Array.isArray(merged.seenFeatureTutorialVersions)
      ? merged.seenFeatureTutorialVersions.filter((version): version is string => typeof version === 'string')
      : [],
    doNotShowFeatureUpdates: merged.doNotShowFeatureUpdates === true,
  };
}

function computeDeskElapsedSeconds(
  isLoggedIn: boolean,
  loginTs: string | null,
  isPaused: boolean,
  pausedAt: string | null,
  accumulatedPausedMs: number,
  nowMs = Date.now()
): number {
  if (!isLoggedIn || !loginTs) return 0;
  const loginMs = new Date(loginTs).getTime();
  if (!Number.isFinite(loginMs)) return 0;
  const safePausedAcc =
    typeof accumulatedPausedMs === 'number' && Number.isFinite(accumulatedPausedMs) && accumulatedPausedMs > 0
      ? accumulatedPausedMs
      : 0;
  let endMs = nowMs;
  if (isPaused) {
    const pausedMs = pausedAt ? new Date(pausedAt).getTime() : NaN;
    endMs = Number.isFinite(pausedMs) ? Math.max(loginMs, pausedMs) : nowMs;
  }
  return Math.max(0, Math.floor((endMs - loginMs - safePausedAcc) / 1000));
}

const TRIAD_GRID_CLASSES: Record<1 | 2 | 3, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-1 md:grid-cols-2',
  3: 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3',
};

export default function App() {
  const {
    profile,
    loading: profileLoading,
    syncXpAndLevel,
    updateOnboardingIdentity,
  } = useLocalProfile();

  const [currentTab, setCurrentTab] = useState<AppTabId>('desk');

  const {
    layoutPrefs,
    updateLayoutPref,
    updateSectionOrder,
    updateTabOrder,
    resetLayoutOrder,
    applyLayoutPreset,
    updateVaultAutoSummarize,
    reloadLayoutPrefs,
  } = useLayoutPrefs();
  const layoutPrefsRef = useRef<LayoutPrefs>(layoutPrefs);
  layoutPrefsRef.current = layoutPrefs;
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTabId>('layout');

  const activityVisibility: ActivityVisibility = useMemo(
    () => ({
      deskTimer: layoutPrefs.deskTimer,
      breakBank: layoutPrefs.breakBank,
      sleep: layoutPrefs.sleep,
      habits: layoutPrefs.habits,
      life: layoutPrefs.life,
    }),
    [
      layoutPrefs.deskTimer,
      layoutPrefs.breakBank,
      layoutPrefs.sleep,
      layoutPrefs.habits,
      layoutPrefs.life,
    ]
  );

  // Persisted core app state
  const initialAppState = useMemo(
    () => readLocalSync<PersistedAppState>(STORAGE_KEYS.APP_STATE, getDefaultAppState()),
    []
  );
  const initialNormalizedSession = useMemo(
    () => normalizeActiveSession(initialAppState.activeSession),
    [initialAppState]
  );
  const initialBootAnchorDate = useMemo(() => {
    if (initialNormalizedSession) {
      return getSessionAssignedDate(initialNormalizedSession);
    }
    if (!layoutPrefsRef.current.deskTimer) {
      return null;
    }
    const todayBoot = formatLocalYMD(new Date());
    const deskOrigin = getDeskOriginDate(
      typeof initialAppState.isDeskLoggedIn === 'boolean' ? initialAppState.isDeskLoggedIn : true,
      initialAppState.deskLoginTimestamp
    );
    const hasOpenPastDesk =
      !!deskOrigin &&
      deskOrigin < todayBoot &&
      !(initialAppState.rolledOverDates || []).includes(deskOrigin) &&
      !(initialAppState.reconciledDates || []).includes(deskOrigin);
    if (hasOpenPastDesk) {
      return deskOrigin;
    }
    return null;
  }, [initialNormalizedSession, initialAppState]);

  const [activeSession, setActiveSession] = useState<ActiveSession | null>(
    initialNormalizedSession
  );
  const [activeDate, setActiveDate] = useState<string>(
    initialBootAnchorDate || initialAppState.activeDate || formatLocalYMD(new Date())
  );
  const [selectedDate, setSelectedDate] = useState<string>(
    () => initialBootAnchorDate || formatLocalYMD(new Date())
  );
  const [currentSystemDate, setCurrentSystemDate] = useState<string>(() =>
    formatLocalYMD(new Date())
  );
  const [lastRolloverDate, setLastRolloverDate] = useState<string>(
    initialAppState.lastRolloverDate || ''
  );
  const [rolledOverDates, setRolledOverDates] = useState<string[]>(
    () => initialAppState.rolledOverDates || []
  );
  const [reconciledDates, setReconciledDates] = useState<string[]>(
    () => initialAppState.reconciledDates || []
  );
  const [dayOffDates, setDayOffDates] = useState<string[]>(() =>
    normalizeDayOffDates(initialAppState.dayOffDates)
  );
  const [pendingStudyDecisions, setPendingStudyDecisions] = useState<PendingStudyDecision[]>(() =>
    expireOldPendingDecisions(
      normalizePendingStudyDecisions(initialAppState.pendingStudyDecisions),
      formatLocalYMD(new Date()),
      7
    )
  );

  const [activeSeconds, setActiveSeconds] = useState<number>(0);
  const [isDeskLoggedIn, setIsDeskLoggedIn] = useState<boolean>(initialAppState.isDeskLoggedIn);
  const [deskLoginTimestamp, setDeskLoginTimestamp] = useState<string | null>(
    initialAppState.deskLoginTimestamp || (initialAppState.isDeskLoggedIn ? new Date().toISOString() : null)
  );
  const [isDeskTimerPaused, setIsDeskTimerPaused] = useState<boolean>(
    !!initialAppState.isDeskTimerPaused
  );
  const [deskPausedAt, setDeskPausedAt] = useState<string | null>(
    initialAppState.deskPausedAt || null
  );
  const [deskAccumulatedPausedMs, setDeskAccumulatedPausedMs] = useState<number>(
    initialAppState.deskAccumulatedPausedMs || 0
  );
  const [deskElapsedSeconds, setDeskElapsedSeconds] = useState<number>(() =>
    computeDeskElapsedSeconds(
      typeof initialAppState.isDeskLoggedIn === 'boolean' ? initialAppState.isDeskLoggedIn : true,
      initialAppState.deskLoginTimestamp || (initialAppState.isDeskLoggedIn ? new Date().toISOString() : null),
      !!initialAppState.isDeskTimerPaused,
      initialAppState.deskPausedAt || null,
      initialAppState.deskAccumulatedPausedMs || 0
    )
  );
  const [studyDeficitCarryForwardMinutes, setStudyDeficitCarryForwardMinutes] = useState<number>(
    initialAppState.studyDeficitCarryForwardMinutes
  );
  const [bankedCarryForwardMinutes, setBankedCarryForwardMinutes] = useState<number>(0);
  const [carriedDates, setCarriedDates] = useState<string[]>(
    () => initialAppState.carriedDates || []
  );
  const [xpLedger, setXpLedger] = useState<XpLedgerState | undefined>(
    () => initialAppState.xpLedger
  );

  // Offline Collections stored in IndexedDB + LocalStorage
  const [entries, setEntries] = useState<TimeEntry[]>(() =>
    readLocalSync<TimeEntry[]>(STORAGE_KEYS.TIME_ENTRIES, [])
  );
  const disciplineStreakStats = useMemo(
    () => computeDisciplineStreakStats(entries, activeDate, dayOffDates),
    [entries, activeDate, dayOffDates]
  );
  const derivedStreak = disciplineStreakStats.currentStreak;
  const [vaultEntries, setVaultEntries] = useState<VaultEntry[]>(() =>
    readLocalSync<VaultEntry[]>(STORAGE_KEYS.VAULT_ENTRIES, [])
  );
  const [vaultWeeklySummaries, setVaultWeeklySummaries] = useState<VaultWeekSummary[]>(() =>
    normalizeVaultWeeklySummaries(initialAppState.vaultWeeklySummaries)
  );
  const [vaultCompactPrompt, setVaultCompactPrompt] = useState<{
    entryCount: number;
    weeksCount: number;
    totalHours: number;
  } | null>(null);
  const [toFillGaps, setToFillGaps] = useState<GapItem[]>(() =>
    readLocalSync<GapItem[]>(STORAGE_KEYS.TO_FILL_GAPS, [])
  );
  const [habits, setHabits] = useState<CustomHabit[]>(() =>
    normalizeAndDeduplicateHabits(
      readLocalSync<CustomHabit[]>(STORAGE_KEYS.CUSTOM_HABITS, DEFAULT_HABITS)
    )
  );
  const sleepStreakStats = useMemo(
    () => computeCoreActivityStreakStats('sleep', entries, activeDate, { habits }),
    [entries, activeDate, habits]
  );
  const breakStreakStats = useMemo(
    () => computeCoreActivityStreakStats('break', entries, activeDate, { habits }),
    [entries, activeDate, habits]
  );
  const activityStreaksMap = useMemo<Record<string, ActivityStreakStats>>(() => {
    const map: Record<string, ActivityStreakStats> = {
      study: disciplineStreakStats,
      desk: {
        ...disciplineStreakStats,
        scopeLabel: 'Desk Streak',
      },
      sleep: sleepStreakStats,
      break: breakStreakStats,
      life: computeCoreActivityStreakStats('life', entries, activeDate, { habits }),
    };
    for (const habit of habits) {
      map[`habit:${habit.id}`] = computeHabitStreakStats(habit, entries, activeDate, habits);
    }
    return map;
  }, [disciplineStreakStats, sleepStreakStats, breakStreakStats, entries, activeDate, habits]);
  const [achievements, setAchievements] = useState<AchievementItem[]>(() =>
    readLocalSync<AchievementItem[]>(STORAGE_KEYS.ACHIEVEMENTS, [])
  );
  const [tickerSettings, setTickerSettings] = useState<TickerSettings>(() => ({
    ...DEFAULT_TICKER_SETTINGS,
    ...readLocalSync<TickerSettings>(STORAGE_KEYS.TICKER_SETTINGS, DEFAULT_TICKER_SETTINGS),
  }));
  const [tickerFlashTrigger, setTickerFlashTrigger] = useState<number>(0);
  const [timetableState, setTimetableState] = useState<TimetableState>(() =>
    readTimetableState()
  );
  const [smartReminderSettings, setSmartReminderSettings] = useState<SmartReminderSettings>(() =>
    readSmartReminderSettings()
  );
  const [tasks, setTasks] = useState<Task[]>(() => readTasks());
  const [tasksStorageError, setTasksStorageError] = useState<string | null>(null);
  const [badHabitsState, setBadHabitsState] = useState<BadHabitsState>(() =>
    sanitizeBadHabitsState(
      readLocalSync<BadHabitsState>(STORAGE_KEYS.BAD_HABITS, DEFAULT_BAD_HABITS_STATE)
    )
  );
  const [studyGameState, setStudyGameState] = useState<StudyGameModesState>(() =>
    sanitizeStudyGameModesState(
      readLocalSync<unknown>(STORAGE_KEYS.STUDY_MODES, null),
      formatLocalYMD(new Date())
    )
  );
  const [weeklyReviewState, setWeeklyReviewState] = useState<WeeklyReviewStoreState>(() =>
    sanitizeWeeklyReviewStore(
      readLocalSync<unknown>(STORAGE_KEYS.WEEKLY_REVIEWS, DEFAULT_WEEKLY_REVIEW_STORE)
    )
  );
  const [activePresentationReview, setActivePresentationReview] =
    useState<WeeklyReviewSnapshot | null>(null);
  const [recentlyDeletedReview, setRecentlyDeletedReview] =
    useState<WeeklyReviewSnapshot | null>(null);
  const activeModeDisplay = useMemo(
    () => getActiveModeDisplayMeta(studyGameState),
    [studyGameState]
  );
  const [guideModalModeId, setGuideModalModeId] = useState<StudyGameModeId | null>(null);
  const [recallPromptSignal, setRecallPromptSignal] = useState<{
    nonce: number;
    topic: string;
    elapsedMinutes: number;
  } | null>(null);
  const [hanseiPromptSignal, setHanseiPromptSignal] = useState<{
    nonce: number;
    topic: string;
  } | null>(null);
  const [habitsSubTab, setHabitsSubTab] = useState<'daily' | 'bad'>('daily');
  const [clockOpenRequest, setClockOpenRequest] = useState<{
    nonce: number;
    tab?: ClockToolTab;
  } | null>(null);
  const [reminderPreviewSignal, setReminderPreviewSignal] = useState<{
    nonce: number;
    kind: ReminderPreviewKind;
  } | null>(null);

  const handleCommitTasks = (updater: (prev: Task[]) => Task[]) => {
    setTasks((prev) => {
      const next = updater(prev);
      const saved = writeTasks(next);
      if (!saved) {
        setTasksStorageError("Couldn't save tasks (browser storage is full)");
      } else {
        setTasksStorageError(null);
      }
      return next;
    });
  };

  const handleUpdateReminderSettings = (next: SmartReminderSettings) => {
    setSmartReminderSettings(next);
    writeSmartReminderSettings(next);
    syncAudioSoundPreferences({
      reminderSound: next.reminderSound,
      tapSound: next.tapSound,
      introSound: next.introSound,
      customReminderSound: next.customReminderSound,
      customTapSound: next.customTapSound,
      customIntroSound: next.customIntroSound,
    });
  };

  useEffect(() => {
    syncAudioSoundPreferences({
      reminderSound: smartReminderSettings.reminderSound,
      tapSound: smartReminderSettings.tapSound,
      introSound: smartReminderSettings.introSound,
      customReminderSound: smartReminderSettings.customReminderSound,
      customTapSound: smartReminderSettings.customTapSound,
      customIntroSound: smartReminderSettings.customIntroSound,
    });
  }, [smartReminderSettings]);

  const requestedBrowserPermRef = useRef(false);
  useEffect(() => {
    if (
      requestedBrowserPermRef.current ||
      typeof window === 'undefined' ||
      getElectronDesktop() ||
      !smartReminderSettings.browserNotificationsEnabled ||
      smartReminderSettings.browserNotificationsUserChoice === 'off' ||
      !('Notification' in window) ||
      Notification.permission !== 'default'
    ) {
      return;
    }
    const requestOnFirstGesture = () => {
      if (requestedBrowserPermRef.current) return;
      requestedBrowserPermRef.current = true;
      window.removeEventListener('pointerdown', requestOnFirstGesture, true);
      window.removeEventListener('keydown', requestOnFirstGesture, true);
      if ('Notification' in window && Notification.permission === 'default') {
        void Notification.requestPermission().catch(() => {});
      }
    };
    window.addEventListener('pointerdown', requestOnFirstGesture, { capture: true, passive: true });
    window.addEventListener('keydown', requestOnFirstGesture, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', requestOnFirstGesture, true);
      window.removeEventListener('keydown', requestOnFirstGesture, true);
    };
  }, [
    smartReminderSettings.browserNotificationsEnabled,
    smartReminderSettings.browserNotificationsUserChoice,
  ]);

  const updateAndPersistTimetable = (updater: (prev: TimetableState) => TimetableState) => {
    setTimetableState((prev) => {
      const next = updater(prev);
      writeTimetableState(next);
      return next;
    });
  };

  const handleTimetableChangeLayout = (layout: TimetableLayoutId) => {
    updateAndPersistTimetable((prev) => ({ ...prev, layout }));
  };

  const handleTimetableChangeDayBounds = (dayStartHour: number, dayEndHour: number) => {
    const safeStart = Math.max(0, Math.min(12, Math.floor(dayStartHour)));
    const safeEnd = Math.max(safeStart + 1, Math.min(24, Math.floor(dayEndHour)));
    updateAndPersistTimetable((prev) =>
      pushTimetableHistory(prev, (curr) => ({
        layout: curr.layout,
        dayStartHour: safeStart,
        dayEndHour: safeEnd,
        periods: curr.periods,
      }))
    );
  };

  const handleTimetableUpsertPeriod = (period: TimetablePeriod) => {
    const cleanPeriod: TimetablePeriod = {
      ...period,
      title: period.title.trim().slice(0, 60) || 'Focus Block',
      ...(period.note ? { note: period.note.slice(0, 200) } : {}),
    };
    updateAndPersistTimetable((prev) =>
      pushTimetableHistory(prev, (curr) => {
        const exists = curr.periods.some((p) => p.id === cleanPeriod.id);
        const nextPeriods = exists
          ? curr.periods.map((p) => (p.id === cleanPeriod.id ? cleanPeriod : p))
          : [...curr.periods, cleanPeriod];
        return {
          layout: curr.layout,
          dayStartHour: curr.dayStartHour,
          dayEndHour: curr.dayEndHour,
          periods: nextPeriods,
        };
      })
    );
  };

  const handleTimetableDeletePeriod = (periodId: string) => {
    updateAndPersistTimetable((prev) =>
      pushTimetableHistory(prev, (curr) => ({
        layout: curr.layout,
        dayStartHour: curr.dayStartHour,
        dayEndHour: curr.dayEndHour,
        periods: curr.periods.filter((p) => p.id !== periodId),
      }))
    );
  };

  const handleTimetableApplyTemplate = (templateId: string, mode: 'replace' | 'add' = 'replace') => {
    const tpl = TIMETABLE_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    const stamp = Date.now();
    const freshPeriods: TimetablePeriod[] = tpl.periods.map((p, idx) => ({
      ...p,
      days: [...p.days],
      id: `tt_tpl_${stamp}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
    }));
    updateAndPersistTimetable((prev) =>
      pushTimetableHistory(prev, (curr) => {
        if (mode === 'add' && tpl.id !== 'blank') {
          return {
            layout: curr.layout,
            dayStartHour: Math.min(curr.dayStartHour, tpl.dayStartHour),
            dayEndHour: Math.max(curr.dayEndHour, tpl.dayEndHour),
            periods: [...curr.periods, ...freshPeriods],
          };
        }
        return {
          layout: curr.layout,
          dayStartHour: tpl.dayStartHour,
          dayEndHour: tpl.dayEndHour,
          periods: freshPeriods,
        };
      })
    );
  };

  const handleTimetableToggleComplete = (occurrenceKey: string) => {
    updateAndPersistTimetable((prev) => {
      const exists = prev.completedOccurrenceKeys.includes(occurrenceKey);
      const nextKeys = exists
        ? prev.completedOccurrenceKeys.filter((k) => k !== occurrenceKey)
        : [...prev.completedOccurrenceKeys.slice(-399), occurrenceKey];
      return {
        ...prev,
        completedOccurrenceKeys: nextKeys,
      };
    });
  };

  const handleTimetableUndo = () => {
    updateAndPersistTimetable((prev) => undoTimetableState(prev));
  };

  const handleTimetableRedo = () => {
    updateAndPersistTimetable((prev) => redoTimetableState(prev));
  };

  // Keep full walkthrough preferences separate from per-release feature guides.
  const initialTutorialPrefs = useMemo(
    () =>
      normalizeTutorialPrefs(
        readLocalSync<Partial<TutorialPrefs>>(STORAGE_KEYS.TUTORIAL_PREFS, DEFAULT_TUTORIAL_PREFS)
      ),
    []
  );
  const [tutorialPrefs, setTutorialPrefs] = useState<TutorialPrefs>(initialTutorialPrefs);
  const [isTutorialOpen, setIsTutorialOpen] = useState<boolean>(false);
  const [isReleaseTutorial, setIsReleaseTutorial] = useState(false);

  const [onboardingRecord, setOnboardingRecord] = useState<OnboardingRecord>(() =>
    sanitizeOnboardingRecord(readLocalSync<unknown>(STORAGE_KEYS.ONBOARDING, null))
  );
  const [isOnboardingOpen, setIsOnboardingOpen] = useState<boolean>(false);

  const hasSeenAnyVersionOnDevice = useMemo(() => {
    try {
      return !!localStorage.getItem(SEEN_VERSION_STORAGE_KEY);
    } catch {
      return false;
    }
  }, []);

  // Modals & Version Update Changelog
  const initialHasUnseenUpdate = useMemo(() => {
    try {
      return localStorage.getItem(SEEN_VERSION_STORAGE_KEY) !== CURRENT_APP_VERSION;
    } catch {
      return true;
    }
  }, []);
  const pendingWhatsNewAfterIntroRef = useRef<boolean>(initialHasUnseenUpdate);
  const [isWhatsNewOpen, setIsWhatsNewOpen] = useState<boolean>(false);
  const [isDayCloseOpen, setIsDayCloseOpen] = useState<boolean>(false);
  const [isWrapUpOpen, setIsWrapUpOpen] = useState<boolean>(false);
  const [isAccountOpen, setIsAccountOpen] = useState<boolean>(false);
  const [habitsManagerState, setHabitsManagerState] = useState<{
    isOpen: boolean;
    mode: HabitsManagerMode;
    habit: CustomHabit | null;
  }>({ isOpen: false, mode: 'customize', habit: null });
  const [forceShowIntro, setForceShowIntro] = useState(false);
  const [motivationModalState, setMotivationModalState] = useState<{
    isOpen: boolean;
    type: 'login' | 'logout';
    timestamp: string;
  }>({
    isOpen: false,
    type: 'login',
    timestamp: new Date().toISOString(),
  });

  // Interactive Studio Atmosphere & Design Personality Theme
  const [studioTheme, setStudioTheme] = useState<StudioThemeId>(() => {
    try {
      const saved = localStorage.getItem('ptt_studio_theme_v1');
      if (saved === 'synth' || saved === 'gold') {
        const savedText = localStorage.getItem('ptt_studio_text_style_v1');
        if (!savedText || savedText === 'auto') {
          localStorage.setItem('ptt_studio_text_style_v1', saved === 'synth' ? 'orbit' : 'luxury');
        }
        localStorage.setItem('ptt_studio_theme_v1', 'emerald');
        return 'emerald';
      }
      if (
        saved === 'emerald' ||
        saved === 'violet' ||
        saved === 'cyan' ||
        saved === 'rose' ||
        saved === 'solar' ||
        saved === 'royal' ||
        saved === 'cosmic' ||
        saved === 'amoled' ||
        saved === 'pearl'
      ) {
        return saved;
      }
    } catch {
      // ignore storage failure
    }
    return 'pearl';
  });

  const [studioTextStyle, setStudioTextStyle] = useState<StudioTextStyleId>(() => {
    try {
      const saved = localStorage.getItem('ptt_studio_text_style_v1');
      if (
        saved === 'auto' ||
        saved === 'observatory' ||
        saved === 'minimal' ||
        saved === 'luxury' ||
        saved === 'aurora' ||
        saved === 'blueprint' ||
        saved === 'zen' ||
        saved === 'neopop' ||
        saved === 'royal' ||
        saved === 'monarch' ||
        saved === 'orbit' ||
        saved === 'crazy'
      ) {
        return saved;
      }
    } catch {
      // ignore storage failure
    }
    return 'auto';
  });

  const handleSelectStudioTheme = (theme: StudioThemeId) => {
    playDeskClick();
    setStudioTheme(theme);
    try {
      localStorage.setItem('ptt_studio_theme_v1', theme);
    } catch {
      // ignore storage failure
    }
  };

  const handleSelectStudioTextStyle = (style: StudioTextStyleId) => {
    playDeskClick();
    setStudioTextStyle(style);
    try {
      localStorage.setItem('ptt_studio_text_style_v1', style);
    } catch {
      // ignore storage failure
    }
  };

  const effectiveStudioFont =
    studioTextStyle === 'auto' ? THEME_DEFAULT_TEXT_STYLE[studioTheme] : studioTextStyle;

  useEffect(() => {
    const isPearl = studioTheme === 'pearl';
    const bgColor = isPearl
      ? '#faf5f7'
      : studioTheme === 'amoled'
      ? '#000000'
      : studioTheme === 'cosmic'
      ? '#03040a'
      : '#09090b';
    const rootEl = document.documentElement;
    rootEl.setAttribute('data-studio-theme', studioTheme);
    rootEl.setAttribute('data-studio-font', effectiveStudioFont);
    rootEl.classList.toggle('dark', !isPearl);
    rootEl.style.colorScheme = isPearl ? 'light' : 'dark';
    rootEl.style.backgroundColor = bgColor;
    document.body.style.backgroundColor = bgColor;
    document.body.style.color = isPearl ? '#1f0e19' : studioTheme === 'amoled' ? '#ffffff' : '#f4f4f5';
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', bgColor);
    }
  }, [studioTheme, effectiveStudioFont]);

  // Global tap feedback so every interactive tap across the app plays the chosen Tap Sound once
  useEffect(() => {
    const handleGlobalTap = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const interactiveEl = target.closest(
        'button, [role="button"], [role="tab"], [role="switch"], [role="menuitem"], a[href], select, summary, input[type="checkbox"], input[type="radio"], [data-tap-sound]'
      ) as HTMLElement | null;
      if (!interactiveEl) return;
      if (interactiveEl.closest('[data-no-tap-sound="true"]')) return;
      if (
        (interactiveEl as HTMLButtonElement).disabled ||
        interactiveEl.getAttribute('aria-disabled') === 'true'
      ) {
        return;
      }
      playGlobalPointerTap();
    };

    const handleGlobalTapEnd = () => {
      endGlobalPointerTapGesture();
    };

    document.addEventListener('pointerdown', handleGlobalTap, true);
    window.addEventListener('pointerup', handleGlobalTapEnd, true);
    window.addEventListener('pointercancel', handleGlobalTapEnd, true);
    return () => {
      document.removeEventListener('pointerdown', handleGlobalTap, true);
      window.removeEventListener('pointerup', handleGlobalTapEnd, true);
      window.removeEventListener('pointercancel', handleGlobalTapEnd, true);
    };
  }, []);

  // Desk Guard: max-shift auto warning threshold (hours; 0 = Off) & unattended sleep/away detection
  const [deskGuardMaxHours, setDeskGuardMaxHours] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('ptt_desk_guard_hours_v1');
      if (saved !== null) {
        const parsed = Number(saved);
        if (parsed === 0 || parsed === 8 || parsed === 10 || parsed === 12 || parsed === 14) {
          return parsed;
        }
      }
    } catch {
      // ignore storage failure
    }
    return 12;
  });
  const [idleJumpDetectedMinutes, setIdleJumpDetectedMinutes] = useState<number | null>(null);
  const [deskWarningDismissed, setDeskWarningDismissed] = useState<boolean>(false);
  const lastDeskWallTickRef = useRef<number>(Date.now());

  const handleChangeDeskGuardMaxHours = (hours: number) => {
    setDeskGuardMaxHours(hours);
    try {
      localStorage.setItem('ptt_desk_guard_hours_v1', String(hours));
    } catch {
      // ignore storage failure
    }
  };

  // Remade Activity Progress Studio state & Template bar preference
  const [progressActivityFilter, setProgressActivityFilter] = useState<ActivityFilterId>('all');
  const [progressModalActivity, setProgressModalActivity] = useState<ActivityFilterId | null>(null);
  const [progressTemplate, setProgressTemplate] = useState<ProgressTemplateId>(() => {
    try {
      const saved = localStorage.getItem('ptt_progress_template_v1');
      if (
        saved === 'clean-bars' ||
        saved === 'growth-cards' ||
        saved === 'studio-matrix'
      ) {
        return saved;
      }
    } catch {
      // ignore storage failure
    }
    return 'clean-bars';
  });

  const handleChangeProgressTemplate = (tpl: ProgressTemplateId) => {
    setProgressTemplate(tpl);
    try {
      localStorage.setItem('ptt_progress_template_v1', tpl);
    } catch {
      // ignore storage failure
    }
  };

  const handleOpenFullProgressSection = (filterId: ActivityFilterId) => {
    setProgressActivityFilter(filterId);
    setCurrentTab('desk');
    window.setTimeout(() => {
      document.getElementById('section-timeline')?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  const handleNavigateToActivity = (filterId: ActivityFilterId) => {
    setProgressModalActivity(null);
    setCurrentTab('desk');
    if (filterId.startsWith('habit:')) {
      setHabitsSubTab('daily');
    }
    window.setTimeout(() => {
      const targetId =
        filterId.startsWith('habit:')
          ? 'section-habits'
          : filterId === 'study'
          ? 'section-focus'
          : filterId === 'break'
          ? 'section-break'
          : filterId === 'sleep'
          ? 'section-sleep'
          : 'section-command';
      const el =
        document.getElementById(targetId) ||
        document.getElementById('section-habits') ||
        document.getElementById('section-focus');
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  const hasHydratedIdb = useRef(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const preHydrationActionRef = useRef(false);

  // Hydrate cleanly from IndexedDB on initial mount & re-sync cleanly when a JSON backup is imported
  useEffect(() => {
    let active = true;

    const hydrateAll = (forceImportSync = false) => {
      Promise.all([
        readLocalAsync<TimeEntry[]>(STORAGE_KEYS.TIME_ENTRIES, []),
        readLocalAsync<VaultEntry[]>(STORAGE_KEYS.VAULT_ENTRIES, []),
        readLocalAsync<GapItem[]>(STORAGE_KEYS.TO_FILL_GAPS, []),
        readLocalAsync<CustomHabit[]>(STORAGE_KEYS.CUSTOM_HABITS, DEFAULT_HABITS),
        readLocalAsync<AchievementItem[]>(STORAGE_KEYS.ACHIEVEMENTS, []),
        readLocalAsync<TickerSettings>(STORAGE_KEYS.TICKER_SETTINGS, DEFAULT_TICKER_SETTINGS),
        readLocalAsync<PersistedAppState>(STORAGE_KEYS.APP_STATE, getDefaultAppState()),
        readLocalAsync<Partial<TutorialPrefs>>(STORAGE_KEYS.TUTORIAL_PREFS, DEFAULT_TUTORIAL_PREFS),
        readLocalAsync<BadHabitsState>(STORAGE_KEYS.BAD_HABITS, DEFAULT_BAD_HABITS_STATE),
        readLocalAsync<unknown>(STORAGE_KEYS.STUDY_MODES, null),
        readLocalAsync<unknown>(STORAGE_KEYS.ONBOARDING, null),
        readLocalAsync<unknown>(STORAGE_KEYS.WEEKLY_REVIEWS, null),
      ]).then(
        ([
          loadedEntries,
          loadedVault,
          loadedGaps,
          loadedHabits,
          loadedAchievements,
          loadedTicker,
          loadedAppState,
          loadedTutorialPrefs,
          loadedBadHabits,
          loadedStudyModes,
          loadedOnboarding,
          loadedWeeklyReviews,
        ]) => {
          if (!active) return;

          // If user already triggered a mutation during the ~10ms boot window, preserve in-memory state instead of clobbering
          const skipOverwrite = !forceImportSync && preHydrationActionRef.current;
          const activeLayoutPrefs = forceImportSync ? readLayoutPrefs() : layoutPrefsRef.current;

          if (!skipOverwrite) {
            if (forceImportSync || loadedEntries.length > 0) setEntries(loadedEntries);
            if (forceImportSync || loadedVault.length > 0) {
              setVaultEntries(loadedVault);
            }
            if (forceImportSync || loadedGaps.length > 0) setToFillGaps(loadedGaps);
            if (forceImportSync || loadedHabits.length > 0) {
              setHabits(
                normalizeAndDeduplicateHabits(loadedHabits.length > 0 ? loadedHabits : DEFAULT_HABITS)
              );
            }
            if (forceImportSync || loadedAchievements.length > 0) {
              setAchievements(loadedAchievements);
            }
            if (loadedTicker) setTickerSettings({ ...DEFAULT_TICKER_SETTINGS, ...loadedTicker });
            if (loadedTutorialPrefs) {
              setTutorialPrefs(normalizeTutorialPrefs(loadedTutorialPrefs));
            }
            if (forceImportSync || loadedBadHabits) {
              setBadHabitsState(sanitizeBadHabitsState(loadedBadHabits));
            }
            const hydratedStudyModes =
              forceImportSync || loadedStudyModes
                ? sanitizeStudyGameModesState(loadedStudyModes, formatLocalYMD(new Date()))
                : studyGameState;
            if (forceImportSync || loadedStudyModes) {
              setStudyGameState(hydratedStudyModes);
            }
            if (forceImportSync || loadedOnboarding) {
              setOnboardingRecord(sanitizeOnboardingRecord(loadedOnboarding));
            }
            if (forceImportSync || loadedWeeklyReviews) {
              setWeeklyReviewState(sanitizeWeeklyReviewStore(loadedWeeklyReviews));
              setRecentlyDeletedReview(null);
            }
            if (loadedAppState) {
              const normalizedSession = normalizeActiveSession(loadedAppState.activeSession);
              const todayYmd = formatLocalYMD(new Date());
              const loadedIsDeskLoggedIn =
                typeof loadedAppState.isDeskLoggedIn === 'boolean'
                  ? loadedAppState.isDeskLoggedIn
                  : true;
              const loadedDeskLoginTimestamp =
                loadedAppState.deskLoginTimestamp ||
                (loadedIsDeskLoggedIn ? new Date().toISOString() : null);
              const loadedIsDeskTimerPaused = !!loadedAppState.isDeskTimerPaused;
              const loadedDeskPausedAt =
                loadedIsDeskTimerPaused && !loadedAppState.deskPausedAt
                  ? new Date().toISOString()
                  : loadedAppState.deskPausedAt || null;
              const loadedDeskAccumulatedPausedMs = loadedAppState.deskAccumulatedPausedMs || 0;
              const loadedStudyDeficit = loadedAppState.studyDeficitCarryForwardMinutes || 0;
              const loadedBankedCarry = 0;
              const loadedCarriedDates = loadedAppState.carriedDates || [];
              const loadedRolledOverDates = loadedAppState.rolledOverDates || [];
              const loadedReconciledDates = loadedAppState.reconciledDates || [];
              const loadedDayOffDates = normalizeDayOffDates(loadedAppState.dayOffDates);
              const loadedPendingDecisions = expireOldPendingDecisions(
                normalizePendingStudyDecisions(loadedAppState.pendingStudyDecisions),
                todayYmd,
                7
              );
              const loadedVaultWeeklySummaries = normalizeVaultWeeklySummaries(
                loadedAppState.vaultWeeklySummaries
              );
              const loadedLastRolloverDate = loadedAppState.lastRolloverDate || '';

              setActiveSession(normalizedSession);
              setIsDeskLoggedIn(loadedIsDeskLoggedIn);

              if (normalizedSession) {
                // Active session crosses midnight safely: keep its assignedDate and do NOT roll over
                const sessionDate = getSessionAssignedDate(normalizedSession);
                setActiveDate(sessionDate);
                setSelectedDate(sessionDate);
                setDeskLoginTimestamp(loadedDeskLoginTimestamp);
                setIsDeskTimerPaused(loadedIsDeskTimerPaused);
                setDeskPausedAt(loadedDeskPausedAt);
                setDeskAccumulatedPausedMs(loadedDeskAccumulatedPausedMs);
                setStudyDeficitCarryForwardMinutes(loadedStudyDeficit);
                setBankedCarryForwardMinutes(loadedBankedCarry);
                setCarriedDates(loadedCarriedDates);
                setRolledOverDates(loadedRolledOverDates);
                setReconciledDates(loadedReconciledDates);
                setDayOffDates(loadedDayOffDates);
                setPendingStudyDecisions(loadedPendingDecisions);
                setVaultWeeklySummaries(loadedVaultWeeklySummaries);
                setLastRolloverDate(loadedLastRolloverDate);
                setXpLedger(loadedAppState.xpLedger);
              } else {
                const loadedOpenDeskOrigin = activeLayoutPrefs.deskTimer
                  ? getDeskOriginDate(loadedIsDeskLoggedIn, loadedDeskLoginTimestamp)
                  : null;
                const hasOpenPastDesk =
                  activeLayoutPrefs.deskTimer &&
                  !!loadedOpenDeskOrigin &&
                  loadedOpenDeskOrigin < todayYmd &&
                  !loadedRolledOverDates.includes(loadedOpenDeskOrigin) &&
                  !loadedReconciledDates.includes(loadedOpenDeskOrigin);

                if (hasOpenPastDesk && loadedOpenDeskOrigin) {
                  // Previous day's desk timer is still open across midnight: keep it anchored to desk origin date
                  setDeskLoginTimestamp(loadedDeskLoginTimestamp);
                  setIsDeskTimerPaused(loadedIsDeskTimerPaused);
                  setDeskPausedAt(loadedDeskPausedAt);
                  setDeskAccumulatedPausedMs(loadedDeskAccumulatedPausedMs);
                  setStudyDeficitCarryForwardMinutes(loadedStudyDeficit);
                  setBankedCarryForwardMinutes(loadedBankedCarry);
                  setCarriedDates(loadedCarriedDates);
                  setRolledOverDates(loadedRolledOverDates);
                  setReconciledDates(loadedReconciledDates);
                  setDayOffDates(loadedDayOffDates);
                  setPendingStudyDecisions(loadedPendingDecisions);
                  setVaultWeeklySummaries(loadedVaultWeeklySummaries);
                  setLastRolloverDate(loadedLastRolloverDate);
                  setXpLedger(loadedAppState.xpLedger);
                  setActiveDate(loadedOpenDeskOrigin);
                  setSelectedDate(loadedOpenDeskOrigin);
                } else {
                  const candidateActiveDate = loadedAppState.activeDate || todayYmd;
                  if (candidateActiveDate < todayYmd) {
                    // Browser reopened on a new day with NO active session -> process rollover once cleanly
                    const effectiveEntries =
                      loadedEntries.length > 0 || forceImportSync ? loadedEntries : entries;
                    const effectiveVault =
                      loadedVault.length > 0 || forceImportSync ? loadedVault : vaultEntries;

                    const rollover = processDailyRollover({
                      fromDate: candidateActiveDate,
                      toDate: todayYmd,
                      entries: effectiveEntries,
                      vaultEntries: effectiveVault,
                      carriedDates: loadedCarriedDates,
                      rolledOverDates: loadedRolledOverDates,
                      reconciledDates: loadedReconciledDates,
                      dayOffDates: loadedDayOffDates,
                      pendingStudyDecisions: loadedPendingDecisions,
                      studyDeficitCarryForwardMinutes: loadedStudyDeficit,
                      bankedCarryForwardMinutes: loadedBankedCarry,
                      activeSession: null,
                      isDeskLoggedIn: loadedIsDeskLoggedIn,
                      deskLoginTimestamp: loadedDeskLoginTimestamp,
                      isDeskTimerPaused: loadedIsDeskTimerPaused,
                      deskPausedAt: loadedDeskPausedAt,
                      deskAccumulatedPausedMs: loadedDeskAccumulatedPausedMs,
                      deskEnabled: activeLayoutPrefs.deskTimer,
                      breakBankEnabled: activeLayoutPrefs.breakBank,
                      studyQuotaCarryForwardEnabled: hydratedStudyModes.activeMode === 'bank',
                    });

                    setEntries(rollover.nextEntries);
                    setDeskLoginTimestamp(rollover.nextDeskLoginTimestamp);
                    setIsDeskTimerPaused(loadedIsDeskTimerPaused);
                    setDeskPausedAt(rollover.nextDeskPausedAt);
                    setDeskAccumulatedPausedMs(rollover.nextDeskAccumulatedPausedMs);
                    setStudyDeficitCarryForwardMinutes(rollover.nextStudyDeficitCarryForwardMinutes);
                    setBankedCarryForwardMinutes(0);
                    setCarriedDates(rollover.nextCarriedDates);
                    setRolledOverDates(rollover.nextRolledOverDates);
                    setReconciledDates(loadedReconciledDates);
                    setDayOffDates(loadedDayOffDates);
                    setPendingStudyDecisions(
                      expireOldPendingDecisions(rollover.nextPendingStudyDecisions, todayYmd, 7)
                    );
                    setVaultWeeklySummaries(loadedVaultWeeklySummaries);
                    setLastRolloverDate(rollover.nextLastRolloverDate);
                    setXpLedger(loadedAppState.xpLedger);
                    setActiveDate(rollover.nextActiveDate);
                    setSelectedDate(rollover.nextActiveDate);
                  } else {
                    setDeskLoginTimestamp(loadedDeskLoginTimestamp);
                    setIsDeskTimerPaused(loadedIsDeskTimerPaused);
                    setDeskPausedAt(loadedDeskPausedAt);
                    setDeskAccumulatedPausedMs(loadedDeskAccumulatedPausedMs);
                    setStudyDeficitCarryForwardMinutes(loadedStudyDeficit);
                    setBankedCarryForwardMinutes(loadedBankedCarry);
                    setCarriedDates(loadedCarriedDates);
                    setRolledOverDates(loadedRolledOverDates);
                    setReconciledDates(loadedReconciledDates);
                    setDayOffDates(loadedDayOffDates);
                    setPendingStudyDecisions(loadedPendingDecisions);
                    setVaultWeeklySummaries(loadedVaultWeeklySummaries);
                    setLastRolloverDate(loadedLastRolloverDate);
                    setXpLedger(loadedAppState.xpLedger);
                    setActiveDate(candidateActiveDate);
                  }
                }
              }
            }
          }

          if (forceImportSync) {
            try {
              const t = localStorage.getItem('ptt_studio_theme_v1');
              const f = localStorage.getItem('ptt_studio_text_style_v1');
              if (t === 'synth' || t === 'gold') {
                const migratedStyle: StudioTextStyleId =
                  !f || f === 'auto' ? (t === 'synth' ? 'orbit' : 'luxury') : (f as StudioTextStyleId);
                localStorage.setItem('ptt_studio_theme_v1', 'emerald');
                localStorage.setItem('ptt_studio_text_style_v1', migratedStyle);
                setStudioTheme('emerald');
                setStudioTextStyle(migratedStyle);
              } else {
                if (
                  t === 'emerald' ||
                  t === 'violet' ||
                  t === 'cyan' ||
                  t === 'rose' ||
                  t === 'solar' ||
                  t === 'royal' ||
                  t === 'cosmic' ||
                  t === 'amoled' ||
                  t === 'pearl'
                ) {
                  setStudioTheme(t);
                } else if (!t) {
                  setStudioTheme('pearl');
                } else {
                  setStudioTheme('pearl');
                }
                if (
                  f === 'auto' ||
                  f === 'observatory' ||
                  f === 'minimal' ||
                  f === 'luxury' ||
                  f === 'aurora' ||
                  f === 'blueprint' ||
                  f === 'zen' ||
                  f === 'neopop' ||
                  f === 'royal' ||
                  f === 'monarch' ||
                  f === 'orbit' ||
                  f === 'crazy'
                ) {
                  setStudioTextStyle(f);
                }
              }
              const p = localStorage.getItem('ptt_progress_template_v1');
              if (p === 'clean-bars' || p === 'growth-cards' || p === 'studio-matrix') {
                setProgressTemplate(p);
              } else if (p) {
                setProgressTemplate('clean-bars');
              }
              const dg = localStorage.getItem('ptt_desk_guard_hours_v1');
              if (dg !== null) {
                const parsedDg = Number(dg);
                if (parsedDg === 0 || parsedDg === 8 || parsedDg === 10 || parsedDg === 12 || parsedDg === 14) {
                  setDeskGuardMaxHours(parsedDg);
                }
              }
              reloadLayoutPrefs();
              setTimetableState(readTimetableState());
              setSmartReminderSettings(readSmartReminderSettings());
              setTasks(readTasks());
              setTasksStorageError(null);
            } catch {
              // ignore storage read error
            }
          }

          hasHydratedIdb.current = true;
          setIsHydrated(true);
        }
      );
    };

    hydrateAll(false);

    const handleBackupImported = () => hydrateAll(true);
    window.addEventListener('ptt-data-imported', handleBackupImported);

    return () => {
      active = false;
      window.removeEventListener('ptt-data-imported', handleBackupImported);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mountedRef = useRef(false);
  const shouldPersist = () => {
    if (hasHydratedIdb.current) return true;
    if (mountedRef.current) {
      preHydrationActionRef.current = true;
      return true;
    }
    return false;
  };

  // Persist collections to IndexedDB + LocalStorage whenever they update
  useEffect(() => {
    if (!shouldPersist()) return;
    void writeLocalData(STORAGE_KEYS.TIME_ENTRIES, entries);
  }, [entries]);

  useEffect(() => {
    if (!shouldPersist()) return;
    void writeLocalData(STORAGE_KEYS.VAULT_ENTRIES, vaultEntries);
  }, [vaultEntries]);

  useEffect(() => {
    if (!shouldPersist()) return;
    void writeLocalData(STORAGE_KEYS.TO_FILL_GAPS, toFillGaps);
  }, [toFillGaps]);

  useEffect(() => {
    if (!shouldPersist()) return;
    void writeLocalData(STORAGE_KEYS.CUSTOM_HABITS, habits);
  }, [habits]);

  useEffect(() => {
    if (!shouldPersist()) return;
    void writeLocalData(STORAGE_KEYS.BAD_HABITS, badHabitsState);
  }, [badHabitsState]);

  useEffect(() => {
    if (!shouldPersist()) return;
    void writeLocalData(STORAGE_KEYS.STUDY_MODES, studyGameState);
  }, [studyGameState]);

  useEffect(() => {
    if (!shouldPersist()) return;
    void writeLocalData(STORAGE_KEYS.ACHIEVEMENTS, achievements);
  }, [achievements]);

  useEffect(() => {
    if (!shouldPersist()) return;
    void writeLocalData(STORAGE_KEYS.TICKER_SETTINGS, tickerSettings);
  }, [tickerSettings]);

  useEffect(() => {
    if (!shouldPersist()) return;
    void writeLocalData(STORAGE_KEYS.WEEKLY_REVIEWS, weeklyReviewState);
  }, [weeklyReviewState]);

  useEffect(() => {
    if (!shouldPersist()) return;
    void writeLocalData<PersistedAppState>(STORAGE_KEYS.APP_STATE, {
      activeSession,
      activeDate,
      lastRolloverDate,
      rolledOverDates,
      reconciledDates,
      dayOffDates,
      pendingStudyDecisions,
      vaultWeeklySummaries,
      isDeskLoggedIn,
      deskLoginTimestamp,
      isDeskTimerPaused,
      deskPausedAt,
      deskAccumulatedPausedMs,
      studyDeficitCarryForwardMinutes,
      bankedCarryForwardMinutes,
      carriedDates,
      xpLedger,
    });
  }, [
    activeSession,
    activeDate,
    lastRolloverDate,
    rolledOverDates,
    reconciledDates,
    dayOffDates,
    pendingStudyDecisions,
    vaultWeeklySummaries,
    isDeskLoggedIn,
    deskLoginTimestamp,
    isDeskTimerPaused,
    deskPausedAt,
    deskAccumulatedPausedMs,
    studyDeficitCarryForwardMinutes,
    bankedCarryForwardMinutes,
    carriedDates,
    xpLedger,
  ]);

  // Track active foreground app-open minutes (+1m while visible) for slow 1–2 XP/hr Piggybank drip
  useEffect(() => {
    if (!isHydrated) return;
    const tickPresence = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      const todayKey = currentSystemDate;
      setXpLedger((prev) => {
        const baseLedger: XpLedgerState = prev || {
          version: 2,
          initialized: false,
          baselineXp: 0,
          settledFromDate: todayKey,
          entryXp: {},
          dayXp: {},
          bonusXp: {},
          presenceMinutesByDate: {},
        };
        const prevMap = baseLedger.presenceMinutesByDate || {};
        const curMins = prevMap[todayKey] || 0;
        if (curMins >= 1440) return prev;
        return {
          ...baseLedger,
          presenceMinutesByDate: {
            ...prevMap,
            [todayKey]: curMins + 1,
          },
        };
      });
    };
    const intervalId = window.setInterval(tickPresence, 60000);
    return () => window.clearInterval(intervalId);
  }, [isHydrated, currentSystemDate]);

  // Listen for Electron native notification clicks to focus and route to matching view/timer
  useEffect(() => {
    const electron = getElectronDesktop();
    if (!electron) return;
    return electron.onNavigate((target) => {
      if (target.tab === 'clock') {
        setClockOpenRequest({ nonce: Date.now(), tab: target.toolTab });
      } else {
        setCurrentTab(target.tab);
        if (target.tab === 'desk' && target.sectionId) {
          const domId =
            target.sectionId === 'section-study' ? 'section-focus' : target.sectionId;
          window.setTimeout(() => {
            document.getElementById(domId)?.scrollIntoView({ behavior: 'smooth' });
          }, 60);
        }
      }
    });
  }, []);

  const pendingPiggybank = useMemo<PiggybankDayEstimate>(
    () =>
      computeDayPiggybankEstimate({
        dateYmd: currentSystemDate,
        entries,
        habits,
        dayOffDates,
        presenceMinutes: xpLedger?.presenceMinutesByDate?.[currentSystemDate] || 0,
        streakDays: computeCurrentStreak(entries, currentSystemDate, dayOffDates),
        appOpenStreak: Math.max(1, Math.round(profile.appOpenStreak ?? profile.currentStreak ?? 1)),
        userLevel: profile.level || 1,
      }),
    [currentSystemDate, entries, habits, dayOffDates, xpLedger?.presenceMinutesByDate, profile.appOpenStreak, profile.currentStreak, profile.level]
  );

  // Deterministic, idempotent XP & level reconciliation (next-morning Piggybank settlement + inactivity decay/debt)
  useEffect(() => {
    if (!isHydrated || profileLoading) return;
    const result = reconcileXpLedger({
      entries,
      habits,
      achievements,
      tutorialClaimed: Boolean(tutorialPrefs.claimedBonus),
      rolledOverDates,
      reconciledDates,
      dayOffDates,
      todayYmd: currentSystemDate,
      presenceMinutesByDate: xpLedger?.presenceMinutesByDate,
      currentLedger: xpLedger,
      currentTotalXp: profile.totalXp || 0,
      currentLevel: profile.level || 1,
      appOpenStreak: Math.max(1, Math.round(profile.appOpenStreak ?? profile.currentStreak ?? 1)),
    });
    if (!result.changed) return;

    const ledgerNeedsUpdate =
      !xpLedger ||
      !xpLedger.initialized ||
      xpLedger.version !== result.ledger.version ||
      xpLedger.baselineXp !== result.ledger.baselineXp ||
      xpLedger.settledFromDate !== result.ledger.settledFromDate ||
      xpLedger.levelStartXp !== result.ledger.levelStartXp ||
      JSON.stringify(xpLedger.entryXp) !== JSON.stringify(result.ledger.entryXp) ||
      JSON.stringify(xpLedger.dayXp) !== JSON.stringify(result.ledger.dayXp) ||
      JSON.stringify(xpLedger.bonusXp) !== JSON.stringify(result.ledger.bonusXp) ||
      JSON.stringify(xpLedger.presenceMinutesByDate || {}) !==
        JSON.stringify(result.ledger.presenceMinutesByDate || {});

    if (ledgerNeedsUpdate) {
      setXpLedger(result.ledger);
    }
    if (
      result.totalXp !== Math.round(profile.totalXp || 0) ||
      result.level !== Math.round(profile.level || 1)
    ) {
      syncXpAndLevel(result.totalXp, result.level);
    }
  }, [
    isHydrated,
    profileLoading,
    entries,
    habits,
    achievements,
    tutorialPrefs.claimedBonus,
    rolledOverDates,
    reconciledDates,
    dayOffDates,
    currentSystemDate,
    xpLedger,
    profile.totalXp,
    profile.level,
    profile.appOpenStreak,
    profile.currentStreak,
    syncXpAndLevel,
  ]);

  // Mark initial mount pass complete AFTER the first render's persistence effects have run
  useEffect(() => {
    mountedRef.current = true;
  }, []);

  // Active Desk Elapsed timer: timestamp-driven 1s live counter (never drifts, single clean interval)
  useEffect(() => {
    if (!layoutPrefs.deskTimer) {
      setDeskElapsedSeconds(0);
      return;
    }
    lastDeskWallTickRef.current = Date.now();
    const syncElapsed = () => {
      const nowMs = Date.now();
      const wallGapMs = nowMs - lastDeskWallTickRef.current;
      lastDeskWallTickRef.current = nowMs;
      if (isDeskLoggedIn && !isDeskTimerPaused && wallGapMs >= 2 * 3600 * 1000) {
        const gapMins = Math.round(wallGapMs / 60000);
        setIdleJumpDetectedMinutes((prev) => Math.max(prev || 0, gapMins));
        setDeskWarningDismissed(false);
      }
      setDeskElapsedSeconds(
        computeDeskElapsedSeconds(
          isDeskLoggedIn,
          deskLoginTimestamp,
          isDeskTimerPaused,
          deskPausedAt,
          deskAccumulatedPausedMs,
          nowMs
        )
      );
    };

    syncElapsed();
    if (!isDeskLoggedIn || !deskLoginTimestamp || isDeskTimerPaused) {
      return;
    }

    const interval = window.setInterval(syncElapsed, 1000);
    const onWakeCheck = () => {
      if (document.visibilityState === 'visible') syncElapsed();
    };
    window.addEventListener('focus', syncElapsed);
    document.addEventListener('visibilitychange', onWakeCheck);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', syncElapsed);
      document.removeEventListener('visibilitychange', onWakeCheck);
    };
  }, [
    layoutPrefs.deskTimer,
    isDeskLoggedIn,
    deskLoginTimestamp,
    isDeskTimerPaused,
    deskPausedAt,
    deskAccumulatedPausedMs,
  ]);

  // Active session timer ticker based on real timestamp delta minus paused duration
  useEffect(() => {
    if (!activeSession) {
      setActiveSeconds(0);
      return;
    }
    const updateTick = () => {
      setActiveSeconds(Math.floor(getSessionElapsedMs(activeSession) / 1000));
    };
    updateTick();
    if (activeSession.isPaused) return;
    const interval = setInterval(updateTick, 1000);
    return () => clearInterval(interval);
  }, [activeSession]);

  // Selected date's aggregated study, break, and sleep minutes (respecting session assignedDate)
  const { studyMinutesToday, breakMinutesToday, sleepMinutesToday } = useMemo(() => {
    let study = 0;
    let brk = 0;
    let sleep = 0;
    entries.forEach((e) => {
      if (isEntryOnLocalDate(e, selectedDate)) {
        if (e.type === 'study' || e.type === 'content') {
          study += e.durationMinutes || 0;
        } else if (e.type === 'break') {
          brk += e.durationMinutes || 0;
        } else if (e.type === 'sleep') {
          sleep += e.durationMinutes || 0;
        }
      }
    });
    return { studyMinutesToday: study, breakMinutesToday: brk, sleepMinutesToday: sleep };
  }, [entries, selectedDate]);

  // Deficit and Surplus for selected date (6h / 2h rules apply only in Bank Mode)
  const isBankMode = studyGameState.activeMode === 'bank';
  useEffect(() => {
    if (!isBankMode && currentTab === 'vault') {
      setCurrentTab('desk');
    }
  }, [isBankMode, currentTab]);
  const BASE_STUDY_TARGET = BASE_STUDY_TARGET_MINUTES; // 6h (360m)
  const BASE_BREAK_QUOTA = BASE_BREAK_QUOTA_MINUTES; // 2h (120m)
  const effectiveStudyTarget = BASE_STUDY_TARGET + studyDeficitCarryForwardMinutes;
  const studyDeficitMinutes = isBankMode ? Math.max(0, effectiveStudyTarget - studyMinutesToday) : 0;
  const breakSurplusMinutes = isBankMode ? Math.max(0, BASE_BREAK_QUOTA - breakMinutesToday) : 0;
  const dateNavigatorGoalLabel = useMemo(
    () =>
      getDateNavigatorGoalLabel(
        studyGameState,
        isFreeDay(selectedDate, dayOffDates),
        selectedDate
      ),
    [studyGameState, selectedDate, dayOffDates]
  );

  // Sync Pomodoro cycle date & Kaizen confirmation prompt cleanly on calendar date / study change
  useEffect(() => {
    if (!isHydrated) return;
    setStudyGameState((prev) => syncPomodoroCycleDate(prev, currentSystemDate));
  }, [isHydrated, currentSystemDate]);

  useEffect(() => {
    if (!isHydrated || studyGameState.activeMode !== 'kaizen') return;
    const todayCompletedMins = entries.reduce((sum, e) => {
      if (!isEntryOnLocalDate(e, currentSystemDate)) return sum;
      if (e.type === 'study' || e.type === 'content') {
        return sum + (e.durationMinutes || 0);
      }
      return sum;
    }, 0);
    setStudyGameState((prev) =>
      evaluateKaizenProgression(prev, currentSystemDate, todayCompletedMins)
    );
  }, [isHydrated, studyGameState.activeMode, currentSystemDate, entries]);

  // Track current system local calendar date (00:00 detection & window focus)
  useEffect(() => {
    const syncSystemDate = () => {
      const ymd = formatLocalYMD(new Date());
      setCurrentSystemDate((prev) => (prev === ymd ? prev : ymd));
    };
    const interval = window.setInterval(syncSystemDate, 15000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncSystemDate();
    };
    window.addEventListener('focus', syncSystemDate);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', syncSystemDate);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Detect if previous calendar day's Desk Timer is still open across midnight
  const openDeskOriginDate = useMemo(() => {
    if (!layoutPrefs.deskTimer) return null;
    const origin = getDeskOriginDate(isDeskLoggedIn, deskLoginTimestamp);
    if (
      origin &&
      origin < currentSystemDate &&
      !rolledOverDates.includes(origin) &&
      !reconciledDates.includes(origin)
    ) {
      return origin;
    }
    return null;
  }, [
    layoutPrefs.deskTimer,
    isDeskLoggedIn,
    deskLoginTimestamp,
    currentSystemDate,
    rolledOverDates,
    reconciledDates,
  ]);

  // Session-aware Daily Rollover:
  // Only rolls over past activeDate -> currentSystemDate when NO active session AND NO unclosed
  // previous-day Desk Timer is running.
  useEffect(() => {
    if (!isHydrated) return;
    if (activeSession) return;
    if (openDeskOriginDate) {
      if (activeDate !== openDeskOriginDate) {
        setActiveDate(openDeskOriginDate);
      }
      return;
    }
    if (!activeDate || activeDate >= currentSystemDate) return;

    const rollover = processDailyRollover({
      fromDate: activeDate,
      toDate: currentSystemDate,
      entries,
      vaultEntries,
      carriedDates,
      rolledOverDates,
      reconciledDates,
      dayOffDates,
      pendingStudyDecisions,
      studyDeficitCarryForwardMinutes,
      bankedCarryForwardMinutes,
      activeSession: null,
      isDeskLoggedIn,
      deskLoginTimestamp,
      isDeskTimerPaused,
      deskPausedAt,
      deskAccumulatedPausedMs,
      deskEnabled: layoutPrefs.deskTimer,
      breakBankEnabled: layoutPrefs.breakBank,
      studyQuotaCarryForwardEnabled: isBankMode,
    });

    if (!rollover.didRollover) return;

    if (rollover.nextEntries !== entries) {
      setEntries(rollover.nextEntries);
    }
    if (rollover.nextDeskLoginTimestamp !== deskLoginTimestamp) {
      setDeskLoginTimestamp(rollover.nextDeskLoginTimestamp);
    }
    if (rollover.nextDeskPausedAt !== deskPausedAt) {
      setDeskPausedAt(rollover.nextDeskPausedAt);
    }
    if (rollover.nextDeskAccumulatedPausedMs !== deskAccumulatedPausedMs) {
      setDeskAccumulatedPausedMs(rollover.nextDeskAccumulatedPausedMs);
    }
    setStudyDeficitCarryForwardMinutes(rollover.nextStudyDeficitCarryForwardMinutes);
    setBankedCarryForwardMinutes(0);
    setCarriedDates(rollover.nextCarriedDates);
    setRolledOverDates(rollover.nextRolledOverDates);
    setPendingStudyDecisions(
      expireOldPendingDecisions(rollover.nextPendingStudyDecisions, currentSystemDate, 7)
    );
    setLastRolloverDate(rollover.nextLastRolloverDate);
    setActiveDate(rollover.nextActiveDate);
    setSelectedDate((prev) => (prev === activeDate ? rollover.nextActiveDate : prev));
  }, [
    isHydrated,
    activeSession,
    activeDate,
    currentSystemDate,
    entries,
    vaultEntries,
    carriedDates,
    rolledOverDates,
    reconciledDates,
    dayOffDates,
    pendingStudyDecisions,
    studyDeficitCarryForwardMinutes,
    bankedCarryForwardMinutes,
    isDeskLoggedIn,
    deskLoginTimestamp,
    isDeskTimerPaused,
    deskPausedAt,
    deskAccumulatedPausedMs,
    openDeskOriginDate,
    layoutPrefs.deskTimer,
    layoutPrefs.breakBank,
    isBankMode,
  ]);

  // Guarded Vault Compaction: never deletes anything until user confirms once
  useEffect(() => {
    if (!isHydrated || !layoutPrefs.vaultAutoSummarize) {
      setVaultCompactPrompt(null);
      return;
    }

    const result = compactVaultEntries(vaultEntries, vaultWeeklySummaries, currentSystemDate);
    if (result.compactedCount === 0) {
      setVaultCompactPrompt(null);
      if (result.didChange) {
        setVaultWeeklySummaries(result.nextSummaries);
      }
      return;
    }

    if (hasConfirmedVaultCompaction()) {
      setVaultCompactPrompt(null);
      setVaultEntries(result.nextEntries);
      setVaultWeeklySummaries(result.nextSummaries);
      return;
    }

    if (!isVaultCompactionSnoozed()) {
      setVaultCompactPrompt({
        entryCount: result.compactedCount,
        weeksCount: result.compactedWeeksCount,
        totalHours: result.compactedHoursTotal,
      });
    }
  }, [
    isHydrated,
    activeDate,
    currentSystemDate,
    vaultEntries,
    vaultWeeklySummaries,
    layoutPrefs.vaultAutoSummarize,
  ]);

  const handleConfirmVaultCompaction = () => {
    playEarnedChime();
    markVaultCompactionConfirmed();
    const result = compactVaultEntries(vaultEntries, vaultWeeklySummaries, currentSystemDate);
    setVaultCompactPrompt(null);
    if (result.didChange) {
      setVaultEntries(result.nextEntries);
      setVaultWeeklySummaries(result.nextSummaries);
    }
  };

  const handleSnoozeVaultCompaction = () => {
    playDeskClick();
    snoozeVaultCompaction24h();
    setVaultCompactPrompt(null);
  };

  // Kaira Weekly Review: generate one finalized snapshot per completed week without duplicates
  const effectiveWeeklyStudyTargetMinutes = useMemo(
    () => getCustomDailyTargetMinutes(studyGameState) || BASE_STUDY_TARGET_MINUTES,
    [studyGameState]
  );

  useEffect(() => {
    if (!isHydrated) return;
    setWeeklyReviewState((prev) => {
      const synced = syncCompletedWeeklyReviews({
        existingState: prev,
        entries,
        habits,
        todayYmd: currentSystemDate,
        dayOffDates,
        dailyStudyTargetMinutes: effectiveWeeklyStudyTargetMinutes,
        visibility: activityVisibility,
      });
      return synced.didChange ? synced.nextState : prev;
    });
  }, [
    isHydrated,
    entries,
    habits,
    currentSystemDate,
    dayOffDates,
    effectiveWeeklyStudyTargetMinutes,
    activityVisibility,
  ]);

  const currentWeekPreview = useMemo(
    () =>
      buildCurrentWeekPreviewSnapshot({
        todayYmd: currentSystemDate,
        entries,
        habits,
        dayOffDates,
        dailyStudyTargetMinutes: effectiveWeeklyStudyTargetMinutes,
        visibility: activityVisibility,
      }),
    [
      currentSystemDate,
      entries,
      habits,
      dayOffDates,
      effectiveWeeklyStudyTargetMinutes,
      activityVisibility,
    ]
  );

  const latestCompletedReview = weeklyReviewState.reviews[0] || null;
  const hasUnseenWeeklyReview = Boolean(
    latestCompletedReview &&
      !weeklyReviewState.seenWeekStarts.includes(latestCompletedReview.weekStart)
  );

  const handleOpenWeeklyReviewPresentation = (review: WeeklyReviewSnapshot) => {
    setActivePresentationReview(review);
    if (!review.isPreview) {
      setWeeklyReviewState((prev) => markWeeklyReviewSeen(prev, review.weekStart));
    }
  };

  const handleFinishWeeklyReviewPresentation = (review: WeeklyReviewSnapshot) => {
    if (!review.isPreview) {
      setWeeklyReviewState((prev) => markWeeklyReviewSeen(prev, review.weekStart));
    }
  };

  const handleDeleteWeeklyReview = (weekStart: string) => {
    const res = deleteWeeklyReviewFromStore(weeklyReviewState, weekStart);
    if (!res.deletedReview) return;
    setWeeklyReviewState(res.nextState);
    setRecentlyDeletedReview(res.deletedReview);
  };

  const handleUndoDeleteWeeklyReview = () => {
    if (!recentlyDeletedReview) return;
    const restored = recentlyDeletedReview;
    setWeeklyReviewState((prev) => undoDeleteWeeklyReviewInStore(prev, restored));
    setRecentlyDeletedReview(null);
  };

  // Fallbacks when hidden sections make active filters or tabs invalid
  useEffect(() => {
    if (!layoutPrefs.achievements && currentTab === 'achievements') {
      setCurrentTab('desk');
    }
  }, [layoutPrefs.achievements, currentTab]);

  useEffect(() => {
    const isFilterHidden = (filterId: ActivityFilterId | null): boolean => {
      if (!filterId || filterId === 'all' || filterId === 'study') return false;
      if (filterId === 'desk') return !layoutPrefs.deskTimer;
      if (filterId === 'break') return !layoutPrefs.breakBank;
      if (filterId === 'sleep') return !layoutPrefs.sleep;
      if (filterId === 'life') return !layoutPrefs.life;
      if (filterId.startsWith('habit:')) return !layoutPrefs.habits;
      return false;
    };

    if (isFilterHidden(progressActivityFilter)) {
      setProgressActivityFilter('all');
    }
    if (progressModalActivity && isFilterHidden(progressModalActivity)) {
      setProgressModalActivity(null);
    }
  }, [
    layoutPrefs.deskTimer,
    layoutPrefs.breakBank,
    layoutPrefs.sleep,
    layoutPrefs.life,
    layoutPrefs.habits,
    progressActivityFilter,
    progressModalActivity,
  ]);

  // Check latest Sleep entry logged on selectedDate
  const todaySleepEntry = useMemo(() => {
    const matches = entries.filter(
      (e) => e.type === 'sleep' && isEntryOnLocalDate(e, selectedDate)
    );
    return matches.length > 0 ? matches[matches.length - 1] : undefined;
  }, [entries, selectedDate]);

  // Last logged entry for selectedDate (used for quick undo)
  const lastLoggedEntry = useMemo(() => {
    const todayList = entries.filter((e) => isEntryOnLocalDate(e, selectedDate));
    return todayList.length > 0 ? todayList[todayList.length - 1] : null;
  }, [entries, selectedDate]);

  // Expire pending study decisions older than 7 days when system date changes (never touches Vault or historical entries)
  useEffect(() => {
    if (!isHydrated) return;
    setPendingStudyDecisions((prev) => {
      const next = expireOldPendingDecisions(prev, currentSystemDate, 7);
      return next.length === prev.length ? prev : next;
    });
  }, [isHydrated, currentSystemDate]);

  // Dynamic audit of previous weekdays over a 7-day lookback window (Bank Mode only)
  const unreconciledDays = useMemo<UnreconciledPastDay[]>(() => {
    if (!isBankMode) return [];
    const todayAnchor = parseLocalYmd(currentSystemDate);
    const pendingDateSet = new Set(pendingStudyDecisions.map((d) => d.date));

    // Respect user's first active day so brand-new users aren't asked about days before they joined
    let firstActiveYmd = currentSystemDate;
    if (profile.createdAt) {
      const createdDate = new Date(profile.createdAt);
      if (!Number.isNaN(createdDate.getTime())) {
        const createdYmd = formatLocalYMD(createdDate);
        if (createdYmd < firstActiveYmd) firstActiveYmd = createdYmd;
      }
    }
    for (const e of entries) {
      const assigned = getEntryAssignedDate(e);
      if (assigned && assigned < firstActiveYmd) {
        firstActiveYmd = assigned;
      }
    }

    const pastWeekdays: Array<{ date: string; dayLabel: string }> = [];

    for (let offset = 7; offset >= 1; offset--) {
      const d = new Date(todayAnchor);
      d.setDate(todayAnchor.getDate() - offset);
      const ymd = formatLocalYMD(d);
      const dow = d.getDay();
      if (dow >= 1 && dow <= 5 && ymd >= firstActiveYmd && ymd < currentSystemDate) {
        pastWeekdays.push({
          date: ymd,
          dayLabel: d.toLocaleDateString('en-US', {
            weekday: 'long',
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          }),
        });
      }
    }

    const results: UnreconciledPastDay[] = [];

    for (const item of pastWeekdays) {
      if (isFreeDay(item.date, dayOffDates)) continue;
      if (pendingDateSet.has(item.date)) continue;
      const isVaulted = vaultEntries.some((v) => v.date === item.date);
      const isCarried = carriedDates.includes(item.date);
      const isReconciled = reconciledDates.includes(item.date);

      if (!isVaulted && !isCarried && !isReconciled) {
        let loggedStudy = 0;
        entries.forEach((e) => {
          if (isEntryOnLocalDate(e, item.date)) {
            if (e.type === 'study' || e.type === 'content') {
              loggedStudy += e.durationMinutes || 0;
            }
          }
        });

        if (loggedStudy < BASE_STUDY_TARGET) {
          results.push({
            date: item.date,
            dayLabel: item.dayLabel,
            loggedStudyMinutes: loggedStudy,
            studyQuotaMinutes: BASE_STUDY_TARGET,
            deficitMinutes: BASE_STUDY_TARGET - loggedStudy,
          });
        }
      }
    }

    return results;
  }, [
    isBankMode,
    entries,
    vaultEntries,
    carriedDates,
    reconciledDates,
    dayOffDates,
    pendingStudyDecisions,
    currentSystemDate,
    profile.createdAt,
  ]);

  // Unified pending + derived next-day study decision items for Yesterday check, banner & Vault (Bank Mode only)
  const decisionItems = useMemo<StudyDecisionItem[]>(() => {
    if (!isBankMode) return [];
    const items: StudyDecisionItem[] = [];
    const seenDates = new Set<string>();

    for (const p of pendingStudyDecisions) {
      if (p.date >= currentSystemDate || p.deficitMinutes <= 0) continue;
      if (isFreeDay(p.date, dayOffDates)) continue;
      if (seenDates.has(p.date)) continue;
      seenDates.add(p.date);

      let loggedStudy = 0;
      entries.forEach((e) => {
        if (isEntryOnLocalDate(e, p.date) && (e.type === 'study' || e.type === 'content')) {
          loggedStudy += e.durationMinutes || 0;
        }
      });

      const d = parseLocalYmd(p.date);
      const dayLabel = d.toLocaleDateString('en-US', {
        weekday: 'long',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });

      items.push({
        date: p.date,
        dayLabel,
        loggedStudyMinutes: loggedStudy,
        studyQuotaMinutes: BASE_STUDY_TARGET,
        deficitMinutes: p.deficitMinutes,
        origin: 'pending',
      });
    }

    for (const d of unreconciledDays) {
      if (seenDates.has(d.date)) continue;
      seenDates.add(d.date);
      items.push({
        ...d,
        origin: 'derived',
      });
    }

    return items.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }, [isBankMode, pendingStudyDecisions, unreconciledDays, entries, dayOffDates, currentSystemDate]);

  // Next-day automatic quota check: opens ONCE per calendar day (including after midnight rollover)
  useEffect(() => {
    if (!isHydrated || decisionItems.length === 0) return;
    if (
      isDayCloseOpen ||
      isWrapUpOpen ||
      isWhatsNewOpen ||
      isTutorialOpen ||
      isSettingsOpen ||
      isAccountOpen ||
      motivationModalState.isOpen ||
      !!vaultCompactPrompt ||
      !!openDeskOriginDate
    ) {
      return;
    }

    try {
      if (localStorage.getItem('ptt_yesterday_check_shown_date_v1') === currentSystemDate) {
        return;
      }
      localStorage.setItem('ptt_yesterday_check_shown_date_v1', currentSystemDate);
    } catch {
      // ignore storage errors
    }

    setIsDayCloseOpen(true);
  }, [
    isHydrated,
    decisionItems,
    currentSystemDate,
    isDayCloseOpen,
    isWrapUpOpen,
    isWhatsNewOpen,
    isTutorialOpen,
    isSettingsOpen,
    isAccountOpen,
    motivationModalState.isOpen,
    vaultCompactPrompt,
    openDeskOriginDate,
  ]);

  // Archive past unlogged day deficit directly into local Vault of Lost Time (strict guard: date < currentSystemDate)
  const handleVaultPastDay = (day: UnreconciledPastDay, customReason?: string) => {
    if (day.date >= currentSystemDate || day.deficitMinutes <= 0) return;
    const lostHours = Math.round((day.deficitMinutes / 60) * 10) / 10;
    const nowIso = new Date().toISOString();
    const vaultItem: VaultEntry = {
      id: `local_v_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      userId: 'local_desktop_user',
      date: day.date,
      hoursLost: lostHours,
      type: 'unreconciled_study_debt',
      note:
        customReason ||
        `Unlogged study deficit from ${day.dayLabel} archived to Vault of Lost Time.`,
      createdAt: nowIso,
    };
    setVaultEntries((prev) => [
      ...prev.filter((v) => !(v.date === day.date && v.type === 'unreconciled_study_debt')),
      vaultItem,
    ]);
    setReconciledDates((prev) => (prev.includes(day.date) ? prev : [...prev, day.date]));
    setRolledOverDates((prev) => (prev.includes(day.date) ? prev : [...prev, day.date]));
  };

  const handleCarryForwardPastDay = (day: UnreconciledPastDay) => {
    if (day.date >= currentSystemDate || day.deficitMinutes <= 0) return;
    setStudyDeficitCarryForwardMinutes((prev) => prev + day.deficitMinutes);
    setCarriedDates((prev) => (prev.includes(day.date) ? prev : [...prev, day.date]));
    setReconciledDates((prev) => (prev.includes(day.date) ? prev : [...prev, day.date]));
    setRolledOverDates((prev) => (prev.includes(day.date) ? prev : [...prev, day.date]));
    playEarnedChime();
  };

  const handleKeepCarriedDecision = (item: StudyDecisionItem, reason?: string) => {
    if (item.origin === 'pending') {
      const res = resolvePendingStudyDecision({
        date: item.date,
        action: 'keep',
        reason,
        todayYmd: currentSystemDate,
        pendingStudyDecisions,
        studyDeficitCarryForwardMinutes,
        vaultEntries,
        reconciledDates,
        rolledOverDates,
        carriedDates,
      });
      setPendingStudyDecisions(res.nextPendingStudyDecisions);
      setStudyDeficitCarryForwardMinutes(res.nextStudyDeficitCarryForwardMinutes);
      setVaultEntries(res.nextVaultEntries);
      setReconciledDates(res.nextReconciledDates);
      setRolledOverDates(res.nextRolledOverDates);
      setCarriedDates(res.nextCarriedDates);
    } else {
      handleCarryForwardPastDay(item);
    }
  };

  const handleVaultDecision = (item: StudyDecisionItem, reason?: string) => {
    if (item.origin === 'pending') {
      const res = resolvePendingStudyDecision({
        date: item.date,
        action: 'vault',
        reason,
        todayYmd: currentSystemDate,
        pendingStudyDecisions,
        studyDeficitCarryForwardMinutes,
        vaultEntries,
        reconciledDates,
        rolledOverDates,
        carriedDates,
      });
      setPendingStudyDecisions(res.nextPendingStudyDecisions);
      setStudyDeficitCarryForwardMinutes(res.nextStudyDeficitCarryForwardMinutes);
      setVaultEntries(res.nextVaultEntries);
      setReconciledDates(res.nextReconciledDates);
      setRolledOverDates(res.nextRolledOverDates);
      setCarriedDates(res.nextCarriedDates);
    } else {
      handleVaultPastDay(item, reason);
    }
  };

  const handleApplyAllDecisions = (action: 'keep' | 'vault') => {
    let nextPending = [...pendingStudyDecisions];
    let nextCarry = studyDeficitCarryForwardMinutes;
    let nextVault = [...vaultEntries];
    let nextReconciled = [...reconciledDates];
    let nextRolledOver = [...rolledOverDates];
    let nextCarried = [...carriedDates];

    for (const item of decisionItems) {
      if (item.origin === 'pending') {
        const res = resolvePendingStudyDecision({
          date: item.date,
          action,
          todayYmd: currentSystemDate,
          pendingStudyDecisions: nextPending,
          studyDeficitCarryForwardMinutes: nextCarry,
          vaultEntries: nextVault,
          reconciledDates: nextReconciled,
          rolledOverDates: nextRolledOver,
          carriedDates: nextCarried,
        });
        nextPending = res.nextPendingStudyDecisions;
        nextCarry = res.nextStudyDeficitCarryForwardMinutes;
        nextVault = res.nextVaultEntries;
        nextReconciled = res.nextReconciledDates;
        nextRolledOver = res.nextRolledOverDates;
        nextCarried = res.nextCarriedDates;
      } else if (item.date < currentSystemDate && item.deficitMinutes > 0) {
        if (action === 'keep') {
          nextCarry += item.deficitMinutes;
          if (!nextCarried.includes(item.date)) nextCarried.push(item.date);
        } else {
          const lostHours = Math.round((item.deficitMinutes / 60) * 10) / 10;
          const nowIso = new Date().toISOString();
          nextVault = [
            ...nextVault.filter(
              (v) => !(v.date === item.date && v.type === 'unreconciled_study_debt')
            ),
            {
              id: `local_v_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              userId: 'local_desktop_user',
              date: item.date,
              hoursLost: lostHours,
              type: 'unreconciled_study_debt',
              note: `Unlogged study deficit from ${item.dayLabel} archived to Vault of Lost Time.`,
              createdAt: nowIso,
            },
          ];
        }
        if (!nextReconciled.includes(item.date)) nextReconciled.push(item.date);
        if (!nextRolledOver.includes(item.date)) nextRolledOver.push(item.date);
      }
    }

    setPendingStudyDecisions(nextPending);
    setStudyDeficitCarryForwardMinutes(nextCarry);
    setVaultEntries(nextVault);
    setReconciledDates(nextReconciled);
    setRolledOverDates(nextRolledOver);
    setCarriedDates(nextCarried);
    setIsDayCloseOpen(false);
  };

  // Explicit "Reopen today" button handler (only after inline confirmation in Vault)
  const handleReopenTodayVaultEntry = (entry: VaultEntry) => {
    setVaultEntries((prev) => prev.filter((v) => v.id !== entry.id));
    setReconciledDates((prev) => prev.filter((d) => d !== entry.date));
    setRolledOverDates((prev) => prev.filter((d) => d !== entry.date));
    setCarriedDates((prev) => prev.filter((d) => d !== entry.date));
  };

  // Reclaim archived Vault entry: write reason & carry forward lost hours into Study Quota
  const handleCarryForwardVaultEntry = (entry: VaultEntry, _reason: string) => {
    const minutesToCarry = Math.max(0, Math.round((entry.hoursLost || 0) * 60));
    setStudyDeficitCarryForwardMinutes((prev) => prev + minutesToCarry);
    setCarriedDates((prev) => (prev.includes(entry.date) ? prev : [...prev, entry.date]));
    setVaultEntries((prev) => prev.filter((v) => v.id !== entry.id));
    playEarnedChime();
  };

  // Update reason note on an archived Vault entry
  const handleUpdateVaultNote = (entryId: string, newReason: string) => {
    setVaultEntries((prev) =>
      prev.map((v) => (v.id === entryId ? { ...v, note: newReason } : v))
    );
  };

  // Stop Session XP is settled deterministically via reconcileXpLedger (no direct addXp mutation)
  const awardXpForSession = (_session: ActiveSession, _elapsedMins: number) => {};

  const handleSelectStudyGameMode = (modeId: StudyGameModeId) => {
    const res = selectStudyGameMode(studyGameState, modeId);
    setStudyGameState(res.nextState);
    if (res.shouldShowGuide) {
      setGuideModalModeId(modeId);
    }
  };

  const handleCloseStudyModeGuide = (markSeen = true) => {
    if (markSeen && guideModalModeId) {
      setStudyGameState((prev) => markModeGuideSeen(prev, guideModalModeId));
    }
    setGuideModalModeId(null);
  };

  // Start Session (safely finalizes any previous running session & processes pending rollover first)
  const handleStartSession = (
    type: EntryType,
    topic?: string,
    habitId?: string,
    modeOptions?: {
      plannedDurationMinutes?: number;
      plannedDurationSeconds?: number;
      blockTargetMinutes?: number;
      gameMode?: StudyGameModeId;
      gamePhase?: 'focus' | 'short_break' | 'long_break' | 'reflection';
      reviewTopicId?: string;
    }
  ) => {
    if (type === 'break' && !layoutPrefsRef.current.breakBank) return;
    if (type === 'desk' && !layoutPrefsRef.current.deskTimer) return;
    const now = new Date();
    const todayYmd = formatLocalYMD(now);
    let workingEntries = entries;
    let workingStudyDeficit = studyDeficitCarryForwardMinutes;
    let workingBankedCarry = bankedCarryForwardMinutes;
    let workingCarriedDates = carriedDates;
    let workingRolledOverDates = rolledOverDates;
    let workingDeskLoginTs = deskLoginTimestamp;
    let workingDeskPausedAt = deskPausedAt;
    let workingDeskPausedMs = deskAccumulatedPausedMs;
    let workingActiveDate = activeDate;

    if (activeSession) {
      const completedEntry = buildCompletedEntryFromSession(activeSession, now);
      workingEntries = [...workingEntries, completedEntry].sort(
        (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
      );
      awardXpForSession(activeSession, completedEntry.durationMinutes || 0);
      workingActiveDate = getSessionAssignedDate(activeSession);
      const prevElapsedSecs = getSessionElapsedMs(activeSession, now.getTime()) / 1000;
      const prevMode = activeSession.gameMode || studyGameState.activeMode;
      if (activeSession.type === 'study' || activeSession.type === 'break') {
        const phase: PomodoroPhase =
          activeSession.type === 'break'
            ? activeSession.gamePhase === 'long_break'
              ? 'long_break'
              : 'short_break'
            : 'focus';
        const plannedSecs =
          activeSession.plannedDurationSeconds && activeSession.plannedDurationSeconds > 0
            ? activeSession.plannedDurationSeconds
            : activeSession.plannedDurationMinutes
            ? activeSession.plannedDurationMinutes * 60
            : undefined;
        setStudyGameState((prev) =>
          recordStudyBlockStop(prev, {
            mode: prevMode,
            phase,
            sessionDate: workingActiveDate,
            elapsedSeconds: prevElapsedSecs,
            plannedDurationSeconds: plannedSecs,
            fullBlockTargetMinutes:
              activeSession.blockTargetMinutes || activeSession.plannedDurationMinutes,
            reviewTopicId: activeSession.reviewTopicId,
          })
        );
      }
    } else if (openDeskOriginDate && workingActiveDate > openDeskOriginDate) {
      workingActiveDate = openDeskOriginDate;
    }

    if (workingActiveDate < todayYmd) {
      const rollover = processDailyRollover({
        fromDate: workingActiveDate,
        toDate: todayYmd,
        entries: workingEntries,
        vaultEntries,
        carriedDates: workingCarriedDates,
        rolledOverDates: workingRolledOverDates,
        reconciledDates,
        dayOffDates,
        pendingStudyDecisions,
        studyDeficitCarryForwardMinutes: workingStudyDeficit,
        bankedCarryForwardMinutes: workingBankedCarry,
        activeSession: null,
        isDeskLoggedIn,
        deskLoginTimestamp: workingDeskLoginTs,
        isDeskTimerPaused,
        deskPausedAt: workingDeskPausedAt,
        deskAccumulatedPausedMs: workingDeskPausedMs,
        deskEnabled: layoutPrefsRef.current.deskTimer,
        breakBankEnabled: layoutPrefsRef.current.breakBank,
        studyQuotaCarryForwardEnabled: studyGameState.activeMode === 'bank',
        now,
      });

      workingEntries = rollover.nextEntries;
      workingActiveDate = rollover.nextActiveDate;

      if (rollover.didRollover) {
        workingStudyDeficit = rollover.nextStudyDeficitCarryForwardMinutes;
        workingBankedCarry = 0;
        workingCarriedDates = rollover.nextCarriedDates;
        workingRolledOverDates = rollover.nextRolledOverDates;
        workingDeskLoginTs = rollover.nextDeskLoginTimestamp;
        workingDeskPausedAt = rollover.nextDeskPausedAt;
        workingDeskPausedMs = rollover.nextDeskAccumulatedPausedMs;

        setStudyDeficitCarryForwardMinutes(workingStudyDeficit);
        setBankedCarryForwardMinutes(0);
        setCarriedDates(workingCarriedDates);
        setRolledOverDates(workingRolledOverDates);
        setPendingStudyDecisions(
          expireOldPendingDecisions(rollover.nextPendingStudyDecisions, todayYmd, 7)
        );
        setLastRolloverDate(rollover.nextLastRolloverDate);
        setDeskLoginTimestamp(workingDeskLoginTs);
        setDeskPausedAt(workingDeskPausedAt);
        setDeskAccumulatedPausedMs(workingDeskPausedMs);
        setActiveDate(workingActiveDate);
        setSelectedDate(workingActiveDate);
      }
    }

    if (workingEntries !== entries) {
      setEntries(workingEntries);
    }

    const sessionAssignedDate = workingActiveDate || todayYmd;
    setActiveDate(sessionAssignedDate);
    setSelectedDate(sessionAssignedDate);
    setActiveSession({
      type,
      topic:
        topic ||
        (type === 'study'
          ? 'General Study'
          : type === 'life'
          ? 'Life Activity'
          : type === 'music' || type === 'habit'
          ? 'Habit Practice'
          : 'Break'),
      ...(habitId ? { habitId } : {}),
      startTime: now.toISOString(),
      assignedDate: sessionAssignedDate,
      notes: [],
      isPaused: false,
      pausedAt: null,
      accumulatedPausedMs: 0,
      ...(modeOptions?.plannedDurationMinutes
        ? { plannedDurationMinutes: modeOptions.plannedDurationMinutes }
        : {}),
      ...(modeOptions?.plannedDurationSeconds
        ? { plannedDurationSeconds: modeOptions.plannedDurationSeconds }
        : {}),
      ...(modeOptions?.blockTargetMinutes
        ? { blockTargetMinutes: modeOptions.blockTargetMinutes }
        : {}),
      ...(modeOptions?.gameMode ? { gameMode: modeOptions.gameMode } : {}),
      ...(modeOptions?.gamePhase ? { gamePhase: modeOptions.gamePhase } : {}),
      ...(modeOptions?.reviewTopicId ? { reviewTopicId: modeOptions.reviewTopicId } : {}),
    });
    setActiveSeconds(0);
  };

  // Explicit Cancel / Discard active session (logs 0 minutes toward entries, quota, XP, or cycles)
  const handleDiscardSession = () => {
    if (!activeSession) return;
    setActiveSession(null);
    setActiveSeconds(0);
  };

  // Add a note to the active session strictly anchored to the session's original assignedDate
  const handleAddSessionNote = (noteText: string) => {
    setActiveSession((prev) => (prev ? addNoteToActiveSession(prev, noteText, new Date()) : prev));
  };

  // Pause / Resume Active Activity Session Timer
  const handlePauseSession = () => {
    setActiveSession((prev) => {
      if (!prev || prev.isPaused) return prev;
      return {
        ...prev,
        isPaused: true,
        pausedAt: new Date().toISOString(),
      };
    });
  };

  const handleResumeSession = () => {
    setActiveSession((prev) => {
      if (!prev || !prev.isPaused) return prev;
      const pausedDelta = prev.pausedAt ? Math.max(0, Date.now() - new Date(prev.pausedAt).getTime()) : 0;
      return {
        ...prev,
        isPaused: false,
        pausedAt: null,
        accumulatedPausedMs: (prev.accumulatedPausedMs || 0) + pausedDelta,
      };
    });
  };

  // Pause / Resume Active Desk Elapsed Timer
  const handleToggleDeskTimerPause = () => {
    if (!layoutPrefsRef.current.deskTimer || !isDeskLoggedIn) return;
    if (isDeskTimerPaused) {
      const pausedDelta = deskPausedAt ? Math.max(0, Date.now() - new Date(deskPausedAt).getTime()) : 0;
      setDeskAccumulatedPausedMs((prev) => prev + pausedDelta);
      setIsDeskTimerPaused(false);
      setDeskPausedAt(null);
    } else {
      const pauseNowIso = new Date().toISOString();
      setIsDeskTimerPaused(true);
      setDeskPausedAt(pauseNowIso);
    }
  };

  // Fix Session (Option C): subtract away/blank minutes cleanly, clamped strictly to current session time
  const handleTrimDeskMinutes = (minutes: number) => {
    if (!layoutPrefsRef.current.deskTimer || !isDeskLoggedIn || !deskLoginTimestamp || !Number.isFinite(minutes) || minutes <= 0) return;
    const loginMs = new Date(deskLoginTimestamp).getTime();
    if (!Number.isFinite(loginMs)) return;
    const effectiveEndMs =
      isDeskTimerPaused && deskPausedAt ? new Date(deskPausedAt).getTime() : Date.now();
    const safePaused = Math.max(0, deskAccumulatedPausedMs || 0);
    const currentActiveMs = Math.max(0, effectiveEndMs - loginMs - safePaused);
    const requestedTrimMs = Math.round(minutes * 60000);
    if (requestedTrimMs > currentActiveMs) return;
    setDeskAccumulatedPausedMs(safePaused + requestedTrimMs);
    setIdleJumpDetectedMinutes(null);
    setDeskWarningDismissed(true);
  };

  // Fix Session (Option A): correct start date/time of the open desk session and recalculate immediately
  const handleAdjustDeskStartTime = (newStartIso: string) => {
    if (!layoutPrefsRef.current.deskTimer || !isDeskLoggedIn) return;
    const newStartMs = new Date(newStartIso).getTime();
    if (!Number.isFinite(newStartMs)) return;
    const effectiveEndMs =
      isDeskTimerPaused && deskPausedAt ? new Date(deskPausedAt).getTime() : Date.now();
    if (newStartMs > effectiveEndMs) return;

    const nextPausedAt =
      isDeskTimerPaused && deskPausedAt && new Date(deskPausedAt).getTime() < newStartMs
        ? newStartIso
        : deskPausedAt;
    const maxAllowedPaused = Math.max(0, effectiveEndMs - newStartMs);
    const nextAccumulatedPaused =
      deskAccumulatedPausedMs > maxAllowedPaused ? 0 : Math.max(0, deskAccumulatedPausedMs);

    setDeskLoginTimestamp(newStartIso);
    if (nextPausedAt !== deskPausedAt) {
      setDeskPausedAt(nextPausedAt);
    }
    if (nextAccumulatedPaused !== deskAccumulatedPausedMs) {
      setDeskAccumulatedPausedMs(nextAccumulatedPaused);
    }
    setIdleJumpDetectedMinutes(null);
    setDeskWarningDismissed(false);
  };

  // Fix Session (Option B): end open Desk session retroactively at chosen past timestamp (isolated from Study/Break)
  const handleCheckoutDeskAtCustomTime = (endIso: string) => {
    if (!layoutPrefsRef.current.deskTimer || !isDeskLoggedIn || !deskLoginTimestamp) return;
    const endDate = new Date(endIso);
    const loginDate = new Date(deskLoginTimestamp);
    if (isNaN(endDate.getTime()) || isNaN(loginDate.getTime())) return;
    if (endDate.getTime() <= loginDate.getTime() || endDate.getTime() > Date.now()) return;

    const now = new Date();
    const deskAssignedDate = formatLocalYMD(loginDate);
    const effectivePauseMs = Math.min(
      Math.max(0, deskAccumulatedPausedMs || 0),
      Math.max(0, endDate.getTime() - loginDate.getTime())
    );
    const elapsedMs = Math.max(0, endDate.getTime() - loginDate.getTime() - effectivePauseMs);
    const deskMins = Math.max(1, Math.round(elapsedMs / 60000));

    const deskEntry: TimeEntry = {
      id: `local_desk_${Date.now()}`,
      userId: 'local_desktop_user',
      type: 'desk',
      action: 'stop',
      topic: 'Active Desk Time',
      startTime: deskLoginTimestamp,
      endTime: endIso,
      durationMinutes: deskMins,
      assignedDate: deskAssignedDate,
      source: 'manual',
      createdAt: now.toISOString(),
    };

    const stopBoundaryEntry: TimeEntry = {
      id: `local_boundary_${Date.now()}_stop`,
      userId: 'local_desktop_user',
      type: 'day_boundary',
      action: 'stop',
      topic: 'Desk Logout (Recovered)',
      startTime: endIso,
      endTime: endIso,
      durationMinutes: 0,
      assignedDate: deskAssignedDate,
      source: 'manual',
      createdAt: now.toISOString(),
    };

    setEntries((prev) =>
      [...prev, deskEntry, stopBoundaryEntry].sort(
        (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
      )
    );

    setIsDeskLoggedIn(false);
    setIsDeskTimerPaused(false);
    setDeskPausedAt(null);
    setDeskAccumulatedPausedMs(0);
    setDeskElapsedSeconds(0);
    setIdleJumpDetectedMinutes(null);
    setDeskWarningDismissed(false);
    playEarnedChime();
  };

  // Retroactively log non-study Life / Leisure activity ("I already watched TV for 1.5h")
  const handleLogLifeActivity = (options: { topic: string; durationMinutes: number }) => {
    const mins = Math.max(1, options.durationMinutes);
    const now = new Date();
    const writeDate = getEffectiveWriteDate(activeSession, selectedDate, openDeskOriginDate);
    const isCurrentCalendarWrite = writeDate === formatLocalYMD(now);

    const endD = isCurrentCalendarWrite || activeSession ? now : new Date(`${writeDate}T20:00:00`);
    const startD = new Date(endD.getTime() - mins * 60000);

    const newEntry: TimeEntry = {
      id: `local_life_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      userId: 'local_desktop_user',
      type: 'life',
      action: 'stop',
      topic: options.topic,
      startTime: startD.toISOString(),
      endTime: endD.toISOString(),
      durationMinutes: mins,
      assignedDate: writeDate,
      source: 'shortcode',
      createdAt: now.toISOString(),
    };

    setEntries((prev) =>
      [...prev, newEntry].sort(
        (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
      )
    );
  };

  // Explicit Reset to Today for users keeping Yesterday's Desk Timer open past midnight
  const handleResetOpenDeskToToday = () => {
    const now = new Date();
    const todayYmd = formatLocalYMD(now);
    const fromDate = openDeskOriginDate || activeDate;

    let workingEntries = entries;
    if (activeSession) {
      const completedEntry = buildCompletedEntryFromSession(activeSession, now);
      workingEntries = [...entries, completedEntry].sort(
        (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
      );
      awardXpForSession(activeSession, completedEntry.durationMinutes || 0);
      setActiveSession(null);
      setActiveSeconds(0);
    }

    if (fromDate < todayYmd) {
      const rollover = processDailyRollover({
        fromDate,
        toDate: todayYmd,
        entries: workingEntries,
        vaultEntries,
        carriedDates,
        rolledOverDates,
        reconciledDates,
        dayOffDates,
        pendingStudyDecisions,
        studyDeficitCarryForwardMinutes,
        bankedCarryForwardMinutes,
        activeSession: null,
        isDeskLoggedIn,
        deskLoginTimestamp,
        isDeskTimerPaused,
        deskPausedAt,
        deskAccumulatedPausedMs,
        forceCloseOpenDesk: true,
        deskEnabled: layoutPrefsRef.current.deskTimer,
        breakBankEnabled: layoutPrefsRef.current.breakBank,
        studyQuotaCarryForwardEnabled: studyGameState.activeMode === 'bank',
        now,
      });

      setEntries(rollover.nextEntries);
      setDeskLoginTimestamp(rollover.nextDeskLoginTimestamp);
      setDeskPausedAt(rollover.nextDeskPausedAt);
      setDeskAccumulatedPausedMs(rollover.nextDeskAccumulatedPausedMs);
      setStudyDeficitCarryForwardMinutes(rollover.nextStudyDeficitCarryForwardMinutes);
      setBankedCarryForwardMinutes(rollover.nextBankedCarryForwardMinutes);
      setCarriedDates(rollover.nextCarriedDates);
      setRolledOverDates(rollover.nextRolledOverDates);
      setPendingStudyDecisions(
        expireOldPendingDecisions(rollover.nextPendingStudyDecisions, todayYmd, 7)
      );
      setLastRolloverDate(rollover.nextLastRolloverDate);
      setActiveDate(todayYmd);
      setSelectedDate(todayYmd);
      playEarnedChime();
    } else {
      setEntries(workingEntries);
      setActiveDate(todayYmd);
      setSelectedDate(todayYmd);
    }
  };

  // Reassign a single logged entry back 1 calendar day (e.g., 12:15 AM today -> yesterday)
  const handleReassignEntryToPrevDay = (entryId: string) => {
    const targetEntry = entries.find((e) => e.id === entryId);
    if (!targetEntry || targetEntry.type === 'day_boundary') return;

    const currentAssigned = getEntryAssignedDate(targetEntry);
    if (!currentAssigned) return;
    const prevDate = shiftYmd(currentAssigned, -1);

    const result = reassignEntriesToDate({
      entries,
      entryIds: [entryId],
      targetDate: prevDate,
      vaultEntries,
      carriedDates,
      rolledOverDates,
      reconciledDates,
      dayOffDates,
      studyDeficitCarryForwardMinutes,
    });

    if (result.reassignedCount > 0) {
      setEntries(result.nextEntries);
      setVaultEntries(result.nextVaultEntries);
      setCarriedDates(result.nextCarriedDates);
      setStudyDeficitCarryForwardMinutes(result.nextStudyDeficitCarryForwardMinutes);
      playEarnedChime();
    }
  };

  // Stop Session: saves actual elapsed duration & notes against original assignedDate, triggers mode hooks, then processes daily rollover if past midnight
  const handleStopSession = () => {
    if (!activeSession) return;
    const stoppedSession = activeSession;
    const now = new Date();
    const todayYmd = formatLocalYMD(now);
    const sessionAssignedDate = getSessionAssignedDate(stoppedSession);
    const elapsedSecs = getSessionElapsedMs(stoppedSession, now.getTime()) / 1000;
    const completedEntry = buildCompletedEntryFromSession(stoppedSession, now);

    const updatedEntries = [...entries, completedEntry].sort(
      (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
    );

    awardXpForSession(stoppedSession, completedEntry.durationMinutes || 0);
    setActiveSession(null);
    setActiveSeconds(0);

    let nextEntriesForDebt = updatedEntries;
    let nextCarriedForDebt = carriedDates;
    let nextRolledForDebt = rolledOverDates;
    let nextStudyDeficitForDebt = studyDeficitCarryForwardMinutes;

    const rolloverFromDate =
      sessionAssignedDate < todayYmd
        ? sessionAssignedDate
        : activeDate < todayYmd
        ? activeDate
        : null;

    if (rolloverFromDate) {
      const rollover = processDailyRollover({
        fromDate: rolloverFromDate,
        toDate: todayYmd,
        entries: updatedEntries,
        vaultEntries,
        carriedDates,
        rolledOverDates,
        reconciledDates,
        dayOffDates,
        pendingStudyDecisions,
        studyDeficitCarryForwardMinutes,
        bankedCarryForwardMinutes,
        activeSession: null,
        isDeskLoggedIn,
        deskLoginTimestamp,
        isDeskTimerPaused,
        deskPausedAt,
        deskAccumulatedPausedMs,
        deskEnabled: layoutPrefsRef.current.deskTimer,
        breakBankEnabled: layoutPrefsRef.current.breakBank,
        studyQuotaCarryForwardEnabled: studyGameState.activeMode === 'bank',
        now,
      });

      nextEntriesForDebt = rollover.nextEntries;
      setEntries(rollover.nextEntries);
      if (rollover.didRollover) {
        nextCarriedForDebt = rollover.nextCarriedDates;
        nextRolledForDebt = rollover.nextRolledOverDates;
        nextStudyDeficitForDebt = rollover.nextStudyDeficitCarryForwardMinutes;
        setDeskLoginTimestamp(rollover.nextDeskLoginTimestamp);
        setDeskPausedAt(rollover.nextDeskPausedAt);
        setDeskAccumulatedPausedMs(rollover.nextDeskAccumulatedPausedMs);
        setStudyDeficitCarryForwardMinutes(rollover.nextStudyDeficitCarryForwardMinutes);
        setBankedCarryForwardMinutes(rollover.nextBankedCarryForwardMinutes);
        setCarriedDates(rollover.nextCarriedDates);
        setRolledOverDates(rollover.nextRolledOverDates);
        setPendingStudyDecisions(
          expireOldPendingDecisions(rollover.nextPendingStudyDecisions, todayYmd, 7)
        );
        setLastRolloverDate(rollover.nextLastRolloverDate);
        setActiveDate(rollover.nextActiveDate);
        setSelectedDate(rollover.nextActiveDate);
      }
    } else {
      setEntries(updatedEntries);
    }

    if (
      isBankMode &&
      (completedEntry.type === 'study' || completedEntry.type === 'content')
    ) {
      const debtUpdate = reconcileStudyDebtForDate({
        targetDate: sessionAssignedDate,
        prevEntries: entries,
        nextEntries: nextEntriesForDebt,
        vaultEntries,
        carriedDates: nextCarriedForDebt,
        rolledOverDates: nextRolledForDebt,
        reconciledDates,
        dayOffDates,
        studyDeficitCarryForwardMinutes: nextStudyDeficitForDebt,
      });
      if (debtUpdate.nextVaultEntries !== vaultEntries) {
        setVaultEntries(debtUpdate.nextVaultEntries);
      }
      if (debtUpdate.nextCarriedDates !== nextCarriedForDebt) {
        setCarriedDates(debtUpdate.nextCarriedDates);
      }
      if (debtUpdate.nextStudyDeficitCarryForwardMinutes !== nextStudyDeficitForDebt) {
        setStudyDeficitCarryForwardMinutes(debtUpdate.nextStudyDeficitCarryForwardMinutes);
      }
    }

    // Mode-specific post-session hooks (preserve actual elapsed minutes above; early stop saves partial focus remainder)
    const effectiveMode = stoppedSession.gameMode || studyGameState.activeMode;
    if (stoppedSession.type === 'study' || stoppedSession.type === 'break') {
      const phase =
        stoppedSession.type === 'break'
          ? stoppedSession.gamePhase === 'long_break'
            ? 'long_break'
            : 'short_break'
          : 'focus';
      const plannedSecs =
        stoppedSession.plannedDurationSeconds && stoppedSession.plannedDurationSeconds > 0
          ? stoppedSession.plannedDurationSeconds
          : stoppedSession.plannedDurationMinutes
          ? stoppedSession.plannedDurationMinutes * 60
          : undefined;
      setStudyGameState((prev) =>
        recordStudyBlockStop(prev, {
          mode: effectiveMode,
          phase,
          sessionDate: sessionAssignedDate,
          elapsedSeconds: elapsedSecs,
          plannedDurationSeconds: plannedSecs,
          fullBlockTargetMinutes:
            stoppedSession.blockTargetMinutes || stoppedSession.plannedDurationMinutes,
          reviewTopicId: stoppedSession.reviewTopicId,
        })
      );
    }

    if (effectiveMode === 'active_recall' && stoppedSession.type === 'study') {
      setRecallPromptSignal({
        nonce: Date.now(),
        topic: stoppedSession.topic || 'General Study',
        elapsedMinutes: completedEntry.durationMinutes || 1,
      });
    } else if (
      effectiveMode === 'hansei' &&
      studyGameState.hansei.promptEndOfSession &&
      stoppedSession.type === 'study'
    ) {
      setHanseiPromptSignal({
        nonce: Date.now(),
        topic: stoppedSession.topic || 'Focus Block',
      });
    }
  };

  // Delete / Undo any logged time entry
  const handleDeleteEntry = (entryId: string) => {
    const entryToDelete = entries.find((e) => e.id === entryId);
    if (!entryToDelete) return;

    const nextEntries = entries.filter((e) => e.id !== entryId);
    setEntries(nextEntries);

    if (entryToDelete.type === 'study' || entryToDelete.type === 'content') {
      const targetDate = getEntryAssignedDate(entryToDelete);
      if (targetDate) {
        const debtUpdate = reconcileStudyDebtForDate({
          targetDate,
          prevEntries: entries,
          nextEntries,
          vaultEntries,
          carriedDates,
          rolledOverDates,
          reconciledDates,
          dayOffDates,
          studyDeficitCarryForwardMinutes,
        });
        if (debtUpdate.nextVaultEntries !== vaultEntries) {
          setVaultEntries(debtUpdate.nextVaultEntries);
        }
        if (debtUpdate.nextCarriedDates !== carriedDates) {
          setCarriedDates(debtUpdate.nextCarriedDates);
        }
        if (debtUpdate.nextStudyDeficitCarryForwardMinutes !== studyDeficitCarryForwardMinutes) {
          setStudyDeficitCarryForwardMinutes(debtUpdate.nextStudyDeficitCarryForwardMinutes);
        }
      }
    }
  };

  // Log Custom Sleep Window (Bedtime -> Wake up) strictly anchored to active writeDate
  const handleLogCustomSleep = (options: {
    startTimeIso: string;
    endTimeIso: string;
    durationMinutes: number;
    replaceExisting?: boolean;
  }) => {
    const writeDate = getEffectiveWriteDate(activeSession, selectedDate, openDeskOriginDate);
    const replaceId = options.replaceExisting && todaySleepEntry ? todaySleepEntry.id : null;

    const newEntry: TimeEntry = {
      id: `local_sleep_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      userId: 'local_desktop_user',
      type: 'sleep',
      action: 'stop',
      topic: 'Restorative Sleep',
      startTime: options.startTimeIso,
      endTime: options.endTimeIso,
      durationMinutes: options.durationMinutes,
      assignedDate: writeDate,
      source: 'manual',
      createdAt: new Date().toISOString(),
    };

    setEntries((prev) =>
      [...(replaceId ? prev.filter((e) => e.id !== replaceId) : prev), newEntry].sort(
        (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
      )
    );
    playEarnedChime();
  };

  // Save / Update Custom Habits (ensures unique habit IDs & normalized tracking modes)
  const handleSaveHabits = (newHabits: CustomHabit[]) => {
    const normalized = normalizeAndDeduplicateHabits(newHabits);
    setHabits(normalized);
    writeLocalData(STORAGE_KEYS.CUSTOM_HABITS, normalized);
  };

  // Unified Retroactive / Manual Entry Logger for Study, Break, Content, Desk, Sleep, Life, or Habits
  const handleLogPastEntry = (options: {
    type: EntryType;
    topic: string;
    startTimeIso: string;
    endTimeIso: string;
    durationMinutes: number;
    assignedDate?: string;
    note?: string;
    habitId?: string;
    trackingMode?: HabitTrackingModeType;
    habitAmount?: number;
    amount?: number;
    unit?: string;
    completedSubHabitIds?: string[];
  }) => {
    if (options.type === 'break' && !layoutPrefsRef.current.breakBank) return;
    if (options.type === 'desk' && !layoutPrefsRef.current.deskTimer) return;
    const targetDate =
      options.assignedDate || getEffectiveWriteDate(activeSession, selectedDate, openDeskOriginDate);
    const now = new Date();
    const isNonTimed =
      options.trackingMode === 'counter' ||
      options.trackingMode === 'tick' ||
      options.trackingMode === 'subhabits';
    const mins = isNonTimed ? 0 : Math.max(1, Math.round(options.durationMinutes));
    const resolvedCounterAmount = Math.max(
      1,
      Math.round(options.habitAmount ?? options.amount ?? 1)
    );
    const cleanedSubIds = Array.isArray(options.completedSubHabitIds)
      ? Array.from(new Set(options.completedSubHabitIds.filter(Boolean)))
      : [];

    const newEntry: TimeEntry = {
      id: `local_manual_${options.type}_${now.getTime()}_${Math.random().toString(36).slice(2, 6)}`,
      userId: 'local_desktop_user',
      type: options.type,
      action: isNonTimed ? 'tick' : 'stop',
      topic: options.topic,
      ...(options.habitId ? { habitId: options.habitId } : {}),
      ...(options.trackingMode ? { trackingMode: options.trackingMode } : {}),
      ...(options.trackingMode === 'counter'
        ? {
            habitAmount: resolvedCounterAmount,
            unit: (options.unit || 'times').trim() || 'times',
          }
        : {}),
      ...(options.trackingMode === 'subhabits'
        ? { completedSubHabitIds: cleanedSubIds }
        : {}),
      startTime: options.startTimeIso,
      endTime: isNonTimed ? options.startTimeIso : options.endTimeIso,
      durationMinutes: mins,
      assignedDate: targetDate,
      ...(options.note ? { note: options.note } : {}),
      source: 'manual',
      createdAt: now.toISOString(),
    };

    const nextEntries = [...entries, newEntry].sort(
      (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
    );
    setEntries(nextEntries);

    if (options.type === 'study' || options.type === 'content') {
      const debtUpdate = reconcileStudyDebtForDate({
        targetDate,
        prevEntries: entries,
        nextEntries,
        vaultEntries,
        carriedDates,
        rolledOverDates,
        reconciledDates,
        dayOffDates,
        studyDeficitCarryForwardMinutes,
      });
      if (debtUpdate.nextVaultEntries !== vaultEntries) {
        setVaultEntries(debtUpdate.nextVaultEntries);
      }
      if (debtUpdate.nextCarriedDates !== carriedDates) {
        setCarriedDates(debtUpdate.nextCarriedDates);
      }
      if (debtUpdate.nextStudyDeficitCarryForwardMinutes !== studyDeficitCarryForwardMinutes) {
        setStudyDeficitCarryForwardMinutes(debtUpdate.nextStudyDeficitCarryForwardMinutes);
      }
    }
    playEarnedChime();
  };

  // Generic Habit Toggle / Counter / Sub-habits Log (respects active session's assignedDate, weekly/daily period & strict habitId identity)
  const handleToggleHabit = (
    habit: CustomHabit,
    options?: {
      startTimeIso?: string;
      endTimeIso?: string;
      durationMinutes?: number;
      replaceExisting?: boolean;
      habitAmount?: number;
      amount?: number;
      unit?: string;
      trackingMode?: HabitTrackingModeType;
      completedSubHabitIds?: string[];
    }
  ) => {
    const writeDate = getEffectiveWriteDate(activeSession, selectedDate, openDeskOriginDate);
    const matchingForPeriod = getHabitEntriesInPeriod(habit, entries, writeDate, habits);
    const existing =
      matchingForPeriod.length > 0 ? matchingForPeriod[matchingForPeriod.length - 1] : undefined;

    const mode = options?.trackingMode || habit.trackingMode || 'timed';

    if (mode === 'subhabits') {
      const nextSubIds = Array.isArray(options?.completedSubHabitIds)
        ? Array.from(new Set(options.completedSubHabitIds.filter(Boolean)))
        : [];
      const existingSubEntry = [...matchingForPeriod]
        .reverse()
        .find((e) => e.trackingMode === 'subhabits' || Array.isArray(e.completedSubHabitIds));

      if (nextSubIds.length === 0) {
        if (existingSubEntry) {
          handleDeleteEntry(existingSubEntry.id);
        }
        return;
      }

      if (existingSubEntry) {
        setEntries((prev) =>
          prev.map((e) =>
            e.id === existingSubEntry.id
              ? {
                  ...e,
                  topic: habit.name,
                  habitId: habit.id,
                  trackingMode: 'subhabits',
                  durationMinutes: 0,
                  completedSubHabitIds: nextSubIds,
                }
              : e
          )
        );
        return;
      }

      const now = new Date();
      const startIso = options?.startTimeIso || now.toISOString();
      const subEntry: TimeEntry = {
        id: `local_h_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        userId: 'local_desktop_user',
        type: habit.entryType,
        action: 'tick',
        topic: habit.name,
        habitId: habit.id,
        trackingMode: 'subhabits',
        completedSubHabitIds: nextSubIds,
        startTime: startIso,
        endTime: startIso,
        durationMinutes: 0,
        assignedDate: writeDate,
        source: 'manual',
        createdAt: now.toISOString(),
      };
      setEntries((prev) =>
        [...prev, subEntry].sort(
          (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
        )
      );
      return;
    }

    if (mode === 'tick' && existing && !options?.startTimeIso && !options?.replaceExisting) {
      handleDeleteEntry(existing.id);
      return;
    }

    if (mode === 'timed' && existing && !options) {
      handleDeleteEntry(existing.id);
      return;
    }

    const shouldReplace = !!existing && !!options?.replaceExisting;
    const now = new Date();
    const startIso = options?.startTimeIso || now.toISOString();

    let newEntry: TimeEntry;
    if (mode === 'counter') {
      const habitAmount = Math.max(
        1,
        Math.round(options?.habitAmount ?? options?.amount ?? 1)
      );
      const unit = (options?.unit || habit.unitLabel || 'times').trim() || 'times';
      newEntry = {
        id: `local_h_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        userId: 'local_desktop_user',
        type: habit.entryType,
        action: 'tick',
        topic: habit.name,
        habitId: habit.id,
        trackingMode: 'counter',
        habitAmount,
        unit,
        startTime: startIso,
        endTime: startIso,
        durationMinutes: 0,
        assignedDate: writeDate,
        source: 'manual',
        createdAt: now.toISOString(),
      };
    } else if (mode === 'tick') {
      newEntry = {
        id: `local_h_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        userId: 'local_desktop_user',
        type: habit.entryType,
        action: 'tick',
        topic: habit.name,
        habitId: habit.id,
        trackingMode: 'tick',
        startTime: startIso,
        endTime: startIso,
        durationMinutes: 0,
        assignedDate: writeDate,
        source: 'manual',
        createdAt: now.toISOString(),
      };
    } else {
      const durMins = Math.max(
        1,
        Math.round(options?.durationMinutes || Math.round(habit.defaultDurationHours * 60) || 60)
      );
      const endIso =
        options?.endTimeIso ||
        new Date(new Date(startIso).getTime() + durMins * 60000).toISOString();
      newEntry = {
        id: `local_h_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        userId: 'local_desktop_user',
        type: habit.entryType,
        action: 'tick',
        topic: habit.name,
        habitId: habit.id,
        trackingMode: 'timed',
        startTime: startIso,
        endTime: endIso,
        durationMinutes: durMins,
        assignedDate: writeDate,
        source: 'manual',
        createdAt: now.toISOString(),
      };
    }

    setEntries((prev) =>
      [...(shouldReplace ? prev.filter((e) => e.id !== existing?.id) : prev), newEntry].sort(
        (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
      )
    );
    playEarnedChime();
  };

  // Archive/close open Desk session using the desk log-out calculation
  const closeAndArchiveDeskSession = (options?: {
    finalizeActiveSession?: boolean;
    openDayCloseModal?: boolean;
    clearLoginTimestamp?: boolean;
  }) => {
    const {
      finalizeActiveSession = true,
      openDayCloseModal = true,
      clearLoginTimestamp = true,
    } = options || {};
    const now = new Date();
    const nowIso = now.toISOString();
    const writeDate = getEffectiveWriteDate(activeSession, selectedDate, openDeskOriginDate);
    const additions: TimeEntry[] = [];

    // Synchronously finalize active session cleanly when explicitly logging out for the day
    if (finalizeActiveSession && activeSession) {
      const completedEntry = buildCompletedEntryFromSession(activeSession, now);
      additions.push(completedEntry);
      awardXpForSession(activeSession, completedEntry.durationMinutes || 0);
      setActiveSession(null);
      setActiveSeconds(0);
    }

    // Persist completed Active Desk Time entry so Desk Attendance stays tracked accurately
    if (isDeskLoggedIn && deskLoginTimestamp) {
      const loginDate = new Date(deskLoginTimestamp);
      const effectiveEndMs =
        isDeskTimerPaused && deskPausedAt ? new Date(deskPausedAt).getTime() : now.getTime();
      const elapsedMs = !isNaN(loginDate.getTime())
        ? Math.max(0, effectiveEndMs - loginDate.getTime() - deskAccumulatedPausedMs)
        : 0;
      const deskMins = Math.max(1, Math.round(elapsedMs / 60000));
      const deskAssignedDate =
        !isNaN(loginDate.getTime()) ? formatLocalYMD(loginDate) : writeDate;

      additions.push({
        id: `local_desk_${Date.now()}`,
        userId: 'local_desktop_user',
        type: 'desk',
        action: 'stop',
        topic: 'Active Desk Time',
        startTime: deskLoginTimestamp,
        endTime: nowIso,
        durationMinutes: deskMins,
        assignedDate: deskAssignedDate,
        source: 'manual',
        createdAt: nowIso,
      });
    }

    additions.push({
      id: `local_boundary_${Date.now()}`,
      userId: 'local_desktop_user',
      type: 'day_boundary',
      action: 'stop',
      topic: 'Desk Logout',
      startTime: nowIso,
      endTime: nowIso,
      durationMinutes: 0,
      assignedDate: writeDate,
      source: 'manual',
      createdAt: nowIso,
    });

    setEntries((prev) =>
      [...prev, ...additions].sort(
        (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
      )
    );

    setIsDeskLoggedIn(false);
    if (clearLoginTimestamp) {
      setDeskLoginTimestamp(null);
    }
    setIsDeskTimerPaused(false);
    setDeskPausedAt(null);
    setDeskAccumulatedPausedMs(0);
    setDeskElapsedSeconds(0);
    setIdleJumpDetectedMinutes(null);
    setDeskWarningDismissed(false);

    if (openDayCloseModal) {
      // Open Day-End Audit modal first (it auto-checks missing quotas/habits or celebrates!)
      setIsDayCloseOpen(true);
    }
  };

  // Summary data for the summary-only Wrap Up Today modal (never alters carry, vault, or reconciliation state)
  const wrapUpSummaryData = useMemo(() => {
    const writeDate = getEffectiveWriteDate(activeSession, selectedDate, openDeskOriginDate);
    let studied = 0;
    let slept = 0;
    entries.forEach((e) => {
      if (!isEntryOnLocalDate(e, writeDate)) return;
      if (e.type === 'study' || e.type === 'content') {
        studied += getEffectiveEntryDurationMinutes(e, habits);
      } else if (e.type === 'sleep') {
        slept += getEffectiveEntryDurationMinutes(e, habits);
      }
    });
    if (activeSession && (activeSession.type === 'study' || activeSession.type === 'content')) {
      studied += Math.round(activeSeconds / 60);
    } else if (activeSession && activeSession.type === 'sleep') {
      slept += Math.round(activeSeconds / 60);
    }
    const habitDoneCount = habits.filter((h) =>
      getHabitProgressOnDate(h, entries, writeDate, habits, activeSession).hasAnyActivity
    ).length;
    return {
      studiedMinutes: studied,
      sleepMinutes: slept,
      habitCompletedCount: habitDoneCount,
      habitTotalCount: habits.length,
    };
  }, [activeSession, activeSeconds, entries, habits, selectedDate, openDeskOriginDate]);

  const handleConfirmWrapUpLogout = () => {
    setIsWrapUpOpen(false);
    closeAndArchiveDeskSession({
      finalizeActiveSession: true,
      openDayCloseModal: false,
      clearLoginTimestamp: true,
    });
    setMotivationModalState({
      isOpen: true,
      type: 'logout',
      timestamp: new Date().toISOString(),
    });
  };

  // Day Boundary (Login opens motivation; Logout opens summary-only Wrap Up modal)
  const handleDayBoundary = (
    action: 'start' | 'stop',
    options?: { bypassDeskEnabledGuard?: boolean }
  ) => {
    if (!layoutPrefsRef.current.deskTimer && !options?.bypassDeskEnabledGuard) return;

    const now = new Date();
    const nowIso = now.toISOString();
    const todayYmd = formatLocalYMD(now);
    const writeDate = getEffectiveWriteDate(activeSession, selectedDate, openDeskOriginDate);

    if (action === 'start') {
      const newEntry: TimeEntry = {
        id: `local_boundary_${Date.now()}`,
        userId: 'local_desktop_user',
        type: 'day_boundary',
        action: 'start',
        topic: 'Desk Login',
        startTime: nowIso,
        endTime: nowIso,
        durationMinutes: 0,
        assignedDate: writeDate,
        source: 'manual',
        createdAt: nowIso,
      };
      setEntries((prev) => [...prev, newEntry]);
      setIsDeskLoggedIn(true);
      setDeskLoginTimestamp(nowIso);
      setIsDeskTimerPaused(false);
      setDeskPausedAt(null);
      setDeskAccumulatedPausedMs(0);
      setDeskElapsedSeconds(0);
      setIdleJumpDetectedMinutes(null);
      setDeskWarningDismissed(false);
      if (!activeSession) {
        setActiveDate(todayYmd);
        setSelectedDate(todayYmd);
      }
      setMotivationModalState({
        isOpen: true,
        type: 'login',
        timestamp: nowIso,
      });
    } else {
      setIsWrapUpOpen(true);
    }
  };

  // Sync open desk timer state cleanly when Desk Timer is switched OFF or ON in Settings
  const syncDeskTransition = (prevDeskEnabled: boolean, nextDeskEnabled: boolean) => {
    if (prevDeskEnabled && !nextDeskEnabled) {
      if (isDeskLoggedIn) {
        closeAndArchiveDeskSession({
          finalizeActiveSession: false,
          openDayCloseModal: false,
          clearLoginTimestamp: true,
        });
      } else if (deskLoginTimestamp) {
        setDeskLoginTimestamp(null);
      }
    } else if (!prevDeskEnabled && nextDeskEnabled) {
      handleDayBoundary('start', { bypassDeskEnabledGuard: true });
    }
  };

  const handleToggleLayoutSection = (key: LayoutSectionKey, nextValue: boolean) => {
    const prevDesk = layoutPrefsRef.current.deskTimer;
    const nextPrefs: LayoutPrefs = { ...layoutPrefsRef.current, [key]: nextValue };
    layoutPrefsRef.current = nextPrefs;
    updateLayoutPref(key, nextValue);
    if (key === 'deskTimer') {
      syncDeskTransition(prevDesk, nextValue);
    }
  };

  const handleApplyLayoutPreset = (presetId: LayoutPresetId) => {
    const prevDesk = layoutPrefsRef.current.deskTimer;
    const preset = LAYOUT_PRESETS[presetId];
    layoutPrefsRef.current = {
      ...preset,
      focusFirst: layoutPrefsRef.current.focusFirst,
      sectionOrder: layoutPrefsRef.current.sectionOrder,
      tabOrder: layoutPrefsRef.current.tabOrder,
      vaultAutoSummarize: layoutPrefsRef.current.vaultAutoSummarize,
    };
    applyLayoutPreset(presetId);
    syncDeskTransition(prevDesk, preset.deskTimer);
  };

  const handleReorderVisibleHomeSections = (visibleOrder: HomeSectionId[]) => {
    const merged = mergeVisibleOrder(layoutPrefsRef.current.sectionOrder, visibleOrder);
    layoutPrefsRef.current = { ...layoutPrefsRef.current, sectionOrder: merged };
    updateSectionOrder(merged);
  };

  const handleReorderVisibleTabs = (visibleOrder: AppTabId[]) => {
    const merged = mergeVisibleOrder(layoutPrefsRef.current.tabOrder, visibleOrder);
    layoutPrefsRef.current = { ...layoutPrefsRef.current, tabOrder: merged };
    updateTabOrder(merged);
  };

  const handleResetLayoutOrder = () => {
    resetLayoutOrder();
  };



  // Achievements CRUD (strictly user-written / user-managed)
  const handleAddAchievement = (item: Omit<AchievementItem, 'id' | 'createdAt'>) => {
    const created: AchievementItem = {
      id: `ach_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
      ...item,
    };
    setAchievements((prev) => [created, ...prev]);
    if (created.showInTicker) {
      setTickerFlashTrigger((n) => n + 1);
    }
  };

  const handleUpdateAchievement = (id: string, updates: Partial<AchievementItem>) => {
    setAchievements((prev) => prev.map((a) => (a.id === id ? { ...a, ...updates } : a)));
  };

  const handleDeleteAchievement = (id: string) => {
    setAchievements((prev) => prev.filter((a) => a.id !== id));
  };

  const activeDeskTelemetry: ActiveDeskTelemetry = useMemo(
    () => ({
      isDeskLoggedIn: layoutPrefs.deskTimer && isDeskLoggedIn,
      deskLoginTimestamp: layoutPrefs.deskTimer ? deskLoginTimestamp : null,
      isDeskTimerPaused: layoutPrefs.deskTimer ? isDeskTimerPaused : false,
      deskPausedAt: layoutPrefs.deskTimer ? deskPausedAt : null,
      deskAccumulatedPausedMs: layoutPrefs.deskTimer ? deskAccumulatedPausedMs : 0,
    }),
    [
      layoutPrefs.deskTimer,
      isDeskLoggedIn,
      deskLoginTimestamp,
      isDeskTimerPaused,
      deskPausedAt,
      deskAccumulatedPausedMs,
    ]
  );

  // Ordered Homepage sections based on user's sectionOrder (drag-and-drop / Settings)
  const orderedHomeSections = useMemo<HomeSectionId[]>(() => {
    return layoutPrefs.sectionOrder.filter((id) => {
      if (id === 'command') return layoutPrefs.deskTimer;
      if (id === 'timetable') return layoutPrefs.timetable;
      if (id === 'tasks') return layoutPrefs.tasks;
      if (id === 'habits') return layoutPrefs.habits;
      return true;
    });
  }, [
    layoutPrefs.sectionOrder,
    layoutPrefs.deskTimer,
    layoutPrefs.timetable,
    layoutPrefs.tasks,
    layoutPrefs.habits,
  ]);

  // Drag-and-drop state for Homepage section headers & Flow bar chips
  const sectionContainerRefs = useRef<Partial<Record<HomeSectionId, HTMLDivElement | null>>>({});
  const lastFlowDragEndedAtRef = useRef(0);
  const [sectionDrag, setSectionDrag] = useState<{
    draggedId: HomeSectionId;
    label: string;
    startX: number;
    startY: number;
    clientX: number;
    clientY: number;
    isDragging: boolean;
    targetSlot: number;
  } | null>(null);
  const sectionDragRef = useRef(sectionDrag);
  sectionDragRef.current = sectionDrag;

  const handleStartSectionHeaderDrag = (
    secId: HomeSectionId,
    label: string,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const initialIdx = orderedHomeSections.indexOf(secId);
    setSectionDrag({
      draggedId: secId,
      label,
      startX: e.clientX,
      startY: e.clientY,
      clientX: e.clientX,
      clientY: e.clientY,
      isDragging: false,
      targetSlot: initialIdx >= 0 ? initialIdx : 0,
    });
  };

  const handleMoveSectionStep = (secId: HomeSectionId, delta: -1 | 1) => {
    const idx = orderedHomeSections.indexOf(secId);
    const nextIdx = idx + delta;
    if (idx === -1 || nextIdx < 0 || nextIdx >= orderedHomeSections.length) return;
    const nextVisible = [...orderedHomeSections];
    const [moved] = nextVisible.splice(idx, 1);
    nextVisible.splice(nextIdx, 0, moved);
    playDeskClick();
    handleReorderVisibleHomeSections(nextVisible);
  };

  useEffect(() => {
    if (!sectionDrag) return;

    let rafId: number | null = null;
    const computeSlot = (clientY: number) => {
      let slot = orderedHomeSections.length;
      for (let i = 0; i < orderedHomeSections.length; i++) {
        const el = sectionContainerRefs.current[orderedHomeSections[i]];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (clientY < rect.top + rect.height / 2) {
          slot = i;
          break;
        }
      }
      return slot;
    };

    const tickAutoScroll = () => {
      const cur = sectionDragRef.current;
      if (!cur || !cur.isDragging) return;
      let scrolled = false;
      if (cur.clientY < 110) {
        window.scrollBy(0, -14);
        scrolled = true;
      } else if (cur.clientY > window.innerHeight - 96) {
        window.scrollBy(0, 14);
        scrolled = true;
      }
      if (scrolled) {
        const nextSlot = computeSlot(cur.clientY);
        if (nextSlot !== cur.targetSlot) {
          setSectionDrag((prev) => (prev ? { ...prev, targetSlot: nextSlot } : prev));
        }
      }
      rafId = window.requestAnimationFrame(tickAutoScroll);
    };

    const onPointerMove = (e: PointerEvent) => {
      const cur = sectionDragRef.current;
      if (!cur) return;
      const dist = Math.hypot(e.clientX - cur.startX, e.clientY - cur.startY);
      const isDragging = cur.isDragging || dist > 6;
      const targetSlot = isDragging ? computeSlot(e.clientY) : cur.targetSlot;
      if (isDragging && !cur.isDragging) {
        rafId = window.requestAnimationFrame(tickAutoScroll);
      }
      setSectionDrag({
        ...cur,
        clientX: e.clientX,
        clientY: e.clientY,
        isDragging,
        targetSlot,
      });
    };

    const finishDrag = () => {
      const cur = sectionDragRef.current;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (cur && cur.isDragging) {
        const currentIdx = orderedHomeSections.indexOf(cur.draggedId);
        if (
          currentIdx !== -1 &&
          cur.targetSlot !== currentIdx &&
          cur.targetSlot !== currentIdx + 1
        ) {
          const nextVisible = [...orderedHomeSections];
          const [removed] = nextVisible.splice(currentIdx, 1);
          const insertAt = cur.targetSlot > currentIdx ? cur.targetSlot - 1 : cur.targetSlot;
          nextVisible.splice(insertAt, 0, removed);
          playDeskClick();
          handleReorderVisibleHomeSections(nextVisible);
        }
      }
      setSectionDrag(null);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!sectionDrag, orderedHomeSections]);

  // Automatic section numbering & Homepage Flow chips based on dynamic homepage order
  const { layoutNumbers, visibleFlowSteps } = useMemo(() => {
    let n = 1;
    const fmt = (idx: number) => idx.toString().padStart(2, '0');
    const nums: {
      command?: string;
      timetable?: string;
      tasks?: string;
      focus: string;
      break?: string;
      sleep?: string;
      habits?: string;
      timeline: string;
    } = {
      focus: '01',
      timeline: '01',
    };
    const steps: Array<{
      secId: HomeSectionId;
      href: string;
      num: string;
      label: string;
      hoverCls: string;
      numCls: string;
    }> = [];

    for (const sec of orderedHomeSections) {
      if (sec === 'command') {
        nums.command = fmt(n++);
        steps.push({
          secId: 'command',
          href: '#section-command',
          num: nums.command,
          label: 'Command',
          hoverCls: 'hover:bg-emerald-500/10 text-zinc-300 hover:text-emerald-200',
          numCls: 'text-emerald-400',
        });
      } else if (sec === 'timetable') {
        nums.timetable = fmt(n++);
        steps.push({
          secId: 'timetable',
          href: '#section-timetable',
          num: nums.timetable,
          label: 'Timetable',
          hoverCls: 'hover:bg-cyan-500/10 text-zinc-300 hover:text-cyan-200',
          numCls: 'text-cyan-400',
        });
      } else if (sec === 'tasks') {
        nums.tasks = fmt(n++);
        steps.push({
          secId: 'tasks',
          href: '#section-tasks',
          num: nums.tasks,
          label: 'Tasks',
          hoverCls: 'hover:bg-emerald-500/10 text-zinc-300 hover:text-emerald-200',
          numCls: 'text-emerald-400',
        });
      } else if (sec === 'focus') {
        nums.focus = fmt(n++);
        steps.push({
          secId: 'focus',
          href: '#section-focus',
          num: nums.focus,
          label: activeModeDisplay.isDefaultBank ? 'Focus (6h)' : activeModeDisplay.shortLabel,
          hoverCls: 'hover:bg-emerald-500/10 text-zinc-300 hover:text-emerald-200',
          numCls: 'text-emerald-400',
        });
        if (layoutPrefs.breakBank) {
          nums.break = fmt(n++);
        }
        if (layoutPrefs.sleep) {
          nums.sleep = fmt(n++);
        }
      } else if (sec === 'habits') {
        nums.habits = fmt(n++);
        steps.push({
          secId: 'habits',
          href: '#section-habits',
          num: nums.habits,
          label: `Habits (${habits.length})`,
          hoverCls: 'hover:bg-purple-500/10 text-zinc-200 hover:text-purple-200',
          numCls: 'text-purple-400',
        });
      } else if (sec === 'timeline') {
        nums.timeline = fmt(n++);
        steps.push({
          secId: 'timeline',
          href: '#section-timeline',
          num: nums.timeline,
          label: 'Progress & Graphs',
          hoverCls: 'hover:bg-cyan-500/10 text-zinc-300 hover:text-cyan-200',
          numCls: 'text-cyan-400',
        });
      }
    }

    return { layoutNumbers: nums, visibleFlowSteps: steps };
  }, [
    orderedHomeSections,
    layoutPrefs.breakBank,
    layoutPrefs.sleep,
    habits.length,
    activeModeDisplay,
  ]);

  const visibleTriadCount = (1 +
    (layoutPrefs.breakBank ? 1 : 0) +
    (layoutPrefs.sleep ? 1 : 0)) as 1 | 2 | 3;

  const needsOnboarding = useMemo(
    () =>
      shouldLaunchFirstTimeOnboarding({
        onboarding: onboardingRecord,
        entriesCount: entries.length,
        totalXp: profile.totalXp || 0,
        tutorialDoNotShowAgain: !!tutorialPrefs.doNotShowAgain,
        hasSeenAnyVersion: hasSeenAnyVersionOnDevice,
      }),
    [
      onboardingRecord,
      entries.length,
      profile.totalXp,
      tutorialPrefs.doNotShowAgain,
      hasSeenAnyVersionOnDevice,
    ]
  );

  // Intro + Onboarding + Version Update Changelog + Guided Tutorial Handlers
  const persistTutorialPrefs = (updated: TutorialPrefs) => {
    setTutorialPrefs(updated);
    void writeLocalData(STORAGE_KEYS.TUTORIAL_PREFS, updated);
  };

  const markCurrentReleaseTutorialSeen = () => {
    const updated = markReleaseTutorialSeen(tutorialPrefs, CURRENT_APP_VERSION);
    if (updated !== tutorialPrefs) persistTutorialPrefs(updated);
  };

  const openReleaseTutorialIfNeeded = () => {
    if (!shouldShowReleaseTutorial(CURRENT_APP_VERSION, tutorialPrefs)) return false;
    setIsReleaseTutorial(true);
    setIsTutorialOpen(true);
    return true;
  };

  const handleIntroComplete = () => {
    setForceShowIntro(false);
    if (needsOnboarding) {
      pendingWhatsNewAfterIntroRef.current = false;
      setIsOnboardingOpen(true);
      return;
    }
    if (pendingWhatsNewAfterIntroRef.current) {
      pendingWhatsNewAfterIntroRef.current = false;
      setIsWhatsNewOpen(true);
      return;
    }
    openReleaseTutorialIfNeeded();
  };

  const handleCompleteOnboarding = (result: {
    answers: OnboardingAnswers;
    recommendation: OnboardingRecommendation;
    selectedMode: StudyGameModeId;
    startTutorial: boolean;
  }) => {
    preHydrationActionRef.current = true;
    const completedRecord: OnboardingRecord = {
      version: 1,
      completed: true,
      completedAt: new Date().toISOString(),
      answers: result.answers,
      recommendation: result.recommendation,
    };
    setOnboardingRecord(completedRecord);
    void writeLocalData(STORAGE_KEYS.ONBOARDING, completedRecord);

    updateOnboardingIdentity(result.answers.userName, result.recommendation.archetypeTag);

    setStudyGameState((prev) => {
      const switched = selectStudyGameMode(prev, result.selectedMode).nextState;
      const marked = markModeGuideSeen(switched, result.selectedMode);
      if (result.selectedMode === 'kaizen') {
        return {
          ...marked,
          kaizen: {
            ...marked.kaizen,
            dailyTargetMinutes: Math.max(45, marked.kaizen.dailyTargetMinutes),
          },
        };
      }
      return marked;
    });

    const tutorialPrefsWithReleaseSeen = markReleaseTutorialSeen(
      tutorialPrefs,
      CURRENT_APP_VERSION
    );
    if (tutorialPrefsWithReleaseSeen !== tutorialPrefs) {
      persistTutorialPrefs(tutorialPrefsWithReleaseSeen);
    }

    try {
      localStorage.setItem(SEEN_VERSION_STORAGE_KEY, CURRENT_APP_VERSION);
    } catch {
      // ignore storage write failure
    }

    setIsOnboardingOpen(false);
    setIsReleaseTutorial(false);
    if (result.startTutorial && !tutorialPrefs.doNotShowAgain) {
      setIsTutorialOpen(true);
    }
  };

  const handleCloseWhatsNew = () => {
    setIsWhatsNewOpen(false);
    try {
      localStorage.setItem(SEEN_VERSION_STORAGE_KEY, CURRENT_APP_VERSION);
    } catch {
      // ignore storage write failure
    }
    openReleaseTutorialIfNeeded();
  };

  const handleOpenCurrentReleaseGuide = () => {
    setIsWhatsNewOpen(false);
    try {
      localStorage.setItem(SEEN_VERSION_STORAGE_KEY, CURRENT_APP_VERSION);
    } catch {
      // ignore storage write failure
    }
    if (!hasReleaseTutorial(CURRENT_APP_VERSION)) return;
    setIsReleaseTutorial(true);
    setIsTutorialOpen(true);
  };

  const handleReplayIntroBundle = () => {
    setIsTutorialOpen(false);
    setIsReleaseTutorial(false);
    setForceShowIntro(true);
  };

  const handleSkipTutorialForNow = () => {
    if (isReleaseTutorial) markCurrentReleaseTutorialSeen();
    setIsTutorialOpen(false);
    setIsReleaseTutorial(false);
  };

  const handleDoNotShowTutorialAgain = () => {
    const updated: TutorialPrefs = isReleaseTutorial
      ? {
          ...markReleaseTutorialSeen(tutorialPrefs, CURRENT_APP_VERSION),
          doNotShowFeatureUpdates: true,
        }
      : { ...tutorialPrefs, doNotShowAgain: true };
    persistTutorialPrefs(updated);
    setIsTutorialOpen(false);
    setIsReleaseTutorial(false);
  };

  const handleCompleteTutorialLesson = () => {
    if (isReleaseTutorial) {
      markCurrentReleaseTutorialSeen();
      setIsTutorialOpen(false);
      setIsReleaseTutorial(false);
      return;
    }
    if (!tutorialPrefs.claimedBonus) {
      const updated: TutorialPrefs = { ...tutorialPrefs, claimedBonus: true };
      persistTutorialPrefs(updated);
    }
    setIsTutorialOpen(false);
    setIsReleaseTutorial(false);
  };

  const handleResetAppData = async () => {
    await resetAllLocalAppData();
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  return (
    <MotionConfig reducedMotion="user">
    <div
      data-studio-theme={studioTheme}
      data-studio-font={effectiveStudioFont}
      className="min-h-screen studio-root-canvas text-zinc-100 flex flex-col font-sans selection:bg-emerald-500/25 selection:text-emerald-100 relative overflow-x-clip"
    >
      {/* Fixed Ambient Studio Lighting Backdrop / Global Deep-Space Observatory / Pure AMOLED & Pearl */}
      {studioTheme === 'cosmic' ? (
        <CosmicObservatoryBackdrop />
      ) : studioTheme === 'amoled' || studioTheme === 'pearl' ? null : (
        <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden" aria-hidden="true">
          <div
            className="animate-studio-float absolute -top-40 left-[-10%] w-[520px] h-[520px] rounded-full blur-[120px] transition-colors duration-700"
            style={{ background: 'radial-gradient(circle, var(--studio-orb-1), transparent 70%)' }}
          />
          <div
            className="animate-studio-float absolute top-[35%] right-[-12%] w-[540px] h-[540px] rounded-full blur-[130px] transition-colors duration-700"
            style={{
              background: 'radial-gradient(circle, var(--studio-orb-2), transparent 70%)',
              animationDelay: '-5s',
            }}
          />
          <div
            className="animate-studio-float absolute -bottom-36 left-[28%] w-[500px] h-[500px] rounded-full blur-[130px] transition-colors duration-700"
            style={{
              background: 'radial-gradient(circle, var(--studio-orb-3), transparent 70%)',
              animationDelay: '-9s',
            }}
          />
        </div>
      )}

      {/* Minimalist Cinematic Intro Animation (Bundled with Robot Teacher Tutorial) */}
      <IntroAnimation
        forceShow={forceShowIntro}
        autoShowOnMount={true}
        onComplete={handleIntroComplete}
        isPearlTheme={studioTheme === 'pearl'}
        activeGameMode={studyGameState.activeMode}
      />

      {/* Offline Status Banner */}
      <OfflineIndicator />

      {/* 3-Zone Top Bar Contract */}
      <TopBar
        currentTab={currentTab}
        onSelectTab={(tab) => setCurrentTab(tab as typeof currentTab)}
        tabOrder={layoutPrefs.tabOrder}
        onReorderTabs={handleReorderVisibleTabs}
        vaultCount={vaultEntries.length}
        achievementsCount={achievements.length}
        hasUnseenWeeklyReview={hasUnseenWeeklyReview}
        showAchievementsTab={layoutPrefs.achievements}
        showTasksTab={true}
        showVaultTab={isBankMode}
        onOpenSettings={() => {
          playDeskClick();
          setSettingsInitialTab('layout');
          setIsSettingsOpen(true);
        }}
        onOpenAccount={() => {
          playDeskClick();
          setIsAccountOpen((prev) => !prev);
        }}
        isAccountOpen={isAccountOpen}
        onReplayIntro={handleReplayIntroBundle}
        onOpenWhatsNew={() => setIsWhatsNewOpen(true)}
        isPearlTheme={studioTheme === 'pearl'}
        activeModeTitle={activeModeDisplay.title}
      />

      {/* News-Channel Moving Achievement Ticker at the Top */}
      {layoutPrefs.achievements && (
        <AchievementNewsTicker
          achievements={achievements}
          tickerSettings={tickerSettings}
          flashTrigger={tickerFlashTrigger}
          onOpenAchievementsTab={() => setCurrentTab('achievements')}
        />
      )}

      {/* Main Content Viewport */}
      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Date Navigator */}
        {(currentTab === 'desk' || currentTab === 'timeline' || currentTab === 'timetable') && (
          <DateNavigator
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            unreconciledCount={decisionItems.length}
            goalLabel={dateNavigatorGoalLabel}
            isCosmicTheme={studioTheme === 'cosmic'}
            isAmoledTheme={studioTheme === 'amoled'}
            isPearlTheme={studioTheme === 'pearl'}
          />
        )}

        {/* Slim Next-Day Decision Reminder */}
        {decisionItems.length > 0 && currentTab === 'desk' && (
          <PastDayAuditBanner
            decisionItems={decisionItems}
            onOpenDecisionModal={() => setIsDayCloseOpen(true)}
            studioTheme={studioTheme}
          />
        )}

        {/* Tab 1: Homepage - Smoothly Reorderable by Dragging Chips or Section Headers */}
        {currentTab === 'desk' && (
          <div className="space-y-10 sm:space-y-12">
            {/* Quick Step Navigation Strip (Drag Chips to Reorder!) + Studio Design Picker */}
            <div className="cosmic-surface sticky top-[88px] lg:top-[57px] z-40 py-2.5 px-4 bg-[var(--surface-nav)] backdrop-blur-md border border-zinc-800/80 rounded-xl flex flex-wrap md:flex-nowrap items-center justify-between gap-2.5 sm:gap-3 text-xs shadow-xl shadow-black/50 transition-colors duration-500">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 overflow-x-auto scrollbar-none pr-1">
                <span className="label-scandi text-emerald-400 shrink-0" title="Drag section chips left or right to reorder">
                  Homepage
                </span>
                <Reorder.Group
                  as="div"
                  axis="x"
                  values={orderedHomeSections}
                  onReorder={handleReorderVisibleHomeSections}
                  aria-label="Homepage section quick jump and reorder bar"
                  className="flex items-center gap-1 sm:gap-1.5 shrink-0"
                >
                  {visibleFlowSteps.map((step) => (
                    <Reorder.Item
                      key={step.secId}
                      value={step.secId}
                      as="div"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      whileDrag={{ scale: 1.05, zIndex: 25 }}
                      onDragStart={() => {
                        lastFlowDragEndedAtRef.current = Date.now();
                      }}
                      onDragEnd={() => {
                        lastFlowDragEndedAtRef.current = Date.now();
                      }}
                      className="shrink-0 select-none"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (Date.now() - lastFlowDragEndedAtRef.current < 200) return;
                          document
                            .getElementById(step.href.slice(1))
                            ?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        title="Click to jump · Drag left or right to move section"
                        className={`group/chip inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors whitespace-nowrap cursor-grab active:cursor-grabbing ${step.hoverCls}`}
                      >
                        <GripVertical
                          className="w-3 h-3 opacity-35 group-hover/chip:opacity-80 shrink-0 -ml-0.5"
                          aria-hidden="true"
                        />
                        <span className={`font-mono font-bold ${step.numCls}`}>
                          {step.num}.
                        </span>
                        <span className="font-medium">{step.label}</span>
                      </button>
                    </Reorder.Item>
                  ))}
                </Reorder.Group>
              </div>

              {/* Multi-Personality Studio Design, Background & Text Style Picker */}
              <div className="shrink-0 ml-auto">
                <StudioDesignPicker
                  currentTheme={studioTheme}
                  onSelectTheme={handleSelectStudioTheme}
                  currentTextStyle={studioTextStyle}
                  onSelectTextStyle={handleSelectStudioTextStyle}
                />
              </div>
            </div>

            {/* Compact Homepage Shortcut for Kaira's Weekly Review */}
            {(() => {
              const targetReview = latestCompletedReview || currentWeekPreview;
              const isPearl = studioTheme === 'pearl';
              const isAmoled = studioTheme === 'amoled';
              return (
                <div
                  className={`px-4 py-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-4 ${
                    isPearl
                      ? 'bg-[#ffffff] border-[#e2c6d4] text-[#1f0e19] shadow-xs'
                      : isAmoled
                      ? 'bg-[#040507] border-white/15 text-white'
                      : 'bg-[var(--surface-card)] border-zinc-800/85 text-zinc-100'
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-11 h-14 rounded-xl overflow-hidden border border-current/15 shrink-0 bg-[#faf0f2]">
                      <img
                        src={KAIRA_PORTRAIT_URL}
                        referrerPolicy="no-referrer"
                        alt="Kaira Weekly Review preview"
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                        <span
                          className={
                            isPearl
                              ? 'text-[#be123c] font-semibold'
                              : 'text-emerald-400 font-semibold'
                          }
                        >
                          {hasUnseenWeeklyReview
                            ? 'New Weekly Deck Ready'
                            : "Kaira's Weekly Review"}
                        </span>
                        <span className={isPearl ? 'text-[#7a5c6d]' : 'text-zinc-500'}>·</span>
                        <span className={isPearl ? 'text-[#523346]' : 'text-zinc-400'}>
                          {targetReview.weekLabel}
                        </span>
                      </div>
                      <p
                        className={`text-xs truncate ${
                          isPearl ? 'text-[#4d2f42]' : 'text-zinc-300'
                        }`}
                      >
                        Study {formatMinutesHm(targetReview.study.totalMinutes)} ·{' '}
                        {targetReview.sleep.nightsLogged > 0
                          ? `Sleep ${formatMinutesHm(targetReview.sleep.averageMinutesPerNight)}/night`
                          : 'Live week pace'}
                        {targetReview.topActivity
                          ? ` · Top: ${targetReview.topActivity.label} (${targetReview.topActivity.formattedValue})`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        playDeskClick();
                        handleOpenWeeklyReviewPresentation(targetReview);
                      }}
                      className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        isPearl
                          ? 'bg-[#be123c] hover:bg-[#9f1239] text-white'
                          : 'bg-emerald-400 hover:bg-emerald-300 text-zinc-950'
                      }`}
                    >
                      {latestCompletedReview ? 'Open Story Deck' : 'Preview Story Deck'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playDeskClick();
                        setCurrentTab('weekly_review');
                      }}
                      className={`min-h-[38px] px-3.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        isPearl
                          ? 'bg-[#fdf8fa] border-[#dfc5d2] text-[#3a2030] hover:border-[#be123c]'
                          : 'bg-zinc-900 border-zinc-700 text-zinc-200 hover:border-zinc-500'
                      }`}
                    >
                      Weekly Review Tab
                    </button>
                  </div>
                </div>
              );
            })()}

            {orderedHomeSections.map((secId, secIdx) => {
              const draggedIdx = sectionDrag?.isDragging
                ? orderedHomeSections.indexOf(sectionDrag.draggedId)
                : -1;
              const isBeingDragged = sectionDrag?.isDragging && sectionDrag.draggedId === secId;
              const showDropAbove =
                !!sectionDrag?.isDragging &&
                sectionDrag.targetSlot === secIdx &&
                secIdx !== draggedIdx &&
                secIdx !== draggedIdx + 1;
              const showDropBelowLast =
                secIdx === orderedHomeSections.length - 1 &&
                !!sectionDrag?.isDragging &&
                sectionDrag.targetSlot === orderedHomeSections.length &&
                orderedHomeSections.length !== draggedIdx + 1;

              const renderHeaderControls = (title: string) => (
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    disabled={secIdx === 0}
                    onClick={() => handleMoveSectionStep(secId, -1)}
                    aria-label={`Move ${title} up`}
                    title="Move section up"
                    className="p-1 rounded-md text-zinc-500 hover:text-white hover:bg-zinc-800/70 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={secIdx === orderedHomeSections.length - 1}
                    onClick={() => handleMoveSectionStep(secId, 1)}
                    aria-label={`Move ${title} down`}
                    title="Move section down"
                    className="p-1 rounded-md text-zinc-500 hover:text-white hover:bg-zinc-800/70 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              );

              const renderDragHandle = (title: string) => (
                <button
                  type="button"
                  onPointerDown={(e) => handleStartSectionHeaderDrag(secId, title, e)}
                  aria-label={`Drag ${title} section to reorder`}
                  title="Drag up or down to reorder section"
                  className="p-1 -ml-1 rounded-md text-zinc-500 hover:text-white hover:bg-zinc-800/70 cursor-grab active:cursor-grabbing touch-none shrink-0 transition-colors"
                >
                  <GripVertical className="w-4 h-4" />
                </button>
              );

              let sectionBody: React.ReactNode = null;

              if (secId === 'command' && layoutPrefs.deskTimer) {
                const commandTitle =
                  studioTheme === 'cosmic'
                    ? 'Observatory Presence & Controls'
                    : 'Desk Presence & Controls';
                sectionBody = (
                  <section id="section-command" className="scroll-mt-36 lg:scroll-mt-32 space-y-3">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-emerald-500/25">
                      <div className="flex items-center gap-2 min-w-0">
                        {renderDragHandle(commandTitle)}
                        <span className="text-sm font-mono font-bold text-emerald-400 shrink-0">
                          {layoutNumbers.command}.
                        </span>
                        <h2 className="font-display text-2xl sm:text-[1.7rem] font-bold tracking-tight text-white truncate">
                          {commandTitle}
                        </h2>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="label-scandi text-emerald-400/80 hidden sm:inline">
                          Sitting &amp; Working
                        </span>
                        {renderHeaderControls(commandTitle)}
                      </div>
                    </div>
                    <DeskQuickLogger
                      activeSession={activeSession}
                      activeSessionSeconds={activeSeconds}
                      onPauseSession={handlePauseSession}
                      onResumeSession={handleResumeSession}
                      onStopSession={handleStopSession}
                      onDiscardSession={handleDiscardSession}
                      onAddSessionNote={handleAddSessionNote}
                      onDayBoundary={handleDayBoundary}
                      isDeskLoggedIn={isDeskLoggedIn}
                      deskLoginTimestamp={deskLoginTimestamp}
                      deskPausedAt={deskPausedAt}
                      deskAccumulatedPausedMs={deskAccumulatedPausedMs}
                      deskElapsedSeconds={deskElapsedSeconds}
                      isDeskTimerPaused={isDeskTimerPaused}
                      onToggleDeskTimerPause={handleToggleDeskTimerPause}
                      openDeskOriginDate={openDeskOriginDate}
                      currentSystemDate={currentSystemDate}
                      onResetOpenDeskToToday={handleResetOpenDeskToToday}
                      onOpenDeskProgress={() => setProgressModalActivity('desk')}
                      lastLoggedEntry={lastLoggedEntry}
                      onUndoEntry={handleDeleteEntry}
                      isCosmicTheme={studioTheme === 'cosmic'}
                      isPearlTheme={studioTheme === 'pearl'}
                      pilotName={profile.displayName || 'Focus Pilot'}
                      level={profile.level || 1}
                      totalXp={profile.totalXp || 0}
                      currentStreak={derivedStreak}
                      highestStreak={disciplineStreakStats.highestStreak}
                      onTrimDeskMinutes={handleTrimDeskMinutes}
                      onAdjustDeskStartTime={handleAdjustDeskStartTime}
                      onCheckoutDeskAtCustomTime={handleCheckoutDeskAtCustomTime}
                      deskGuardMaxHours={deskGuardMaxHours}
                      onChangeDeskGuardMaxHours={handleChangeDeskGuardMaxHours}
                      idleJumpDetectedMinutes={idleJumpDetectedMinutes}
                      deskWarningDismissed={deskWarningDismissed}
                      onDismissIdleWarning={() => setDeskWarningDismissed(true)}
                      deskEnabled={layoutPrefs.deskTimer}
                      visibleSectionNumbers={{
                        study: layoutNumbers.focus,
                        break: layoutNumbers.break,
                        sleep: layoutNumbers.sleep,
                        habits: layoutNumbers.habits,
                      }}
                    />
                  </section>
                );
              } else if (secId === 'timetable' && layoutPrefs.timetable && layoutNumbers.timetable) {
                sectionBody = (
                  <section id="section-timetable" className="scroll-mt-36 lg:scroll-mt-32 space-y-3">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-cyan-500/25">
                      <div className="flex items-center gap-2 min-w-0">
                        {renderDragHandle('Daily Timetable')}
                        <span className="text-sm font-mono font-bold text-cyan-400 shrink-0">
                          {layoutNumbers.timetable}.
                        </span>
                        <h2 className="font-display text-2xl sm:text-[1.7rem] font-bold tracking-tight text-white truncate">
                          Daily Timetable
                        </h2>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="label-scandi text-cyan-400/80 hidden sm:inline">
                          Daily Schedule &amp; Reminders
                        </span>
                        {renderHeaderControls('Daily Timetable')}
                      </div>
                    </div>
                    <TimetableSection
                      timetableState={timetableState}
                      selectedDate={selectedDate}
                      currentSystemDate={currentSystemDate}
                      habits={habits}
                      entries={entries}
                      timetableAlertsEnabled={
                        smartReminderSettings.enabled && smartReminderSettings.timetableAlertsEnabled
                      }
                      onToggleTimetableAlerts={() =>
                        handleUpdateReminderSettings({
                          ...smartReminderSettings,
                          enabled:
                            !smartReminderSettings.enabled &&
                            !smartReminderSettings.timetableAlertsEnabled
                              ? true
                              : smartReminderSettings.enabled,
                          timetableAlertsEnabled: !smartReminderSettings.timetableAlertsEnabled,
                        })
                      }
                      reminderSound={smartReminderSettings.reminderSound}
                      customReminderSound={smartReminderSettings.customReminderSound}
                      onChangeReminderSound={(preset: ReminderSoundPreset) =>
                        handleUpdateReminderSettings({
                          ...smartReminderSettings,
                          soundEnabled: true,
                          reminderSound: preset,
                        })
                      }
                      onOpenReminderSoundSettings={() => {
                        setSettingsInitialTab('reminders');
                        setIsSettingsOpen(true);
                      }}
                      onChangeLayout={handleTimetableChangeLayout}
                      onChangeDayBounds={handleTimetableChangeDayBounds}
                      onUpsertPeriod={handleTimetableUpsertPeriod}
                      onDeletePeriod={handleTimetableDeletePeriod}
                      onApplyTemplate={handleTimetableApplyTemplate}
                      onTogglePeriodComplete={handleTimetableToggleComplete}
                      onUndo={handleTimetableUndo}
                      onRedo={handleTimetableRedo}
                      isCosmicTheme={studioTheme === 'cosmic'}
                      isAmoledTheme={studioTheme === 'amoled'}
                      isPearlTheme={studioTheme === 'pearl'}
                    />
                  </section>
                );
              } else if (secId === 'tasks' && layoutPrefs.tasks && layoutNumbers.tasks) {
                sectionBody = (
                  <section id="section-tasks" className="scroll-mt-36 lg:scroll-mt-32 space-y-3">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-emerald-500/25">
                      <div className="flex items-center gap-2 min-w-0">
                        {renderDragHandle('Tasks')}
                        <span className="text-sm font-mono font-bold text-emerald-400 shrink-0">
                          {layoutNumbers.tasks}.
                        </span>
                        <h2 className="font-display text-2xl sm:text-[1.7rem] font-bold tracking-tight text-white truncate">
                          Tasks
                        </h2>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="label-scandi text-emerald-400/80 hidden sm:inline">
                          To-Do &amp; Due Dates
                        </span>
                        {renderHeaderControls('Tasks')}
                      </div>
                    </div>
                    <TasksSection
                      tasks={tasks}
                      onCommitTasks={handleCommitTasks}
                      storageError={tasksStorageError}
                      onDismissStorageError={() => setTasksStorageError(null)}
                      onOpenTaskBoard={() => setCurrentTab('tasks')}
                      isAmoledTheme={studioTheme === 'amoled'}
                      isPearlTheme={studioTheme === 'pearl'}
                    />
                  </section>
                );
              } else if (secId === 'focus') {
                sectionBody = (
                  <div className={`grid ${TRIAD_GRID_CLASSES[visibleTriadCount]} gap-6`}>
                    {/* Study Focus Quota Card */}
                    <section id="section-focus" className="scroll-mt-36 lg:scroll-mt-32 space-y-3">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-emerald-500/25">
                        <div className="flex items-center gap-2 min-w-0">
                          {renderDragHandle('Focus Quota, Break & Sleep')}
                          <span className="text-sm font-mono font-bold text-emerald-400 shrink-0">
                            {layoutNumbers.focus}.
                          </span>
                          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-emerald-50 truncate">
                            {activeModeDisplay.deskSectionHeading}
                          </h2>
                        </div>
                        {renderHeaderControls('Focus Quota, Break & Sleep')}
                      </div>
                      <StudyQuotaCard
                        completedStudyMinutesToday={studyMinutesToday}
                        isStudyActive={activeSession?.type === 'study'}
                        isSessionPaused={!!activeSession?.isPaused}
                        activeStudyDurationSeconds={activeSession?.type === 'study' ? activeSeconds : 0}
                        activePlannedMinutes={
                          activeSession?.type === 'study' ? activeSession.plannedDurationMinutes : undefined
                        }
                        activePlannedSeconds={
                          activeSession?.type === 'study'
                            ? activeSession.plannedDurationSeconds ??
                              (activeSession.plannedDurationMinutes
                                ? activeSession.plannedDurationMinutes * 60
                                : undefined)
                            : undefined
                        }
                        activeBlockTargetMinutes={
                          activeSession?.type === 'study' ? activeSession.blockTargetMinutes : undefined
                        }
                        activeReviewTopicId={
                          activeSession?.type === 'study' ? activeSession.reviewTopicId : undefined
                        }
                        studyDeficitCarryForwardMinutes={studyDeficitCarryForwardMinutes}
                        currentStreak={derivedStreak}
                        highestStreak={disciplineStreakStats.highestStreak}
                        level={profile.level || 1}
                        selectedDate={selectedDate}
                        catchUpMode={
                          isBankMode &&
                          selectedDate === activeDate &&
                          studyDeficitCarryForwardMinutes > 0 &&
                          isFreeDay(selectedDate, dayOffDates)
                            ? isValidYmd(selectedDate) &&
                              (parseLocalYmd(selectedDate).getDay() === 0 ||
                                parseLocalYmd(selectedDate).getDay() === 6)
                              ? 'weekend'
                              : 'dayoff'
                            : null
                        }
                        isDayOff={
                          isValidYmd(selectedDate) &&
                          parseLocalYmd(selectedDate).getDay() >= 1 &&
                          parseLocalYmd(selectedDate).getDay() <= 5 &&
                          dayOffDates.includes(selectedDate)
                        }
                        canToggleDayOff={
                          isValidYmd(selectedDate) &&
                          parseLocalYmd(selectedDate).getDay() >= 1 &&
                          parseLocalYmd(selectedDate).getDay() <= 5 &&
                          !rolledOverDates.includes(selectedDate)
                        }
                        onToggleDayOff={() => {
                          if (!isValidYmd(selectedDate)) return;
                          const dow = parseLocalYmd(selectedDate).getDay();
                          if (dow === 0 || dow === 6) return;
                          if (rolledOverDates.includes(selectedDate)) return;
                          setDayOffDates((prev) => {
                            const exists = prev.includes(selectedDate);
                            const next = exists
                              ? prev.filter((d) => d !== selectedDate)
                              : [...prev, selectedDate];
                            return normalizeDayOffDates(next);
                          });
                        }}
                        isCosmicTheme={studioTheme === 'cosmic'}
                        isPearlTheme={studioTheme === 'pearl'}
                        studyGameState={studyGameState}
                        onUpdateStudyGameState={setStudyGameState}
                        onOpenStudyModeGuide={(modeId) => setGuideModalModeId(modeId)}
                        recallPromptSignal={recallPromptSignal}
                        hanseiPromptSignal={hanseiPromptSignal}
                        onStartStudy={(topic) => handleStartSession('study', topic)}
                        onStartModeStudy={(payload) =>
                          handleStartSession('study', payload.topic, undefined, {
                            plannedDurationMinutes: payload.plannedDurationMinutes,
                            plannedDurationSeconds: payload.plannedDurationSeconds,
                            blockTargetMinutes: payload.blockTargetMinutes,
                            gameMode: payload.gameMode,
                            gamePhase: payload.gamePhase,
                            reviewTopicId: payload.reviewTopicId,
                          })
                        }
                        onStartModeBreak={(mins, phase) =>
                          handleStartSession(
                            'break',
                            phase === 'long_break' ? 'Long Break' : 'Short Break',
                            undefined,
                            {
                              plannedDurationMinutes: mins,
                              gameMode: studyGameState.activeMode,
                              gamePhase: phase || 'short_break',
                            }
                          )
                        }
                        onPauseSession={handlePauseSession}
                        onResumeSession={handleResumeSession}
                        onStopSession={handleStopSession}
                        onDiscardSession={handleDiscardSession}
                        onLogPastStudy={(opts) => handleLogPastEntry(opts)}
                        onOpenProgress={() => setProgressModalActivity('study')}
                        onOpenGamesSettings={() => {
                          setSettingsInitialTab('games');
                          setIsSettingsOpen(true);
                        }}
                      />
                    </section>

                    {/* Mode-aware Break Card (2-Hour Break Bank strictly in Bank Mode) */}
                    {layoutPrefs.breakBank && (
                      <section id="section-break" className="scroll-mt-36 lg:scroll-mt-32 space-y-3">
                        <div className="flex items-baseline gap-2 pb-2 border-b border-amber-500/25">
                          <span className="text-sm font-mono font-bold text-amber-400">
                            {layoutNumbers.break}.
                          </span>
                          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-amber-50">
                            {activeModeDisplay.breakSectionHeading}
                          </h2>
                        </div>
                        <BreakBankCard
                          usedBreakMinutesToday={breakMinutesToday}
                          isBreakActive={activeSession?.type === 'break'}
                          isSessionPaused={!!activeSession?.isPaused}
                          activeBreakDurationSeconds={activeSession?.type === 'break' ? activeSeconds : 0}
                          activePlannedMinutes={
                            activeSession?.type === 'break' ? activeSession.plannedDurationMinutes : undefined
                          }
                          bankedCarryForwardMinutes={bankedCarryForwardMinutes}
                          selectedDate={selectedDate}
                          studyGameState={studyGameState}
                          isPearlTheme={studioTheme === 'pearl'}
                          onStartBreak={() => handleStartSession('break', 'Break')}
                          onStartModeBreak={(mins, phase) =>
                            handleStartSession(
                              'break',
                              phase === 'long_break' ? 'Long Break' : 'Short Break',
                              undefined,
                              {
                                plannedDurationMinutes: mins,
                                gameMode: studyGameState.activeMode,
                                gamePhase: phase || 'short_break',
                              }
                            )
                          }
                          onPauseSession={handlePauseSession}
                          onResumeSession={handleResumeSession}
                          onStopBreak={handleStopSession}
                          onDiscardBreak={handleDiscardSession}
                          onLogPastBreak={(opts) =>
                            handleLogPastEntry({
                              type: 'break',
                              ...opts,
                            })
                          }
                          onOpenProgress={() => setProgressModalActivity('break')}
                          currentStreak={breakStreakStats.currentStreak}
                          highestStreak={breakStreakStats.highestStreak}
                        />
                      </section>
                    )}

                    {/* 8-Hour Restorative Sleep Tracker Card */}
                    {layoutPrefs.sleep && (
                      <section id="section-sleep" className="scroll-mt-36 lg:scroll-mt-32 space-y-3">
                        <div className="flex items-baseline gap-2 pb-2 border-b border-indigo-500/25">
                          <span className="text-sm font-mono font-bold text-indigo-400">
                            {layoutNumbers.sleep}.
                          </span>
                          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-indigo-50">
                            Restorative Sleep
                          </h2>
                        </div>
                        <SleepTrackerCard
                          sleepMinutesToday={sleepMinutesToday}
                          isSleepActive={activeSession?.type === 'sleep'}
                          isSessionPaused={!!activeSession?.isPaused}
                          activeSleepDurationSeconds={activeSession?.type === 'sleep' ? activeSeconds : 0}
                          todaySleepEntry={todaySleepEntry}
                          onStartSleep={() => handleStartSession('sleep', 'Restorative Sleep')}
                          onPauseSession={handlePauseSession}
                          onResumeSession={handleResumeSession}
                          onStopSleep={handleStopSession}
                          onLogCustomSleep={handleLogCustomSleep}
                          onUndoSleep={handleDeleteEntry}
                          onOpenProgress={() => setProgressModalActivity('sleep')}
                          selectedDate={selectedDate}
                          currentStreak={sleepStreakStats.currentStreak}
                          highestStreak={sleepStreakStats.highestStreak}
                          isPearlTheme={studioTheme === 'pearl'}
                        />
                      </section>
                    )}
                  </div>
                );
              } else if (secId === 'habits' && layoutPrefs.habits) {
                const badHabitsZoneToday = getTimePartsInZone(
                  Date.now(),
                  smartReminderSettings.timeZone
                ).ymd;
                sectionBody = (
                  <section id="section-habits" className="scroll-mt-36 lg:scroll-mt-32 space-y-3 pt-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-purple-500/25">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          {renderDragHandle('Habits')}
                          <span className="text-sm font-mono font-bold text-purple-400 shrink-0">
                            {layoutNumbers.habits}.
                          </span>
                          <h2 className="font-display text-2xl sm:text-[1.7rem] font-bold tracking-tight text-purple-50 truncate">
                            Habits
                          </h2>
                        </div>

                        {/* Sub-tab Switcher: Daily Habits | Bad Habits (Optional) */}
                        <div
                          role="tablist"
                          aria-label="Habits views"
                          className="inline-flex items-center gap-1 p-1 rounded-xl border border-zinc-800/90 bg-zinc-950/75 shrink-0"
                        >
                          <button
                            type="button"
                            role="tab"
                            aria-selected={habitsSubTab === 'daily'}
                            onClick={() => {
                              playDeskClick();
                              setHabitsSubTab('daily');
                            }}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                              habitsSubTab === 'daily'
                                ? 'bg-purple-400 text-zinc-950'
                                : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            Daily ({habits.length})
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={habitsSubTab === 'bad'}
                            onClick={() => {
                              playDeskClick();
                              setHabitsSubTab('bad');
                            }}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                              habitsSubTab === 'bad'
                                ? 'bg-emerald-400 text-zinc-950'
                                : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            Bad Habits{badHabitsState.enabled ? ` (${badHabitsState.habits.length})` : ''}
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {habitsSubTab === 'daily' && (
                          <button
                            type="button"
                            onClick={() =>
                              setHabitsManagerState({
                                isOpen: true,
                                mode: 'customize',
                                habit: null,
                              })
                            }
                            className="interactive-press flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-zinc-950 bg-gradient-to-r from-purple-400 to-fuchsia-300 hover:brightness-110 rounded-lg transition-all cursor-pointer shadow-[0_0_18px_-4px_rgba(192,132,252,0.55)]"
                          >
                            <Sliders className="w-3.5 h-3.5" />
                            <span>Customize</span>
                          </button>
                        )}
                        {renderHeaderControls('Habits')}
                      </div>
                    </div>

                    {habitsSubTab === 'bad' ? (
                      <BadHabitsTabView
                        state={badHabitsState}
                        onChangeState={setBadHabitsState}
                        selectedDate={selectedDate}
                        todayYmd={badHabitsZoneToday}
                        studioTheme={studioTheme}
                      />
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                        {habits.map((habit) => {
                          const isThisHabitActive = activeSessionMatchesHabit(
                            activeSession,
                            habit,
                            habits
                          );
                          return (
                            <HabitCard
                              key={habit.id}
                              habit={habit}
                              allHabits={habits}
                              todayEntries={entries}
                              isHabitActive={isThisHabitActive}
                              isSessionPaused={isThisHabitActive ? !!activeSession?.isPaused : false}
                              activeHabitDurationSeconds={isThisHabitActive ? activeSeconds : 0}
                              onStartHabitTimer={(h) => handleStartSession(h.entryType, h.name, h.id)}
                              onPauseSession={handlePauseSession}
                              onResumeSession={handleResumeSession}
                              onStopSession={handleStopSession}
                              onLogCustomHabit={handleToggleHabit}
                              onUndoEntry={handleDeleteEntry}
                              onEditHabit={(h) =>
                                setHabitsManagerState({
                                  isOpen: true,
                                  mode: 'edit',
                                  habit: h,
                                })
                              }
                              onOpenProgress={(h) => setProgressModalActivity(`habit:${h.id}`)}
                              selectedDate={selectedDate}
                              anchorTodayYmd={activeDate}
                              isPearlTheme={studioTheme === 'pearl'}
                            />
                          );
                        })}
                        <div className="col-span-full flex items-center justify-center gap-4 pt-1">
                          <span
                            className={`h-px flex-1 max-w-24 sm:max-w-36 ${
                              studioTheme === 'pearl'
                                ? 'bg-gradient-to-r from-transparent to-[#d6bcc8]'
                                : 'bg-gradient-to-r from-transparent to-zinc-800'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              playDeskClick();
                              setHabitsManagerState({
                                isOpen: true,
                                mode: 'add',
                                habit: null,
                              });
                            }}
                            title="Add Habits"
                            aria-label="Add Habits"
                            className={`group relative inline-flex items-center justify-center h-12 min-w-12 px-3.5 rounded-full border transition-all duration-300 ease-out cursor-pointer hover:scale-[1.03] active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                              studioTheme === 'pearl'
                                ? 'bg-gradient-to-br from-[#0d7055] to-[#084d3a] border-[#0b5e47]/80 text-[#ffffff] shadow-[0_10px_28px_-6px_rgba(11,94,71,0.45)] hover:shadow-[0_14px_32px_-6px_rgba(11,94,71,0.58)]'
                                : 'bg-gradient-to-br from-emerald-400/20 via-zinc-900/95 to-zinc-950 border-emerald-400/50 text-emerald-300 hover:border-emerald-300 hover:text-emerald-100 hover:from-emerald-400/30 shadow-[0_8px_28px_-6px_rgba(16,185,129,0.35),inset_0_1px_0_rgba(255,255,255,0.12)] hover:shadow-[0_12px_34px_-6px_rgba(52,211,153,0.5),inset_0_1px_0_rgba(255,255,255,0.2)]'
                            }`}
                          >
                            <Plus
                              className="w-5 h-5 shrink-0 transition-transform duration-300 group-hover:rotate-90"
                              strokeWidth={2.35}
                            />
                            <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 text-xs font-semibold tracking-wide transition-all duration-300 ease-out group-hover:max-w-28 group-hover:opacity-100 group-hover:ml-2 group-focus-visible:max-w-28 group-focus-visible:opacity-100 group-focus-visible:ml-2">
                              Add Habits
                            </span>
                          </button>
                          <span
                            className={`h-px flex-1 max-w-24 sm:max-w-36 ${
                              studioTheme === 'pearl'
                                ? 'bg-gradient-to-l from-transparent to-[#d6bcc8]'
                                : 'bg-gradient-to-l from-transparent to-zinc-800'
                            }`}
                          />
                        </div>
                      </div>
                    )}
                  </section>
                );
              } else if (secId === 'timeline') {
                sectionBody = (
                  <section id="section-timeline" className="scroll-mt-36 lg:scroll-mt-32 space-y-3 pt-2">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-cyan-500/25">
                      <div className="flex items-center gap-2 min-w-0">
                        {renderDragHandle('Progress & Graphs')}
                        <span className="text-sm font-mono font-bold text-cyan-400 shrink-0">
                          {layoutNumbers.timeline}.
                        </span>
                        <h2 className="font-display text-2xl sm:text-[1.7rem] font-bold tracking-tight text-cyan-50 truncate">
                          Activity Progress &amp; Hourly Flow
                        </h2>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="label-scandi text-cyan-400/80 hidden sm:inline">
                          Hours · Weeks · Months · Years
                        </span>
                        {renderHeaderControls('Progress & Graphs')}
                      </div>
                    </div>
                    <ActivityProgressStudio
                      entries={entries}
                      habits={habits}
                      selectedDate={selectedDate}
                      activeActivityFilter={progressActivityFilter}
                      onChangeActivityFilter={setProgressActivityFilter}
                      template={progressTemplate}
                      onChangeTemplate={handleChangeProgressTemplate}
                      onDeleteEntry={handleDeleteEntry}
                      onReassignEntryToPrevDay={handleReassignEntryToPrevDay}
                      activeDesk={activeDeskTelemetry}
                      vaultEntries={vaultEntries}
                      achievementsCount={achievements.length}
                      profile={profile}
                      activeDate={activeDate}
                      currentStreak={derivedStreak}
                      dayOffDates={dayOffDates}
                      isCosmicTheme={studioTheme === 'cosmic'}
                      isAmoledTheme={studioTheme === 'amoled'}
                      isPearlTheme={studioTheme === 'pearl'}
                      visibility={activityVisibility}
                      rankPulseEnabled={layoutPrefs.rankPulse}
                      timetablePeriods={timetableState.periods}
                      onNavigateToActivity={handleNavigateToActivity}
                    />
                  </section>
                );
              }

              if (!sectionBody) return null;

              return (
                <motion.div
                  key={`home-sec-${secId}`}
                  ref={(el) => {
                    sectionContainerRefs.current[secId] = el;
                  }}
                  layout={sectionDrag?.isDragging ? 'position' : false}
                  transition={{ type: 'spring', stiffness: 320, damping: 32 }}
                  className={`relative transition-opacity duration-150 ${
                    isBeingDragged ? 'opacity-45' : ''
                  }`}
                >
                  {showDropAbove && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-6 inset-x-0 z-20 flex items-center gap-2"
                    >
                      <div className="h-0.5 flex-1 rounded-full bg-emerald-400" />
                      <span className="px-2 py-0.5 rounded bg-emerald-400 text-zinc-950 text-[10px] font-mono font-bold">
                        Drop here · #{String(draggedIdx !== -1 && secIdx > draggedIdx ? secIdx : secIdx + 1).padStart(2, '0')}
                      </span>
                      <div className="h-0.5 flex-1 rounded-full bg-emerald-400" />
                    </div>
                  )}
                  {sectionBody}
                  {showDropBelowLast && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -bottom-6 inset-x-0 z-20 flex items-center gap-2"
                    >
                      <div className="h-0.5 flex-1 rounded-full bg-emerald-400" />
                      <span className="px-2 py-0.5 rounded bg-emerald-400 text-zinc-950 text-[10px] font-mono font-bold">
                        Drop here · #{String(orderedHomeSections.length).padStart(2, '0')}
                      </span>
                      <div className="h-0.5 flex-1 rounded-full bg-emerald-400" />
                    </div>
                  )}
                </motion.div>
              );
            })}

            {sectionDrag?.isDragging &&
              typeof document !== 'undefined' &&
              createPortal(
                <div
                  style={{
                    left: `${Math.min(window.innerWidth - 240, Math.max(12, sectionDrag.clientX + 14))}px`,
                    top: `${Math.max(12, Math.min(window.innerHeight - 48, sectionDrag.clientY - 18))}px`,
                  }}
                  className="pointer-events-none fixed z-[9998] px-3 py-1.5 rounded-lg border border-emerald-400/70 bg-[var(--surface-panel)]/95 backdrop-blur-md text-xs font-medium text-white shadow-2xl flex items-center gap-2"
                >
                  <GripVertical className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="truncate max-w-[180px]">{sectionDrag.label}</span>
                </div>,
                document.body
              )}
          </div>
        )}

        {/* Tab 2: Simple Activity Progress & Graphs */}
        {currentTab === 'timeline' && (
          <ActivityProgressStudio
            entries={entries}
            habits={habits}
            selectedDate={selectedDate}
            activeActivityFilter={progressActivityFilter}
            onChangeActivityFilter={setProgressActivityFilter}
            template={progressTemplate}
            onChangeTemplate={handleChangeProgressTemplate}
            onDeleteEntry={handleDeleteEntry}
            onReassignEntryToPrevDay={handleReassignEntryToPrevDay}
            activeDesk={activeDeskTelemetry}
            vaultEntries={vaultEntries}
            achievementsCount={achievements.length}
            profile={profile}
            activeDate={activeDate}
            currentStreak={derivedStreak}
            dayOffDates={dayOffDates}
            isCosmicTheme={studioTheme === 'cosmic'}
            isAmoledTheme={studioTheme === 'amoled'}
            isPearlTheme={studioTheme === 'pearl'}
            visibility={activityVisibility}
            rankPulseEnabled={layoutPrefs.rankPulse}
            timetablePeriods={timetableState.periods}
            onNavigateToActivity={handleNavigateToActivity}
          />
        )}

        {/* Tab 3 (Right next to Progress & Graphs): Dedicated Timetable & Focus Workspace */}
        {currentTab === 'timetable' && (
          <TimetableSection
            timetableState={timetableState}
            selectedDate={selectedDate}
            currentSystemDate={currentSystemDate}
            habits={habits}
            entries={entries}
            timetableAlertsEnabled={
              smartReminderSettings.enabled && smartReminderSettings.timetableAlertsEnabled
            }
            onToggleTimetableAlerts={() =>
              handleUpdateReminderSettings({
                ...smartReminderSettings,
                enabled:
                  !smartReminderSettings.enabled &&
                  !smartReminderSettings.timetableAlertsEnabled
                    ? true
                    : smartReminderSettings.enabled,
                timetableAlertsEnabled: !smartReminderSettings.timetableAlertsEnabled,
              })
            }
            reminderSound={smartReminderSettings.reminderSound}
            customReminderSound={smartReminderSettings.customReminderSound}
            onChangeReminderSound={(preset: ReminderSoundPreset) =>
              handleUpdateReminderSettings({
                ...smartReminderSettings,
                soundEnabled: true,
                reminderSound: preset,
              })
            }
            onOpenReminderSoundSettings={() => {
              setSettingsInitialTab('reminders');
              setIsSettingsOpen(true);
            }}
            onChangeLayout={handleTimetableChangeLayout}
            onChangeDayBounds={handleTimetableChangeDayBounds}
            onUpsertPeriod={handleTimetableUpsertPeriod}
            onDeletePeriod={handleTimetableDeletePeriod}
            onApplyTemplate={handleTimetableApplyTemplate}
            onTogglePeriodComplete={handleTimetableToggleComplete}
            onUndo={handleTimetableUndo}
            onRedo={handleTimetableRedo}
            isCosmicTheme={studioTheme === 'cosmic'}
            isAmoledTheme={studioTheme === 'amoled'}
            isPearlTheme={studioTheme === 'pearl'}
          />
        )}

        {/* Tab: Dedicated Task Board */}
        {currentTab === 'tasks' && (
          <TaskBoardTab
            tasks={tasks}
            onCommitTasks={handleCommitTasks}
            storageError={tasksStorageError}
            onDismissStorageError={() => setTasksStorageError(null)}
            isAmoledTheme={studioTheme === 'amoled'}
            isPearlTheme={studioTheme === 'pearl'}
          />
        )}

        {/* Tab 3: Achievements & News Ticker Studio (next to Timeline & Heatmap) */}
        {layoutPrefs.achievements && currentTab === 'achievements' && (
          <div id="section-achievements" className="scroll-mt-24">
            <AchievementsTab
              achievements={achievements}
              onAddAchievement={handleAddAchievement}
              onUpdateAchievement={handleUpdateAchievement}
              onDeleteAchievement={handleDeleteAchievement}
              tickerSettings={tickerSettings}
              onUpdateTickerSettings={setTickerSettings}
              onFlashTickerNow={() => setTickerFlashTrigger((n) => n + 1)}
            />
          </div>
        )}

        {/* Tab 4: Vault of Lost Time (6h Bank mode only) */}
        {currentTab === 'vault' && isBankMode && (
          <div id="section-vault" className="scroll-mt-24">
            <VaultOfLostTime
              vaultEntries={vaultEntries}
              vaultWeeklySummaries={vaultWeeklySummaries}
              currentSystemDate={currentSystemDate}
              decisionItems={decisionItems}
              onKeepCarriedDecision={handleKeepCarriedDecision}
              onVaultDecision={handleVaultDecision}
              onCarryForwardVaultEntry={handleCarryForwardVaultEntry}
              onUpdateVaultNote={handleUpdateVaultNote}
              onReopenTodayVaultEntry={handleReopenTodayVaultEntry}
            />
          </div>
        )}

        {/* Tab 5: Screen Time (Golden Highlighted · Coming Soon) */}
        {currentTab === 'screentime' && (
          <div id="section-screentime" className="scroll-mt-24">
            <ScreenTimeTab studioTheme={studioTheme} />
          </div>
        )}

        {/* Tab: Kaira's Weekly Review Archive & Preview */}
        {currentTab === 'weekly_review' && (
          <WeeklyReviewTab
            reviews={weeklyReviewState.reviews}
            currentWeekPreview={currentWeekPreview}
            seenWeekStarts={weeklyReviewState.seenWeekStarts}
            recentlyDeletedReview={recentlyDeletedReview}
            onOpenPresentation={handleOpenWeeklyReviewPresentation}
            onDeleteReview={handleDeleteWeeklyReview}
            onUndoDeleteReview={handleUndoDeleteWeeklyReview}
            onDismissUndoBanner={() => setRecentlyDeletedReview(null)}
            onBackToDesk={() => setCurrentTab('desk')}
            studioTheme={studioTheme}
            activityStreaks={activityStreaksMap}
          />
        )}
      </main>

      {/* Summary-Only Wrap Up Today Modal (Desk Logout) */}
      <WrapUpSummaryModal
        isOpen={isWrapUpOpen}
        onCancel={() => setIsWrapUpOpen(false)}
        onConfirmLogout={handleConfirmWrapUpLogout}
        studiedMinutes={wrapUpSummaryData.studiedMinutes}
        sleepMinutes={wrapUpSummaryData.sleepMinutes}
        habitCompletedCount={wrapUpSummaryData.habitCompletedCount}
        habitTotalCount={wrapUpSummaryData.habitTotalCount}
        showSleepLine={layoutPrefs.sleep}
        showHabitsLine={layoutPrefs.habits}
        studioTheme={studioTheme}
      />

      {/* Next-Day Yesterday Check Modal (independent of Desk Login/Logout) */}
      <DayCloseModal
        isOpen={isDayCloseOpen}
        onClose={() => setIsDayCloseOpen(false)}
        items={decisionItems}
        currentCarryMinutes={studyDeficitCarryForwardMinutes}
        onKeepCarried={handleKeepCarriedDecision}
        onSendToVault={handleVaultDecision}
        onApplyAll={handleApplyAllDecisions}
        studioTheme={studioTheme}
      />

      {/* Settings Drawer / Bottom Sheet */}
      <SettingsPanel
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        initialTab={settingsInitialTab}
        layoutPrefs={layoutPrefs}
        onToggleSection={handleToggleLayoutSection}
        onReorderSections={handleReorderVisibleHomeSections}
        onReorderTabs={handleReorderVisibleTabs}
        onResetLayoutOrder={handleResetLayoutOrder}
        onApplyPreset={handleApplyLayoutPreset}
        onToggleVaultAutoSummarize={updateVaultAutoSummarize}
        studioTheme={studioTheme}
        onSelectTheme={handleSelectStudioTheme}
        studioTextStyle={studioTextStyle}
        onSelectTextStyle={handleSelectStudioTextStyle}
        onOpenTutorial={() => {
          setIsSettingsOpen(false);
          setIsReleaseTutorial(false);
          setIsTutorialOpen(true);
        }}
        reminderSettings={smartReminderSettings}
        onUpdateReminderSettings={handleUpdateReminderSettings}
        onPreviewReminder={(kind) =>
          setReminderPreviewSignal({ nonce: Date.now(), kind })
        }
        studyGameState={studyGameState}
        onSelectStudyGameMode={handleSelectStudyGameMode}
        onUpdateStudyGameState={setStudyGameState}
        onOpenStudyModeGuide={(modeId) => setGuideModalModeId(modeId)}
        onResetAppData={handleResetAppData}
        isBlockingModalOpen={
          isAccountOpen || isDayCloseOpen || isWrapUpOpen || motivationModalState.isOpen || !!vaultCompactPrompt || isOnboardingOpen || isTutorialOpen || !!activePresentationReview
        }
      />

      {/* Study Game Mode First-Time / Reference Guide Modal */}
      {guideModalModeId && (
        <StudyGameHowToModal
          isOpen={!!guideModalModeId}
          modeId={guideModalModeId}
          gameState={studyGameState}
          isPearlTheme={studioTheme === 'pearl'}
          isAmoledTheme={studioTheme === 'amoled'}
          onSkip={() => handleCloseStudyModeGuide(true)}
          onConfirm={() => handleCloseStudyModeGuide(true)}
        />
      )}

      {/* Account & Profile Modal */}
      <AccountModal
        isOpen={isAccountOpen}
        onClose={() => setIsAccountOpen(false)}
        studioTheme={studioTheme}
        onOpenWhatsNew={() => setIsWhatsNewOpen(true)}
        onOpenSettings={() => {
          setSettingsInitialTab('layout');
          setIsSettingsOpen(true);
        }}
        onOpenTutorial={() => {
          setIsReleaseTutorial(false);
          setIsTutorialOpen(true);
        }}
        onOpenScreenTime={() => setCurrentTab('screentime')}
        deskEnabled={layoutPrefs.deskTimer}
        isDeskLoggedIn={isDeskLoggedIn}
        onToggleDeskBoundary={handleDayBoundary}
        entries={entries}
        habits={habits}
        tasks={tasks}
        currentStreak={derivedStreak}
        dayOffDates={dayOffDates}
        todayYmd={currentSystemDate}
        visibility={activityVisibility}
        pendingPiggybank={pendingPiggybank}
        xpLedger={xpLedger}
      />

      {/* Smart Reminder Overlay (silenced unless master switch is enabled) */}
      <SmartReminderOverlay
        activeSession={activeSession}
        activeSeconds={activeSeconds}
        isDeskLoggedIn={isDeskLoggedIn}
        isDeskTimerPaused={isDeskTimerPaused}
        deskTrackerEnabled={layoutPrefs.deskTimer}
        periods={timetableState.periods}
        completedOccurrenceKeys={timetableState.completedOccurrenceKeys}
        settings={smartReminderSettings}
        studyGameState={studyGameState}
        onUpdateSettings={handleUpdateReminderSettings}
        onOpenReminderSettings={() => {
          setSettingsInitialTab('reminders');
          setIsSettingsOpen(true);
        }}
        onResumeFocusFromBreak={(ctx) =>
          handleStartSession(ctx.type, ctx.topic, ctx.habitId)
        }
        onNavigateTarget={(target: NotificationRouteTarget) => {
          if (target.tab === 'clock') {
            setClockOpenRequest({ nonce: Date.now(), tab: target.toolTab });
          } else {
            setCurrentTab(target.tab);
            if (target.tab === 'desk' && target.sectionId) {
              const domId =
                target.sectionId === 'section-study' ? 'section-focus' : target.sectionId;
              window.setTimeout(() => {
                document.getElementById(domId)?.scrollIntoView({ behavior: 'smooth' });
              }, 60);
            }
          }
        }}
        previewSignal={reminderPreviewSignal}
      />

      {/* Minimal Bottom-Right Corner Clock & Floating Timer Tools (Consistent Across All Pages) */}
      <CornerClockTimer
        studioTheme={studioTheme}
        reminderSettings={smartReminderSettings}
        openRequest={clockOpenRequest}
      />

      {/* First-Open After Software Update Changelog */}
      <WhatsNewModal
        isOpen={isWhatsNewOpen}
        onClose={handleCloseWhatsNew}
        onLaunchUpdateGuide={handleOpenCurrentReleaseGuide}
        studioTheme={studioTheme}
      />

      {/* Custom Habits Management Modal */}
      <CustomHabitsManager
        isOpen={habitsManagerState.isOpen}
        mode={habitsManagerState.mode}
        initialEditHabit={habitsManagerState.habit}
        onClose={() =>
          setHabitsManagerState((prev) => ({ ...prev, isOpen: false, habit: null }))
        }
        habits={habits}
        onSaveHabits={handleSaveHabits}
      />

      {/* Day Login & Logout Beep & Motivation Animation Modal */}
      <MotivationModal
        isOpen={motivationModalState.isOpen}
        onClose={() => setMotivationModalState((prev) => ({ ...prev, isOpen: false }))}
        type={motivationModalState.type}
        timestamp={motivationModalState.timestamp}
      />

      {/* Kaira's Weekly Review Card Presentation */}
      <KairaWeeklyReviewPresentation
        review={activePresentationReview}
        isOpen={!!activePresentationReview}
        onClose={() => setActivePresentationReview(null)}
        onFinish={handleFinishWeeklyReviewPresentation}
        studioTheme={studioTheme}
        activityStreaks={activityStreaksMap}
      />

      {/* First-Time Premium Onboarding Wizard (after Splash on fresh install / reset) */}
      <FirstTimeOnboardingModal
        isOpen={isOnboardingOpen}
        studioTheme={studioTheme}
        onComplete={handleCompleteOnboarding}
      />

      {/* Interactive Anime Guide Feature Walkthrough with Live Arrows & Typewriter Text */}
      <RobotTutorialModal
        isOpen={isTutorialOpen}
        isReleaseTutorial={isReleaseTutorial}
        stepIds={isReleaseTutorial ? getReleaseTutorialStepIds(CURRENT_APP_VERSION) : undefined}
        releaseSteps={isReleaseTutorial ? getReleaseTutorialSteps(CURRENT_APP_VERSION) : undefined}
        onSkipForNow={handleSkipTutorialForNow}
        onDoNotShowAgain={handleDoNotShowTutorialAgain}
        onCompleteLesson={handleCompleteTutorialLesson}
        onNavigateTab={(tab) => setCurrentTab(tab)}
        onControlOverlays={({ accountOpen, settingsOpen, settingsTab }) => {
          setIsAccountOpen(accountOpen);
          setIsSettingsOpen(settingsOpen);
          if (settingsTab) {
            setSettingsInitialTab(settingsTab);
          }
        }}
        studyGameState={studyGameState}
        studioTheme={studioTheme}
        layoutPrefs={layoutPrefs}
        userName={profile.displayName}
      />

      {/* Left-Edge Hover / Mobile Swipe-Left Quick Life Activity Shortcode Drawer */}
      {layoutPrefs.life && (
        <LifeShortcodeDrawer
          activeSession={activeSession}
          todayEntries={entries}
          selectedDate={selectedDate}
          anchorTodayYmd={activeDate}
          isPearlTheme={studioTheme === 'pearl'}
          onStartLifeTimer={(topic) => handleStartSession('life', topic)}
          onPauseSession={handlePauseSession}
          onResumeSession={handleResumeSession}
          onStopSession={handleStopSession}
          onLogPastLifeActivity={handleLogLifeActivity}
          onUndoEntry={handleDeleteEntry}
        />
      )}

      {/* Vault Compaction First-Time Confirmation Modal (nothing deleted before confirmation) */}
      {vaultCompactPrompt && !isAccountOpen && !isSettingsOpen && (
        <div
          className="fixed inset-0 z-[72] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
          aria-labelledby="vault-compact-title"
        >
          <div className="w-full max-w-md bg-[var(--surface-panel)] border border-zinc-800 rounded-2xl p-6 shadow-2xl relative space-y-4">
            <button
              type="button"
              onClick={handleSnoozeVaultCompaction}
              aria-label="Close prompt"
              className="absolute top-4 right-4 p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800/80 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-start gap-3 pr-8">
              <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/35 shrink-0">
                <Archive className="w-5 h-5 text-amber-300" />
              </div>
              <div className="space-y-1">
                <h2
                  id="vault-compact-title"
                  className="font-display text-lg sm:text-xl font-bold tracking-tight text-white"
                >
                  Tidy up old Vault entries?
                </h2>
                <p className="text-xs font-mono text-amber-300 tabular-nums">
                  {vaultCompactPrompt.entryCount}{' '}
                  {vaultCompactPrompt.entryCount === 1 ? 'entry' : 'entries'} from{' '}
                  {vaultCompactPrompt.weeksCount}{' '}
                  {vaultCompactPrompt.weeksCount === 1 ? 'week' : 'weeks'},{' '}
                  {vaultCompactPrompt.totalHours} h total
                </p>
              </div>
            </div>

            <p className="text-xs font-sans text-zinc-300 leading-relaxed">
              Older weeks will keep only a weekly total. You can&apos;t carry forward these old entries afterwards.
            </p>

            <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleSnoozeVaultCompaction}
                className="px-3.5 py-2 rounded-xl border border-zinc-800 bg-zinc-950 text-xs font-medium text-zinc-300 hover:text-white transition-colors cursor-pointer"
              >
                Not now
              </button>
              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  setSettingsInitialTab('data');
                  setIsSettingsOpen(true);
                }}
                className="px-3.5 py-2 rounded-xl border border-zinc-700 bg-zinc-900 text-xs font-medium text-zinc-100 hover:border-emerald-400/60 transition-colors cursor-pointer"
              >
                Export backup first
              </button>
              <button
                type="button"
                onClick={handleConfirmVaultCompaction}
                className="interactive-press px-4 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-zinc-950 text-xs font-bold transition-colors cursor-pointer"
              >
                Summarize now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Per-Activity Interactive Progress Modal (Triggered from Homepage Cards) */}
      <ActivityProgressModal
        activityFilter={progressModalActivity}
        onClose={() => setProgressModalActivity(null)}
        entries={entries}
        habits={habits}
        selectedDate={selectedDate}
        template={progressTemplate}
        onChangeTemplate={handleChangeProgressTemplate}
        onOpenFullSection={handleOpenFullProgressSection}
        onNavigateToActivity={handleNavigateToActivity}
        activeDesk={activeDeskTelemetry}
        visibility={activityVisibility}
        isCosmicTheme={studioTheme === 'cosmic'}
        isPearlTheme={studioTheme === 'pearl'}
      />
    </div>
    </MotionConfig>
  );
}
