import assert from 'node:assert/strict';
import test from 'node:test';
import { computeBadHabitStreakStats, DEFAULT_BAD_HABITS_STATE } from '../badHabits';
import {
  computeCoreActivityStreakStats,
  computeCurrentStreak,
  computeDisciplineStreakStats,
  computeHabitStreakStats,
} from '../streak';
import { CustomHabit, TimeEntry } from '../../types/tracker';

function makeEntry(
  partial: Partial<TimeEntry> & { id: string; assignedDate: string }
): TimeEntry {
  return {
    userId: 'u1',
    type: 'study',
    action: 'stop',
    startTime: `${partial.assignedDate}T09:00:00`,
    endTime: `${partial.assignedDate}T10:00:00`,
    durationMinutes: 60,
    source: 'manual',
    createdAt: `${partial.assignedDate}T10:00:00`,
    ...partial,
  };
}

test('Discipline streak computes currentStreak & earlier higher highestStreak while skipping weekends/day-off', () => {
  const entries: TimeEntry[] = [
    // Past 4-day streak (Mon-Thu: 2026-11-02..2026-11-05)
    makeEntry({ id: 'd1', assignedDate: '2026-11-02', durationMinutes: 90 }),
    makeEntry({ id: 'd2', assignedDate: '2026-11-03', durationMinutes: 75 }),
    makeEntry({ id: 'd3', assignedDate: '2026-11-04', durationMinutes: 60 }),
    makeEntry({ id: 'd4', assignedDate: '2026-11-05', durationMinutes: 65 }),
    // Break on Fri 2026-11-06; Weekend Sat/Sun skipped; new 2-day run Mon/Tue 2026-11-09..10
    makeEntry({ id: 'd5', assignedDate: '2026-11-09', durationMinutes: 60 }),
    makeEntry({ id: 'd6', assignedDate: '2026-11-10', durationMinutes: 80 }),
  ];

  const stats = computeDisciplineStreakStats(entries, '2026-11-10', []);
  assert.equal(stats.currentStreak, 2);
  assert.equal(stats.currentStreak, computeCurrentStreak(entries, '2026-11-10', []));
  assert.equal(stats.highestStreak, 4);
  assert.equal(stats.unit, 'd');
});

test('Sleep, Break, and Life daily streaks preserve yesterday active streak before today log', () => {
  const entries: TimeEntry[] = [
    // Past 3-night sleep run (Mon-Wed)
    makeEntry({ id: 's1', type: 'sleep', assignedDate: '2026-11-02', durationMinutes: 460 }),
    makeEntry({ id: 's2', type: 'sleep', assignedDate: '2026-11-03', durationMinutes: 480 }),
    makeEntry({ id: 's3', type: 'sleep', assignedDate: '2026-11-04', durationMinutes: 450 }),
    // Missed Thu, new 2-night run Fri & Sat (today is Sun 2026-11-08, tonight not logged yet)
    makeEntry({ id: 's4', type: 'sleep', assignedDate: '2026-11-06', durationMinutes: 470 }),
    makeEntry({ id: 's5', type: 'sleep', assignedDate: '2026-11-07', durationMinutes: 490 }),
    // Break 1-day run today
    makeEntry({ id: 'b1', type: 'break', assignedDate: '2026-11-08', durationMinutes: 20 }),
    // Life 2-day run
    makeEntry({ id: 'l1', type: 'life', assignedDate: '2026-11-07', durationMinutes: 45 }),
    makeEntry({ id: 'l2', type: 'life', assignedDate: '2026-11-08', durationMinutes: 30 }),
  ];

  const sleepStats = computeCoreActivityStreakStats('sleep', entries, '2026-11-08');
  assert.equal(sleepStats.currentStreak, 2);
  assert.equal(sleepStats.highestStreak, 3);
  assert.equal(sleepStats.unit, 'd');

  const breakStats = computeCoreActivityStreakStats('break', entries, '2026-11-08');
  assert.equal(breakStats.currentStreak, 1);
  assert.equal(breakStats.highestStreak, 1);
  assert.equal(breakStats.unit, 'd');

  const lifeStats = computeCoreActivityStreakStats('life', entries, '2026-11-08');
  assert.equal(lifeStats.currentStreak, 2);
  assert.equal(lifeStats.highestStreak, 2);
  assert.equal(lifeStats.unit, 'd');
});

