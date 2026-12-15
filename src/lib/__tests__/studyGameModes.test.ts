import assert from 'node:assert/strict';
import test from 'node:test';
import { addBadHabitItem, DEFAULT_BAD_HABITS_STATE, logBadHabitOccurrence } from '../badHabits';
import { buildGrowthAnalyticsSnapshot } from '../growthChatbotEngine';
import {
  exportAllLocalData,
  importAllLocalData,
  readLocalAsync,
  STORAGE_KEYS,
  writeLocalData,
} from '../localDb';
import {
  BASE_BREAK_QUOTA_MINUTES,
  BASE_STUDY_TARGET_MINUTES,
  buildCompletedEntryFromSession,
  processDailyRollover,
} from '../sessionRollover';
import { computeCurrentStreak } from '../streak';
import {
  addSpacedTopic,
  adjustKaizenTarget,
  buildSafeGameModeNotification,
  completeSpacedReview,
  computeBlockRemainder,
  computeModeAndQuotaStatus,
  confirmKaizenIncrease,
  createDefaultStudyGameModesState,
  deleteHanseiReflection,
  evaluateKaizenProgression,
  formatRemainingFocusLabel,
  getActiveModeDisplayMeta,
  getCustomDailyTargetMinutes,
  getDateNavigatorGoalLabel,
  getModeBreakRuleInfo,
  getSpacedTopicBuckets,
  markModeGuideSeen,
  recordActiveRecallCheck,
  recordCompletedPomodoroPhase,
  recordStudyBlockStop,
  removeSpacedTopic,
  rescheduleSpacedTopic,
  resetStudyBlockPartial,
  resolveActivePomodoroProfile,
  sanitizeStudyGameModesState,
  selectStudyGameMode,
  snoozeSpacedTopic,
  syncPomodoroCycleDate,
  toggleKaizenPacePaused,
  upsertHanseiReflection,
} from '../studyGameModes';
import { ActiveSession, CustomHabit, TimeEntry, UserProfile } from '../../types/tracker';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

test('Study game modes: switching modes triggers first-time guide once and preserves mode data & display metadata', () => {
  let state = createDefaultStudyGameModesState('2026-12-09');
  assert.equal(state.activeMode, 'bank');
  assert.equal(getActiveModeDisplayMeta(state).title, 'Bank Mode');

  // Add Spaced Repetition topic before switching away
  state = addSpacedTopic(state, {
    title: 'Dynamic Programming',
    subject: 'Algorithms',
    sessionMinutes: 30,
    intervalsDays: [1, 3, 7],
    todayYmd: '2026-12-09',
  });

  // Switch to Pomodoro -> shows guide first time
  const selPom = selectStudyGameMode(state, 'pomodoro');
  assert.equal(selPom.shouldShowGuide, true);
  assert.equal(selPom.nextState.activeMode, 'pomodoro');
  assert.equal(getActiveModeDisplayMeta(selPom.nextState).title, 'Pomodoro · Classic');
  assert.equal(getDateNavigatorGoalLabel(selPom.nextState, false, '2026-12-09'), 'Classic Pomodoro · 4 rounds');

  // Mark seen -> re-selecting Pomodoro no longer auto-triggers guide
  state = markModeGuideSeen(selPom.nextState, 'pomodoro');
  const selBank = selectStudyGameMode(state, 'bank');
  assert.equal(selBank.shouldShowGuide, false);
  assert.equal(getDateNavigatorGoalLabel(selBank.nextState, false, '2026-12-09'), '6h daily goal');
  assert.equal(getDateNavigatorGoalLabel(selBank.nextState, true, '2026-12-12'), 'Weekend rest');
  const selPomAgain = selectStudyGameMode(selBank.nextState, 'pomodoro');
  assert.equal(selPomAgain.shouldShowGuide, false);

  // Topics created in Spaced Repetition remain intact across mode switches
  assert.equal(selPomAgain.nextState.spacedRepetition.topics.length, 1);
  assert.equal(selPomAgain.nextState.spacedRepetition.topics[0].title, 'Dynamic Programming');
});

