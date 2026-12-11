import assert from 'node:assert/strict';
import test from 'node:test';
import { CustomHabit, TimeEntry, WeeklyReviewStoreState } from '../../types/tracker';
import {
  exportAllLocalData,
  importAllLocalData,
  readLocalAsync,
  STORAGE_KEYS,
  writeLocalData,
} from '../localDb';
import {
  buildCurrentWeekPreviewSnapshot,
  buildWeeklyReviewSnapshot,
  DEFAULT_WEEKLY_REVIEW_STORE,
  deleteWeeklyReviewFromStore,
  isWeekCompleted,
  markWeeklyReviewSeen,
  sanitizeWeeklyReviewStore,
  syncCompletedWeeklyReviews,
  undoDeleteWeeklyReviewInStore,
} from '../weeklyReview';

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

function makeHabit(overrides: Partial<CustomHabit> & { id: string; name: string }): CustomHabit {
  return {
    entryType: 'habit',
    shortcode: overrides.id,
    iconType: 'sparkles',
    defaultDurationHours: 0,
    dailyTargetMinutes: 0,
    colorTheme: 'purple',
    ...overrides,
  };
}

function makeEntry(overrides: Partial<TimeEntry> & { id: string; startTime: string }): TimeEntry {
  return {
    userId: 'local_desktop_user',
    type: 'habit',
    action: 'tick',
    topic: 'Habit',
    durationMinutes: 0,
    source: 'manual',
    createdAt: overrides.startTime,
    ...overrides,
  };
}

test('Weekly review rollover generates one completed Mon-Sun snapshot without duplicates on reload', () => {
  // Week 1: Mon 2026-11-30 .. Sun 2026-12-06 (completed when today = 2026-12-09)
  // Current active incomplete week: Mon 2026-12-07 .. Sun 2026-12-13
  assert.equal(isWeekCompleted('2026-12-06', '2026-12-06'), false);
  assert.equal(isWeekCompleted('2026-12-06', '2026-12-07'), true);
  assert.equal(isWeekCompleted('2026-12-13', '2026-12-09'), false);

  const entries: TimeEntry[] = [
    makeEntry({
      id: 'w1_study',
      type: 'study',
      action: 'stop',
      topic: 'Linear Algebra',
      durationMinutes: 180,
      assignedDate: '2026-12-02',
      startTime: '2026-12-02T09:00:00',
      endTime: '2026-12-02T12:00:00',
    }),
    makeEntry({
      id: 'w2_study_active',
      type: 'study',
      action: 'stop',
      topic: 'Systems',
      durationMinutes: 90,
      assignedDate: '2026-12-08',
      startTime: '2026-12-08T10:00:00',
      endTime: '2026-12-08T11:30:00',
    }),
  ];

  // First sync on Wednesday 2026-12-09 creates finalized review for 2026-11-30 only
  const firstSync = syncCompletedWeeklyReviews({
    existingState: DEFAULT_WEEKLY_REVIEW_STORE,
    entries,
    habits: [],
    todayYmd: '2026-12-09',
  });
  assert.equal(firstSync.didChange, true);
  assert.deepEqual(firstSync.createdWeekStarts, ['2026-11-30']);
  assert.equal(firstSync.nextState.reviews.length, 1);
  assert.equal(firstSync.nextState.reviews[0].isPreview, false);
  assert.equal(firstSync.nextState.reviews[0].weekEnd, '2026-12-06');

  // Re-syncing on reload produces zero duplicates and zero mutations
  const secondSync = syncCompletedWeeklyReviews({
    existingState: firstSync.nextState,
    entries,
    habits: [],
    todayYmd: '2026-12-09',
  });
  assert.equal(secondSync.didChange, false);
  assert.deepEqual(secondSync.createdWeekStarts, []);
  assert.equal(secondSync.nextState.reviews.length, 1);

  // Current week can still be previewed live without marking it final
  const preview = buildCurrentWeekPreviewSnapshot({
    todayYmd: '2026-12-09', // Wed -> 3 elapsed days (Mon, Tue, Wed)
    entries,
    habits: [],
  });
  assert.equal(preview.isPreview, true);
  assert.equal(preview.weekStart, '2026-12-07');
  assert.equal(preview.study.elapsedDays, 3);
  assert.equal(preview.study.totalMinutes, 90);
  assert.equal(preview.study.averageMinutesPerDay, 30);
});

