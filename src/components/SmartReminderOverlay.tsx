import { AlarmClock, Bell, BookCheck, Coffee, Layers, Play, Sparkles, X } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  playDeskClick,
  playMotivationNudgeChime,
  playTimetableAlertChime,
} from '../lib/audioAlert';
import { detectPopOutCapability } from '../lib/clockTools';
import {
  closeReminderPopOut,
  getDesktopNotificationSupport,
  getTimePartsInZone,
  isReminderPopOutOpen,
  isWithinQuietHours,
  NotificationRouteTarget,
  openOrUpdateReminderPopOut,
  shouldDispatchReminderKey,
  subscribePopOutReminderAction,
  tryDispatchDesktopNotification,
} from '../lib/desktopNotifications';
import { isElectronRuntime } from '../lib/electronBridge';
import {
  buildSafeGameModeNotification,
  getActiveModeDisplayMeta,
  getSpacedTopicBuckets,
  StudyGameModesState,
} from '../lib/studyGameModes';
import {
  formatDurationCompact,
  getPeriodDurationMinutes,
  getPeriodsForDate,
  getTodayOccurrenceKey,
  mapTimetableCategoryToEntryType,
  parseHHMMToMinutes,
  SmartReminderSettings,
  TimetablePeriod,
} from '../lib/timetableAndWorkspace';
import { ActiveSession, EntryType } from '../types/tracker';

interface FocusContextMemory {
  type: EntryType;
  topic: string;
  habitId?: string;
  lastMinutes: number;
}

export interface ActiveReminderAlert {
  id: string;
  kind:
    | 'study_motivation'
    | 'break_return'
    | 'timetable_period'
    | 'idle_desk'
    | 'game_interval'
    | 'spaced_review'
    | 'hansei_reflection';
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  periodId?: string;
  dedupKey?: string;
  routeTarget?: NotificationRouteTarget;
}

export type ReminderPreviewKind = 'study_motivation' | 'break_return' | 'timetable_period';

interface SmartReminderOverlayProps {
  activeSession: ActiveSession | null;
  activeSeconds: number;
  isDeskLoggedIn: boolean;
  isDeskTimerPaused: boolean;
  deskTrackerEnabled: boolean;
  periods: TimetablePeriod[];
  completedOccurrenceKeys?: string[];
  settings: SmartReminderSettings;
  studyGameState?: StudyGameModesState;
  onUpdateSettings?: (next: SmartReminderSettings) => void;
  onOpenReminderSettings?: () => void;
  onResumeFocusFromBreak: (ctx: { type: EntryType; topic: string; habitId?: string }) => void;
  onNavigateTarget?: (target: NotificationRouteTarget) => void;
  previewSignal?: { nonce: number; kind: ReminderPreviewKind } | null;
}

const STUDY_MOTIVATION_LINES = [
  'Stay locked in — deep uninterrupted blocks compound faster than scattered hours.',
  'Great rhythm. Keep distractions away and finish this block cleanly.',
  'Consistency builds mastery. One more strong push, or bank a planned breather next.',
  'You are building real momentum right now. Keep protecting this focus window.',
];