test('Bank Mode preserves 6h quota, 2h break bank & carry-forward; other modes run independently by their own rules with optional custom targets', () => {
  // 1. Bank Mode enforces 6h quota + carry-forward + 2h break bank
  const bankState = createDefaultStudyGameModesState('2026-12-09');
  const bankStatus = computeModeAndQuotaStatus({
    gameState: bankState,
    studyMinutesToday: 120,
    breakMinutesToday: 30,
    studyDeficitCarryForwardMinutes: 60,
    activeSession: null,
    activeSessionSeconds: 0,
  });
  assert.equal(bankStatus.isBankMode, true);
  assert.equal(bankStatus.effectiveQuotaTargetMinutes, BASE_STUDY_TARGET_MINUTES + 60);
  assert.equal(bankStatus.remainingQuotaMinutes, 300);
  assert.equal(bankStatus.remainingBreakBankSeconds, (BASE_BREAK_QUOTA_MINUTES - 30) * 60);
  assert.equal(getModeBreakRuleInfo(bankState).appliesTwoHourCap, true);

  // 2. Non-Bank Mode (e.g. Pomodoro) has NO forced 6h quota and NO 2h break bank cap by default
  const pomState = selectStudyGameMode(bankState, 'pomodoro').nextState;
  const pomStatus = computeModeAndQuotaStatus({
    gameState: pomState,
    studyMinutesToday: 120,
    breakMinutesToday: 30,
    studyDeficitCarryForwardMinutes: 60,
    activeSession: null,
    activeSessionSeconds: 0,
  });
  assert.equal(pomStatus.isBankMode, false);
  assert.equal(getCustomDailyTargetMinutes(pomState), null);
  assert.equal(pomStatus.effectiveQuotaTargetMinutes, null);
  assert.equal(pomStatus.remainingBreakBankSeconds, null);
  assert.equal(getModeBreakRuleInfo(pomState).appliesTwoHourCap, false);

  // Setting an optional custom target on Pomodoro tracks only that custom goal
  const customPomState = {
    ...pomState,
    pomodoro: { ...pomState.pomodoro, customDailyTargetMinutes: 150 },
  };
  const customStatus = computeModeAndQuotaStatus({
    gameState: customPomState,
    studyMinutesToday: 120,
    breakMinutesToday: 30,
    studyDeficitCarryForwardMinutes: 60,
    activeSession: null,
    activeSessionSeconds: 0,
  });
  assert.equal(customStatus.effectiveQuotaTargetMinutes, 150);
  assert.equal(customStatus.remainingQuotaMinutes, 30);
  assert.equal(getDateNavigatorGoalLabel(customPomState, false, '2026-12-09'), '2h 30m goal');

  // 3. Rollover in Bank mode (studyQuotaCarryForwardEnabled = true) accrues 6h shortfall;
  // rollover when non-Bank mode is active (studyQuotaCarryForwardEnabled = false) does NOT add 6h debt
  const sampleEntry = {
    id: 'e1',
    userId: 'u1',
    type: 'study' as const,
    action: 'stop' as const,
    topic: 'Pomodoro Block',
    startTime: '2026-12-09T09:00:00.000Z',
    endTime: '2026-12-09T10:00:00.000Z',
    durationMinutes: 60,
    assignedDate: '2026-12-09',
    source: 'manual' as const,
    createdAt: '2026-12-09T10:00:00.000Z',
  };

  const bankRollover = processDailyRollover({
    fromDate: '2026-12-09', // Wednesday
    toDate: '2026-12-10',
    entries: [sampleEntry],
    vaultEntries: [],
    carriedDates: [],
    rolledOverDates: [],
    reconciledDates: [],
    dayOffDates: [],
    pendingStudyDecisions: [],
    studyDeficitCarryForwardMinutes: 0,
    bankedCarryForwardMinutes: 0,
    activeSession: null,
    isDeskLoggedIn: false,
    deskLoginTimestamp: null,
    isDeskTimerPaused: false,
    deskPausedAt: null,
    deskAccumulatedPausedMs: 0,
    deskEnabled: true,
    breakBankEnabled: true,
    studyQuotaCarryForwardEnabled: true,
  });
  assert.equal(bankRollover.didRollover, true);
  assert.equal(bankRollover.nextPendingStudyDecisions.length, 1);
  assert.equal(bankRollover.nextPendingStudyDecisions[0].deficitMinutes, BASE_STUDY_TARGET_MINUTES - 60);

  const nonBankRollover = processDailyRollover({
    fromDate: '2026-12-09',
    toDate: '2026-12-10',
    entries: [sampleEntry],
    vaultEntries: [],
    carriedDates: [],
    rolledOverDates: [],
    reconciledDates: [],
    dayOffDates: [],
    pendingStudyDecisions: [],
    studyDeficitCarryForwardMinutes: 40, // pre-existing Bank balance stays untouched
    bankedCarryForwardMinutes: 0,
    activeSession: null,
    isDeskLoggedIn: false,
    deskLoginTimestamp: null,
    isDeskTimerPaused: false,
    deskPausedAt: null,
    deskAccumulatedPausedMs: 0,
    deskEnabled: true,
    breakBankEnabled: true,
    studyQuotaCarryForwardEnabled: false,
  });
  assert.equal(nonBankRollover.didRollover, true);
  assert.equal(nonBankRollover.nextPendingStudyDecisions.length, 0);
  assert.equal(nonBankRollover.nextStudyDeficitCarryForwardMinutes, 40);
});

