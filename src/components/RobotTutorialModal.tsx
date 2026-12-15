import confetti from 'canvas-confetti';
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Command,
  Database,
  EyeOff,
  Flame,
  Gamepad2,
  GripHorizontal,
  LayoutGrid,
  Moon,
  Music,
  Palette,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  UserCircle2,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LayoutPrefs } from '../hooks/useLayoutPrefs';
import { playDeskClick, playEarnedChime } from '../lib/audioAlert';
import { ReleaseTutorialStep } from '../lib/releaseTutorials';
import {
  getActiveModeDisplayMeta,
  getCustomDailyTargetMinutes,
  getModeBreakRuleInfo,
  STUDY_MODE_META,
  StudyGameModesState,
} from '../lib/studyGameModes';
import { StudioThemeId } from '../types/tracker';
import type { SettingsTabId } from './SettingsPanel';

const KAIRA_PORTRAIT_URL = '/assets/aistudio/Gemini_Generated_Image_bkaz23bkaz23bkaz_a951a293.png';

export interface TutorialOverlayControl {
  accountOpen: boolean;
  settingsOpen: boolean;
  settingsTab?: SettingsTabId;
}

interface RobotTutorialModalProps {
  isOpen: boolean;
  isReleaseTutorial?: boolean;
  stepIds?: readonly string[];
  releaseSteps?: readonly ReleaseTutorialStep[];
  onSkipForNow: () => void;
  onDoNotShowAgain: () => void;
  onCompleteLesson: () => void;
  onNavigateTab: (tab: 'desk' | 'timeline' | 'achievements' | 'vault') => void;
  onControlOverlays?: (control: TutorialOverlayControl) => void;
  studyGameState?: StudyGameModesState;
  studioTheme?: StudioThemeId;
  layoutPrefs?: LayoutPrefs;
  userName?: string;
}

interface WalkthroughStep {
  id: string;
  targetElementId: string;
  targetTab: 'desk' | 'timeline' | 'achievements' | 'vault';
  opensModal?: 'account' | 'settings';
  settingsTab?: SettingsTabId;
  layoutVisibilityKey?: keyof LayoutPrefs;
  sectionTag: string;
  title: string;
  whatItIsFor: string;
  howToUse?: string[];
  iconKey:
    | 'command'
    | 'timetable'
    | 'tasks'
    | 'focus'
    | 'break'
    | 'sleep'
    | 'habits'
    | 'timeline'
    | 'vault'
    | 'achievements'
    | 'profile'
    | 'games'
    | 'look'
    | 'layout'
    | 'reminders'
    | 'data';
}

interface ArrowGeometry {
  startX: number;
  startY: number;
  ctrlX: number;
  ctrlY: number;
  endX: number;
  endY: number;
}