test('Weekly review calculates study averages and respects overnight sleep local assignedDate boundaries', () => {
  // Week: Mon 2026-11-30 .. Sun 2026-12-06
  // Prior week: Mon 2026-11-23 .. Sun 2026-11-29
  const entries: TimeEntry[] = [
    // Prior week study: 120m across 2 days (Mon + Tue)
    makeEntry({
      id: 'p_st1',
      type: 'study',
      action: 'stop',
      topic: 'Reading',
      durationMinutes: 120,
      assignedDate: '2026-11-24',
      startTime: '2026-11-24T09:00:00',
    }),
    // Prior week sleep: 420m (7h) for 1 night
    makeEntry({
      id: 'p_sl1',
      type: 'sleep',
      action: 'stop',
      topic: 'Sleep',
      durationMinutes: 420,
      assignedDate: '2026-11-25',
      startTime: '2026-11-25T23:00:00',
    }),
    // Current week study: 210m (Day 1) + 210m (Day 3) = 420m across 2 days -> 60m/day over 7 days
    makeEntry({
      id: 'c_st1',
      type: 'study',
      action: 'stop',
      topic: 'Algorithms',
      durationMinutes: 210,
      assignedDate: '2026-11-30',
      startTime: '2026-11-30T09:00:00',
    }),
    makeEntry({
      id: 'c_st2',
      type: 'study',
      action: 'stop',
      topic: 'Algorithms',
      durationMinutes: 210,
      assignedDate: '2026-12-02',
      startTime: '2026-12-02T14:00:00',
    }),
    // Overnight sleep started after midnight on Dec 07 (Monday) but assigned to Sunday Dec 06
    makeEntry({
      id: 'c_sl_sunday_late',
      type: 'sleep',
      action: 'stop',
      topic: 'Night Sleep',
      durationMinutes: 480,
      assignedDate: '2026-12-06',
      startTime: '2026-12-07T01:15:00',
      endTime: '2026-12-07T09:15:00',
    }),
    // Normal night in same week: Dec 01 -> 420m
    makeEntry({
      id: 'c_sl_tue',
      type: 'sleep',
      action: 'stop',
      topic: 'Night Sleep',
      durationMinutes: 420,
      assignedDate: '2026-12-01',
      startTime: '2026-12-01T23:30:00',
      endTime: '2026-12-02T06:30:00',
    }),
    // Next week's night assigned to Mon Dec 07 -> must NOT bleed into Dec 06 week
    makeEntry({
      id: 'next_wk_sl',
      type: 'sleep',
      action: 'stop',
      topic: 'Night Sleep',
      durationMinutes: 540,
      assignedDate: '2026-12-07',
      startTime: '2026-12-07T22:30:00',
    }),
  ];

  const snapshot = buildWeeklyReviewSnapshot({
    weekStart: '2026-11-30',
    entries,
    habits: [],
    dailyStudyTargetMinutes: 180,
  });

  // Study: 420m total, 2 days studied, 420 / 7 = 60m per day; +250% vs 120m last week
  assert.equal(snapshot.study.totalMinutes, 420);
  assert.equal(snapshot.study.daysStudied, 2);
  assert.equal(snapshot.study.averageMinutesPerDay, 60);
  assert.equal(snapshot.study.goalDaysMet, 2);
  assert.equal(snapshot.study.comparison.status, 'comparable');
  assert.equal(snapshot.study.comparison.pctChange, 250);

  // Sleep: 480 + 420 = 900m across 2 nights -> 450m (7h 30m) per night, without counting next week's 540m
  assert.equal(snapshot.sleep.totalMinutes, 900);
  assert.equal(snapshot.sleep.nightsLogged, 2);
  assert.equal(snapshot.sleep.averageMinutesPerNight, 450);

  // Per-day visual series match Mon..Sun (Mon Nov 30, Tue Dec 1, Wed Dec 2, Sun Dec 6)
  assert.deepEqual(snapshot.dailyStudyMinutes, [210, 0, 210, 0, 0, 0, 0]);
  assert.deepEqual(snapshot.dailySleepMinutes, [0, 420, 0, 0, 0, 0, 480]);
  assert.deepEqual(snapshot.dailyGoalStatus, ['hit', 'none', 'hit', 'none', 'none', 'rest', 'rest']);

  // Next week keeps its own Dec 07 sleep session
  const nextWeekSnapshot = buildWeeklyReviewSnapshot({
    weekStart: '2026-12-07',
    entries,
    habits: [],
  });
  assert.equal(nextWeekSnapshot.sleep.totalMinutes, 540);
  assert.equal(nextWeekSnapshot.sleep.nightsLogged, 1);
  assert.equal(nextWeekSnapshot.sleep.averageMinutesPerNight, 540);
});

