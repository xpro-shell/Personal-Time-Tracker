import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeActivityStreakBonusXp,
  computeDayPiggybankEstimate,
  computeProfileAppOpenStreakXp,
  computeProgressiveHoursXp,
  computeSleepXp,
  computeWeeklyXpBreakdown,
  getLevelProgressInfo,
  reconcileXpLedger,
  XP_PER_LEVEL,
} from '../xpLedger';
import { computeIdentityBadges } from '../identity';
import { formatTaskCompletedChip } from '../tasks';
import { CustomHabit, TimeEntry, XpLedgerState } from '../../types/tracker';

function makeStudyEntry(dateYmd: string, durationMinutes: number, id = `s-${dateYmd}`): TimeEntry {
  return {
    id,
    userId: 'u1',
    type: 'study',
    action: 'stop',
    topic: 'Algorithms',
    startTime: `${dateYmd}T09:00:00.000Z`,
    endTime: `${dateYmd}T12:00:00.000Z`,
    durationMinutes,
    assignedDate: dateYmd,
    source: 'manual',
    createdAt: `${dateYmd}T12:00:00.000Z`,
  };
}

test('getLevelProgressInfo keeps standard level bars exact and synchronized', () => {
  const lv1Start = getLevelProgressInfo(0, 1);
  assert.equal(lv1Start.level, 1);
  assert.equal(lv1Start.xpIntoLevel, 0);
  assert.equal(lv1Start.xpRemaining, XP_PER_LEVEL);
  assert.equal(lv1Start.xpPct, 0);

  const lv3Mid = getLevelProgressInfo(1420, 3);
  assert.equal(lv3Mid.level, 3);
  assert.equal(lv3Mid.xpIntoLevel, 220);
  assert.equal(lv3Mid.xpRemaining, 380);
  assert.equal(lv3Mid.xpIntoLevel + lv3Mid.xpRemaining, XP_PER_LEVEL);
  assert.equal(lv3Mid.xpPct, 37);

  const exactBoundary = getLevelProgressInfo(600, 1);
  assert.equal(exactBoundary.level, 2);
  assert.equal(exactBoundary.xpIntoLevel, 0);
  assert.equal(exactBoundary.xpRemaining, XP_PER_LEVEL);
});

test('getLevelProgressInfo fixes decayed/legacy monotonic level XP already & remaining mismatch (4,537 XP at Lv 15)', () => {
  const fixed = getLevelProgressInfo(4537, 15);
  assert.equal(fixed.level, 15);
  assert.equal(fixed.xpIntoLevel, 337);
  assert.equal(fixed.xpRemaining, 263);
  assert.equal(fixed.xpIntoLevel + fixed.xpRemaining, XP_PER_LEVEL);
  assert.equal(fixed.xpPct, 56);
});

test('getLevelProgressInfo handles XP debt accurately down to -100 floor', () => {
  const debt = getLevelProgressInfo(-35, 15);
  assert.equal(debt.isInDebt, true);
  assert.equal(debt.debtXp, 35);
  assert.equal(debt.xpIntoLevel, 0);
  assert.equal(debt.xpRemaining, XP_PER_LEVEL + 35);
  assert.equal(debt.xpPct, 0);
});

test('reconcileXpLedger preserves monotonic Lv 15 at 4,537 XP and advances to Lv 16 once the 600-XP bar completes', () => {
  const init = reconcileXpLedger({
    entries: [makeStudyEntry('2026-12-14', 240)],
    habits: [],
    achievements: [],
    tutorialClaimed: false,
    rolledOverDates: [],
    reconciledDates: [],
    dayOffDates: [],
    todayYmd: '2026-12-14',
    currentLedger: null,
    currentTotalXp: 4537,
    currentLevel: 15,
  });

  assert.equal(init.level, 15);
  assert.equal(init.totalXp, 4537);
  assert.equal(init.ledger.levelStartXp, 4200);

  const infoAfterInit = getLevelProgressInfo(init.totalXp, init.level, init.ledger.levelStartXp);
  assert.equal(infoAfterInit.xpIntoLevel, 337);
  assert.equal(infoAfterInit.xpRemaining, 263);

  // Next morning, after 2 heavy study days (10h + 10h = 145 + 145 = 290 XP), totalXp crosses 4,800 -> Lv 16!
  const day1 = makeStudyEntry('2026-12-14', 600, 's-heavy-1');
  const day2 = makeStudyEntry('2026-12-15', 600, 's-heavy-2');
  const nextMorning = reconcileXpLedger({
    entries: [day1, day2],
    habits: [],
    achievements: [],
    tutorialClaimed: false,
    rolledOverDates: ['2026-12-14', '2026-12-15'],
    reconciledDates: [],
    dayOffDates: [],
    todayYmd: '2026-12-16',
    currentLedger: init.ledger,
    currentTotalXp: init.totalXp,
    currentLevel: init.level,
  });

  assert.equal(nextMorning.totalXp >= 4800, true);
  assert.equal(nextMorning.level >= 16, true);
  assert.equal(nextMorning.ledger.levelStartXp, 4800);

  const nextInfo = getLevelProgressInfo(
    nextMorning.totalXp,
    nextMorning.level,
    nextMorning.ledger.levelStartXp
  );
  assert.equal(nextInfo.xpIntoLevel + nextInfo.xpRemaining, XP_PER_LEVEL);
  assert.equal(nextInfo.xpIntoLevel, nextMorning.totalXp - 4800);
});