const BASE_WALKTHROUGH_STEPS: WalkthroughStep[] = [
  {
    id: 'command',
    targetElementId: 'section-command',
    targetTab: 'desk',
    layoutVisibilityKey: 'deskTimer',
    sectionTag: 'Desk Presence',
    title: 'Desk Command & Daily Wrap-Up',
    whatItIsFor:
      'Tracks your active time sitting at the desk and opens your clean end-of-day wrap-up when you log out.',
    howToUse: [
      'Click Login when you start working so your presence clock begins counting.',
      'Click Logout at day end to review completed hours and wrap up cleanly.',
    ],
    iconKey: 'command',
  },
  {
    id: 'timetable',
    targetElementId: 'section-timetable',
    targetTab: 'desk',
    layoutVisibilityKey: 'timetable',
    sectionTag: 'Daily Timetable',
    title: 'Timetable Schedule',
    whatItIsFor:
      'Organizes your day into color-coded study and routine blocks with optional reminder cues when each period begins.',
    howToUse: [
      'Add custom periods or load a starter template to structure your mornings and evenings.',
      'Check off completed blocks to keep daily momentum visible.',
    ],
    iconKey: 'timetable',
  },
  {
    id: 'tasks',
    targetElementId: 'section-tasks',
    targetTab: 'desk',
    layoutVisibilityKey: 'tasks',
    sectionTag: 'Today Focus',
    title: 'Priority Tasks Queue',
    whatItIsFor:
      'Keeps your urgent deliverables pinned right above your focus timer so you always know what to tackle next.',
    howToUse: [
      'Add quick tasks inline or open the full Tasks tab for Kanban columns and deadlines.',
      'Tick completed tasks off to earn clean progress satisfaction.',
    ],
    iconKey: 'tasks',
  },
  {
    id: 'focus',
    targetElementId: 'section-focus',
    targetTab: 'desk',
    sectionTag: 'Core Study Studio',
    title: '6-Hour Study Quota',
    whatItIsFor:
      'Tracks your daily deep focus goal with live session timers, quick topic presets, and accurate manual time logging.',
    howToUse: [
      'Pick a topic chip or type your own, then start your focus session.',
      'Tap the Clock icon anytime to log a past session you forgot to start live.',
    ],
    iconKey: 'focus',
  },
  {
    id: 'break',
    targetElementId: 'section-break',
    targetTab: 'desk',
    layoutVisibilityKey: 'breakBank',
    sectionTag: 'Recovery Timer',
    title: '2-Hour Break Bank',
    whatItIsFor:
      'Protects your focus rhythm by tracking rest breaks cleanly and alerting you when it is time to return.',
    howToUse: [
      'Start a break whenever you step away so rest stays intentional and balanced.',
      'End your break as soon as you return to resume deep focus smoothly.',
    ],
    iconKey: 'break',
  },
  {
    id: 'sleep',
    targetElementId: 'section-sleep',
    targetTab: 'desk',
    layoutVisibilityKey: 'sleep',
    sectionTag: 'Rest & Recovery',
    title: 'Restorative Sleep Tracker',
    whatItIsFor:
      'Records your overnight sleep schedule so your 24-hour timeline shows real rest instead of unaccounted gaps.',
    howToUse: [
      'Click Log Sleep and choose bedtime to wake-up (or use a quick preset).',
      'Use the Night Timer option whenever you want to track sleep live.',
    ],
    iconKey: 'sleep',
  },
  {
    id: 'habits',
    targetElementId: 'section-habits',
    targetTab: 'desk',
    layoutVisibilityKey: 'habits',
    sectionTag: 'Daily Routines',
    title: 'Habits & Sub-Habits',
    whatItIsFor:
      'Builds consistency across personal routines like Riyaz, workouts, or reading using timers, counters, and split steps.',
    howToUse: [
      'Start a habit timer live or click Customize Habits to add routines of your own.',
      'Split larger habits into equal sub-steps for effortless daily completion.',
    ],
    iconKey: 'habits',
  },
  {
    id: 'timeline',
    targetElementId: 'section-timeline',
    targetTab: 'desk',
    sectionTag: 'Analytics Studio',
    title: 'Activity Progress Studio',
    whatItIsFor:
      'Visualizes every logged minute across 24-hour strips, weekly bars, 8-week trends, and 12-month history.',
    howToUse: [
      'Filter by All Activities, Study, Sleep, Break, or Habits to spot real patterns.',
      'Switch visual templates anytime between Minimal Bars, Growth Cards, and Matrix.',
    ],
    iconKey: 'timeline',
  },
  {
    id: 'vault',
    targetElementId: 'section-vault',
    targetTab: 'vault',
    sectionTag: 'Vault Archive',
    title: 'Vault of Lost Time',
    whatItIsFor:
      'Safely holds unfinished Bank Mode shortfalls so each new morning starts clear while letting you reclaim hours anytime.',
    howToUse: [
      'Review any archived entry and choose Carry Forward or Write Reason whenever ready.',
    ],
    iconKey: 'vault',
  },
  {
    id: 'achievements',
    targetElementId: 'section-achievements',
    targetTab: 'achievements',
    layoutVisibilityKey: 'achievements',
    sectionTag: 'Milestones & Ticker',
    title: 'Personal Wins & Ticker',
    whatItIsFor:
      'Saves your proudest study wins and scrolls them gently across the top ticker bar to keep motivation alive.',
    howToUse: [
      'Add a personal milestone anytime and customize how often it flashes at the top.',
    ],
    iconKey: 'achievements',
  },
  {
    id: 'profile-identity',
    targetElementId: 'section-account-identity',
    targetTab: 'desk',
    opensModal: 'account',
    sectionTag: 'Profile · Rank & Identity',
    title: 'Your Profile, Rank & Archetype Tag',
    whatItIsFor:
      'Displays your custom avatar, editable name, daily streak, study archetype tag, and live Rank progress ring.',
    howToUse: [
      'Click your name or avatar anytime to personalize your identity card.',
      'Stay consistent day after day to unlock higher Rank tiers.',
    ],
    iconKey: 'profile',
  },
  {
    id: 'profile-xp',
    targetElementId: 'section-account-xp',
    targetTab: 'desk',
    opensModal: 'account',
    sectionTag: 'Profile · XP & Piggybank',
    title: 'Level XP, Morning Piggybank & Badges',
    whatItIsFor:
      'Collects today’s logged study, habit, and active presence XP inside the glowing Piggybank for tomorrow morning’s deposit.',
    howToUse: [
      'Watch the Piggybank meter fill up as you log deep focus and routines today.',
      'Tap any badge card below to inspect milestone unlock targets.',
    ],
    iconKey: 'achievements',
  },
  {
    id: 'settings-games',
    targetElementId: 'section-settings-games',
    targetTab: 'desk',
    opensModal: 'settings',
    settingsTab: 'games',
    sectionTag: 'Settings · Priority 1',
    title: 'Study Game Modes & Challenges',
    whatItIsFor:
      'Your top Settings priority: pick and customize Classic Pomodoro, Study Sprint, Exam Routine, Active Recall, Spaced Repetition, Kaizen, Hansei, or Bank Mode.',
    howToUse: [
      'Select any Study Game Mode card to tailor focus intervals, break durations, or daily targets.',
      'Tap How to play anytime to inspect that mode’s exact rules.',
    ],
    iconKey: 'games',
  },
  {
    id: 'settings-look',
    targetElementId: 'section-settings-look',
    targetTab: 'desk',
    opensModal: 'settings',
    settingsTab: 'look',
    sectionTag: 'Settings · Appearance',
    title: 'Studio Themes & Typography',
    whatItIsFor:
      'Transforms your entire workspace cleanly between Pearl Daylight, Midnight Emerald, AMOLED Obsidian, Cosmic, and curated font styles.',
    howToUse: [
      'Pick Pearl Daylight for bright focus or switch to dark themes at night.',
      'Choose a font style preset that feels clearest for long study sessions.',
    ],
    iconKey: 'look',
  },
  {
    id: 'settings-layout',
    targetElementId: 'section-settings-layout',
    targetTab: 'desk',
    opensModal: 'settings',
    settingsTab: 'layout',
    sectionTag: 'Settings · Workspace',
    title: 'Quick Presets & Section Order',
    whatItIsFor:
      'Lets you switch layout presets, drag-reorder homepage sections or top bar tabs, and show or hide optional modules.',
    howToUse: [
      'Tap Quick Presets for instant workspace organization or customize row order.',
      'Turn optional modules off without losing any of their saved records.',
    ],
    iconKey: 'layout',
  },
  {
    id: 'settings-reminders',
    targetElementId: 'section-settings-reminders',
    targetTab: 'desk',
    opensModal: 'settings',
    settingsTab: 'reminders',
    sectionTag: 'Settings · Reminders',
    title: 'Smart Check-Ins, Quiet Hours & Sounds',
    whatItIsFor:
      'Controls study focus check-ins, break return nudges, overnight quiet hours, desktop notifications, and click or chime sounds.',
    howToUse: [
      'Adjust reminder intervals and configure sleep quiet hours in one drawer.',
      'Preview built-in chimes or import your own short audio clips.',
    ],
    iconKey: 'reminders',
  },
  {
    id: 'settings-data',
    targetElementId: 'section-settings-data',
    targetTab: 'desk',
    opensModal: 'settings',
    settingsTab: 'data',
    sectionTag: 'Settings · Data & Reset',
    title: 'Backups, Replay Tutorial & Safe Reset',
    whatItIsFor:
      'Downloads or restores complete JSON backups across Web and Desktop, replays Kaira’s tour anytime, or wipes local data cleanly.',
    howToUse: [
      'Export a JSON backup periodically so logs, XP, habits, and quotas transfer effortlessly.',
      'Replay this guide via Start Tutorial, or type RESET inside Reset App to start fresh.',
    ],
    iconKey: 'data',
  },
];

