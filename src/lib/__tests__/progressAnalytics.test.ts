import assert from 'node:assert/strict';
import test from 'node:test';
import {
  exportAllLocalData,
  importAllLocalData,
  readLocalAsync,
  STORAGE_KEYS,
  writeLocalData,
} from '../localDb';
import {
  buildProgressSeries,
  formatComparisonBadgeText,
  formatMetricValue,
} from '../progressAnalytics';
import { computeDataRepresentation, computeProgressSummary } from '../progressSummary';
import { CustomHabit, TimeEntry } from '../../types/tracker';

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

test('Progress analytics: tick habits show completed days, multi-log event counts, and weekly quotas without inventing hours', () => {
  const dailyTick = makeHabit({
    id: 'meditate',
    name: 'Morning Meditation',
    trackingMode: 'tick',
    targetFrequency: 'daily',
    colorTheme: 'purple',
  });
  const weeklyTick = makeHabit({
    id: 'deep_clean',
    name: 'Weekly Reset',
    trackingMode: 'tick',
    targetFrequency: 'weekly',
    colorTheme: 'amber',
  });
  const habits = [dailyTick, weeklyTick];

  // Week of Mon 2026-12-07 .. Sun 2026-12-13 (selectedDate: Wed 2026-12-09)
  // Meditate logged on 4 distinct days (with 2 logs on Dec 08 = 5 events total)
  const entries: TimeEntry[] = [
    makeEntry({
      id: 't1',
      habitId: 'meditate',
      topic: 'Morning Meditation',
      trackingMode: 'tick',
      assignedDate: '2026-12-07',
      startTime: '2026-12-07T07:15:00',
    }),
    makeEntry({
      id: 't2',
      habitId: 'meditate',
      topic: 'Morning Meditation',
      trackingMode: 'tick',
      assignedDate: '2026-12-08',
      startTime: '2026-12-08T07:10:00',
    }),
    makeEntry({
      id: 't3',
      habitId: 'meditate',
      topic: 'Morning Meditation',
      trackingMode: 'tick',
      assignedDate: '2026-12-08',
      startTime: '2026-12-08T20:45:00',
    }),
    makeEntry({
      id: 't4',
      habitId: 'meditate',
      topic: 'Morning Meditation',
      trackingMode: 'tick',
      assignedDate: '2026-12-09',
      startTime: '2026-12-09T08:05:00',
    }),
    makeEntry({
      id: 't5',
      habitId: 'meditate',
      topic: 'Morning Meditation',
      trackingMode: 'tick',
      assignedDate: '2026-12-10',
      startTime: '2026-12-10T08:20:00',
    }),
    // Weekly Reset completed once on Tuesday this week
    makeEntry({
      id: 'w1',
      habitId: 'deep_clean',
      topic: 'Weekly Reset',
      trackingMode: 'tick',
      assignedDate: '2026-12-08',
      startTime: '2026-12-08T18:00:00',
    }),
  ];

  // Weekly view for daily tick habit
  const weekSeries = buildProgressSeries({
    entries,
    activityFilter: 'habit:meditate',
    timeframe: 'week',
    selectedDate: '2026-12-09',
    habits,
    nowMs: new Date('2026-12-13T18:00:00').getTime(),
  });

  assert.equal(weekSeries.effectiveMetricKind, 'tick');
  assert.equal(weekSeries.totalMinutes, 0);
  assert.equal(weekSeries.completedDays, 4);
  assert.equal(weekSeries.totalTargetDays, 7);
  assert.equal(weekSeries.totalEvents, 5);
  assert.equal(weekSeries.totalLabel, '4 of 7 days');
  assert.equal(weekSeries.buckets.find((b) => b.key === '2026-12-08')?.eventCount, 2);
  assert.equal(weekSeries.buckets.find((b) => b.key === '2026-12-08')?.minutes, 0);
  assert.equal(weekSeries.periodComparison.comparisonStatus, 'new');
  assert.equal(
    formatComparisonBadgeText({
      status: weekSeries.periodComparison.comparisonStatus,
      pctChange: weekSeries.periodComparison.pctChange,
      direction: weekSeries.periodComparison.direction,
    }),
    'New'
  );

  // Hourly 24h placement places multiple logs accurately without creating duration
  const hoursSeries = buildProgressSeries({
    entries,
    activityFilter: 'habit:meditate',
    timeframe: 'hours',
    selectedDate: '2026-12-08',
    habits,
    nowMs: new Date('2026-12-08T22:00:00').getTime(),
  });
  assert.equal(hoursSeries.totalMinutes, 0);
  assert.equal(hoursSeries.totalEvents, 2);
  assert.equal(hoursSeries.buckets.find((b) => b.key === 'h_7')?.value, 1);
  assert.equal(hoursSeries.buckets.find((b) => b.key === 'h_20')?.value, 1);

  // Weekly-frequency tick habit uses 1 week denominator in 'week' view and 8 weeks in 'weeks' view
  const weeklyTickWeek = buildProgressSeries({
    entries,
    activityFilter: 'habit:deep_clean',
    timeframe: 'week',
    selectedDate: '2026-12-09',
    habits,
    nowMs: new Date('2026-12-13T18:00:00').getTime(),
  });
  assert.equal(weeklyTickWeek.targetFrequency, 'weekly');
  assert.equal(weeklyTickWeek.totalLabel, '1 of 1 week');

  const weeklyTick8Weeks = buildProgressSeries({
    entries,
    activityFilter: 'habit:deep_clean',
    timeframe: 'weeks',
    selectedDate: '2026-12-09',
    habits,
    nowMs: new Date('2026-12-13T18:00:00').getTime(),
  });
  assert.equal(weeklyTick8Weeks.totalLabel, '1 of 8 weeks');
});

