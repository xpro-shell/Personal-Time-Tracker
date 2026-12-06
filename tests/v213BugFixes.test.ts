import assert from 'node:assert/strict';
import test from 'node:test';
import { computeGaps, validateProgressPrefs } from '../src/lib/gaps';
import { buildGrowthAnalyticsSnapshot } from '../src/lib/growthChatbotEngine';
import { HABIT_LIBRARY_TEMPLATES } from '../src/components/CustomHabitsManager';
import {
  activeSessionMatchesHabit,
  entryMatchesHabit,
  findHabitForEntry,
  generateUniqueHabitId,
  generateUniqueShortcode,
  getEffectiveEntryDurationMinutes,
  getEntryCounterAmount,
  getHabitFrequency,
  getHabitPeriodBounds,
  getHabitProgressOnDate,
  normalizeAndDeduplicateHabits,
} from '../src/lib/habitMatching';
import {
  getHabitModeChangesInRange,
  getHabitModeOnDate,
  recordHabitModeChange,
  sanitizeHabitModeHistory,
} from '../src/lib/habitModes';
import { computeLifetimeStats, computeStrengths } from '../src/lib/identity';
import {
  buildProgressSeries,
  entryMatchesActivity,
  getActivityOptions,
  getEntryDurationMins,
} from '../src/lib/progressAnalytics';
import { computeCurrentStreak } from '../src/lib/streak';
import { computePeriodActualMinutes, TimetablePeriod } from '../src/lib/timetableAndWorkspace';
import {
  computeLevelFromTotalXp,
  getLevelProgressInfo,
  reconcileXpLedger,
  XP_PER_LEVEL,
} from '../src/lib/xpLedger';
import { AchievementItem, ActiveSession, CustomHabit, TimeEntry, XpLedgerState } from '../src/types/tracker';

const TODAY = '2026-12-01';
const YESTERDAY = '2026-11-30';

function makeFixtures() {
  const ejaculationHabit: CustomHabit = {
    id: 'habit_ejaculation',
    name: 'Ejaculation',
    entryType: 'habit',
    trackingMode: 'tick',
    defaultDurationHours: 0,
    dailyTargetMinutes: 0,
    dailyTargetCount: 1,
    colorTheme: 'purple',
    iconType: 'flame',
    shortcode: 'gym',
  };

  const waterHabit: CustomHabit = {
    id: 'habit_water',
    name: 'Water',
    entryType: 'habit',
    trackingMode: 'counter',
    defaultDurationHours: 0,
    dailyTargetMinutes: 0,
    dailyTargetCount: 5000,
    unitLabel: 'ml',
    colorTheme: 'blue',
    iconType: 'sparkles',
    shortcode: 'gym', // deliberately colliding generic shortcode from pre-fix UI
  };

  const readingHabit: CustomHabit = {
    id: 'habit_reading',
    name: 'Reading',
    entryType: 'habit',
    trackingMode: 'timed',
    defaultDurationHours: 1,
    dailyTargetMinutes: 60,
    colorTheme: 'emerald',
    iconType: 'book',
    shortcode: 'read',
  };

  return {
    habits: [ejaculationHabit, waterHabit, readingHabit],
    ejaculationHabit,
    waterHabit,
    readingHabit,
  };
}

