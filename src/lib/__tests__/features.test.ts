import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addBadHabitItem,
  computeAvoidedStreakDays,
  DEFAULT_BAD_HABITS_STATE,
  getBadHabitOccurrenceCount,
  getBadHabitStatusOnDate,
  logBadHabitOccurrence,
  removeBadHabitItem,
  sanitizeBadHabitsState,
  undoBadHabitOccurrence,
  updateBadHabitItem,
} from '../badHabits';
import {
  detectPopOutCapability,
  getCountdownRemainingMs,
  getStopwatchElapsedMs,
  lapStopwatchState,
  pauseCountdownState,
  pauseStopwatchState,
  processDueTodayAlarms,
  pruneTodayOnlyAlarms,
  startCountdownState,
  startStopwatchState,
  stopResetCountdownState,
  stopResetStopwatchState,
} from '../clockTools';
import {
  getDesktopNotificationSupport,
  getTimePartsInZone,
  isClockPipActive,
  isEmbeddedIframe,
  isReminderPopOutOpen,
  isWithinQuietHours,
  openOrUpdateReminderPopOut,
  resolveEffectiveTimeZone,
  setClockPipActive,
  shouldDispatchReminderKey,
  tryDispatchDesktopNotification,
} from '../desktopNotifications';
import { readSmartReminderSettings } from '../timetableAndWorkspace';
import { computeDayPiggybankEstimate } from '../xpLedger';

test('Desktop reminders: quiet hours handle wraparound and same-day ranges accurately', () => {
  // Overnight quiet window 22:00 -> 07:00
  assert.equal(isWithinQuietHours(23 * 60 + 15, '22:00', '07:00', true), true);
  assert.equal(isWithinQuietHours(6 * 60 + 59, '22:00', '07:00', true), true);
  assert.equal(isWithinQuietHours(7 * 60, '22:00', '07:00', true), false);
  assert.equal(isWithinQuietHours(14 * 60, '22:00', '07:00', true), false);

  // Disabled quiet hours never suppress
  assert.equal(isWithinQuietHours(23 * 60 + 30, '22:00', '07:00', false), false);

  // Daytime window 12:00 -> 14:00
  assert.equal(isWithinQuietHours(12 * 60 + 30, '12:00', '14:00', true), true);
  assert.equal(isWithinQuietHours(14 * 60, '12:00', '14:00', true), false);
});

test('Desktop reminders: timezone parts diverge cleanly across UTC/Tokyo/LA boundaries', () => {
  // 2026-12-08T01:30:00Z -> Dec 7 17:30 in LA (UTC-8), Dec 8 10:30 in Tokyo (UTC+9)
  const utcMs = Date.parse('2026-12-08T01:30:00.000Z');
  const laParts = getTimePartsInZone(utcMs, 'America/Los_Angeles');
  const tokyoParts = getTimePartsInZone(utcMs, 'Asia/Tokyo');

  assert.equal(laParts.ymd, '2026-12-07');
  assert.equal(laParts.hhmm, '17:30');
  assert.equal(tokyoParts.ymd, '2026-12-08');
  assert.equal(tokyoParts.hhmm, '10:30');

  assert.equal(resolveEffectiveTimeZone('Invalid/Zone') !== 'Invalid/Zone', true);
  assert.equal(resolveEffectiveTimeZone('Europe/London'), 'Europe/London');
});