test('Weekly review highlights every habit mode in native units, never mixes units, and flags New / Not enough data honestly', () => {
  const timedPiano = makeHabit({
    id: 'piano',
    name: 'Piano Practice',
    trackingMode: 'timed',
    targetFrequency: 'weekly',
    dailyTargetMinutes: 180, // 3h weekly target
    colorTheme: 'amber',
  });
  const tickMeditate = makeHabit({
    id: 'meditate',
    name: 'Meditate',
    trackingMode: 'tick',
    targetFrequency: 'daily',
    colorTheme: 'purple',
  });
  const counterWater = makeHabit({
    id: 'water',
    name: 'Hydration',
    trackingMode: 'counter',
    targetFrequency: 'daily',
    dailyTargetCount: 2000,
    unitLabel: 'ml',
    colorTheme: 'blue',
  });
  const counterPages = makeHabit({
    id: 'pages',
    name: 'Reading Pages',
    trackingMode: 'counter',
    targetFrequency: 'weekly',
    dailyTargetCount: 100,
    unitLabel: 'pages',
    colorTheme: 'emerald',
  });
  const subRoutine = makeHabit({
    id: 'evening',
    name: 'Evening Prep',
    trackingMode: 'subhabits',
    targetFrequency: 'daily',
    subHabits: [
      { id: 's1', title: 'Tidy desk' },
      { id: 's2', title: 'Journal' },
    ],
    colorTheme: 'rose',
  });
  const modeShifted = makeHabit({
    id: 'walk',
    name: 'Morning Walk',
    trackingMode: 'counter',
    targetFrequency: 'daily',
    dailyTargetCount: 5000,
    unitLabel: 'steps',
    modeHistory: [
      { date: '2026-12-01', from: 'tick', to: 'counter' },
    ],
  });

  const habits = [timedPiano, tickMeditate, counterWater, counterPages, subRoutine, modeShifted];

  const entries: TimeEntry[] = [
    // Prior week (2026-11-23..29): higher Piano (200m vs 120m -> -40%), walk was tick mode before switch
    makeEntry({
      id: 'p_piano',
      habitId: 'piano',
      topic: 'Piano Practice',
      trackingMode: 'timed',
      durationMinutes: 200,
      assignedDate: '2026-11-25',
      startTime: '2026-11-25T17:00:00',
    }),
    makeEntry({
      id: 'p_walk_tick',
      habitId: 'walk',
      topic: 'Morning Walk',
      trackingMode: 'tick',
      assignedDate: '2026-11-25',
      startTime: '2026-11-25T07:00:00',
    }),
    // Target week (2026-11-30..2026-12-06):
    // Piano timed: 120m (2h / 3h, -40% vs 200m)
    makeEntry({
      id: 'c_piano',
      habitId: 'piano',
      topic: 'Piano Practice',
      trackingMode: 'timed',
      durationMinutes: 120,
      assignedDate: '2026-12-02',
      startTime: '2026-12-02T17:00:00',
    }),
    // Meditate tick: 5 distinct days (6 logs) -> "5 of 7 days", New this week
    makeEntry({ id: 'm1', habitId: 'meditate', topic: 'Meditate', trackingMode: 'tick', assignedDate: '2026-11-30', startTime: '2026-11-30T07:00:00' }),
    makeEntry({ id: 'm1b', habitId: 'meditate', topic: 'Meditate', trackingMode: 'tick', assignedDate: '2026-11-30', startTime: '2026-11-30T21:00:00' }),
    makeEntry({ id: 'm2', habitId: 'meditate', topic: 'Meditate', trackingMode: 'tick', assignedDate: '2026-12-01', startTime: '2026-12-01T07:00:00' }),
    makeEntry({ id: 'm3', habitId: 'meditate', topic: 'Meditate', trackingMode: 'tick', assignedDate: '2026-12-02', startTime: '2026-12-02T07:00:00' }),
    makeEntry({ id: 'm4', habitId: 'meditate', topic: 'Meditate', trackingMode: 'tick', assignedDate: '2026-12-03', startTime: '2026-12-03T07:00:00' }),
    makeEntry({ id: 'm5', habitId: 'meditate', topic: 'Meditate', trackingMode: 'tick', assignedDate: '2026-12-04', startTime: '2026-12-04T07:00:00' }),
    // Hydration counter: 3,200 ml across 2 days (never converted to hours, never merged with pages)
    makeEntry({ id: 'w1', habitId: 'water', topic: 'Hydration', trackingMode: 'counter', habitAmount: 2000, unit: 'ml', assignedDate: '2026-11-30', startTime: '2026-11-30T11:00:00' }),
    makeEntry({ id: 'w2', habitId: 'water', topic: 'Hydration', trackingMode: 'counter', habitAmount: 1200, unit: 'ml', assignedDate: '2026-12-01', startTime: '2026-12-01T11:00:00' }),
    // Pages counter: 90 pages (target 100 pages)
    makeEntry({ id: 'pg1', habitId: 'pages', topic: 'Reading Pages', trackingMode: 'counter', habitAmount: 90, unit: 'pages', assignedDate: '2026-12-03', startTime: '2026-12-03T20:00:00' }),
    // Subhabits routine: 2/2 on Dec 01, 2/2 on Dec 02, 1/2 on Dec 03 -> 5 / 14 steps (36%)
    makeEntry({ id: 'sb1', habitId: 'evening', topic: 'Evening Prep', trackingMode: 'subhabits', completedSubHabitIds: ['s1', 's2'], assignedDate: '2026-12-01', startTime: '2026-12-01T22:00:00' }),
    makeEntry({ id: 'sb2', habitId: 'evening', topic: 'Evening Prep', trackingMode: 'subhabits', completedSubHabitIds: ['s1', 's2'], assignedDate: '2026-12-02', startTime: '2026-12-02T22:00:00' }),
    makeEntry({ id: 'sb3', habitId: 'evening', topic: 'Evening Prep', trackingMode: 'subhabits', completedSubHabitIds: ['s1'], assignedDate: '2026-12-03', startTime: '2026-12-03T22:00:00' }),
    // Walk counter in Dec (after mode switch on Dec 01 from tick -> counter): comparison must be 'insufficient' ("Not enough data")
    makeEntry({ id: 'wk1', habitId: 'walk', topic: 'Morning Walk', trackingMode: 'counter', habitAmount: 6000, unit: 'steps', assignedDate: '2026-12-05', startTime: '2026-12-05T08:00:00' }),
  ];

  const snapshot = buildWeeklyReviewSnapshot({
    weekStart: '2026-11-30',
    entries,
    habits,
  });

  // Top 3 respects distinct activities without mixing units or losing native metrics
  assert.equal(snapshot.topActivities.length, 3);
  const pianoTop = snapshot.topActivities.find((h) => h.id === 'habit:piano');
  const pagesTop = snapshot.topActivities.find((h) => h.id === 'habit:pages');
  const meditateTop = snapshot.topActivities.find((h) => h.id === 'habit:meditate');

  assert.equal(pagesTop?.metricKind, 'counter');
  assert.equal(pagesTop?.formattedValue, '90 pages');
  assert.equal(pagesTop?.unitLabel, 'pages');
  assert.equal(pagesTop?.comparison.status, 'new');
  assert.equal(pagesTop?.comparison.shortBadge, 'New');

  assert.equal(meditateTop?.metricKind, 'tick');
  assert.equal(meditateTop?.formattedValue, '5 of 7 days');
  assert.equal(meditateTop?.eventCount, 6);
  assert.equal(meditateTop?.comparison.shortBadge, 'New');

  assert.equal(pianoTop?.metricKind, 'duration');
  assert.equal(pianoTop?.formattedValue, '2h');
  assert.equal(pianoTop?.comparison.status, 'comparable');
  assert.equal(pianoTop?.comparison.pctChange, -40);

  // Most consistent habit picks Meditate (5 completed days)
  assert.equal(snapshot.consistency.mostConsistentHabit?.id, 'habit:meditate');

  // Verify subhabits & mode-shifted habit evaluations explicitly
  const subOnly = buildWeeklyReviewSnapshot({
    weekStart: '2026-11-30',
    entries,
    habits: [subRoutine],
  });
  assert.equal(subOnly.topActivity?.metricKind, 'subhabits');
  assert.equal(subOnly.topActivity?.formattedValue, '5 / 14 steps (36%)');

  const waterOnly = buildWeeklyReviewSnapshot({
    weekStart: '2026-11-30',
    entries,
    habits: [counterWater],
  });
  assert.equal(waterOnly.topActivity?.formattedValue, '3,200 ml');
  assert.equal(waterOnly.study.totalMinutes, 0);

  // Mode-switched habit across weeks returns "Not enough data" rather than bogus tick-vs-steps math
  const shiftedOnly = buildWeeklyReviewSnapshot({
    weekStart: '2026-11-30',
    entries,
    habits: [modeShifted],
  });
  assert.equal(shiftedOnly.topActivity?.comparison.status, 'insufficient');
  assert.equal(shiftedOnly.topActivity?.comparison.shortBadge, 'Not enough data');
});