test('Bug 1: Counter (Water 1000 ml) & Tick habits record 0 timed minutes across all analytics, gaps, streaks & charts', () => {
  const { habits, waterHabit, ejaculationHabit } = makeFixtures();

  const waterEntry: TimeEntry = {
    id: 'entry_water_1',
    userId: 'local_desktop_user',
    type: 'habit',
    action: 'tick',
    topic: 'Water',
    habitId: waterHabit.id,
    trackingMode: 'counter',
    amount: 1000,
    unit: 'ml',
    startTime: `${TODAY}T10:00:00`,
    endTime: `${TODAY}T10:00:00`,
    durationMinutes: 0,
    assignedDate: TODAY,
    source: 'manual',
    createdAt: `${TODAY}T10:00:00.000Z`,
  };

  // Legacy counter entry recorded before v2.13.0 with bogus durationMinutes: 15 and no amount
  const legacyWaterEntry: TimeEntry = {
    id: 'entry_water_legacy',
    userId: 'local_desktop_user',
    type: 'habit',
    action: 'tick',
    topic: 'Water',
    habitId: waterHabit.id,
    startTime: `${TODAY}T12:00:00`,
    endTime: `${TODAY}T12:15:00`,
    durationMinutes: 15,
    assignedDate: TODAY,
    source: 'manual',
    createdAt: `${TODAY}T12:00:00.000Z`,
  };

  const tickEntry: TimeEntry = {
    id: 'entry_tick_1',
    userId: 'local_desktop_user',
    type: 'habit',
    action: 'tick',
    topic: 'Ejaculation',
    habitId: ejaculationHabit.id,
    trackingMode: 'tick',
    startTime: `${TODAY}T21:00:00`,
    endTime: `${TODAY}T21:00:00`,
    durationMinutes: 0,
    assignedDate: TODAY,
    source: 'manual',
    createdAt: `${TODAY}T21:00:00.000Z`,
  };

  assert.equal(getEffectiveEntryDurationMinutes(waterEntry, habits), 0);
  assert.equal(getEffectiveEntryDurationMinutes(legacyWaterEntry, habits), 0);
  assert.equal(getEffectiveEntryDurationMinutes(tickEntry, habits), 0);
  assert.equal(getEntryDurationMins(waterEntry, habits), 0);
  assert.equal(getEntryDurationMins(legacyWaterEntry, habits), 0);

  // Legacy counter entry missing amount defaults to 1 count
  assert.equal(getEntryCounterAmount(waterEntry), 1000);
  assert.equal(getEntryCounterAmount(legacyWaterEntry), 1);

  const waterProgress = getHabitProgressOnDate(waterHabit, [waterEntry], TODAY, habits);
  assert.equal(waterProgress.completedCount, 1000);
  assert.equal(waterProgress.targetCount, 5000);
  assert.equal(waterProgress.completedMinutes, 0);
  assert.equal(waterProgress.completed, false);

  // Timetable actual minutes ignore non-timed counter/tick logs
  const period: TimetablePeriod = {
    id: 'p_water',
    title: 'Water',
    category: 'habit',
    startTime: '09:30',
    endTime: '13:00',
    days: [0, 1, 2, 3, 4, 5, 6],
    color: 'cyan',
    reminderMinutesBefore: 0,
  };
  assert.equal(
    computePeriodActualMinutes(period, TODAY, [waterEntry, legacyWaterEntry, tickEntry], habits),
    0
  );

  // Progress series & activity options
  const options = getActivityOptions(habits);
  assert.equal(options.find((o) => o.id === 'habit:habit_water')?.dailyTargetMinutes, 0);
  assert.equal(options.find((o) => o.id === 'habit:habit_ejaculation')?.dailyTargetMinutes, 0);

  const progressAll = buildProgressSeries({
    entries: [waterEntry, legacyWaterEntry, tickEntry],
    activityFilter: 'all',
    timeframe: 'hours',
    selectedDate: TODAY,
    habits,
    nowMs: new Date(`${TODAY}T23:00:00`).getTime(),
  });
  assert.equal(progressAll.totalMinutes, 0);

  const progressWater = buildProgressSeries({
    entries: [waterEntry, legacyWaterEntry],
    activityFilter: 'habit:habit_water',
    timeframe: 'hours',
    selectedDate: TODAY,
    habits,
    nowMs: new Date(`${TODAY}T23:00:00`).getTime(),
  });
  assert.equal(progressWater.totalMinutes, 0);

  // Waking-window gaps treat counter/tick logs as 0m tracked (does not shrink gaps)
  const gaps = computeGaps(
    [waterEntry, legacyWaterEntry, tickEntry],
    TODAY,
    6 * 60,
    23 * 60,
    new Date(`${TODAY}T23:30:00`).getTime(),
    habits
  );
  assert.equal(gaps.trackedMinutes, 0);
  assert.equal(gaps.gapMinutes, 17 * 60);

  // Identity, Strengths, Streak & Growth Snapshot
  const lifetime = computeLifetimeStats([waterEntry, legacyWaterEntry, tickEntry], TODAY, habits);
  assert.equal(lifetime.lifetimeFocusMinutes, 0);
  assert.equal(lifetime.longestSession, null);

  const strengths = computeStrengths([waterEntry, legacyWaterEntry, tickEntry], habits, undefined, TODAY);
  assert.equal(strengths.length, 0);

  assert.equal(computeCurrentStreak([waterEntry, legacyWaterEntry, tickEntry], TODAY), 0);

  const snapshot = buildGrowthAnalyticsSnapshot({
    entries: [waterEntry, legacyWaterEntry, tickEntry],
    habits,
    vaultEntries: [],
    achievementsCount: 0,
    profile: {
      email: 'test@local',
      displayName: 'Tester',
      totalXp: 0,
      level: 1,
      currentStreak: 0,
      lastActiveDate: TODAY,
      createdAt: `${TODAY}T00:00:00.000Z`,
      updatedAt: `${TODAY}T00:00:00.000Z`,
    },
    selectedDate: TODAY,
    activeDate: TODAY,
  });
  assert.equal(snapshot.today.totalActivityMinutes, 0);
  assert.equal(snapshot.allTime.totalActivityMinutes, 0);
});