test('Desktop reminders: deduplication and support diagnostics behave safely when Notification API is unavailable', async () => {
  const reg = new Map<string, number>();
  const t0 = 1_700_000_000_000;
  assert.equal(shouldDispatchReminderKey(reg, 'tt:2026-12-08::p1', t0, 60_000), true);
  assert.equal(shouldDispatchReminderKey(reg, 'tt:2026-12-08::p1', t0 + 10_000, 60_000), false);
  assert.equal(shouldDispatchReminderKey(reg, 'tt:2026-12-08::p2', t0 + 10_000, 60_000), true);
  assert.equal(shouldDispatchReminderKey(reg, 'tt:2026-12-08::p1', t0 + 61_000, 60_000), true);

  assert.equal(isEmbeddedIframe(), false);
  const support = getDesktopNotificationSupport();
  assert.equal(support.permission, 'unsupported');
  const dispatchRes = await tryDispatchDesktopNotification({
    id: 'test_1',
    dedupKey: 'test_1',
    title: 'Sample',
    body: 'Body',
    kind: 'timetable_period',
  });
  assert.equal(dispatchRes.status, 'unavailable');
  assert.ok(dispatchRes.reason && dispatchRes.reason.length > 0);

  // Standalone reminder pop-out state remains independent of Clock PiP and falls back safely without DOM
  assert.equal(isClockPipActive(), false);
  setClockPipActive(true);
  assert.equal(isClockPipActive(), true);
  setClockPipActive(false);
  assert.equal(isReminderPopOutOpen(), false);
  const popOutRes = await openOrUpdateReminderPopOut({
    id: 'test_popout',
    kind: 'timetable_period',
    title: 'Sample',
    message: 'Independent reminder pop-out check',
  });
  assert.equal(popOutRes, 'unsupported');
});

test('Clock tools: countdown and stopwatch remain timestamp-accurate across pause, resume & background jumps', () => {
  const t0 = 1_700_000_000_000;
  const cd0 = startCountdownState(
    {
      status: 'idle',
      durationMs: 60_000,
      targetEndMs: null,
      remainingPausedMs: 60_000,
      label: 'Focus',
      completedAtMs: null,
    },
    t0
  );
  assert.equal(getCountdownRemainingMs(cd0, t0 + 15_000), 45_000);

  const cdPaused = pauseCountdownState(cd0, t0 + 20_000);
  assert.equal(cdPaused.status, 'paused');
  assert.equal(getCountdownRemainingMs(cdPaused, t0 + 99_000), 40_000);

  const cdResumed = startCountdownState(cdPaused, t0 + 100_000);
  assert.equal(getCountdownRemainingMs(cdResumed, t0 + 110_000), 30_000);
  assert.equal(getCountdownRemainingMs(cdResumed, t0 + 145_000), 0);

  const cdStopped = stopResetCountdownState(cdResumed);
  assert.equal(cdStopped.status, 'idle');
  assert.equal(getCountdownRemainingMs(cdStopped, t0 + 200_000), 60_000);

  // Stopwatch
  const sw0 = startStopwatchState({ status: 'idle', startedAtMs: null, accumulatedMs: 0, laps: [] }, t0);
  assert.equal(getStopwatchElapsedMs(sw0, t0 + 12_500), 12_500);
  const swLap = lapStopwatchState(sw0, t0 + 12_500);
  assert.deepEqual(swLap.laps, [12_500]);
  const swPaused = pauseStopwatchState(swLap, t0 + 20_000);
  assert.equal(getStopwatchElapsedMs(swPaused, t0 + 80_000), 20_000);
  const swReset = stopResetStopwatchState();
  assert.equal(swReset.accumulatedMs, 0);
  assert.equal(swReset.laps.length, 0);
});

test('Clock tools: pop-out capability falls back honestly when Document PiP is absent', () => {
  const cap = detectPopOutCapability();
  assert.equal(cap.supportedAlwaysOnTop, false);
  assert.equal(cap.preferredMode, 'in_app_docked');
});

