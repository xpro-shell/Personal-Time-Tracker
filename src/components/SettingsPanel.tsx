import {
  Bell,
  Database,
  LayoutGrid,
  Lock,
  Palette,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import {
  getActiveLayoutPreset,
  LayoutPrefs,
  LayoutPresetId,
  LayoutSectionKey,
} from '../hooks/useLayoutPrefs';
import { playDeskClick } from '../lib/audioAlert';
import { StudioTextStyleId, StudioThemeId } from '../types/tracker';
import { StudioDesignPicker } from './StudioDesignPicker';

type SettingsTabId = 'layout' | 'look' | 'data' | 'reminders';

interface SettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  layoutPrefs: LayoutPrefs;
  onToggleSection: (key: LayoutSectionKey, nextValue: boolean) => void;
  onApplyPreset: (presetId: LayoutPresetId) => void;
  studioTheme: StudioThemeId;
  onSelectTheme: (theme: StudioThemeId) => void;
  studioTextStyle: StudioTextStyleId;
  onSelectTextStyle: (style: StudioTextStyleId) => void;
  onOpenResetInfo: () => void;
  isBlockingModalOpen?: boolean;
}

const PRESET_OPTIONS: Array<{
  id: LayoutPresetId;
  label: string;
  subtitle: string;
}> = [
  { id: 'everything', label: 'Everything', subtitle: 'All 7 sections on' },
  { id: 'balanced', label: 'Balanced', subtitle: 'Core + habits' },
  { id: 'pure_focus', label: 'Pure Focus', subtitle: 'Study & progress only' },
];

const OPTIONAL_SWITCHES: Array<{
  key: LayoutSectionKey;
  label: string;
  description: string;
}> = [
  {
    key: 'deskTimer',
    label: 'Desk Timer',
    description: '01 Desk Command Center, attendance timer, Day Login/Logout, and Fix Session.',
  },
  {
    key: 'breakBank',
    label: 'Break Bank',
    description: '2-hour break quota card, live break timer, and alerts.',
  },
  {
    key: 'sleep',
    label: 'Sleep',
    description: 'Restorative Sleep tracker card and sleep logs.',
  },
  {
    key: 'habits',
    label: 'Habits',
    description: 'Practice & Habits Hub cards and habit progress filters.',
  },
  {
    key: 'life',
    label: 'Life shortcuts',
    description: 'Left-edge quick Life & Leisure shortcode drawer.',
  },
  {
    key: 'achievements',
    label: 'Achievements',
    description: 'Achievements tab and top milestone ticker.',
  },
  {
    key: 'rankPulse',
    label: 'RankPulse chatbot',
    description: 'Growth assistant launcher inside Progress & Graphs.',
  },
];