test('Bug 2: Strict habit identity prevents Water logs from matching Ejaculation & repairs duplicate habit IDs', () => {
  const { habits, ejaculationHabit, waterHabit, readingHabit } = makeFixtures();

  const waterEntry: TimeEntry = {
    id: 'entry_water_strict',
    userId: 'local_desktop_user',
    type: 'habit',
    action: 'tick',
    topic: 'Water',
    habitId: waterHabit.id,
    trackingMode: 'counter',
    amount: 1000,
    unit: 'ml',
    startTime: `${TODAY}T10:00:00`,
    endTime: `${TODAY}T10:00:00`,
    durationMinutes: 0,
    assignedDate: TODAY,
    source: 'manual',
    createdAt: `${TODAY}T10:00:00.000Z`,
  };

  // Even when Ejaculation is first in the habits list and shares shortcode 'gym', Water must ONLY match Water
  assert.equal(findHabitForEntry(waterEntry, habits)?.id, waterHabit.id);
  assert.equal(entryMatchesHabit(waterEntry, waterHabit, habits), true);
  assert.equal(entryMatchesHabit(waterEntry, ejaculationHabit, habits), false);
  assert.equal(entryMatchesHabit(waterEntry, readingHabit, habits), false);

  assert.equal(entryMatchesActivity(waterEntry, 'habit:habit_water', habits), true);
  assert.equal(entryMatchesActivity(waterEntry, 'habit:habit_ejaculation', habits), false);

  // Ejaculation remains untouched ("Not done yet") when only Water was logged
  const ejacProgress = getHabitProgressOnDate(ejaculationHabit, [waterEntry], TODAY, habits);
  assert.equal(ejacProgress.completed, false);
  assert.equal(ejacProgress.hasAnyActivity, false);
  assert.equal(ejacProgress.completedCount, 0);

  // Legacy habit entry without habitId & generic topic must NOT ambiguously match another habit
  const ambiguousLegacyEntry: TimeEntry = {
    id: 'entry_legacy_ambiguous',
    userId: 'local_desktop_user',
    type: 'habit',
    action: 'tick',
    topic: 'gym',
    startTime: `${TODAY}T11:00:00`,
    endTime: `${TODAY}T11:15:00`,
    durationMinutes: 15,
    assignedDate: TODAY,
    source: 'manual',
    createdAt: `${TODAY}T11:00:00.000Z`,
  };
  assert.equal(findHabitForEntry(ambiguousLegacyEntry, habits), null);

  // Legacy habit entry without habitId but exact unique name matches cleanly
  const legacyNamedWater: TimeEntry = {
    ...ambiguousLegacyEntry,
    id: 'entry_legacy_water_name',
    topic: 'Water',
  };
  assert.equal(findHabitForEntry(legacyNamedWater, habits)?.id, waterHabit.id);

  // ActiveSession matching must not cross-match generic entryType === 'habit'
  const activeReading: ActiveSession = {
    type: 'habit',
    topic: 'Reading',
    habitId: readingHabit.id,
    startTime: `${TODAY}T13:00:00`,
    assignedDate: TODAY,
  };
  assert.equal(activeSessionMatchesHabit(activeReading, readingHabit, habits), true);
  assert.equal(activeSessionMatchesHabit(activeReading, ejaculationHabit, habits), false);
  assert.equal(activeSessionMatchesHabit(activeReading, waterHabit, habits), false);

  // Duplicate IDs & shared shortcodes get repaired cleanly
  const dupInput: CustomHabit[] = [
    { ...ejaculationHabit, id: 'dup_1' },
    { ...waterHabit, id: 'dup_1' },
  ];
  const deduped = normalizeAndDeduplicateHabits(dupInput);
  assert.equal(deduped.length, 2);
  assert.notEqual(deduped[0].id, deduped[1].id);
  assert.equal(deduped[0].dailyTargetMinutes, 0);
  assert.equal(deduped[1].dailyTargetMinutes, 0);
  assert.equal(deduped[1].dailyTargetCount, 5000);

  const generatedId = generateUniqueHabitId(deduped);
  assert.equal(deduped.some((h) => h.id === generatedId), false);

  const sc1 = generateUniqueShortcode('Water', [ejaculationHabit]);
  const sc2 = generateUniqueShortcode('Water', [
    ejaculationHabit,
    { ...waterHabit, shortcode: sc1 },
  ]);
  assert.notEqual(sc1, sc2);
  assert.notEqual(sc1, 'gym');
});

test('Bug 3a: Repeated log + undo of habits or achievements grants 0 farmable XP', () => {
  const { habits, waterHabit, ejaculationHabit } = makeFixtures();

  const baselineLedger: XpLedgerState = {
    version: 1,
    initialized: true,
    baselineXp: 2800,
    settledFromDate: TODAY,
    entryXp: {},
    dayXp: {},
    bonusXp: {},
  };

  let entries: TimeEntry[] = [];
  let achievements: AchievementItem[] = [];
  let currentXp = 2800;
  let currentLevel = 10;
  let ledger: XpLedgerState = baselineLedger;

  const sync = () => {
    const res = reconcileXpLedger({
      entries,
      habits,
      achievements,
      tutorialClaimed: false,
      rolledOverDates: [],
      reconciledDates: [],
      dayOffDates: [],
      todayYmd: TODAY,
      currentLedger: ledger,
      currentTotalXp: currentXp,
      currentLevel,
    });
    ledger = res.ledger;
    currentXp = res.totalXp;
    currentLevel = res.level;
    return res;
  };

  // Spam log + undo on Water (counter) and Ejaculation (tick) 20 times
  for (let i = 0; i < 20; i++) {
    const w: TimeEntry = {
      id: `w_${i}`,
      userId: 'u',
      type: 'habit',
      action: 'tick',
      topic: 'Water',
      habitId: waterHabit.id,
      trackingMode: 'counter',
      amount: 1000,
      unit: 'ml',
      startTime: `${TODAY}T10:00:00`,
      endTime: `${TODAY}T10:00:00`,
      durationMinutes: 0,
      assignedDate: TODAY,
      source: 'manual',
      createdAt: `${TODAY}T10:00:00.000Z`,
    };
    const e: TimeEntry = {
      id: `e_${i}`,
      userId: 'u',
      type: 'habit',
      action: 'tick',
      topic: 'Ejaculation',
      habitId: ejaculationHabit.id,
      trackingMode: 'tick',
      startTime: `${TODAY}T10:05:00`,
      endTime: `${TODAY}T10:05:00`,
      durationMinutes: 0,
      assignedDate: TODAY,
      source: 'manual',
      createdAt: `${TODAY}T10:05:00.000Z`,
    };
    entries = [w, e];
    sync();
    // Undo both
    entries = [];
    sync();
  }

  assert.equal(currentXp, 2800);
  assert.equal(currentLevel, 10);

  // Add & delete achievements repeatedly: net XP returns to 2800, never farms
  for (let i = 0; i < 10; i++) {
    achievements = [
      {
        id: `ach_${i}`,
        title: 'Test win',
        emoji: '🏆',
        showInTicker: false,
        createdAt: `${TODAY}T12:00:00.000Z`,
      },
    ];
    sync();
    assert.equal(currentXp, 2825);
    achievements = [];
    sync();
    assert.equal(currentXp, 2800);
  }
  assert.equal(currentLevel, 10);
});

