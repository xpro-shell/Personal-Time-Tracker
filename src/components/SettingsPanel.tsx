import {
  Archive,
  ArrowDown,
  ArrowUp,
  Bell,
  Bot,
  CalendarClock,
  ChevronDown,
  Clock,
  Database,
  Download,
  Gamepad2,
  GripVertical,
  Layers,
  LayoutGrid,
  Lock,
  Moon,
  Palette,
  PanelTop,
  Play,
  Radio,
  RotateCcw,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { Reorder, useDragControls } from 'motion/react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocalProfile } from '../context/LocalProfileContext';
import {
  AppTabId,
  DEFAULT_SECTION_ORDER,
  DeskSectionId,
  getActiveLayoutPreset,
  HomeSectionId,
  LayoutPrefs,
  LayoutPresetId,
  LayoutSectionKey,
  SECTION_ORDER_PRESETS,
} from '../hooks/useLayoutPrefs';
import {
  importShortAudioClip,
  playDeskClick,
  playIntroPreset,
  playReminderPreset,
  playTapPreset,
} from '../lib/audioAlert';
import { detectPopOutCapability } from '../lib/clockTools';
import {
  COMMON_TIME_ZONES,
  getDesktopNotificationSupport,
  getTimePartsInZone,
  openOrUpdateReminderPopOut,
  resolveEffectiveTimeZone,
  tryDispatchDesktopNotification,
} from '../lib/desktopNotifications';
import {
  getElectronDesktop,
  validateOptionalAiServerUrl,
} from '../lib/electronBridge';
import { exportAllLocalData, importAllLocalData } from '../lib/localDb';
import {
  formatJoinedSince,
  measureLocalSoftwareSize,
} from '../lib/softwareMetrics';
import {
  IntroSoundPreset,
  isValidHHMM,
  ReminderSoundPreset,
  SmartReminderSettings,
  TapSoundPreset,
} from '../lib/timetableAndWorkspace';
import { StudioTextStyleId, StudioThemeId } from '../types/tracker';
import { ReminderPreviewKind } from './SmartReminderOverlay';
import { StudioDesignPicker } from './StudioDesignPicker';

export type SettingsTabId = 'layout' | 'look' | 'data' | 'reminders' | 'games';

interface SettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: SettingsTabId;
  layoutPrefs: LayoutPrefs;
  onToggleSection: (key: LayoutSectionKey, nextValue: boolean) => void;
  onReorderSections: (visibleOrder: HomeSectionId[]) => void;
  onReorderTabs: (visibleOrder: AppTabId[]) => void;
  onResetLayoutOrder: () => void;
  onApplyPreset: (presetId: LayoutPresetId) => void;
  onToggleVaultAutoSummarize?: (enabled: boolean) => void;
  studioTheme: StudioThemeId;
  onSelectTheme: (theme: StudioThemeId) => void;
  studioTextStyle: StudioTextStyleId;
  onSelectTextStyle: (style: StudioTextStyleId) => void;
  onOpenTutorial?: () => void;
  reminderSettings: SmartReminderSettings;
  onUpdateReminderSettings: (next: SmartReminderSettings) => void;
  onPreviewReminder: (kind: ReminderPreviewKind) => void;
  isBlockingModalOpen?: boolean;
}

const PRESET_OPTIONS: Array<{
  id: LayoutPresetId;
  label: string;
  subtitle: string;
}> = [
  { id: 'everything', label: 'Everything', subtitle: 'All 9 sections on' },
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
    label: 'Desk Presence',
    description: '01 Desk Presence timer (sitting & working time), Login/Logout, and Fix Session.',
  },
  {
    key: 'timetable',
    label: 'Timetable',
    description: 'Daily schedule timeline, day blocks, weekly grid, and focus queue.',
  },
  {
    key: 'tasks',
    label: 'Tasks',
    description: 'Homepage Today Focus card. The Tasks tab stays in the top bar.',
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
    description: 'Habits cards and habit progress filters.',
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
    label: 'RankPulse AI (Coming soon)',
    description: 'Future AI insights powered by your own API key in Settings > Data — Coming soon.',
  },
];

const CORE_LOCKED_SECTIONS = [
  'Study Focus',
  'Inline Card Controls',
  'Progress & Graphs',
  'Vault of Lost Time',
  'Previous Day Balance banner',
];

interface DraggableOrderRowProps<T extends string> {
  value: T;
  index: number;
  total: number;
  label: string;
  isHidden?: boolean;
  showIndex?: boolean;
  onMove: (delta: -1 | 1) => void;
  isPearl?: boolean;
}

function DraggableOrderRow<T extends string>({
  value,
  index,
  total,
  label,
  isHidden = false,
  showIndex = false,
  onMove,
  isPearl = false,
}: DraggableOrderRowProps<T>) {
  const dragControls = useDragControls();

  return (
    <Reorder.Item
      value={value}
      dragListener={false}
      dragControls={dragControls}
      transition={{ type: 'spring', stiffness: 450, damping: 34 }}
      whileDrag={{ scale: 1.015 }}
      className={`px-3 py-2 flex items-center justify-between gap-2 select-none bg-transparent ${
        isHidden ? 'opacity-55' : ''
      }`}
    >
      <div
        className="flex items-center gap-2 min-w-0 flex-1"
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse') {
            dragControls.start(e);
          }
        }}
      >
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            dragControls.start(e);
          }}
          aria-label={`Drag ${label} to reorder`}
          title="Drag to reorder"
          className="p-1 -ml-1 rounded text-zinc-500 hover:text-white cursor-grab active:cursor-grabbing touch-none shrink-0"
        >
          <GripVertical className="w-3.5 h-3.5" />
        </button>
        {showIndex && (
          <span className="text-[11px] font-mono font-bold text-emerald-400 w-5 shrink-0 tabular-nums">
            {String(index + 1).padStart(2, '0')}.
          </span>
        )}
        <span className="text-xs font-medium text-zinc-100 truncate">{label}</span>
        {isHidden && (
          <span
            className={`text-[10px] font-mono px-1.5 py-0.5 rounded border shrink-0 ${
              isPearl
                ? 'bg-[#f5ebf0] border-[#e6d3dc] text-[#5b3f50]'
                : 'bg-zinc-900 border-zinc-800 text-zinc-400'
            }`}
          >
            Hidden
          </span>
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          disabled={index === 0}
          onClick={(e) => {
            e.stopPropagation();
            onMove(-1);
          }}
          aria-label={`Move ${label} up`}
          className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
        >
          <ArrowUp className="w-3 h-3" />
        </button>
        <button
          type="button"
          disabled={index === total - 1}
          onClick={(e) => {
            e.stopPropagation();
            onMove(1);
          }}
          aria-label={`Move ${label} down`}
          className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
        >
          <ArrowDown className="w-3 h-3" />
        </button>
      </div>
    </Reorder.Item>
  );
}

interface SettingsDropdownCardProps {
  title: string;
  subtitle: string;
  badge?: string;
  icon: React.ReactNode;
  isOpen: boolean;
  onToggle: () => void;
  subCardCls: string;
  isPearl?: boolean;
  isAmoled?: boolean;
  children: React.ReactNode;
}

