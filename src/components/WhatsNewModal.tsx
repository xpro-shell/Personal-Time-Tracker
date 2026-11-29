import {
  Activity,
  ArrowLeftRight,
  BatteryCharging,
  Bell,
  BookOpen,
  Bot,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Clock,
  Coffee,
  DatabaseBackup,
  Gamepad2,
  LayoutGrid,
  ListTodo,
  MoonStar,
  Orbit,
  Palette,
  PanelLeftOpen,
  Rocket,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  TrendingUp,
  Wrench,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import { playDeskClick, playEarnedChime } from '../lib/audioAlert';

export const CURRENT_APP_VERSION = '2.10.0';
export const RELEASE_CODENAME = 'Tasks, Your Order & Cleaner Vault';
export const SEEN_VERSION_STORAGE_KEY = 'ptt_seen_app_version_v1';

interface WhatsNewModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const RELEASE_HIGHLIGHTS = [
  {
    icon: ListTodo,
    accent: 'text-emerald-400',
    title: 'Tasks · Today Focus & Task Board',
    detail:
      'Hero Up Next card, daily progress ring, stars, quick-add ("today" / "tomorrow"), undo, and a full drag-and-drop Tasks tab.',
  },
  {
    icon: LayoutGrid,
    accent: 'text-cyan-300',
    title: 'Section Order & Top Bar Dropdown',
    detail:
      'Reorder Homepage sections by drag, arrows, or presets, plus a collapsible Top Bar Customization dropdown in Settings.',
  },
  {
    icon: CalendarClock,
    accent: 'text-cyan-300',
    title: 'Simpler Timetable & Vault Weekly Totals',
    detail:
      'Timetable stays focused on planning and alerts, while Vault groups older weeks into weekly summaries after confirmation.',
  },
  {
    icon: Gamepad2,
    accent: 'text-violet-300',
    title: 'Games Tab, Software Size & Day Logout Polish',
    detail:
      'Added Games preview in Settings, software size & joined date footer, manual tutorial replay, and matched Day Logout styling.',
  },
  {
    icon: ShieldCheck,
    accent: 'text-emerald-400',
    title: 'Your Data Stays Untouched',
    detail:
      'All saved entries, Vault hours, carried debt, habits, and XP stay 100% intact.',
  },
];

const COMING_SOON_ITEMS = [
  {
    icon: Bot,
    accent: 'text-cyan-300',
    title: 'More Intelligent & Accurate AI',
    detail: 'Deeper trend forecasting, sharper focus insights, and personalized daily coaching.',
  },
  {
    icon: Gamepad2,
    accent: 'text-purple-300',
    title: 'New Games to Achieve Goals',
    detail: 'Interactive goal quests and challenge mechanics to make hitting daily targets fun.',
  },
  {
    icon: Palette,
    accent: 'text-emerald-300',
    title: 'New Studio & Progress Templates',
    detail: 'Fresh atmospheric workspace themes and visual graph layouts in Studio Light & Progress.',
  },
  {
    icon: DatabaseBackup,
    accent: 'text-amber-300',
    title: 'Lifetime Data Export & Save',
    detail: 'One-click portable lifetime archives & backups so your history stays safe forever.',
  },
];

const EARLIER_RELEASES = [
  {
    version: 'v2.9.0 · Pearl Light Theme',
    items: [
      {
        icon: Sun,
        accent: 'text-rose-400',
        title: 'Pearl — Clean Light Theme',
        detail:
          'Added the crisp white & blush Pearl light theme in Settings > Look with softly colored rose & plum ink.',
      },
      {
        icon: Sparkles,
        accent: 'text-violet-300',
        title: 'Custom Intro Sound & Cleaner Defaults',
        detail:
          'Added custom ≤5s startup intro sound support in Settings > Reminders and Timetable opt-in default.',
      },
    ],
  },
  {
    version: 'v2.8.0 · Timetable Studio & Smart Reminders',
    items: [
      {
        icon: CalendarClock,
        accent: 'text-cyan-300',
        title: 'Timetable & Focus Tab',
        detail:
          'Added Timetable tab next to Progress & Graphs with Timeline, Day Blocks, Weekly Grid, Focus Queue, Zoom, Drag & Drop Back, Undo/Redo, and 1-tap Start Timers.',
      },
      {
        icon: Bell,
        accent: 'text-amber-300',
        title: 'Custom Tap & Reminder Sounds + Focus First',
        detail:
          'Reminder & tap presets or ≤4s custom audio clips in Settings > Reminders, plus Focus First home tab ordering in Settings > Layout.',
      },
    ],
  },
  {
    version: 'v2.7.0 · Settings & Your Layout',
    items: [
      {
        icon: Settings,
        accent: 'text-emerald-400',
        title: 'Settings Drawer & 7 Section Switches',
        detail:
          'Top bar gear opens Layout presets (Everything, Balanced, Pure Focus), Look theme/font controls, and Data backup/export tools.',
      },
      {
        icon: SlidersHorizontal,
        accent: 'text-cyan-300',
        title: 'Clean Reflow & Real Timer Gating',
        detail:
          'Turning off sections hides them cleanly without touching saved entries, Vault hours, debt, habits, or XP.',
      },
    ],
  },
  {
    version: 'v2.6.3 · Weekend Catch-Up, Day Off & AMOLED',
    items: [
      {
        icon: Sparkles,
        accent: 'text-amber-300',
        title: 'Weekend & Day-Off Catch-Up Card',
        detail:
          'When carried-forward debt exists on Saturday, Sunday, or a Day Off, the Focus card becomes a dedicated Debt Clearance progress tracker with milestones and celebration.',
      },
      {
        icon: Sun,
        accent: 'text-amber-300',
        title: 'Weekday "Day Off" Toggle',
        detail:
          'Mark any open weekday as Day Off so no new study debt is added tonight and inactive streaks skip it cleanly—just like a weekend.',
      },
      {
        icon: ArrowLeftRight,
        accent: 'text-cyan-300',
        title: 'Past Logs & Send Time Back Reduce Debt on Free Days',
        detail:
          'Moving or logging study onto a rolled-over weekend or Day Off now immediately subtracts those minutes from carried-forward debt.',
      },
      {
        icon: BatteryCharging,
        accent: 'text-white',
        title: 'AMOLED — Pure Void Template',
        detail:
          'New full #000000 void-black OLED battery-saver template in Studio Design & Fonts with crisp bright white typography and zero-glow cards.',
      },
    ],
  },
  {
    version: 'v2.6.2 · Streaks, Weekend Catch-Up & Honest Growth',
    items: [
      {
        icon: Sparkles,
        accent: 'text-amber-300',
        title: 'Real Study Streak Calculation',
        detail:
          'Daily streak counts dynamically from saved Study & Content logs (30m+ per day) and skips inactive weekends without breaking Friday momentum.',
      },
      {
        icon: BookOpen,
        accent: 'text-emerald-300',
        title: 'Weekend Study Pays Down Carried-Forward Debt',
        detail:
          'Studying on Saturday or Sunday subtracts completed minutes from carried-forward weekday debt while never adding new weekend debt.',
      },
      {
        icon: TrendingUp,
        accent: 'text-cyan-300',
        title: 'Honest Growth Percentages ("New" Baseline)',
        detail:
          'Periods with 0 prior logged minutes display "New" cleanly instead of an invented percentage.',
      },
      {
        icon: MoonStar,
        accent: 'text-indigo-300',
        title: 'Accurate Local Date After Midnight',
        detail:
          'Quick log modals and profile timestamps use local calendar dates after 12:00 AM instead of UTC.',
      },
    ],
  },
  {
    version: 'v2.6.1 · Desk Guard, Live Habit Timers & Clean UX',
    items: [
      {
        icon: Sparkles,
        accent: 'text-emerald-300',
        title: 'BANKgame — Time Core Startup Experience',
        detail:
          'Redesigned the welcome screen with a custom geometric Time Core SVG mark, 4-phase initialization & glitch reveal, and instant click/keyboard skip.',
      },
      {
        icon: Clock,
        accent: 'text-purple-300',
        title: 'Live Timer for Riyaz & All Habits (No Auto +3h)',
        detail:
          'Removed automatic +3h ticks on Riyaz and habits in favor of live Pause/Resume/Stop timers and custom Clock logging.',
      },
      {
        icon: Wrench,
        accent: 'text-amber-300',
        title: 'Desk Guard & Forgot-to-Logout Recovery',
        detail:
          'Added Fix Session inside 01 Command Center to trim away hours, correct start time, end forgotten Desk sessions at a past time, and set auto-warn hours.',
      },
      {
        icon: Coffee,
        accent: 'text-emerald-300',
        title: 'Clean Daily 2h Break Reset',
        detail:
          'Break Bank resets cleanly to a fresh 2h every day without carrying over unused minutes.',
      },
      {
        icon: PanelLeftOpen,
        accent: 'text-cyan-300',
        title: 'Cleaner Desk Flow & Drawer Hover Toggle',
        detail:
          'Removed Quick Shortcode bars, kept Studio Light compact, and added an ON/OFF toggle inside the Life drawer.',
      },
    ],
  },
  {
    version: 'v2.6.0 · COSMIC — Beyond Time',
    items: [
      {
        icon: Orbit,
        accent: 'text-violet-300',
        title: 'COSMIC — Beyond Time & 3D Black Hole Observatory',
        detail:
          'Deep-space Studio Light template featuring a slow-rotating 3D black hole, observatory orbital timer rings, and refined date navigation.',
      },
    ],
  },
  {
    version: 'v2.5.5 · Event Horizon Cosmos & Luminous Studio',
    items: [
      {
        icon: Orbit,
        accent: 'text-cyan-300',
        title: 'Event Horizon (Universe) Chart Styling',
        detail:
          'Animated Black Hole, orbital accretion rings, and starfield depth inside Progress & Graphs.',
      },
    ],
  },
  {
    version: 'v2.5.2 – v2.5.4 · Studio Matrix, Clock Log & Header Polish',
    items: [
      {
        icon: Palette,
        accent: 'text-purple-400',
        title: 'Studio Matrix Template & Greeting Header',
        detail:
          'Added multi-activity consistency matrix, time-of-day greeting, Clock icons revealing "Log" on hover, and streamlined Desk Flow layout.',
      },
    ],
  },
  {
    version: 'v2.5.1 · Retroactive Study, Break & Habit Logging',
    items: [
      {
        icon: BookOpen,
        accent: 'text-teal-400',
        title: 'Inline Past Loggers Inside Study Quota & Break Bank',
        detail:
          'Log past Study Focus or Break sessions with synced Start/End times, quick duration chips, notes, and automatic debt/Vault clearance.',
      },
      {
        icon: Coffee,
        accent: 'text-amber-400',
        title: 'Multi-Session Custom Habit Logging',
        detail:
          'Custom Habit time windows append extra sessions cleanly instead of overwriting earlier logs (with an optional replace toggle).',
      },
    ],
  },
  {
    version: 'v2.5.0 · Midnight Continuity & Time Recovery',
    items: [
      {
        icon: MoonStar,
        accent: 'text-emerald-400',
        title: 'Session-Aware Midnight Rollover',
        detail: 'Active Study, Break, or Sleep sessions crossing 12:00 AM stay on their original assigned date with all notes preserved.',
      },
      {
        icon: CalendarClock,
        accent: 'text-cyan-400',
        title: 'Open Desk Timer Continuity & Reset to Today',
        detail: 'Leaving Desk Timer open past midnight keeps yesterday open until you click "Reset to Today" or Day Logout.',
      },
      {
        icon: ArrowLeftRight,
        accent: 'text-teal-400',
        title: '1-Click Send Tracked Time Back to Yesterday',
        detail: 'Move post-midnight logs back to yesterday from the Past Weekday banner or "Prev Day" button in Activity Progress.',
      },
    ],
  },
  {
    version: 'v2.4.0 · RankPulse & Desk Telemetry',
    items: [
      {
        icon: Clock,
        accent: 'text-teal-400',
        title: 'Active Desk Time Tracked & Graphed',
        detail: 'Live desk attendance graphed across Hours, This Week, Weeks, Months, Years, and Growth Cards.',
      },
      {
        icon: Bot,
        accent: 'text-cyan-400',
        title: 'RankPulse AI Growth Chatbot (In Beta · Testing)',
        detail: 'Circular growth assistant inside Progress & Graphs for 1-week % growth and all-time stats.',
      },
      {
        icon: TrendingUp,
        accent: 'text-emerald-400',
        title: 'Growth Cards & Yesterday Deltas',
        detail: 'Card template comparing today vs yesterday % growth or degrowth.',
      },
      {
        icon: Activity,
        accent: 'text-purple-400',
        title: 'Refined Activity Pills, Hover Pause & Anytime Sleep',
        detail: 'Rounded activity filter pills, compact expanding Desk Pause control, and 24h Sleep logging.',
      },
    ],
  },
];

export const WhatsNewModal: React.FC<WhatsNewModalProps> = ({ isOpen, onClose }) => {
  const [showPrevious, setShowPrevious] = useState(false);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby="whats-new-title"
    >
      <div className="w-full max-w-lg max-h-[88vh] overflow-y-auto bg-[var(--surface-panel)] border border-zinc-800 rounded-2xl p-6 shadow-2xl relative space-y-5">
        <button
          type="button"
          onClick={() => {
            playDeskClick();
            onClose();
          }}
          className="absolute top-4 right-4 p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800/80 rounded-lg transition-colors cursor-pointer"
          aria-label="Close release notes"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="space-y-1.5 pr-8">
          <div className="flex items-center gap-2 text-xs font-mono text-emerald-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Software Updated</span>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <span>Version {CURRENT_APP_VERSION}</span>
          </div>
          <h2
            id="whats-new-title"
            className="font-display text-2xl font-bold tracking-tight text-white"
          >
            What&apos;s New in v{CURRENT_APP_VERSION}
          </h2>
          <p className="text-xs font-sans text-zinc-400">
            {RELEASE_CODENAME} — all your saved entries, Vault hours, XP, and habits stay intact.
          </p>
        </div>

        {/* Current Release Feature List */}
        <div className="divide-y divide-zinc-800/80 border border-zinc-800/90 rounded-xl bg-[var(--surface-sub)] overflow-hidden">
          {RELEASE_HIGHLIGHTS.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="p-3.5 flex items-start gap-3">
                <div className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 shrink-0 mt-0.5">
                  <Icon className={`w-4 h-4 ${item.accent}`} />
                </div>
                <div className="space-y-0.5 min-w-0">
                  <h3 className="text-xs sm:text-sm font-semibold text-zinc-100">
                    {item.title}
                  </h3>
                  <p className="text-[11px] sm:text-xs font-sans text-zinc-400 leading-relaxed">
                    {item.detail}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Next Big Update · Coming Soon Showcase */}
        <div className="p-4 rounded-xl border border-violet-400/35 bg-gradient-to-br from-violet-950/35 via-[var(--surface-well)] to-cyan-950/25 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-violet-200 uppercase tracking-wider">
              <Rocket className="w-3.5 h-3.5 text-cyan-300" />
              <span>Coming Soon · Next Big Update</span>
            </div>
            <span className="px-2 py-0.5 rounded bg-violet-500/20 border border-violet-400/40 text-[10px] font-mono text-violet-200">
              In Development
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {COMING_SOON_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="p-2.5 rounded-lg bg-zinc-950/70 border border-zinc-800/80 flex items-start gap-2.5"
                >
                  <Icon className={`w-4 h-4 ${item.accent} shrink-0 mt-0.5`} />
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs font-semibold text-zinc-100 leading-snug">
                      {item.title}
                    </div>
                    <div className="text-[11px] font-sans text-zinc-400 leading-snug">
                      {item.detail}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Collapsible Earlier Release Notes */}
        <div className="border border-zinc-800/70 rounded-xl bg-[var(--surface-sub)]/90 overflow-hidden">
          <button
            type="button"
            onClick={() => {
              playDeskClick();
              setShowPrevious((prev) => !prev);
            }}
            className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-mono text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
          >
            <span>Earlier Releases (v2.9.0, v2.8.0, v2.7.0, v2.6.x &amp; earlier)</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-200 ${
                showPrevious ? 'rotate-180' : ''
              }`}
            />
          </button>
          {showPrevious && (
            <div className="border-t border-zinc-800/70 divide-y divide-zinc-800/70">
              {EARLIER_RELEASES.map((rel) => (
                <div key={rel.version} className="py-2">
                  <div className="px-3.5 py-1 text-[11px] font-mono font-semibold text-zinc-300">
                    {rel.version}
                  </div>
                  {rel.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div key={item.title} className="px-3.5 py-2 flex items-start gap-2.5">
                        <Icon className={`w-3.5 h-3.5 ${item.accent} shrink-0 mt-0.5`} />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-zinc-200">{item.title}</div>
                          <div className="text-[11px] font-sans text-zinc-400">{item.detail}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer CTA */}
        <div className="flex items-center justify-between gap-3 pt-1">
          <span className="text-[11px] font-mono text-zinc-500 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Re-open anytime from top bar or Reset: 00:00</span>
          </span>
          <button
            type="button"
            onClick={() => {
              playEarnedChime();
              onClose();
            }}
            className="interactive-press flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-zinc-950 bg-emerald-400 hover:bg-emerald-300 rounded-xl transition-colors cursor-pointer shrink-0"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Continue to Desk</span>
          </button>
        </div>
      </div>
    </div>
  );
};