test('Bug 3b: Study provisional XP, day-end settlement idempotency, monotonic level, and legacy baseline migration', () => {
  const { habits, waterHabit, ejaculationHabit } = makeFixtures();

  // Migration from v2.12.0: existing user at Lv 10 (2800 XP) with no today entries
  const migrated = reconcileXpLedger({
    entries: [],
    habits,
    achievements: [],
    tutorialClaimed: false,
    rolledOverDates: ['2026-11-29'], // older pre-migration day must not re-settle
    reconciledDates: [],
    dayOffDates: [],
    todayYmd: YESTERDAY,
    currentLedger: undefined,
    currentTotalXp: 2800,
    currentLevel: 10,
  });
  assert.equal(migrated.ledger.baselineXp, 2800);
  assert.equal(migrated.totalXp, 2800);
  assert.equal(migrated.level, 10);

  // On YESTERDAY: study 360m (6h quota hit across 3x120m sessions) + sleep + Water 5000ml + Ejaculation tick
  const yesterdayEntries: TimeEntry[] = [
    {
      id: 's1',
      userId: 'u',
      type: 'study',
      action: 'stop',
      topic: 'DSA',
      startTime: `${YESTERDAY}T09:00:00`,
      endTime: `${YESTERDAY}T11:00:00`,
      durationMinutes: 120,
      assignedDate: YESTERDAY,
      source: 'manual',
      createdAt: `${YESTERDAY}T11:00:00.000Z`,
    },
    {
      id: 's2',
      userId: 'u',
      type: 'study',
      action: 'stop',
      topic: 'Systems',
      startTime: `${YESTERDAY}T12:00:00`,
      endTime: `${YESTERDAY}T14:00:00`,
      durationMinutes: 120,
      assignedDate: YESTERDAY,
      source: 'manual',
      createdAt: `${YESTERDAY}T14:00:00.000Z`,
    },
    {
      id: 's3',
      userId: 'u',
      type: 'study',
      action: 'stop',
      topic: 'Revision',
      startTime: `${YESTERDAY}T15:00:00`,
      endTime: `${YESTERDAY}T17:00:00`,
      durationMinutes: 120,
      assignedDate: YESTERDAY,
      source: 'manual',
      createdAt: `${YESTERDAY}T17:00:00.000Z`,
    },
    {
      id: 'sl1',
      userId: 'u',
      type: 'sleep',
      action: 'stop',
      topic: 'Restorative Sleep',
      startTime: `${YESTERDAY}T00:00:00`,
      endTime: `${YESTERDAY}T08:00:00`,
      durationMinutes: 480,
      assignedDate: YESTERDAY,
      source: 'manual',
      createdAt: `${YESTERDAY}T08:00:00.000Z`,
    },
    {
      id: 'w_y1',
      userId: 'u',
      type: 'habit',
      action: 'tick',
      topic: 'Water',
      habitId: waterHabit.id,
      trackingMode: 'counter',
      amount: 5000,
      unit: 'ml',
      startTime: `${YESTERDAY}T18:00:00`,
      endTime: `${YESTERDAY}T18:00:00`,
      durationMinutes: 0,
      assignedDate: YESTERDAY,
      source: 'manual',
      createdAt: `${YESTERDAY}T18:00:00.000Z`,
    },
    {
      id: 'ej_y1',
      userId: 'u',
      type: 'habit',
      action: 'tick',
      topic: 'Ejaculation',
      habitId: ejaculationHabit.id,
      trackingMode: 'tick',
      startTime: `${YESTERDAY}T20:00:00`,
      endTime: `${YESTERDAY}T20:00:00`,
      durationMinutes: 0,
      assignedDate: YESTERDAY,
      source: 'manual',
      createdAt: `${YESTERDAY}T20:00:00.000Z`,
    },
  ];

  // Live on YESTERDAY: provisional study XP = 3 * 60 = 180 -> 2800 + 180 = 2980 (Lv 10)
  const liveYesterday = reconcileXpLedger({
    entries: yesterdayEntries,
    habits,
    achievements: [],
    tutorialClaimed: false,
    rolledOverDates: ['2026-11-29'],
    reconciledDates: [],
    dayOffDates: [],
    todayYmd: YESTERDAY,
    currentLedger: migrated.ledger,
    currentTotalXp: migrated.totalXp,
    currentLevel: migrated.level,
  });
  assert.equal(liveYesterday.totalXp, 2980);
  assert.equal(liveYesterday.level, 10);

  // Rollover into TODAY: YESTERDAY settles once (+30 sleep + 50 habits + 100 quota = +180)
  // Total = 2800 + 180 + 180 = 3160 (Lv 11 since 3160 / 300 + 1 = 11)
  const settledToday = reconcileXpLedger({
    entries: yesterdayEntries,
    habits,
    achievements: [],
    tutorialClaimed: false,
    rolledOverDates: ['2026-11-29', YESTERDAY],
    reconciledDates: [],
    dayOffDates: [],
    todayYmd: TODAY,
    currentLedger: liveYesterday.ledger,
    currentTotalXp: liveYesterday.totalXp,
    currentLevel: liveYesterday.level,
  });
  assert.equal(settledToday.totalXp, 3160);
  assert.equal(settledToday.level, 11);

  // Re-running reconciliation on TODAY is completely idempotent (changed === false)
  const rerunToday = reconcileXpLedger({
    entries: yesterdayEntries,
    habits,
    achievements: [],
    tutorialClaimed: false,
    rolledOverDates: ['2026-11-29', YESTERDAY],
    reconciledDates: [],
    dayOffDates: [],
    todayYmd: TODAY,
    currentLedger: settledToday.ledger,
    currentTotalXp: settledToday.totalXp,
    currentLevel: settledToday.level,
  });
  assert.equal(rerunToday.changed, false);
  assert.equal(rerunToday.totalXp, 3160);

  // Missed weekday penalty or deleted study entry dropping XP below 3000 must preserve Lv 11 (monotonic)
  const droppedStudyEntries = yesterdayEntries.filter((e) => e.id !== 's1' && e.id !== 's2' && e.id !== 's3');
  const afterUndo = reconcileXpLedger({
    entries: droppedStudyEntries,
    habits,
    achievements: [],
    tutorialClaimed: false,
    rolledOverDates: ['2026-11-29', YESTERDAY],
    reconciledDates: [],
    dayOffDates: [],
    todayYmd: TODAY,
    currentLedger: settledToday.ledger,
    currentTotalXp: settledToday.totalXp,
    currentLevel: settledToday.level,
  });
  // Study removed (-180 provisional, -100 quota bonus, -40 weekday shortfall penalty): 2800 + 80 - 40 = 2840
  assert.equal(afterUndo.totalXp, 2840);
  assert.equal(computeLevelFromTotalXp(2840), 10);
  assert.equal(afterUndo.level, 11, 'Preserved monotonic level must stay 11');

  // Consistent progress bar display when level (11) > nominal floor XP (3000)
  const progressInfo = getLevelProgressInfo(2840, 11);
  assert.equal(progressInfo.level, 11);
  assert.equal(progressInfo.floorXp, 10 * XP_PER_LEVEL); // 3000
  assert.equal(progressInfo.nextLevelXp, 11 * XP_PER_LEVEL); // 3300
  assert.equal(progressInfo.xpIntoLevel, 0);
  assert.equal(progressInfo.xpRemaining, 460); // 3300 - 2840
  assert.equal(progressInfo.xpPct, 0);
});