test('Progress analytics: counter habits track native units and targets cleanly across days, weeks, months, and years', () => {
  const waterHabit = makeHabit({
    id: 'water',
    name: 'Drink Water',
    trackingMode: 'counter',
    targetFrequency: 'daily',
    dailyTargetCount: 2500,
    unitLabel: 'ml',
    colorTheme: 'blue',
  });
  const weeklyReading = makeHabit({
    id: 'pages',
    name: 'Book Pages',
    trackingMode: 'counter',
    targetFrequency: 'weekly',
    dailyTargetCount: 150,
    unitLabel: 'pages',
    colorTheme: 'emerald',
  });
  const habits = [waterHabit, weeklyReading];

  const entries: TimeEntry[] = [
    // Previous week: 2000 ml on Dec 02
    makeEntry({
      id: 'w_prev',
      habitId: 'water',
      topic: 'Drink Water',
      trackingMode: 'counter',
      habitAmount: 2000,
      unit: 'ml',
      assignedDate: '2026-12-02',
      startTime: '2026-12-02T10:00:00',
    }),
    // Current week: 3,200 ml across two days
    makeEntry({
      id: 'w_cur1',
      habitId: 'water',
      topic: 'Drink Water',
      trackingMode: 'counter',
      habitAmount: 1500,
      unit: 'ml',
      assignedDate: '2026-12-07',
      startTime: '2026-12-07T09:00:00',
    }),
    makeEntry({
      id: 'w_cur2',
      habitId: 'water',
      topic: 'Drink Water',
      trackingMode: 'counter',
      habitAmount: 700,
      unit: 'ml',
      assignedDate: '2026-12-07',
      startTime: '2026-12-07T15:30:00',
    }),
    makeEntry({
      id: 'w_cur3',
      habitId: 'water',
      topic: 'Drink Water',
      trackingMode: 'counter',
      habitAmount: 1000,
      unit: 'ml',
      assignedDate: '2026-12-08',
      startTime: '2026-12-08T11:00:00',
    }),
    // Weekly counter habit
    makeEntry({
      id: 'r_cur1',
      habitId: 'pages',
      topic: 'Book Pages',
      trackingMode: 'counter',
      habitAmount: 90,
      unit: 'pages',
      assignedDate: '2026-12-09',
      startTime: '2026-12-09T21:00:00',
    }),
  ];

  // Daily counter in 'week' view
  const waterWeek = buildProgressSeries({
    entries,
    activityFilter: 'habit:water',
    timeframe: 'week',
    selectedDate: '2026-12-09',
    habits,
    nowMs: new Date('2026-12-13T20:00:00').getTime(),
  });

  assert.equal(waterWeek.effectiveMetricKind, 'counter');
  assert.equal(waterWeek.unitLabel, 'ml');
  assert.equal(waterWeek.totalMinutes, 0);
  assert.equal(waterWeek.totalValue, 3200);
  assert.equal(waterWeek.targetValue, 17500);
  assert.equal(waterWeek.totalLabel, '3,200 ml');
  assert.equal(waterWeek.buckets.find((b) => b.key === '2026-12-07')?.value, 2200);
  assert.equal(waterWeek.buckets.find((b) => b.key === '2026-12-07')?.minutes, 0);
  // Equivalent period comparison: 3200 vs 2000 = +60%
  assert.equal(waterWeek.periodComparison.comparisonStatus, 'comparable');
  assert.equal(waterWeek.periodComparison.pctChange, 60);

  // Months & Years preserve native ml totals (3200 + 2000 = 5200 ml in Dec & 2026)
  const waterMonths = buildProgressSeries({
    entries,
    activityFilter: 'habit:water',
    timeframe: 'months',
    selectedDate: '2026-12-09',
    habits,
    nowMs: new Date('2026-12-13T20:00:00').getTime(),
  });
  assert.equal(waterMonths.totalValue, 5200);
  assert.equal(waterMonths.totalLabel, '5,200 ml');
  assert.equal(waterMonths.totalMinutes, 0);

  const waterYears = buildProgressSeries({
    entries,
    activityFilter: 'habit:water',
    timeframe: 'years',
    selectedDate: '2026-12-09',
    habits,
    nowMs: new Date('2026-12-13T20:00:00').getTime(),
  });
  assert.equal(waterYears.totalValue, 5200);
  assert.equal(waterYears.totalMinutes, 0);

  // Weekly counter target stays 150 pages in 'week' view (not 150 * 7)
  const pagesWeek = buildProgressSeries({
    entries,
    activityFilter: 'habit:pages',
    timeframe: 'week',
    selectedDate: '2026-12-09',
    habits,
    nowMs: new Date('2026-12-13T20:00:00').getTime(),
  });
  assert.equal(pagesWeek.totalValue, 90);
  assert.equal(pagesWeek.targetValue, 150);
  assert.equal(pagesWeek.targetLabel, '150 pages');
});

