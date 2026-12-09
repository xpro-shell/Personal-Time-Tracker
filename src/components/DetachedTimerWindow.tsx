import { ExternalLink, Pause, Play, Square } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import {
  CLOCK_TOOLS_STORAGE_KEY,
  formatClockMs,
  formatStopwatchMs,
  getCountdownRemainingMs,
  getStopwatchElapsedMs,
  readClockToolsState,
} from '../lib/clockTools';
import { getTimePartsInZone } from '../lib/desktopNotifications';
import {
  DesktopTimerSyncSnapshot,
  getElectronDesktop,
} from '../lib/electronBridge';

export const DetachedTimerWindow: React.FC = () => {
  const electron = getElectronDesktop();
  const [snapshot, setSnapshot] = useState<DesktopTimerSyncSnapshot>(() => {
    const local = readClockToolsState();
    let savedTheme: DesktopTimerSyncSnapshot['studioTheme'] = 'pearl';
    try {
      const t = localStorage.getItem('ptt_studio_theme_v1');
      if (t) savedTheme = t as DesktopTimerSyncSnapshot['studioTheme'];
    } catch {
      // ignore storage read error
    }
    return {
      updatedAtMs: Date.now(),
      activeTab: local.activeTab,
      studioTheme: savedTheme,
      countdown: local.countdown,
      stopwatch: local.stopwatch,
    };
  });
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 200);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!electron) return;
    let active = true;

    void electron.getPersistedTimerSnapshot().then((persisted) => {
      if (!active || !persisted) return;
      setSnapshot(persisted);
    });

    const unsub = electron.onTimerSnapshot((next) => {
      setSnapshot(next);
    });

    return () => {
      active = false;
      unsub();
    };
  }, [electron]);

  // Also mirror localStorage updates if running on same origin
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== CLOCK_TOOLS_STORAGE_KEY) return;
      const local = readClockToolsState();
      setSnapshot((prev) => ({
        ...prev,
        updatedAtMs: Date.now(),
        activeTab: local.activeTab,
        countdown: local.countdown,
        stopwatch: local.stopwatch,
      }));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const isPearl = snapshot.studioTheme === 'pearl';
  const isAmoled = snapshot.studioTheme === 'amoled';

  const useStopwatch =
    snapshot.activeTab === 'stopwatch' ||
    (snapshot.stopwatch.status === 'running' && snapshot.countdown.status !== 'running');

  const zoneNow = getTimePartsInZone(nowMs, snapshot.timeZone);
  const clockStr = `${zoneNow.hhmm}:${zoneNow.seconds.toString().padStart(2, '0')}`;

  const cdRemainingMs = getCountdownRemainingMs(snapshot.countdown, nowMs);
  const swElapsedMs = getStopwatchElapsedMs(snapshot.stopwatch, nowMs);

  const isRunning = useStopwatch
    ? snapshot.stopwatch.status === 'running'
    : snapshot.countdown.status === 'running';

  const canStop = useStopwatch
    ? swElapsedMs > 0 || snapshot.stopwatch.status !== 'idle'
    : snapshot.countdown.status !== 'idle';

  const countdownRatio =
    snapshot.countdown.durationMs > 0
      ? Math.max(0, Math.min(1, cdRemainingMs / snapshot.countdown.durationMs))
      : 0;

  const containerCls = isPearl
    ? 'bg-[#faf5f7] text-[#1f0e19]'
    : isAmoled
    ? 'bg-[#000000] text-white'
    : 'bg-[#090b0f] text-zinc-100';

  const mutedCls = isPearl ? 'text-[#523346]' : 'text-zinc-400';
  const primaryBtnCls = isPearl
    ? 'bg-[#9f1239] text-white hover:bg-[#881337]'
    : isAmoled
    ? 'bg-white text-black hover:bg-zinc-200'
    : 'bg-emerald-400 text-zinc-950 hover:bg-emerald-300';

  const secondaryBtnCls = isPearl
    ? 'border-[#d2b1c1] bg-white text-[#1f0e19] hover:bg-[#efe1e9]'
    : 'border-zinc-800 bg-zinc-900/90 text-zinc-100 hover:bg-zinc-800';

  const accentBarColor = isPearl ? '#9f1239' : isAmoled ? '#ffffff' : '#34d399';

  return (
    <div
      className={`h-screen w-screen select-none flex flex-col justify-between p-3.5 relative overflow-hidden ${containerCls}`}
    >
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span
          className="font-semibold truncate"
          style={{ color: accentBarColor }}
        >
          {useStopwatch ? 'Stopwatch' : snapshot.countdown.label || 'Focus Countdown'}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className={`font-mono tabular-nums ${mutedCls}`}>{clockStr}</span>
          <button
            type="button"
            onClick={() => void electron?.sendTimerControl('focus_main')}
            title="Open main window"
            aria-label="Open main window"
            className={`p-1 rounded-md border ${secondaryBtnCls} cursor-pointer transition-colors`}
          >
            <ExternalLink className="w-3 h-3" />
          </button>
        </div>
      </div>

      <div className="my-auto">
        <div className="font-mono text-4xl font-bold tabular-nums tracking-tight leading-none">
          {useStopwatch ? formatStopwatchMs(swElapsedMs) : formatClockMs(cdRemainingMs)}
        </div>
        <div className={`text-[10px] mt-1 ${mutedCls}`}>
          {isRunning
            ? useStopwatch
              ? 'Stopwatch running · Always on top'
              : 'Countdown running · Always on top'
            : canStop
            ? 'Paused'
            : 'Ready'}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() =>
            void electron?.sendTimerControl(useStopwatch ? 'toggle_stopwatch' : 'toggle_countdown')
          }
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold cursor-pointer transition-colors ${primaryBtnCls}`}
        >
          {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
          <span>{isRunning ? 'Pause' : canStop ? 'Resume' : 'Start'}</span>
        </button>
        <button
          type="button"
          disabled={!canStop}
          onClick={() =>
            void electron?.sendTimerControl(useStopwatch ? 'stop_stopwatch' : 'stop_countdown')
          }
          className={`flex items-center justify-center gap-1 py-2 px-3 rounded-lg border text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors ${secondaryBtnCls}`}
        >
          <Square className="w-3 h-3" />
          <span>Stop</span>
        </button>
      </div>

      {!useStopwatch && snapshot.countdown.status !== 'idle' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-zinc-800/40"
        >
          <div
            className="h-full transition-[width] duration-200 linear"
            style={{
              width: `${Math.max(2, Math.round(countdownRatio * 100))}%`,
              backgroundColor: accentBarColor,
            }}
          />
        </div>
      )}
    </div>
  );
};