test('Habits Update: 15 Habit Library templates, uncapped >100 targets, habitAmount summing & legacy fallback, and daily/weekly periods', () => {
  // 1. All 15 requested Habit Library templates exist
  const expectedTemplates = [
    'Water intake',
    'Walking / steps',
    'Reading',
    'Meditation',
    'Workout',
    'Music practice',
    'English practice',
    'Studying',
    'Journaling',
    'Stretching',
    'Yoga',
    'Coding',
    'Skincare',
    'Sleep schedule',
    'Outdoor time',
  ];
  assert.equal(HABIT_LIBRARY_TEMPLATES.length, expectedTemplates.length);
  for (const name of expectedTemplates) {
    assert.ok(
      HABIT_LIBRARY_TEMPLATES.some((t) => t.name === name),
      `Missing template: ${name}`
    );
  }

  // 2. Uncapped numeric targets > 100 (e.g., 5000 ml, 10000 steps, 150000) preserved without 100 cap
  const stepsHabit: CustomHabit = {
    id: 'habit_steps_10k',
    name: 'Walking / steps',
    shortcode: 'steps',
    entryType: 'habit',
    trackingMode: 'counter',
    targetFrequency: 'daily',
    defaultDurationHours: 0,
    dailyTargetMinutes: 0,
    dailyTargetCount: 10000,
    unitLabel: 'steps',
    colorTheme: 'emerald',
    iconType: 'flame',
  };
  const weeklyCounterHabit: CustomHabit = {
    id: 'habit_weekly_water',
    name: 'Hydration Weekly',
    shortcode: 'hywk',
    entryType: 'habit',
    trackingMode: 'counter',
    targetFrequency: 'weekly',
    defaultDurationHours: 0,
    dailyTargetMinutes: 0,
    dailyTargetCount: 35000,
    unitLabel: 'ml',
    colorTheme: 'blue',
    iconType: 'sparkles',
  };
  const legacyNoFreqHabit: CustomHabit = {
    id: 'habit_legacy_nofreq',
    name: 'Legacy Timed',
    shortcode: 'leg',
    entryType: 'habit',
    trackingMode: 'timed',
    defaultDurationHours: 2,
    dailyTargetMinutes: 120,
    colorTheme: 'purple',
    iconType: 'book',
  };

  const normalized = normalizeAndDeduplicateHabits([
    stepsHabit,
    weeklyCounterHabit,
    legacyNoFreqHabit,
  ]);
  assert.equal(normalized[0].dailyTargetCount, 10000);
  assert.equal(normalized[1].dailyTargetCount, 35000);
  assert.equal(normalized[1].targetFrequency, 'weekly');
  assert.equal(getHabitFrequency(normalized[2]), 'daily');

  // 3. Dedicated habitAmount sums accurately & legacy counter logs without habitAmount/amount count as 1 unit
  const stepLog1: TimeEntry = {
    id: 'step_1',
    userId: 'u',
    type: 'habit',
    action: 'tick',
    topic: 'Walking / steps',
    habitId: stepsHabit.id,
    trackingMode: 'counter',
    habitAmount: 4500,
    unit: 'steps',
    startTime: `${TODAY}T08:00:00`,
    endTime: `${TODAY}T08:00:00`,
    durationMinutes: 0,
    assignedDate: TODAY,
    source: 'manual',
    createdAt: `${TODAY}T08:00:00.000Z`,
  };
  const stepLog2: TimeEntry = {
    id: 'step_2',
    userId: 'u',
    type: 'habit',
    action: 'tick',
    topic: 'Walking / steps',
    habitId: stepsHabit.id,
    trackingMode: 'counter',
    habitAmount: 7500,
    unit: 'steps',
    startTime: `${TODAY}T18:00:00`,
    endTime: `${TODAY}T18:00:00`,
    durationMinutes: 0,
    assignedDate: TODAY,
    source: 'manual',
    createdAt: `${TODAY}T18:00:00.000Z`,
  };
  const legacyNoAmountLog: TimeEntry = {
    id: 'step_legacy',
    userId: 'u',
    type: 'habit',
    action: 'tick',
    topic: 'Walking / steps',
    habitId: stepsHabit.id,
    startTime: `${TODAY}T19:00:00`,
    endTime: `${TODAY}T19:15:00`,
    durationMinutes: 15,
    assignedDate: TODAY,
    source: 'manual',
    createdAt: `${TODAY}T19:00:00.000Z`,
  };

  assert.equal(getEntryCounterAmount(stepLog1), 4500);
  assert.equal(getEntryCounterAmount(legacyNoAmountLog), 1);

  const stepProgress = getHabitProgressOnDate(
    stepsHabit,
    [stepLog1, stepLog2, legacyNoAmountLog],
    TODAY,
    normalized
  );
  assert.equal(stepProgress.completedCount, 12001);
  assert.equal(stepProgress.targetCount, 10000);
  assert.equal(stepProgress.completed, true);
  assert.equal(stepProgress.completedMinutes, 0);
  const boundedBarPct = Math.min(100, Math.round((stepProgress.completedCount / stepProgress.targetCount) * 100));
  assert.equal(boundedBarPct, 100);

  // 4. Daily vs Weekly period aggregation (2026-11-30 Mon .. 2026-12-06 Sun)
  assert.deepEqual(getHabitPeriodBounds('2026-12-02', 'daily'), {
    startYmd: '2026-12-02',
    endYmd: '2026-12-02',
  });
  assert.deepEqual(getHabitPeriodBounds('2026-12-02', 'weekly'), {
    startYmd: '2026-11-30',
    endYmd: '2026-12-06',
  });

  const weekWaterMon: TimeEntry = {
    id: 'wk_mon',
    userId: 'u',
    type: 'habit',
    action: 'tick',
    topic: 'Hydration Weekly',
    habitId: weeklyCounterHabit.id,
    trackingMode: 'counter',
    habitAmount: 10000,
    unit: 'ml',
    startTime: '2026-11-30T10:00:00',
    endTime: '2026-11-30T10:00:00',
    durationMinutes: 0,
    assignedDate: '2026-11-30',
    source: 'manual',
    createdAt: '2026-11-30T10:00:00.000Z',
  };
  const weekWaterWed: TimeEntry = {
    ...weekWaterMon,
    id: 'wk_wed',
    habitAmount: 25000,
    startTime: '2026-12-02T10:00:00',
    endTime: '2026-12-02T10:00:00',
    assignedDate: '2026-12-02',
    createdAt: '2026-12-02T10:00:00.000Z',
  };
  const prevWeekSun: TimeEntry = {
    ...weekWaterMon,
    id: 'prev_wk_sun',
    habitAmount: 5000,
    startTime: '2026-11-29T10:00:00',
    endTime: '2026-11-29T10:00:00',
    assignedDate: '2026-11-29',
    createdAt: '2026-11-29T10:00:00.000Z',
  };

  const weeklyProgress = getHabitProgressOnDate(
    weeklyCounterHabit,
    [prevWeekSun, weekWaterMon, weekWaterWed],
    '2026-12-04',
    normalized
  );
  assert.equal(weeklyProgress.frequency, 'weekly');
  assert.equal(weeklyProgress.periodStartYmd, '2026-11-30');
  assert.equal(weeklyProgress.periodEndYmd, '2026-12-06');
  assert.equal(weeklyProgress.completedCount, 35000);
  assert.equal(weeklyProgress.completed, true);
});