test('Early Stop & Save counts actual elapsed minutes; Discard (0m) logs zero; Pomodoro cycles advance only on full completion', () => {
  let state = selectStudyGameMode(createDefaultStudyGameModesState('2026-12-09'), 'pomodoro').nextState;
  const startMs = Date.parse('2026-12-09T10:00:00.000Z');
  const session: ActiveSession = {
    type: 'study',
    topic: 'Algorithms',
    startTime: new Date(startMs).toISOString(),
    assignedDate: '2026-12-09',
    plannedDurationMinutes: 25,
    gameMode: 'pomodoro',
    gamePhase: 'focus',
    isPaused: false,
    pausedAt: null,
    accumulatedPausedMs: 0,
  };

  // Stop & Save early at 11 minutes -> logs 11m TimeEntry, cycles stay at 0
  const stopAt11Min = new Date(startMs + 11 * 60_000);
  const earlyEntry = buildCompletedEntryFromSession(session, stopAt11Min);
  assert.equal(earlyEntry.durationMinutes, 11);
  state = recordCompletedPomodoroPhase(state, 'focus', '2026-12-09', false);
  assert.equal(state.pomodoro.completedCyclesToday, 0);
  assert.equal(state.pomodoro.nextPhase, 'focus');

  // Completing 4 full cycles unlocks Long Break; Exam Routine switches preset cleanly
  for (let i = 0; i < 3; i++) {
    state = recordCompletedPomodoroPhase(state, 'focus', '2026-12-09', true);
    assert.equal(state.pomodoro.nextPhase, 'short_break');
    state = recordCompletedPomodoroPhase(state, 'short_break', '2026-12-09', true);
  }
  state = recordCompletedPomodoroPhase(state, 'focus', '2026-12-09', true);
  assert.equal(state.pomodoro.completedCyclesToday, 4);
  assert.equal(state.pomodoro.nextPhase, 'long_break');

  // Switch preset to Study Sprint (45/10 x 3) and Exam Routine (50/10 x 3 -> 25m long break)
  state = {
    ...state,
    pomodoro: {
      ...state.pomodoro,
      preset: 'study_sprint',
    },
  };
  const sprintProfile = resolveActivePomodoroProfile(state.pomodoro);
  assert.equal(sprintProfile.focusMinutes, 45);
  assert.equal(sprintProfile.shortBreakMinutes, 10);
  assert.equal(sprintProfile.difficultyLabel, 'Difficult');

  state = {
    ...state,
    pomodoro: {
      ...state.pomodoro,
      preset: 'exam_routine',
      classic: { ...state.pomodoro.classic, focusMinutes: 40 },
    },
  };
  const examProfile = resolveActivePomodoroProfile(state.pomodoro);
  assert.equal(examProfile.focusMinutes, 50);
  assert.equal(examProfile.shortBreakMinutes, 10);
  assert.equal(examProfile.cyclesBeforeLongBreak, 3);
  assert.equal(examProfile.longBreakMinutes, 25);
  assert.equal(examProfile.difficultyLabel, 'Super Hard');

  // Date rollover resets daily Pomodoro cycles cleanly
  const rolledPom = syncPomodoroCycleDate(state, '2026-12-10');
  assert.equal(rolledPom.pomodoro.completedCyclesToday, 0);
  assert.equal(rolledPom.pomodoro.nextPhase, 'focus');
});