test('Bad Habits: defaults to Avoided, logs Did it deliberately, supports Undo, preserves past days & zero XP impact', () => {
  const created = new Date('2026-12-05T09:00:00.000Z');
  let state = addBadHabitItem(DEFAULT_BAD_HABITS_STATE, 'Doomscrolling', 'Put phone on charger', created);
  assert.equal(state.enabled, true);
  assert.equal(state.habits.length, 1);
  const hId = state.habits[0].id;

  // Rename / edit note
  state = updateBadHabitItem(state, hId, { name: 'Late scrolling', note: 'Use book after 10pm' });
  assert.equal(state.habits[0].name, 'Late scrolling');

  // Day starts as Avoided automatically
  assert.equal(getBadHabitStatusOnDate(state, hId, '2026-12-06'), 'avoided');
  assert.equal(getBadHabitStatusOnDate(state, hId, '2026-12-07'), 'avoided');

  // Deliberately log occurrence on 2026-12-06
  state = logBadHabitOccurrence(state, hId, '2026-12-06');
  assert.equal(getBadHabitStatusOnDate(state, hId, '2026-12-06'), 'did_it');
  assert.equal(getBadHabitOccurrenceCount(state, hId, '2026-12-06'), 1);

  // Accidental tap undo reverts cleanly back to Avoided
  state = undoBadHabitOccurrence(state, hId, '2026-12-06');
  assert.equal(getBadHabitStatusOnDate(state, hId, '2026-12-06'), 'avoided');
  assert.equal(getBadHabitOccurrenceCount(state, hId, '2026-12-06'), 0);

  // Log genuine occurrence on Dec 6, ensure Dec 7 and Dec 8 stay untouched & Avoided by default
  state = logBadHabitOccurrence(state, hId, '2026-12-06');
  assert.equal(getBadHabitStatusOnDate(state, hId, '2026-12-06'), 'did_it');
  assert.equal(getBadHabitStatusOnDate(state, hId, '2026-12-07'), 'avoided');
  assert.equal(getBadHabitStatusOnDate(state, hId, '2026-12-08'), 'avoided');
  assert.equal(computeAvoidedStreakDays(state, state.habits[0], '2026-12-08'), 2);

  // Sanitization & removal preserve valid schema
  const roundTripped = sanitizeBadHabitsState(JSON.parse(JSON.stringify(state)));
  assert.equal(getBadHabitStatusOnDate(roundTripped, hId, '2026-12-06'), 'did_it');
  const removed = removeBadHabitItem(roundTripped, hId);
  assert.equal(removed.habits.length, 0);

  // Zero XP penalty check: XP settlement depends purely on entries/habits, untouched by bad habits
  const xpRes = computeDayPiggybankEstimate({
    dateYmd: '2026-12-06',
    entries: [],
    habits: [],
    hadTrackedActivityBeforeOrOnDay: true,
    presenceMinutes: 48,
  });
  assert.equal(xpRes.presenceXp, 1);

  // Reminder settings backward-compatible default reader in non-DOM test env
  const remDefaults = readSmartReminderSettings();
  assert.equal(remDefaults.quietHoursStart, '22:00');
  assert.equal(remDefaults.tapSound, 'bubble');
  assert.equal(remDefaults.enabled, true);
  assert.equal(remDefaults.browserNotificationsEnabled, true);
});

test('Today-only clock alarms auto-delete once rung and prune previous-day entries cleanly', () => {
  const alarms = [
    { id: 'yesterday', timeHHMM: '09:00', label: 'Old', enabled: true, targetDateYmd: '2026-12-13' },
    { id: 'legacy_done', timeHHMM: '10:00', label: 'Done', enabled: true, lastTriggeredYmd: '2026-12-14' },
    { id: 'due_now', timeHHMM: '14:30', label: 'Study bell', enabled: true, targetDateYmd: '2026-12-14' },
    { id: 'later_today', timeHHMM: '18:00', label: 'Wrap up', enabled: true, targetDateYmd: '2026-12-14' },
    { id: 'paused_today', timeHHMM: '14:30', label: 'Muted', enabled: false, targetDateYmd: '2026-12-14' },
  ];

  const prunedOnly = pruneTodayOnlyAlarms(alarms, '2026-12-14');
  assert.deepEqual(
    prunedOnly.map((a) => a.id),
    ['due_now', 'later_today', 'paused_today']
  );

  const res = processDueTodayAlarms(alarms, '2026-12-14', '14:30');
  assert.equal(res.changed, true);
  assert.deepEqual(
    res.triggeredAlarms.map((a) => a.id),
    ['due_now']
  );
  // due_now is automatically deleted after triggering; paused_today stays, yesterday/legacy_done gone
  assert.deepEqual(
    res.remainingAlarms.map((a) => a.id),
    ['later_today', 'paused_today']
  );

  // Rolling into tomorrow clears any un-triggered alarms from yesterday cleanly
  const nextDay = processDueTodayAlarms(res.remainingAlarms, '2026-12-15', '08:00');
  assert.equal(nextDay.changed, true);
  assert.equal(nextDay.remainingAlarms.length, 0);
});