test('Habit modeHistory helpers, habit normalization, and ProgressPrefs detailsOpen defaults', () => {
  // 1. sanitizeHabitModeHistory validates calendar dates, drops no-ops, merges same-day, sorts, caps at 20
  const invalidAndMixed = [
    { date: '2026-02-31', from: 'timed', to: 'tick' }, // invalid calendar date
    { date: '2026-11-28', from: 'tick', to: 'tick' }, // no-op
    { date: '2026-11-29', from: 'timed', to: 'counter' },
    { date: '2026-11-29', from: 'counter', to: 'tick' }, // same-day merge -> timed to tick
    { date: '2026-11-25', from: 'counter', to: 'timed' }, // out-of-order earlier switch
    { date: '2026-11-25', from: 'timed', to: 'counter' }, // roundtrip cancellation on 2026-11-25
  ];
  assert.deepEqual(sanitizeHabitModeHistory(invalidAndMixed), [
    { date: '2026-11-29', from: 'timed', to: 'tick' },
  ]);

  const manyChanges = Array.from({ length: 25 }, (_, i) => ({
    date: `2026-10-${String(i + 1).padStart(2, '0')}`,
    from: i % 2 === 0 ? 'timed' : 'tick',
    to: i % 2 === 0 ? 'tick' : 'timed',
  }));
  const capped = sanitizeHabitModeHistory(manyChanges);
  assert.equal(capped.length, 20);
  assert.equal(capped[0].date, '2026-10-06');
  assert.equal(capped[19].date, '2026-10-25');

  // 2. recordHabitModeChange: no-op unchanged, same-day roundtrip cancels, cross-day appends
  const baseHabit: CustomHabit = {
    id: 'habit_riyaz',
    name: 'Riyaz',
    shortcode: 'riya',
    entryType: 'habit',
    trackingMode: 'timed',
    defaultDurationHours: 1,
    dailyTargetMinutes: 60,
    colorTheme: 'emerald',
    iconType: 'sparkles',
  };
  assert.equal(recordHabitModeChange(baseHabit, 'timed', '2026-12-01'), undefined);

  const afterTick = recordHabitModeChange(baseHabit, 'tick', '2026-12-01');
  assert.deepEqual(afterTick, [{ date: '2026-12-01', from: 'timed', to: 'tick' }]);

  const roundtripSameDay = recordHabitModeChange(
    { trackingMode: 'tick', modeHistory: afterTick },
    'timed',
    '2026-12-01'
  );
  assert.equal(roundtripSameDay, undefined);

  const nextDaySwitchBack = recordHabitModeChange(
    { trackingMode: 'tick', modeHistory: afterTick },
    'counter',
    '2026-12-02'
  );
  assert.deepEqual(nextDaySwitchBack, [
    { date: '2026-12-01', from: 'timed', to: 'tick' },
    { date: '2026-12-02', from: 'tick', to: 'counter' },
  ]);

  // 3. getHabitModeOnDate & getHabitModeChangesInRange
  const convertedHabit: CustomHabit = {
    ...baseHabit,
    trackingMode: 'counter',
    modeHistory: nextDaySwitchBack,
  };
  assert.equal(getHabitModeOnDate(convertedHabit, '2026-11-30'), 'timed');
  assert.equal(getHabitModeOnDate(convertedHabit, '2026-12-01'), 'tick');
  assert.equal(getHabitModeOnDate(convertedHabit, '2026-12-02'), 'counter');
  assert.equal(getHabitModeOnDate(convertedHabit, '2026-12-05'), 'counter');
  assert.deepEqual(getHabitModeChangesInRange(convertedHabit, '2026-12-01', '2026-12-01'), [
    { date: '2026-12-01', from: 'timed', to: 'tick' },
  ]);

  // 4. normalizeAndDeduplicateHabits keeps sanitized modeHistory and omits empty modeHistory
  const [cleanUntouched, cleanConverted] = normalizeAndDeduplicateHabits([
    baseHabit,
    {
      ...convertedHabit,
      id: 'habit_riyaz_2',
      shortcode: 'riy2',
      modeHistory: [...(nextDaySwitchBack ?? []), { date: '2026-99-99', from: 'timed', to: 'tick' }],
    },
  ]);
  assert.equal('modeHistory' in cleanUntouched, false);
  assert.deepEqual(cleanConverted.modeHistory, nextDaySwitchBack);

  // 5. validateProgressPrefs defaults missing detailsOpen to false, invalid range keeps detailsOpen
  assert.equal(validateProgressPrefs({ gapStartHour: 7, gapEndHour: 22, showGapsCard: true }).detailsOpen, false);
  assert.equal(
    validateProgressPrefs({ gapStartHour: 7, gapEndHour: 22, showGapsCard: false, detailsOpen: true }).detailsOpen,
    true
  );
  assert.equal(
    validateProgressPrefs({ gapStartHour: 23, gapEndHour: 5, showGapsCard: true, detailsOpen: true }).detailsOpen,
    true
  );
});