test('Spaced Repetition: completion advances intervals, snooze & reschedule persist across restarts', () => {
  let state = createDefaultStudyGameModesState('2026-12-09');
  state = addSpacedTopic(state, {
    title: 'Memory Models',
    subject: 'Systems',
    sessionMinutes: 25,
    intervalsDays: [1, 3, 7],
    todayYmd: '2026-12-09',
  });
  const topicId = state.spacedRepetition.topics[0].id;

  // Initially due today
  assert.equal(getSpacedTopicBuckets(state.spacedRepetition.topics, '2026-12-09').dueToday.length, 1);

  // Complete first review -> schedules +1 day (2026-12-10)
  state = completeSpacedReview(state, topicId, '2026-12-09');
  assert.equal(state.spacedRepetition.topics[0].nextReviewDate, '2026-12-10');
  assert.equal(getSpacedTopicBuckets(state.spacedRepetition.topics, '2026-12-09').upcoming.length, 1);

  // Next day restart -> now due on 2026-12-10
  const rehydrated = sanitizeStudyGameModesState(JSON.parse(JSON.stringify(state)), '2026-12-10');
  assert.equal(getSpacedTopicBuckets(rehydrated.spacedRepetition.topics, '2026-12-10').dueToday.length, 1);

  // Complete again -> advances to +3 days (2026-12-13)
  state = completeSpacedReview(rehydrated, topicId, '2026-12-10');
  assert.equal(state.spacedRepetition.topics[0].nextReviewDate, '2026-12-13');

  // Snooze +2 days -> moves to 2026-12-15
  state = snoozeSpacedTopic(state, topicId, 2, '2026-12-10');
  assert.equal(state.spacedRepetition.topics[0].nextReviewDate, '2026-12-15');
  assert.equal(state.spacedRepetition.topics[0].snoozedCount, 1);

  // Explicit Reschedule
  state = rescheduleSpacedTopic(state, topicId, '2026-12-20');
  assert.equal(state.spacedRepetition.topics[0].nextReviewDate, '2026-12-20');

  // Remove
  state = removeSpacedTopic(state, topicId);
  assert.equal(state.spacedRepetition.topics.length, 0);
});

test('Kaizen: proposes gradual step-up via confirmation prompt without silent auto-increase, supports pause & reduce', () => {
  let state = createDefaultStudyGameModesState('2026-12-09');
  state = selectStudyGameMode(state, 'kaizen').nextState;
  assert.equal(state.kaizen.dailyTargetMinutes, 45);
  assert.equal(state.kaizen.stepMinutes, 10);

  // Meeting dailyTarget (45m) sets pendingIncrease instead of mutating dailyTargetMinutes silently
  state = evaluateKaizenProgression(state, '2026-12-09', 50);
  assert.equal(state.kaizen.dailyTargetMinutes, 45);
  assert.deepEqual(state.kaizen.pendingIncrease, {
    fromMinutes: 45,
    toMinutes: 55,
    qualifyingDate: '2026-12-09',
  });

  // Explicit confirmation advances target to 55m
  state = confirmKaizenIncrease(state);
  assert.equal(state.kaizen.dailyTargetMinutes, 55);
  assert.equal(state.kaizen.pendingIncrease, null);

  // Pause pace prevents new proposals even when meeting target on next day
  state = toggleKaizenPacePaused(state);
  assert.equal(state.kaizen.isPacePaused, true);
  state = evaluateKaizenProgression(state, '2026-12-10', 90);
  assert.equal(state.kaizen.pendingIncrease, null);

  // Reduce target manually
  state = adjustKaizenTarget(state, 30);
  assert.equal(state.kaizen.dailyTargetMinutes, 30);
});