test('Progress analytics: sub-habit routines deduplicate cumulative saves per day/week without double-counting', () => {
  const routine = makeHabit({
    id: 'night_routine',
    name: 'Night Routine',
    trackingMode: 'subhabits',
    targetFrequency: 'daily',
    subHabits: [
      { id: 's1', title: 'Journal' },
      { id: 's2', title: 'Prep bag' },
      { id: 's3', title: 'Brush' },
      { id: 's4', title: 'No screens' },
    ],
  });
  const weeklyRoutine = makeHabit({
    id: 'weekly_review',
    name: 'Sunday Review',
    trackingMode: 'subhabits',
    targetFrequency: 'weekly',
    subHabits: [
      { id: 'r1', title: 'Clear inbox' },
      { id: 'r2', title: 'Plan week' },
    ],
  });
  const habits = [routine, weeklyRoutine];

  // Simulate cumulative saves on Dec 07 (1 step, then 3 steps later) and full 4 steps on Dec 08
  const entries: TimeEntry[] = [
    makeEntry({
      id: 'sub_1',
      habitId: 'night_routine',
      topic: 'Night Routine',
      trackingMode: 'subhabits',
      completedSubHabitIds: ['s1'],
      assignedDate: '2026-12-07',
      startTime: '2026-12-07T21:00:00',
      createdAt: '2026-12-07T21:00:00.000Z',
    }),
    makeEntry({
      id: 'sub_2',
      habitId: 'night_routine',
      topic: 'Night Routine',
      trackingMode: 'subhabits',
      completedSubHabitIds: ['s1', 's2', 's3'],
      assignedDate: '2026-12-07',
      startTime: '2026-12-07T22:15:00',
      createdAt: '2026-12-07T22:15:00.000Z',
    }),
    makeEntry({
      id: 'sub_3',
      habitId: 'night_routine',
      topic: 'Night Routine',
      trackingMode: 'subhabits',
      completedSubHabitIds: ['s1', 's2', 's3', 's4'],
      assignedDate: '2026-12-08',
      startTime: '2026-12-08T22:00:00',
      createdAt: '2026-12-08T22:00:00.000Z',
    }),
    // Weekly routine logged twice inside the same week: first 1/2, later 2/2
    makeEntry({
      id: 'wk_sub_1',
      habitId: 'weekly_review',
      topic: 'Sunday Review',
      trackingMode: 'subhabits',
      completedSubHabitIds: ['r1'],
      assignedDate: '2026-12-07',
      startTime: '2026-12-07T18:00:00',
      createdAt: '2026-12-07T18:00:00.000Z',
    }),
    makeEntry({
      id: 'wk_sub_2',
      habitId: 'weekly_review',
      topic: 'Sunday Review',
      trackingMode: 'subhabits',
      completedSubHabitIds: ['r1', 'r2'],
      assignedDate: '2026-12-09',
      startTime: '2026-12-09T19:00:00',
      createdAt: '2026-12-09T19:00:00.000Z',
    }),
  ];

  // Daily subhabits in week view: 3 steps (Dec 7, NOT 1+3=4) + 4 steps (Dec 8) = 7 done / (4*7=28) = 25%
  const weekSeries = buildProgressSeries({
    entries,
    activityFilter: 'habit:night_routine',
    timeframe: 'week',
    selectedDate: '2026-12-09',
    habits,
    nowMs: new Date('2026-12-13T18:00:00').getTime(),
  });
  assert.equal(weekSeries.effectiveMetricKind, 'subhabits');
  assert.equal(weekSeries.totalMinutes, 0);
  assert.equal(weekSeries.subHabitDone, 7);
  assert.equal(weekSeries.subHabitTotal, 28);
  assert.equal(weekSeries.subHabitPct, 25);
  assert.equal(weekSeries.totalLabel, '7/28 steps (25%)');
  assert.equal(weekSeries.buckets.find((b) => b.key === '2026-12-07')?.subHabitDone, 3);
  assert.equal(weekSeries.buckets.find((b) => b.key === '2026-12-07')?.subHabitPct, 75);

  // Weekly subhabit routine deduplicates across Mon-Sun week: 2/2 steps (100%), not 3/2 or 2/14
  const weeklySeries = buildProgressSeries({
    entries,
    activityFilter: 'habit:weekly_review',
    timeframe: 'week',
    selectedDate: '2026-12-09',
    habits,
    nowMs: new Date('2026-12-13T18:00:00').getTime(),
  });
  assert.equal(weeklySeries.subHabitDone, 2);
  assert.equal(weeklySeries.subHabitTotal, 2);
  assert.equal(weeklySeries.subHabitPct, 100);
});