test('Deleting and undoing a weekly review preserves source logs and prevents silent regeneration on reload', () => {
  const entries: TimeEntry[] = [
    makeEntry({
      id: 'src_study',
      type: 'study',
      action: 'stop',
      topic: 'Physics',
      durationMinutes: 150,
      assignedDate: '2026-12-01',
      startTime: '2026-12-01T10:00:00',
    }),
  ];
  const entriesSnapshotBefore = JSON.stringify(entries);

  const synced = syncCompletedWeeklyReviews({
    existingState: DEFAULT_WEEKLY_REVIEW_STORE,
    entries,
    habits: [],
    todayYmd: '2026-12-09',
  });
  assert.equal(synced.nextState.reviews.length, 1);

  const seenState = markWeeklyReviewSeen(synced.nextState, '2026-11-30');
  assert.deepEqual(seenState.seenWeekStarts, ['2026-11-30']);

  // Delete review card
  const { nextState: afterDelete, deletedReview } = deleteWeeklyReviewFromStore(seenState, '2026-11-30');
  assert.ok(deletedReview);
  assert.equal(afterDelete.reviews.length, 0);
  assert.deepEqual(afterDelete.dismissedWeekStarts, ['2026-11-30']);
  // Source logs remain completely untouched
  assert.equal(JSON.stringify(entries), entriesSnapshotBefore);

  // Reload/sync respects dismissedWeekStarts and does NOT regenerate deleted week
  const afterReload = syncCompletedWeeklyReviews({
    existingState: afterDelete,
    entries,
    habits: [],
    todayYmd: '2026-12-09',
  });
  assert.equal(afterReload.didChange, false);
  assert.equal(afterReload.nextState.reviews.length, 0);

  // Undo restores the deleted review cleanly and clears dismissal
  const afterUndo = undoDeleteWeeklyReviewInStore(afterReload.nextState, deletedReview);
  assert.equal(afterUndo.reviews.length, 1);
  assert.equal(afterUndo.reviews[0].weekStart, '2026-11-30');
  assert.deepEqual(afterUndo.dismissedWeekStarts, []);
});