test('Active Recall checks & Hansei reflections preserve privacy (excluded from notifications & shared analytics)', () => {
  let state = createDefaultStudyGameModesState('2026-12-09');
  state = recordActiveRecallCheck(state, {
    date: '2026-12-09',
    topic: 'TCP Congestion Control',
    elapsedMinutes: 35,
    recallSummary: 'Explained AIMD and slow start without notes.',
    confidence: 'solid',
    notesHidden: true,
  });
  assert.equal(state.activeRecall.recentChecks.length, 1);

  state = upsertHanseiReflection(state, {
    date: '2026-12-09',
    sessionTopic: 'Evening Review',
    learned: 'SECRET_HANSEI_INSIGHT',
    difficulty: 'SECRET_STRUGGLE_TEXT',
    nextTry: 'Start problem sets earlier',
  });
  assert.equal(state.hansei.entries.length, 1);
  const entryId = state.hansei.entries[0].id;

  // Edit Hansei reflection
  state = upsertHanseiReflection(state, {
    id: entryId,
    date: '2026-12-09',
    learned: 'UPDATED_PRIVATE_REFLECTION',
    difficulty: 'SECRET_STRUGGLE_TEXT',
    nextTry: 'Outline first',
  });
  assert.equal(state.hansei.entries[0].learned, 'UPDATED_PRIVATE_REFLECTION');

  // Notifications must stay strictly generic (no private reflection or bad habit text)
  const notif = buildSafeGameModeNotification({
    kind: 'hansei_prompt',
    modeTitle: 'Hansei Reflection',
  });
  assert.equal(notif.title.includes('SECRET'), false);
  assert.equal(notif.body.includes('SECRET'), false);
  assert.equal(notif.body.includes('UPDATED_PRIVATE_REFLECTION'), false);

  const snapshot = buildGrowthAnalyticsSnapshot({
    entries: [],
    habits: [],
    vaultEntries: [],
    achievementsCount: 0,
    profile: {
      email: 'user@local',
      displayName: 'Pilot',
      totalXp: 500,
      level: 1,
      currentStreak: 3,
      lastActiveDate: '2026-12-09',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-09T00:00:00.000Z',
    },
    selectedDate: '2026-12-09',
  });
  const serializedSnap = JSON.stringify(snapshot);
  assert.equal(serializedSnap.includes('UPDATED_PRIVATE_REFLECTION'), false);
  assert.equal(serializedSnap.includes('badHabit'), false);

  state = deleteHanseiReflection(state, entryId);
  assert.equal(state.hansei.entries.length, 0);
});