test('computeWeeklyXpBreakdown aligns Mon-Sun columns cleanly and combines settled history with live Piggybank', () => {
  // 2026-12-16 is a Wednesday -> Week is Mon 2026-12-14 .. Sun 2026-12-20
  const ledger: XpLedgerState = {
    version: 2,
    initialized: true,
    baselineXp: 4200,
    settledFromDate: '2026-12-14',
    levelStartXp: 4200,
    entryXp: {},
    dayXp: {
      '2026-12-14': {
        awardedXp: 68,
        settledAt: '2026-12-15T08:00:00.000Z',
        loggedHoursXp: 53,
        activityBonusXp: 0,
        streakBonusXp: 15,
        presenceXp: 0,
        wasInactiveDay: false,
      },
      '2026-12-15': {
        awardedXp: 85,
        settledAt: '2026-12-16T08:00:00.000Z',
        loggedHoursXp: 70,
        activityBonusXp: 0,
        streakBonusXp: 15,
        presenceXp: 0,
        wasInactiveDay: false,
      },
    },
    bonusXp: {},
    presenceMinutesByDate: {},
  };

  const entries = [makeStudyEntry('2026-12-16', 180)];
  const currentWeek = computeWeeklyXpBreakdown({
    todayYmd: '2026-12-16',
    weekOffset: 0,
    xpLedger: ledger,
    entries,
    habits: [],
    dayOffDates: [],
  });

  assert.equal(currentWeek.weekStartYmd, '2026-12-14');
  assert.equal(currentWeek.weekEndYmd, '2026-12-20');
  assert.equal(currentWeek.days.length, 7);
  assert.equal(currentWeek.days[0].dayShort, 'Mon');
  assert.equal(currentWeek.days[0].xp, 68);
  assert.equal(currentWeek.days[1].dayShort, 'Tue');
  assert.equal(currentWeek.days[1].xp, 85);
  assert.equal(currentWeek.days[2].isToday, true);
  assert.equal(currentWeek.days[2].xp > 0, true);
  assert.equal(currentWeek.days[3].isFuture, true);
  assert.equal(currentWeek.days[6].dayShort, 'Sun');
  assert.equal(currentWeek.weeklyTotalXp, 68 + 85 + currentWeek.days[2].xp);

  const prevWeek = computeWeeklyXpBreakdown({
    todayYmd: '2026-12-16',
    weekOffset: -1,
    xpLedger: ledger,
    entries,
    habits: [],
    dayOffDates: [],
  });
  assert.equal(prevWeek.weekStartYmd, '2026-12-07');
  assert.equal(prevWeek.weekEndYmd, '2026-12-13');
  assert.equal(prevWeek.weeklyTotalXp, 0);
});

