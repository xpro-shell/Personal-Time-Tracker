import {
  Activity,
  Bell,
  Clock,
  Layers,
  MonitorSmartphone,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import React from 'react';
import { StudioThemeId } from '../types/tracker';

interface ScreenTimeTabProps {
  studioTheme: StudioThemeId;
}

interface PreviewAppUsage {
  name: string;
  category: string;
  duration: string;
  pct: number;
  barCls: string;
  badgeCls: string;
  isPrimary?: boolean;
}

const PREVIEW_APPS: PreviewAppUsage[] = [
  {
    name: 'VS Code / Code Editor',
    category: 'Deep Work',
    duration: '1h 52m',
    pct: 42,
    barCls: 'bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-300',
    badgeCls: 'text-amber-300 bg-amber-500/15 border-amber-400/40',
    isPrimary: true,
  },
  {
    name: 'Chrome · Docs & Research',
    category: 'Browser',
    duration: '1h 15m',
    pct: 28,
    barCls: 'bg-gradient-to-r from-sky-500 to-cyan-400',
    badgeCls: 'text-sky-300 bg-sky-500/15 border-sky-400/35',
  },
  {
    name: 'Slack & Notes',
    category: 'Workspace',
    duration: '43m',
    pct: 16,
    barCls: 'bg-gradient-to-r from-emerald-500 to-teal-400',
    badgeCls: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/35',
  },
  {
    name: 'YouTube & Feeds',
    category: 'Leisure',
    duration: '38m',
    pct: 14,
    barCls: 'bg-gradient-to-r from-rose-500 to-pink-400',
    badgeCls: 'text-rose-300 bg-rose-500/15 border-rose-400/35',
  },
];

const PREVIEW_HOURLY = [
  { hour: '08', mins: 22, focus: true },
  { hour: '09', mins: 48, focus: true },
  { hour: '10', mins: 54, focus: true },
  { hour: '11', mins: 36, focus: true },
  { hour: '12', mins: 18, focus: false },
  { hour: '13', mins: 14, focus: false },
  { hour: '14', mins: 42, focus: true },
  { hour: '15', mins: 50, focus: true },
  { hour: '16', mins: 30, focus: true },
  { hour: '17', mins: 24, focus: false },
  { hour: '18', mins: 12, focus: false },
  { hour: '19', mins: 28, focus: true },
  { hour: '20', mins: 20, focus: false },
  { hour: '21', mins: 15, focus: false },
];

export const ScreenTimeTab: React.FC<ScreenTimeTabProps> = ({ studioTheme }) => {
  const isPearl = studioTheme === 'pearl';
  const isAmoled = studioTheme === 'amoled';
  const isCosmic = studioTheme === 'cosmic';

  const cardShellCls = isPearl
    ? 'bg-[#ffffff] border-[#d5b4c4] text-[#1f0e19] shadow-[0_2px_12px_-4px_rgba(136,19,55,0.12)]'
    : isAmoled
    ? 'bg-[#030506] border-amber-400/30 text-white'
    : isCosmic
    ? 'bg-[#0b1024]/90 border-amber-400/30 text-zinc-100'
    : 'bg-[var(--surface-card)] border-amber-400/30 text-zinc-100';

  const subCardCls = isPearl
    ? 'bg-[#f5ebf0] border-[#d5b4c4]'
    : isAmoled
    ? 'bg-[#080a0c] border-white/15'
    : 'bg-zinc-950/75 border-zinc-800/90';

  const primaryTextCls = isPearl ? 'text-[#1f0e19]' : 'text-white';
  const mutedTextCls = isPearl ? 'text-[#4d2f42]' : 'text-zinc-400';
  const goldTextCls = isPearl ? 'text-[#92400e]' : 'text-amber-300';
  const goldBadgeCls = isPearl
    ? 'bg-[#fef3c7] border-[#d97706]/55 text-[#78350f] font-semibold'
    : 'bg-amber-400/15 border-amber-400/55 text-amber-300';

  // SVG Donut ring metrics (r = 52 => circumference ~= 326.73)
  const r = 52;
  const c = 2 * Math.PI * r;
  const segments = [
    { pct: 42, color: isPearl ? '#d97706' : '#fbbf24', label: 'Deep Work · 42%' },
    { pct: 28, color: isPearl ? '#0284c7' : '#38bdf8', label: 'Browser · 28%' },
    { pct: 16, color: isPearl ? '#059669' : '#34d399', label: 'Workspace · 16%' },
    { pct: 14, color: isPearl ? '#e11d48' : '#fb7185', label: 'Leisure · 14%' },
  ];
  let cumulativePct = 0;

  return (
    <div className="space-y-4">
      {/* Golden Hero Header */}
      <section
        className={`relative overflow-hidden rounded-2xl border p-5 sm:p-6 ${
          isPearl
            ? 'bg-gradient-to-br from-[#fffdf7] via-[#ffffff] to-[#fdf2f6] border-[#d5b4c4] shadow-[0_2px_12px_-4px_rgba(136,19,55,0.12)]'
            : 'bg-gradient-to-br from-amber-500/12 via-[var(--surface-panel)] to-yellow-500/5 border-amber-400/45 shadow-[0_0_40px_-14px_rgba(251,191,36,0.35)]'
        }`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-12 w-72 h-44 rounded-full blur-3xl opacity-30"
          style={{ background: 'radial-gradient(circle, #fbbf24, transparent 70%)' }}
        />

        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${
                isPearl
                  ? 'bg-[#fef3c7] border-[#d97706]/55 text-[#92400e]'
                  : 'bg-amber-400/15 border-amber-400/50 text-amber-300 shadow-[0_0_18px_-4px_rgba(251,191,36,0.5)]'
              }`}
            >
              <MonitorSmartphone className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className={`font-display text-2xl sm:text-[1.75rem] font-bold tracking-tight ${primaryTextCls}`}>
                  Screen Time
                </h1>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border text-[11px] font-mono uppercase tracking-wider ${goldBadgeCls}`}
                >
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span>Coming Soon</span>
                </span>
              </div>
              <p className={`text-xs sm:text-sm font-sans max-w-2xl leading-relaxed ${mutedTextCls}`}>
                Track daily screen time and per-app usage in one unified screen with category visuals, hourly activity bars, and gentle app limits.
              </p>
            </div>
          </div>

          <div
            className={`px-3.5 py-2.5 rounded-xl border text-left sm:text-right shrink-0 ${
              isPearl
                ? 'bg-[#f5ebf0] border-[#d5b4c4] text-[#1f0e19]'
                : 'bg-zinc-950/80 border-amber-400/35 text-amber-200'
            }`}
          >
            <div className={`text-[10px] font-mono font-semibold uppercase tracking-wider ${goldTextCls}`}>
              Planned Update Preview
            </div>
            <div className={`text-xs font-sans font-medium mt-0.5 ${mutedTextCls}`}>
              Sample visuals · Not live device data yet
            </div>
          </div>
        </div>
      </section>

      {/* One-Screen Visual Preview Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Category Donut & Quick Summary */}
        <section className={`lg:col-span-5 rounded-2xl border p-5 space-y-4 ${cardShellCls}`}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className={`text-[10px] font-mono font-semibold uppercase tracking-wider block ${goldTextCls}`}>
                Visual Preview · One Screen
              </span>
              <h2 className={`font-display text-lg font-bold tracking-tight ${primaryTextCls}`}>
                Daily Screen Mix
              </h2>
            </div>
            <span className={`px-2 py-0.5 rounded border text-[10px] font-mono ${goldBadgeCls}`}>
              Sample Day
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-5 py-1">
            {/* SVG Multi-Segment Donut */}
            <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 132 132" className="w-full h-full -rotate-90" aria-hidden="true">
                <circle
                  cx="66"
                  cy="66"
                  r={r}
                  fill="none"
                  stroke={isPearl ? '#ead8e2' : 'rgba(255,255,255,0.08)'}
                  strokeWidth="12"
                />
                {segments.map((seg) => {
                  const dashLen = (seg.pct / 100) * c;
                  const dashOffset = -(cumulativePct / 100) * c;
                  cumulativePct += seg.pct;
                  return (
                    <circle
                      key={seg.label}
                      cx="66"
                      cy="66"
                      r={r}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="12"
                      strokeDasharray={`${Math.max(0, dashLen - 3)} ${c}`}
                      strokeDashoffset={dashOffset}
                      strokeLinecap="round"
                    />
                  );
                })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className={`text-[10px] font-mono font-semibold uppercase ${mutedTextCls}`}>Total</span>
                <span className={`font-mono text-xl font-bold tabular-nums ${goldTextCls}`}>
                  4h 28m
                </span>
              </div>
            </div>

            {/* Category Legend + Mini KPIs */}
            <div className="flex-1 w-full space-y-2">
              {segments.map((seg) => (
                <div key={seg.label} className="flex items-center justify-between gap-2 text-xs font-mono">
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className={`truncate font-medium ${primaryTextCls}`}>
                      {seg.label.split(' · ')[0]}
                    </span>
                  </span>
                  <span className={`tabular-nums font-semibold ${mutedTextCls}`}>{seg.pct}%</span>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <div className={`p-3 rounded-xl border ${subCardCls}`}>
              <span className={`text-[10px] font-mono font-semibold uppercase block ${mutedTextCls}`}>
                Productive Share
              </span>
              <span className={`font-mono text-lg font-bold tabular-nums mt-0.5 block ${goldTextCls}`}>
                86%
              </span>
            </div>
            <div className={`p-3 rounded-xl border ${subCardCls}`}>
              <span className={`text-[10px] font-mono font-semibold uppercase block ${mutedTextCls}`}>
                App Switches
              </span>
              <span className={`font-mono text-lg font-bold tabular-nums mt-0.5 block ${primaryTextCls}`}>
                18 / day
              </span>
            </div>
          </div>
        </section>

        {/* Right: App Usage Bars */}
        <section className={`lg:col-span-7 rounded-2xl border p-5 space-y-4 ${cardShellCls}`}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className={`text-[10px] font-mono font-semibold uppercase tracking-wider block ${goldTextCls}`}>
                App Usage Breakdown
              </span>
              <h2 className={`font-display text-lg font-bold tracking-tight ${primaryTextCls}`}>
                Time Used Per App
              </h2>
            </div>
            <div className={`flex items-center gap-1.5 text-[11px] font-mono font-semibold ${goldTextCls}`}>
              <Clock className="w-3.5 h-3.5" />
              <span>Preview Bars</span>
            </div>
          </div>

          <div className="space-y-3">
            {PREVIEW_APPS.map((app) => (
              <div
                key={app.name}
                className={`p-3 rounded-xl border space-y-2 ${
                  app.isPrimary
                    ? isPearl
                      ? 'bg-[#fffbeb] border-[#d97706]/55'
                      : 'bg-amber-500/8 border-amber-400/40'
                    : subCardCls
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`text-xs sm:text-sm font-semibold truncate ${primaryTextCls}`}>
                      {app.name}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-semibold shrink-0 ${
                        isPearl
                          ? app.isPrimary
                            ? 'bg-[#fef3c7] border-[#d97706]/50 text-[#78350f]'
                            : 'bg-[#ffffff] border-[#d5b4c4] text-[#3a1f30]'
                          : app.badgeCls
                      }`}
                    >
                      {app.category}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 font-mono text-xs tabular-nums">
                    <span className={`font-medium ${mutedTextCls}`}>{app.pct}%</span>
                    <span className={`font-bold ${app.isPrimary ? goldTextCls : primaryTextCls}`}>
                      {app.duration}
                    </span>
                  </div>
                </div>
                <div
                  className={`w-full h-2 rounded-full overflow-hidden border ${
                    isPearl ? 'bg-[#ffffff] border-[#d5b4c4]' : 'bg-zinc-950 border-zinc-800/90'
                  }`}
                >
                  <div
                    className={`h-full rounded-full ${
                      isPearl && app.isPrimary
                        ? 'bg-gradient-to-r from-[#d97706] to-[#f59e0b]'
                        : app.barCls
                    }`}
                    style={{ width: `${Math.min(100, Math.max(0, app.pct))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Bottom Left: Hourly Screen Visual Timeline */}
        <section className={`lg:col-span-7 rounded-2xl border p-5 space-y-4 ${cardShellCls}`}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className={`text-[10px] font-mono font-semibold uppercase tracking-wider block ${goldTextCls}`}>
                Hourly Screen Timeline
              </span>
              <h2 className={`font-display text-lg font-bold tracking-tight ${primaryTextCls}`}>
                When Screen Time Happens
              </h2>
            </div>
            <div className="flex items-center gap-3 text-[10px] font-mono font-medium">
              <span className="flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-sm"
                  style={{ backgroundColor: isPearl ? '#d97706' : '#fbbf24' }}
                />
                <span className={mutedTextCls}>Focused</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-sm"
                  style={{ backgroundColor: isPearl ? '#0284c7' : 'rgba(56, 189, 248, 0.8)' }}
                />
                <span className={mutedTextCls}>Light / Leisure</span>
              </span>
            </div>
          </div>

          <div className={`p-3.5 rounded-xl border ${subCardCls}`}>
            <div className="h-32 flex items-end justify-between gap-1.5 sm:gap-2">
              {PREVIEW_HOURLY.map((slot) => {
                const heightPct = Math.min(100, Math.max(10, Math.round((slot.mins / 60) * 100)));
                return (
                  <div
                    key={slot.hour}
                    className="flex-1 h-full flex flex-col items-center justify-end gap-1.5"
                    title={`${slot.hour}:00 · ${slot.mins}m screen time`}
                  >
                    <div className="w-full flex-1 flex items-end">
                      <div
                        className={`w-full rounded-t-md transition-all ${
                          slot.focus
                            ? isPearl
                              ? 'bg-gradient-to-t from-[#d97706] to-[#f59e0b]'
                              : 'bg-gradient-to-t from-amber-500 to-yellow-300 shadow-[0_0_12px_-3px_rgba(251,191,36,0.5)]'
                            : isPearl
                            ? 'bg-[#0284c7]/75'
                            : 'bg-sky-400/65'
                        }`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className={`text-[9px] font-mono font-semibold tabular-nums ${mutedTextCls}`}>
                      {slot.hour}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Bottom Right: Planned Capabilities */}
        <section className={`lg:col-span-5 rounded-2xl border p-5 space-y-3 ${cardShellCls}`}>
          <div>
            <span className={`text-[10px] font-mono font-semibold uppercase tracking-wider block ${goldTextCls}`}>
              In Planned Updates
            </span>
            <h2 className={`font-display text-lg font-bold tracking-tight ${primaryTextCls}`}>
              What Screen Time Will Track
            </h2>
          </div>

          <div className="space-y-2.5">
            <div className={`p-3 rounded-xl border flex items-start gap-3 ${subCardCls}`}>
              <Activity className={`w-4 h-4 shrink-0 mt-0.5 ${goldTextCls}`} />
              <div>
                <div className={`text-xs font-semibold ${primaryTextCls}`}>
                  Automatic App &amp; Site Usage
                </div>
                <p className={`text-[11px] font-sans mt-0.5 leading-snug ${mutedTextCls}`}>
                  Capture foreground app and browser time locally without manual timer starts.
                </p>
              </div>
            </div>

            <div className={`p-3 rounded-xl border flex items-start gap-3 ${subCardCls}`}>
              <Layers className={`w-4 h-4 shrink-0 mt-0.5 ${goldTextCls}`} />
              <div>
                <div className={`text-xs font-semibold ${primaryTextCls}`}>
                  All Visuals in One Screen
                </div>
                <p className={`text-[11px] font-sans mt-0.5 leading-snug ${mutedTextCls}`}>
                  Daily category ring, ranked app bars, and hourly timeline side by side.
                </p>
              </div>
            </div>

            <div className={`p-3 rounded-xl border flex items-start gap-3 ${subCardCls}`}>
              <Bell className={`w-4 h-4 shrink-0 mt-0.5 ${goldTextCls}`} />
              <div>
                <div className={`text-xs font-semibold ${primaryTextCls}`}>
                  Soft App Limits &amp; Focus Guard
                </div>
                <p className={`text-[11px] font-sans mt-0.5 leading-snug ${mutedTextCls}`}>
                  Golden nudges when distracting apps pass your daily limit, synced with Break Bank.
                </p>
              </div>
            </div>
          </div>

          <div className={`flex items-center gap-2 pt-1 text-[11px] font-mono ${mutedTextCls}`}>
            <ShieldCheck className={`w-3.5 h-3.5 shrink-0 ${goldTextCls}`} />
            <span>Stays 100% local on this device when launched.</span>
          </div>
        </section>
      </div>
    </div>
  );
};