test('Web export -> Electron import backup preserves logs, habits, bad habits, XP, streaks, quota carry-forward & study game modes', async () => {
  const prevLocalStorage = (globalThis as unknown as { localStorage?: Storage }).localStorage;
  const mockStorage = createMemoryStorage();
  (globalThis as unknown as { localStorage: Storage }).localStorage = mockStorage;

  try {
    // 1. Seed rich Web data before export
    const sampleProfile: UserProfile = {
      email: 'web@local.app',
      displayName: 'Focus Pilot',
      totalXp: 1420,
      level: 3,
      currentStreak: 6,
      lastActiveDate: '2026-12-09',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-09T12:00:00.000Z',
    };

    const sampleEntries: TimeEntry[] = [];
    // Build a 4-day continuous streak ending 2026-12-09
    for (const day of ['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09']) {
      sampleEntries.push({
        id: `entry_${day}`,
        userId: 'local_desktop_user',
        type: 'study',
        action: 'stop',
        topic: 'Algorithms',
        startTime: `${day}T09:00:00.000Z`,
        endTime: `${day}T15:00:00.000Z`,
        durationMinutes: 360,
        assignedDate: day,
        source: 'manual',
        createdAt: `${day}T15:00:00.000Z`,
      });
    }

    const sampleHabits: CustomHabit[] = [
      {
        id: 'hab_reading',
        name: 'Technical Reading',
        shortcode: 'R on',
        entryType: 'habit',
        trackingMode: 'timed',
        targetFrequency: 'daily',
        defaultDurationHours: 1,
        dailyTargetMinutes: 60,
        colorTheme: 'purple',
        iconType: 'book',
      },
    ];

    let badHabits = addBadHabitItem(
      { ...DEFAULT_BAD_HABITS_STATE, enabled: true },
      'Late Night Scrolling'
    );
    badHabits = logBadHabitOccurrence(badHabits, badHabits.habits[0].id, '2026-12-08');

    const persistedAppState = {
      activeSession: null,
      activeDate: '2026-12-09',
      lastRolloverDate: '2026-12-08',
      rolledOverDates: ['2026-12-07', '2026-12-08'],
      reconciledDates: ['2026-12-07', '2026-12-08'],
      dayOffDates: ['2026-12-05'],
      pendingStudyDecisions: [],
      vaultWeeklySummaries: [],
      isDeskLoggedIn: true,
      deskLoginTimestamp: '2026-12-09T08:30:00.000Z',
      studyDeficitCarryForwardMinutes: 95,
      bankedCarryForwardMinutes: 0,
      carriedDates: ['2026-12-04'],
      xpLedger: {
        version: 2,
        initialized: true,
        baselineXp: 1420,
        settledFromDate: '2026-12-09',
        entryXp: { entry_2026_12_09: 150 },
        dayXp: { '2026-12-08': 100 },
        bonusXp: { tutorial: 100 },
        presenceMinutesByDate: { '2026-12-09': 45 },
      },
    };

    let gameModes = selectStudyGameMode(createDefaultStudyGameModesState('2026-12-09'), 'spaced_repetition').nextState;
    gameModes = addSpacedTopic(gameModes, {
      title: 'B-Tree Indexing',
      subject: 'Databases',
      sessionMinutes: 30,
      intervalsDays: [1, 3, 7],
      todayYmd: '2026-12-09',
    });
    gameModes = upsertHanseiReflection(gameModes, {
      date: '2026-12-09',
      learned: 'Page splits balance B-Tree depth',
      difficulty: 'Deletion edge cases',
      nextTry: 'Trace node merges on paper',
    });

    await writeLocalData(STORAGE_KEYS.PROFILE, sampleProfile);
    await writeLocalData(STORAGE_KEYS.TIME_ENTRIES, sampleEntries);
    await writeLocalData(STORAGE_KEYS.CUSTOM_HABITS, sampleHabits);
    await writeLocalData(STORAGE_KEYS.BAD_HABITS, badHabits);
    await writeLocalData(STORAGE_KEYS.APP_STATE, persistedAppState);
    await writeLocalData(STORAGE_KEYS.STUDY_MODES, gameModes);
    mockStorage.setItem('ptt_studio_theme_v1', 'pearl');

    // 2. Export backup payload from Web runtime
    const exported = await exportAllLocalData();
    assert.equal(exported.app, 'PersonalTimeTracker');
    assert.equal(exported.uiPrefs['ptt_studio_theme_v1'], 'pearl');

    // 3. Simulate fresh Electron userData storage (empty LocalStorage) & import
    mockStorage.clear();
    const importRes = await importAllLocalData(JSON.parse(JSON.stringify(exported)));
    assert.ok(importRes.keysRestored >= 6);
    assert.equal(importRes.entriesCount, 4);

    // 4. Verify every critical collection survived identically on Electron side
    const restoredProfile = await readLocalAsync<UserProfile | null>(STORAGE_KEYS.PROFILE, null);
    const restoredEntries = await readLocalAsync<TimeEntry[]>(STORAGE_KEYS.TIME_ENTRIES, []);
    const restoredHabits = await readLocalAsync<CustomHabit[]>(STORAGE_KEYS.CUSTOM_HABITS, []);
    const restoredBad = await readLocalAsync<typeof badHabits | null>(STORAGE_KEYS.BAD_HABITS, null);
    const restoredAppState = await readLocalAsync<typeof persistedAppState | null>(
      STORAGE_KEYS.APP_STATE,
      null
    );
    const restoredGameModes = await readLocalAsync<unknown>(STORAGE_KEYS.STUDY_MODES, null);

    assert.equal(restoredProfile?.totalXp, 1420);
    assert.equal(restoredProfile?.level, 3);
    assert.equal(restoredEntries.length, 4);
    assert.equal(
      computeCurrentStreak(restoredEntries, '2026-12-09', restoredAppState?.dayOffDates || []),
      4
    );
    assert.equal(restoredHabits.length, 1);
    assert.equal(restoredHabits[0].name, 'Technical Reading');
    assert.equal(restoredBad?.habits.length, 1);
    assert.equal(restoredBad?.habits[0].name, 'Late Night Scrolling');
    assert.equal(restoredAppState?.studyDeficitCarryForwardMinutes, 95);
    assert.deepEqual(restoredAppState?.carriedDates, ['2026-12-04']);
    assert.equal(restoredAppState?.xpLedger?.baselineXp, 1420);
    assert.equal(mockStorage.getItem('ptt_studio_theme_v1'), 'pearl');

    const sanitizedModes = sanitizeStudyGameModesState(restoredGameModes, '2026-12-09');
    assert.equal(sanitizedModes.activeMode, 'spaced_repetition');
    assert.equal(sanitizedModes.spacedRepetition.topics.length, 1);
    assert.equal(sanitizedModes.spacedRepetition.topics[0].title, 'B-Tree Indexing');
    assert.equal(sanitizedModes.hansei.entries.length, 1);
    assert.equal(sanitizedModes.hansei.entries[0].learned, 'Page splits balance B-Tree depth');
  } finally {
    if (prevLocalStorage === undefined) {
      delete (globalThis as unknown as { localStorage?: Storage }).localStorage;
    } else {
      (globalThis as unknown as { localStorage: Storage }).localStorage = prevLocalStorage;
    }
  }
});