test('Progress analytics: timed weekly quotas, zero-duration events fallback, mixed-unit safety, and templates all stay accurate', () => {
  const timedWeekly = makeHabit({
    id: 'piano',
    name: 'Piano Practice',
    trackingMode: 'timed',
    targetFrequency: 'weekly',
    dailyTargetMinutes: 240, // 4h/week
    defaultDurationHours: 1,
    colorTheme: 'amber',
  });
  const waterHabit = makeHabit({
    id: 'water',
    name: 'Water',
    trackingMode: 'counter',
    targetFrequency: 'daily',
    dailyTargetCount: 3000,
    unitLabel: 'ml',
    colorTheme: 'blue',
  });
  const pagesHabit = makeHabit({
    id: 'pages',
    name: 'Pages',
    trackingMode: 'counter',
    targetFrequency: 'daily',
    dailyTargetCount: 20,
    unitLabel: 'pages',
    colorTheme: 'emerald',
  });
  const habits = [timedWeekly, waterHabit, pagesHabit];

  const entries: TimeEntry[] = [
    // 120m Study
    makeEntry({
      id: 'st1',
      type: 'study',
      action: 'stop',
      topic: 'System Design',
      durationMinutes: 120,
      assignedDate: '2026-12-09',
      startTime: '2026-12-09T09:00:00',
      endTime: '2026-12-09T11:00:00',
    }),
    // 90m Piano (weekly target = 240m)
    makeEntry({
      id: 'p1',
      type: 'habit',
      habitId: 'piano',
      topic: 'Piano Practice',
      trackingMode: 'timed',
      durationMinutes: 90,
      assignedDate: '2026-12-09',
      startTime: '2026-12-09T17:00:00',
      endTime: '2026-12-09T18:30:00',
    }),
    // 2500 ml Water
    makeEntry({
      id: 'w1',
      type: 'habit',
      habitId: 'water',
      topic: 'Water',
      trackingMode: 'counter',
      habitAmount: 2500,
      unit: 'ml',
      assignedDate: '2026-12-09',
      startTime: '2026-12-09T12:00:00',
    }),
    // 15 pages Reading
    makeEntry({
      id: 'pg1',
      type: 'habit',
      habitId: 'pages',
      topic: 'Pages',
      trackingMode: 'counter',
      habitAmount: 15,
      unit: 'pages',
      assignedDate: '2026-12-09',
      startTime: '2026-12-09T20:00:00',
    }),
    // Zero-duration life log (no duration invented!)
    makeEntry({
      id: 'lf1',
      type: 'life',
      topic: 'Quick walk',
      durationMinutes: 0,
      assignedDate: '2026-12-09',
      startTime: '2026-12-09T16:00:00',
    }),
  ];

  // 1. Timed weekly habit keeps exact 240m weekly target (no 7 * round(240/7) drift)
  const pianoWeek = buildProgressSeries({
    entries,
    activityFilter: 'habit:piano',
    timeframe: 'week',
    selectedDate: '2026-12-09',
    habits,
    nowMs: new Date('2026-12-13T18:00:00').getTime(),
  });
  assert.equal(pianoWeek.targetValue, 240);
  assert.equal(pianoWeek.totalMinutes, 90);
  assert.equal(pianoWeek.targetFrequency, 'weekly');

  // 2. Zero-duration non-habit activity falls back to 'events' without inventing duration
  const lifeWeek = buildProgressSeries({
    entries,
    activityFilter: 'life',
    timeframe: 'week',
    selectedDate: '2026-12-09',
    habits,
    nowMs: new Date('2026-12-13T18:00:00').getTime(),
  });
  assert.equal(lifeWeek.effectiveMetricKind, 'events');
  assert.equal(lifeWeek.totalMinutes, 0);
  assert.equal(lifeWeek.totalValue, 1);
  assert.equal(lifeWeek.totalLabel, '1 log');

  // 3. 'all' filter never adds ml + pages + minutes together, and keeps per-activity native breakdown
  const allWeek = buildProgressSeries({
    entries,
    activityFilter: 'all',
    timeframe: 'week',
    selectedDate: '2026-12-09',
    habits,
    nowMs: new Date('2026-12-13T18:00:00').getTime(),
  });
  assert.equal(allWeek.totalMinutes, 210); // 120 study + 90 piano ONLY
  assert.equal(allWeek.nonTimedEvents, 2); // water + pages
  const waterCard = allWeek.activityCards.find((c) => c.activity.id === 'habit:water');
  const pagesCard = allWeek.activityCards.find((c) => c.activity.id === 'habit:pages');
  const pianoCard = allWeek.activityCards.find((c) => c.activity.id === 'habit:piano');
  assert.equal(waterCard?.formattedCurrent, '2,500 ml');
  assert.equal(pagesCard?.formattedCurrent, '15 pages');
  assert.equal(pianoCard?.formattedTarget, '4h');

  // Studio matrix rows preserve native units per row
  const waterRow = allWeek.activityMatrix.rows.find((r) => r.activity.id === 'habit:water');
  const pagesRow = allWeek.activityMatrix.rows.find((r) => r.activity.id === 'habit:pages');
  assert.equal(waterRow?.totalFormatted, '2,500 ml');
  assert.equal(pagesRow?.totalFormatted, '15 pages');

  // ProgressSummary & DataRepresentation format counter & weekly habits cleanly
  const summary = computeProgressSummary({
    series: pianoWeek,
    entries,
    timeframe: 'week',
    viewDate: '2026-12-09',
    nowMs: new Date('2026-12-13T18:00:00').getTime(),
  });
  assert.equal(summary.totalLabel, '1h 30m');

  const rep = computeDataRepresentation({
    series: buildProgressSeries({
      entries,
      activityFilter: 'habit:water',
      timeframe: 'week',
      selectedDate: '2026-12-09',
      habits,
      nowMs: new Date('2026-12-13T18:00:00').getTime(),
    }),
    entries,
    timeframe: 'week',
    viewDate: '2026-12-09',
    nowMs: new Date('2026-12-13T18:00:00').getTime(),
    activityFilter: 'habit:water',
    habits,
    lensId: 'summary',
  });
  assert.equal(rep.cards[0].value, '2,500 ml');
});