test('v2.17.2 XP formulas: sleep curve, progressive active hours, passive/tick/disabled habits, streak bonuses', () => {
  // Sleep: 1 XP/hr up to 8h; -1 XP/hr past 8h
  assert.equal(computeSleepXp(0), 0);
  assert.equal(computeSleepXp(60), 1);
  assert.equal(computeSleepXp(420), 7);
  assert.equal(computeSleepXp(480), 8);
  assert.equal(computeSleepXp(540), 7);
  assert.equal(computeSleepXp(600), 6);
  assert.equal(computeSleepXp(1080), 0);

  // Progressive active hours: 10, +11, +12
  assert.equal(computeProgressiveHoursXp(60), 10);
  assert.equal(computeProgressiveHoursXp(120), 21);
  assert.equal(computeProgressiveHoursXp(180), 33);

  // Activity streak bonus (>10 -> 45, >20 -> 50)
  assert.equal(computeActivityStreakBonusXp(10), 0);
  assert.equal(computeActivityStreakBonusXp(11), 45);
  assert.equal(computeActivityStreakBonusXp(20), 45);
  assert.equal(computeActivityStreakBonusXp(21), 50);

  // Profile daily app-open streak (>=2 -> 10; Lv 10+ & >30d -> +10/month)
  assert.equal(computeProfileAppOpenStreakXp(1, 15), 0);
  assert.equal(computeProfileAppOpenStreakXp(2, 5), 10);
  assert.equal(computeProfileAppOpenStreakXp(45, 5), 10);
  assert.equal(computeProfileAppOpenStreakXp(45, 10), 20);
  assert.equal(computeProfileAppOpenStreakXp(65, 12), 30);

  // Per-habit xpEnabled=false produces 0 XP
  const disabledHabit: CustomHabit = {
    id: 'h_disabled',
    name: 'Occasional Reading',
    shortcode: 'read',
    defaultDurationHours: 1,
    dailyTargetMinutes: 60,
    colorTheme: 'emerald',
    iconType: 'book',
    entryType: 'habit',
    trackingMode: 'tick',
    xpEnabled: false,
  };
  const tickActiveHabit: CustomHabit = {
    id: 'h_active',
    name: 'Pushups',
    shortcode: 'push',
    defaultDurationHours: 0,
    dailyTargetMinutes: 0,
    colorTheme: 'amber',
    iconType: 'flame',
    entryType: 'habit',
    trackingMode: 'tick',
    xpEnabled: true,
  };
  const waterHabit: CustomHabit = {
    id: 'h_water',
    name: 'Drink Water',
    shortcode: 'water',
    defaultDurationHours: 0,
    dailyTargetMinutes: 0,
    colorTheme: 'blue',
    iconType: 'sparkles',
    entryType: 'habit',
    trackingMode: 'tick',
    xpEnabled: true,
  };

  const dayEntries: TimeEntry[] = [
    {
      id: 'e1',
      userId: 'u1',
      type: 'habit',
      action: 'tick',
      habitId: 'h_disabled',
      topic: 'Occasional Reading',
      startTime: '2026-12-16T09:00:00.000Z',
      durationMinutes: 60,
      assignedDate: '2026-12-16',
      source: 'manual',
      createdAt: '2026-12-16T09:00:00.000Z',
    },
    {
      id: 'e2',
      userId: 'u1',
      type: 'habit',
      action: 'tick',
      habitId: 'h_active',
      topic: 'Pushups',
      startTime: '2026-12-16T10:00:00.000Z',
      assignedDate: '2026-12-16',
      source: 'manual',
      createdAt: '2026-12-16T10:00:00.000Z',
    },
    {
      id: 'e3',
      userId: 'u1',
      type: 'habit',
      action: 'tick',
      habitId: 'h_water',
      topic: 'Drink Water',
      startTime: '2026-12-16T11:00:00.000Z',
      assignedDate: '2026-12-16',
      source: 'manual',
      createdAt: '2026-12-16T11:00:00.000Z',
    },
  ];

  const estimate = computeDayPiggybankEstimate({
    dateYmd: '2026-12-16',
    entries: dayEntries,
    habits: [disabledHabit, tickActiveHabit, waterHabit],
    presenceMinutes: 0,
    streakDays: 0,
    activityMaxStreak: 0,
    appOpenStreak: 1,
    userLevel: 5,
  });

  // Pushups (tick active) = 10 XP, Water (passive) = 1 XP, Occasional Reading (xpEnabled=false) = 0 XP
  assert.equal(estimate.activityBonusXp, 11);
  assert.equal(estimate.loggedHoursXp, 0);
});

test('v2.17.2 completed task chip and 50-Streak Master badge', () => {
  const todayChip = formatTaskCompletedChip('2026-12-16T10:00:00.000Z', '2026-12-16');
  assert.equal(todayChip?.label, 'Completed today');

  const yestChip = formatTaskCompletedChip('2026-12-15T10:00:00.000Z', '2026-12-16');
  assert.equal(yestChip?.label, 'Completed yesterday');

  const badgesLocked = computeIdentityBadges({
    entries: [],
    tasks: [],
    currentStreak: 5,
    maxAnyStreak: 25,
    level: 4,
    todayYmd: '2026-12-16',
  });
  const masterLocked = badgesLocked.find((b) => b.id === 'streak_50_master');
  assert.equal(masterLocked?.unlocked, false);
  assert.equal(masterLocked?.progressText, '25/50 days');

  const badgesUnlocked = computeIdentityBadges({
    entries: [],
    tasks: [],
    currentStreak: 5,
    maxAnyStreak: 50,
    level: 4,
    todayYmd: '2026-12-16',
  });
  const masterUnlocked = badgesUnlocked.find((b) => b.id === 'streak_50_master');
  assert.equal(masterUnlocked?.unlocked, true);
});
