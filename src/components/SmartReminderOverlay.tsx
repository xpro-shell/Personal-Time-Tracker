import { AlarmClock, Bell, Coffee, Play, Sparkles, X } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  playDeskClick,
  playMotivationNudgeChime,
  playTimetableAlertChime,
} from '../lib/audioAlert';
import { formatLocalYMD } from '../lib/sessionRollover';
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
  kind: 'study_motivation' | 'break_return' | 'timetable_period' | 'idle_desk';
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  periodId?: string;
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
  onResumeFocusFromBreak: (ctx: { type: EntryType; topic: string; habitId?: string }) => void;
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
  onResumeFocusFromBreak,
  previewSignal,
}) => {
  const [alerts, setAlerts] = useState<ActiveReminderAlert[]>([]);

  // Remembers what focus/habit work the user was doing BEFORE they switched to Break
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
  const snoozedUntilRef = useRef<Record<string, number>>({});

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

  const sendBrowserNotification = (title: string, body: string) => {
    if (
      !settings.browserNotificationsEnabled ||
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      Notification.permission !== 'granted'
    ) {
      return;
    }
    try {
      if ('serviceWorker' in navigator && navigator.serviceWorker) {
        navigator.serviceWorker
          .getRegistration()
          .then((reg) => {
            if (reg && typeof reg.showNotification === 'function') {
              return reg.showNotification(title, { body });
            }
            new Notification(title, { body });
          })
          .catch(() => {
            try {
              new Notification(title, { body });
            } catch {
              // ignore desktop notification failure
            }
          });
      } else {
        new Notification(title, { body });
      }
    } catch {
      // ignore desktop notification failure
    }
  };

  const pushAlert = (alert: ActiveReminderAlert, chimeKind: 'motivation' | 'timetable') => {
    if (settings.soundEnabled) {
      if (chimeKind === 'timetable') playTimetableAlertChime();
      else playMotivationNudgeChime();
    }
    sendBrowserNotification(alert.title, alert.message);
    setAlerts((prev) => {
      const filtered = prev.filter((a) => a.id !== alert.id);
      return [alert, ...filtered].slice(0, 2);
    });
  };

  // Manual preview trigger from Settings > Reminders
  useEffect(() => {
    if (!previewSignal) return;
    if (previewSignal.kind === 'study_motivation') {
      pushAlert(
        {
          id: `preview_study_${previewSignal.nonce}`,
          kind: 'study_motivation',
          title: `Focus Check-In · ${settings.studyMotivationMinutes || 45}m Milestone`,
          message: `You're locked into ${lastFocusRef.current.topic}. ${STUDY_MOTIVATION_LINES[0]}`,
        },
        'motivation'
      );
    } else if (previewSignal.kind === 'break_return') {
      const ctx = lastFocusRef.current;
      pushAlert(
        {
          id: `preview_break_${previewSignal.nonce}`,
          kind: 'break_return',
          title: `Break at ${settings.breakReturnMinutes || 15}m · Time to Resume`,
          message: `Ready to return to ${ctx.topic}? Pick right back up where you left off.`,
          actionLabel: `Back to ${ctx.topic}`,
          onAction: () => onResumeFocusFromBreak(ctx),
        },
        'motivation'
      );
    } else {
      const todayList = getPeriodsForDate(periods, formatLocalYMD(new Date()));
      const samplePeriod = todayList[0];
      pushAlert(
        {
          id: `preview_timetable_${previewSignal.nonce}`,
          kind: 'timetable_period',
          ...(samplePeriod ? { periodId: samplePeriod.id } : {}),
          title: samplePeriod
            ? `${samplePeriod.title} · Starts in 5m`
            : 'Timetable Block · Starts in 5m',
          message: samplePeriod
            ? samplePeriod.note || `${samplePeriod.startTime} – ${samplePeriod.endTime}`
            : 'Sample timetable reminder alert. Your upcoming scheduled period starts soon.',
        },
        'timetable'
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

    // Study / Habit Motivation Check-in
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
            kind: 'study_motivation',
            title: `${formatDurationCompact(checkpoint)} on ${topic}`,
            message: line,
          },
          'motivation'
        );
      }
    }

    // Break Return-to-Work Reminder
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
            kind: 'break_return',
            title: `Break is at ${formatDurationCompact(checkpoint)}`,
            message: `Ready to get back to "${prevCtx.topic}"?`,
            actionLabel: `Resume ${prevCtx.topic}`,
            onAction: () => onResumeFocusFromBreak(prevCtx),
          },
          'motivation'
        );
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSeconds, activeSession, settings]);

  // Todays periods sorted
  const todayYmd = formatLocalYMD(new Date());
  const todaysPeriods = useMemo(
    () => getPeriodsForDate(periods, todayYmd),
    [periods, todayYmd]
  );

  // 2. Built-In Timetable Alerts + 3. Idle Desk Nudge (checked every 10s)
  useEffect(() => {
    const checkTick = () => {
      if (!settings.enabled) {
        idleSinceMsRef.current = null;
        return;
      }

      const now = new Date();
      const nowMs = now.getTime();
      const ymd = formatLocalYMD(now);
      const nowMins = now.getHours() * 60 + now.getMinutes();

      // Clear fired keys from previous days
      const todayPrefix = `${ymd}::`;
      for (const existingKey of Array.from(firedTimetableKeysRef.current)) {
        if (!existingKey.startsWith(todayPrefix)) {
          firedTimetableKeysRef.current.delete(existingKey);
        }
      }

      // Timetable built-in reminders (silenced when master switch is off)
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
          const startHour = Math.floor(startMins / 60);
          const startMin = startMins % 60;
          const startMs = new Date(
            now.getFullYear(),
            now.getMonth(),
            now.getDate(),
            startHour,
            startMin,
            0,
            0
          ).getTime();
          const triggerMs = startMs - period.reminderMinutesBefore * 60000;
          const deadlineMs = startMs + 60000; // never later than 1 minute after period starts
          const fireKey = `${ymd}::${period.id}`;

          if (
            nowMs >= triggerMs &&
            nowMs <= deadlineMs &&
            !firedTimetableKeysRef.current.has(fireKey)
          ) {
            firedTimetableKeysRef.current.add(fireKey);
            const dur = getPeriodDurationMinutes(period);
            const timingLabel =
              nowMs >= startMs
                ? 'Starts now'
                : period.reminderMinutesBefore === 0
                ? 'Starts now'
                : `Starts in ${Math.max(1, Math.ceil((startMs - nowMs) / 60000))}m`;

            pushAlert(
              {
                id: `tt_alert_${period.id}`,
                kind: 'timetable_period',
                periodId: period.id,
                title: `${period.title} · ${timingLabel}`,
                message:
                  period.note ||
                  `${period.startTime} – ${period.endTime} (${formatDurationCompact(dur)})`,
              },
              'timetable'
            );
          }
        }
      }

      // Idle Desk Nudge (only if desk tracker is enabled, logged in, not paused, and no session running)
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
          const upcoming = todaysPeriods.find(
            (p) => parseHHMMToMinutes(p.startTime) >= nowMins
          );
          pushAlert(
            {
              id: 'ctx_idle_desk',
              kind: 'idle_desk',
              title: `Desk Open · ${idleMins}m Without an Active Timer`,
              message: upcoming
                ? `Next up: ${upcoming.title} at ${upcoming.startTime}. Start a Focus block or your next period.`
                : 'Start a Focus session or Break so your time stays accurately tracked.',
            },
            'motivation'
          );
        }
      } else {
        idleSinceMsRef.current = null;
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

  if (alerts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-[65] w-[calc(100vw-32px)] max-w-sm space-y-2.5 pointer-events-none"
      aria-live="polite"
    >
      {alerts.map((alert) => {
        const isBreakReturn = alert.kind === 'break_return';
        const isTimetable = alert.kind === 'timetable_period';
        const borderAccent = isBreakReturn
          ? 'border-amber-400/65'
          : isTimetable
          ? 'border-cyan-400/65'
          : 'border-emerald-400/65';
        const Icon = isBreakReturn ? Coffee : isTimetable ? Bell : Sparkles;
        const iconColor = isBreakReturn
          ? 'text-amber-300'
          : isTimetable
          ? 'text-cyan-300'
          : 'text-emerald-300';

        return (
          <div
            key={alert.id}
            className={`pointer-events-auto rounded-2xl bg-[var(--surface-panel)]/95 backdrop-blur-xl border ${borderAccent} p-4 shadow-2xl shadow-black/80 space-y-3 animate-in fade-in slide-in-from-bottom-3 duration-200`}
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 shrink-0 mt-0.5">
                  <Icon className={`w-4 h-4 ${iconColor}`} />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <div className="text-xs font-bold text-white leading-snug">
                    {alert.title}
                  </div>
                  <p className="text-[11px] text-zinc-300 leading-relaxed">
                    {alert.message}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => dismissAlert(alert.id)}
                className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer shrink-0"
                aria-label="Dismiss reminder"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              {isTimetable ? (
                <>
                  <button
                    type="button"
                    onClick={() => dismissAlert(alert.id)}
                    className="px-3 py-1.5 rounded-lg bg-cyan-400 text-zinc-950 hover:bg-cyan-300 text-[11px] font-bold cursor-pointer"
                  >
                    Got it
                  </button>
                  <button
                    type="button"
                    onClick={() => snoozeAlert(alert, 5)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900 text-[11px] font-medium text-zinc-300 hover:text-white cursor-pointer"
                  >
                    <AlarmClock className="w-3 h-3" />
                    <span>Snooze 5 min</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => snoozeAlert(alert, 5)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900 text-[11px] font-medium text-zinc-300 hover:text-white cursor-pointer"
                  >
                    <AlarmClock className="w-3 h-3" />
                    <span>Snooze 5m</span>
                  </button>
                  {alert.onAction && alert.actionLabel && (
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
                  )}
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