test('Progress analytics: empty history shows Not enough data instead of misleading percentages', () => {
  const habit = makeHabit({
    id: 'run',
    name: 'Run',
    trackingMode: 'tick',
    targetFrequency: 'daily',
  });
  const emptySeries = buildProgressSeries({
    entries: [],
    activityFilter: 'habit:run',
    timeframe: 'months',
    selectedDate: '2026-12-09',
    habits: [habit],
    nowMs: new Date('2026-12-09T12:00:00').getTime(),
  });

  assert.equal(emptySeries.totalValue, 0);
  assert.equal(emptySeries.totalMinutes, 0);
  assert.equal(emptySeries.periodComparison.comparisonStatus, 'insufficient');
  assert.equal(emptySeries.periodComparison.pctChange, null);
  assert.equal(
    formatComparisonBadgeText({
      status: emptySeries.periodComparison.comparisonStatus,
      pctChange: emptySeries.periodComparison.pctChange,
      direction: emptySeries.periodComparison.direction,
    }),
    'Not enough data'
  );
  assert.equal(formatMetricValue(0, 'tick', '', { timeframe: 'months' }), '0 days');
});

test('Backup export and import preserve multi-mode habits, native units, targets, and sub-habit progress logs', async () => {
  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevStorage = (globalThis as Record<string, unknown>).localStorage;
  const mockStorage = createMemoryStorage();
  (globalThis as Record<string, unknown>).localStorage = mockStorage;
  (globalThis as Record<string, unknown>).window = {
    localStorage: mockStorage,
    dispatchEvent: () => true,
  };

  try {
    const habits: CustomHabit[] = [
      makeHabit({
        id: 'water',
        name: 'Hydration',
        trackingMode: 'counter',
        targetFrequency: 'daily',
        dailyTargetCount: 3000,
        unitLabel: 'ml',
      }),
      makeHabit({
        id: 'evening_prep',
        name: 'Evening Prep',
        trackingMode: 'subhabits',
        targetFrequency: 'daily',
        subHabits: [
          { id: 'a', title: 'Desk tidy' },
          { id: 'b', title: 'Clothes ready' },
        ],
      }),
    ];
    const entries: TimeEntry[] = [
      makeEntry({
        id: 'e_water',
        habitId: 'water',
        topic: 'Hydration',
        trackingMode: 'counter',
        habitAmount: 1800,
        unit: 'ml',
        assignedDate: '2026-12-09',
        startTime: '2026-12-09T14:00:00',
      }),
      makeEntry({
        id: 'e_prep',
        habitId: 'evening_prep',
        topic: 'Evening Prep',
        trackingMode: 'subhabits',
        completedSubHabitIds: ['a', 'b'],
        assignedDate: '2026-12-09',
        startTime: '2026-12-09T21:00:00',
      }),
    ];

    await writeLocalData(STORAGE_KEYS.CUSTOM_HABITS, habits);
    await writeLocalData(STORAGE_KEYS.TIME_ENTRIES, entries);

    const backup = await exportAllLocalData();
    mockStorage.clear();

    const imported = await importAllLocalData(JSON.parse(JSON.stringify(backup)));
    assert.equal(imported.entriesCount, 2);

    const restoredHabits = await readLocalAsync<CustomHabit[]>(STORAGE_KEYS.CUSTOM_HABITS, []);
    const restoredEntries = await readLocalAsync<TimeEntry[]>(STORAGE_KEYS.TIME_ENTRIES, []);

    const restoredWater = buildProgressSeries({
      entries: restoredEntries,
      activityFilter: 'habit:water',
      timeframe: 'week',
      selectedDate: '2026-12-09',
      habits: restoredHabits,
      nowMs: new Date('2026-12-09T23:00:00').getTime(),
    });
    assert.equal(restoredWater.totalValue, 1800);
    assert.equal(restoredWater.unitLabel, 'ml');

    const restoredSub = buildProgressSeries({
      entries: restoredEntries,
      activityFilter: 'habit:evening_prep',
      timeframe: 'week',
      selectedDate: '2026-12-09',
      habits: restoredHabits,
      nowMs: new Date('2026-12-09T23:00:00').getTime(),
    });
    assert.equal(restoredSub.subHabitDone, 2);
    assert.equal(restoredSub.subHabitTotal, 14);
  } finally {
    (globalThis as Record<string, unknown>).window = prevWindow;
    (globalThis as Record<string, unknown>).localStorage = prevStorage;
  }
});