export const SmartReminderOverlay: React.FC<SmartReminderOverlayProps> = ({
  activeSession,
  activeSeconds,
  isDeskLoggedIn,
  isDeskTimerPaused,
  deskTrackerEnabled,
  periods,
  completedOccurrenceKeys = [],
  settings,
  studyGameState,
  onUpdateSettings,
  onOpenReminderSettings,
  onResumeFocusFromBreak,
  onNavigateTarget,
  previewSignal,
}) => {
  const [alerts, setAlerts] = useState<ActiveReminderAlert[]>([]);
  const [desktopNote, setDesktopNote] = useState<string | null>(null);

  const lastFocusRef = useRef<FocusContextMemory>({
    type: 'study',
    topic: 'Deep Work',
    lastMinutes: 0,
  });

  const lastStudyCheckpointRef = useRef<number>(0);
  const lastBreakCheckpointRef = useRef<number>(0);
  const idleSinceMsRef = useRef<number | null>(null);
  const lastIdleNudgeAtRef = useRef<number>(0);
  const firedTimetableKeysRef = useRef<Set<string>>(new Set());
  const firedGameIntervalKeysRef = useRef<Set<string>>(new Set());
  const lastSpacedReminderDateRef = useRef<string>('');
  const lastHanseiReminderDateRef = useRef<string>('');
  const snoozedUntilRef = useRef<Record<string, number>>({});
  const dedupRegistryRef = useRef<Map<string, number>>(new Map());
  const alertsRef = useRef<ActiveReminderAlert[]>(alerts);
  alertsRef.current = alerts;

  // Sync an already-open standalone reminder pop-out if the alert queue updates, or close when empty/disabled
  useEffect(() => {
    const top = alerts[0];
    if (!top || !settings.browserNotificationsEnabled) {
      closeReminderPopOut();
      return;
    }
    if (isReminderPopOutOpen()) {
      void openOrUpdateReminderPopOut({
        id: top.id,
        kind: top.kind,
        title: top.title,
        message: top.message,
        actionLabel: top.actionLabel,
        routeTarget: getDefaultRouteTarget(top),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alerts, settings.browserNotificationsEnabled]);

  // Listen for actions clicked inside the standalone Notification-Only floating window
  useEffect(() => {
    return subscribePopOutReminderAction(({ id, action, routeTarget }) => {
      const target = alertsRef.current.find((a) => a.id === id);
      if (!target) {
        if (action === 'open' && routeTarget) {
          onNavigateTarget?.(routeTarget);
        }
        return;
      }
      if (action === 'dismiss') {
        setAlerts((prev) => prev.filter((a) => a.id !== id));
      } else if (action === 'snooze_5m') {
        snoozedUntilRef.current[target.kind] = Date.now() + 5 * 60000;
        setAlerts((prev) => prev.filter((a) => a.id !== id));
      } else if (action === 'open') {
        if (target.onAction) {
          target.onAction();
        } else {
          onNavigateTarget?.(getDefaultRouteTarget(target));
        }
        setAlerts((prev) => prev.filter((a) => a.id !== id));
      }
    });
  }, [onNavigateTarget]);

  // Listen to Service Worker Snooze/Dismiss/Click messages if controlling SW is active
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || data.type !== 'PTT_NOTIF_ACTION') return;
      if (data.action === 'snooze_5m' && data.kind) {
        snoozedUntilRef.current[String(data.kind)] = Date.now() + 5 * 60000;
        if (data.id) {
          setAlerts((prev) => prev.filter((a) => a.id !== data.id));
        }
      } else if (data.action === 'dismiss' && data.id) {
        setAlerts((prev) => prev.filter((a) => a.id !== data.id));
      } else if (data.routeTarget) {
        onNavigateTarget?.(data.routeTarget as NotificationRouteTarget);
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, [onNavigateTarget]);

  // Track active non-break work context continuously
  useEffect(() => {
    if (!activeSession) {
      lastStudyCheckpointRef.current = 0;
      lastBreakCheckpointRef.current = 0;
      return;
    }

    if (
      activeSession.type === 'study' ||
      activeSession.type === 'content' ||
      activeSession.type === 'habit' ||
      activeSession.type === 'music'
    ) {
      lastFocusRef.current = {
        type: activeSession.type,
        topic: activeSession.topic || 'Deep Work',
        ...(activeSession.habitId ? { habitId: activeSession.habitId } : {}),
        lastMinutes: Math.floor(activeSeconds / 60),
      };
      lastBreakCheckpointRef.current = 0;
    } else if (activeSession.type === 'break') {
      lastStudyCheckpointRef.current = 0;
    }
  }, [activeSession, activeSeconds]);

  const getDefaultRouteTarget = (alert: ActiveReminderAlert): NotificationRouteTarget => {
    if (alert.routeTarget) return alert.routeTarget;
    if (alert.kind === 'timetable_period') return { tab: 'timetable' };
    if (alert.kind === 'break_return') return { tab: 'desk', sectionId: 'section-break' };
    return { tab: 'desk', sectionId: 'section-focus' };
  };

  const pushAlert = (
    alert: ActiveReminderAlert,
    chimeKind: 'motivation' | 'timetable',
    options?: { bypassQuietHours?: boolean; cooldownMs?: number }
  ) => {
    const nowMs = Date.now();
    const parts = getTimePartsInZone(nowMs, settings.timeZone);
    const inQuietHours =
      !options?.bypassQuietHours &&
      isWithinQuietHours(
        parts.minutesOfDay,
        settings.quietHoursStart,
        settings.quietHoursEnd,
        settings.quietHoursEnabled
      );

    if (inQuietHours) return;

    const dedupKey = alert.dedupKey || alert.id;
    const cooldownMs = options?.cooldownMs ?? 55_000;
    if (!shouldDispatchReminderKey(dedupRegistryRef.current, dedupKey, nowMs, cooldownMs)) {
      return;
    }

    if (settings.soundEnabled) {
      if (chimeKind === 'timetable') playTimetableAlertChime();
      else playMotivationNudgeChime();
    }

    const routeTarget = getDefaultRouteTarget(alert);
    setDesktopNote(null);

    // Independently attempt OS native desktop notification + standalone pop-out ONLY when enabled
    if (settings.browserNotificationsEnabled) {
      void tryDispatchDesktopNotification({
        id: alert.id,
        dedupKey,
        title: alert.title,
        body: alert.message,
        kind: alert.kind,
        periodId: alert.periodId,
        routeTarget,
        renotify: true,
        onNavigate: onNavigateTarget,
      }).then((res) => {
        if (res.status === 'unavailable' && res.reason) {
          setDesktopNote(res.reason);
        }
      });

      if (!isElectronRuntime()) {
        void openOrUpdateReminderPopOut({
          id: alert.id,
          kind: alert.kind,
          title: alert.title,
          message: alert.message,
          actionLabel: alert.actionLabel,
          routeTarget,
        });
      }
    }

    // Always keep in-app alert as visible fallback / interactive companion
    setAlerts((prev) => {
      const filtered = prev.filter((a) => a.id !== alert.id);
      return [{ ...alert, routeTarget }, ...filtered].slice(0, 2);
    });
  };

  // Manual preview trigger from Settings > Reminders
  useEffect(() => {
    if (!previewSignal) return;
    if (previewSignal.kind === 'study_motivation') {
      pushAlert(
        {
          id: `preview_study_${previewSignal.nonce}`,
          dedupKey: `preview_study_${previewSignal.nonce}`,
          kind: 'study_motivation',
          title: `Focus Check-In · ${settings.studyMotivationMinutes || 45}m`,
          message: `Focused on ${lastFocusRef.current.topic}. ${STUDY_MOTIVATION_LINES[0]}`,
          routeTarget: { tab: 'desk', sectionId: 'section-focus' },
        },
        'motivation',
        { bypassQuietHours: true, cooldownMs: 1000 }
      );
    } else if (previewSignal.kind === 'break_return') {
      const ctx = lastFocusRef.current;
      pushAlert(
        {
          id: `preview_break_${previewSignal.nonce}`,
          dedupKey: `preview_break_${previewSignal.nonce}`,
          kind: 'break_return',
          title: `Break at ${settings.breakReturnMinutes || 15}m · Resume`,
          message: `Ready to return to ${ctx.topic}?`,
          actionLabel: `Back to ${ctx.topic}`,
          onAction: () => onResumeFocusFromBreak(ctx),
          routeTarget: { tab: 'desk', sectionId: 'section-break' },
        },
        'motivation',
        { bypassQuietHours: true, cooldownMs: 1000 }
      );
    } else {
      const parts = getTimePartsInZone(Date.now(), settings.timeZone);
      const todayList = getPeriodsForDate(periods, parts.ymd);
      const samplePeriod = todayList[0];
      pushAlert(
        {
          id: `preview_timetable_${previewSignal.nonce}`,
          dedupKey: `preview_timetable_${previewSignal.nonce}`,
          kind: 'timetable_period',
          ...(samplePeriod ? { periodId: samplePeriod.id } : {}),
          title: samplePeriod
            ? `${samplePeriod.title} · Starts in 5m`
            : 'Timetable Block · Starts in 5m',
          message: samplePeriod
            ? samplePeriod.note || `${samplePeriod.startTime} – ${samplePeriod.endTime}`
            : 'Sample timetable reminder. Your scheduled block starts soon.',
          routeTarget: { tab: 'timetable' },
        },
        'timetable',
        { bypassQuietHours: true, cooldownMs: 1000 }
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewSignal]);

  // 1. Session Context Reminders (Study Motivation & Break Return-to-Work)
  useEffect(() => {
    if (!settings.enabled || !activeSession || activeSession.isPaused) return;
    const elapsedMins = Math.floor(activeSeconds / 60);
    if (elapsedMins <= 0) return;

    const nowMs = Date.now();

    if (
      (activeSession.type === 'study' ||
        activeSession.type === 'content' ||
        activeSession.type === 'habit' ||
        activeSession.type === 'music') &&
      settings.studyMotivationMinutes > 0
    ) {
      const interval = settings.studyMotivationMinutes;
      const checkpoint = Math.floor(elapsedMins / interval) * interval;
      const snoozeUntil = snoozedUntilRef.current.study_motivation || 0;
      if (
        checkpoint >= interval &&
        checkpoint > lastStudyCheckpointRef.current &&
        nowMs >= snoozeUntil
      ) {
        lastStudyCheckpointRef.current = checkpoint;
        const topic = activeSession.topic || 'Focus Session';
        const line =
          STUDY_MOTIVATION_LINES[
            Math.floor(checkpoint / interval) % STUDY_MOTIVATION_LINES.length
          ];
        pushAlert(
          {
            id: 'ctx_study_motivation',
            dedupKey: `study:${activeSession.startTime}:${checkpoint}`,
            kind: 'study_motivation',
            title: `${formatDurationCompact(checkpoint)} on ${topic}`,
            message: line,
            routeTarget: { tab: 'desk', sectionId: 'section-focus' },
          },
          'motivation'
        );
      }
    }

    if (activeSession.type === 'break' && settings.breakReturnMinutes > 0) {
      const interval = settings.breakReturnMinutes;
      const checkpoint = Math.floor(elapsedMins / interval) * interval;
      const snoozeUntil = snoozedUntilRef.current.break_return || 0;
      if (
        checkpoint >= interval &&
        checkpoint > lastBreakCheckpointRef.current &&
        nowMs >= snoozeUntil
      ) {
        lastBreakCheckpointRef.current = checkpoint;
        const prevCtx = lastFocusRef.current;
        pushAlert(
          {
            id: 'ctx_break_return',
            dedupKey: `break:${activeSession.startTime}:${checkpoint}`,
            kind: 'break_return',
            title: `Break is at ${formatDurationCompact(checkpoint)}`,
            message: `Ready to return to "${prevCtx.topic}"?`,
            actionLabel: `Resume ${prevCtx.topic}`,
            onAction: () => onResumeFocusFromBreak(prevCtx),
            routeTarget: { tab: 'desk', sectionId: 'section-break' },
          },
          'motivation'
        );
      }
    }

    // 1b. Planned Game Mode Interval Complete (Focus or Break)
    const plannedSecs =
      activeSession.plannedDurationSeconds && activeSession.plannedDurationSeconds > 0
        ? activeSession.plannedDurationSeconds
        : activeSession.plannedDurationMinutes && activeSession.plannedDurationMinutes > 0
        ? activeSession.plannedDurationMinutes * 60
        : 0;
    if (plannedSecs > 0) {
      const intervalKey = `${activeSession.startTime}:${plannedSecs}`;
      const snoozeUntil = snoozedUntilRef.current.game_interval || 0;
      if (
        activeSeconds >= plannedSecs &&
        !firedGameIntervalKeysRef.current.has(intervalKey) &&
        nowMs >= snoozeUntil
      ) {
        firedGameIntervalKeysRef.current.add(intervalKey);
        const modeTitle = studyGameState
          ? getActiveModeDisplayMeta(studyGameState).shortLabel
          : 'Focus Mode';
        const isBreak = activeSession.type === 'break';
        const copy = buildSafeGameModeNotification({
          kind: isBreak ? 'break_complete' : 'focus_complete',
          modeTitle,
          topic: activeSession.topic,
          plannedMinutes:
            activeSession.plannedDurationMinutes || Math.max(1, Math.round(plannedSecs / 60)),
        });
        const prevCtx = lastFocusRef.current;
        pushAlert(
          {
            id: `game_interval_${activeSession.startTime}`,
            dedupKey: `game_int:${intervalKey}`,
            kind: 'game_interval',
            title: copy.title,
            message: copy.body,
            ...(isBreak
              ? {
                  actionLabel: `Resume ${prevCtx.topic}`,
                  onAction: () => onResumeFocusFromBreak(prevCtx),
                }
              : {}),
            routeTarget: {
              tab: 'desk',
              sectionId: isBreak ? 'section-break' : 'section-focus',
            },
          },
          'timetable'
        );
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSeconds, activeSession, settings, studyGameState]);

  const currentZoneParts = getTimePartsInZone(Date.now(), settings.timeZone);
  const todaysPeriods = useMemo(
    () => getPeriodsForDate(periods, currentZoneParts.ymd),
    [periods, currentZoneParts.ymd]
  );

  // 2. Built-In Timetable Alerts + 3. Idle Desk Nudge (timezone & quiet-hours aware)
  useEffect(() => {
    const checkTick = () => {
      if (!settings.enabled) {
        idleSinceMsRef.current = null;
        return;
      }

      const nowMs = Date.now();
      const zoneNow = getTimePartsInZone(nowMs, settings.timeZone);
      const ymd = zoneNow.ymd;
      const nowMins = zoneNow.minutesOfDay;
      const nowTotalSecs = zoneNow.minutesOfDay * 60 + zoneNow.seconds;

      const todayPrefix = `${ymd}::`;
      for (const existingKey of Array.from(firedTimetableKeysRef.current)) {
        if (!existingKey.startsWith(todayPrefix)) {
          firedTimetableKeysRef.current.delete(existingKey);
        }
      }

      const quietActive = isWithinQuietHours(
        nowMins,
        settings.quietHoursStart,
        settings.quietHoursEnd,
        settings.quietHoursEnabled
      );
      if (quietActive) return;

      if (settings.timetableAlertsEnabled) {
        const activeList = getPeriodsForDate(periods, ymd);
        const completedSet = new Set(completedOccurrenceKeys);

        for (const period of activeList) {
          if (period.reminderMinutesBefore === null) continue;
          const occKey = getTodayOccurrenceKey(ymd, period.id);
          if (completedSet.has(occKey)) continue;

          const periodEntryType = mapTimetableCategoryToEntryType(period.category);
          const sameTypeRunning =
            !!activeSession &&
            (activeSession.type === periodEntryType ||
              (periodEntryType === 'habit' && activeSession.type === 'music'));
          if (sameTypeRunning) continue;

          const startMins = parseHHMMToMinutes(period.startTime);
          const triggerMins = startMins - period.reminderMinutesBefore;
          const triggerSecs = triggerMins * 60;
          const deadlineSecs = startMins * 60 + 60;
          const fireKey = `${ymd}::${period.id}`;
          const snoozeUntil = snoozedUntilRef.current.timetable_period || 0;

          if (
            nowTotalSecs >= triggerSecs &&
            nowTotalSecs <= deadlineSecs &&
            nowMs >= snoozeUntil &&
            !firedTimetableKeysRef.current.has(fireKey)
          ) {
            firedTimetableKeysRef.current.add(fireKey);
            const dur = getPeriodDurationMinutes(period);
            const minsUntilStart = startMins - nowMins;
            const timingLabel =
              minsUntilStart <= 0 || period.reminderMinutesBefore === 0
                ? 'Starts now'
                : `Starts in ${minsUntilStart}m`;

            pushAlert(
              {
                id: `tt_alert_${period.id}`,
                dedupKey: `tt:${fireKey}`,
                kind: 'timetable_period',
                periodId: period.id,
                title: `${period.title} · ${timingLabel}`,
                message:
                  period.note ||
                  `${period.startTime} – ${period.endTime} (${formatDurationCompact(dur)})`,
                routeTarget: { tab: 'timetable' },
              },
              'timetable',
              { cooldownMs: 120_000 }
            );
          }
        }
      }

      if (
        settings.idleDeskNudgeMinutes > 0 &&
        deskTrackerEnabled &&
        isDeskLoggedIn &&
        !isDeskTimerPaused &&
        !activeSession
      ) {
        if (idleSinceMsRef.current === null) {
          idleSinceMsRef.current = nowMs;
        }
        const idleMins = Math.floor((nowMs - idleSinceMsRef.current) / 60000);
        const snoozeUntil = snoozedUntilRef.current.idle_desk || 0;
        const minsSinceLastNudge = Math.floor((nowMs - lastIdleNudgeAtRef.current) / 60000);

        if (
          idleMins >= settings.idleDeskNudgeMinutes &&
          minsSinceLastNudge >= settings.idleDeskNudgeMinutes &&
          nowMs >= snoozeUntil
        ) {
          lastIdleNudgeAtRef.current = nowMs;
          const upcoming = todaysPeriods.find((p) => parseHHMMToMinutes(p.startTime) >= nowMins);
          pushAlert(
            {
              id: 'ctx_idle_desk',
              dedupKey: `idle:${ymd}:${Math.floor(nowMs / 60000)}`,
              kind: 'idle_desk',
              title: `Desk Open · ${idleMins}m Idle`,
              message: upcoming
                ? `Next up: ${upcoming.title} at ${upcoming.startTime}.`
                : 'Start a Focus block or Break to track your time.',
              routeTarget: { tab: 'desk', sectionId: 'section-focus' },
            },
            'motivation'
          );
        }
      } else {
        idleSinceMsRef.current = null;
      }

      // 4. Spaced Repetition due-today reminder (once per calendar day unless snoozed)
      if (studyGameState?.activeMode === 'spaced_repetition') {
        const { dueToday } = getSpacedTopicBuckets(studyGameState.spacedRepetition.topics, ymd);
        const snoozeUntil = snoozedUntilRef.current.spaced_review || 0;
        if (
          dueToday.length > 0 &&
          lastSpacedReminderDateRef.current !== ymd &&
          nowMs >= snoozeUntil
        ) {
          lastSpacedReminderDateRef.current = ymd;
          const copy = buildSafeGameModeNotification({
            kind: 'spaced_due',
            modeTitle: 'Spaced Repetition',
            dueCount: dueToday.length,
          });
          pushAlert(
            {
              id: `sr_due_${ymd}`,
              dedupKey: `sr_due:${ymd}`,
              kind: 'spaced_review',
              title: copy.title,
              message: copy.body,
              routeTarget: { tab: 'desk', sectionId: 'section-focus' },
            },
            'timetable',
            { cooldownMs: 120_000 }
          );
        }
      }

      // 5. Optional Hansei end-of-day generic prompt (strictly private, never exposes notes)
      if (
        studyGameState?.activeMode === 'hansei' &&
        studyGameState.hansei.promptEndOfDay &&
        nowMins >= 19 * 60 &&
        !activeSession
      ) {
        const hasTodayEntry = studyGameState.hansei.entries.some((e) => e.date === ymd);
        const snoozeUntil = snoozedUntilRef.current.hansei_reflection || 0;
        if (!hasTodayEntry && lastHanseiReminderDateRef.current !== ymd && nowMs >= snoozeUntil) {
          lastHanseiReminderDateRef.current = ymd;
          const copy = buildSafeGameModeNotification({
            kind: 'hansei_prompt',
            modeTitle: 'Hansei Reflection',
          });
          pushAlert(
            {
              id: `hansei_eod_${ymd}`,
              dedupKey: `hansei_eod:${ymd}`,
              kind: 'hansei_reflection',
              title: copy.title,
              message: copy.body,
              routeTarget: { tab: 'desk', sectionId: 'section-focus' },
            },
            'motivation',
            { cooldownMs: 120_000 }
          );
        }
      }
    };

    checkTick();
    const id = window.setInterval(checkTick, 10000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    periods,
    completedOccurrenceKeys,
    settings,
    deskTrackerEnabled,
    isDeskLoggedIn,
    isDeskTimerPaused,
    activeSession,
    todaysPeriods,
    studyGameState,
  ]);

  const dismissAlert = (id: string) => {
    playDeskClick();
    setAlerts((prev) => prev.filter((a) => a.id !== id));
  };

  const snoozeAlert = (alert: ActiveReminderAlert, mins = 5) => {
    playDeskClick();
    snoozedUntilRef.current[alert.kind] = Date.now() + mins * 60000;
    setAlerts((prev) => prev.filter((a) => a.id !== alert.id));
  };

  const handleQuickEnableDesktop = async (alert: ActiveReminderAlert) => {
    playDeskClick();
    if (isElectronRuntime()) {
      onUpdateSettings?.({
        ...settings,
        enabled: true,
        browserNotificationsEnabled: true,
        browserNotificationsUserChoice: 'on',
      });
      setDesktopNote(null);
      const res = await tryDispatchDesktopNotification({
        id: `${alert.id}_now`,
        dedupKey: `${alert.dedupKey || alert.id}_now_${Date.now()}`,
        title: alert.title,
        body: alert.message,
        kind: alert.kind,
        periodId: alert.periodId,
        routeTarget: getDefaultRouteTarget(alert),
        onNavigate: onNavigateTarget,
      });
      if (res.status === 'unavailable' && res.reason) {
        setDesktopNote(res.reason);
      }
      return;
    }
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setDesktopNote(getDesktopNotificationSupport().setupHelp);
      return;
    }
    try {
      let perm = Notification.permission;
      if (perm === 'default') {
        perm = await Notification.requestPermission();
      }
      if (perm === 'granted') {
        onUpdateSettings?.({
          ...settings,
          enabled: true,
          browserNotificationsEnabled: true,
          browserNotificationsUserChoice: 'on',
        });
        setDesktopNote(null);
        const res = await tryDispatchDesktopNotification({
          id: `${alert.id}_now`,
          dedupKey: `${alert.dedupKey || alert.id}_now_${Date.now()}`,
          title: alert.title,
          body: alert.message,
          kind: alert.kind,
          periodId: alert.periodId,
          routeTarget: getDefaultRouteTarget(alert),
          onNavigate: onNavigateTarget,
        });
        if (res.status === 'unavailable' && res.reason) {
          setDesktopNote(res.reason);
        }
      } else {
        setDesktopNote(getDesktopNotificationSupport().setupHelp);
      }
    } catch {
      setDesktopNote(getDesktopNotificationSupport().setupHelp);
    }
  };

  if (alerts.length === 0) return null;

  const notifSupport = getDesktopNotificationSupport();
  const needsDesktopSetup =
    !settings.browserNotificationsEnabled || notifSupport.permission !== 'granted';

  return (
    <div
      className="fixed bottom-16 right-4 z-[65] w-[calc(100vw-32px)] max-w-sm space-y-2.5 pointer-events-none"
      aria-live="polite"
    >
      {alerts.map((alert) => {
        const isBreakReturn = alert.kind === 'break_return';
        const isTimetable = alert.kind === 'timetable_period';
        const isSpaced = alert.kind === 'spaced_review';
        const isHansei = alert.kind === 'hansei_reflection';
        const borderAccent = isBreakReturn
          ? 'border-amber-400/65'
          : isTimetable
          ? 'border-cyan-400/65'
          : isSpaced
          ? 'border-teal-400/65'
          : isHansei
          ? 'border-indigo-400/65'
          : 'border-emerald-400/65';
        const Icon = isBreakReturn
          ? Coffee
          : isTimetable
          ? Bell
          : isSpaced
          ? Layers
          : isHansei
          ? BookCheck
          : Sparkles;
        const iconColor = isBreakReturn
          ? 'text-amber-300'
          : isTimetable
          ? 'text-cyan-300'
          : isSpaced
          ? 'text-teal-300'
          : isHansei
          ? 'text-indigo-300'
          : 'text-emerald-300';

        return (
          <div
            key={alert.id}
            className={`pointer-events-auto rounded-2xl bg-[var(--surface-panel)]/95 backdrop-blur-xl border ${borderAccent} p-4 shadow-2xl shadow-black/80 space-y-3 animate-in fade-in slide-in-from-bottom-3 duration-200`}
          >
            <div className="flex items-start justify-between gap-2.5">
              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  onNavigateTarget?.(getDefaultRouteTarget(alert));
                }}
                className="flex items-start gap-2.5 min-w-0 text-left cursor-pointer group"
              >
                <div className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 shrink-0 mt-0.5">
                  <Icon className={`w-4 h-4 ${iconColor}`} />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <div className="text-xs font-bold text-white leading-snug group-hover:underline">
                    {alert.title}
                  </div>
                  <p className="text-[11px] text-zinc-300 leading-relaxed">
                    {alert.message}
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => dismissAlert(alert.id)}
                className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer shrink-0"
                aria-label="Dismiss reminder"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {(needsDesktopSetup || desktopNote) && (
              <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/75 px-2.5 py-2 space-y-1.5">
                {desktopNote && (
                  <p className="text-[10.5px] font-sans text-zinc-400 leading-snug">
                    {desktopNote}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2.5">
                  {notifSupport.supported && notifSupport.permission !== 'denied' && onUpdateSettings && (
                    <button
                      type="button"
                      onClick={() => void handleQuickEnableDesktop(alert)}
                      className="text-[10.5px] font-semibold text-emerald-300 hover:text-emerald-200 underline cursor-pointer"
                    >
                      Turn on OS alerts
                    </button>
                  )}
                  {!isElectronRuntime() &&
                    settings.browserNotificationsEnabled &&
                    detectPopOutCapability().supportedAlwaysOnTop && (
                    <button
                      type="button"
                      onClick={() => {
                        playDeskClick();
                        void openOrUpdateReminderPopOut({
                          id: alert.id,
                          kind: alert.kind,
                          title: alert.title,
                          message: alert.message,
                          actionLabel: alert.actionLabel,
                          routeTarget: getDefaultRouteTarget(alert),
                        });
                      }}
                      className="text-[10.5px] font-semibold text-amber-300 hover:text-amber-200 underline cursor-pointer"
                    >
                      Pop out notification
                    </button>
                  )}
                  {desktopNote && notifSupport.inIframe && typeof window !== 'undefined' && (
                    <a
                      href={window.location.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[10.5px] font-semibold text-cyan-300 hover:text-cyan-200 underline"
                    >
                      Open full window
                    </a>
                  )}
                  {onOpenReminderSettings && (
                    <button
                      type="button"
                      onClick={() => {
                        playDeskClick();
                        onOpenReminderSettings();
                      }}
                      className="text-[10.5px] text-zinc-400 hover:text-white underline cursor-pointer ml-auto"
                    >
                      Settings
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => snoozeAlert(alert, 5)}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900 text-[11px] font-medium text-zinc-300 hover:text-white cursor-pointer"
              >
                <AlarmClock className="w-3 h-3" />
                <span>Snooze 5m</span>
              </button>
              {isTimetable ? (
                <button
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    onNavigateTarget?.(getDefaultRouteTarget(alert));
                    setAlerts((prev) => prev.filter((a) => a.id !== alert.id));
                  }}
                  className="px-3 py-1.5 rounded-lg bg-cyan-400 text-zinc-950 hover:bg-cyan-300 text-[11px] font-bold cursor-pointer"
                >
                  Open Timetable
                </button>
              ) : (
                alert.onAction &&
                alert.actionLabel && (
                  <button
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      alert.onAction?.();
                      setAlerts((prev) => prev.filter((a) => a.id !== alert.id));
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                      isBreakReturn
                        ? 'bg-emerald-400 text-zinc-950 hover:bg-emerald-300'
                        : 'bg-white text-black hover:bg-zinc-200'
                    }`}
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>{alert.actionLabel}</span>
                  </button>
                )
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
