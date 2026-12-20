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
import { getElectronDesktop } from '../lib/electronBridge';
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
import {
  ALL_STUDY_GAME_MODE_IDS,
  DEFAULT_POMODORO_CLASSIC,
  DEFAULT_POMODORO_EXAM_ROUTINE,
  DEFAULT_POMODORO_STUDY_SPRINT,
  getActiveModeDisplayMeta,
  getCustomDailyTargetMinutes,
  parseIntervalsInput,
  PomodoroPresetId,
  resolveActivePomodoroProfile,
  STUDY_MODE_META,
  StudyGameModeId,
  StudyGameModesState,
} from '../lib/studyGameModes';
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
  studyGameState: StudyGameModesState;
  onSelectStudyGameMode: (modeId: StudyGameModeId) => void;
  onUpdateStudyGameState: (
    updater: (prev: StudyGameModesState) => StudyGameModesState
  ) => void;
  onOpenStudyModeGuide?: (modeId: StudyGameModeId) => void;
  onResetAppData?: () => Promise<void> | void;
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
    label: 'Personal AI Insights (Locked · Coming soon)',
    description: 'Locked preview for future Personal AI coaching. Disabled in v2.17.',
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
  studyGameState,
  onSelectStudyGameMode,
  onUpdateStudyGameState,
  onOpenStudyModeGuide,
  onResetAppData,
  isBlockingModalOpen = false,
}) => {
  const { profile } = useLocalProfile();
  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab || 'layout');
  const [spacedIntervalsDraft, setSpacedIntervalsDraft] = useState<string>(() =>
    studyGameState.spacedRepetition.defaultIntervalsDays.join(', ')
  );
  useEffect(() => {
    setSpacedIntervalsDraft(studyGameState.spacedRepetition.defaultIntervalsDays.join(', '));
  }, [studyGameState.spacedRepetition.defaultIntervalsDays]);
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
  const [isResetDialogOpen, setIsResetDialogOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [isResetBusy, setIsResetBusy] = useState(false);
  const [notifExplanation, setNotifExplanation] = useState<string | null>(null);
  const [soundImportNotice, setSoundImportNotice] = useState<string | null>(null);
  const [soundImportError, setSoundImportError] = useState<string | null>(null);
  const electron = getElectronDesktop();
  const [desktopTrayEnabled, setDesktopTrayEnabled] = useState(false);
  const [desktopPrefsStatus, setDesktopPrefsStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const backupFileInputRef = useRef<HTMLInputElement>(null);
  const reminderFileRef = useRef<HTMLInputElement>(null);
  const tapFileRef = useRef<HTMLInputElement>(null);
  const introFileRef = useRef<HTMLInputElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const drawerBodyRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const resetInputRef = useRef<HTMLInputElement>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const isBlockingModalOpenRef = useRef(isBlockingModalOpen);
  isBlockingModalOpenRef.current = isBlockingModalOpen;

  useEffect(() => {
    if (!isOpen || !electron) return;
    let active = true;
    void electron.getPreferences().then((prefs) => {
      if (!active) return;
      setDesktopTrayEnabled(Boolean(prefs.trayEnabled));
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
    drawerBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [isOpen, activeTab]);

  useEffect(() => {
    if (!isOpen) {
      setIsResetDialogOpen(false);
      setResetConfirmText('');
      return;
    }
    if (!isResetDialogOpen) return;
    const focusResetTimer = window.setTimeout(() => {
      resetInputRef.current?.scrollIntoView({ block: 'nearest' });
      resetInputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(focusResetTimer);
  }, [isOpen, isResetDialogOpen]);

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
        browserNotificationsUserChoice: 'off',
      });
      return;
    }

    if (electron) {
      onUpdateReminderSettings({
        ...reminderSettings,
        enabled: true,
        browserNotificationsEnabled: true,
        browserNotificationsUserChoice: 'on',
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
        browserNotificationsUserChoice: 'off',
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
          enabled: true,
          browserNotificationsEnabled: true,
          browserNotificationsUserChoice: 'on',
        });
        await sendDesktopNotificationCheck(
          'Desktop alerts active',
          'Reminders will appear via your operating system notifications.'
        );
      } else {
        onUpdateReminderSettings({
          ...reminderSettings,
          browserNotificationsEnabled: false,
          browserNotificationsUserChoice: 'off',
        });
        setNotifExplanation(getDesktopNotificationSupport().setupHelp);
      }
    } catch {
      onUpdateReminderSettings({
        ...reminderSettings,
        browserNotificationsEnabled: false,
        browserNotificationsUserChoice: 'off',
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
      if (!reminderSettings.browserNotificationsEnabled || reminderSettings.browserNotificationsUserChoice !== 'on') {
        onUpdateReminderSettings({
          ...reminderSettings,
          enabled: true,
          browserNotificationsEnabled: true,
          browserNotificationsUserChoice: 'on',
        });
      }
      await sendDesktopNotificationCheck(
        'Sample Desktop Reminder',
        'Native desktop notifications are active for Day Flow.'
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
        if (!reminderSettings.browserNotificationsEnabled || reminderSettings.browserNotificationsUserChoice !== 'on') {
          onUpdateReminderSettings({
            ...reminderSettings,
            enabled: true,
            browserNotificationsEnabled: true,
            browserNotificationsUserChoice: 'on',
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
          'Desktop notifications are working for Day Flow.'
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

  // Manage initial focus entry/restore (only when drawer opens/closes, never on 1s timer ticks)
  useEffect(() => {
    if (!isOpen) return;
    previouslyFocusedRef.current = document.activeElement as HTMLElement | null;
    const focusTimer = window.setTimeout(() => {
      const activeEl = document.activeElement;
      const focusAlreadyInsideDrawer = !!(activeEl && drawerRef.current?.contains(activeEl));
      if (!isBlockingModalOpenRef.current && !focusAlreadyInsideDrawer) {
        closeBtnRef.current?.focus();
      }
    }, 20);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isBlockingModalOpenRef.current) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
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
  }, [isOpen]);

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
        if (e.target === e.currentTarget && !isBlockingModalOpenRef.current) {
          onCloseRef.current();
        }
      }}
    >
      <div
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-panel-title"
        className={`w-full ${
          activeTab === 'games' ? 'sm:w-[580px] md:w-[640px]' : 'sm:w-[440px]'
        } max-h-[88vh] sm:max-h-none sm:h-full flex flex-col border-t sm:border-t-0 sm:border-l rounded-t-2xl sm:rounded-none shadow-2xl overflow-hidden transition-[width] duration-200 ${surfaceCls}`}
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
        <div ref={drawerBodyRef} className="flex-1 overflow-y-auto p-5 space-y-5">
          {activeTab === 'layout' && (
            <div id="section-settings-layout" className="space-y-3 rounded-xl">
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
                  weekly_review: 'Weekly Review',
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
            <div id="section-settings-look" className="rounded-xl">
              <StudioDesignPicker
                inline
                currentTheme={studioTheme}
                onSelectTheme={onSelectTheme}
                currentTextStyle={studioTextStyle}
                onSelectTextStyle={onSelectTextStyle}
              />
            </div>
          )}

          {activeTab === 'data' && (
            <div id="section-settings-data" className="space-y-3 rounded-xl">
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
                        a.download = `day-flow-backup-${stamp}.json`;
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

              {/* Interactive Guide & Tutorial (Settings -> Data only) */}
              {onOpenTutorial && (
                <div className={`p-4 rounded-xl border space-y-3 ${subCardCls}`}>
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className={`flex items-center gap-2 text-sm font-semibold ${isPearl ? 'text-[#1f0e19]' : 'text-white'}`}>
                        <Sparkles className={`w-4 h-4 shrink-0 ${isPearl ? 'text-[#be123c]' : 'text-emerald-400'}`} />
                        <span>Interactive Feature Tutorial</span>
                      </div>
                      <p className={`text-xs font-sans mt-1 leading-relaxed ${isPearl ? 'text-[#523346]' : 'text-zinc-400'}`}>
                        Have Kaira walk you step-by-step through every desk card with live arrows and quick tips.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        playDeskClick();
                        onOpenTutorial();
                      }}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                        isPearl
                          ? 'bg-[#be123c] hover:bg-[#9f1239] text-[#ffffff] shadow-xs'
                          : 'bg-emerald-400 hover:bg-emerald-300 text-zinc-950'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>Start Tutorial</span>
                    </button>
                  </div>
                </div>
              )}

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
                  Every night at <strong>00:00</strong>, today&apos;s Bank Mode 6h Study, 2h Break, and Sleep meters refresh to 0 for the new day. Your history, XP, streaks, Tasks, and Vault entries stay safely saved.
                </p>
                <p className="text-[11px] font-sans text-zinc-500 leading-relaxed">
                  If a weekday&apos;s Bank Mode quota isn&apos;t finished by midnight, the next day calculates what was left and asks whether to carry it forward or send it to the Vault.
                </p>
              </SettingsDropdownCard>

              {/* Personal AI — Coming Soon (Strictly Locked & Disabled) */}
              <div
                aria-disabled="true"
                className={`p-4 rounded-xl border space-y-3 opacity-85 ${
                  isPearl
                    ? 'bg-[#f8f3f5] border-[#decad4] text-[#2b1624]'
                    : isAmoled
                    ? 'bg-[#050505] border-white/15 text-zinc-200'
                    : 'bg-zinc-950/70 border-zinc-800/80 text-zinc-200'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`p-1.5 rounded-lg border shrink-0 ${
                        isPearl
                          ? 'bg-[#ffffff] border-[#e2c6d4] text-[#7a5c6d]'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      <Lock className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <h3
                        className={`text-sm font-semibold truncate ${
                          isPearl ? 'text-[#1f0e19]' : 'text-zinc-100'
                        }`}
                      >
                        Personal AI — Coming Soon
                      </h3>
                      <p className="text-[11px] font-sans text-zinc-400">
                        Offline-only in this release
                      </p>
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-mono uppercase tracking-wider shrink-0 ${
                      isPearl
                        ? 'bg-[#f2e6ec] border-[#d6bcc8] text-[#6d4558]'
                        : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                    }`}
                  >
                    <Lock className="w-2.5 h-2.5" />
                    <span>Locked</span>
                  </span>
                </div>

                <p
                  className={`text-xs font-sans leading-relaxed ${
                    isPearl ? 'text-[#523346]' : 'text-zinc-400'
                  }`}
                >
                  Personal AI integration is not active yet. When enabled in a future release, AI suggestions will never change your logs, habits, or settings without your explicit approval, and API secrets will never be hard-coded or bundled in Day Flow.
                </p>

                <div
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border select-none cursor-not-allowed ${
                    isPearl
                      ? 'bg-[#efe6eb] border-[#dfd0d8] text-[#7a5c6d]'
                      : 'bg-zinc-900/60 border-zinc-800 text-zinc-500'
                  }`}
                >
                  <span className="flex items-center gap-2 text-[11px] font-mono">
                    <Bot className="w-3.5 h-3.5 shrink-0" />
                    <span>AI assistant &amp; key controls disabled in v2.17</span>
                  </span>
                  <Lock className="w-3 h-3 shrink-0" />
                </div>
              </div>

              {/* Danger Zone: App Termination / Complete Local Reset */}
              {onResetAppData && (
                <div
                  className={`p-4 rounded-xl border space-y-3 ${
                    isPearl
                      ? 'bg-[#fff5f6] border-[#f2c2cc]'
                      : 'bg-red-950/20 border-red-500/30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div
                        className={`flex items-center gap-2 text-sm font-semibold ${
                          isPearl ? 'text-[#9f1239]' : 'text-red-300'
                        }`}
                      >
                        <Trash2 className="w-4 h-4 shrink-0" />
                        <span>Terminate &amp; Reset App Data</span>
                      </div>
                      <p
                        className={`text-xs font-sans mt-1 leading-relaxed ${
                          isPearl ? 'text-[#523346]' : 'text-zinc-300'
                        }`}
                      >
                        Permanently deletes all local logs, habits, XP, settings, and onboarding profile, then restarts fresh setup. Download a JSON backup above first if needed.
                      </p>
                    </div>
                    {!isResetDialogOpen && (
                      <button
                        type="button"
                        onClick={() => {
                          playDeskClick();
                          setResetConfirmText('');
                          setIsResetDialogOpen(true);
                        }}
                        className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                          isPearl
                            ? 'bg-[#ffffff] border-[#e11d48] text-[#be123c] hover:bg-[#be123c] hover:text-[#ffffff]'
                            : 'bg-red-500/15 border-red-400/50 text-red-200 hover:bg-red-500 hover:text-white'
                        }`}
                      >
                        Reset App
                      </button>
                    )}
                  </div>

                  {isResetDialogOpen && (
                    <div
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                      className={`p-3.5 rounded-xl border space-y-3 ${
                        isPearl
                          ? 'bg-[#ffffff] border-[#f2c2cc]'
                          : 'bg-zinc-950/85 border-red-500/35'
                      }`}
                    >
                      <p
                        className={`text-xs font-medium ${
                          isPearl ? 'text-[#1f0e19]' : 'text-zinc-100'
                        }`}
                      >
                        Type <span className="font-mono font-bold">RESET</span> below to erase all data on this device and relaunch first-time setup.
                      </p>
                      <input
                        ref={resetInputRef}
                        type="text"
                        autoFocus
                        readOnly={false}
                        tabIndex={0}
                        value={resetConfirmText}
                        onChange={(e) => setResetConfirmText(e.target.value)}
                        onMouseDown={(e) => e.stopPropagation()}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          e.currentTarget.focus();
                        }}
                        onKeyDown={async (e) => {
                          e.stopPropagation();
                          if (
                            e.key === 'Enter' &&
                            !isResetBusy &&
                            resetConfirmText.trim().toUpperCase() === 'RESET'
                          ) {
                            e.preventDefault();
                            playDeskClick();
                            setIsResetBusy(true);
                            try {
                              await onResetAppData();
                            } finally {
                              setIsResetBusy(false);
                            }
                          }
                        }}
                        onKeyUp={(e) => e.stopPropagation()}
                        autoComplete="off"
                        autoCorrect="off"
                        autoCapitalize="characters"
                        spellCheck={false}
                        placeholder="Type RESET to confirm"
                        aria-label="Type RESET to confirm deleting all app data"
                        className={`w-full px-3 py-2 rounded-lg border text-xs font-mono outline-none select-text transition-colors ${
                          isPearl
                            ? 'bg-[#ffffff] border-[#c49ab0] text-[#1f0e19] caret-[#be123c] placeholder:text-[#8c697b] focus:border-[#be123c] focus:ring-2 focus:ring-[#be123c]/20'
                            : 'bg-zinc-900 border-zinc-700 text-white caret-red-400 placeholder:text-zinc-500 focus:border-red-400 focus:ring-2 focus:ring-red-400/20'
                        }`}
                      />
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[11px] font-medium ${
                            resetConfirmText.trim().toUpperCase() === 'RESET'
                              ? isPearl
                                ? 'text-emerald-700'
                                : 'text-emerald-400'
                              : isPearl
                              ? 'text-[#7a5c6d]'
                              : 'text-zinc-400'
                          }`}
                        >
                          {resetConfirmText.trim().toUpperCase() === 'RESET'
                            ? 'Confirmed — ready to reset'
                            : 'Waiting for RESET'}
                        </span>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={isResetBusy}
                            onClick={() => {
                              playDeskClick();
                              setResetConfirmText('');
                              setIsResetDialogOpen(false);
                            }}
                            className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                              isPearl
                                ? 'bg-[#ffffff] border-[#e2c6d4] text-[#523346] hover:border-[#be123c]'
                                : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:text-white'
                            }`}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={
                              isResetBusy || resetConfirmText.trim().toUpperCase() !== 'RESET'
                            }
                            onClick={async () => {
                              playDeskClick();
                              setIsResetBusy(true);
                              try {
                                await onResetAppData();
                              } finally {
                                setIsResetBusy(false);
                              }
                            }}
                            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                              isPearl
                                ? 'bg-[#be123c] hover:bg-[#9f1239] text-[#ffffff]'
                                : 'bg-red-500 hover:bg-red-400 text-white'
                            }`}
                          >
                            {isResetBusy ? 'Resetting...' : 'Terminate & Relaunch'}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === 'reminders' && (
            <div id="section-settings-reminders" className="space-y-3 rounded-xl">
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
                              Always on across app restarts until you switch it off.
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

                        <div
                          aria-disabled="true"
                          className="space-y-1.5 p-2.5 rounded-lg border border-zinc-800/80 bg-zinc-950/60 opacity-80"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                              <Lock className="w-3 h-3 text-zinc-400" />
                              <span>Personal AI — Coming Soon</span>
                            </span>
                            <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                              Locked
                            </span>
                          </div>
                          <p className="text-[11px] font-sans text-zinc-400 leading-relaxed">
                            AI connections and keys are disabled in this release. Desktop installers never bundle API secrets, and future AI actions will require your explicit approval.
                          </p>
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

          {activeTab === 'games' && (() => {
            const activeDisplay = getActiveModeDisplayMeta(studyGameState);
            const activeMeta = STUDY_MODE_META[studyGameState.activeMode];
            const activePomoProfile = resolveActivePomodoroProfile(studyGameState.pomodoro);
            const customTarget = getCustomDailyTargetMinutes(studyGameState);

            const updatePomodoroProfile = (
              preset: PomodoroPresetId,
              patch: Partial<typeof studyGameState.pomodoro.classic>
            ) => {
              const key =
                preset === 'exam_routine'
                  ? 'examRoutine'
                  : preset === 'study_sprint'
                  ? 'studySprint'
                  : 'classic';
              onUpdateStudyGameState((prev) => ({
                ...prev,
                pomodoro: {
                  ...prev.pomodoro,
                  [key]: {
                    ...prev.pomodoro[key],
                    ...patch,
                  },
                },
              }));
            };

            const setCustomTarget = (mins: number | null) => {
              onUpdateStudyGameState((prev) => {
                if (prev.activeMode === 'active_recall') {
                  return {
                    ...prev,
                    activeRecall: { ...prev.activeRecall, customDailyTargetMinutes: mins },
                  };
                }
                if (prev.activeMode === 'spaced_repetition') {
                  return {
                    ...prev,
                    spacedRepetition: {
                      ...prev.spacedRepetition,
                      customDailyTargetMinutes: mins,
                    },
                  };
                }
                if (prev.activeMode === 'pomodoro') {
                  return {
                    ...prev,
                    pomodoro: { ...prev.pomodoro, customDailyTargetMinutes: mins },
                  };
                }
                if (prev.activeMode === 'hansei') {
                  return {
                    ...prev,
                    hansei: { ...prev.hansei, customDailyTargetMinutes: mins },
                  };
                }
                return prev;
              });
            };

            // Theme-calibrated crisp surfaces (explicit hex on Pearl to avoid --color-white inversion)
            const eyebrowCls = isPearl
              ? 'text-[#be123c]'
              : isAmoled
              ? 'text-white'
              : 'text-emerald-400';
            const headlineCls = isPearl ? 'text-[#1f0e19]' : 'text-white';
            const mutedCls = isPearl ? 'text-[#523346]' : 'text-zinc-400';
            const outerSetupCardCls = isPearl
              ? 'bg-[#ffffff] border-[#e6d3dc] shadow-xs'
              : isAmoled
              ? 'bg-black border-white/25'
              : 'bg-zinc-950/80 border-zinc-800';
            const presetCardIdleCls = isPearl
              ? 'bg-[#fdfafb] border-[#e6d3dc] text-[#1f0e19] hover:border-[#be123c]/60'
              : isAmoled
              ? 'bg-black border-white/20 text-zinc-200 hover:border-white/50'
              : 'bg-zinc-900/55 border-zinc-800 text-zinc-200 hover:border-zinc-600';
            const presetCardActiveCls = isPearl
              ? 'bg-[#ffffff] border-[#be123c] ring-1 ring-[#be123c]/25 text-[#1f0e19]'
              : isAmoled
              ? 'bg-black border-white ring-1 ring-white/30 text-white'
              : 'bg-emerald-500/10 border-emerald-400 ring-1 ring-emerald-400/25 text-white';
            const inputBoxCls = isPearl
              ? 'rounded-xl border border-[#e2c6d4] bg-[#ffffff] px-3 py-2 flex items-baseline gap-1.5 focus-within:border-[#be123c]'
              : isAmoled
              ? 'rounded-xl border border-white/25 bg-black px-3 py-2 flex items-baseline gap-1.5 focus-within:border-white'
              : 'rounded-xl border border-zinc-800 bg-zinc-900/75 px-3 py-2 flex items-baseline gap-1.5 focus-within:border-emerald-400';
            const numberInputCls = isPearl
              ? 'w-14 bg-transparent text-lg font-bold font-sans text-[#1f0e19] focus:outline-none tabular-nums'
              : 'w-14 bg-transparent text-lg font-bold font-sans text-white focus:outline-none tabular-nums';
            const dividerCls = isPearl
              ? 'border-[#eedce5]'
              : isAmoled
              ? 'border-white/15'
              : 'border-zinc-800/80';
            const bottomBarCls = isPearl
              ? 'bg-[#fdeef2] border-[#f9d3dd] text-[#be123c]'
              : isAmoled
              ? 'bg-white/10 border-white/25 text-white'
              : 'bg-emerald-500/12 border-emerald-500/30 text-emerald-200';
            const pillTag = (tone: 'easy' | 'medium' | 'hard') => {
              if (tone === 'easy') {
                return isPearl
                  ? 'bg-[#fce7f3] text-[#be123c]'
                  : 'bg-rose-500/20 text-rose-200';
              }
              if (tone === 'medium') {
                return isPearl
                  ? 'bg-[#eef2ff] text-[#4338ca]'
                  : 'bg-indigo-500/20 text-indigo-200';
              }
              return isPearl
                ? 'bg-[#fef3c7] text-[#b45309]'
                : 'bg-amber-500/20 text-amber-200';
            };

            const renderOptionalDailyTargetRow = () => (
              <div
                className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 ${
                  isPearl
                    ? 'bg-[#fbf7f9] border-[#e6d3dc]'
                    : isAmoled
                    ? 'bg-black border-white/20'
                    : 'bg-zinc-900/50 border-zinc-800'
                }`}
              >
                <div className="min-w-0">
                  <div className={`text-xs font-semibold ${headlineCls}`}>
                    Optional daily goal
                  </div>
                  <div className={`text-[11px] font-sans ${mutedCls}`}>
                    {customTarget !== null
                      ? `Tracking ${customTarget}m daily target (only if you want one)`
                      : 'Off — no fixed daily hour quota is enforced in this mode'}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {customTarget !== null ? (
                    <>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={15}
                          max={720}
                          step={15}
                          value={customTarget}
                          onChange={(e) => {
                            const val = Math.max(
                              15,
                              Math.min(720, parseInt(e.target.value, 10) || 60)
                            );
                            setCustomTarget(val);
                          }}
                          className={`w-16 px-2 py-1 rounded-lg border text-xs font-mono font-bold text-right ${
                            isPearl
                              ? 'bg-[#ffffff] border-[#cfaec0] text-[#1f0e19]'
                              : 'bg-zinc-950 border-zinc-700 text-white'
                          }`}
                        />
                        <span className={`text-[11px] ${mutedCls}`}>min</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          playDeskClick();
                          setCustomTarget(null);
                        }}
                        className={`px-2 py-1 rounded-lg border text-[11px] font-medium cursor-pointer ${
                          isPearl
                            ? 'bg-[#ffffff] border-[#d8b8c8] text-[#523346] hover:border-[#be123c] hover:text-[#be123c]'
                            : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:text-white'
                        }`}
                      >
                        Turn off
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        playDeskClick();
                        setCustomTarget(120);
                      }}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                        isPearl
                          ? 'bg-[#ffffff] border-[#cfaec0] text-[#be123c] hover:bg-[#fff1f2]'
                          : 'bg-zinc-900 border-zinc-700 text-emerald-300 hover:border-emerald-400'
                      }`}
                    >
                      + Set custom goal
                    </button>
                  )}
                </div>
              </div>
            );

            // Summary text for bottom footer
            let selectedSummaryText = activeDisplay.title;
            if (studyGameState.activeMode === 'pomodoro') {
              selectedSummaryText = `Selected: ${activePomoProfile.difficultyLabel} · ${activePomoProfile.label}`;
            } else if (studyGameState.activeMode === 'active_recall') {
              selectedSummaryText = `Selected: ${studyGameState.activeRecall.focusMinutes}m study · ${studyGameState.activeRecall.breakMinutes}m break`;
            } else if (studyGameState.activeMode === 'spaced_repetition') {
              selectedSummaryText = `Selected: ${studyGameState.spacedRepetition.defaultSessionMinutes}m review · ${studyGameState.spacedRepetition.defaultIntervalsDays.join('/')}d`;
            } else if (studyGameState.activeMode === 'kaizen') {
              selectedSummaryText = `Selected: ${studyGameState.kaizen.dailyTargetMinutes}m goal (+${studyGameState.kaizen.stepMinutes}m step)`;
            } else if (studyGameState.activeMode === 'hansei') {
              selectedSummaryText = `Selected: ${studyGameState.hansei.reflectionTimerMinutes}m private reflection`;
            } else {
              selectedSummaryText = 'Selected: 6h Study Quota · 2h Break Bank';
            }

            return (
              <div id="section-settings-games" className="space-y-4 rounded-xl">
                {/* Clean Page Title Header (matches sample layout) */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[11px] font-mono uppercase tracking-[0.08em] font-bold ${eyebrowCls}`}>
                      STUDY GAMES / {activeDisplay.shortLabel.toUpperCase()}
                    </span>
                    {onOpenStudyModeGuide && (
                      <button
                        type="button"
                        onClick={() => {
                          playDeskClick();
                          onOpenStudyModeGuide(studyGameState.activeMode);
                        }}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                          isPearl
                            ? 'bg-[#ffffff] border-[#e2c6d4] text-[#523346] hover:border-[#be123c] hover:text-[#be123c]'
                            : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:border-emerald-400 hover:text-white'
                        }`}
                      >
                        How to play
                      </button>
                    )}
                  </div>
                  <h3 className={`font-display text-2xl font-bold tracking-tight leading-tight ${headlineCls}`}>
                    Choose your focus challenge
                  </h3>
                  <p className={`text-xs font-sans ${mutedCls}`}>
                    Pick a pace. You can adjust the timings any time.
                  </p>
                </div>

                {/* Clean 6-Game Selector */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {ALL_STUDY_GAME_MODE_IDS.map((modeId) => {
                    const meta = STUDY_MODE_META[modeId];
                    const isSelected = studyGameState.activeMode === modeId;
                    return (
                      <button
                        key={modeId}
                        type="button"
                        onClick={() => {
                          playDeskClick();
                          onSelectStudyGameMode(modeId);
                        }}
                        aria-pressed={isSelected}
                        className={`px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          isSelected
                            ? isPearl
                              ? 'bg-[#be123c] border-[#be123c] text-[#ffffff] shadow-xs'
                              : isAmoled
                              ? 'bg-white border-white text-black'
                              : 'bg-emerald-500/15 border-emerald-400 text-white'
                            : presetCardIdleCls
                        }`}
                      >
                        <div className="text-xs font-bold leading-snug truncate">
                          {meta.shortLabel}
                        </div>
                        <div
                          className={`text-[10.5px] mt-0.5 truncate ${
                            isSelected
                              ? isPearl
                                ? 'text-[#ffe4e6]'
                                : isAmoled
                                ? 'text-zinc-800'
                                : 'text-emerald-200/90'
                              : mutedCls
                          }`}
                        >
                          {modeId === 'bank'
                            ? '6h quota · 2h bank'
                            : modeId === 'active_recall'
                            ? 'Hide notes · recall'
                            : modeId === 'spaced_repetition'
                            ? '1, 3, 7d review deck'
                            : modeId === 'pomodoro'
                            ? 'Presets & rounds'
                            : modeId === 'kaizen'
                            ? 'Gradual daily goal'
                            : 'Private reflection'}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Main Mode Setup Card (matches sample card-in-card structure) */}
                <div className={`rounded-2xl border p-4 sm:p-5 space-y-5 ${outerSetupCardCls}`}>
                  {/* 1. POMODORO SETUP */}
                  {studyGameState.activeMode === 'pomodoro' && (
                    <>
                      <div className="space-y-3">
                        <div>
                          <div className={`text-[10.5px] font-mono uppercase tracking-[0.08em] font-semibold ${mutedCls}`}>
                            POMODORO SETUP
                          </div>
                          <h4 className={`text-base font-bold mt-0.5 ${headlineCls}`}>
                            Choose a preset
                          </h4>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          {(
                            [
                              {
                                id: 'classic' as const,
                                badge: 'EASY',
                                tone: 'easy' as const,
                                title: 'Classic Pomodoro',
                                summary: `${studyGameState.pomodoro.classic.focusMinutes} focus · ${studyGameState.pomodoro.classic.shortBreakMinutes} break · ${studyGameState.pomodoro.classic.cyclesBeforeLongBreak} rounds`,
                              },
                              {
                                id: 'study_sprint' as const,
                                badge: 'DIFFICULT',
                                tone: 'medium' as const,
                                title: 'Study Sprint',
                                summary: `${studyGameState.pomodoro.studySprint.focusMinutes} focus · ${studyGameState.pomodoro.studySprint.shortBreakMinutes} break · ${studyGameState.pomodoro.studySprint.cyclesBeforeLongBreak} rounds`,
                              },
                              {
                                id: 'exam_routine' as const,
                                badge: 'SUPER HARD',
                                tone: 'hard' as const,
                                title: 'Exam Routine',
                                summary: `${studyGameState.pomodoro.examRoutine.focusMinutes} focus · ${studyGameState.pomodoro.examRoutine.shortBreakMinutes} break · ${studyGameState.pomodoro.examRoutine.cyclesBeforeLongBreak} rounds`,
                              },
                            ] as const
                          ).map((presetItem) => {
                            const selected = studyGameState.pomodoro.preset === presetItem.id;
                            return (
                              <button
                                key={presetItem.id}
                                type="button"
                                onClick={() => {
                                  playDeskClick();
                                  onUpdateStudyGameState((prev) => ({
                                    ...prev,
                                    pomodoro: { ...prev.pomodoro, preset: presetItem.id },
                                  }));
                                }}
                                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer space-y-2 ${
                                  selected ? presetCardActiveCls : presetCardIdleCls
                                }`}
                              >
                                <span
                                  className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold tracking-wider uppercase ${pillTag(
                                    presetItem.tone
                                  )}`}
                                >
                                  {presetItem.badge}
                                </span>
                                <div>
                                  <div className={`text-sm font-bold leading-snug ${headlineCls}`}>
                                    {presetItem.title}
                                  </div>
                                  <div className={`text-[11px] font-sans mt-0.5 ${mutedCls}`}>
                                    {presetItem.summary}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* YOUR ROUTINE — 4 clean numeric boxes */}
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className={`text-[10.5px] font-mono uppercase tracking-[0.08em] font-bold ${eyebrowCls}`}>
                              YOUR {activePomoProfile.difficultyLabel.toUpperCase()} ROUTINE
                            </div>
                            <p className={`text-xs font-sans mt-0.5 ${mutedCls}`}>
                              Change any value to make this routine yours.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              playDeskClick();
                              const p = studyGameState.pomodoro.preset;
                              updatePomodoroProfile(
                                p,
                                p === 'exam_routine'
                                  ? DEFAULT_POMODORO_EXAM_ROUTINE
                                  : p === 'study_sprint'
                                  ? DEFAULT_POMODORO_STUDY_SPRINT
                                  : DEFAULT_POMODORO_CLASSIC
                              );
                            }}
                            className={`text-[11px] font-medium underline-offset-2 hover:underline cursor-pointer shrink-0 ${mutedCls}`}
                          >
                            Reset defaults
                          </button>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          <label className="space-y-1 block">
                            <span className={`text-xs font-semibold block ${mutedCls}`}>Focus</span>
                            <div className={inputBoxCls}>
                              <input
                                type="number"
                                min={5}
                                max={180}
                                value={activePomoProfile.focusMinutes}
                                onChange={(e) => {
                                  const val = Math.max(5, Math.min(180, parseInt(e.target.value, 10) || 25));
                                  updatePomodoroProfile(studyGameState.pomodoro.preset, { focusMinutes: val });
                                }}
                                className={numberInputCls}
                              />
                              <span className={`text-xs ${mutedCls}`}>minutes</span>
                            </div>
                          </label>

                          <label className="space-y-1 block">
                            <span className={`text-xs font-semibold block ${mutedCls}`}>Short break</span>
                            <div className={inputBoxCls}>
                              <input
                                type="number"
                                min={1}
                                max={45}
                                value={activePomoProfile.shortBreakMinutes}
                                onChange={(e) => {
                                  const val = Math.max(1, Math.min(45, parseInt(e.target.value, 10) || 5));
                                  updatePomodoroProfile(studyGameState.pomodoro.preset, { shortBreakMinutes: val });
                                }}
                                className={numberInputCls}
                              />
                              <span className={`text-xs ${mutedCls}`}>minutes</span>
                            </div>
                          </label>

                          <label className="space-y-1 block">
                            <span className={`text-xs font-semibold block ${mutedCls}`}>Long break</span>
                            <div className={inputBoxCls}>
                              <input
                                type="number"
                                min={10}
                                max={60}
                                value={activePomoProfile.longBreakMinutes}
                                onChange={(e) => {
                                  const val = Math.max(10, Math.min(60, parseInt(e.target.value, 10) || 20));
                                  updatePomodoroProfile(studyGameState.pomodoro.preset, { longBreakMinutes: val });
                                }}
                                className={numberInputCls}
                              />
                              <span className={`text-xs ${mutedCls}`}>minutes</span>
                            </div>
                          </label>

                          <label className="space-y-1 block">
                            <span className={`text-xs font-semibold block ${mutedCls}`}>Rounds</span>
                            <div className={inputBoxCls}>
                              <input
                                type="number"
                                min={1}
                                max={8}
                                value={activePomoProfile.cyclesBeforeLongBreak}
                                onChange={(e) => {
                                  const val = Math.max(1, Math.min(8, parseInt(e.target.value, 10) || 4));
                                  updatePomodoroProfile(studyGameState.pomodoro.preset, {
                                    cyclesBeforeLongBreak: val,
                                  });
                                }}
                                className={numberInputCls}
                              />
                              <span className={`text-xs ${mutedCls}`}>rounds</span>
                            </div>
                          </label>
                        </div>

                        {renderOptionalDailyTargetRow()}
                      </div>
                    </>
                  )}

                  {/* 2. ACTIVE RECALL SETUP */}
                  {studyGameState.activeMode === 'active_recall' && (
                    <>
                      <div className="space-y-3">
                        <div>
                          <div className={`text-[10.5px] font-mono uppercase tracking-[0.08em] font-semibold ${mutedCls}`}>
                            ACTIVE RECALL SETUP
                          </div>
                          <h4 className={`text-base font-bold mt-0.5 ${headlineCls}`}>
                            Choose a recall pace
                          </h4>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          {(
                            [
                              {
                                id: 'light',
                                badge: 'EASY',
                                tone: 'easy' as const,
                                title: 'Quick Recall',
                                focus: 25,
                                brk: 5,
                              },
                              {
                                id: 'steady',
                                badge: 'BALANCED',
                                tone: 'medium' as const,
                                title: 'Standard Recall',
                                focus: 35,
                                brk: 8,
                              },
                              {
                                id: 'deep',
                                badge: 'DEEP',
                                tone: 'hard' as const,
                                title: 'Deep Retrieval',
                                focus: 50,
                                brk: 10,
                              },
                            ] as const
                          ).map((item) => {
                            const selected =
                              studyGameState.activeRecall.focusMinutes === item.focus &&
                              studyGameState.activeRecall.breakMinutes === item.brk;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  playDeskClick();
                                  onUpdateStudyGameState((prev) => ({
                                    ...prev,
                                    activeRecall: {
                                      ...prev.activeRecall,
                                      focusMinutes: item.focus,
                                      breakMinutes: item.brk,
                                    },
                                  }));
                                }}
                                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer space-y-2 ${
                                  selected ? presetCardActiveCls : presetCardIdleCls
                                }`}
                              >
                                <span
                                  className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold tracking-wider uppercase ${pillTag(
                                    item.tone
                                  )}`}
                                >
                                  {item.badge}
                                </span>
                                <div>
                                  <div className={`text-sm font-bold ${headlineCls}`}>{item.title}</div>
                                  <div className={`text-[11px] mt-0.5 ${mutedCls}`}>
                                    {item.focus}m study · {item.brk}m break
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-3">
                        <div>
                          <div className={`text-[10.5px] font-mono uppercase tracking-[0.08em] font-bold ${eyebrowCls}`}>
                            YOUR RECALL ROUTINE
                          </div>
                          <p className={`text-xs font-sans mt-0.5 ${mutedCls}`}>
                            Adjust study and recovery break lengths anytime (25–50m focus, 5–10m break).
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <label className="space-y-1 block">
                            <span className={`text-xs font-semibold block ${mutedCls}`}>Focus block</span>
                            <div className={inputBoxCls}>
                              <input
                                type="number"
                                min={25}
                                max={50}
                                value={studyGameState.activeRecall.focusMinutes}
                                onChange={(e) => {
                                  const val = Math.max(25, Math.min(50, parseInt(e.target.value, 10) || 25));
                                  onUpdateStudyGameState((prev) => ({
                                    ...prev,
                                    activeRecall: { ...prev.activeRecall, focusMinutes: val },
                                  }));
                                }}
                                className={numberInputCls}
                              />
                              <span className={`text-xs ${mutedCls}`}>minutes</span>
                            </div>
                          </label>

                          <label className="space-y-1 block">
                            <span className={`text-xs font-semibold block ${mutedCls}`}>Recovery break</span>
                            <div className={inputBoxCls}>
                              <input
                                type="number"
                                min={5}
                                max={10}
                                value={studyGameState.activeRecall.breakMinutes}
                                onChange={(e) => {
                                  const val = Math.max(5, Math.min(10, parseInt(e.target.value, 10) || 5));
                                  onUpdateStudyGameState((prev) => ({
                                    ...prev,
                                    activeRecall: { ...prev.activeRecall, breakMinutes: val },
                                  }));
                                }}
                                className={numberInputCls}
                              />
                              <span className={`text-xs ${mutedCls}`}>minutes</span>
                            </div>
                          </label>
                        </div>

                        {renderOptionalDailyTargetRow()}
                      </div>
                    </>
                  )}

                  {/* 3. SPACED REPETITION SETUP */}
                  {studyGameState.activeMode === 'spaced_repetition' && (
                    <>
                      <div className="space-y-3">
                        <div>
                          <div className={`text-[10.5px] font-mono uppercase tracking-[0.08em] font-semibold ${mutedCls}`}>
                            SPACED REPETITION SETUP
                          </div>
                          <h4 className={`text-base font-bold mt-0.5 ${headlineCls}`}>
                            Choose review cadence
                          </h4>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          {(
                            [
                              {
                                id: 'light',
                                badge: 'QUICK',
                                tone: 'easy' as const,
                                title: 'Short Check',
                                mins: 20,
                                intervals: [1, 3, 7],
                              },
                              {
                                id: 'standard',
                                badge: 'STANDARD',
                                tone: 'medium' as const,
                                title: 'Core Deck',
                                mins: 25,
                                intervals: [1, 3, 7, 14],
                              },
                              {
                                id: 'deep',
                                badge: 'EXTENDED',
                                tone: 'hard' as const,
                                title: 'Deep Retention',
                                mins: 40,
                                intervals: [1, 2, 5, 14, 30],
                              },
                            ] as const
                          ).map((item) => {
                            const selected =
                              studyGameState.spacedRepetition.defaultSessionMinutes === item.mins &&
                              studyGameState.spacedRepetition.defaultIntervalsDays.join(',') ===
                                item.intervals.join(',');
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  playDeskClick();
                                  setSpacedIntervalsDraft(item.intervals.join(', '));
                                  onUpdateStudyGameState((prev) => ({
                                    ...prev,
                                    spacedRepetition: {
                                      ...prev.spacedRepetition,
                                      defaultSessionMinutes: item.mins,
                                      defaultIntervalsDays: [...item.intervals],
                                    },
                                  }));
                                }}
                                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer space-y-2 ${
                                  selected ? presetCardActiveCls : presetCardIdleCls
                                }`}
                              >
                                <span
                                  className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold tracking-wider uppercase ${pillTag(
                                    item.tone
                                  )}`}
                                >
                                  {item.badge}
                                </span>
                                <div>
                                  <div className={`text-sm font-bold ${headlineCls}`}>{item.title}</div>
                                  <div className={`text-[11px] mt-0.5 ${mutedCls}`}>
                                    {item.mins}m · {item.intervals.join(', ')}d
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-3">
                        <div>
                          <div className={`text-[10.5px] font-mono uppercase tracking-[0.08em] font-bold ${eyebrowCls}`}>
                            YOUR REVIEW SCHEDULE
                          </div>
                          <p className={`text-xs font-sans mt-0.5 ${mutedCls}`}>
                            Add or reschedule review topics directly on the main desk card ({studyGameState.spacedRepetition.topics.length} saved).
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <label className="space-y-1 block">
                            <span className={`text-xs font-semibold block ${mutedCls}`}>
                              Review duration (20–40m)
                            </span>
                            <div className={inputBoxCls}>
                              <input
                                type="number"
                                min={20}
                                max={40}
                                value={studyGameState.spacedRepetition.defaultSessionMinutes}
                                onChange={(e) => {
                                  const val = Math.max(20, Math.min(40, parseInt(e.target.value, 10) || 25));
                                  onUpdateStudyGameState((prev) => ({
                                    ...prev,
                                    spacedRepetition: {
                                      ...prev.spacedRepetition,
                                      defaultSessionMinutes: val,
                                    },
                                  }));
                                }}
                                className={numberInputCls}
                              />
                              <span className={`text-xs ${mutedCls}`}>minutes</span>
                            </div>
                          </label>

                          <label className="space-y-1 block">
                            <span className={`text-xs font-semibold block ${mutedCls}`}>
                              Review intervals (days)
                            </span>
                            <div className={inputBoxCls}>
                              <input
                                type="text"
                                value={spacedIntervalsDraft}
                                onChange={(e) => setSpacedIntervalsDraft(e.target.value)}
                                onBlur={() => {
                                  const parsed = parseIntervalsInput(spacedIntervalsDraft);
                                  setSpacedIntervalsDraft(parsed.join(', '));
                                  onUpdateStudyGameState((prev) => ({
                                    ...prev,
                                    spacedRepetition: {
                                      ...prev.spacedRepetition,
                                      defaultIntervalsDays: parsed,
                                    },
                                  }));
                                }}
                                placeholder="1, 3, 7, 14"
                                className={`flex-1 bg-transparent text-sm font-mono font-semibold focus:outline-none ${headlineCls}`}
                              />
                            </div>
                          </label>
                        </div>

                        {renderOptionalDailyTargetRow()}
                      </div>
                    </>
                  )}

                  {/* 4. KAIZEN SETUP */}
                  {studyGameState.activeMode === 'kaizen' && (
                    <>
                      <div className="space-y-3">
                        <div>
                          <div className={`text-[10.5px] font-mono uppercase tracking-[0.08em] font-semibold ${mutedCls}`}>
                            KAIZEN SETUP
                          </div>
                          <h4 className={`text-base font-bold mt-0.5 ${headlineCls}`}>
                            Choose your starting milestone
                          </h4>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          {(
                            [
                              {
                                id: 'gentle',
                                badge: 'GENTLE',
                                tone: 'easy' as const,
                                title: 'Small Spark',
                                target: 30,
                                step: 5,
                                block: 30,
                              },
                              {
                                id: 'steady',
                                badge: 'STEADY',
                                tone: 'medium' as const,
                                title: 'Daily Climb',
                                target: 45,
                                step: 10,
                                block: 35,
                              },
                              {
                                id: 'ambitious',
                                badge: 'BOLD',
                                tone: 'hard' as const,
                                title: 'Deep Builder',
                                target: 90,
                                step: 15,
                                block: 50,
                              },
                            ] as const
                          ).map((item) => {
                            const selected =
                              studyGameState.kaizen.dailyTargetMinutes === item.target &&
                              studyGameState.kaizen.stepMinutes === item.step;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  playDeskClick();
                                  onUpdateStudyGameState((prev) => ({
                                    ...prev,
                                    kaizen: {
                                      ...prev.kaizen,
                                      dailyTargetMinutes: item.target,
                                      stepMinutes: item.step,
                                      sessionMinutes: item.block,
                                      pendingIncrease: null,
                                    },
                                  }));
                                }}
                                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer space-y-2 ${
                                  selected ? presetCardActiveCls : presetCardIdleCls
                                }`}
                              >
                                <span
                                  className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold tracking-wider uppercase ${pillTag(
                                    item.tone
                                  )}`}
                                >
                                  {item.badge}
                                </span>
                                <div>
                                  <div className={`text-sm font-bold ${headlineCls}`}>{item.title}</div>
                                  <div className={`text-[11px] mt-0.5 ${mutedCls}`}>
                                    {item.target}m goal · +{item.step}m step
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className={`text-[10.5px] font-mono uppercase tracking-[0.08em] font-bold ${eyebrowCls}`}>
                              YOUR KAIZEN PACE
                            </div>
                            <p className={`text-xs font-sans mt-0.5 ${mutedCls}`}>
                              Targets grow only when you hit today&apos;s goal and confirm the prompt.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              playDeskClick();
                              onUpdateStudyGameState((prev) => ({
                                ...prev,
                                kaizen: {
                                  ...prev.kaizen,
                                  isPacePaused: !prev.kaizen.isPacePaused,
                                  pendingIncrease: !prev.kaizen.isPacePaused
                                    ? null
                                    : prev.kaizen.pendingIncrease,
                                },
                              }));
                            }}
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer shrink-0 ${
                              studyGameState.kaizen.isPacePaused
                                ? isPearl
                                  ? 'bg-[#fef3c7] border-[#f59e0b] text-[#92400e]'
                                  : 'bg-amber-500/20 border-amber-400 text-amber-200'
                                : isPearl
                                ? 'bg-[#ffffff] border-[#e2c6d4] text-[#523346] hover:border-[#be123c]'
                                : 'bg-zinc-900 border-zinc-700 text-zinc-200 hover:border-amber-400'
                            }`}
                          >
                            {studyGameState.kaizen.isPacePaused ? 'Resume step-ups' : 'Pause step-ups'}
                          </button>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          <label className="space-y-1 block">
                            <span className={`text-xs font-semibold block ${mutedCls}`}>Daily goal</span>
                            <div className={inputBoxCls}>
                              <input
                                type="number"
                                min={15}
                                max={720}
                                value={studyGameState.kaizen.dailyTargetMinutes}
                                onChange={(e) => {
                                  const val = Math.max(15, Math.min(720, parseInt(e.target.value, 10) || 45));
                                  onUpdateStudyGameState((prev) => ({
                                    ...prev,
                                    kaizen: {
                                      ...prev.kaizen,
                                      dailyTargetMinutes: val,
                                      pendingIncrease: null,
                                    },
                                  }));
                                }}
                                className={numberInputCls}
                              />
                              <span className={`text-xs ${mutedCls}`}>min</span>
                            </div>
                          </label>

                          <label className="space-y-1 block">
                            <span className={`text-xs font-semibold block ${mutedCls}`}>Step-up</span>
                            <div className={inputBoxCls}>
                              <input
                                type="number"
                                min={5}
                                max={45}
                                value={studyGameState.kaizen.stepMinutes}
                                onChange={(e) => {
                                  const val = Math.max(5, Math.min(45, parseInt(e.target.value, 10) || 10));
                                  onUpdateStudyGameState((prev) => ({
                                    ...prev,
                                    kaizen: { ...prev.kaizen, stepMinutes: val },
                                  }));
                                }}
                                className={numberInputCls}
                              />
                              <span className={`text-xs ${mutedCls}`}>min</span>
                            </div>
                          </label>

                          <label className="space-y-1 block">
                            <span className={`text-xs font-semibold block ${mutedCls}`}>Focus block</span>
                            <div className={inputBoxCls}>
                              <input
                                type="number"
                                min={30}
                                max={60}
                                value={studyGameState.kaizen.sessionMinutes}
                                onChange={(e) => {
                                  const val = Math.max(30, Math.min(60, parseInt(e.target.value, 10) || 35));
                                  onUpdateStudyGameState((prev) => ({
                                    ...prev,
                                    kaizen: { ...prev.kaizen, sessionMinutes: val },
                                  }));
                                }}
                                className={numberInputCls}
                              />
                              <span className={`text-xs ${mutedCls}`}>min</span>
                            </div>
                          </label>

                          <label className="space-y-1 block">
                            <span className={`text-xs font-semibold block ${mutedCls}`}>Break</span>
                            <div className={inputBoxCls}>
                              <input
                                type="number"
                                min={5}
                                max={10}
                                value={studyGameState.kaizen.breakMinutes}
                                onChange={(e) => {
                                  const val = Math.max(5, Math.min(10, parseInt(e.target.value, 10) || 5));
                                  onUpdateStudyGameState((prev) => ({
                                    ...prev,
                                    kaizen: { ...prev.kaizen, breakMinutes: val },
                                  }));
                                }}
                                className={numberInputCls}
                              />
                              <span className={`text-xs ${mutedCls}`}>min</span>
                            </div>
                          </label>
                        </div>
                      </div>
                    </>
                  )}

                  {/* 5. HANSEI REFLECTION SETUP */}
                  {studyGameState.activeMode === 'hansei' && (
                    <>
                      <div className="space-y-3">
                        <div>
                          <div className={`text-[10.5px] font-mono uppercase tracking-[0.08em] font-semibold ${mutedCls}`}>
                            HANSEI REFLECTION SETUP
                          </div>
                          <h4 className={`text-base font-bold mt-0.5 ${headlineCls}`}>
                            Choose reflection length
                          </h4>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          {(
                            [
                              { id: 'quick', badge: 'QUICK', tone: 'easy' as const, title: '3m Note', mins: 3 },
                              { id: 'classic', badge: 'CLASSIC', tone: 'medium' as const, title: '5m Reset', mins: 5 },
                              { id: 'deep', badge: 'DEEP', tone: 'hard' as const, title: '10m Journal', mins: 10 },
                            ] as const
                          ).map((item) => {
                            const selected = studyGameState.hansei.reflectionTimerMinutes === item.mins;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  playDeskClick();
                                  onUpdateStudyGameState((prev) => ({
                                    ...prev,
                                    hansei: { ...prev.hansei, reflectionTimerMinutes: item.mins },
                                  }));
                                }}
                                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer space-y-2 ${
                                  selected ? presetCardActiveCls : presetCardIdleCls
                                }`}
                              >
                                <span
                                  className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold tracking-wider uppercase ${pillTag(
                                    item.tone
                                  )}`}
                                >
                                  {item.badge}
                                </span>
                                <div>
                                  <div className={`text-sm font-bold ${headlineCls}`}>{item.title}</div>
                                  <div className={`text-[11px] mt-0.5 ${mutedCls}`}>
                                    {item.mins}m private timer
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-3">
                        <div>
                          <div className={`text-[10.5px] font-mono uppercase tracking-[0.08em] font-bold ${eyebrowCls}`}>
                            YOUR REFLECTION PREFERENCES
                          </div>
                          <p className={`text-xs font-sans mt-0.5 ${mutedCls}`}>
                            Reflections stay strictly private and editable ({studyGameState.hansei.entries.length} saved).
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                          <label className="space-y-1 block">
                            <span className={`text-xs font-semibold block ${mutedCls}`}>Reflection timer</span>
                            <div className={inputBoxCls}>
                              <input
                                type="number"
                                min={2}
                                max={15}
                                value={studyGameState.hansei.reflectionTimerMinutes}
                                onChange={(e) => {
                                  const val = Math.max(2, Math.min(15, parseInt(e.target.value, 10) || 5));
                                  onUpdateStudyGameState((prev) => ({
                                    ...prev,
                                    hansei: { ...prev.hansei, reflectionTimerMinutes: val },
                                  }));
                                }}
                                className={numberInputCls}
                              />
                              <span className={`text-xs ${mutedCls}`}>minutes</span>
                            </div>
                          </label>

                          <div className="space-y-2 text-xs">
                            <label className={`flex items-center justify-between gap-2 cursor-pointer ${headlineCls}`}>
                              <span>Prompt after sessions</span>
                              <input
                                type="checkbox"
                                checked={studyGameState.hansei.promptEndOfSession}
                                onChange={(e) =>
                                  onUpdateStudyGameState((prev) => ({
                                    ...prev,
                                    hansei: { ...prev.hansei, promptEndOfSession: e.target.checked },
                                  }))
                                }
                              />
                            </label>
                            <label className={`flex items-center justify-between gap-2 cursor-pointer ${headlineCls}`}>
                              <span>Optional evening nudge</span>
                              <input
                                type="checkbox"
                                checked={studyGameState.hansei.promptEndOfDay}
                                onChange={(e) =>
                                  onUpdateStudyGameState((prev) => ({
                                    ...prev,
                                    hansei: { ...prev.hansei, promptEndOfDay: e.target.checked },
                                  }))
                                }
                              />
                            </label>
                          </div>
                        </div>

                        {renderOptionalDailyTargetRow()}
                      </div>
                    </>
                  )}

                  {/* 6. BANK MODE SETUP */}
                  {studyGameState.activeMode === 'bank' && (
                    <div className="space-y-3">
                      <div>
                        <div className={`text-[10.5px] font-mono uppercase tracking-[0.08em] font-semibold ${mutedCls}`}>
                          BANK MODE SETUP
                        </div>
                        <h4 className={`text-base font-bold mt-0.5 ${headlineCls}`}>
                          6-Hour Quota &amp; 2-Hour Break Bank
                        </h4>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div className={`p-3.5 rounded-xl border space-y-1.5 ${presetCardActiveCls}`}>
                          <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase ${pillTag('easy')}`}>
                            DAILY QUOTA
                          </span>
                          <div className={`text-sm font-bold ${headlineCls}`}>6 Hours Study</div>
                          <div className={`text-[11px] ${mutedCls}`}>360m target every weekday</div>
                        </div>
                        <div className={`p-3.5 rounded-xl border space-y-1.5 ${presetCardIdleCls}`}>
                          <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase ${pillTag('medium')}`}>
                            BREAK BANK
                          </span>
                          <div className={`text-sm font-bold ${headlineCls}`}>2 Hours Allowance</div>
                          <div className={`text-[11px] ${mutedCls}`}>Resets fresh daily at 00:00</div>
                        </div>
                        <div className={`p-3.5 rounded-xl border space-y-1.5 ${presetCardIdleCls}`}>
                          <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase ${pillTag('hard')}`}>
                            CATCH-UP
                          </span>
                          <div className={`text-sm font-bold ${headlineCls}`}>Carry-Forward</div>
                          <div className={`text-[11px] ${mutedCls}`}>Vault &amp; weekend clearance</div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Divider + Plain-English HOW IT WORKS */}
                  <div className={`pt-4 border-t space-y-1.5 ${dividerCls}`}>
                    <div className={`text-[10.5px] font-mono uppercase tracking-[0.08em] font-bold ${mutedCls}`}>
                      HOW IT WORKS
                    </div>
                    <p className={`text-xs sm:text-[13px] font-sans leading-relaxed ${headlineCls}`}>
                      {activeMeta.description}
                    </p>
                    <p className={`text-xs font-sans leading-relaxed ${mutedCls}`}>
                      {activeMeta.howToPlay.howProgressCounts}
                    </p>
                  </div>

                  {/* Bottom Tinted Summary Footer (matches screenshot) */}
                  <div
                    className={`rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 ${bottomBarCls}`}
                  >
                    <span className="text-xs font-bold">{selectedSummaryText}</span>
                    <button
                      type="button"
                      onClick={() => {
                        playDeskClick();
                        onClose();
                      }}
                      className={`text-xs font-bold underline-offset-2 hover:underline cursor-pointer ${
                        isPearl ? 'text-[#be123c]' : isAmoled ? 'text-white' : 'text-emerald-300'
                      }`}
                    >
                      Start this routine
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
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
