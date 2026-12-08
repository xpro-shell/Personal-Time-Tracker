import {
  AlarmClock,
  Bell,
  ExternalLink,
  Flag,
  Maximize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Square,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  playDeskClick,
  playEarnedChime,
  playTimetableAlertChime,
} from '../lib/audioAlert';
import {
  ClockAlarmItem,
  ClockToolsState,
  ClockToolTab,
  detectPopOutCapability,
  formatClockMs,
  formatStopwatchMs,
  getCountdownRemainingMs,
  getStopwatchElapsedMs,
  lapStopwatchState,
  pauseCountdownState,
  pauseStopwatchState,
  readClockToolsState,
  startCountdownState,
  startStopwatchState,
  stopResetCountdownState,
  stopResetStopwatchState,
  writeClockToolsState,
} from '../lib/clockTools';
import {
  dispatchDesktopNotification,
  dispatchPopOutReminderAction,
  getTimePartsInZone,
  isWithinQuietHours,
  PopOutReminderPayload,
  subscribeOpenClockPopOut,
  subscribePopOutReminder,
} from '../lib/desktopNotifications';
import { isValidHHMM, SmartReminderSettings } from '../lib/timetableAndWorkspace';
import { StudioThemeId } from '../types/tracker';

interface CornerClockTimerProps {
  studioTheme: StudioThemeId;
  reminderSettings: SmartReminderSettings;
  openRequest?: { nonce: number; tab?: ClockToolTab } | null;
}

interface RingingBanner {
  id: string;
  kind: 'timer' | 'alarm';
  title: string;
  subtitle: string;
  alarmId?: string;
}

interface MiniAnalogClockProps {
  hours: number;
  minutes: number;
  seconds: number;
  accentColor: string;
  secondColor?: string;
  className?: string;
}

