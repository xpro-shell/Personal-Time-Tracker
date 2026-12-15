import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeWeeklyXpBreakdown,
  getLevelProgressInfo,
  reconcileXpLedger,
  XP_PER_LEVEL,
} from '../xpLedger';
import { TimeEntry, XpLedgerState } from '../../types/tracker';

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

  // Next morning, after a heavy study day (> 300 XP earned), totalXp crosses 4,800 -> Lv 16!
  const day1 = makeStudyEntry('2026-12-14', 600, 's-heavy-1');
  const day2 = makeStudyEntry('2026-12-15', 420, 's-heavy-2');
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