test('Data Lens representations (Effectiveness, Weekly Done/Not Done, Custom Mix) work for timed, counter, and converted habits', async () => {
  const { computeDataRepresentation, computeProgressSummary } = await import('../src/lib/progressSummary');

  const riyazConverted: CustomHabit = {
    id: 'habit_riyaz_conv',
    name: 'Riyaz',
    shortcode: 'riya',
    entryType: 'habit',
    trackingMode: 'tick',
    targetFrequency: 'daily',
    defaultDurationHours: 0,
    dailyTargetMinutes: 0,
    colorTheme: 'purple',
    iconType: 'music',
    modeHistory: [{ date: '2026-12-01', from: 'timed', to: 'tick' }],
  };
  const waterCounter: CustomHabit = {
    id: 'habit_water_lens',
    name: 'Water',
    shortcode: 'water',
    entryType: 'habit',
    trackingMode: 'counter',
    targetFrequency: 'daily',
    defaultDurationHours: 0,
    dailyTargetMinutes: 0,
    dailyTargetCount: 5000,
    unitLabel: 'ml',
    colorTheme: 'blue',
    iconType: 'sparkles',
  };
  const habits = [riyazConverted, waterCounter];

  // Week of Mon 2026-11-30 .. Sun 2026-12-06, with "now" = Wed 2026-12-02 18:00
  const nowWed = new Date('2026-12-02T18:00:00').getTime();
  const entries: TimeEntry[] = [
    {
      id: 'riyaz_mon_timed',
      userId: 'u',
      type: 'habit',
      action: 'stop',
      topic: 'Riyaz',
      habitId: riyazConverted.id,
      trackingMode: 'timed',
      startTime: '2026-11-30T08:00:00',
      endTime: '2026-11-30T10:00:00',
      durationMinutes: 120,
      assignedDate: '2026-11-30',
      source: 'manual',
      createdAt: '2026-11-30T10:00:00.000Z',
    },
    {
      id: 'riyaz_tue_tick',
      userId: 'u',
      type: 'habit',
      action: 'tick',
      topic: 'Riyaz',
      habitId: riyazConverted.id,
      trackingMode: 'tick',
      startTime: '2026-12-01T09:00:00',
      endTime: '2026-12-01T09:00:00',
      durationMinutes: 0,
      assignedDate: '2026-12-01',
      source: 'manual',
      createdAt: '2026-12-01T09:00:00.000Z',
    },
    {
      id: 'water_wed',
      userId: 'u',
      type: 'habit',
      action: 'tick',
      topic: 'Water',
      habitId: waterCounter.id,
      trackingMode: 'counter',
      habitAmount: 2500,
      unit: 'ml',
      startTime: '2026-12-02T10:00:00',
      endTime: '2026-12-02T10:00:00',
      durationMinutes: 0,
      assignedDate: '2026-12-02',
      source: 'manual',
      createdAt: '2026-12-02T10:00:00.000Z',
    },
  ];

  // 1. Converted habit: Monday timed (2h kept intact) + Tuesday tick, Wednesday missed -> 2/3 done, 1 not done
  const riyazSeries = buildProgressSeries({
    entries,
    activityFilter: `habit:${riyazConverted.id}`,
    timeframe: 'week',
    selectedDate: '2026-12-02',
    habits,
    nowMs: nowWed,
  });
  assert.equal(riyazSeries.totalMinutes, 120);

  const summaryRes = computeProgressSummary({
    series: riyazSeries,
    entries,
    timeframe: 'week',
    viewDate: '2026-12-02',
    nowMs: nowWed,
  });
  assert.equal(summaryRes.items[0].value, '2h');

  const riyazAttendance = computeDataRepresentation({
    series: riyazSeries,
    entries,
    timeframe: 'week',
    viewDate: '2026-12-02',
    nowMs: nowWed,
    activityFilter: `habit:${riyazConverted.id}`,
    habits,
    lensId: 'attendance',
  });
  assert.equal(riyazAttendance.weeklyAttendance.doneCount, 2);
  assert.equal(riyazAttendance.weeklyAttendance.notDoneCount, 1);
  assert.equal(riyazAttendance.weeklyAttendance.elapsedCount, 3);
  assert.deepEqual(riyazAttendance.weeklyAttendance.missedDayNames, ['Wed']);
  assert.equal(riyazAttendance.cards[0].value, '2 / 3 days');
  assert.equal(riyazAttendance.cards[1].value, '1 day');
  assert.equal(riyazAttendance.cards[1].sublabel, 'Missed: Wed');

  // 2. Counter habit effectiveness (Water 2500 / 5000 ml on Wed -> 50%)
  const waterHoursSeries = buildProgressSeries({
    entries,
    activityFilter: `habit:${waterCounter.id}`,
    timeframe: 'hours',
    selectedDate: '2026-12-02',
    habits,
    nowMs: nowWed,
  });
  const waterEff = computeDataRepresentation({
    series: waterHoursSeries,
    entries,
    timeframe: 'hours',
    viewDate: '2026-12-02',
    nowMs: nowWed,
    activityFilter: `habit:${waterCounter.id}`,
    habits,
    lensId: 'effectiveness',
  });
  assert.equal(waterEff.cards[0].label, 'Effectiveness');
  assert.equal(waterEff.cards[0].value, '50%');
  assert.equal(waterEff.cards[0].sublabel, '2,500 / 5,000 ml');
  assert.equal(waterEff.cards[1].value, '2,500 ml left');

  // 3. Custom mix lens supports up to 4 user-chosen metrics
  const customRes = computeDataRepresentation({
    series: riyazSeries,
    entries,
    timeframe: 'week',
    viewDate: '2026-12-02',
    nowMs: nowWed,
    activityFilter: `habit:${riyazConverted.id}`,
    habits,
    lensId: 'custom',
    customMetrics: ['days_done_week', 'days_not_done_week', 'longest_session', 'sessions_count'],
  });
  assert.equal(customRes.lensId, 'custom');
  assert.equal(customRes.cards.length, 4);
  assert.equal(customRes.cards[2].value, '2h');
  assert.equal(customRes.cards[3].value, '2');
});