test('Backup export and import round-trip weekly review snapshots and dismiss history cleanly', async () => {
  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevStorage = (globalThis as Record<string, unknown>).localStorage;
  const mockStorage = createMemoryStorage();
  (globalThis as Record<string, unknown>).localStorage = mockStorage;
  (globalThis as Record<string, unknown>).window = {
    localStorage: mockStorage,
    dispatchEvent: () => true,
  };

  try {
    const entries: TimeEntry[] = [
      makeEntry({
        id: 'b_st1',
        type: 'study',
        action: 'stop',
        topic: 'Math',
        durationMinutes: 240,
        assignedDate: '2026-12-02',
        startTime: '2026-12-02T09:00:00',
      }),
    ];
    const generated = syncCompletedWeeklyReviews({
      existingState: DEFAULT_WEEKLY_REVIEW_STORE,
      entries,
      habits: [],
      todayYmd: '2026-12-09',
    }).nextState;

    await writeLocalData(STORAGE_KEYS.TIME_ENTRIES, entries);
    await writeLocalData(STORAGE_KEYS.WEEKLY_REVIEWS, generated);

    const exported = await exportAllLocalData();
    mockStorage.clear();

    const imported = await importAllLocalData(JSON.parse(JSON.stringify(exported)));
    assert.equal(imported.entriesCount, 1);

    const restoredRaw = await readLocalAsync<WeeklyReviewStoreState>(
      STORAGE_KEYS.WEEKLY_REVIEWS,
      DEFAULT_WEEKLY_REVIEW_STORE
    );
    const restored = sanitizeWeeklyReviewStore(restoredRaw);
    assert.equal(restored.reviews.length, 1);
    assert.equal(restored.reviews[0].weekStart, '2026-11-30');
    assert.equal(restored.reviews[0].study.totalMinutes, 240);
  } finally {
    (globalThis as Record<string, unknown>).window = prevWindow;
    (globalThis as Record<string, unknown>).localStorage = prevStorage;
  }
});