const SettingsDropdownCard: React.FC<SettingsDropdownCardProps> = ({
  title,
  subtitle,
  badge,
  icon,
  isOpen,
  onToggle,
  subCardCls,
  isPearl = false,
  isAmoled = false,
  children,
}) => {
  const dividerCls = isPearl
    ? 'border-[#f0e2e9]'
    : isAmoled
    ? 'border-white/15'
    : 'border-zinc-800/80';

  return (
    <div className={`rounded-xl border overflow-hidden transition-colors ${subCardCls}`}>
      <button
        type="button"
        onClick={() => {
          playDeskClick();
          onToggle();
        }}
        aria-expanded={isOpen}
        className={`w-full px-3.5 py-3 flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer ${
          isPearl
            ? 'hover:bg-[#f5ebf0]/70'
            : isAmoled
            ? 'hover:bg-white/5'
            : 'hover:bg-zinc-900/45'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${
              isPearl
                ? 'bg-[#ffffff] border-[#e6d3dc] text-[#be123c]'
                : isAmoled
                ? 'bg-black border-white/25 text-white'
                : 'bg-zinc-900/90 border-zinc-800 text-emerald-400'
            }`}
          >
            {icon}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-zinc-100 truncate">{title}</div>
            <div className="text-[11px] font-sans text-zinc-400 truncate">{subtitle}</div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {badge && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-mono border ${
                isPearl
                  ? 'bg-[#f5ebf0] border-[#e6d3dc] text-[#5b3f50]'
                  : isAmoled
                  ? 'bg-black border-white/25 text-zinc-200'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-300'
              }`}
            >
              {badge}
            </span>
          )}
          <ChevronDown
            className={`w-4 h-4 text-zinc-400 transition-transform duration-200 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </div>
      </button>

      {isOpen && <div className={`border-t p-3.5 space-y-3 ${dividerCls}`}>{children}</div>}
    </div>
  );
};

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  isOpen,
  onClose,
  initialTab,
  layoutPrefs,
  onToggleSection,
  onReorderSections,
  onReorderTabs,
  onResetLayoutOrder,
  onApplyPreset,
  onToggleVaultAutoSummarize,
  studioTheme,
  onSelectTheme,
  studioTextStyle,
  onSelectTextStyle,
  onOpenTutorial,
  reminderSettings,
  onUpdateReminderSettings,
  onPreviewReminder,
  isBlockingModalOpen = false,
}) => {
  const { profile } = useLocalProfile();
  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab || 'layout');
  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({
    reminderChannels: true,
  });
  const toggleMenu = (key: string) =>
    setOpenMenus((prev) => ({ ...prev, [key]: !prev[key] }));
  const [softwareSizeLabel, setSoftwareSizeLabel] = useState<string>('—');
  const [softwareSizeDetail, setSoftwareSizeDetail] = useState<string>(
    'Actual local storage & app cache used in this browser'
  );
  const [backupStatus, setBackupStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [isBackupBusy, setIsBackupBusy] = useState(false);
  const [notifExplanation, setNotifExplanation] = useState<string | null>(null);
  const [soundImportNotice, setSoundImportNotice] = useState<string | null>(null);
  const [soundImportError, setSoundImportError] = useState<string | null>(null);
  const electron = getElectronDesktop();
  const [desktopTrayEnabled, setDesktopTrayEnabled] = useState(false);
  const [desktopAiServerUrl, setDesktopAiServerUrl] = useState('');
  const [desktopPrefsStatus, setDesktopPrefsStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const backupFileInputRef = useRef<HTMLInputElement>(null);
  const reminderFileRef = useRef<HTMLInputElement>(null);
  const tapFileRef = useRef<HTMLInputElement>(null);
  const introFileRef = useRef<HTMLInputElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen || !electron) return;
    let active = true;
    void electron.getPreferences().then((prefs) => {
      if (!active) return;
      setDesktopTrayEnabled(Boolean(prefs.trayEnabled));
      setDesktopAiServerUrl(prefs.aiServerUrl || '');
    });
    return () => {
      active = false;
    };
  }, [isOpen, electron]);

  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    void measureLocalSoftwareSize().then((res) => {
      if (!cancelled) {
        setSoftwareSizeLabel(res.label);
        setSoftwareSizeDetail(res.detail);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isOpen, backupStatus]);

  const joinedSinceLabel = useMemo(
    () => formatJoinedSince(profile.createdAt),
    [profile.createdAt]
  );

  const activePreset = getActiveLayoutPreset(layoutPrefs);
  const isCosmic = studioTheme === 'cosmic';
  const isAmoled = studioTheme === 'amoled';
  const isPearl = studioTheme === 'pearl';

  const handleImportAudioFile = async (
    file: File | undefined,
    target: 'reminder' | 'tap' | 'intro'
  ) => {
    if (!file) return;
    setSoundImportNotice(null);
    setSoundImportError(null);
    try {
      const maxSecs = target === 'intro' ? 5.0 : 4.0;
      const { clip, wasTrimmed, originalDurationSec } = await importShortAudioClip(file, maxSecs);
      if (target === 'reminder') {
        onUpdateReminderSettings({
          ...reminderSettings,
          soundEnabled: true,
          reminderSound: 'custom',
          customReminderSound: clip,
        });
        playReminderPreset('custom', clip, 'timetable');
      } else if (target === 'tap') {
        onUpdateReminderSettings({
          ...reminderSettings,
          tapSound: 'custom',
          customTapSound: clip,
        });
        playTapPreset('custom', clip);
      } else {
        onUpdateReminderSettings({
          ...reminderSettings,
          introSound: 'custom',
          customIntroSound: clip,
        });
        playIntroPreset('custom', clip);
      }
      setSoundImportNotice(
        wasTrimmed
          ? `Imported "${clip.name}" (trimmed from ${originalDurationSec}s to ${clip.durationSec}s max).`
          : `Imported "${clip.name}" (${clip.durationSec}s).`
      );
    } catch (err) {
      setSoundImportError(
        err instanceof Error ? err.message : 'Could not import audio clip.'
      );
    }
  };

  const notifSupport = getDesktopNotificationSupport();

  const sendDesktopNotificationCheck = async (title: string, body: string) => {
    const res = await tryDispatchDesktopNotification({
      id: `desktop_test_${Date.now()}`,
      dedupKey: `desktop_test_${Date.now()}`,
      title,
      body,
      kind: 'timetable_period',
      routeTarget: { tab: 'desk', sectionId: 'section-study' },
      renotify: true,
    });
    if (res.status === 'dispatched') {
      setNotifExplanation(
        'Sent native desktop notification. If your OS hides banners, check system Focus / Do Not Disturb settings.'
      );
    } else if (res.reason) {
      setNotifExplanation(res.reason);
    } else {
      setNotifExplanation(getDesktopNotificationSupport().setupHelp);
    }
  };

  const handleToggleBrowserNotifications = async () => {
    playDeskClick();
    setNotifExplanation(null);
    if (reminderSettings.browserNotificationsEnabled) {
      onUpdateReminderSettings({
        ...reminderSettings,
        browserNotificationsEnabled: false,
      });
      return;
    }

    if (electron) {
      onUpdateReminderSettings({
        ...reminderSettings,
        browserNotificationsEnabled: true,
      });
      await sendDesktopNotificationCheck(
        'Desktop alerts active',
        'Reminders will appear using your operating system native notifications.'
      );
      return;
    }

    if (typeof window === 'undefined' || !('Notification' in window)) {
      onUpdateReminderSettings({
        ...reminderSettings,
        browserNotificationsEnabled: false,
      });
      setNotifExplanation(getDesktopNotificationSupport().setupHelp);
      return;
    }

    try {
      let perm = Notification.permission;
      if (perm === 'default') {
        perm = await Notification.requestPermission();
      }
      if (perm === 'granted') {
        onUpdateReminderSettings({
          ...reminderSettings,
          browserNotificationsEnabled: true,
        });
        await sendDesktopNotificationCheck(
          'Desktop alerts active',
          'Reminders will appear via your operating system notifications.'
        );
      } else {
        onUpdateReminderSettings({
          ...reminderSettings,
          browserNotificationsEnabled: false,
        });
        setNotifExplanation(getDesktopNotificationSupport().setupHelp);
      }
    } catch {
      onUpdateReminderSettings({
        ...reminderSettings,
        browserNotificationsEnabled: false,
      });
      setNotifExplanation(
        'Could not enable desktop notifications in this view. Open in your own browser tab or keep using in-app / floating pop-out reminders.'
      );
    }
  };

  const handleTestDesktopNotificationNow = async () => {
    playDeskClick();
    setNotifExplanation(null);

    if (electron) {
      if (!reminderSettings.browserNotificationsEnabled) {
        onUpdateReminderSettings({
          ...reminderSettings,
          browserNotificationsEnabled: true,
        });
      }
      await sendDesktopNotificationCheck(
        'Sample Desktop Reminder',
        'Native desktop notifications are active for Personal Time Tracker.'
      );
      return;
    }

    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifExplanation(getDesktopNotificationSupport().setupHelp);
      return;
    }

    try {
      let perm = Notification.permission;
      if (perm === 'default') {
        perm = await Notification.requestPermission();
      }
      if (perm === 'granted') {
        if (!reminderSettings.browserNotificationsEnabled) {
          onUpdateReminderSettings({
            ...reminderSettings,
            browserNotificationsEnabled: true,
          });
        }
        await openOrUpdateReminderPopOut({
          id: `desktop_sample_${Date.now()}`,
          kind: 'timetable_period',
          title: 'Sample Desktop Reminder',
          message: 'Reminders pop out on desktop on their own without needing the clock widget.',
          actionLabel: 'Open Desk',
          routeTarget: { tab: 'desk', sectionId: 'section-study' },
        });
        await sendDesktopNotificationCheck(
          'Sample Desktop Reminder',
          'Desktop notifications are working for your Personal Time Tracker.'
        );
      } else {
        setNotifExplanation(getDesktopNotificationSupport().setupHelp);
      }
    } catch {
      setNotifExplanation(getDesktopNotificationSupport().setupHelp);
    }
  };

  const handleToggleDesktopTray = async () => {
    if (!electron) return;
    playDeskClick();
    setDesktopPrefsStatus(null);
    const nextTray = !desktopTrayEnabled;
    const saved = await electron.updatePreferences({ trayEnabled: nextTray });
    setDesktopTrayEnabled(Boolean(saved.trayEnabled));
    setDesktopPrefsStatus({
      type: 'success',
      message: saved.trayEnabled
        ? 'Tray Mode enabled: closing the main window hides it in your system tray.'
        : 'Tray Mode disabled: closing the main window quits the app completely.',
    });
  };

  const handleSaveDesktopAiUrl = async () => {
    if (!electron) return;
    playDeskClick();
    setDesktopPrefsStatus(null);
    const check = validateOptionalAiServerUrl(desktopAiServerUrl);
    if (!check.ok) {
      setDesktopPrefsStatus({ type: 'error', message: check.error });
      return;
    }
    const saved = await electron.updatePreferences({ aiServerUrl: check.url });
    setDesktopAiServerUrl(saved.aiServerUrl || '');
    setDesktopPrefsStatus({
      type: 'success',
      message: saved.aiServerUrl
        ? `Saved hosted AI server URL (${saved.aiServerUrl}).`
        : 'Cleared hosted AI server URL. RankPulse uses its built-in offline engine.',
    });
  };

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

  const surfaceCls = isPearl
    ? 'bg-[#ffffff] border-[#e6d3dc] text-[#2b1624]'
    : isAmoled
    ? 'bg-black border-white/25 text-white'
    : isCosmic
    ? 'bg-[#060916]/95 backdrop-blur-xl border-violet-400/35 text-zinc-100'
    : 'bg-[#111216] border-zinc-800 text-zinc-100';

  const subCardCls = isPearl
    ? 'bg-[#fbf7f9] border-[#e6d3dc]'
    : isAmoled
    ? 'bg-black border-white/20'
    : isCosmic
    ? 'bg-[#0a0f22]/85 border-indigo-400/20'
    : 'bg-zinc-950/80 border-zinc-800/90';

  return (
    <div
      className="fixed inset-0 z-[65] bg-black/75 backdrop-blur-xs flex items-end sm:items-stretch sm:justify-end animate-in fade-in duration-150"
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
            isPearl
              ? 'border-[#f0e2e9]'
              : isAmoled
              ? 'border-white/18'
              : isCosmic
              ? 'border-violet-400/20'
              : 'border-zinc-800/80'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`p-2 rounded-xl border shrink-0 ${
                isPearl
                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                  : isAmoled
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
          className={`px-3 sm:px-4 py-2.5 border-b grid grid-cols-5 gap-1 shrink-0 ${
            isPearl
              ? 'bg-[#fbf7f9] border-[#f0e2e9]'
              : isAmoled
              ? 'bg-black border-white/15'
              : isCosmic
              ? 'bg-[#040610]/80 border-violet-400/20'
              : 'bg-zinc-950/70 border-zinc-800/80'
          }`}
        >
          {(
            [
              { id: 'layout' as const, label: 'Layout', icon: LayoutGrid },
              { id: 'look' as const, label: 'Look', icon: Palette },
              { id: 'data' as const, label: 'Data', icon: Database },
              { id: 'reminders' as const, label: 'Reminders', icon: Bell },
              { id: 'games' as const, label: 'Games', icon: Gamepad2 },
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
                onClick={() => {
                  playDeskClick();
                  setActiveTab(tab.id);
                }}
                className={`flex flex-col items-center justify-center gap-1 px-1.5 py-2 rounded-xl text-[10px] sm:text-[11px] font-medium border transition-all cursor-pointer ${
                  isSelected
                    ? isPearl
                      ? 'bg-[#be123c] text-[#ffffff] border-[#be123c] font-semibold shadow-xs'
                      : isAmoled
                      ? 'bg-white text-black border-white font-bold'
                      : 'bg-emerald-500/15 border-emerald-400/60 text-emerald-200 font-semibold'
                    : isPearl
                    ? 'bg-transparent border-transparent text-[#5b3f50] hover:text-[#2b1624] hover:bg-[#f5ebf0]'
                    : 'bg-transparent border-transparent text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900/70'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate max-w-full">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {activeTab === 'layout' && (
            <div className="space-y-3">
              {/* Quick Presets */}
              <section className="space-y-2.5 pb-1" aria-label="Layout presets">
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
                            ? isPearl
                              ? 'bg-[#fff1f2] border-[#e11d48] text-[#9f1239]'
                              : isAmoled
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

              {/* 1. Homepage Section Order (Collapsible Dropdown) */}
              {(() => {
                const sectionLabels: Record<DeskSectionId, string> = {
                  command: 'Desk Presence & Controls',
                  timetable: 'Timetable',
                  tasks: 'Tasks',
                  focus: 'Focus, Break & Sleep',
                  habits: 'Habits',
                  timeline: 'Progress & Graphs',
                };
                const isSectionHidden = (id: DeskSectionId): boolean => {
                  if (id === 'command') return !layoutPrefs.deskTimer;
                  if (id === 'timetable') return !layoutPrefs.timetable;
                  if (id === 'tasks') return !layoutPrefs.tasks;
                  if (id === 'habits') return !layoutPrefs.habits;
                  return false;
                };
                const allSections =
                  layoutPrefs.sectionOrder.length === DEFAULT_SECTION_ORDER.length
                    ? layoutPrefs.sectionOrder
                    : DEFAULT_SECTION_ORDER;

                const moveSec = (idx: number, delta: -1 | 1) => {
                  const target = idx + delta;
                  if (target < 0 || target >= allSections.length) return;
                  const next = [...allSections];
                  const [moved] = next.splice(idx, 1);
                  next.splice(target, 0, moved);
                  playDeskClick();
                  onReorderSections(next);
                };

                return (
                  <SettingsDropdownCard
                    title="Homepage Section Order"
                    subtitle="Arrange cards & quick-order presets"
                    badge={`${allSections.length} sections`}
                    icon={<Layers className="w-3.5 h-3.5" />}
                    isOpen={!!openMenus.homepageOrder}
                    onToggle={() => toggleMenu('homepageOrder')}
                    subCardCls={subCardCls}
                    isPearl={isPearl}
                    isAmoled={isAmoled}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-sans text-zinc-400">
                        Drag handle or use arrows. Hidden sections keep their slot.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          playDeskClick();
                          onResetLayoutOrder();
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-zinc-800 bg-zinc-950 text-[10px] font-mono text-zinc-300 hover:text-white cursor-pointer shrink-0 whitespace-nowrap"
                        title="Reset section order to default"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'tracker_first' as const, label: 'Tracker first' },
                          { id: 'planner_first' as const, label: 'Planner first' },
                          { id: 'tasks_first' as const, label: 'Tasks first' },
                        ] as const
                      ).map((preset) => {
                        const presetOrder = SECTION_ORDER_PRESETS[preset.id];
                        const isActiveOrder =
                          layoutPrefs.sectionOrder.length === presetOrder.length &&
                          layoutPrefs.sectionOrder.every((id, i) => id === presetOrder[i]);
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              playDeskClick();
                              onReorderSections([...presetOrder]);
                            }}
                            aria-pressed={isActiveOrder}
                            className={`px-2 py-1.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap truncate ${
                              isActiveOrder
                                ? isPearl
                                  ? 'bg-[#fff1f2] border-[#e11d48] text-[#9f1239] font-semibold'
                                  : isAmoled
                                  ? 'bg-white text-black border-white font-bold'
                                  : 'bg-emerald-500/15 border-emerald-400/70 text-emerald-200 font-semibold'
                                : `${subCardCls} text-zinc-300 hover:border-zinc-600`
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>

                    <Reorder.Group
                      axis="y"
                      values={allSections}
                      onReorder={(nextOrder) => onReorderSections(nextOrder)}
                      className={`rounded-xl border divide-y overflow-hidden ${subCardCls} ${
                        isPearl
                          ? 'divide-[#f0e2e9]'
                          : isAmoled
                          ? 'divide-white/15'
                          : 'divide-zinc-800/80'
                      }`}
                    >
                      {allSections.map((secId, idx) => (
                        <DraggableOrderRow
                          key={secId}
                          value={secId}
                          index={idx}
                          total={allSections.length}
                          label={sectionLabels[secId]}
                          isHidden={isSectionHidden(secId)}
                          showIndex
                          isPearl={isPearl}
                          onMove={(delta) => moveSec(idx, delta)}
                        />
                      ))}
                    </Reorder.Group>
                  </SettingsDropdownCard>
                );
              })()}

              {/* 2. Top Bar Navigation (Collapsible Dropdown) */}
              {(() => {
                const tabLabels: Record<AppTabId, string> = {
                  desk: 'Homepage',
                  timeline: 'Progress & Graphs',
                  timetable: 'Timetable & Focus',
                  tasks: 'Tasks',
                  achievements: 'Achievements',
                  vault: 'Vault of Lost Time',
                  screentime: 'Screen Time (Coming Soon)',
                };
                const visibleTabs = layoutPrefs.tabOrder.filter((id) => {
                  if (id === 'achievements') return layoutPrefs.achievements;
                  return true;
                });

                const moveTab = (idx: number, delta: -1 | 1) => {
                  const target = idx + delta;
                  if (target < 0 || target >= visibleTabs.length) return;
                  const next = [...visibleTabs];
                  const [moved] = next.splice(idx, 1);
                  next.splice(target, 0, moved);
                  playDeskClick();
                  onReorderTabs(next);
                };

                return (
                  <SettingsDropdownCard
                    title="Top Bar Navigation"
                    subtitle="Reorder tabs in the top navigation bar"
                    badge={`${visibleTabs.length} tabs`}
                    icon={<PanelTop className="w-3.5 h-3.5" />}
                    isOpen={!!openMenus.topBar}
                    onToggle={() => toggleMenu('topBar')}
                    subCardCls={subCardCls}
                    isPearl={isPearl}
                    isAmoled={isAmoled}
                  >
                    <Reorder.Group
                      axis="y"
                      values={visibleTabs}
                      onReorder={onReorderTabs}
                      className={`rounded-xl border divide-y overflow-hidden ${subCardCls} ${
                        isPearl
                          ? 'divide-[#f0e2e9]'
                          : isAmoled
                          ? 'divide-white/15'
                          : 'divide-zinc-800/80'
                      }`}
                    >
                      {visibleTabs.map((tabId, idx) => (
                        <DraggableOrderRow
                          key={tabId}
                          value={tabId}
                          index={idx}
                          total={visibleTabs.length}
                          label={tabLabels[tabId]}
                          isPearl={isPearl}
                          onMove={(delta) => moveTab(idx, delta)}
                        />
                      ))}
                    </Reorder.Group>
                  </SettingsDropdownCard>
                );
              })()}

              {/* 3. Workspace Modules (Collapsible Dropdown) */}
              {(() => {
                const enabledCount = OPTIONAL_SWITCHES.filter((item) => layoutPrefs[item.key]).length;
                return (
                  <SettingsDropdownCard
                    title="Workspace Modules"
                    subtitle="Show or hide optional cards & tools"
                    badge={`${enabledCount}/${OPTIONAL_SWITCHES.length} on`}
                    icon={<SlidersHorizontal className="w-3.5 h-3.5" />}
                    isOpen={!!openMenus.workspaceModules}
                    onToggle={() => toggleMenu('workspaceModules')}
                    subCardCls={subCardCls}
                    isPearl={isPearl}
                    isAmoled={isAmoled}
                  >
                    <div
                      className={`px-3 py-2 rounded-xl border flex items-start gap-2 text-xs ${
                        isPearl
                          ? 'bg-[#fff1f2] border-[#fecdd3] text-[#881337]'
                          : isAmoled
                          ? 'bg-black border-white/20 text-zinc-200'
                          : 'bg-emerald-950/20 border-emerald-500/30 text-emerald-200/95'
                      }`}
                    >
                      <ShieldCheck
                        className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                          isPearl ? 'text-[#be123c]' : 'text-emerald-400'
                        }`}
                      />
                      <p className="text-[11px] font-sans leading-relaxed">
                        Hidden modules keep their saved data. Re-enable anytime.
                      </p>
                    </div>

                    <div
                      className={`divide-y rounded-xl border overflow-hidden ${subCardCls} ${
                        isPearl
                          ? 'divide-[#f0e2e9]'
                          : isAmoled
                          ? 'divide-white/15'
                          : 'divide-zinc-800/80'
                      }`}
                    >
                      {OPTIONAL_SWITCHES.map((item) => {
                        const isOn = layoutPrefs[item.key];
                        return (
                          <div
                            key={item.key}
                            className="px-3 py-2.5 flex items-center justify-between gap-3"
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
                                  ? isPearl
                                    ? 'bg-[#be123c] border-[#be123c]'
                                    : isAmoled
                                    ? 'bg-white border-white'
                                    : 'bg-emerald-500 border-emerald-400'
                                  : isPearl
                                  ? 'bg-[#e6d3dc] border-[#d6bcc8]'
                                  : 'bg-zinc-800 border-zinc-700'
                              }`}
                            >
                              <span
                                className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                                  isOn
                                    ? isPearl
                                      ? 'translate-x-5 bg-[#ffffff] shadow-xs'
                                      : isAmoled
                                      ? 'translate-x-5 bg-black'
                                      : 'translate-x-5 bg-zinc-950'
                                    : isPearl
                                    ? 'translate-x-1 bg-[#ffffff] shadow-xs'
                                    : 'translate-x-1 bg-zinc-400'
                                }`}
                              />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </SettingsDropdownCard>
                );
              })()}

              {/* 4. Core Always-On Modules (Collapsible Dropdown) */}
              <SettingsDropdownCard
                title="Always-On Core Modules"
                subtitle="Essential tracker cards that stay active"
                badge={`${CORE_LOCKED_SECTIONS.length} locked`}
                icon={<Lock className="w-3.5 h-3.5" />}
                isOpen={!!openMenus.coreModules}
                onToggle={() => toggleMenu('coreModules')}
                subCardCls={subCardCls}
                isPearl={isPearl}
                isAmoled={isAmoled}
              >
                <div className="space-y-2">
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
              </SettingsDropdownCard>
            </div>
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
            <div className="space-y-3">
              {/* Primary Action: Local Backup & Restore */}
              <div className={`p-4 rounded-xl border space-y-3 ${subCardCls}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Database className="w-4 h-4 text-emerald-400 shrink-0" />
                    <h3 className="text-sm font-semibold text-white">Local Backup &amp; Restore</h3>
                  </div>
                  <span className="text-[10px] font-mono text-emerald-400">On this device</span>
                </div>
                <p className="text-xs font-sans text-zinc-400 leading-relaxed">
                  Your logs, XP, tasks, habits, Vault entries, and layout stay inside your browser. Export or restore a JSON backup anytime.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isBackupBusy}
                    onClick={async () => {
                      playDeskClick();
                      setIsBackupBusy(true);
                      setBackupStatus(null);
                      try {
                        const payload = await exportAllLocalData();
                        const jsonStr = JSON.stringify(payload, null, 2);
                        const blob = new Blob([jsonStr], { type: 'application/json' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        const stamp = new Date().toISOString().slice(0, 10);
                        a.href = url;
                        a.download = `personal-time-tracker-backup-${stamp}.json`;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                        setBackupStatus({
                          type: 'success',
                          message: 'Backup downloaded cleanly.',
                        });
                      } catch (err) {
                        setBackupStatus({
                          type: 'error',
                          message:
                            err instanceof Error ? err.message : 'Failed to export backup.',
                        });
                      } finally {
                        setIsBackupBusy(false);
                      }
                    }}
                    className="interactive-press flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-zinc-950 font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span>Download Backup (.json)</span>
                  </button>

                  <button
                    type="button"
                    disabled={isBackupBusy}
                    onClick={() => {
                      playDeskClick();
                      backupFileInputRef.current?.click();
                    }}
                    className="interactive-press flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-100 font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span>Restore Backup (.json)</span>
                  </button>

                  <input
                    ref={backupFileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      setIsBackupBusy(true);
                      setBackupStatus(null);
                      try {
                        const text = await file.text();
                        const parsed = JSON.parse(text) as unknown;
                        const result = await importAllLocalData(parsed);
                        setBackupStatus({
                          type: 'success',
                          message: `Restored ${result.keysRestored} collections (${result.entriesCount} logs synced).`,
                        });
                      } catch (err) {
                        setBackupStatus({
                          type: 'error',
                          message:
                            err instanceof Error ? err.message : 'Invalid backup JSON file.',
                        });
                      } finally {
                        setIsBackupBusy(false);
                      }
                    }}
                    className="hidden"
                  />
                </div>

                {backupStatus && (
                  <p
                    className={`text-[11px] font-mono ${
                      backupStatus.type === 'success' ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {backupStatus.message}
                  </p>
                )}
              </div>

              {/* Vault Archive Rules Dropdown */}
              {onToggleVaultAutoSummarize && (
                <SettingsDropdownCard
                  title="Vault Archive Rules"
                  subtitle="Weekly summarization for older Vault logs"
                  badge={layoutPrefs.vaultAutoSummarize ? 'Auto' : 'Manual'}
                  icon={<Archive className="w-3.5 h-3.5" />}
                  isOpen={!!openMenus.dataVault}
                  onToggle={() => toggleMenu('dataVault')}
                  subCardCls={subCardCls}
                  isPearl={isPearl}
                  isAmoled={isAmoled}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white">
                        Summarize older Vault weeks (recommended)
                      </div>
                      <p className="text-[11px] font-sans text-zinc-400 mt-0.5 leading-snug">
                        Keep only a weekly total for past weeks after confirmation. Turning this off keeps all old entries as-is.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={layoutPrefs.vaultAutoSummarize}
                      aria-label="Summarize older Vault weeks (recommended)"
                      onClick={() => {
                        playDeskClick();
                        onToggleVaultAutoSummarize(!layoutPrefs.vaultAutoSummarize);
                      }}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                        layoutPrefs.vaultAutoSummarize
                          ? isPearl
                            ? 'bg-[#be123c] border-[#be123c]'
                            : isAmoled
                            ? 'bg-white border-white'
                            : 'bg-emerald-500 border-emerald-400'
                          : isPearl
                          ? 'bg-[#e6d3dc] border-[#d6bcc8]'
                          : 'bg-zinc-800 border-zinc-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                          layoutPrefs.vaultAutoSummarize
                            ? isPearl
                              ? 'translate-x-5 bg-[#ffffff] shadow-xs'
                              : isAmoled
                              ? 'translate-x-5 bg-black'
                              : 'translate-x-5 bg-zinc-950'
                            : isPearl
                            ? 'translate-x-1 bg-[#ffffff] shadow-xs'
                            : 'translate-x-1 bg-zinc-400'
                        }`}
                      />
                    </button>
                  </div>
                </SettingsDropdownCard>
              )}

              {/* Midnight Cycle & Carryover Dropdown */}
              <SettingsDropdownCard
                title="Midnight Cycle & Carryover"
                subtitle="How daily 00:00 resets & quotas work"
                badge="00:00"
                icon={<CalendarClock className="w-3.5 h-3.5" />}
                isOpen={!!openMenus.dataReset}
                onToggle={() => toggleMenu('dataReset')}
                subCardCls={subCardCls}
                isPearl={isPearl}
                isAmoled={isAmoled}
              >
                <p className="text-[11px] font-sans text-zinc-400 leading-relaxed">
                  Every night at <strong>00:00</strong>, today&apos;s 6h Study, 2h Break, and Sleep meters refresh to 0 for the new day. Your history, XP, streaks, Tasks, and Vault entries stay safely saved.
                </p>
                <p className="text-[11px] font-sans text-zinc-500 leading-relaxed">
                  If a weekday&apos;s 6h study quota isn&apos;t finished by midnight, the next day calculates what was left and asks whether to carry it forward or send it to the Vault.
                </p>
              </SettingsDropdownCard>

              {/* Walkthrough & AI Preview Dropdown */}
              <SettingsDropdownCard
                title="Walkthrough & AI Preview"
                subtitle="Interactive guide & upcoming AI key slot"
                badge={onOpenTutorial ? 'Guide' : 'Soon'}
                icon={<Sparkles className="w-3.5 h-3.5" />}
                isOpen={!!openMenus.dataExtras}
                onToggle={() => toggleMenu('dataExtras')}
                subCardCls={subCardCls}
                isPearl={isPearl}
                isAmoled={isAmoled}
              >
                {onOpenTutorial && (
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white">Interactive Guide</div>
                      <p className="text-[11px] font-sans text-zinc-400 mt-0.5">
                        Step through the main tracker cards anytime.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        playDeskClick();
                        onOpenTutorial();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-700 bg-zinc-900 hover:border-emerald-400/60 text-xs font-medium text-zinc-200 hover:text-white transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>Replay tutorial</span>
                    </button>
                  </div>
                )}

                <div className="pt-2 border-t border-zinc-800/75 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Bot className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="text-xs font-semibold text-white">
                        AI Assistant &amp; API Key
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                      <Lock className="w-3 h-3 text-emerald-400" />
                      Coming Soon
                    </span>
                  </div>
                  <p className="text-[11px] font-sans text-zinc-400 leading-relaxed">
                    In a future update, you&apos;ll be able to paste your AI API key here so the built-in assistant can run directly inside your tracker.
                  </p>
                </div>
              </SettingsDropdownCard>
            </div>
          )}

          {activeTab === 'reminders' && (
            <div className="space-y-3">
              {/* Master Switch */}
              <div className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${subCardCls}`}>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="text-xs font-semibold text-white">Smart reminders</span>
                  </div>
                  <p className="text-[11px] font-sans text-zinc-400 mt-0.5 leading-snug">
                    Master switch for study check-ins, break return prompts, timetable alerts, and idle desk nudges.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={reminderSettings.enabled}
                  aria-label="Smart reminders"
                  onClick={() => {
                    playDeskClick();
                    onUpdateReminderSettings({
                      ...reminderSettings,
                      enabled: !reminderSettings.enabled,
                    });
                  }}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                    reminderSettings.enabled
                      ? isPearl
                        ? 'bg-[#be123c] border-[#be123c]'
                        : isAmoled
                        ? 'bg-white border-white'
                        : 'bg-emerald-500 border-emerald-400'
                      : isPearl
                      ? 'bg-[#e6d3dc] border-[#d6bcc8]'
                      : 'bg-zinc-800 border-zinc-700'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                      reminderSettings.enabled
                        ? isPearl
                          ? 'translate-x-5 bg-[#ffffff] shadow-xs'
                          : isAmoled
                          ? 'translate-x-5 bg-black'
                          : 'translate-x-5 bg-zinc-950'
                        : isPearl
                        ? 'translate-x-1 bg-[#ffffff] shadow-xs'
                        : 'translate-x-1 bg-zinc-400'
                    }`}
                  />
                </button>
              </div>

              {/* 1. Timing & Intervals Dropdown */}
              <SettingsDropdownCard
                title="Timing & Intervals"
                subtitle="Study check-ins, break return & desk idle nudges"
                badge={`${
                  reminderSettings.studyMotivationMinutes > 0
                    ? `${reminderSettings.studyMotivationMinutes}m`
                    : 'Off'
                } · ${
                  reminderSettings.breakReturnMinutes > 0
                    ? `${reminderSettings.breakReturnMinutes}m`
                    : 'Off'
                }`}
                icon={<Clock className="w-3.5 h-3.5" />}
                isOpen={!!openMenus.reminderIntervals}
                onToggle={() => toggleMenu('reminderIntervals')}
                subCardCls={subCardCls}
                isPearl={isPearl}
                isAmoled={isAmoled}
              >
                <div className={`space-y-4 ${!reminderSettings.enabled ? 'opacity-65' : ''}`}>
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-zinc-100">Study check-in every</div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {[0, 30, 45, 60, 90].map((mins) => {
                        const active = reminderSettings.studyMotivationMinutes === mins;
                        return (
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
                            className={`py-1.5 px-1 rounded-lg border text-[11px] font-mono transition-colors cursor-pointer ${
                              active
                                ? isAmoled
                                  ? 'bg-white text-black border-white font-bold'
                                  : 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-semibold'
                                : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
                            }`}
                          >
                            {mins === 0 ? 'Off' : `${mins}m`}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-zinc-100">Break over reminder after</div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {[0, 10, 15, 20, 30].map((mins) => {
                        const active = reminderSettings.breakReturnMinutes === mins;
                        return (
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
                            className={`py-1.5 px-1 rounded-lg border text-[11px] font-mono transition-colors cursor-pointer ${
                              active
                                ? isAmoled
                                  ? 'bg-white text-black border-white font-bold'
                                  : 'bg-amber-500/20 border-amber-400 text-amber-200 font-semibold'
                                : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
                            }`}
                          >
                            {mins === 0 ? 'Off' : `${mins}m`}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {layoutPrefs.deskTimer && (
                    <div className="space-y-1.5">
                      <div className="text-xs font-semibold text-zinc-100">Desk idle nudge after</div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {[0, 10, 20, 30].map((mins) => {
                          const active = reminderSettings.idleDeskNudgeMinutes === mins;
                          return (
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
                              className={`py-1.5 px-1 rounded-lg border text-[11px] font-mono transition-colors cursor-pointer ${
                                active
                                  ? isAmoled
                                    ? 'bg-white text-black border-white font-bold'
                                    : 'bg-cyan-500/20 border-cyan-400 text-cyan-200 font-semibold'
                                  : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
                              }`}
                            >
                              {mins === 0 ? 'Off' : `${mins}m`}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </SettingsDropdownCard>

              {/* 2. Alert Channels Dropdown */}
              {(() => {
                const activeChannelCount =
                  (reminderSettings.timetableAlertsEnabled ? 1 : 0) +
                  (reminderSettings.soundEnabled ? 1 : 0) +
                  (reminderSettings.browserNotificationsEnabled ? 1 : 0);
                return (
                  <SettingsDropdownCard
                    title="Alert Channels & Notifications"
                    subtitle="Timetable alerts, reminder chimes & desktop popups"
                    badge={`${activeChannelCount}/3 on`}
                    icon={<Radio className="w-3.5 h-3.5" />}
                    isOpen={!!openMenus.reminderChannels}
                    onToggle={() => toggleMenu('reminderChannels')}
                    subCardCls={subCardCls}
                    isPearl={isPearl}
                    isAmoled={isAmoled}
                  >
                    <div
                      className={`divide-y rounded-xl border overflow-hidden ${subCardCls} ${
                        isPearl
                          ? 'divide-[#f0e2e9]'
                          : isAmoled
                          ? 'divide-white/15'
                          : 'divide-zinc-800/80'
                      }`}
                    >
                      <div className="px-3 py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-zinc-100">Timetable alerts</div>
                          <p className="text-[11px] font-sans text-zinc-400 mt-0.5">
                            Remind before scheduled timetable periods start.
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={reminderSettings.timetableAlertsEnabled}
                          aria-label="Timetable alerts"
                          onClick={() => {
                            playDeskClick();
                            onUpdateReminderSettings({
                              ...reminderSettings,
                              timetableAlertsEnabled: !reminderSettings.timetableAlertsEnabled,
                            });
                          }}
                          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                            reminderSettings.timetableAlertsEnabled
                              ? isPearl
                                ? 'bg-[#be123c] border-[#be123c]'
                                : isAmoled
                                ? 'bg-white border-white'
                                : 'bg-emerald-500 border-emerald-400'
                              : isPearl
                              ? 'bg-[#e6d3dc] border-[#d6bcc8]'
                              : 'bg-zinc-800 border-zinc-700'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                              reminderSettings.timetableAlertsEnabled
                                ? isPearl
                                  ? 'translate-x-5 bg-[#ffffff] shadow-xs'
                                  : isAmoled
                                  ? 'translate-x-5 bg-black'
                                  : 'translate-x-5 bg-zinc-950'
                                : isPearl
                                ? 'translate-x-1 bg-[#ffffff] shadow-xs'
                                : 'translate-x-1 bg-zinc-400'
                            }`}
                          />
                        </button>
                      </div>

                      <div className="px-3 py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-zinc-100">Sound</div>
                          <p className="text-[11px] font-sans text-zinc-400 mt-0.5">
                            Play a soft chime when a reminder pops up.
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={reminderSettings.soundEnabled}
                          aria-label="Sound"
                          onClick={() => {
                            playDeskClick();
                            onUpdateReminderSettings({
                              ...reminderSettings,
                              soundEnabled: !reminderSettings.soundEnabled,
                            });
                          }}
                          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                            reminderSettings.soundEnabled
                              ? isPearl
                                ? 'bg-[#be123c] border-[#be123c]'
                                : isAmoled
                                ? 'bg-white border-white'
                                : 'bg-emerald-500 border-emerald-400'
                              : isPearl
                              ? 'bg-[#e6d3dc] border-[#d6bcc8]'
                              : 'bg-zinc-800 border-zinc-700'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                              reminderSettings.soundEnabled
                                ? isPearl
                                  ? 'translate-x-5 bg-[#ffffff] shadow-xs'
                                  : isAmoled
                                  ? 'translate-x-5 bg-black'
                                  : 'translate-x-5 bg-zinc-950'
                                : isPearl
                                ? 'translate-x-1 bg-[#ffffff] shadow-xs'
                                : 'translate-x-1 bg-zinc-400'
                            }`}
                          />
                        </button>
                      </div>

                      <div className="px-3 py-2.5 space-y-2">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-zinc-100">
                              Desktop notifications
                            </div>
                            <p className="text-[11px] font-sans text-zinc-400 mt-0.5">
                              Show browser notifications when the app is in the background.
                            </p>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={reminderSettings.browserNotificationsEnabled}
                            aria-label="Desktop notifications"
                            onClick={() => {
                              void handleToggleBrowserNotifications();
                            }}
                            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                              reminderSettings.browserNotificationsEnabled
                                ? isPearl
                                  ? 'bg-[#be123c] border-[#be123c]'
                                  : isAmoled
                                  ? 'bg-white border-white'
                                  : 'bg-emerald-500 border-emerald-400'
                                : isPearl
                                ? 'bg-[#e6d3dc] border-[#d6bcc8]'
                                : 'bg-zinc-800 border-zinc-700'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                                reminderSettings.browserNotificationsEnabled
                                  ? isPearl
                                    ? 'translate-x-5 bg-[#ffffff] shadow-xs'
                                    : isAmoled
                                    ? 'translate-x-5 bg-black'
                                    : 'translate-x-5 bg-zinc-950'
                                  : isPearl
                                  ? 'translate-x-1 bg-[#ffffff] shadow-xs'
                                  : 'translate-x-1 bg-zinc-400'
                              }`}
                            />
                          </button>
                        </div>
                        <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-2.5 py-2 space-y-2">
                          <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono">
                            <span className="text-zinc-400">OS Status</span>
                            <span
                              className={
                                notifSupport.permission === 'granted'
                                  ? 'text-emerald-400'
                                  : notifSupport.permission === 'denied' || notifSupport.permission === 'unsupported'
                                  ? 'text-amber-300'
                                  : 'text-zinc-300'
                              }
                            >
                              {notifSupport.permission === 'granted'
                                ? 'Allowed'
                                : notifSupport.permission === 'denied'
                                ? notifSupport.inIframe
                                  ? 'Use full tab for OS'
                                  : 'Off in browser'
                                : notifSupport.permission === 'unsupported'
                                ? 'Unavailable'
                                : 'Ready to allow'}
                            </span>
                          </div>
                          <p className="text-[11px] font-sans text-zinc-400 leading-snug">
                            {notifExplanation || notifSupport.setupHelp}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            <button
                              type="button"
                              onClick={() => void handleTestDesktopNotificationNow()}
                              className="px-2.5 py-1 rounded-md border border-zinc-700 bg-zinc-900 hover:border-emerald-400/60 text-[11px] font-medium text-zinc-100 cursor-pointer transition-colors"
                            >
                              Send test desktop popup
                            </button>
                            {!electron &&
                              reminderSettings.browserNotificationsEnabled &&
                              detectPopOutCapability().supportedAlwaysOnTop && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    playDeskClick();
                                    onPreviewReminder('timetable_period');
                                  }}
                                  className="px-2.5 py-1 rounded-md border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-[11px] font-medium text-amber-200 cursor-pointer transition-colors"
                                >
                                  Pop out sample alert
                                </button>
                              )}
                            {notifSupport.inIframe && notifSupport.permission !== 'granted' && typeof window !== 'undefined' && (
                              <a
                                href={window.location.href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2.5 py-1 rounded-md border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 text-[11px] font-medium text-cyan-200"
                              >
                                Open full window
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {electron && (
                      <div className="pt-3 mt-3 border-t border-zinc-800/80 space-y-3">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-zinc-100">
                              Keep running in system tray on close
                            </div>
                            <p className="text-[11px] font-sans text-zinc-400 mt-0.5">
                              Off by default so closing the window quits completely. Enable to keep timers and reminders running in the Windows tray.
                            </p>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={desktopTrayEnabled}
                            aria-label="Keep running in system tray on close"
                            onClick={() => void handleToggleDesktopTray()}
                            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                              desktopTrayEnabled
                                ? isPearl
                                  ? 'bg-[#be123c] border-[#be123c]'
                                  : isAmoled
                                  ? 'bg-white border-white'
                                  : 'bg-emerald-500 border-emerald-400'
                                : isPearl
                                ? 'bg-[#e6d3dc] border-[#d6bcc8]'
                                : 'bg-zinc-800 border-zinc-700'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                                desktopTrayEnabled
                                  ? isPearl
                                    ? 'translate-x-5 bg-[#ffffff] shadow-xs'
                                    : isAmoled
                                    ? 'translate-x-5 bg-black'
                                    : 'translate-x-5 bg-zinc-950'
                                  : isPearl
                                  ? 'translate-x-1 bg-[#ffffff] shadow-xs'
                                  : 'translate-x-1 bg-zinc-400'
                              }`}
                            />
                          </button>
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor="desktop-ai-server-url"
                            className="block text-xs font-semibold text-zinc-100"
                          >
                            Optional AI Server URL (Offline by default)
                          </label>
                          <p className="text-[11px] font-sans text-zinc-400">
                            Desktop installers never bundle API keys. Leave blank for offline stats, or point to your hosted server.
                          </p>
                          <div className="flex items-center gap-2">
                            <input
                              id="desktop-ai-server-url"
                              type="url"
                              value={desktopAiServerUrl}
                              onChange={(e) => setDesktopAiServerUrl(e.target.value)}
                              placeholder="https://your-tracker-server.example.com"
                              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-zinc-800 bg-zinc-950 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-emerald-400"
                            />
                            <button
                              type="button"
                              onClick={() => void handleSaveDesktopAiUrl()}
                              className="px-2.5 py-1.5 rounded-lg border border-zinc-700 bg-zinc-900 hover:border-emerald-400/60 text-xs font-semibold text-zinc-100 cursor-pointer shrink-0"
                            >
                              Save
                            </button>
                          </div>
                          {desktopPrefsStatus && (
                            <p
                              className={`text-[11px] font-sans ${
                                desktopPrefsStatus.type === 'error'
                                  ? 'text-rose-400'
                                  : 'text-emerald-400'
                              }`}
                            >
                              {desktopPrefsStatus.message}
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </SettingsDropdownCard>
                );
              })()}

              {/* 2b. Quiet Hours & Time Zone Dropdown */}
              {(() => {
                const effectiveTz = resolveEffectiveTimeZone(reminderSettings.timeZone);
                const tzNow = getTimePartsInZone(Date.now(), effectiveTz);
                return (
                  <SettingsDropdownCard
                    title="Quiet Hours & Time Zone"
                    subtitle="Silence alerts overnight and align schedule times"
                    badge={
                      reminderSettings.quietHoursEnabled
                        ? `${reminderSettings.quietHoursStart}–${reminderSettings.quietHoursEnd}`
                        : effectiveTz.split('/').pop()?.replace(/_/g, ' ') || 'Auto'
                    }
                    icon={<Moon className="w-3.5 h-3.5" />}
                    isOpen={!!openMenus.reminderQuietHours}
                    onToggle={() => toggleMenu('reminderQuietHours')}
                    subCardCls={subCardCls}
                    isPearl={isPearl}
                    isAmoled={isAmoled}
                  >
                    <div className="space-y-3.5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-zinc-100">Quiet hours</div>
                          <p className="text-[11px] font-sans text-zinc-400 mt-0.5">
                            Mute desktop &amp; automatic reminder popups during sleep/off hours.
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={reminderSettings.quietHoursEnabled}
                          aria-label="Quiet hours"
                          onClick={() => {
                            playDeskClick();
                            onUpdateReminderSettings({
                              ...reminderSettings,
                              quietHoursEnabled: !reminderSettings.quietHoursEnabled,
                            });
                          }}
                          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                            reminderSettings.quietHoursEnabled
                              ? isPearl
                                ? 'bg-[#be123c] border-[#be123c]'
                                : isAmoled
                                ? 'bg-white border-white'
                                : 'bg-emerald-500 border-emerald-400'
                              : isPearl
                              ? 'bg-[#e6d3dc] border-[#d6bcc8]'
                              : 'bg-zinc-800 border-zinc-700'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                              reminderSettings.quietHoursEnabled
                                ? isPearl
                                  ? 'translate-x-5 bg-[#ffffff] shadow-xs'
                                  : isAmoled
                                  ? 'translate-x-5 bg-black'
                                  : 'translate-x-5 bg-zinc-950'
                                : isPearl
                                ? 'translate-x-1 bg-[#ffffff] shadow-xs'
                                : 'translate-x-1 bg-zinc-400'
                            }`}
                          />
                        </button>
                      </div>

                      <div className={`grid grid-cols-2 gap-2 ${!reminderSettings.quietHoursEnabled ? 'opacity-60' : ''}`}>
                        <label className="space-y-1">
                          <span className="block text-[11px] font-sans text-zinc-400">Quiet starts</span>
                          <input
                            type="time"
                            value={reminderSettings.quietHoursStart}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (isValidHHMM(val)) {
                                onUpdateReminderSettings({
                                  ...reminderSettings,
                                  quietHoursStart: val,
                                });
                              }
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-xs font-mono text-white focus:outline-none focus:border-emerald-400"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="block text-[11px] font-sans text-zinc-400">Quiet ends</span>
                          <input
                            type="time"
                            value={reminderSettings.quietHoursEnd}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (isValidHHMM(val)) {
                                onUpdateReminderSettings({
                                  ...reminderSettings,
                                  quietHoursEnd: val,
                                });
                              }
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-xs font-mono text-white focus:outline-none focus:border-emerald-400"
                          />
                        </label>
                      </div>

                      <div className="space-y-1.5 pt-2 border-t border-zinc-800/80">
                        <div className="flex items-center justify-between gap-2">
                          <label htmlFor="reminder-timezone-select" className="text-xs font-semibold text-zinc-100">
                            Time zone
                          </label>
                          <span className="text-[11px] font-mono tabular-nums text-emerald-400">
                            Now {tzNow.hhmm} ({tzNow.ymd})
                          </span>
                        </div>
                        <select
                          id="reminder-timezone-select"
                          value={reminderSettings.timeZone}
                          onChange={(e) => {
                            playDeskClick();
                            onUpdateReminderSettings({
                              ...reminderSettings,
                              timeZone: e.target.value,
                            });
                          }}
                          className="w-full px-2.5 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-xs font-sans text-zinc-100 focus:outline-none focus:border-emerald-400"
                        >
                          {COMMON_TIME_ZONES.map((tz) => (
                            <option key={tz.id || 'auto'} value={tz.id}>
                              {tz.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </SettingsDropdownCard>
                );
              })()}

              {/* 3. Sound Studio & Custom Audio Dropdown */}
              <SettingsDropdownCard
                title="Sound Studio & Custom Audio"
                subtitle="Built-in chimes, tap clicks & startup intro clips"
                badge={`${reminderSettings.reminderSound} · ${reminderSettings.tapSound}`}
                icon={<Volume2 className="w-3.5 h-3.5" />}
                isOpen={!!openMenus.reminderSounds}
                onToggle={() => toggleMenu('reminderSounds')}
                subCardCls={subCardCls}
                isPearl={isPearl}
                isAmoled={isAmoled}
              >
                <div className="space-y-4">
                  {/* 1. Reminder Sound Presets + Custom */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-200">Reminder Sound</span>
                      <button
                        type="button"
                        data-no-tap-sound="true"
                        onClick={() =>
                          playReminderPreset(
                            reminderSettings.reminderSound,
                            reminderSettings.customReminderSound,
                            'timetable'
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-[10px] font-mono text-cyan-300 hover:text-white cursor-pointer"
                      >
                        <Play className="w-2.5 h-2.5 fill-current" />
                        <span>Preview</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'chime', label: 'Chime' },
                          { id: 'crystal', label: 'Crystal' },
                          { id: 'cosmic', label: 'Cosmic' },
                          { id: 'zen', label: 'Zen Bowl' },
                          { id: 'alert', label: 'Alert Ping' },
                        ] as Array<{ id: ReminderSoundPreset; label: string }>
                      ).map((opt) => {
                        const active = reminderSettings.reminderSound === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            data-no-tap-sound="true"
                            onClick={() => {
                              onUpdateReminderSettings({
                                ...reminderSettings,
                                reminderSound: opt.id,
                              });
                              playReminderPreset(opt.id, reminderSettings.customReminderSound, 'timetable');
                            }}
                            className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                              active
                                ? isAmoled
                                  ? 'bg-white text-black border-white font-bold'
                                  : 'bg-cyan-500/20 border-cyan-400 text-cyan-200 font-semibold'
                                : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => reminderFileRef.current?.click()}
                        className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                          reminderSettings.reminderSound === 'custom' &&
                          reminderSettings.customReminderSound
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-semibold'
                            : 'bg-zinc-950 border-dashed border-zinc-700 text-zinc-300 hover:border-cyan-400'
                        }`}
                      >
                        <Upload className="w-3 h-3 shrink-0" />
                        <span>Import ≤4s</span>
                      </button>
                    </div>

                    <input
                      ref={reminderFileRef}
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        void handleImportAudioFile(f, 'reminder');
                        e.target.value = '';
                      }}
                    />

                    {reminderSettings.customReminderSound && (
                      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-[11px]">
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateReminderSettings({
                              ...reminderSettings,
                              reminderSound: 'custom',
                            });
                            playReminderPreset('custom', reminderSettings.customReminderSound, 'timetable');
                          }}
                          className="flex items-center gap-1.5 text-emerald-300 hover:text-emerald-200 truncate cursor-pointer"
                        >
                          <Play className="w-3 h-3 fill-current shrink-0" />
                          <span className="truncate">
                            {reminderSettings.customReminderSound.name} ({reminderSettings.customReminderSound.durationSec}s)
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateReminderSettings({
                              ...reminderSettings,
                              reminderSound:
                                reminderSettings.reminderSound === 'custom'
                                  ? 'chime'
                                  : reminderSettings.reminderSound,
                              customReminderSound: null,
                            })
                          }
                          className="p-1 text-zinc-400 hover:text-rose-300 cursor-pointer shrink-0"
                          title="Remove custom reminder sound"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 2. Tap / Click Sound Presets + Custom */}
                  <div className="space-y-2 pt-2 border-t border-zinc-800/80">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-200">Tap Sound</span>
                      <button
                        type="button"
                        data-no-tap-sound="true"
                        onClick={() =>
                          playTapPreset(reminderSettings.tapSound, reminderSettings.customTapSound)
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-[10px] font-mono text-cyan-300 hover:text-white cursor-pointer"
                      >
                        <Play className="w-2.5 h-2.5 fill-current" />
                        <span>Preview</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'desk', label: 'Desk Click' },
                          { id: 'mechanical', label: 'Mechanical' },
                          { id: 'wood', label: 'Wood Tap' },
                          { id: 'bubble', label: 'Bubble' },
                          { id: 'mute', label: 'Silent' },
                        ] as Array<{ id: TapSoundPreset; label: string }>
                      ).map((opt) => {
                        const active = reminderSettings.tapSound === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            data-no-tap-sound="true"
                            onClick={() => {
                              onUpdateReminderSettings({
                                ...reminderSettings,
                                tapSound: opt.id,
                              });
                              playTapPreset(opt.id, reminderSettings.customTapSound);
                            }}
                            className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                              active
                                ? isAmoled
                                  ? 'bg-white text-black border-white font-bold'
                                  : 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-semibold'
                                : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => tapFileRef.current?.click()}
                        className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                          reminderSettings.tapSound === 'custom' && reminderSettings.customTapSound
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-semibold'
                            : 'bg-zinc-950 border-dashed border-zinc-700 text-zinc-300 hover:border-emerald-400'
                        }`}
                      >
                        <Upload className="w-3 h-3 shrink-0" />
                        <span>Import ≤4s</span>
                      </button>
                    </div>

                    <input
                      ref={tapFileRef}
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        void handleImportAudioFile(f, 'tap');
                        e.target.value = '';
                      }}
                    />

                    {reminderSettings.customTapSound && (
                      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-[11px]">
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateReminderSettings({
                              ...reminderSettings,
                              tapSound: 'custom',
                            });
                            playTapPreset('custom', reminderSettings.customTapSound);
                          }}
                          className="flex items-center gap-1.5 text-emerald-300 hover:text-emerald-200 truncate cursor-pointer"
                        >
                          <Play className="w-3 h-3 fill-current shrink-0" />
                          <span className="truncate">
                            {reminderSettings.customTapSound.name} ({reminderSettings.customTapSound.durationSec}s)
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateReminderSettings({
                              ...reminderSettings,
                              tapSound:
                                reminderSettings.tapSound === 'custom'
                                  ? 'desk'
                                  : reminderSettings.tapSound,
                              customTapSound: null,
                            })
                          }
                          className="p-1 text-zinc-400 hover:text-rose-300 cursor-pointer shrink-0"
                          title="Remove custom tap sound"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 3. Intro Startup Sound Presets + Custom (up to 5s) */}
                  <div className="space-y-2 pt-2 border-t border-zinc-800/80">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-200">Intro Sound (Startup)</span>
                      <button
                        type="button"
                        data-no-tap-sound="true"
                        onClick={() =>
                          playIntroPreset(reminderSettings.introSound, reminderSettings.customIntroSound)
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-[10px] font-mono text-cyan-300 hover:text-white cursor-pointer"
                      >
                        <Play className="w-2.5 h-2.5 fill-current" />
                        <span>Preview</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'chime', label: 'Chime' },
                          { id: 'cosmic', label: 'Cosmic' },
                          { id: 'rise', label: 'Rise' },
                          { id: 'mute', label: 'Silent' },
                        ] as Array<{ id: IntroSoundPreset; label: string }>
                      ).map((opt) => {
                        const active = reminderSettings.introSound === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            data-no-tap-sound="true"
                            onClick={() => {
                              onUpdateReminderSettings({
                                ...reminderSettings,
                                introSound: opt.id,
                              });
                              playIntroPreset(opt.id, reminderSettings.customIntroSound);
                            }}
                            className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                              active
                                ? isAmoled
                                  ? 'bg-white text-black border-white font-bold'
                                  : 'bg-violet-500/20 border-violet-400 text-violet-200 font-semibold'
                                : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => introFileRef.current?.click()}
                        className={`col-span-2 py-1.5 px-2 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                          reminderSettings.introSound === 'custom' &&
                          reminderSettings.customIntroSound
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-semibold'
                            : 'bg-zinc-950 border-dashed border-zinc-700 text-zinc-300 hover:border-violet-400'
                        }`}
                      >
                        <Upload className="w-3 h-3 shrink-0" />
                        <span>Upload Intro Sound (≤5s)</span>
                      </button>
                    </div>

                    <input
                      ref={introFileRef}
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        void handleImportAudioFile(f, 'intro');
                        e.target.value = '';
                      }}
                    />

                    {reminderSettings.customIntroSound && (
                      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-[11px]">
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateReminderSettings({
                              ...reminderSettings,
                              introSound: 'custom',
                            });
                            playIntroPreset('custom', reminderSettings.customIntroSound);
                          }}
                          className="flex items-center gap-1.5 text-emerald-300 hover:text-emerald-200 truncate cursor-pointer"
                        >
                          <Play className="w-3 h-3 fill-current shrink-0" />
                          <span className="truncate">
                            {reminderSettings.customIntroSound.name} ({reminderSettings.customIntroSound.durationSec}s)
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateReminderSettings({
                              ...reminderSettings,
                              introSound:
                                reminderSettings.introSound === 'custom'
                                  ? 'chime'
                                  : reminderSettings.introSound,
                              customIntroSound: null,
                            })
                          }
                          className="p-1 text-zinc-400 hover:text-rose-300 cursor-pointer shrink-0"
                          title="Remove custom intro sound"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  {soundImportNotice && (
                    <p className="text-[11px] font-sans text-emerald-300 leading-snug">
                      {soundImportNotice}
                    </p>
                  )}
                  {soundImportError && (
                    <p className="text-[11px] font-sans text-rose-300 leading-snug">
                      {soundImportError}
                    </p>
                  )}
                </div>
              </SettingsDropdownCard>

              {/* 4. Preview & Test Alerts Dropdown */}
              <SettingsDropdownCard
                title="Preview & Test Alerts"
                subtitle="Trigger sample study, break or timetable overlays"
                badge="3 tests"
                icon={<Play className="w-3.5 h-3.5" />}
                isOpen={!!openMenus.reminderTests}
                onToggle={() => toggleMenu('reminderTests')}
                subCardCls={subCardCls}
                isPearl={isPearl}
                isAmoled={isAmoled}
              >
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      onPreviewReminder('study_motivation');
                    }}
                    className="py-2 px-2 rounded-lg border border-zinc-800 bg-zinc-950 hover:border-emerald-400/60 hover:text-emerald-200 text-[11px] font-medium text-zinc-200 transition-colors cursor-pointer"
                  >
                    Test Study
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      onPreviewReminder('break_return');
                    }}
                    className="py-2 px-2 rounded-lg border border-zinc-800 bg-zinc-950 hover:border-amber-400/60 hover:text-amber-200 text-[11px] font-medium text-zinc-200 transition-colors cursor-pointer"
                  >
                    Test Break
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      onPreviewReminder('timetable_period');
                    }}
                    className="py-2 px-2 rounded-lg border border-zinc-800 bg-zinc-950 hover:border-cyan-400/60 hover:text-cyan-200 text-[11px] font-medium text-zinc-200 transition-colors cursor-pointer"
                  >
                    Test Timetable
                  </button>
                </div>
                <p className="text-[11px] font-sans text-zinc-400 leading-snug">
                  Tests trigger the in-app card, the floating pop-out window (if open), and a native OS desktop notification when Desktop notifications are allowed.
                </p>
              </SettingsDropdownCard>
            </div>
          )}

          {activeTab === 'games' && (
            <div className="space-y-4">
              {/* Active Bank Game Card */}
              <div
                className={`p-4 rounded-xl border space-y-2 ${
                  isPearl
                    ? 'bg-[#fff1f2] border-[#fecdd3]'
                    : isAmoled
                    ? 'bg-black border-white/30'
                    : 'bg-emerald-500/10 border-emerald-500/35'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Gamepad2
                      className={`w-4 h-4 shrink-0 ${
                        isPearl ? 'text-[#be123c]' : 'text-emerald-400'
                      }`}
                    />
                    <span className="text-xs font-mono uppercase tracking-wider text-emerald-400 font-semibold">
                      Active Mode
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold border ${
                      isPearl
                        ? 'bg-[#ffffff] border-[#fda4af] text-[#be123c]'
                        : isAmoled
                        ? 'bg-white text-black border-white'
                        : 'bg-emerald-400/20 border-emerald-400/50 text-emerald-200'
                    }`}
                  >
                    Active
                  </span>
                </div>
                <div className="text-sm font-semibold text-white">
                  Bank Game - 6h study, 2h break
                </div>
                <p className="text-xs font-sans text-zinc-400 leading-relaxed">
                  Daily 6-hour Study Quota paired with your 2-hour Break Bank and Vault reconciliation.
                </p>
              </div>

              {/* Large Locked Game Modes Button */}
              <button
                type="button"
                disabled
                aria-disabled="true"
                title="Available in the next update"
                className={`w-full p-5 rounded-xl border border-dashed flex items-center gap-3.5 text-left opacity-75 cursor-not-allowed ${subCardCls}`}
              >
                <div
                  className={`p-2.5 rounded-xl border shrink-0 ${
                    isPearl
                      ? 'bg-[#f5ebf0] border-[#e6d3dc] text-[#5b3f50]'
                      : isAmoled
                      ? 'bg-black border-white/25 text-white'
                      : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                  }`}
                >
                  <Lock className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-zinc-100">
                    Game Modes &amp; Custom Games - Available in the next update
                  </div>
                  <p className="text-[11px] font-sans text-zinc-400 mt-0.5">
                    Locked until the next release.
                  </p>
                </div>
              </button>
            </div>
          )}
        </div>

        {/* Bottom Corner Metadata Footer: Software Size & Joined Since */}
        <div
          className={`px-5 py-2.5 border-t flex items-center justify-between gap-3 shrink-0 text-[11px] font-mono tabular-nums ${
            isPearl
              ? 'bg-[#fbf7f9] border-[#f0e2e9] text-[#5b3f50]'
              : isAmoled
              ? 'bg-black border-white/15 text-zinc-400'
              : isCosmic
              ? 'bg-[#040610]/90 border-violet-400/20 text-zinc-400'
              : 'bg-zinc-950/85 border-zinc-800/80 text-zinc-400'
          }`}
        >
          <span title={softwareSizeDetail}>
            Software size: <span className="text-zinc-200 font-semibold">{softwareSizeLabel}</span>
          </span>
          <span title="Date your local profile started">
            Joined since <span className="text-zinc-200 font-semibold">{joinedSinceLabel}</span>
          </span>
        </div>
      </div>
    </div>
  );
};