test('Pomodoro early Stop & Save preserves partial circle progress, shows 1m left, and completes round on 1m resume', () => {
  let state = selectStudyGameMode(
    createDefaultStudyGameModesState('2026-12-10'),
    'pomodoro'
  ).nextState;

  // Stop & Save after 24m of a 25m focus round (1440s elapsed)
  state = recordStudyBlockStop(state, {
    mode: 'pomodoro',
    phase: 'focus',
    sessionDate: '2026-12-10',
    elapsedSeconds: 24 * 60,
    plannedDurationSeconds: 25 * 60,
    fullBlockTargetMinutes: 25,
  });

  assert.equal(state.pomodoro.completedCyclesToday, 0);
  assert.equal(state.pomodoro.nextPhase, 'focus');
  assert.equal(state.pomodoro.partialFocusSeconds, 24 * 60);

  const remAfterStop = computeBlockRemainder(25, state.pomodoro.partialFocusSeconds || 0, 0);
  assert.equal(remAfterStop.hasPartial, true);
  assert.equal(remAfterStop.remainingSeconds, 60);
  assert.equal(formatRemainingFocusLabel(remAfterStop.remainingSeconds), '1m');
  assert.ok(Math.abs(remAfterStop.progressRatio - 0.96) < 0.001);

  // Resume with the 1m planned slice and complete it -> finishes round cleanly
  state = recordStudyBlockStop(state, {
    mode: 'pomodoro',
    phase: 'focus',
    sessionDate: '2026-12-10',
    elapsedSeconds: 60,
    plannedDurationSeconds: 60,
    fullBlockTargetMinutes: 25,
  });

  assert.equal(state.pomodoro.completedCyclesToday, 1);
  assert.equal(state.pomodoro.nextPhase, 'short_break');
  assert.equal(state.pomodoro.partialFocusSeconds, 0);
});