const MiniAnalogClockIcon: React.FC<MiniAnalogClockProps> = ({
  hours,
  minutes,
  seconds,
  accentColor,
  secondColor = '#34d399',
  className = 'w-4 h-4',
}) => {
  const hourDeg = ((hours % 12) + minutes / 60) * 30;
  const minuteDeg = (minutes + seconds / 60) * 6;
  const secondDeg = seconds * 6;
  const smoothSecond = seconds > 0;

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`${className} shrink-0`}
    >
      <circle
        cx="12"
        cy="12"
        r="9.5"
        stroke="currentColor"
        strokeOpacity="0.45"
        strokeWidth="1.6"
      />
      <circle cx="12" cy="4.2" r="0.65" fill="currentColor" fillOpacity="0.55" />
      <circle cx="19.8" cy="12" r="0.65" fill="currentColor" fillOpacity="0.55" />
      <circle cx="12" cy="19.8" r="0.65" fill="currentColor" fillOpacity="0.55" />
      <circle cx="4.2" cy="12" r="0.65" fill="currentColor" fillOpacity="0.55" />

      {/* Hour hand */}
      <g
        style={{
          transform: `rotate(${hourDeg}deg)`,
          transformOrigin: '12px 12px',
          transition: 'transform 450ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <line
          x1="12"
          y1="12"
          x2="12"
          y2="7.2"
          stroke={accentColor}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </g>

      {/* Minute hand */}
      <g
        style={{
          transform: `rotate(${minuteDeg}deg)`,
          transformOrigin: '12px 12px',
          transition: 'transform 450ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <line
          x1="12"
          y1="12"
          x2="12"
          y2="5.4"
          stroke={accentColor}
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </g>

      {/* Sweeping second hand */}
      <g
        style={{
          transform: `rotate(${secondDeg}deg)`,
          transformOrigin: '12px 12px',
          transition: smoothSecond
            ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)'
            : 'none',
        }}
      >
        <line
          x1="12"
          y1="13.5"
          x2="12"
          y2="4.6"
          stroke={secondColor}
          strokeWidth="1.05"
          strokeLinecap="round"
        />
      </g>

      <circle cx="12" cy="12" r="1.25" fill={secondColor} />
    </svg>
  );
};

interface GoldenAnalogClockMedallionProps {
  hours: number;
  minutes: number;
  seconds: number;
  isPearl: boolean;
  isOpen: boolean;
  hasRunningCountdown: boolean;
  hasRunningStopwatch: boolean;
  countdownRatio: number;
}

const GoldenAnalogClockMedallion: React.FC<GoldenAnalogClockMedallionProps> = ({
  hours,
  minutes,
  seconds,
  isPearl,
  isOpen,
  hasRunningCountdown,
  hasRunningStopwatch,
  countdownRatio,
}) => {
  const hourDeg = ((hours % 12) + minutes / 60) * 30;
  const minuteDeg = (minutes + seconds / 60) * 6;
  const secondDeg = seconds * 6;
  const smoothSecond = seconds > 0;
  const bezelRadius = 21;
  const bezelCirc = 2 * Math.PI * bezelRadius;
  const bezelOffset = bezelCirc * (1 - countdownRatio);

  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className="w-11 h-11 shrink-0 drop-shadow-[0_4px_14px_rgba(245,158,11,0.32)]"
    >
      <defs>
        <linearGradient id="goldBezelGrad" x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="48%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#92400e" />
        </linearGradient>
        <radialGradient id="goldFaceGrad" cx="50%" cy="38%" r="65%">
          <stop offset="0%" stopColor={isPearl ? '#fffbeb' : '#261e0d'} />
          <stop offset="65%" stopColor={isPearl ? '#fef3c7' : '#141008'} />
          <stop offset="100%" stopColor={isPearl ? '#fde68a' : '#090704'} />
        </radialGradient>
      </defs>

      {/* Subtle outer gold dial plate */}
      <circle
        cx="24"
        cy="24"
        r="19.2"
        fill="url(#goldFaceGrad)"
        stroke="url(#goldBezelGrad)"
        strokeWidth={isOpen ? '2.6' : '2.2'}
      />

      {/* Running timer progress ring or animated stopwatch sweep halo */}
      {hasRunningCountdown && (
        <circle
          cx="24"
          cy="24"
          r={bezelRadius}
          fill="none"
          stroke="#fde047"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray={bezelCirc}
          strokeDashoffset={bezelOffset}
          transform="rotate(-90 24 24)"
          style={{ transition: 'stroke-dashoffset 220ms linear' }}
        />
      )}
      {!hasRunningCountdown && hasRunningStopwatch && (
        <g className="animate-stopwatch-sweep">
          <circle
            cx="24"
            cy="24"
            r={bezelRadius}
            fill="none"
            stroke="#fbbf24"
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray={`${bezelCirc * 0.28} ${bezelCirc * 0.72}`}
          />
        </g>
      )}

      {/* 12 gold hour tick markers */}
      {Array.from({ length: 12 }, (_, idx) => {
        const isCardinal = idx % 3 === 0;
        return (
          <line
            key={idx}
            x1="24"
            y1={isCardinal ? '7.2' : '7.7'}
            x2="24"
            y2={isCardinal ? '10.2' : '9.3'}
            stroke={isPearl ? '#92400e' : '#fcd34d'}
            strokeOpacity={isCardinal ? '0.92' : '0.45'}
            strokeWidth={isCardinal ? '1.5' : '1'}
            strokeLinecap="round"
            transform={`rotate(${idx * 30} 24 24)`}
          />
        );
      })}

      {/* Hour hand */}
      <g
        style={{
          transform: `rotate(${hourDeg}deg)`,
          transformOrigin: '24px 24px',
          transition: 'transform 450ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <line
          x1="24"
          y1="25.8"
          x2="24"
          y2="15.2"
          stroke={isPearl ? '#78350f' : '#fef3c7'}
          strokeWidth="2.3"
          strokeLinecap="round"
        />
      </g>

      {/* Minute hand */}
      <g
        style={{
          transform: `rotate(${minuteDeg}deg)`,
          transformOrigin: '24px 24px',
          transition: 'transform 450ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <line
          x1="24"
          y1="26.2"
          x2="24"
          y2="11.4"
          stroke={isPearl ? '#b45309' : '#fde68a'}
          strokeWidth="1.75"
          strokeLinecap="round"
        />
      </g>

      {/* Smooth sweeping gold second hand */}
      <g
        style={{
          transform: `rotate(${secondDeg}deg)`,
          transformOrigin: '24px 24px',
          transition: smoothSecond
            ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)'
            : 'none',
        }}
      >
        <line
          x1="24"
          y1="27.8"
          x2="24"
          y2="9.8"
          stroke="#f59e0b"
          strokeWidth="1.15"
          strokeLinecap="round"
        />
      </g>

      {/* Jewel center pin */}
      <circle cx="24" cy="24" r="2.1" fill="#fbbf24" />
      <circle cx="24" cy="24" r="0.9" fill={isPearl ? '#78350f' : '#18140c'} />
    </svg>
  );
};

export const CornerClockTimer: React.FC<CornerClockTimerProps> = ({
  studioTheme,
  reminderSettings,
  openRequest,
}) => {
  const [state, setState] = useState<ClockToolsState>(() => readClockToolsState());
  const [isOpen, setIsOpen] = useState(false);
  const [isDocked, setIsDocked] = useState(false);
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const [popOutNotice, setPopOutNotice] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [customMinutes, setCustomMinutes] = useState('15');
  const [newAlarmTime, setNewAlarmTime] = useState('08:00');
  const [newAlarmLabel, setNewAlarmLabel] = useState('');
  const [ringingBanner, setRingingBanner] = useState<RingingBanner | null>(null);
  const [popOutReminder, setPopOutReminder] = useState<PopOutReminderPayload | null>(null);

  const panelRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const stateRef = useRef(state);
  const dedupRef = useRef<Map<string, number>>(new Map());
  const popOutReminderRef = useRef<PopOutReminderPayload | null>(null);
  const ringingBannerRef = useRef<RingingBanner | null>(null);
  const openPopOutRef = useRef<() => void>(() => {});
  stateRef.current = state;
  popOutReminderRef.current = popOutReminder;
  ringingBannerRef.current = ringingBanner;

  useEffect(() => {
    return subscribePopOutReminder((payload) => {
      setPopOutReminder(payload);
    });
  }, []);

  useEffect(() => {
    return subscribeOpenClockPopOut(() => {
      openPopOutRef.current();
    });
  }, []);

  const isPearl = studioTheme === 'pearl';
  const isAmoled = studioTheme === 'amoled';
  const popOutCapability = useMemo(() => detectPopOutCapability(), []);

  // Persist clock/timer state immediately whenever it changes
  useEffect(() => {
    writeClockToolsState(state);
  }, [state]);

  // Support clicking a desktop notification to open Clock Panel on specific tab
  useEffect(() => {
    if (!openRequest) return;
    setIsOpen(true);
    if (openRequest.tab) {
      setState((prev) => ({ ...prev, activeTab: openRequest.tab! }));
    }
  }, [openRequest]);

  // Real-time ticker (fast 200ms while stopwatch running or panel open; 1000ms ambient otherwise)
  const hasRunningTool =
    state.countdown.status === 'running' || state.stopwatch.status === 'running';

  useEffect(() => {
    const intervalMs =
      state.stopwatch.status === 'running' || isOpen || isDocked || pipWindow ? 200 : 1000;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [state.stopwatch.status, isOpen, isDocked, pipWindow]);

  // Refresh immediately when document becomes visible again after backgrounding/minimizing
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setNowMs(Date.now());
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  // Check countdown completion & scheduled alarms against timestamp + user time zone
  useEffect(() => {
    const zoneNow = getTimePartsInZone(nowMs, reminderSettings.timeZone);
    const quietActive = isWithinQuietHours(
      zoneNow.minutesOfDay,
      reminderSettings.quietHoursStart,
      reminderSettings.quietHoursEnd,
      reminderSettings.quietHoursEnabled
    );

    // 1. Countdown completion detection (works even if tab was hidden/reopened later)
    if (
      state.countdown.status === 'running' &&
      state.countdown.targetEndMs !== null &&
      nowMs >= state.countdown.targetEndMs
    ) {
      const finishedLabel = state.countdown.label || 'Countdown Timer';
      setState((prev) => ({
        ...prev,
        countdown: {
          ...prev.countdown,
          status: 'completed',
          targetEndMs: null,
          remainingPausedMs: 0,
          completedAtMs: nowMs,
        },
      }));
      setRingingBanner({
        id: `timer_done_${nowMs}`,
        kind: 'timer',
        title: `${finishedLabel} finished`,
        subtitle: 'Timer reached 00:00.',
      });
      if (reminderSettings.soundEnabled && !quietActive) {
        playEarnedChime();
      }
      if (reminderSettings.browserNotificationsEnabled && !quietActive) {
        void dispatchDesktopNotification(
          {
            id: `clock_timer_${nowMs}`,
            dedupKey: `clock_timer:${state.countdown.targetEndMs}`,
            title: `${finishedLabel} finished`,
            body: 'Your countdown timer reached 00:00.',
            kind: 'clock_timer',
            routeTarget: { tab: 'clock', toolTab: 'timer' },
            onNavigate: () => {
              setIsOpen(true);
              setState((prev) => ({ ...prev, activeTab: 'timer' }));
            },
          },
          dedupRef.current,
          nowMs
        );
      }
    }

    // 2. Alarm matching in configured time zone (triggers once per date)
    if (state.alarms.length > 0) {
      const dueAlarms = state.alarms.filter(
        (a) => a.enabled && a.timeHHMM === zoneNow.hhmm && a.lastTriggeredYmd !== zoneNow.ymd
      );
      if (dueAlarms.length > 0) {
        setState((prev) => ({
          ...prev,
          alarms: prev.alarms.map((a) =>
            dueAlarms.some((d) => d.id === a.id)
              ? { ...a, lastTriggeredYmd: zoneNow.ymd }
              : a
          ),
        }));
        const first = dueAlarms[0];
        setRingingBanner({
          id: `alarm_ring_${first.id}_${zoneNow.ymd}`,
          kind: 'alarm',
          alarmId: first.id,
          title: `Alarm · ${first.timeHHMM}`,
          subtitle: first.label || 'Scheduled alarm',
        });
        if (reminderSettings.soundEnabled) {
          playTimetableAlertChime();
        }
        if (reminderSettings.browserNotificationsEnabled && !quietActive) {
          void dispatchDesktopNotification(
            {
              id: `clock_alarm_${first.id}`,
              dedupKey: `clock_alarm:${zoneNow.ymd}:${first.id}`,
              title: `Alarm · ${first.timeHHMM}`,
              body: first.label || 'Scheduled alarm ringing',
              kind: 'clock_alarm',
              routeTarget: { tab: 'clock', toolTab: 'alarms' },
              onNavigate: () => {
                setIsOpen(true);
                setState((prev) => ({ ...prev, activeTab: 'alarms' }));
              },
            },
            dedupRef.current,
            nowMs
          );
        }
      }
    }
  }, [nowMs, state.countdown, state.alarms, reminderSettings]);

  // Outside click / Escape closes panel (while leaving running timers undisturbed)
  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (launcherRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const countdownRemainingMs = getCountdownRemainingMs(state.countdown, nowMs);
  const stopwatchElapsedMs = getStopwatchElapsedMs(state.stopwatch, nowMs);
  const zoneTime = getTimePartsInZone(nowMs, reminderSettings.timeZone);
  const clockHHMM = zoneTime.hhmm;
  const [clockHourStr, clockMinuteStr] = clockHHMM.split(':');
  const countdownRatio =
    state.countdown.durationMs > 0
      ? Math.max(0, Math.min(1, countdownRemainingMs / state.countdown.durationMs))
      : 0;

  const toggleCountdownPauseResume = () => {
    playDeskClick();
    const t = Date.now();
    setState((prev) => ({
      ...prev,
      countdown:
        prev.countdown.status === 'running'
          ? pauseCountdownState(prev.countdown, t)
          : startCountdownState(prev.countdown, t),
    }));
  };

  const stopCountdown = () => {
    playDeskClick();
    setRingingBanner((b) => (b?.kind === 'timer' ? null : b));
    setState((prev) => ({
      ...prev,
      countdown: stopResetCountdownState(prev.countdown),
    }));
  };

  const toggleStopwatchPauseResume = () => {
    playDeskClick();
    const t = Date.now();
    setState((prev) => ({
      ...prev,
      stopwatch:
        prev.stopwatch.status === 'running'
          ? pauseStopwatchState(prev.stopwatch, t)
          : startStopwatchState(prev.stopwatch, t),
    }));
  };

  const stopStopwatch = () => {
    playDeskClick();
    setState((prev) => ({
      ...prev,
      stopwatch: stopResetStopwatchState(),
    }));
  };

  // Document Picture-in-Picture live sync & controls when popped out
  const syncPipDom = (win: Window) => {
    const doc = win.document;
    const timeEl = doc.getElementById('ptt-pip-clock');
    const modeEl = doc.getElementById('ptt-pip-mode');
    const mainReadoutEl = doc.getElementById('ptt-pip-readout');
    const toggleBtn = doc.getElementById('ptt-pip-toggle') as HTMLButtonElement | null;
    const stopBtn = doc.getElementById('ptt-pip-stop') as HTMLButtonElement | null;
    const remBox = doc.getElementById('ptt-pip-reminder');
    const remTitleEl = doc.getElementById('ptt-pip-rem-title');
    const remBodyEl = doc.getElementById('ptt-pip-rem-body');
    const remActionBtn = doc.getElementById('ptt-pip-rem-action') as HTMLButtonElement | null;
    const remSnoozeBtn = doc.getElementById('ptt-pip-rem-snooze') as HTMLButtonElement | null;

    const curr = stateRef.current;
    const t = Date.now();
    const zNow = getTimePartsInZone(t, reminderSettings.timeZone);
    if (timeEl) timeEl.textContent = `${zNow.hhmm}:${zNow.seconds.toString().padStart(2, '0')}`;

    const useStopwatch =
      curr.activeTab === 'stopwatch' ||
      (curr.stopwatch.status === 'running' && curr.countdown.status !== 'running');

    if (useStopwatch) {
      const swMs = getStopwatchElapsedMs(curr.stopwatch, t);
      if (modeEl) modeEl.textContent = 'Stopwatch';
      if (mainReadoutEl) mainReadoutEl.textContent = formatStopwatchMs(swMs);
      if (toggleBtn) {
        toggleBtn.textContent = curr.stopwatch.status === 'running' ? 'Pause' : 'Resume';
        toggleBtn.disabled = false;
      }
      if (stopBtn) stopBtn.disabled = swMs === 0 && curr.stopwatch.status === 'idle';
    } else {
      const cdMs = getCountdownRemainingMs(curr.countdown, t);
      if (modeEl) modeEl.textContent = curr.countdown.label || 'Timer';
      if (mainReadoutEl) mainReadoutEl.textContent = formatClockMs(cdMs);
      if (toggleBtn) {
        toggleBtn.textContent = curr.countdown.status === 'running' ? 'Pause' : 'Start / Resume';
      }
      if (stopBtn) stopBtn.disabled = curr.countdown.status === 'idle';
    }

    // Sync active reminder or ringing alarm notice into floating pop-out window
    const activeRing = ringingBannerRef.current;
    const activeRem = popOutReminderRef.current;
    if (remBox) {
      if (activeRing) {
        remBox.style.display = 'block';
        if (remTitleEl) remTitleEl.textContent = activeRing.title;
        if (remBodyEl) remBodyEl.textContent = activeRing.subtitle;
        if (remActionBtn) remActionBtn.style.display = 'none';
        if (remSnoozeBtn) {
          remSnoozeBtn.style.display = activeRing.kind === 'alarm' ? 'inline-block' : 'none';
        }
      } else if (activeRem) {
        remBox.style.display = 'block';
        if (remTitleEl) remTitleEl.textContent = activeRem.title;
        if (remBodyEl) remBodyEl.textContent = activeRem.message;
        if (remActionBtn) {
          remActionBtn.textContent = activeRem.actionLabel || 'Open';
          remActionBtn.style.display = 'inline-block';
        }
        if (remSnoozeBtn) remSnoozeBtn.style.display = 'inline-block';
      } else {
        remBox.style.display = 'none';
      }
    }
  };

  useEffect(() => {
    if (!pipWindow || pipWindow.closed) {
      if (pipWindow) setPipWindow(null);
      return;
    }
    syncPipDom(pipWindow);
  });

  const handleOpenPopOut = async () => {
    playDeskClick();
    setPopOutNotice(null);

    if (pipWindow && !pipWindow.closed) {
      pipWindow.close();
      setPipWindow(null);
      return;
    }

    if (popOutCapability.preferredMode !== 'document_pip') {
      setIsDocked((prev) => !prev);
      setPopOutNotice(popOutCapability.reason);
      return;
    }

    try {
      const docPip = (
        window as unknown as {
          documentPictureInPicture: {
            requestWindow: (opts: { width: number; height: number }) => Promise<Window>;
          };
        }
      ).documentPictureInPicture;

      const win = await docPip.requestWindow({ width: 320, height: 240 });
      const doc = win.document;
      doc.title = 'Time Tracker · Floating Timer & Reminders';
      doc.body.innerHTML = `
        <div style="margin:0;padding:12px 14px;font-family:ui-sans-serif,system-ui,sans-serif;background:#090b0f;color:#f4f4f5;min-height:100vh;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
          <div style="display:flex;align-items:center;justify-content:space-between;font-size:11px;color:#a1a1aa;">
            <span id="ptt-pip-mode" style="font-weight:600;color:#34d399;">Timer</span>
            <span id="ptt-pip-clock" style="font-family:ui-monospace,monospace;font-variant-numeric:tabular-nums;">--:--</span>
          </div>
          <div id="ptt-pip-readout" style="font-family:ui-monospace,monospace;font-variant-numeric:tabular-nums;font-size:32px;font-weight:700;letter-spacing:-0.02em;color:#ffffff;">00:00</div>
          <div id="ptt-pip-reminder" style="display:none;padding:9px 10px;border-radius:10px;border:1px solid rgba(52,211,153,0.45);background:rgba(16,185,129,0.1);">
            <div id="ptt-pip-rem-title" style="font-size:11.5px;font-weight:700;color:#6ee7b7;line-height:1.3;"></div>
            <div id="ptt-pip-rem-body" style="font-size:10.5px;color:#d4d4d8;margin-top:2px;line-height:1.35;"></div>
            <div style="display:flex;gap:6px;margin-top:7px;">
              <button id="ptt-pip-rem-action" type="button" style="padding:4px 8px;border-radius:6px;border:none;background:#34d399;color:#09090b;font-weight:700;font-size:10.5px;cursor:pointer;">Open</button>
              <button id="ptt-pip-rem-snooze" type="button" style="padding:4px 8px;border-radius:6px;border:1px solid #3f3f46;background:#18181b;color:#e4e4e7;font-size:10.5px;cursor:pointer;">Snooze 5m</button>
              <button id="ptt-pip-rem-dismiss" type="button" style="padding:4px 8px;border-radius:6px;border:1px solid #3f3f46;background:transparent;color:#a1a1aa;font-size:10.5px;cursor:pointer;margin-left:auto;">Dismiss</button>
            </div>
          </div>
          <div style="display:flex;gap:8px;">
            <button id="ptt-pip-toggle" type="button" style="flex:1;padding:8px 10px;border-radius:8px;border:none;background:#34d399;color:#09090b;font-weight:700;font-size:12px;cursor:pointer;">Pause</button>
            <button id="ptt-pip-stop" type="button" style="padding:8px 12px;border-radius:8px;border:1px solid #27272a;background:#18181b;color:#f4f4f5;font-weight:600;font-size:12px;cursor:pointer;">Stop</button>
          </div>
        </div>
      `;

      const toggleBtn = doc.getElementById('ptt-pip-toggle');
      const stopBtn = doc.getElementById('ptt-pip-stop');
      const remActionBtn = doc.getElementById('ptt-pip-rem-action');
      const remSnoozeBtn = doc.getElementById('ptt-pip-rem-snooze');
      const remDismissBtn = doc.getElementById('ptt-pip-rem-dismiss');

      toggleBtn?.addEventListener('click', () => {
        const curr = stateRef.current;
        const useSw =
          curr.activeTab === 'stopwatch' ||
          (curr.stopwatch.status === 'running' && curr.countdown.status !== 'running');
        if (useSw) toggleStopwatchPauseResume();
        else toggleCountdownPauseResume();
      });

      stopBtn?.addEventListener('click', () => {
        const curr = stateRef.current;
        const useSw =
          curr.activeTab === 'stopwatch' ||
          (curr.stopwatch.status === 'running' && curr.countdown.status !== 'running');
        if (useSw) stopStopwatch();
        else stopCountdown();
      });

      remActionBtn?.addEventListener('click', () => {
        const activeRem = popOutReminderRef.current;
        if (!activeRem) return;
        try {
          window.focus();
        } catch {
          // ignore
        }
        dispatchPopOutReminderAction({ id: activeRem.id, action: 'open' });
      });

      remSnoozeBtn?.addEventListener('click', () => {
        if (ringingBannerRef.current?.kind === 'alarm') {
          snoozeRingingAlarm(5);
          return;
        }
        const activeRem = popOutReminderRef.current;
        if (activeRem) {
          dispatchPopOutReminderAction({ id: activeRem.id, action: 'snooze_5m' });
        }
      });

      remDismissBtn?.addEventListener('click', () => {
        if (ringingBannerRef.current) {
          setRingingBanner(null);
          return;
        }
        const activeRem = popOutReminderRef.current;
        if (activeRem) {
          dispatchPopOutReminderAction({ id: activeRem.id, action: 'dismiss' });
        }
      });

      win.addEventListener('pagehide', () => {
        setPipWindow(null);
      });

      setPipWindow(win);
      setIsOpen(false);
    } catch {
      setIsDocked(true);
      setPopOutNotice(
        'Always-on-top pop-out could not open here (browser or iframe restriction). Switched to docked in-app mini-timer.'
      );
    }
  };

  openPopOutRef.current = () => {
    void handleOpenPopOut();
  };

  const applyPresetMinutes = (mins: number) => {
    playDeskClick();
    const durationMs = Math.max(1, mins) * 60_000;
    setCustomMinutes(String(mins));
    setState((prev) => ({
      ...prev,
      countdown: startCountdownState(
        { ...prev.countdown, durationMs, remainingPausedMs: durationMs },
        Date.now(),
        durationMs
      ),
    }));
  };

  const applyCustomDuration = () => {
    const mins = Math.max(1, Math.min(720, parseInt(customMinutes, 10) || 15));
    applyPresetMinutes(mins);
  };

  const addAlarm = () => {
    if (!isValidHHMM(newAlarmTime)) return;
    playDeskClick();
    const item: ClockAlarmItem = {
      id: `alarm_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      timeHHMM: newAlarmTime,
      label: newAlarmLabel.trim().slice(0, 40) || 'Scheduled Alarm',
      enabled: true,
    };
    setState((prev) => ({
      ...prev,
      alarms: [...prev.alarms, item].sort((a, b) => a.timeHHMM.localeCompare(b.timeHHMM)),
    }));
    setNewAlarmLabel('');
  };

  const snoozeRingingAlarm = (mins = 5) => {
    playDeskClick();
    if (ringingBanner?.kind === 'alarm') {
      const targetMs = Date.now() + mins * 60_000;
      const snoozeParts = getTimePartsInZone(targetMs, reminderSettings.timeZone);
      const snoozeAlarm: ClockAlarmItem = {
        id: `alarm_snooze_${targetMs}`,
        timeHHMM: snoozeParts.hhmm,
        label: `Snoozed · ${ringingBanner.subtitle}`,
        enabled: true,
      };
      setState((prev) => ({
        ...prev,
        alarms: [...prev.alarms, snoozeAlarm],
      }));
    }
    setRingingBanner(null);
  };

  // Closed readout summary
  const activeSummary = useMemo(() => {
    if (state.countdown.status === 'running') {
      return formatClockMs(countdownRemainingMs);
    }
    if (state.stopwatch.status === 'running') {
      return formatStopwatchMs(stopwatchElapsedMs);
    }
    if (state.countdown.status === 'paused') {
      return `${formatClockMs(countdownRemainingMs)} paused`;
    }
    if (state.stopwatch.status === 'paused' && stopwatchElapsedMs > 0) {
      return `${formatStopwatchMs(stopwatchElapsedMs)} paused`;
    }
    return null;
  }, [
    state.countdown.status,
    state.stopwatch.status,
    countdownRemainingMs,
    stopwatchElapsedMs,
  ]);

  const panelSurfaceCls = isPearl
    ? 'bg-[#ffffff]/95 border-[#e6d3dc] text-[#2b1624] shadow-[0_18px_50px_rgba(190,18,60,0.16)]'
    : isAmoled
    ? 'bg-[#030506]/95 border-white/25 text-white shadow-[0_20px_56px_rgba(0,0,0,0.95)]'
    : 'bg-[var(--surface-panel)]/95 border-zinc-800 text-zinc-100 shadow-[0_20px_56px_rgba(0,0,0,0.85)]';

  const mutedTextCls = isPearl ? 'text-[#73485c]' : 'text-zinc-400';
  const subWellCls = isPearl
    ? 'bg-[#fbf7f9] border-[#e6d3dc]'
    : isAmoled
    ? 'bg-black border-white/15'
    : 'bg-zinc-950/80 border-zinc-800/90';
  const accentStrokeHex = isPearl ? '#be123c' : isAmoled ? '#ffffff' : '#34d399';
  const ringRadius = 52;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - countdownRatio);

  return (
    <>
      {/* In-App Floating / Docked Mini-Timer Fallback (when requested or unsupported OS always-on-top) */}
      <AnimatePresence>
        {isDocked && !isOpen && (
          <motion.div
            key="docked-mini-timer"
            initial={{ opacity: 0, y: 12, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            role="region"
            aria-label="Docked mini timer"
            className={`fixed bottom-16 right-4 z-[61] overflow-hidden flex items-center gap-2.5 px-3 py-2 rounded-xl border backdrop-blur-xl ${panelSurfaceCls}`}
          >
            <div className="min-w-0">
              <div className={`text-[10px] font-sans truncate ${mutedTextCls}`}>
                {state.activeTab === 'stopwatch' ||
                (state.stopwatch.status === 'running' && state.countdown.status !== 'running')
                  ? 'Stopwatch'
                  : state.countdown.label || 'Timer'}
              </div>
              <div className="font-mono text-sm font-bold tabular-nums leading-tight">
                {state.activeTab === 'stopwatch' ||
                (state.stopwatch.status === 'running' && state.countdown.status !== 'running')
                  ? formatStopwatchMs(stopwatchElapsedMs)
                  : formatClockMs(countdownRemainingMs)}
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const useSw =
                    state.activeTab === 'stopwatch' ||
                    (state.stopwatch.status === 'running' && state.countdown.status !== 'running');
                  if (useSw) toggleStopwatchPauseResume();
                  else toggleCountdownPauseResume();
                }}
                aria-label={hasRunningTool ? 'Pause timer' : 'Resume timer'}
                className="p-2 rounded-lg bg-emerald-400 text-zinc-950 hover:bg-emerald-300 transition-transform active:scale-95 cursor-pointer"
              >
                {hasRunningTool ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  const useSw =
                    state.activeTab === 'stopwatch' ||
                    (state.stopwatch.status === 'running' && state.countdown.status !== 'running');
                  if (useSw) stopStopwatch();
                  else stopCountdown();
                }}
                aria-label="Stop timer"
                className="p-2 rounded-lg border border-zinc-700/70 hover:bg-zinc-800/70 transition-transform active:scale-95 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  setIsDocked(false);
                }}
                aria-label="Close docked timer"
                className={`p-1.5 rounded-lg hover:bg-zinc-800/60 cursor-pointer ${mutedTextCls}`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {hasRunningTool && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-emerald-400/20 overflow-hidden"
              >
                <div
                  className="h-full progress-shimmer"
                  style={{
                    width:
                      state.countdown.status === 'running'
                        ? `${Math.max(4, Math.round(countdownRatio * 100))}%`
                        : '100%',
                    backgroundColor: accentStrokeHex,
                    transition: 'width 250ms linear',
                  }}
                />
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Open Clock & Timer Panel (anchored above bottom-right clock) */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="clock-tools-panel"
            ref={panelRef}
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            role="dialog"
            aria-modal="false"
            aria-label="Clock and timer tools"
            className={`fixed bottom-16 right-4 z-[64] w-[calc(100vw-2rem)] sm:w-[348px] max-h-[calc(100vh-6rem)] overflow-y-auto rounded-2xl border backdrop-blur-xl p-4 space-y-3.5 ${panelSurfaceCls}`}
          >
            {/* Panel Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 font-mono text-sm font-bold tabular-nums">
                  <MiniAnalogClockIcon
                    hours={zoneTime.hours}
                    minutes={zoneTime.minutes}
                    seconds={zoneTime.seconds}
                    accentColor="currentColor"
                    secondColor={accentStrokeHex}
                    className="w-[18px] h-[18px]"
                  />
                  <span>
                    {clockHourStr}
                    <span className="animate-clock-colon">:</span>
                    {clockMinuteStr}
                    <span className={`text-xs ${mutedTextCls}`}>
                      :{zoneTime.seconds.toString().padStart(2, '0')}
                    </span>
                  </span>
                </div>
                <div className={`text-[10.5px] font-sans truncate ${mutedTextCls}`}>
                  {zoneTime.ymd} · {zoneTime.timeZone.replace(/_/g, ' ')}
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleOpenPopOut()}
                  title={
                    pipWindow && !pipWindow.closed
                      ? 'Close floating window'
                      : popOutCapability.supportedAlwaysOnTop
                      ? 'Pop out always-on-top mini window'
                      : 'Dock in-app mini-timer'
                  }
                  aria-label={
                    popOutCapability.supportedAlwaysOnTop ? 'Pop out always-on-top timer' : 'Dock mini-timer'
                  }
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer transition-all active:scale-95 whitespace-nowrap ${
                    pipWindow && !pipWindow.closed
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                      : `${subWellCls} hover:border-emerald-400/50`
                  }`}
                >
                  {popOutCapability.supportedAlwaysOnTop ? (
                    <ExternalLink className="w-3 h-3" />
                  ) : (
                    <Maximize2 className="w-3 h-3" />
                  )}
                  <span>{pipWindow && !pipWindow.closed ? 'Popped' : 'Pop out'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close clock panel"
                  className={`p-1.5 rounded-lg hover:bg-zinc-800/50 cursor-pointer transition-colors ${mutedTextCls}`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Ringing Timer / Alarm Notice */}
            <AnimatePresence>
              {ringingBanner && (
                <motion.div
                  key={ringingBanner.id}
                  initial={{ opacity: 0, y: -6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.97 }}
                  transition={{ duration: 0.18 }}
                  className="rounded-xl border border-amber-400/60 bg-amber-500/10 p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <AlarmClock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5 animate-clock-ring-bell" />
                      <div>
                        <div className="text-xs font-bold text-amber-300">{ringingBanner.title}</div>
                        <p className="text-[11px] text-zinc-300">{ringingBanner.subtitle}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRingingBanner(null)}
                      className="p-1 text-zinc-400 hover:text-white cursor-pointer"
                      aria-label="Dismiss alert"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    {ringingBanner.kind === 'alarm' && (
                      <button
                        type="button"
                        onClick={() => snoozeRingingAlarm(5)}
                        className="px-2.5 py-1 rounded-lg border border-zinc-700 bg-zinc-900 text-[11px] text-zinc-200 hover:text-white cursor-pointer"
                      >
                        Snooze 5m
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setRingingBanner(null)}
                      className="px-3 py-1 rounded-lg bg-amber-400 text-zinc-950 text-[11px] font-bold hover:bg-amber-300 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Tool Segmented Tabs with Sliding Active Pill */}
            <div className={`grid grid-cols-3 gap-1 p-1 rounded-xl border ${subWellCls}`}>
              {(
                [
                  { id: 'timer', label: 'Timer', icon: Timer },
                  { id: 'stopwatch', label: 'Stopwatch', icon: Flag },
                  { id: 'alarms', label: 'Alarms', icon: Bell },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = state.activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      setState((prev) => ({ ...prev, activeTab: tab.id }));
                    }}
                    className={`relative flex items-center justify-center gap-1.5 min-h-[36px] px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? isPearl
                          ? 'text-white'
                          : isAmoled
                          ? 'text-black'
                          : 'text-zinc-950'
                        : `${mutedTextCls} hover:text-current`
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="clockToolTabIndicator"
                        transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                        className={`absolute inset-0 rounded-lg ${
                          isPearl
                            ? 'bg-[#be123c]'
                            : isAmoled
                            ? 'bg-white'
                            : 'bg-emerald-400'
                        }`}
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-1.5">
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{tab.label}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Active Tool Content */}
            <AnimatePresence mode="wait" initial={false}>
              {/* 1. COUNTDOWN TIMER TAB */}
              {state.activeTab === 'timer' && (
                <motion.div
                  key="tab-timer"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.14, ease: 'easeOut' }}
                  className="space-y-3"
                >
                  <div className={`relative overflow-hidden rounded-xl border p-3.5 text-center space-y-2 ${subWellCls}`}>
                    <input
                      type="text"
                      value={state.countdown.label}
                      onChange={(e) =>
                        setState((prev) => ({
                          ...prev,
                          countdown: { ...prev.countdown, label: e.target.value.slice(0, 40) },
                        }))
                      }
                      aria-label="Countdown label"
                      placeholder="Timer label"
                      className="w-full text-center bg-transparent text-xs font-medium text-zinc-400 focus:outline-none focus:text-current"
                    />

                    {/* Circular Countdown Progress Dial */}
                    <div className="relative mx-auto w-[124px] h-[124px] flex items-center justify-center">
                      <svg
                        viewBox="0 0 124 124"
                        aria-hidden="true"
                        className="w-full h-full -rotate-90"
                      >
                        <circle
                          cx="62"
                          cy="62"
                          r={ringRadius}
                          fill="none"
                          stroke="currentColor"
                          strokeOpacity="0.1"
                          strokeWidth="5"
                        />
                        <circle
                          cx="62"
                          cy="62"
                          r={ringRadius}
                          fill="none"
                          stroke={
                            state.countdown.status === 'completed'
                              ? '#f59e0b'
                              : accentStrokeHex
                          }
                          strokeWidth="5"
                          strokeLinecap="round"
                          strokeDasharray={ringCircumference}
                          strokeDashoffset={ringDashOffset}
                          style={{
                            transition:
                              state.countdown.status === 'running'
                                ? 'stroke-dashoffset 220ms linear, stroke 200ms ease'
                                : 'stroke-dashoffset 320ms cubic-bezier(0.22, 1, 0.36, 1), stroke 200ms ease',
                          }}
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center px-2">
                        <div className="font-mono text-2xl font-bold tracking-tight tabular-nums">
                          {formatClockMs(countdownRemainingMs)}
                        </div>
                        <div className={`text-[10px] font-sans mt-0.5 ${mutedTextCls}`}>
                          {state.countdown.status === 'running'
                            ? 'Running'
                            : state.countdown.status === 'paused'
                            ? 'Paused'
                            : state.countdown.status === 'completed'
                            ? 'Completed'
                            : 'Ready'}
                        </div>
                      </div>
                    </div>

                    {state.countdown.status === 'running' && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-emerald-400/15 overflow-hidden"
                      >
                        <div
                          className="h-full progress-shimmer"
                          style={{
                            width: `${Math.max(4, Math.round(countdownRatio * 100))}%`,
                            backgroundColor: accentStrokeHex,
                            transition: 'width 240ms linear',
                          }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Primary Timer Controls */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={toggleCountdownPauseResume}
                      className="flex-1 min-h-[42px] flex items-center justify-center gap-1.5 px-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-zinc-950 text-xs font-bold cursor-pointer transition-all active:scale-[0.98] whitespace-nowrap"
                    >
                      {state.countdown.status === 'running' ? (
                        <>
                          <Pause className="w-3.5 h-3.5" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>{state.countdown.status === 'paused' ? 'Resume' : 'Start'}</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={stopCountdown}
                      className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all active:scale-[0.98] whitespace-nowrap ${subWellCls} hover:border-zinc-600`}
                    >
                      <Square className="w-3.5 h-3.5" />
                      <span>Stop</span>
                    </button>
                  </div>

                  {/* Quick Presets + Custom Minutes */}
                  <div className="space-y-2">
                    <div className="grid grid-cols-5 gap-1.5">
                      {[5, 10, 15, 25, 45].map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => applyPresetMinutes(mins)}
                          className={`min-h-[34px] rounded-lg border text-[11px] font-mono tabular-nums cursor-pointer transition-all active:scale-95 ${subWellCls} hover:border-emerald-400/60`}
                        >
                          {mins}m
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        max={720}
                        value={customMinutes}
                        onChange={(e) => setCustomMinutes(e.target.value)}
                        aria-label="Custom countdown minutes"
                        className={`w-24 px-2.5 py-2 rounded-lg border text-xs font-mono tabular-nums focus:outline-none focus:border-emerald-400 ${subWellCls}`}
                      />
                      <button
                        type="button"
                        onClick={applyCustomDuration}
                        className={`flex-1 py-2 px-3 rounded-lg border text-xs font-medium cursor-pointer transition-all active:scale-[0.98] ${subWellCls} hover:border-emerald-400/60`}
                      >
                        Set &amp; Start (min)
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* 2. STOPWATCH TAB */}
              {state.activeTab === 'stopwatch' && (
                <motion.div
                  key="tab-stopwatch"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.14, ease: 'easeOut' }}
                  className="space-y-3"
                >
                  <div className={`relative overflow-hidden rounded-xl border p-4 text-center ${subWellCls}`}>
                    <div className="relative mx-auto w-[124px] h-[124px] flex items-center justify-center">
                      <svg
                        viewBox="0 0 124 124"
                        aria-hidden="true"
                        className="w-full h-full"
                      >
                        <circle
                          cx="62"
                          cy="62"
                          r={ringRadius}
                          fill="none"
                          stroke="currentColor"
                          strokeOpacity="0.1"
                          strokeWidth="4.5"
                          strokeDasharray="3 5"
                        />
                        {state.stopwatch.status === 'running' ? (
                          <g className="animate-stopwatch-sweep">
                            <circle
                              cx="62"
                              cy="62"
                              r={ringRadius}
                              fill="none"
                              stroke={accentStrokeHex}
                              strokeWidth="4.5"
                              strokeLinecap="round"
                              strokeDasharray={`${ringCircumference * 0.24} ${ringCircumference * 0.76}`}
                            />
                          </g>
                        ) : (
                          stopwatchElapsedMs > 0 && (
                            <circle
                              cx="62"
                              cy="62"
                              r={ringRadius}
                              fill="none"
                              stroke={accentStrokeHex}
                              strokeOpacity="0.55"
                              strokeWidth="4.5"
                            />
                          )
                        )}
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center px-2">
                        <div className="font-mono text-xl font-bold tracking-tight tabular-nums">
                          {formatStopwatchMs(stopwatchElapsedMs)}
                        </div>
                        <div className={`text-[10px] font-sans mt-0.5 ${mutedTextCls}`}>
                          {state.stopwatch.status === 'running'
                            ? 'Running'
                            : state.stopwatch.status === 'paused'
                            ? 'Paused'
                            : 'Ready'}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={toggleStopwatchPauseResume}
                      className="flex-1 min-h-[42px] flex items-center justify-center gap-1.5 px-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-zinc-950 text-xs font-bold cursor-pointer transition-all active:scale-[0.98] whitespace-nowrap"
                    >
                      {state.stopwatch.status === 'running' ? (
                        <>
                          <Pause className="w-3.5 h-3.5" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>{state.stopwatch.status === 'paused' ? 'Resume' : 'Start'}</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={stopwatchElapsedMs <= 0}
                      onClick={() => {
                        playDeskClick();
                        setState((prev) => ({
                          ...prev,
                          stopwatch: lapStopwatchState(prev.stopwatch, Date.now()),
                        }));
                      }}
                      className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-all active:scale-[0.98] disabled:opacity-40 whitespace-nowrap ${subWellCls}`}
                    >
                      Lap
                    </button>
                    <button
                      type="button"
                      onClick={stopStopwatch}
                      aria-label="Reset stopwatch"
                      className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer transition-all active:scale-[0.98] whitespace-nowrap ${subWellCls}`}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset</span>
                    </button>
                  </div>

                  {state.stopwatch.laps.length > 0 && (
                    <ul className={`max-h-28 overflow-y-auto rounded-xl border divide-y divide-zinc-800/70 ${subWellCls}`}>
                      {state.stopwatch.laps.map((lapMs, idx) => (
                        <motion.li
                          key={`${lapMs}_${idx}`}
                          initial={{ opacity: 0, x: -6 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ duration: 0.15 }}
                          className="flex items-center justify-between px-3 py-1.5 text-[11px] font-mono tabular-nums"
                        >
                          <span className={mutedTextCls}>
                            Lap {state.stopwatch.laps.length - idx}
                          </span>
                          <span>{formatStopwatchMs(lapMs)}</span>
                        </motion.li>
                      ))}
                    </ul>
                  )}
                </motion.div>
              )}

              {/* 3. ALARMS TAB */}
              {state.activeTab === 'alarms' && (
                <motion.div
                  key="tab-alarms"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.14, ease: 'easeOut' }}
                  className="space-y-3"
                >
                  <div className={`rounded-xl border p-2.5 space-y-2 ${subWellCls}`}>
                    <div className="flex items-center gap-2">
                      <input
                        type="time"
                        value={newAlarmTime}
                        onChange={(e) => setNewAlarmTime(e.target.value)}
                        aria-label="Alarm time"
                        className="px-2 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-mono text-white focus:outline-none focus:border-emerald-400"
                      />
                      <input
                        type="text"
                        value={newAlarmLabel}
                        onChange={(e) => setNewAlarmLabel(e.target.value)}
                        placeholder="Label (optional)"
                        aria-label="Alarm label"
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white focus:outline-none focus:border-emerald-400"
                      />
                      <button
                        type="button"
                        onClick={addAlarm}
                        aria-label="Add alarm"
                        className="p-2 rounded-lg bg-emerald-400 text-zinc-950 hover:bg-emerald-300 transition-transform active:scale-95 cursor-pointer shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {state.alarms.length === 0 ? (
                    <p className={`text-center py-4 text-xs font-sans ${mutedTextCls}`}>
                      No alarms set. Add a time above to ring in your configured time zone.
                    </p>
                  ) : (
                    <ul className={`max-h-40 overflow-y-auto rounded-xl border divide-y divide-zinc-800/70 ${subWellCls}`}>
                      {state.alarms.map((alarm) => (
                        <li
                          key={alarm.id}
                          className="flex items-center justify-between gap-2 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <div className="font-mono text-xs font-bold tabular-nums">
                              {alarm.timeHHMM}
                            </div>
                            <div className={`text-[11px] font-sans truncate ${mutedTextCls}`}>
                              {alarm.label}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={alarm.enabled}
                              aria-label={`Toggle alarm ${alarm.timeHHMM}`}
                              onClick={() => {
                                playDeskClick();
                                setState((prev) => ({
                                  ...prev,
                                  alarms: prev.alarms.map((a) =>
                                    a.id === alarm.id ? { ...a, enabled: !a.enabled } : a
                                  ),
                                }));
                              }}
                              className={`relative inline-flex h-5 w-9 items-center rounded-full border transition-colors cursor-pointer ${
                                alarm.enabled
                                  ? 'bg-emerald-500 border-emerald-400'
                                  : 'bg-zinc-800 border-zinc-700'
                              }`}
                            >
                              <span
                                className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
                                  alarm.enabled
                                    ? 'translate-x-4 bg-zinc-950'
                                    : 'translate-x-0.5 bg-zinc-400'
                                }`}
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                playDeskClick();
                                setState((prev) => ({
                                  ...prev,
                                  alarms: prev.alarms.filter((a) => a.id !== alarm.id),
                                }));
                              }}
                              aria-label={`Delete alarm ${alarm.timeHHMM}`}
                              className="p-1 text-zinc-500 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Platform Pop-Out Honesty Note */}
            <p className={`text-[10.5px] font-sans leading-snug ${mutedTextCls}`}>
              {popOutNotice || popOutCapability.reason}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Pure Animated Golden Analog Clock in Bottom-Right Corner (Consistent across every tab) */}
      <motion.button
        ref={launcherRef}
        type="button"
        whileHover={{ y: -2, scale: 1.05 }}
        whileTap={{ scale: 0.94 }}
        transition={{ type: 'spring', stiffness: 480, damping: 28 }}
        onClick={() => {
          playDeskClick();
          setIsOpen((prev) => !prev);
        }}
        title={`${clockHHMM}${activeSummary ? ` · ${activeSummary}` : ''} — Open clock & timers`}
        aria-expanded={isOpen}
        aria-label={`Clock ${clockHHMM}${activeSummary ? `, active timer ${activeSummary}` : ''}. Open timer panel`}
        className={`fixed bottom-4 right-4 z-[62] rounded-full p-0.5 flex items-center justify-center cursor-pointer transition-shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
          isOpen
            ? 'ring-2 ring-amber-400/80 shadow-[0_0_24px_rgba(245,158,11,0.45)]'
            : 'hover:shadow-[0_0_22px_rgba(245,158,11,0.38)]'
        }`}
      >
        <GoldenAnalogClockMedallion
          hours={zoneTime.hours}
          minutes={zoneTime.minutes}
          seconds={zoneTime.seconds}
          isPearl={isPearl}
          isOpen={isOpen}
          hasRunningCountdown={state.countdown.status === 'running'}
          hasRunningStopwatch={state.stopwatch.status === 'running'}
          countdownRatio={countdownRatio}
        />
        {ringingBanner && (
          <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-amber-400 text-zinc-950 flex items-center justify-center shadow-md">
            <AlarmClock className="w-2.5 h-2.5 animate-clock-ring-bell" />
          </span>
        )}
      </motion.button>
    </>
  );
};