const CORE_LOCKED_SECTIONS = [
  'Study Focus',
  'Inline Card Controls',
  'Progress & Graphs',
  'Vault of Lost Time',
  'Past Day Audit banner',
];

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  isOpen,
  onClose,
  layoutPrefs,
  onToggleSection,
  onApplyPreset,
  studioTheme,
  onSelectTheme,
  studioTextStyle,
  onSelectTextStyle,
  onOpenResetInfo,
  isBlockingModalOpen = false,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTabId>('layout');
  const drawerRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);

  const activePreset = getActiveLayoutPreset(layoutPrefs);
  const isCosmic = studioTheme === 'cosmic';
  const isAmoled = studioTheme === 'amoled';

  // Manage focus entry/restore and Escape key closing
  useEffect(() => {
    if (!isOpen) return;
    previouslyFocusedRef.current = document.activeElement as HTMLElement | null;
    const focusTimer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 20);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isBlockingModalOpen) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab' && drawerRef.current) {
        const focusables = drawerRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      previouslyFocusedRef.current?.focus?.();
    };
  }, [isOpen, onClose, isBlockingModalOpen]);

  if (!isOpen) return null;

  const surfaceCls = isAmoled
    ? 'bg-black border-white/25 text-white'
    : isCosmic
    ? 'bg-[#060916]/95 backdrop-blur-xl border-violet-400/35 text-zinc-100'
    : 'bg-[#111216] border-zinc-800 text-zinc-100';

  const subCardCls = isAmoled
    ? 'bg-black border-white/20'
    : isCosmic
    ? 'bg-[#0a0f22]/85 border-indigo-400/20'
    : 'bg-zinc-950/80 border-zinc-800/90';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-stretch sm:justify-end animate-in fade-in duration-150"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-panel-title"
        className={`w-full sm:w-[440px] max-h-[88vh] sm:max-h-none sm:h-full flex flex-col border-t sm:border-t-0 sm:border-l rounded-t-2xl sm:rounded-none shadow-2xl overflow-hidden ${surfaceCls}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Sheet Grab Indicator */}
        <div className="sm:hidden flex justify-center pt-2 pb-0.5 shrink-0" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-zinc-700" />
        </div>

        {/* Drawer Header */}
        <div
          className={`px-5 py-4 border-b flex items-center justify-between gap-3 shrink-0 ${
            isAmoled
              ? 'border-white/18'
              : isCosmic
              ? 'border-violet-400/20'
              : 'border-zinc-800/80'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`p-2 rounded-xl border shrink-0 ${
                isAmoled
                  ? 'bg-black border-white/25 text-white'
                  : isCosmic
                  ? 'bg-violet-500/15 border-violet-400/35 text-violet-300'
                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
              }`}
            >
              <Settings className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="settings-panel-title"
                className="font-display text-lg font-bold tracking-tight text-white truncate"
              >
                Settings
              </h2>
              <p className="text-[11px] font-sans text-zinc-400 truncate">
                Workspace sections, Studio Look &amp; local data
              </p>
            </div>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={() => {
              playDeskClick();
              onClose();
            }}
            className="p-2 rounded-xl bg-zinc-900/90 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white transition-colors cursor-pointer"
            aria-label="Close Settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Settings categories"
          className={`px-4 py-2.5 border-b grid grid-cols-4 gap-1.5 shrink-0 ${
            isAmoled
              ? 'bg-black border-white/15'
              : isCosmic
              ? 'bg-[#040610]/80 border-violet-400/20'
              : 'bg-zinc-950/70 border-zinc-800/80'
          }`}
        >
          {(
            [
              { id: 'layout' as const, label: 'Layout', icon: LayoutGrid, disabled: false },
              { id: 'look' as const, label: 'Look', icon: Palette, disabled: false },
              { id: 'data' as const, label: 'Data', icon: Database, disabled: false },
              { id: 'reminders' as const, label: 'Reminders', icon: Bell, disabled: true },
            ]
          ).map((tab) => {
            const Icon = tab.icon;
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-disabled={tab.disabled || undefined}
                disabled={tab.disabled}
                onClick={() => {
                  if (tab.disabled) return;
                  playDeskClick();
                  setActiveTab(tab.id);
                }}
                title={tab.disabled ? 'Coming in the next update' : tab.label}
                className={`flex flex-col items-center justify-center gap-1 px-2 py-2 rounded-xl text-[11px] font-medium border transition-all ${
                  tab.disabled
                    ? 'bg-zinc-950/40 border-zinc-800/60 text-zinc-500 opacity-65 cursor-not-allowed'
                    : isSelected
                    ? isAmoled
                      ? 'bg-white text-black border-white font-bold cursor-pointer'
                      : 'bg-emerald-500/15 border-emerald-400/60 text-emerald-200 font-semibold cursor-pointer'
                    : 'bg-transparent border-transparent text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900/70 cursor-pointer'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{tab.label}</span>
                {tab.disabled && (
                  <span className="text-[8px] font-mono leading-none text-zinc-500 truncate max-w-full">
                    Next update
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {activeTab === 'layout' && (
            <>
              {/* Presets */}
              <section className="space-y-2.5" aria-label="Layout presets">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-mono uppercase tracking-wider text-zinc-300 font-semibold">
                    Quick Presets
                  </h3>
                  {activePreset === 'custom' ? (
                    <span className="px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/45 text-[10px] font-mono font-semibold text-cyan-300">
                      Custom
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono text-zinc-400">
                      Preset active
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {PRESET_OPTIONS.map((preset) => {
                    const isSelected = activePreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          playDeskClick();
                          onApplyPreset(preset.id);
                        }}
                        aria-pressed={isSelected}
                        className={`interactive-press p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          isSelected
                            ? isAmoled
                              ? 'bg-white text-black border-white'
                              : 'bg-emerald-500/15 border-emerald-400/70 text-white shadow-[0_0_18px_-6px_rgba(52,211,153,0.45)]'
                            : `${subCardCls} text-zinc-300 hover:border-zinc-600`
                        }`}
                      >
                        <div className="text-xs font-semibold leading-tight">{preset.label}</div>
                        <div
                          className={`text-[10px] mt-0.5 leading-snug ${
                            isSelected && isAmoled ? 'text-zinc-800' : 'text-zinc-400'
                          }`}
                        >
                          {preset.subtitle}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Safety Notice */}
              <div
                className={`px-3 py-2.5 rounded-xl border flex items-start gap-2.5 text-xs ${
                  isAmoled
                    ? 'bg-black border-white/20 text-zinc-200'
                    : 'bg-emerald-950/20 border-emerald-500/30 text-emerald-200/95'
                }`}
              >
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <p className="text-[11px] font-sans leading-relaxed">
                  Hidden sections keep their saved data. Turn them back on anytime.
                </p>
              </div>

              {/* Optional Switches */}
              <section className="space-y-2" aria-label="Optional workspace sections">
                <h3 className="text-xs font-mono uppercase tracking-wider text-zinc-300 font-semibold">
                  Optional Sections
                </h3>
                <div className={`divide-y rounded-xl border overflow-hidden ${subCardCls} ${isAmoled ? 'divide-white/15' : 'divide-zinc-800/80'}`}>
                  {OPTIONAL_SWITCHES.map((item) => {
                    const isOn = layoutPrefs[item.key];
                    return (
                      <div
                        key={item.key}
                        className="px-3.5 py-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-zinc-100">{item.label}</div>
                          <p className="text-[11px] font-sans text-zinc-400 leading-snug mt-0.5">
                            {item.description}
                          </p>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={isOn}
                          aria-label={item.label}
                          onClick={() => {
                            playDeskClick();
                            onToggleSection(item.key, !isOn);
                          }}
                          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                            isOn
                              ? isAmoled
                                ? 'bg-white border-white'
                                : 'bg-emerald-500 border-emerald-400'
                              : 'bg-zinc-800 border-zinc-700'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                              isOn
                                ? isAmoled
                                  ? 'translate-x-5 bg-black'
                                  : 'translate-x-5 bg-zinc-950'
                                : 'translate-x-1 bg-zinc-400'
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Core Always-On Sections */}
              <section className="space-y-2" aria-label="Always-on core sections">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-mono uppercase tracking-wider text-zinc-400 font-semibold">
                    Core Sections
                  </h3>
                  <span className="text-[10px] font-mono text-zinc-400 flex items-center gap-1">
                    <Lock className="w-3 h-3" />
                    <span>Always on</span>
                  </span>
                </div>
                <div className={`rounded-xl border px-3.5 py-2.5 space-y-2 ${subCardCls}`}>
                  {CORE_LOCKED_SECTIONS.map((name) => (
                    <div
                      key={name}
                      className="flex items-center justify-between gap-2 text-xs text-zinc-300"
                    >
                      <span className="flex items-center gap-2">
                        <Lock className="w-3 h-3 text-zinc-500 shrink-0" />
                        <span>{name}</span>
                      </span>
                      <span className="text-[10px] font-mono text-zinc-500">Always on</span>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}

          {activeTab === 'look' && (
            <StudioDesignPicker
              inline
              currentTheme={studioTheme}
              onSelectTheme={onSelectTheme}
              currentTextStyle={studioTextStyle}
              onSelectTextStyle={onSelectTextStyle}
            />
          )}

          {activeTab === 'data' && (
            <div className="space-y-4">
              <div className={`p-4 rounded-xl border space-y-3 ${subCardCls}`}>
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-emerald-400 shrink-0" />
                  <h3 className="text-sm font-semibold text-white">
                    Local Backup, Restore &amp; Reset Schedule
                  </h3>
                </div>
                <p className="text-xs font-sans text-zinc-400 leading-relaxed">
                  All logs, XP, habits, Vault entries, and layout preferences stay inside your browser. Open the backup &amp; reset modal to download or restore a JSON archive, or manually close the day.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    onOpenResetInfo();
                  }}
                  className="interactive-press w-full py-2.5 px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-zinc-950 font-bold text-xs transition-colors cursor-pointer"
                >
                  Open Backup, Reset &amp; Data Tools
                </button>
              </div>
            </div>
          )}

          {activeTab === 'reminders' && (
            <div className={`p-4 rounded-xl border space-y-2 ${subCardCls}`}>
              <div className="flex items-center gap-2 text-zinc-300">
                <Bell className="w-4 h-4 text-zinc-400" />
                <h3 className="text-sm font-semibold">Reminders</h3>
              </div>
              <p className="text-xs font-sans text-zinc-400">
                Coming in the next update
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