function renderStepIcon(iconKey: WalkthroughStep['iconKey'], className: string) {
  switch (iconKey) {
    case 'command':
      return <Command className={className} />;
    case 'timetable':
      return <CalendarDays className={className} />;
    case 'tasks':
      return <CheckSquare className={className} />;
    case 'focus':
      return <BookOpen className={className} />;
    case 'break':
      return <Coffee className={className} />;
    case 'sleep':
      return <Moon className={className} />;
    case 'habits':
      return <Music className={className} />;
    case 'timeline':
      return <BarChart3 className={className} />;
    case 'vault':
      return <ShieldAlert className={className} />;
    case 'achievements':
      return <Award className={className} />;
    case 'profile':
      return <UserCircle2 className={className} />;
    case 'games':
      return <Gamepad2 className={className} />;
    case 'look':
      return <Palette className={className} />;
    case 'layout':
      return <LayoutGrid className={className} />;
    case 'reminders':
      return <Bell className={className} />;
    case 'data':
      return <Database className={className} />;
  }
}

export const RobotTutorialModal: React.FC<RobotTutorialModalProps> = ({
  isOpen,
  isReleaseTutorial = false,
  stepIds,
  releaseSteps,
  onSkipForNow,
  onDoNotShowAgain,
  onCompleteLesson,
  onNavigateTab,
  onControlOverlays,
  studyGameState,
  studioTheme = 'pearl',
  layoutPrefs,
  userName,
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [typedCount, setTypedCount] = useState(0);
  const [dockTop, setDockTop] = useState(false);
  const [arrowGeo, setArrowGeo] = useState<ArrowGeometry | null>(null);
  const [targetPulsePoint, setTargetPulsePoint] = useState<{ x: number; y: number } | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  // Draggable & resizable window state (null = automatic smart dock & responsive width)
  const [customPos, setCustomPos] = useState<{ x: number; y: number } | null>(null);
  const [customSize, setCustomSize] = useState<{ width: number; height: number } | null>(null);
  const [isDraggingOrResizing, setIsDraggingOrResizing] = useState(false);

  const guideCardRef = useRef<HTMLDivElement | null>(null);
  const onNavigateTabRef = useRef(onNavigateTab);
  onNavigateTabRef.current = onNavigateTab;
  const onControlOverlaysRef = useRef(onControlOverlays);
  onControlOverlaysRef.current = onControlOverlays;

  const isPearl = studioTheme === 'pearl';

  const visibleSteps = useMemo<WalkthroughStep[]>(() => {
    if (isReleaseTutorial && releaseSteps && releaseSteps.length > 0) {
      return releaseSteps.map((s) => ({
        ...s,
        howToUse: s.howToUse ?? [],
      }));
    }
    const selectedStepIds = stepIds ? new Set(stepIds) : null;
    return BASE_WALKTHROUGH_STEPS.filter((step) => {
      if (selectedStepIds && !selectedStepIds.has(step.id)) return false;
      if (step.id === 'vault' && studyGameState && studyGameState.activeMode !== 'bank') {
        return false;
      }
      if (step.layoutVisibilityKey && layoutPrefs) {
        return layoutPrefs[step.layoutVisibilityKey] !== false;
      }
      return true;
    });
  }, [isReleaseTutorial, layoutPrefs, releaseSteps, stepIds, studyGameState]);

  const safeStepIndex = Math.min(stepIndex, Math.max(0, visibleSteps.length - 1));
  const rawStep = visibleSteps[safeStepIndex] || BASE_WALKTHROUGH_STEPS[0];

  const step = useMemo(() => {
    if (isReleaseTutorial && releaseSteps && releaseSteps.length > 0) {
      return rawStep;
    }
    if (!studyGameState || studyGameState.activeMode === 'bank') {
      return rawStep;
    }
    const modeDisplay = getActiveModeDisplayMeta(studyGameState);
    const modeMeta = STUDY_MODE_META[studyGameState.activeMode];
    if (rawStep.id === 'focus') {
      const customTarget = getCustomDailyTargetMinutes(studyGameState);
      return {
        ...rawStep,
        title: modeDisplay.title,
        whatItIsFor: `${modeMeta.description}${
          customTarget
            ? ` Measures progress against your ${customTarget}m custom daily goal.`
            : ' Runs on its own pacing rules without a forced 6-hour quota.'
        }`,
        howToUse: [
          ...modeMeta.howToPlay.sessionRules.slice(0, 2),
          'Switch modes or adjust timers anytime in Settings -> Games.',
        ],
      };
    }
    if (rawStep.id === 'break') {
      const breakInfo = getModeBreakRuleInfo(studyGameState);
      return {
        ...rawStep,
        title: breakInfo.cardTitle,
        whatItIsFor: `${breakInfo.subtitle}. Built for ${modeDisplay.shortLabel} with no 2-hour Break Bank cap.`,
        howToUse: [
          `Tap "${breakInfo.primaryLabel}" whenever you pause for rest.`,
          modeMeta.howToPlay.breakRules[0] || 'End your break cleanly when resuming focus.',
        ],
      };
    }
    return rawStep;
  }, [rawStep, studyGameState]);

  // Reset step on open
  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
      setArrowGeo(null);
      setTargetPulsePoint(null);
    }
  }, [isOpen]);

  // Keep dragged/resized box clamped inside viewport on window resize
  useEffect(() => {
    if (!isOpen) return;
    const handleViewportResize = () => {
      setCustomSize((prev) => {
        if (!prev) return null;
        return {
          width: Math.max(320, Math.min(prev.width, window.innerWidth - 16)),
          height: Math.max(260, Math.min(prev.height, window.innerHeight - 16)),
        };
      });
      setCustomPos((prev) => {
        if (!prev || !guideCardRef.current) return prev;
        const rect = guideCardRef.current.getBoundingClientRect();
        return {
          x: Math.max(8, Math.min(prev.x, window.innerWidth - rect.width - 8)),
          y: Math.max(8, Math.min(prev.y, window.innerHeight - rect.height - 8)),
        };
      });
    };
    window.addEventListener('resize', handleViewportResize);
    return () => window.removeEventListener('resize', handleViewportResize);
  }, [isOpen]);

  // Typewriter slow character reveal for short feature description
  useEffect(() => {
    if (!isOpen) return;
    const textLen = step.whatItIsFor.length;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setTypedCount(textLen);
      return;
    }

    setTypedCount(0);
    const interval = window.setInterval(() => {
      setTypedCount((prev) => {
        if (prev >= textLen) {
          window.clearInterval(interval);
          return textLen;
        }
        return prev + 1;
      });
    }, 22);

    return () => window.clearInterval(interval);
  }, [isOpen, safeStepIndex, step.whatItIsFor]);

  // Recompute spotlight highlight + floating curved arrow pointing straight to the active feature
  const updateArrowPosition = useCallback(() => {
    if (!isOpen) return;
    const targetEl = document.getElementById(step.targetElementId);
    const cardEl = guideCardRef.current;
    if (!targetEl || !cardEl) {
      setArrowGeo(null);
      setTargetPulsePoint(null);
      return;
    }

    const tRect = targetEl.getBoundingClientRect();
    const cRect = cardEl.getBoundingClientRect();

    // Decide whether target sits mostly in lower half so card avoids overlapping it
    const targetCenterY = tRect.top + tRect.height / 2;
    const viewportH = window.innerHeight;
    const shouldDockTop =
      !step.opensModal && targetCenterY > viewportH * 0.56 && window.innerWidth >= 640;
    setDockTop(shouldDockTop);

    // Ensure target is reasonably in viewport before drawing pointer arrow
    if (
      tRect.width <= 0 ||
      tRect.height <= 0 ||
      tRect.bottom < 0 ||
      tRect.top > viewportH
    ) {
      setArrowGeo(null);
      setTargetPulsePoint(null);
      return;
    }

    const cardCenterX = cRect.left + cRect.width / 2;
    const cardCenterY = cRect.top + cRect.height / 2;
    const targetCenterX = tRect.left + tRect.width / 2;

    // Pick anchor on guide card facing the target element
    const startX =
      targetCenterX < cRect.left
        ? cRect.left + 8
        : targetCenterX > cRect.right
        ? cRect.right - 8
        : cardCenterX;
    const startY =
      targetCenterY < cRect.top
        ? cRect.top + 8
        : targetCenterY > cRect.bottom
        ? cRect.bottom - 8
        : cardCenterY;

    // Aim cleanly at nearest edge of highlighted feature card
    const endX =
      targetCenterX < cRect.left
        ? Math.min(tRect.right - 12, Math.max(tRect.left + 18, tRect.right - 22))
        : targetCenterX > cRect.right
        ? tRect.left + 18
        : targetCenterX;
    const endY =
      targetCenterY < cRect.top
        ? Math.max(tRect.top + 18, tRect.bottom - 14)
        : targetCenterY > cRect.bottom
        ? Math.min(tRect.bottom - 18, tRect.top + 14)
        : targetCenterY;

    // Avoid degenerate zero-length arrow if boxes touch
    const dx = endX - startX;
    const dy = endY - startY;
    if (Math.hypot(dx, dy) < 28) {
      setArrowGeo(null);
      setTargetPulsePoint({ x: targetCenterX, y: Math.max(24, tRect.top + 16) });
      return;
    }

    const midX = (startX + endX) / 2;
    const midY = (startY + endY) / 2;
    const curveOffsetX = dy > 0 ? -34 : 34;
    const curveOffsetY = dx > 0 ? -28 : 28;

    setArrowGeo({
      startX,
      startY,
      ctrlX: midX + curveOffsetX,
      ctrlY: midY + curveOffsetY,
      endX,
      endY,
    });
    setTargetPulsePoint({ x: endX, y: endY });
  }, [isOpen, step.opensModal, step.targetElementId]);

  // Open target tab / Profile / Settings automatically, spotlight target, and keep arrow aligned
  useEffect(() => {
    if (!isOpen) return;

    onNavigateTabRef.current(step.targetTab);
    onControlOverlaysRef.current?.({
      accountOpen: step.opensModal === 'account',
      settingsOpen: step.opensModal === 'settings',
      settingsTab: step.settingsTab,
    });

    let highlightedEl: HTMLElement | null = null;
    let rafId = 0;

    const spotlightStep = () => {
      const targetEl = document.getElementById(step.targetElementId);
      if (targetEl) {
        if (highlightedEl && highlightedEl !== targetEl) {
          highlightedEl.classList.remove('tutorial-spotlight-active');
        }
        highlightedEl = targetEl;
        targetEl.classList.add('tutorial-spotlight-active');
        targetEl.scrollIntoView({
          behavior: 'smooth',
          block: step.opensModal ? 'nearest' : 'center',
        });
      }
      updateArrowPosition();
    };

    const scrollTimer = window.setTimeout(spotlightStep, 110);
    const settleTimer1 = window.setTimeout(spotlightStep, 280);
    const settleTimer2 = window.setTimeout(updateArrowPosition, 540);

    const onScrollOrResize = () => {
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(updateArrowPosition);
    };

    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);

    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(settleTimer1);
      window.clearTimeout(settleTimer2);
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
      if (highlightedEl) {
        highlightedEl.classList.remove('tutorial-spotlight-active');
      }
      BASE_WALKTHROUGH_STEPS.forEach((s) => {
        document.getElementById(s.targetElementId)?.classList.remove('tutorial-spotlight-active');
      });
      visibleSteps.forEach((s) => {
        document.getElementById(s.targetElementId)?.classList.remove('tutorial-spotlight-active');
      });
    };
  }, [isOpen, step.targetElementId, step.targetTab, step.opensModal, step.settingsTab, updateArrowPosition, visibleSteps]);

  // Drag tutorial window by its header bar
  const handleStartDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('button')) return;
    const cardEl = guideCardRef.current;
    if (!cardEl) return;

    e.preventDefault();
    const rect = cardEl.getBoundingClientRect();
    const startPointerX = e.clientX;
    const startPointerY = e.clientY;
    const startLeft = rect.left;
    const startTop = rect.top;
    const cardW = rect.width;
    const cardH = rect.height;

    setCustomPos({ x: startLeft, y: startTop });
    setIsDraggingOrResizing(true);

    let rafId = 0;
    const handleMove = (moveEvt: PointerEvent) => {
      const dx = moveEvt.clientX - startPointerX;
      const dy = moveEvt.clientY - startPointerY;
      const maxX = Math.max(8, window.innerWidth - cardW - 8);
      const maxY = Math.max(8, window.innerHeight - cardH - 8);
      const nextX = Math.max(8, Math.min(maxX, startLeft + dx));
      const nextY = Math.max(8, Math.min(maxY, startTop + dy));
      setCustomPos({ x: nextX, y: nextY });
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(updateArrowPosition);
    };

    const handleUp = () => {
      setIsDraggingOrResizing(false);
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      updateArrowPosition();
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
  };

  // Resize tutorial window from bottom-right grip
  const handleStartResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const cardEl = guideCardRef.current;
    if (!cardEl) return;

    const rect = cardEl.getBoundingClientRect();
    const startPointerX = e.clientX;
    const startPointerY = e.clientY;
    const lockedLeft = customPos ? customPos.x : rect.left;
    const lockedTop = customPos ? customPos.y : rect.top;
    const startW = rect.width;
    const startH = rect.height;

    if (!customPos) {
      setCustomPos({ x: lockedLeft, y: lockedTop });
    }
    setCustomSize({ width: startW, height: startH });
    setIsDraggingOrResizing(true);

    let rafId = 0;
    const handleMove = (moveEvt: PointerEvent) => {
      const dx = moveEvt.clientX - startPointerX;
      const dy = moveEvt.clientY - startPointerY;
      const maxW = Math.max(320, Math.min(780, window.innerWidth - lockedLeft - 8));
      const maxH = Math.max(260, Math.min(680, window.innerHeight - lockedTop - 8));
      const nextW = Math.max(320, Math.min(maxW, startW + dx));
      const nextH = Math.max(260, Math.min(maxH, startH + dy));
      setCustomSize({ width: Math.round(nextW), height: Math.round(nextH) });
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(updateArrowPosition);
    };

    const handleUp = () => {
      setIsDraggingOrResizing(false);
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      updateArrowPosition();
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
  };

  if (!isOpen || visibleSteps.length === 0) return null;

  const isFirst = safeStepIndex === 0;
  const isLast = safeStepIndex === visibleSteps.length - 1;
  const progressPct = Math.round(((safeStepIndex + 1) / Math.max(1, visibleSteps.length)) * 100);
  const typedDescription = step.whatItIsFor.slice(0, typedCount);
  const isDoneTyping = typedCount >= step.whatItIsFor.length;
  const greetingName = userName?.trim() && userName.trim() !== 'Focus Pilot' ? userName.trim() : null;

  const closeAllTutorialOverlays = () => {
    onControlOverlaysRef.current?.({ accountOpen: false, settingsOpen: false });
    onNavigateTab('desk');
  };

  const handleNext = () => {
    if (isLast) {
      playEarnedChime();
      confetti({
        particleCount: 60,
        spread: 70,
        origin: { y: 0.7 },
        colors: isPearl
          ? ['#be123c', '#f43f5e', '#fbbf24', '#ffffff']
          : ['#10b981', '#34d399', '#e4e4e7', '#ffffff'],
      });
      closeAllTutorialOverlays();
      onCompleteLesson();
    } else {
      playDeskClick();
      setStepIndex((prev) => prev + 1);
    }
  };

  const handlePrev = () => {
    if (!isFirst) {
      playDeskClick();
      setStepIndex((prev) => prev - 1);
    }
  };

  const handleSkipStep = () => {
    playDeskClick();
    if (isLast) {
      closeAllTutorialOverlays();
      onSkipForNow();
    } else {
      setStepIndex((prev) => prev + 1);
    }
  };

  const handleCloseTour = () => {
    playDeskClick();
    closeAllTutorialOverlays();
    onSkipForNow();
  };

  const handleDisableStartup = () => {
    playDeskClick();
    closeAllTutorialOverlays();
    onDoNotShowAgain();
  };

  const handleResetWindowGeometry = () => {
    playDeskClick();
    setCustomPos(null);
    setCustomSize(null);
    window.setTimeout(updateArrowPosition, 60);
  };

  const arrowColor = isPearl ? '#d97706' : '#fbbf24';
  const arrowHaloColor = isPearl ? 'rgba(245, 158, 11, 0.28)' : 'rgba(251, 191, 36, 0.28)';
  const dockLeftForRightModals = step.opensModal === 'account' || step.opensModal === 'settings';
  const defaultDockClasses = dockLeftForRightModals
    ? `left-3 right-3 bottom-3 sm:right-auto sm:left-6 sm:bottom-6 sm:top-auto sm:w-full ${
        isReleaseTutorial ? 'sm:max-w-[420px]' : 'sm:max-w-[500px]'
      }`
    : `left-3 right-3 sm:left-auto sm:right-6 sm:w-full ${
        isReleaseTutorial ? 'sm:max-w-[420px]' : 'sm:max-w-[540px]'
      } ${dockTop ? 'bottom-3 sm:bottom-auto sm:top-20' : 'bottom-3 sm:bottom-6'}`;

  const inlineGeometryStyle: React.CSSProperties | undefined =
    customPos || customSize
      ? {
          ...(customPos
            ? {
                left: `${customPos.x}px`,
                top: `${customPos.y}px`,
                right: 'auto',
                bottom: 'auto',
              }
            : {}),
          ...(customSize
            ? {
                width: `${customSize.width}px`,
                height: `${customSize.height}px`,
                maxWidth: 'calc(100vw - 16px)',
                maxHeight: 'calc(100vh - 16px)',
              }
            : {}),
        }
      : undefined;

  return (
    <>
      {/* Animated Floating Golden Pointer Arrow pointing directly to highlighted card */}
      {arrowGeo && (
        <svg
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[84] w-screen h-screen hidden sm:block"
        >
          <defs>
            <marker
              id="anime-guide-arrowhead"
              markerWidth="10"
              markerHeight="10"
              refX="8"
              refY="5"
              orient="auto"
            >
              <path d="M 1 1 L 9 5 L 1 9 z" fill={arrowColor} />
            </marker>
          </defs>
          <path
            d={`M ${arrowGeo.startX} ${arrowGeo.startY} Q ${arrowGeo.ctrlX} ${arrowGeo.ctrlY} ${arrowGeo.endX} ${arrowGeo.endY}`}
            fill="none"
            stroke={arrowHaloColor}
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path
            d={`M ${arrowGeo.startX} ${arrowGeo.startY} Q ${arrowGeo.ctrlX} ${arrowGeo.ctrlY} ${arrowGeo.endX} ${arrowGeo.endY}`}
            fill="none"
            stroke={arrowColor}
            strokeWidth="2.8"
            strokeDasharray="7 5"
            strokeLinecap="round"
            markerEnd="url(#anime-guide-arrowhead)"
            opacity="0.96"
          />
          {targetPulsePoint && (
            <circle
              cx={targetPulsePoint.x}
              cy={targetPulsePoint.y}
              r="8"
              fill={arrowColor}
              fillOpacity="0.28"
              stroke={arrowColor}
              strokeWidth="2"
            />
          )}
        </svg>
      )}

      {/* Draggable & Resizable Kaira Guide Dialog */}
      <div
        ref={guideCardRef}
        data-tutorial-overlay="true"
        data-preserve-dark={isPearl ? undefined : 'true'}
        style={inlineGeometryStyle}
        className={`fixed z-[85] flex flex-col ${
          customPos ? (isReleaseTutorial ? 'sm:w-[420px]' : 'sm:w-[520px]') : defaultDockClasses
        } ${isDraggingOrResizing ? 'transition-none select-none' : 'transition-all duration-300'}`}
        role="dialog"
        aria-label={isReleaseTutorial ? 'Kaira Feature Update Guide' : 'Kaira Feature Walkthrough'}
      >
        {isReleaseTutorial ? (
          <div
            className={`relative rounded-2xl backdrop-blur-xl border overflow-hidden flex flex-col ${
              customSize ? 'h-full' : ''
            } ${
              isPearl
                ? 'bg-[#ffffff]/96 border-[#dec1cf] text-[#1f0e19] shadow-[0_20px_54px_rgba(136,19,55,0.2)]'
                : 'bg-[#090e0d]/96 border-emerald-500/35 text-zinc-100 shadow-[0_20px_54px_rgba(0,0,0,0.88)]'
            }`}
          >
            {/* Slim Typewriter Release Guide Header */}
            <div
              onPointerDown={handleStartDrag}
              title="Drag header to move update guide"
              className={`px-3.5 py-2 border-b flex items-center justify-between gap-2 shrink-0 cursor-grab active:cursor-grabbing select-none touch-none ${
                isPearl ? 'bg-[#fdf6f9] border-[#ecd8e2]' : 'bg-[#060a09] border-zinc-800/80'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {renderStepIcon(
                  step.iconKey,
                  `w-3.5 h-3.5 shrink-0 ${isPearl ? 'text-[#be123c]' : 'text-emerald-400'}`
                )}
                <span
                  className={`text-[11px] font-mono font-semibold truncate ${
                    isPearl ? 'text-[#9f1239]' : 'text-emerald-300'
                  }`}
                >
                  Kaira · {step.sectionTag}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {visibleSteps.length > 1 && (
                  <span
                    className={`text-[11px] font-mono tabular-nums mr-1 ${
                      isPearl ? 'text-[#7a5c6d]' : 'text-zinc-400'
                    }`}
                  >
                    {safeStepIndex + 1}/{visibleSteps.length}
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleCloseTour}
                  className={`p-1 rounded-lg transition-colors cursor-pointer ${
                    isPearl
                      ? 'text-[#7a5c6d] hover:text-[#1f0e19] hover:bg-[#f3e6ed]'
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
                  }`}
                  aria-label="Close update guide"
                  title="Close update guide"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Ultra-Minimalistic Static Portrait + Crisp Typewriter Body */}
            <div
              className="p-3.5 sm:p-4 flex gap-3.5 items-start cursor-pointer"
              onClick={() => setTypedCount(step.whatItIsFor.length)}
              title={isDoneTyping ? undefined : 'Click to finish typing'}
            >
              <div
                className={`w-16 h-20 rounded-xl overflow-hidden border shrink-0 flex items-center justify-center ${
                  isPearl
                    ? 'border-[#e6d3dc] bg-[#fdf5f8]'
                    : 'border-emerald-500/30 bg-[#0d1512]'
                }`}
              >
                {!imgFailed ? (
                  <img
                    src={KAIRA_PORTRAIT_URL}
                    alt="Kaira showing what changed in this update"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <Sparkles className={`w-5 h-5 ${isPearl ? 'text-[#be123c]' : 'text-emerald-400'}`} />
                )}
              </div>

              <div className="flex-1 min-w-0 space-y-1">
                <h3
                  className={`font-display text-sm sm:text-base font-bold tracking-tight leading-snug ${
                    isPearl ? 'text-[#1f0e19]' : 'text-white'
                  }`}
                >
                  {step.title}
                </h3>
                <p
                  className={`text-xs font-mono leading-relaxed min-h-[48px] ${
                    isPearl ? 'text-[#3a2030]' : 'text-zinc-200'
                  }`}
                >
                  {typedDescription}
                  {!isDoneTyping && (
                    <span
                      aria-hidden="true"
                      className={`inline-block w-[2px] h-3.5 align-middle ml-0.5 animate-pulse ${
                        isPearl ? 'bg-[#be123c]' : 'bg-emerald-400'
                      }`}
                    />
                  )}
                </p>
              </div>
            </div>

            {/* Minimal Release Footer */}
            <div
              className={`px-3.5 py-2.5 border-t flex items-center justify-between gap-2 shrink-0 ${
                isPearl ? 'bg-[#fdf6f9] border-[#ecd8e2]' : 'bg-[#060a09] border-zinc-800/80'
              }`}
            >
              <button
                type="button"
                onClick={handleDisableStartup}
                className={`text-[11px] font-sans transition-colors cursor-pointer ${
                  isPearl
                    ? 'text-[#7a5c6d] hover:text-[#be123c]'
                    : 'text-zinc-400 hover:text-emerald-300'
                }`}
                title="Do not show automatic feature guides for future updates"
              >
                Don&apos;t show update guides
              </button>

              <div className="flex items-center gap-1.5 ml-auto">
                {visibleSteps.length > 1 && !isFirst && (
                  <button
                    type="button"
                    onClick={handlePrev}
                    className={`px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                      isPearl
                        ? 'bg-[#ffffff] border-[#e2c6d4] text-[#523346] hover:border-[#be123c]'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    Back
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleNext}
                  className={`px-3.5 py-1 text-xs font-bold rounded-lg transition-colors cursor-pointer shadow-sm ${
                    isPearl
                      ? 'bg-[#be123c] hover:bg-[#9f1239] text-white'
                      : 'bg-emerald-400 hover:bg-emerald-300 text-zinc-950'
                  }`}
                >
                  {isLast ? 'Got it' : 'Next'}
                </button>
              </div>
            </div>
          </div>
        ) : (
        <div
          className={`relative rounded-2xl backdrop-blur-xl border overflow-hidden flex flex-col max-h-[82vh] ${
            customSize ? 'h-full' : ''
          } ${
            isPearl
              ? 'bg-[#ffffff]/96 border-[#dec1cf] text-[#1f0e19] shadow-[0_24px_64px_rgba(136,19,55,0.22)]'
              : 'bg-[#090e0d]/96 border-emerald-500/35 text-zinc-100 shadow-[0_24px_64px_rgba(0,0,0,0.9)]'
          }`}
        >
          {/* Top Progress Bar */}
          <div className={`w-full h-1 shrink-0 ${isPearl ? 'bg-[#f4e6ed]' : 'bg-zinc-900'}`}>
            <div
              className={`h-full transition-all duration-300 ${
                isPearl ? 'bg-[#be123c]' : 'bg-emerald-400'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* Draggable Header */}
          <div
            onPointerDown={handleStartDrag}
            title="Drag header to move tutorial window"
            className={`px-4 py-2.5 border-b flex items-center justify-between gap-2 shrink-0 cursor-grab active:cursor-grabbing select-none touch-none ${
              isPearl
                ? 'bg-[#fdf6f9] border-[#ecd8e2]'
                : 'bg-[#060a09] border-zinc-800/80'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <GripHorizontal
                className={`w-3.5 h-3.5 shrink-0 opacity-65 ${
                  isPearl ? 'text-[#9f1239]' : 'text-emerald-300'
                }`}
              />
              {renderStepIcon(
                step.iconKey,
                `w-4 h-4 shrink-0 ${isPearl ? 'text-[#be123c]' : 'text-emerald-400'}`
              )}
              <span
                className={`text-xs font-medium truncate ${
                  isPearl ? 'text-[#9f1239]' : 'text-emerald-300'
                }`}
              >
                {step.sectionTag}
                {greetingName ? ` · For ${greetingName}` : ''}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className={`text-xs font-mono tabular-nums mr-0.5 ${
                  isPearl ? 'text-[#7a5c6d]' : 'text-zinc-400'
                }`}
              >
                {String(safeStepIndex + 1).padStart(2, '0')} / {String(visibleSteps.length).padStart(2, '0')}
              </span>
              {(customPos || customSize) && (
                <button
                  type="button"
                  onClick={handleResetWindowGeometry}
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    isPearl
                      ? 'text-[#7a5c6d] hover:text-[#1f0e19] hover:bg-[#f3e6ed]'
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
                  }`}
                  aria-label="Reset tutorial window position and size"
                  title="Reset window position & size"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={handleCloseTour}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  isPearl
                    ? 'text-[#7a5c6d] hover:text-[#1f0e19] hover:bg-[#f3e6ed]'
                    : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
                }`}
                aria-label="Close tutorial for now"
                title="Close walkthrough for now"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Body: Anime Lady Guide + Slow Typewriter Explanation (scrolls cleanly when resized small) */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 flex gap-4 items-start">
            {/* Static Kaira Study Coach Portrait */}
            <div className="shrink-0 flex flex-col items-center gap-1.5">
              <div
                className={`w-20 h-24 sm:w-28 sm:h-32 rounded-xl overflow-hidden border shadow-xs flex items-center justify-center ${
                  isPearl
                    ? 'border-[#e6d3dc] bg-[#fdf5f8]'
                    : 'border-emerald-500/30 bg-[#0d1512]'
                }`}
              >
                {!imgFailed ? (
                  <img
                    src={KAIRA_PORTRAIT_URL}
                    alt="Kaira explaining the highlighted feature"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center p-2 text-center">
                    <Sparkles className={`w-6 h-6 ${isPearl ? 'text-[#be123c]' : 'text-emerald-400'}`} />
                    <span className="text-[11px] font-medium mt-1">Kaira</span>
                  </div>
                )}
              </div>
              <span
                className={`text-[11px] font-medium ${
                  isPearl ? 'text-[#7a5c6d]' : 'text-zinc-400'
                }`}
              >
                Kaira · Guide
              </span>
            </div>

            {/* Typewriter Feature Description & Practical Tips */}
            <div
              className="flex-1 min-w-0 space-y-2.5"
              onClick={() => setTypedCount(step.whatItIsFor.length)}
              title={isDoneTyping ? undefined : 'Click to show full text immediately'}
            >
              <div>
                <h3
                  className={`font-display text-lg sm:text-xl font-bold tracking-tight leading-snug ${
                    isPearl ? 'text-[#1f0e19]' : 'text-white'
                  }`}
                >
                  {step.title}
                </h3>
                <p
                  className={`text-xs sm:text-[13px] font-sans leading-relaxed mt-1 min-h-[42px] ${
                    isPearl ? 'text-[#3a2030]' : 'text-zinc-200'
                  }`}
                >
                  {typedDescription}
                  {!isDoneTyping && (
                    <span
                      aria-hidden="true"
                      className={`inline-block w-[2px] h-3.5 align-middle ml-0.5 animate-pulse ${
                        isPearl ? 'bg-[#be123c]' : 'bg-emerald-400'
                      }`}
                    />
                  )}
                </p>
              </div>

              {(step.howToUse?.length ?? 0) > 0 && (
                <div
                  className={`p-3 rounded-xl border space-y-1.5 transition-opacity duration-300 ${
                    isDoneTyping ? 'opacity-100' : 'opacity-60'
                  } ${
                    isPearl
                      ? 'bg-[#fdf8fa] border-[#ecd8e2]'
                      : 'bg-zinc-950/75 border-zinc-800/80'
                  }`}
                >
                  <span
                    className={`text-[11px] font-semibold block ${
                      isPearl ? 'text-[#9f1239]' : 'text-emerald-400'
                    }`}
                  >
                    Quick how-to
                  </span>
                  <ul
                    className={`space-y-1 text-[11px] sm:text-xs font-sans leading-snug ${
                      isPearl ? 'text-[#523346]' : 'text-zinc-300'
                    }`}
                  >
                    {(step.howToUse ?? []).map((line, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span
                          className={`font-mono font-bold shrink-0 ${
                            isPearl ? 'text-[#be123c]' : 'text-emerald-400'
                          }`}
                        >
                          {i + 1}.
                        </span>
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* Footer: Skip this step + Don't show again + Back / Next */}
          <div
            className={`px-4 py-3 pr-7 border-t flex flex-wrap items-center justify-between gap-2 shrink-0 ${
              isPearl
                ? 'bg-[#fdf6f9] border-[#ecd8e2]'
                : 'bg-[#060a09] border-zinc-800/80'
            }`}
          >
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSkipStep}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                  isPearl
                    ? 'bg-[#ffffff] border-[#e2c6d4] text-[#523346] hover:border-[#be123c] hover:text-[#1f0e19]'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-800'
                }`}
                title="Skip past this feature step"
              >
                Skip this step
              </button>
              <button
                type="button"
                onClick={handleDisableStartup}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                  isPearl
                    ? 'bg-[#ffffff] border-[#e2c6d4] text-[#7a5c6d] hover:border-[#be123c] hover:text-[#be123c]'
                    : 'bg-zinc-900/70 border-zinc-800 text-zinc-400 hover:text-emerald-300 hover:border-emerald-500/40'
                }`}
                title="Do not show this tutorial automatically next time you open the app"
              >
                <EyeOff className="w-3.5 h-3.5 shrink-0" />
                <span>Don&apos;t show again</span>
              </button>
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={handlePrev}
                disabled={isFirst}
                className={`inline-flex items-center gap-0.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap ${
                  isPearl
                    ? 'bg-[#ffffff] border-[#e2c6d4] text-[#523346] hover:border-[#be123c]'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>

              <button
                type="button"
                onClick={handleNext}
                className={`inline-flex items-center gap-1 px-4 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap shadow-sm ${
                  isPearl
                    ? 'bg-[#be123c] hover:bg-[#9f1239] text-white'
                    : 'bg-emerald-400 hover:bg-emerald-300 text-zinc-950'
                }`}
              >
                <span>{isLast ? 'Finish (+25 XP)' : 'Next'}</span>
                {isLast ? (
                  <Flame className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Bottom-right Corner Resize Grip */}
          <div
            onPointerDown={handleStartResize}
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize tutorial window"
            title="Drag corner to resize tutorial window"
            className={`absolute bottom-0 right-0 w-6 h-6 flex items-end justify-end p-1.5 cursor-nwse-resize touch-none select-none ${
              isPearl ? 'text-[#9f1239]/55 hover:text-[#be123c]' : 'text-zinc-500 hover:text-emerald-300'
            }`}
          >
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
              <path d="M9 1L1 9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              <path d="M9 5L5 9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </div>
        </div>
        )}
      </div>
    </>
  );
};
