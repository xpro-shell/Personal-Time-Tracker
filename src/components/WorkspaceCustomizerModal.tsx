import {
  ArrowDown,
  ArrowUp,
  Bell,
  Briefcase,
  Check,
  LayoutGrid,
  Redo2,
  RotateCcw,
  Sparkles,
  Undo2,
  Volume2,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { playDeskClick, playEarnedChime } from '../lib/audioAlert';
import {
  DEFAULT_WORKSPACE_LAYOUT_STATE,
  SmartReminderSettings,
  WORKSPACE_PRESETS,
  WorkspaceLayoutSnapshot,
  WorkspaceLayoutState,
  WorkspaceModulesConfig,
  WorkspacePresetId,
  WorkspaceSectionKey,
} from '../lib/timetableAndWorkspace';

export interface ReminderPreviewRequest {
  kind: 'study_motivation' | 'break_return';
}

interface WorkspaceCustomizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'layout' | 'reminders';
  layoutState: WorkspaceLayoutState;
  onApplyLayoutSnapshot: (snapshot: WorkspaceLayoutSnapshot) => void;
  onUndoLayout: () => void;
  onRedoLayout: () => void;
  reminderSettings: SmartReminderSettings;
  onUpdateReminderSettings: (next: SmartReminderSettings) => void;
  onTriggerTestReminder?: (kind: 'study_motivation' | 'break_return') => void;
}

const MODULE_ITEMS: Array<{
  key: keyof WorkspaceModulesConfig;
  title: string;
  description: string;
}> = [
  {
    key: 'deskTracker',
    title: 'Desk Tracker & Elapsed Timer (01)',
    description: 'Day Login/Logout clock & active desk shift bar. Turn off to remove desk shift tracking.',
  },
  {
    key: 'lifeSection',
    title: 'Life & Leisure Drawer (Gaming, TV, Chores)',
    description: 'Left-edge slide-out drawer. Turn off for a pure work-focused environment.',
  },
  {
    key: 'timetable',
    title: 'Daily Timetable & Built-In Alerts',
    description: 'Customizable period schedule with 4 layouts and start-time reminders.',
  },
  {
    key: 'focusQuota',
    title: 'Focus Quota (6h Target)',
    description: 'Primary deep study & focus session timer and daily quota tracker.',
  },
  {
    key: 'breakBank',
    title: 'Break Bank & Alerts (2h Quota)',
    description: 'Decrementing break reserve timer and break exhaustion alerts.',
  },
  {
    key: 'sleepTracker',
    title: 'Restorative Sleep (8h Target)',
    description: 'Log overnight sleep and wake-up windows.',
  },
  {
    key: 'habitsHub',
    title: 'Practice & Habits Hub',
    description: 'Custom daily habits like music practice, gym, or reading.',
  },
  {
    key: 'progressSection',
    title: 'Activity Progress & Graphs',
    description: 'Hourly flow, weekly growth charts, and RankPulse stats.',
  },
  {
    key: 'achievementTicker',
    title: 'Achievement News Ticker',
    description: 'Moving top banner highlighting personal milestones.',
  },
];

const SECTION_LABELS: Record<WorkspaceSectionKey, string> = {
  command: 'Desk Command & Elapsed Timer',
  timetable: 'Daily Timetable & Reminders',
  triad: 'Focus Quota, Break Bank & Sleep Row',
  habits: 'Practice & Habits Hub',
  progress: 'Activity Progress & Hourly Flow',
};