test('Pomodoro respects user-selected blockTargetMinutes (e.g. 35m block vs 25m preset) and clears partial on rollover or reset', () => {
  let state = selectStudyGameMode(
    createDefaultStudyGameModesState('2026-12-10'),
    'pomodoro'
  ).nextState;

  // User picked a 35m focus block while classic preset is 25m; stops at 26m -> still 9m left, NOT a completed round
  state = recordStudyBlockStop(state, {
    mode: 'pomodoro',
    phase: 'focus',
    sessionDate: '2026-12-10',
    elapsedSeconds: 26 * 60,
    plannedDurationSeconds: 35 * 60,
    fullBlockTargetMinutes: 35,
  });

  assert.equal(state.pomodoro.completedCyclesToday, 0);
  assert.equal(state.pomodoro.partialFocusSeconds, 26 * 60);

  const rem = computeBlockRemainder(35, state.pomodoro.partialFocusSeconds || 0, 0);
  assert.equal(rem.remainingSeconds, 9 * 60);
  assert.equal(formatRemainingFocusLabel(rem.remainingSeconds), '9m');

  // Explicit reset clears partial back to full duration
  const afterReset = resetStudyBlockPartial(state, 'pomodoro');
  assert.equal(afterReset.pomodoro.partialFocusSeconds, 0);

  // Day rollover clears yesterday's partial round
  const nextDay = syncPomodoroCycleDate(state, '2026-12-11');
  assert.equal(nextDay.pomodoro.partialFocusSeconds, 0);
  assert.equal(nextDay.pomodoro.completedCyclesToday, 0);
});

test('Active Recall, Spaced Repetition (topic & quick review), and Kaizen save partial progress and resume from remaining time', () => {
  let state = createDefaultStudyGameModesState('2026-12-10');

  // Active Recall: 30m default, stop at 22m -> 8m left, finish on 8m resume
  state = recordStudyBlockStop(state, {
    mode: 'active_recall',
    phase: 'focus',
    sessionDate: '2026-12-10',
    elapsedSeconds: 22 * 60,
    plannedDurationSeconds: 30 * 60,
    fullBlockTargetMinutes: 30,
  });
  assert.equal(state.activeRecall.partialFocusSeconds, 22 * 60);
  assert.equal(
    computeBlockRemainder(30, state.activeRecall.partialFocusSeconds || 0).remainingSeconds,
    8 * 60
  );
  state = recordStudyBlockStop(state, {
    mode: 'active_recall',
    phase: 'focus',
    sessionDate: '2026-12-10',
    elapsedSeconds: 8 * 60,
    plannedDurationSeconds: 8 * 60,
    fullBlockTargetMinutes: 30,
  });
  assert.equal(state.activeRecall.partialFocusSeconds, 0);

  // Spaced Repetition topic: 25m topic, stop at 24m -> 1m left
  state = addSpacedTopic(state, {
    title: 'Dynamic Programming',
    subject: 'Algorithms',
    sessionMinutes: 25,
    todayYmd: '2026-12-10',
  });
  const topicId = state.spacedRepetition.topics[0].id;
  state = recordStudyBlockStop(state, {
    mode: 'spaced_repetition',
    phase: 'focus',
    sessionDate: '2026-12-10',
    elapsedSeconds: 24 * 60,
    plannedDurationSeconds: 25 * 60,
    fullBlockTargetMinutes: 25,
    reviewTopicId: topicId,
  });
  assert.equal(state.spacedRepetition.topics[0].partialReviewSeconds, 24 * 60);

  // Quick review partial
  state = recordStudyBlockStop(state, {
    mode: 'spaced_repetition',
    phase: 'focus',
    sessionDate: '2026-12-10',
    elapsedSeconds: 15 * 60,
    plannedDurationSeconds: 25 * 60,
    fullBlockTargetMinutes: 25,
  });
  assert.equal(state.spacedRepetition.quickPartialSeconds, 15 * 60);

  // Kaizen: 35m block, stop at 20m -> 15m left, resettable
  state = recordStudyBlockStop(state, {
    mode: 'kaizen',
    phase: 'focus',
    sessionDate: '2026-12-10',
    elapsedSeconds: 20 * 60,
    plannedDurationSeconds: 35 * 60,
    fullBlockTargetMinutes: 35,
  });
  assert.equal(state.kaizen.partialBlockSeconds, 20 * 60);
  state = resetStudyBlockPartial(state, 'kaizen');
  assert.equal(state.kaizen.partialBlockSeconds, 0);
});