test('Daily and weekly habit streaks work across tick, counter, subhabits, and timed modes', () => {
  const tickHabit: CustomHabit = {
    id: 'h_tick',
    name: 'Vitamins',
    entryType: 'habit',
    shortcode: 'vit',
    colorTheme: 'emerald',
    iconType: 'sparkles',
    trackingMode: 'tick',
    targetFrequency: 'daily',
    defaultDurationHours: 0,
    dailyTargetMinutes: 0,
  };

  const weeklyCounterHabit: CustomHabit = {
    id: 'h_weekly',
    name: 'Gym Workouts',
    entryType: 'habit',
    shortcode: 'gym',
    colorTheme: 'amber',
    iconType: 'dumbbell',
    trackingMode: 'counter',
    targetFrequency: 'weekly',
    dailyTargetCount: 3,
    unitLabel: 'sessions',
    defaultDurationHours: 0,
    dailyTargetMinutes: 0,
  };

  const subHabit: CustomHabit = {
    id: 'h_sub',
    name: 'Night Routine',
    entryType: 'habit',
    shortcode: 'night',
    colorTheme: 'purple',
    iconType: 'moon',
    trackingMode: 'subhabits',
    targetFrequency: 'daily',
    defaultDurationHours: 0,
    dailyTargetMinutes: 0,
    subHabits: [
      { id: 's1', title: 'Journal' },
      { id: 's2', title: 'Stretch' },
    ],
  };

  const allHabits = [tickHabit, weeklyCounterHabit, subHabit];
  const entries: TimeEntry[] = [
    // Tick habit: 3-day past streak, missed gap, 1-day today
    makeEntry({ id: 't1', type: 'habit', habitId: 'h_tick', assignedDate: '2026-11-01', trackingMode: 'tick', durationMinutes: 0 }),
    makeEntry({ id: 't2', type: 'habit', habitId: 'h_tick', assignedDate: '2026-11-02', trackingMode: 'tick', durationMinutes: 0 }),
    makeEntry({ id: 't3', type: 'habit', habitId: 'h_tick', assignedDate: '2026-11-03', trackingMode: 'tick', durationMinutes: 0 }),
    makeEntry({ id: 't4', type: 'habit', habitId: 'h_tick', assignedDate: '2026-11-10', trackingMode: 'tick', durationMinutes: 0 }),
    // Weekly habit: Mon 2026-10-19 week & Mon 2026-10-26 week (2-week best), skipped Nov 2 week, active Nov 9 week
    makeEntry({ id: 'w1', type: 'habit', habitId: 'h_weekly', assignedDate: '2026-10-21', trackingMode: 'counter', habitAmount: 2, durationMinutes: 0 }),
    makeEntry({ id: 'w2', type: 'habit', habitId: 'h_weekly', assignedDate: '2026-10-28', trackingMode: 'counter', habitAmount: 3, durationMinutes: 0 }),
    makeEntry({ id: 'w3', type: 'habit', habitId: 'h_weekly', assignedDate: '2026-11-10', trackingMode: 'counter', habitAmount: 1, durationMinutes: 0 }),
    // Subhabits: empty steps on 2026-11-09 shouldn't count; valid step on 2026-11-10 counts
    makeEntry({ id: 'sh0', type: 'habit', habitId: 'h_sub', assignedDate: '2026-11-09', trackingMode: 'subhabits', completedSubHabitIds: [], durationMinutes: 0 }),
    makeEntry({ id: 'sh1', type: 'habit', habitId: 'h_sub', assignedDate: '2026-11-10', trackingMode: 'subhabits', completedSubHabitIds: ['s1'], durationMinutes: 0 }),
  ];

  const tickStats = computeHabitStreakStats(tickHabit, entries, '2026-11-10', allHabits);
  assert.equal(tickStats.currentStreak, 1);
  assert.equal(tickStats.highestStreak, 3);
  assert.equal(tickStats.unit, 'd');

  const weeklyStats = computeHabitStreakStats(weeklyCounterHabit, entries, '2026-11-10', allHabits);
  assert.equal(weeklyStats.currentStreak, 1);
  assert.equal(weeklyStats.highestStreak, 2);
  assert.equal(weeklyStats.unit, 'w');

  const subStats = computeHabitStreakStats(subHabit, entries, '2026-11-10', allHabits);
  assert.equal(subStats.currentStreak, 1);
  assert.equal(subStats.highestStreak, 1);
  assert.equal(subStats.unit, 'd');
});

test('Bad Habit avoided current & highest clear streaks compute cleanly', () => {
  const item = {
    id: 'bh1',
    name: 'Late-night scrolling',
    createdAt: '2026-11-01T08:00:00.000Z',
  };
  const state = {
    ...DEFAULT_BAD_HABITS_STATE,
    enabled: true,
    habits: [item],
    logsByDate: {
      // Clean Nov 1,2,3,4 (4d clear), slip on Nov 5, clean Nov 6,7 (2d current)
      '2026-11-05': {
        bh1: { count: 1, lastLoggedAt: '2026-11-05T23:00:00.000Z' },
      },
    },
  };

  const res = computeBadHabitStreakStats(state, item, '2026-11-07');
  assert.deepEqual(res, { currentStreak: 2, highestStreak: 4 });
});