export const WorkspaceCustomizerModal: React.FC<WorkspaceCustomizerModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'layout',
  layoutState,
  onApplyLayoutSnapshot,
  onUndoLayout,
  onRedoLayout,
  reminderSettings,
  onUpdateReminderSettings,
  onTriggerTestReminder,
}) => {
  const [activeTab, setActiveTab] = useState<'layout' | 'reminders'>(initialTab);
  const [notifStatus, setNotifStatus] = useState<string | null>(null);

  if (!isOpen || typeof document === 'undefined') return null;

  const toggleModule = (key: keyof WorkspaceModulesConfig) => {
    playDeskClick();
    onApplyLayoutSnapshot({
      preset: 'custom',
      modules: {
        ...layoutState.modules,
        [key]: !layoutState.modules[key],
      },
      sectionOrder: layoutState.sectionOrder,
    });
  };

  const applyPreset = (presetId: Exclude<WorkspacePresetId, 'custom'>) => {
    playEarnedChime();
    onApplyLayoutSnapshot(WORKSPACE_PRESETS[presetId].snapshot);
  };

  const moveSectionOrder = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= layoutState.sectionOrder.length) return;
    playDeskClick();
    const nextOrder = [...layoutState.sectionOrder];
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(target, 0, moved);
    onApplyLayoutSnapshot({
      preset: 'custom',
      modules: layoutState.modules,
      sectionOrder: nextOrder,
    });
  };

  const handleToggleBrowserNotifications = async () => {
    playDeskClick();
    if (reminderSettings.browserNotificationsEnabled) {
      onUpdateReminderSettings({
        ...reminderSettings,
        browserNotificationsEnabled: false,
      });
      setNotifStatus(null);
      return;
    }

    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifStatus('Browser notifications are not supported in this browser; floating in-app alerts remain active.');
      return;
    }

    if (Notification.permission === 'granted') {
      onUpdateReminderSettings({
        ...reminderSettings,
        browserNotificationsEnabled: true,
      });
      setNotifStatus('Desktop notifications enabled.');
      return;
    }

    try {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        onUpdateReminderSettings({
          ...reminderSettings,
          browserNotificationsEnabled: true,
        });
        setNotifStatus('Desktop notifications enabled.');
      } else {
        setNotifStatus('Permission declined — in-app reminder cards and sound chimes will still notify you.');
      }
    } catch {
      setNotifStatus('In-app reminder cards remain active.');
    }
  };

  const canUndo = layoutState.historyPast.length > 0;
  const canRedo = layoutState.historyFuture.length > 0;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="workspace-customizer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#111216] border border-zinc-700/80 p-5 sm:p-6 shadow-2xl space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-800 pb-4">
          <div>
            <h3
              id="workspace-customizer-title"
              className="font-display text-xl font-bold text-white"
            >
              Customize Workspace &amp; Smart Reminders
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Hide distracting sections, switch to Pure Work Focus, reorder your layout, or tune context-aware alerts. Undo anytime.
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onUndoLayout();
              }}
              disabled={!canUndo}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900 text-xs text-zinc-300 hover:text-white disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              title="Undo last layout change"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onRedoLayout();
              }}
              disabled={!canRedo}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900 text-xs text-zinc-300 hover:text-white disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              title="Redo layout change"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer ml-1"
              aria-label="Close workspace customizer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mode Switch Tabs */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-zinc-950 border border-zinc-800">
          <button
            type="button"
            onClick={() => {
              playDeskClick();
              setActiveTab('layout');
            }}
            className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'layout'
                ? 'bg-emerald-400 text-zinc-950'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Layout &amp; Focus Mode</span>
          </button>
          <button
            type="button"
            onClick={() => {
              playDeskClick();
              setActiveTab('reminders');
            }}
            className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'reminders'
                ? 'bg-cyan-400 text-zinc-950'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>Context-Aware Reminders</span>
          </button>
        </div>

        {activeTab === 'layout' ? (
          <div className="space-y-5">
            {/* 1-Click Workspace Presets */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-200">
                  1-Click Workspace Modes
                </span>
                <button
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    onApplyLayoutSnapshot(DEFAULT_WORKSPACE_LAYOUT_STATE);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Default</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(Object.keys(WORKSPACE_PRESETS) as Array<Exclude<WorkspacePresetId, 'custom'>>).map(
                  (presetKey) => {
                    const p = WORKSPACE_PRESETS[presetKey];
                    const active = layoutState.preset === presetKey;
                    return (
                      <button
                        key={presetKey}
                        type="button"
                        onClick={() => applyPreset(presetKey)}
                        className={`text-left p-3 rounded-xl border transition-all cursor-pointer space-y-1 ${
                          active
                            ? 'bg-emerald-950/35 border-emerald-400/70'
                            : 'bg-zinc-950/75 border-zinc-800 hover:border-zinc-600'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-white flex items-center gap-1.5">
                            {presetKey === 'pure_work' ? (
                              <Briefcase className="w-3.5 h-3.5 text-emerald-300" />
                            ) : (
                              <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
                            )}
                            <span>{p.name}</span>
                          </span>
                          {active && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                        </div>
                        <p className="text-[11px] text-zinc-400 leading-snug">{p.description}</p>
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            {/* Individual Module Visibility Switches */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-zinc-200 block">
                Show / Hide Individual Sections (Layout adapts automatically)
              </span>
              <div className="divide-y divide-zinc-800/80 border border-zinc-800 rounded-xl bg-zinc-950/70 overflow-hidden">
                {MODULE_ITEMS.map((item) => {
                  const enabled = layoutState.modules[item.key];
                  return (
                    <div
                      key={item.key}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-white">{item.title}</div>
                        <div className="text-[11px] text-zinc-400 leading-snug">
                          {item.description}
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        onClick={() => toggleModule(item.key)}
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                          enabled
                            ? 'bg-emerald-400 border-emerald-300'
                            : 'bg-zinc-800 border-zinc-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
                            enabled ? 'translate-x-4 bg-zinc-950' : 'translate-x-0.5 bg-zinc-400'
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Section Order */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-zinc-200 block">
                Section Vertical Order
              </span>
              <div className="space-y-1.5">
                {layoutState.sectionOrder.map((secKey, idx) => (
                  <div
                    key={secKey}
                    className="px-3 py-2 rounded-lg border border-zinc-800 bg-zinc-950/70 flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="text-zinc-200 font-medium">
                      <span className="font-mono text-zinc-500 mr-2">0{idx + 1}.</span>
                      {SECTION_LABELS[secKey]}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveSectionOrder(idx, -1)}
                        className="p-1 rounded border border-zinc-800 text-zinc-300 hover:text-white disabled:opacity-30 cursor-pointer"
                        title="Move section up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === layoutState.sectionOrder.length - 1}
                        onClick={() => moveSectionOrder(idx, 1)}
                        className="p-1 rounded border border-zinc-800 text-zinc-300 hover:text-white disabled:opacity-30 cursor-pointer"
                        title="Move section down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Master Smart Reminders Switch */}
            <div className="p-3.5 rounded-xl border border-zinc-800 bg-zinc-950/80 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-white">
                  Smart Session &amp; Break Coach
                </div>
                <div className="text-[11px] text-zinc-400">
                  Understands whether you are studying or on a break, delivering motivation or reminding you to resume work.
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={reminderSettings.enabled}
                onClick={() => {
                  playDeskClick();
                  onUpdateReminderSettings({
                    ...reminderSettings,
                    enabled: !reminderSettings.enabled,
                  });
                }}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                  reminderSettings.enabled
                    ? 'bg-cyan-400 border-cyan-300'
                    : 'bg-zinc-800 border-zinc-700'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
                    reminderSettings.enabled
                      ? 'translate-x-4 bg-zinc-950'
                      : 'translate-x-0.5 bg-zinc-400'
                  }`}
                />
              </button>
            </div>

            {/* Study Motivation Interval */}
            <div className="p-3.5 rounded-xl border border-zinc-800 bg-zinc-950/70 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-emerald-300">
                    Study / Habit Motivation Check-In
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    Sends an encouraging focus boost after a sustained block so you keep momentum.
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[0, 25, 45, 60, 90].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      onUpdateReminderSettings({
                        ...reminderSettings,
                        studyMotivationMinutes: mins,
                      });
                    }}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-mono cursor-pointer ${
                      reminderSettings.studyMotivationMinutes === mins
                        ? 'bg-emerald-400 text-zinc-950 border-emerald-300 font-bold'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                    }`}
                  >
                    {mins === 0 ? 'Off' : `Every ${mins}m`}
                  </button>
                ))}
              </div>
            </div>

            {/* Break Return-to-Work Interval */}
            <div className="p-3.5 rounded-xl border border-zinc-800 bg-zinc-950/70 space-y-2">
              <div>
                <div className="text-xs font-semibold text-amber-300">
                  Break Return-to-Work Reminder
                </div>
                <div className="text-[11px] text-zinc-400">
                  Remembers what you were doing before starting Break and nudges you with a 1-click resume button.
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[0, 5, 10, 15, 20, 30].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      onUpdateReminderSettings({
                        ...reminderSettings,
                        breakReturnMinutes: mins,
                      });
                    }}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-mono cursor-pointer ${
                      reminderSettings.breakReturnMinutes === mins
                        ? 'bg-amber-400 text-zinc-950 border-amber-300 font-bold'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                    }`}
                  >
                    {mins === 0 ? 'Off' : `${mins}m`}
                  </button>
                ))}
              </div>
            </div>

            {/* Idle Desk Nudge */}
            <div className="p-3.5 rounded-xl border border-zinc-800 bg-zinc-950/70 space-y-2">
              <div>
                <div className="text-xs font-semibold text-zinc-200">
                  Idle Desk Nudge (Logged in with no active timer)
                </div>
                <div className="text-[11px] text-zinc-400">
                  Gentle reminder if Desk is open for a gap without starting Study, Habit, or Break.
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[0, 15, 20, 30, 45].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      onUpdateReminderSettings({
                        ...reminderSettings,
                        idleDeskNudgeMinutes: mins,
                      });
                    }}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-mono cursor-pointer ${
                      reminderSettings.idleDeskNudgeMinutes === mins
                        ? 'bg-cyan-400 text-zinc-950 border-cyan-300 font-bold'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                    }`}
                  >
                    {mins === 0 ? 'Off' : `${mins}m`}
                  </button>
                ))}
              </div>
            </div>

            {/* Timetable Alerts + Sound + Browser Notifications */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  onUpdateReminderSettings({
                    ...reminderSettings,
                    timetableAlertsEnabled: !reminderSettings.timetableAlertsEnabled,
                  });
                }}
                className={`p-3 rounded-xl border text-left cursor-pointer ${
                  reminderSettings.timetableAlertsEnabled
                    ? 'bg-cyan-950/30 border-cyan-400/50 text-white'
                    : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                }`}
              >
                <div className="text-xs font-semibold flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5 text-cyan-300" />
                  <span>Timetable Alerts</span>
                </div>
                <div className="text-[11px] text-zinc-400 mt-1">
                  {reminderSettings.timetableAlertsEnabled ? 'Active for periods' : 'Muted'}
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  onUpdateReminderSettings({
                    ...reminderSettings,
                    soundEnabled: !reminderSettings.soundEnabled,
                  });
                }}
                className={`p-3 rounded-xl border text-left cursor-pointer ${
                  reminderSettings.soundEnabled
                    ? 'bg-emerald-950/30 border-emerald-400/50 text-white'
                    : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                }`}
              >
                <div className="text-xs font-semibold flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Audio Chimes</span>
                </div>
                <div className="text-[11px] text-zinc-400 mt-1">
                  {reminderSettings.soundEnabled ? 'Soft chime on alert' : 'Silent visual only'}
                </div>
              </button>

              <button
                type="button"
                onClick={handleToggleBrowserNotifications}
                className={`p-3 rounded-xl border text-left cursor-pointer ${
                  reminderSettings.browserNotificationsEnabled
                    ? 'bg-violet-950/30 border-violet-400/50 text-white'
                    : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                }`}
              >
                <div className="text-xs font-semibold flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-violet-300" />
                  <span>Desktop Popups</span>
                </div>
                <div className="text-[11px] text-zinc-400 mt-1">
                  {reminderSettings.browserNotificationsEnabled ? 'Enabled' : 'Click to enable'}
                </div>
              </button>
            </div>

            {notifStatus && (
              <p className="text-[11px] text-cyan-300 bg-cyan-950/30 border border-cyan-500/30 rounded-lg px-3 py-2">
                {notifStatus}
              </p>
            )}

            {/* Instant Preview Triggers */}
            {onTriggerTestReminder && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800">
                <span className="text-[11px] text-zinc-400">Preview how smart reminders appear:</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onTriggerTestReminder('study_motivation')}
                    className="px-2.5 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-950/30 text-xs text-emerald-200 hover:bg-emerald-950/60 cursor-pointer"
                  >
                    Test Study Boost
                  </button>
                  <button
                    type="button"
                    onClick={() => onTriggerTestReminder('break_return')}
                    className="px-2.5 py-1.5 rounded-lg border border-amber-500/40 bg-amber-950/30 text-xs text-amber-200 hover:bg-amber-950/60 cursor-pointer"
                  >
                    Test Break Return
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-end pt-2 border-t border-zinc-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-white text-black hover:bg-zinc-200 text-xs font-bold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
