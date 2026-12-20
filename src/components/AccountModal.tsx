import {
  Archive,
  Award,
  Calendar,
  Camera,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Clock,
  Code2,
  Crown,
  Database,
  Flame,
  Gamepad2,
  HardDrive,
  HelpCircle,
  Info,
  Link2,
  Lock,
  LogIn,
  LogOut,
  Monitor,
  MonitorSmartphone,
  Moon,
  Palette,
  Pencil,
  RefreshCw,
  Rocket,
  Settings,
  Shield,
  Sun,
  Target,
  Trash2,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocalProfile } from '../context/LocalProfileContext';
import { playDeskClick, playEarnedChime } from '../lib/audioAlert';
import {
  computeFocusTrait,
  computeIdentityBadges,
  computeLifetimeStats,
  computeStrengths,
  formatShortBadgeDate,
  getNextRank,
  getRank,
  IdentityBadge,
} from '../lib/identity';
import { ActivityVisibility, formatMinutesHm } from '../lib/progressAnalytics';
import { formatLocalYMD } from '../lib/sessionRollover';
import { computeHabitStreakStats } from '../lib/streak';
import {
  ACCOUNT_AVATAR_CHANGED_EVENT,
  formatJoinedSince,
  measureLocalSoftwareSize,
  processProfilePhotoFile,
  readAccountAvatar,
  writeAccountAvatar,
} from '../lib/softwareMetrics';
import { Task } from '../lib/tasks';
import {
  computeDayPiggybankEstimate,
  computeWeeklyXpBreakdown,
  getLevelProgressInfo,
  PiggybankDayEstimate,
  PRESENCE_XP_PER_HOUR,
  XP_PER_LEVEL,
} from '../lib/xpLedger';
import { CustomHabit, StudioThemeId, TimeEntry, XpLedgerState } from '../types/tracker';
import { CURRENT_APP_VERSION } from './WhatsNewModal';

interface AccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  studioTheme: StudioThemeId;
  onOpenWhatsNew?: () => void;
  onOpenSettings?: () => void;
  onOpenTutorial?: () => void;
  onOpenScreenTime?: () => void;
  deskEnabled?: boolean;
  isDeskLoggedIn?: boolean;
  onToggleDeskBoundary?: (action: 'start' | 'stop') => void;
  entries?: TimeEntry[];
  habits?: CustomHabit[];
  tasks?: Task[];
  currentStreak?: number;
  dayOffDates?: string[];
  todayYmd?: string;
  visibility?: ActivityVisibility;
  pendingPiggybank?: PiggybankDayEstimate;
  xpLedger?: XpLedgerState | null;
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'FP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function renderBadgeIcon(id: string, className: string) {
  switch (id) {
    case 'streak_7':
      return <Flame className={className} />;
    case 'streak_30':
      return <Crown className={className} />;
    case 'early_bird':
      return <Sun className={className} />;
    case 'night_owl':
      return <Moon className={className} />;
    case 'deep_focus':
      return <Zap className={className} />;
    case 'task_slayer':
      return <CheckSquare className={className} />;
    case 'level_10':
      return <Shield className={className} />;
    case 'level_20':
      return <Trophy className={className} />;
    default:
      return <Award className={className} />;
  }
}

const PiggyOrbAvatar: React.FC<{
  happy: boolean;
  celebrate: boolean;
  inDebt: boolean;
  isPearl: boolean;
}> = ({ happy, celebrate, inDebt, isPearl }) => {
  const animCls = celebrate
    ? 'animate-piggy-celebrate'
    : happy
    ? 'animate-piggy-happy'
    : 'animate-piggy-idle';

  const orbBgStyle = inDebt && !happy
    ? 'radial-gradient(circle at 35% 30%, rgba(251, 113, 133, 0.38), rgba(190, 18, 60, 0.16) 65%, rgba(136, 19, 55, 0.08))'
    : happy
    ? 'radial-gradient(circle at 35% 28%, rgba(253, 224, 71, 0.42), rgba(245, 158, 11, 0.22) 62%, rgba(217, 119, 6, 0.08))'
    : 'radial-gradient(circle at 35% 30%, rgba(251, 191, 36, 0.25), rgba(161, 98, 7, 0.1) 68%, transparent)';

  const bodyFill = inDebt && !happy
    ? isPearl
      ? '#fda4af'
      : '#fb7185'
    : happy
    ? isPearl
      ? '#f59e0b'
      : '#fbbf24'
    : isPearl
    ? '#d97706'
    : '#eab308';

  const snoutFill = inDebt && !happy ? '#fecdd3' : '#fde68a';
  const strokeColor = isPearl ? '#78350f' : '#451a03';

  return (
    <div
      className={`relative w-10 h-10 rounded-full flex items-center justify-center shrink-0 border transition-colors ${
        inDebt && !happy
          ? isPearl
            ? 'border-rose-300 shadow-[0_0_16px_rgba(244,63,94,0.2)]'
            : 'border-rose-400/50 shadow-[0_0_16px_rgba(244,63,94,0.3)]'
          : happy
          ? isPearl
            ? 'border-amber-300 shadow-[0_0_16px_rgba(245,158,11,0.24)]'
            : 'border-amber-400/60 shadow-[0_0_18px_rgba(251,191,36,0.34)]'
          : isPearl
          ? 'border-amber-200'
          : 'border-amber-500/35'
      }`}
      style={{ background: orbBgStyle }}
      aria-hidden="true"
    >
      {/* Floating XP coin bubbles echoing vault bubble motion */}
      {happy && (
        <>
          <span
            className="animate-piggy-coin absolute -top-1 right-1 w-2.5 h-2.5 rounded-full border border-amber-200/80 shadow-sm"
            style={{
              background: 'radial-gradient(circle at 35% 30%, #fef08a, #f59e0b)',
            }}
          />
          <span
            className="animate-piggy-coin absolute -top-0.5 left-1.5 w-1.5 h-1.5 rounded-full bg-amber-300/90"
            style={{ animationDelay: '0.9s' }}
          />
        </>
      )}

      <svg
        viewBox="0 0 36 36"
        className={`w-7 h-7 ${animCls}`}
        fill="none"
      >
        {/* Ears */}
        <path
          d="M11 11 L8.5 6.5 L14 8.5 Z"
          fill={bodyFill}
          stroke={strokeColor}
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        <path
          d="M25 11 L27.5 6.5 L22 8.5 Z"
          fill={bodyFill}
          stroke={strokeColor}
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        {/* Main rounded piggy sphere */}
        <ellipse
          cx="18"
          cy="19"
          rx="11.5"
          ry="10"
          fill={bodyFill}
          stroke={strokeColor}
          strokeWidth="1.4"
        />
        {/* Coin slot on top */}
        <path
          d="M14.5 11.2 Q18 10.2 21.5 11.2"
          stroke={strokeColor}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        {/* Snout */}
        <ellipse
          cx="18"
          cy="21.2"
          rx="4.4"
          ry="3.1"
          fill={snoutFill}
          stroke={strokeColor}
          strokeWidth="1.2"
        />
        <circle cx="16.5" cy="21.2" r="0.85" fill={strokeColor} />
        <circle cx="19.5" cy="21.2" r="0.85" fill={strokeColor} />

        {/* Expressive eyes & mouth */}
        {happy ? (
          <>
            {/* Happy curved ^_^ eyes */}
            <path
              d="M11.6 16.8 Q13.1 14.9 14.6 16.8"
              stroke={strokeColor}
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <path
              d="M21.4 16.8 Q22.9 14.9 24.4 16.8"
              stroke={strokeColor}
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            {/* Rosy happy cheeks */}
            <circle cx="10.8" cy="19.3" r="1.5" fill="#fb7185" opacity="0.7" />
            <circle cx="25.2" cy="19.3" r="1.5" fill="#fb7185" opacity="0.7" />
            {/* Joyful smile */}
            <path
              d="M15.4 25.3 Q18 27.3 20.6 25.3"
              stroke={strokeColor}
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </>
        ) : inDebt ? (
          <>
            <circle cx="13.1" cy="16.6" r="1.1" fill={strokeColor} />
            <circle cx="22.9" cy="16.6" r="1.1" fill={strokeColor} />
            <path
              d="M15.6 26.2 Q18 24.7 20.4 26.2"
              stroke={strokeColor}
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </>
        ) : (
          <>
            <circle cx="13.1" cy="16.6" r="1.15" fill={strokeColor} />
            <circle cx="22.9" cy="16.6" r="1.15" fill={strokeColor} />
            <path
              d="M16 25.6 Q18 26.4 20 25.6"
              stroke={strokeColor}
              strokeWidth="1.3"
              strokeLinecap="round"
            />
          </>
        )}
      </svg>
    </div>
  );
};

export const AccountModal: React.FC<AccountModalProps> = ({
  isOpen,
  onClose,
  studioTheme,
  onOpenWhatsNew,
  onOpenSettings,
  onOpenTutorial,
  onOpenScreenTime,
  deskEnabled = true,
  isDeskLoggedIn = true,
  onToggleDeskBoundary,
  entries = [],
  habits = [],
  tasks = [],
  currentStreak,
  dayOffDates = [],
  todayYmd,
  visibility,
  pendingPiggybank,
  xpLedger,
}) => {
  const { profile, updateDisplayName } = useLocalProfile();
  const [avatarUrl, setAvatarUrl] = useState<string | null>(() => readAccountAvatar());
  const [isEditingName, setIsEditingName] = useState(false);
  const [draftName, setDraftName] = useState(profile.displayName || 'Focus Pilot');
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [selectedBadgeId, setSelectedBadgeId] = useState<string | null>(null);
  const [isSoftwareOpen, setIsSoftwareOpen] = useState(false);
  const [isComingSoonOpen, setIsComingSoonOpen] = useState(false);
  const [showPiggyInfo, setShowPiggyInfo] = useState(false);
  const [weeklyOffset, setWeeklyOffset] = useState<number>(0);
  const [selectedWeekDayYmd, setSelectedWeekDayYmd] = useState<string | null>(null);
  const [justEarnedPulse, setJustEarnedPulse] = useState(false);
  const [softwareSize, setSoftwareSize] = useState<{ label: string; detail: string }>({
    label: '—',
    detail: 'Actual local browser storage used on this device',
  });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [anchorPos, setAnchorPos] = useState<{ top: number; right: number }>({
    top: 60,
    right: 16,
  });

  const isPearl = studioTheme === 'pearl';
  const isAmoled = studioTheme === 'amoled';
  const isCosmic = studioTheme === 'cosmic';

  const effectiveTodayYmd = todayYmd || formatLocalYMD(new Date());
  const effectiveStreak =
    typeof currentStreak === 'number' ? currentStreak : profile.currentStreak || 0;
  const profileAppOpenStreak = Math.max(
    1,
    Math.round(profile.appOpenStreak ?? profile.currentStreak ?? 1)
  );
  const maxHabitStreak = useMemo(() => {
    let best = effectiveStreak;
    for (const h of habits) {
      const stats = computeHabitStreakStats(h, entries, effectiveTodayYmd, habits);
      best = Math.max(best, stats.currentStreak, stats.highestStreak);
    }
    return best;
  }, [habits, entries, effectiveTodayYmd, effectiveStreak]);
  const levelInfo = getLevelProgressInfo(
    profile.totalXp || 0,
    profile.level || 1,
    xpLedger?.levelStartXp
  );
  const { level, totalXp, xpIntoLevel, xpRemaining, xpPct, isInDebt, debtXp } = levelInfo;
  const effectivePiggybank = useMemo<PiggybankDayEstimate>(
    () =>
      pendingPiggybank ||
      computeDayPiggybankEstimate({
        dateYmd: effectiveTodayYmd,
        entries,
        habits,
        dayOffDates,
        presenceMinutes: xpLedger?.presenceMinutesByDate?.[effectiveTodayYmd] || 0,
        streakDays: effectiveStreak,
        activityMaxStreak: maxHabitStreak,
        appOpenStreak: profileAppOpenStreak,
        userLevel: level,
      }),
    [
      pendingPiggybank,
      effectiveTodayYmd,
      entries,
      habits,
      dayOffDates,
      xpLedger?.presenceMinutesByDate,
      effectiveStreak,
      maxHabitStreak,
      profileAppOpenStreak,
      level,
    ]
  );
  const weeklyBreakdown = useMemo(
    () =>
      computeWeeklyXpBreakdown({
        todayYmd: effectiveTodayYmd,
        weekOffset: weeklyOffset,
        xpLedger,
        pendingPiggybank: effectivePiggybank,
        entries,
        habits,
        dayOffDates,
      }),
    [effectiveTodayYmd, weeklyOffset, xpLedger, effectivePiggybank, entries, habits, dayOffDates]
  );
  const selectedWeekDay = useMemo(
    () =>
      weeklyBreakdown.days.find((d) => d.dateYmd === selectedWeekDayYmd) ||
      weeklyBreakdown.days.find((d) => d.isToday) ||
      [...weeklyBreakdown.days].reverse().find((d) => d.xp > 0) ||
      weeklyBreakdown.days[0],
    [weeklyBreakdown.days, selectedWeekDayYmd]
  );
  const prevPendingXpRef = useRef<number>(effectivePiggybank.totalPendingXp);
  const displayName = profile.displayName?.trim() || 'Focus Pilot';

  useEffect(() => {
    const syncAvatar = () => setAvatarUrl(readAccountAvatar());
    window.addEventListener(ACCOUNT_AVATAR_CHANGED_EVENT, syncAvatar);
    window.addEventListener('ptt-data-imported', syncAvatar);
    return () => {
      window.removeEventListener(ACCOUNT_AVATAR_CHANGED_EVENT, syncAvatar);
      window.removeEventListener('ptt-data-imported', syncAvatar);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setDraftName(profile.displayName || 'Focus Pilot');
    setIsEditingName(false);
    setPhotoError(null);
    setSelectedBadgeId(null);
    setIsSoftwareOpen(false);
    setIsComingSoonOpen(false);
    setShowPiggyInfo(false);
    setWeeklyOffset(0);
    setSelectedWeekDayYmd(null);

    let cancelled = false;
    void measureLocalSoftwareSize().then((res) => {
      if (!cancelled) setSoftwareSize(res);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, profile.displayName, avatarUrl]);

  useEffect(() => {
    const current = effectivePiggybank.totalPendingXp;
    const prev = prevPendingXpRef.current;
    prevPendingXpRef.current = current;
    if (isOpen && current > prev) {
      setJustEarnedPulse(true);
      const t = window.setTimeout(() => setJustEarnedPulse(false), 1200);
      return () => window.clearTimeout(t);
    }
  }, [isOpen, effectivePiggybank.totalPendingXp]);

  useEffect(() => {
    if (!isOpen) return;

    const updatePos = () => {
      const trigger = document.querySelector('[data-account-trigger="true"]') as HTMLElement | null;
      if (trigger) {
        const rect = trigger.getBoundingClientRect();
        setAnchorPos({
          top: Math.round(rect.bottom + 8),
          right: Math.max(8, Math.round(window.innerWidth - rect.right)),
        });
      } else {
        setAnchorPos({ top: 60, right: 12 });
      }
    };

    updatePos();
    window.addEventListener('resize', updatePos);

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (popoverRef.current?.contains(target)) return;
      if (target.closest('[data-account-trigger="true"]')) return;
      if (target.closest('[data-tutorial-overlay="true"]')) return;
      onCloseRef.current();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', updatePos);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const joinedSinceLabel = useMemo(
    () => formatJoinedSince(profile.createdAt),
    [profile.createdAt]
  );

  const rankTitle = useMemo(() => getRank(level), [level]);
  const nextRank = useMemo(() => getNextRank(level), [level]);
  const focusTrait = useMemo(
    () => computeFocusTrait(entries, effectiveTodayYmd, dayOffDates),
    [entries, effectiveTodayYmd, dayOffDates]
  );
  const strengths = useMemo(
    () => computeStrengths(entries, habits, visibility, effectiveTodayYmd),
    [entries, habits, visibility, effectiveTodayYmd]
  );
  const lifetimeStats = useMemo(
    () => computeLifetimeStats(entries, effectiveTodayYmd, habits),
    [entries, effectiveTodayYmd, habits]
  );
  const badges = useMemo(
    () =>
      computeIdentityBadges({
        entries,
        tasks,
        currentStreak: effectiveStreak,
        maxAnyStreak: maxHabitStreak,
        level,
        todayYmd: effectiveTodayYmd,
        habits,
      }),
    [entries, tasks, effectiveStreak, maxHabitStreak, level, effectiveTodayYmd, habits]
  );

  const unlockedBadgeCount = useMemo(
    () => badges.filter((b) => b.unlocked).length,
    [badges]
  );
  const selectedBadge: IdentityBadge | null = useMemo(
    () => badges.find((b) => b.id === selectedBadgeId) || null,
    [badges, selectedBadgeId]
  );

  const summaryLine = useMemo(() => {
    if (strengths.length >= 2) {
      return `Top focus: ${strengths[0].shortLabel} (${strengths[0].avgPct}%) & ${strengths[1].shortLabel} (${strengths[1].avgPct}%)`;
    }
    if (strengths.length === 1) {
      return `Top focus: ${strengths[0].label} (${strengths[0].avgPct}% of goal over 14d)`;
    }
    if (lifetimeStats.lifetimeFocusMinutes > 0) {
      return `${lifetimeStats.lifetimeFocusHours}h focus logged across saved sessions`;
    }
    return 'Log your first focus session to unlock personal insights';
  }, [strengths, lifetimeStats.lifetimeFocusMinutes, lifetimeStats.lifetimeFocusHours]);

  if (!isOpen) return null;

  const handleSaveName = () => {
    const trimmed = draftName.trim();
    if (trimmed) {
      playEarnedChime();
      updateDisplayName(trimmed);
    }
    setIsEditingName(false);
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError(null);
    try {
      const processed = await processProfilePhotoFile(file);
      writeAccountAvatar(processed);
      setAvatarUrl(processed);
      playEarnedChime();
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Could not update photo.');
    }
  };

  const panelCls = isPearl
    ? 'bg-[#ffffff] border-[#e6d3dc] text-[#2b1624] shadow-[0_24px_60px_rgba(190,18,60,0.14)]'
    : isAmoled
    ? 'bg-[#030506] border-white/20 text-white shadow-[0_24px_64px_rgba(0,0,0,0.92)]'
    : isCosmic
    ? 'bg-[#070a18] border-violet-400/35 text-zinc-100 shadow-[0_24px_64px_rgba(6,8,24,0.88)]'
    : 'bg-[#090d0f] border-zinc-800/95 text-zinc-100 shadow-[0_24px_64px_rgba(0,0,0,0.82)]';

  const sectionCardCls = isPearl
    ? 'bg-[#fbf7f9] border-[#e6d3dc]'
    : isAmoled
    ? 'bg-[#080a0c] border-white/15'
    : isCosmic
    ? 'bg-[#0c1228]/90 border-indigo-400/20'
    : 'bg-[#0d1316]/90 border-zinc-800/90';

  const innerTileCls = isPearl
    ? 'bg-[#ffffff] border-[#f0e2e9]'
    : isAmoled
    ? 'bg-black border-white/15'
    : isCosmic
    ? 'bg-[#080c1c] border-indigo-400/20'
    : 'bg-[#11181b]/95 border-zinc-800/80';

  const rowHoverCls = isPearl ? 'hover:bg-[#fdf2f6]' : 'hover:bg-white/[0.04]';
  const accentTextCls = isPearl ? 'text-[#be123c]' : 'text-emerald-400';
  const mutedTextCls = isPearl ? 'text-[#73485c]' : 'text-zinc-400';
  const subtleTextCls = isPearl ? 'text-[#8c546e]' : 'text-zinc-500';
  const primaryTextCls = isPearl ? 'text-[#2b1624]' : 'text-white';

  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - Math.max(0.03, xpPct / 100));
  const ringStrokeColor = isPearl ? '#be123c' : isAmoled ? '#ffffff' : isCosmic ? '#a78bfa' : '#34d399';
  const ringTrackColor = isPearl ? '#f0e2e9' : 'rgba(255,255,255,0.12)';

  return (
    <div
      ref={popoverRef}
      role="dialog"
      aria-modal="false"
      aria-label={`${displayName} identity card`}
      style={{ top: `${anchorPos.top}px`, right: `${anchorPos.right}px` }}
      className={`fixed z-[70] w-[calc(100vw-1rem)] sm:w-[496px] max-h-[calc(100vh-4.75rem)] overflow-y-auto border rounded-2xl backdrop-blur-xl animate-in fade-in slide-in-from-top-2 duration-150 ${panelCls}`}
    >
      {/* 1. HERO SECTION */}
      <div id="section-account-identity" className="relative overflow-hidden px-4 pt-3 pb-3.5 rounded-t-2xl">
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -top-12 -right-8 w-64 h-44 rounded-full blur-2xl opacity-40 ${
            isPearl
              ? 'bg-gradient-to-br from-rose-300/40 via-pink-200/20 to-transparent'
              : isCosmic
              ? 'bg-gradient-to-br from-violet-500/30 via-cyan-500/15 to-transparent'
              : 'bg-gradient-to-br from-emerald-500/25 via-teal-500/10 to-transparent'
          }`}
        />

        {/* Grabber & Close */}
        <div className="relative flex items-center justify-center mb-2.5">
          <div className={`w-10 h-1 rounded-full ${isPearl ? 'bg-[#e6d3dc]' : 'bg-zinc-700/80'}`} />
          <button
            type="button"
            onClick={() => {
              playDeskClick();
              onClose();
            }}
            className={`p-1.5 rounded-lg absolute right-0 top-1/2 -translate-y-1/2 cursor-pointer transition-colors ${
              isPearl
                ? 'text-[#8c546e] hover:text-[#2b1624] hover:bg-[#fdf2f6]'
                : 'text-zinc-400 hover:text-white hover:bg-white/10'
            }`}
            aria-label="Close Profile"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Avatar with SVG XP Ring + Identity Details */}
        <div className="relative flex items-start gap-3.5">
          <div className="relative shrink-0 group w-[84px] h-[84px] flex items-center justify-center">
            <svg
              width="84"
              height="84"
              viewBox="0 0 84 84"
              aria-hidden="true"
              className="absolute inset-0 -rotate-90 pointer-events-none"
            >
              <circle
                cx="42"
                cy="42"
                r={ringRadius}
                fill="none"
                stroke={ringTrackColor}
                strokeWidth="3"
              />
              <circle
                cx="42"
                cy="42"
                r={ringRadius}
                fill="none"
                stroke={ringStrokeColor}
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
              />
            </svg>

            <button
              type="button"
              onClick={() => {
                playDeskClick();
                fileInputRef.current?.click();
              }}
              className={`relative w-[68px] h-[68px] rounded-full overflow-hidden border flex items-center justify-center transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                isPearl
                  ? 'border-[#e6d3dc] bg-[#fff1f2] text-[#be123c]'
                  : 'border-white/10 bg-emerald-500/12 text-emerald-300'
              }`}
              title="Click to upload or change profile photo"
              aria-label="Upload or change profile photo"
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={`${displayName} profile photo`}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="font-display text-xl font-bold tracking-tight">
                  {getInitials(displayName)}
                </span>
              )}
              <span className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center gap-0.5 text-[10px] font-sans font-semibold text-white transition-opacity">
                <Camera className="w-3.5 h-3.5" />
                <span>{avatarUrl ? 'Edit' : 'Photo'}</span>
              </span>
            </button>

            <span
              aria-hidden="true"
              className={`absolute bottom-1 right-1 w-3.5 h-3.5 rounded-full border-2 ${
                isPearl
                  ? 'bg-[#be123c] border-[#ffffff]'
                  : isDeskLoggedIn
                  ? 'bg-emerald-400 border-[#090d0f]'
                  : 'bg-zinc-500 border-[#090d0f]'
              }`}
            />

            {avatarUrl && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  playDeskClick();
                  writeAccountAvatar(null);
                  setAvatarUrl(null);
                }}
                className="opacity-0 group-hover:opacity-100 absolute top-0 right-0 p-1 rounded-full bg-zinc-900 border border-zinc-700 text-zinc-300 hover:text-red-400 hover:border-red-400/60 shadow-md cursor-pointer transition-opacity"
                title="Remove profile photo"
                aria-label="Remove profile photo"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoSelect}
              className="hidden"
            />
          </div>

          <div className="min-w-0 flex-1 space-y-1.5 pt-0.5">
            {isEditingName ? (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveName();
                    if (e.key === 'Escape') setIsEditingName(false);
                  }}
                  autoFocus
                  maxLength={28}
                  aria-label="Profile name"
                  className={`flex-1 min-w-0 px-2.5 py-1 text-sm font-sans border rounded-lg focus:outline-none ${
                    isPearl
                      ? 'bg-white border-[#be123c] text-[#2b1624]'
                      : 'bg-zinc-950 border-emerald-400 text-zinc-100'
                  }`}
                />
                <button
                  type="button"
                  onClick={handleSaveName}
                  className="p-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-zinc-950 cursor-pointer shrink-0"
                  title="Save name"
                  aria-label="Save name"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 min-w-0">
                <h2 className={`font-display text-lg font-bold tracking-tight truncate ${primaryTextCls}`}>
                  {displayName}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    setDraftName(displayName);
                    setIsEditingName(true);
                  }}
                  className={`p-1 rounded-md transition-colors cursor-pointer shrink-0 ${
                    isPearl
                      ? 'text-[#8c546e] hover:text-[#be123c]'
                      : 'text-zinc-400 hover:text-emerald-300'
                  }`}
                  title="Rename profile"
                  aria-label="Rename profile"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Rank & Focus Trait Chips */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-sans font-semibold whitespace-nowrap ${
                  isPearl
                    ? 'bg-[#fff1f2] border-[#fda4af] text-[#be123c]'
                    : isAmoled
                    ? 'bg-white/10 border-white/25 text-white'
                    : isCosmic
                    ? 'bg-violet-500/15 border-violet-400/35 text-violet-200'
                    : 'bg-emerald-500/12 border-emerald-400/35 text-emerald-300'
                }`}
              >
                <Shield className="w-3 h-3 shrink-0" />
                <span>{rankTitle}</span>
              </span>

              {profile.archetypeTag && (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-sans font-medium whitespace-nowrap ${
                    isPearl
                      ? 'bg-[#fdf8fa] border-[#e2c6d4] text-[#523346]'
                      : 'bg-zinc-900 border-zinc-700 text-zinc-200'
                  }`}
                >
                  <span>{profile.archetypeTag}</span>
                </span>
              )}

              {focusTrait && (
                <span
                  title={`Average ${focusTrait.avgPct}% of daily 6h focus goal over last ${focusTrait.countedDays} active weekdays`}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-sans font-medium whitespace-nowrap ${
                    isPearl
                      ? 'bg-[#fbf7f9] border-[#e6d3dc] text-[#2b1624]'
                      : isAmoled
                      ? 'bg-black border-white/20 text-zinc-200'
                      : 'bg-zinc-900/90 border-zinc-700/80 text-zinc-200'
                  }`}
                >
                  <Target className="w-3 h-3 shrink-0 opacity-80" />
                  <span>{focusTrait.label}</span>
                </span>
              )}
            </div>

            {/* Streak & Joined */}
            <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-sans ${mutedTextCls}`}>
              <span
                title={`App opened ${profileAppOpenStreak} consecutive day${profileAppOpenStreak === 1 ? '' : 's'} (Best: ${Math.max(profileAppOpenStreak, profile.highestAppOpenStreak || 1)}d) · Focus streak: ${effectiveStreak}d`}
                className={`inline-flex items-center gap-1 font-semibold tabular-nums ${isPearl ? 'text-amber-700' : 'text-amber-400'}`}
              >
                <Flame className="w-3 h-3 shrink-0" />
                <span>{profileAppOpenStreak}d streak</span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3 h-3 shrink-0 opacity-80" />
                <span>Joined {joinedSinceLabel}</span>
              </span>
            </div>

            {photoError && (
              <p className="text-[11px] font-sans text-red-400">{photoError}</p>
            )}
          </div>
        </div>

        {/* Real-data Summary Line */}
        <p className={`mt-2.5 text-[11px] font-sans leading-snug ${mutedTextCls}`}>
          {summaryLine}
        </p>
      </div>

      {/* Main Stacked Content */}
      <div className="px-4 pb-4 space-y-3">
        {/* 2. LEVEL / XP + XP PIGGYBANK VAULT */}
        <div id="section-account-xp" className="grid grid-cols-1 gap-2.5 rounded-xl">
          {/* Level / XP Card (Redesigned with Live Weekly XP Bar Strip) */}
          <div className={`p-3.5 rounded-xl border flex flex-col gap-3 ${sectionCardCls}`}>
            {/* Top Level & Total XP Header */}
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
                    isInDebt
                      ? isPearl
                        ? 'bg-rose-50 border-rose-300 text-rose-700'
                        : 'bg-rose-500/15 border-rose-400/45 text-rose-300'
                      : isPearl
                      ? 'bg-[#fff1f2] border-[#fda4af] text-[#be123c]'
                      : isAmoled
                      ? 'bg-white/10 border-white/25 text-white'
                      : isCosmic
                      ? 'bg-indigo-500/15 border-indigo-400/45 text-indigo-300'
                      : 'bg-emerald-500/12 border-emerald-400/45 text-emerald-300'
                  }`}
                >
                  <Award className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className={`text-sm font-bold font-sans tracking-tight leading-tight tabular-nums truncate ${primaryTextCls}`}>
                    Lv {level} · {rankTitle}
                  </div>
                  <div className={`text-[11px] font-sans truncate mt-0.5 ${isInDebt ? (isPearl ? 'text-rose-700' : 'text-rose-300') : mutedTextCls}`}>
                    {isInDebt
                      ? 'XP Debt (-100 floor)'
                      : nextRank
                      ? `Next: ${nextRank.title} (Lv ${nextRank.targetLevel})`
                      : 'Top rank · Legend'}
                  </div>
                </div>
              </div>

              <div className="text-right tabular-nums shrink-0">
                <div className="flex items-baseline justify-end gap-1">
                  <span
                    className={`text-base font-bold font-mono leading-tight ${
                      isInDebt ? (isPearl ? 'text-rose-700' : 'text-rose-400') : accentTextCls
                    }`}
                  >
                    {totalXp.toLocaleString()}
                  </span>
                  <span className={`text-[10px] font-semibold font-mono ${mutedTextCls}`}>XP</span>
                </div>
                <div className={`text-[10px] font-mono mt-0.5 ${mutedTextCls}`}>
                  {xpRemaining.toLocaleString()} to Lv {level + 1}
                </div>
              </div>
            </div>

            {/* Embedded Weekly XP Panel */}
            <div
              className={`p-3 rounded-xl border ${
                isPearl
                  ? 'bg-[#ffffff] border-[#e6d3dc]'
                  : isAmoled
                  ? 'bg-black border-white/15'
                  : isCosmic
                  ? 'bg-[#070b1a] border-indigo-400/25'
                  : 'bg-[#070c0e]/95 border-zinc-800/90'
              }`}
            >
              {/* Weekly Header */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`text-[10px] font-bold font-sans tracking-wider uppercase ${primaryTextCls}`}>
                    Weekly XP
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-semibold tabular-nums ${
                      isPearl
                        ? 'bg-[#fff1f2] border-[#fda4af] text-[#be123c]'
                        : isAmoled
                        ? 'bg-white/10 border-white/25 text-white'
                        : isCosmic
                        ? 'bg-violet-500/15 border-violet-400/35 text-violet-200'
                        : 'bg-emerald-500/12 border-emerald-400/40 text-emerald-300'
                    }`}
                  >
                    +{weeklyBreakdown.weeklyTotalXp.toLocaleString()} XP
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-mono ${
                      isPearl
                        ? 'bg-[#fbf7f9] border-[#e6d3dc] text-[#73485c]'
                        : isAmoled
                        ? 'bg-zinc-950 border-white/15 text-zinc-400'
                        : 'bg-[#0c1316] border-zinc-800 text-zinc-400'
                    }`}
                    title="Weekly XP resets every Monday at 00:00 (Sun 23:59 cutoff)"
                  >
                    <RefreshCw
                      className={`w-2.5 h-2.5 ${
                        isPearl ? 'text-[#be123c]' : isAmoled ? 'text-zinc-300' : 'text-emerald-400'
                      }`}
                    />
                    <span>Resets Sun 23:59</span>
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      setWeeklyOffset((prev) => (prev === 0 ? -1 : 0));
                      setSelectedWeekDayYmd(null);
                    }}
                    className={`px-2 py-0.5 rounded-md border text-[10px] font-sans font-medium transition-colors cursor-pointer ${
                      weeklyOffset === -1
                        ? isPearl
                          ? 'bg-[#fff1f2] border-[#be123c]/50 text-[#be123c]'
                          : isAmoled
                          ? 'bg-white text-black border-white'
                          : isCosmic
                          ? 'bg-violet-500/20 border-violet-400/60 text-violet-200'
                          : 'bg-emerald-500/18 border-emerald-400/55 text-emerald-300'
                        : isPearl
                        ? 'bg-[#fbf7f9] border-[#e6d3dc] text-[#2b1624] hover:border-[#be123c]/50'
                        : isAmoled
                        ? 'bg-zinc-950 border-white/20 text-zinc-200 hover:border-white/45'
                        : 'bg-[#10181b] border-zinc-700/80 text-zinc-200 hover:border-emerald-400/50'
                    }`}
                    title="Toggle between This Week and Last Week"
                  >
                    {weeklyOffset === 0 ? 'This Week' : 'Last Week'}
                  </button>
                </div>
              </div>

              {/* Mon-Sun 7-Column Bar Chart */}
              <div className="grid grid-cols-7 gap-1 mt-3" role="listbox" aria-label="Weekly XP by day">
                {weeklyBreakdown.days.map((day) => {
                  const isSelected = selectedWeekDay.dateYmd === day.dateYmd;
                  const fillPct =
                    day.xp > 0 ? Math.max(18, Math.round((day.xp / weeklyBreakdown.maxDayXp) * 100)) : 0;
                  const hasDecayBar = day.decayPenaltyXp > 0 && day.xp === 0;
                  const topValueLabel = day.isFuture
                    ? '—'
                    : day.xp > 0
                    ? day.xp.toLocaleString()
                    : hasDecayBar
                    ? `-${day.decayPenaltyXp}`
                    : '0';

                  return (
                    <button
                      key={day.dateYmd}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        playDeskClick();
                        setSelectedWeekDayYmd(day.dateYmd);
                      }}
                      className={`p-1.5 rounded-xl border flex flex-col items-center gap-1.5 transition-all cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400 ${
                        isSelected
                          ? isPearl
                            ? 'border-[#be123c]/70 bg-[#fff1f2]/75 shadow-[0_0_12px_rgba(190,18,60,0.12)]'
                            : isAmoled
                            ? 'border-white/75 bg-white/[0.06]'
                            : isCosmic
                            ? 'border-violet-400/75 bg-violet-500/[0.08] shadow-[0_0_14px_rgba(167,139,250,0.16)]'
                            : 'border-emerald-400/75 bg-emerald-500/[0.06] shadow-[0_0_14px_rgba(16,185,129,0.14)]'
                          : isPearl
                          ? 'border-transparent hover:border-[#e6d3dc] hover:bg-[#fbf7f9]'
                          : 'border-transparent hover:border-zinc-700/60 hover:bg-white/[0.02]'
                      }`}
                    >
                      <span
                        className={`text-[10px] font-mono font-semibold tabular-nums leading-none ${
                          hasDecayBar
                            ? isPearl
                              ? 'text-rose-700'
                              : 'text-rose-400'
                            : isSelected && day.xp > 0
                            ? accentTextCls
                            : day.xp > 0
                            ? mutedTextCls
                            : subtleTextCls
                        }`}
                      >
                        {topValueLabel}
                      </span>

                      <div
                        className={`w-full h-12 rounded-lg border overflow-hidden flex flex-col justify-end p-0.5 ${
                          isPearl
                            ? 'bg-[#f6ecf1] border-[#e6d3dc]'
                            : isAmoled
                            ? 'bg-zinc-950 border-white/15'
                            : isCosmic
                            ? 'bg-[#0b1024] border-indigo-400/20'
                            : 'bg-[#0d1417] border-zinc-800/80'
                        }`}
                      >
                        {fillPct > 0 ? (
                          <div
                            className={`w-full rounded-[5px] transition-all duration-300 ${
                              isSelected
                                ? isPearl
                                  ? 'bg-gradient-to-t from-[#be123c] to-[#fb7185]'
                                  : isAmoled
                                  ? 'bg-gradient-to-t from-zinc-300 to-white'
                                  : isCosmic
                                  ? 'bg-gradient-to-t from-violet-500 via-cyan-400 to-emerald-300'
                                  : 'bg-gradient-to-t from-emerald-600 via-emerald-400 to-teal-300'
                                : isPearl
                                ? 'bg-[#be123c]/55'
                                : isAmoled
                                ? 'bg-zinc-400/60'
                                : isCosmic
                                ? 'bg-indigo-400/60'
                                : 'bg-emerald-700/75'
                            }`}
                            style={{ height: `${fillPct}%` }}
                          />
                        ) : hasDecayBar ? (
                          <div className="w-full h-1 rounded-sm bg-rose-500/75" />
                        ) : null}
                      </div>

                      <div className="flex flex-col items-center leading-tight">
                        <span
                          className={`text-[10px] font-mono font-semibold ${
                            isSelected ? primaryTextCls : mutedTextCls
                          }`}
                        >
                          D{day.dayNumber}
                        </span>
                        <span className={`text-[9px] font-sans ${subtleTextCls}`}>
                          {day.dayShort}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Selected Day Footer Summary */}
              {selectedWeekDay && (
                <div
                  className={`mt-2.5 pt-2 border-t flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums ${
                    isPearl ? 'border-[#f0e2e9]' : 'border-zinc-800/80'
                  }`}
                >
                  <div className="min-w-0 truncate">
                    <span className={mutedTextCls}>
                      Day {selectedWeekDay.dayNumber} ({selectedWeekDay.dayShort}):{' '}
                    </span>
                    <span
                      className={`font-bold ${
                        selectedWeekDay.netXp < 0
                          ? isPearl
                            ? 'text-rose-700'
                            : 'text-rose-400'
                          : primaryTextCls
                      }`}
                    >
                      {selectedWeekDay.netXp > 0
                        ? `+${selectedWeekDay.netXp} XP`
                        : `${selectedWeekDay.netXp} XP`}
                    </span>
                    <span className={subtleTextCls}> · {selectedWeekDay.statusLabel}</span>
                  </div>

                  <span
                    className={`shrink-0 font-semibold ${
                      selectedWeekDay.netXp < 0
                        ? isPearl
                          ? 'text-rose-700'
                          : 'text-rose-400'
                        : selectedWeekDay.xp > 0
                        ? accentTextCls
                        : subtleTextCls
                    }`}
                  >
                    {selectedWeekDay.detailLabel}
                  </span>
                </div>
              )}
            </div>

            {/* Bottom Level Progress Bar */}
            <div className="space-y-1">
              <div
                className={`h-1.5 w-full rounded-full overflow-hidden border ${
                  isPearl ? 'bg-[#f4e7ed] border-[#e6d3dc]' : 'bg-zinc-900 border-zinc-800'
                }`}
              >
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    isInDebt
                      ? 'bg-rose-500'
                      : isPearl
                      ? 'bg-gradient-to-r from-[#be123c] to-[#fb7185]'
                      : isAmoled
                      ? 'bg-white'
                      : isCosmic
                      ? 'bg-gradient-to-r from-violet-400 via-cyan-400 to-emerald-400'
                      : 'bg-gradient-to-r from-emerald-500 to-teal-300'
                  }`}
                  style={{ width: isInDebt ? `${Math.min(100, debtXp)}%` : `${xpPct}%` }}
                />
              </div>
              <div className={`flex items-center justify-between text-[10px] font-mono tabular-nums ${subtleTextCls}`}>
                <span>
                  {isInDebt
                    ? `-${debtXp} / -100 debt`
                    : `${xpIntoLevel.toLocaleString()} / ${XP_PER_LEVEL} XP`}
                </span>
                <span>{isInDebt ? 'Recovering' : `${xpPct}%`}</span>
              </div>
            </div>
          </div>

          {/* XP Piggybank Vault Card (Animated Bubble Orb + Happy Piggy + Grinding Progress Line) */}
          {(() => {
            const isPiggyHappy =
              effectivePiggybank.totalPendingXp > 0 || effectivePiggybank.totalLoggedMinutes > 0;
            const cycleMins = Math.max(1, Math.round(60 / PRESENCE_XP_PER_HOUR));
            const minsIntoNextXp = effectivePiggybank.presenceMinutes % cycleMins;
            const minsRemaining = cycleMins - minsIntoNextXp;
            const grindPct = Math.max(
              10,
              Math.min(100, Math.round((minsIntoNextXp / cycleMins) * 100))
            );

            return (
              <div
                className={`p-3 rounded-xl border flex flex-col justify-between gap-2 transition-colors ${sectionCardCls} ${
                  isPiggyHappy
                    ? isPearl
                      ? 'border-amber-300/90'
                      : 'border-amber-400/35'
                    : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <PiggyOrbAvatar
                      happy={isPiggyHappy}
                      celebrate={justEarnedPulse}
                      inDebt={isInDebt}
                      isPearl={isPearl}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className={`text-xs font-bold font-sans leading-tight whitespace-nowrap ${primaryTextCls}`}>
                          Piggybank
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            playDeskClick();
                            setShowPiggyInfo((v) => !v);
                          }}
                          aria-expanded={showPiggyInfo}
                          aria-label="XP Piggybank rules info"
                          title="How XP Piggybank works"
                          className={`p-0.5 rounded transition-colors cursor-pointer shrink-0 ${
                            showPiggyInfo
                              ? accentTextCls
                              : `${subtleTextCls} hover:text-amber-300`
                          }`}
                        >
                          <Info className="w-3 h-3" />
                        </button>
                      </div>
                      <div className={`text-[10px] font-sans whitespace-nowrap ${mutedTextCls}`}>
                        {isPiggyHappy ? 'Happy · Morning' : 'Next morning'}
                      </div>
                    </div>
                  </div>

                  <div className="text-right tabular-nums shrink-0">
                    <div className="flex items-baseline justify-end gap-0.5">
                      <span
                        className={`text-sm font-bold font-mono transition-transform ${
                          justEarnedPulse ? 'scale-110' : ''
                        } ${
                          effectivePiggybank.totalPendingXp > 0
                            ? isPearl
                              ? 'text-amber-700'
                              : 'text-amber-300'
                            : mutedTextCls
                        }`}
                      >
                        +{effectivePiggybank.totalPendingXp}
                      </span>
                      <span className={`text-[10px] font-semibold font-mono ${mutedTextCls}`}>XP</span>
                    </div>
                    <div className={`text-[9px] font-sans ${subtleTextCls}`}>
                      {effectivePiggybank.totalLoggedMinutes > 0
                        ? `${formatMinutesHm(effectivePiggybank.totalLoggedMinutes)} logged`
                        : 'Today pending'}
                    </div>
                  </div>
                </div>

                {showPiggyInfo ? (
                  <div
                    className={`p-2.5 rounded-lg border text-[10px] font-sans leading-snug space-y-1 ${innerTileCls} ${mutedTextCls}`}
                  >
                    <p>
                      <strong className={primaryTextCls}>Active Hours:</strong> 10 XP/hr, rising +1 per hr (1st=10, 2nd=11, 3rd=12).
                    </p>
                    <p>
                      <strong className={primaryTextCls}>Sleep:</strong> 1 XP/hr up to 8h; &gt;8h drops -1 XP/hr over 8.
                    </p>
                    <p>
                      <strong className={primaryTextCls}>Life &amp; Passive:</strong> 1 XP/hr (TV, leisure, water).
                    </p>
                    <p>
                      <strong className={primaryTextCls}>Tick Habits:</strong> 10 XP directly (passive: 1 XP; toggle off = 0 XP).
                    </p>
                    <p>
                      <strong className={primaryTextCls}>Activity Streak:</strong> &gt;10d = +45 XP · &gt;20d = +50 XP.
                    </p>
                    <p>
                      <strong className={primaryTextCls}>Profile Open Streak:</strong> &ge;2d = +10 XP/day; after Lv 10, +10 XP per month &gt;30d.
                    </p>
                    <p>
                      <strong className={primaryTextCls}>App Drip / Decay:</strong> +1 XP per {cycleMins}m open · 1 idle day decays -60%.
                    </p>
                  </div>
                ) : (
                  <div className={`space-y-1 pt-1 border-t text-[10px] font-sans ${isPearl ? 'border-[#e6d3dc]' : 'border-zinc-800/80'}`}>
                    <div className="flex items-center justify-between gap-2 tabular-nums">
                      <span className={mutedTextCls}>Logged hours &amp; habits</span>
                      <span className={`font-mono font-semibold ${primaryTextCls}`}>
                        +{effectivePiggybank.loggedHoursXp + effectivePiggybank.activityBonusXp} XP
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 tabular-nums">
                      <span className={mutedTextCls}>
                        App open ({effectivePiggybank.presenceMinutes}m)
                      </span>
                      <span className={`font-mono font-semibold ${primaryTextCls}`}>
                        +{effectivePiggybank.presenceXp} XP
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 tabular-nums">
                      <span className={mutedTextCls}>
                        Streak boost ({effectivePiggybank.streakMultiplierPct}%)
                      </span>
                      <span className={`font-mono font-semibold ${primaryTextCls}`}>
                        +{effectivePiggybank.streakBonusXp} XP
                      </span>
                    </div>
                  </div>
                )}

                {/* Bottom Shining Grinding Line for App-Open Per-Hour XP */}
                <div className="space-y-1 pt-0.5">
                  <div className={`flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums ${subtleTextCls}`}>
                    <span className="whitespace-nowrap">Grinding XP</span>
                    <span className="whitespace-nowrap">
                      {minsRemaining}m to +1 XP
                    </span>
                  </div>
                  <div
                    className={`h-1.5 w-full rounded-full border piggy-grind-track ${
                      isPearl ? 'bg-[#f4e7ed] border-[#e6d3dc]' : 'bg-zinc-900 border-zinc-800'
                    }`}
                    title={`App open XP: ${minsIntoNextXp}/${cycleMins}m (${minsRemaining}m to +1 XP)`}
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-700 progress-shimmer ${
                        isPearl
                          ? 'bg-gradient-to-r from-amber-500 via-orange-400 to-[#be123c]'
                          : isAmoled
                          ? 'bg-gradient-to-r from-zinc-300 via-white to-amber-300'
                          : 'bg-gradient-to-r from-amber-500 via-yellow-300 to-emerald-400 shadow-[0_0_10px_rgba(251,191,36,0.55)]'
                      }`}
                      style={{ width: `${grindPct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })()}
        </div>

        {/* 3. STATS ROW (4 Metric Tiles) */}
        <div className="grid grid-cols-2 gap-2">
          <div className={`p-2.5 rounded-xl border ${innerTileCls}`}>
            <div className={`text-[10px] font-sans flex items-center gap-1 ${mutedTextCls}`}>
              <Clock className={`w-3 h-3 shrink-0 ${accentTextCls}`} />
              <span>Lifetime Focus</span>
            </div>
            <div className={`mt-1 text-base font-bold font-mono tabular-nums ${primaryTextCls}`}>
              {lifetimeStats.lifetimeFocusHours}h
            </div>
          </div>

          <div className={`p-2.5 rounded-xl border ${innerTileCls}`}>
            <div className={`text-[10px] font-sans flex items-center gap-1 ${mutedTextCls}`}>
              <Calendar className={`w-3 h-3 shrink-0 ${accentTextCls}`} />
              <span>This Week</span>
            </div>
            <div className={`mt-1 text-base font-bold font-mono tabular-nums ${primaryTextCls}`}>
              {lifetimeStats.thisWeekHours}h
            </div>
          </div>

          <div className={`p-2.5 rounded-xl border ${innerTileCls}`}>
            <div className={`text-[10px] font-sans flex items-center gap-1 ${mutedTextCls}`}>
              <Trophy className={`w-3 h-3 shrink-0 ${isPearl ? 'text-amber-700' : 'text-amber-400'}`} />
              <span>Best Day</span>
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-1">
              <span className={`text-sm font-bold font-mono tabular-nums ${primaryTextCls}`}>
                {lifetimeStats.bestDay ? formatMinutesHm(lifetimeStats.bestDay.minutes) : '—'}
              </span>
              {lifetimeStats.bestDay && (
                <span className={`text-[10px] font-sans truncate ${subtleTextCls}`}>
                  {formatShortBadgeDate(lifetimeStats.bestDay.date)}
                </span>
              )}
            </div>
          </div>

          <div className={`p-2.5 rounded-xl border ${innerTileCls}`}>
            <div className={`text-[10px] font-sans flex items-center gap-1 ${mutedTextCls}`}>
              <Zap className={`w-3 h-3 shrink-0 ${isPearl ? 'text-cyan-700' : 'text-cyan-400'}`} />
              <span>Longest Session</span>
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-1">
              <span className={`text-sm font-bold font-mono tabular-nums ${primaryTextCls}`}>
                {lifetimeStats.longestSession
                  ? formatMinutesHm(lifetimeStats.longestSession.minutes)
                  : '—'}
              </span>
              {lifetimeStats.longestSession && (
                <span className={`text-[10px] font-sans truncate max-w-[82px] ${subtleTextCls}`}>
                  {lifetimeStats.longestSession.topic}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* 4. BADGES (Horizontally Scrollable Row) */}
        <div className={`p-3 rounded-xl border space-y-2 ${sectionCardCls}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-sans font-semibold">
              <Award className={`w-3.5 h-3.5 shrink-0 ${accentTextCls}`} />
              <span className={primaryTextCls}>Badges</span>
            </div>
            <span className={`text-[11px] font-mono tabular-nums ${mutedTextCls}`}>
              {unlockedBadgeCount}/{badges.length}
            </span>
          </div>

          <div className="flex items-stretch gap-2 overflow-x-auto pb-1">
            {badges.map((badge) => {
              const isSelected = selectedBadgeId === badge.id;
              return (
                <button
                  key={badge.id}
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    setSelectedBadgeId((prev) => (prev === badge.id ? null : badge.id));
                  }}
                  aria-pressed={isSelected}
                  className={`shrink-0 w-[86px] p-2 rounded-lg border flex flex-col items-center text-center gap-1.5 transition-colors cursor-pointer ${
                    badge.unlocked
                      ? isSelected
                        ? isPearl
                          ? 'bg-[#fff1f2] border-[#be123c] text-[#2b1624]'
                          : isAmoled
                          ? 'bg-white/15 border-white text-white'
                          : 'bg-emerald-500/15 border-emerald-400 text-white'
                        : isPearl
                        ? 'bg-[#fff1f2]/70 border-[#fda4af] text-[#2b1624] hover:border-[#be123c]'
                        : isAmoled
                        ? 'bg-white/[0.06] border-white/25 text-white hover:border-white/50'
                        : 'bg-emerald-500/10 border-emerald-500/35 text-zinc-100 hover:border-emerald-400/70'
                      : isSelected
                      ? isPearl
                        ? 'bg-[#f4e7ed] border-[#8c546e] text-[#73485c]'
                        : 'bg-zinc-900 border-zinc-500 text-zinc-200'
                      : isPearl
                      ? 'bg-white border-[#e6d3dc] text-[#8c546e] opacity-75 hover:opacity-100'
                      : 'bg-black/30 border-zinc-800 text-zinc-500 opacity-75 hover:opacity-100'
                  }`}
                >
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center ${
                      badge.unlocked
                        ? isPearl
                          ? 'bg-[#be123c] text-white'
                          : isAmoled
                          ? 'bg-white text-black'
                          : 'bg-emerald-400/20 text-emerald-300'
                        : isPearl
                        ? 'bg-[#f4e7ed] text-[#8c546e]'
                        : 'bg-zinc-800/80 text-zinc-500'
                    }`}
                  >
                    {renderBadgeIcon(badge.id, 'w-3.5 h-3.5')}
                  </div>
                  <span className="text-[10px] font-sans font-semibold leading-tight line-clamp-2">
                    {badge.title}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedBadge && (
            <div className={`p-2.5 rounded-lg border text-[11px] space-y-1 ${innerTileCls}`}>
              <div className="flex items-center justify-between gap-2">
                <span className={`font-semibold font-sans ${primaryTextCls}`}>
                  {selectedBadge.title}
                </span>
                <span
                  className={`inline-flex items-center gap-1 font-mono text-[10px] ${
                    selectedBadge.unlocked ? accentTextCls : mutedTextCls
                  }`}
                >
                  {selectedBadge.unlocked ? (
                    <>
                      <Check className="w-3 h-3" />
                      <span>Unlocked</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3 h-3" />
                      <span>{selectedBadge.progressText}</span>
                    </>
                  )}
                </span>
              </div>
              <p className={`font-sans leading-snug ${mutedTextCls}`}>{selectedBadge.rule}</p>
            </div>
          )}
        </div>

        {/* 5. SECONDARY ACCORDIONS (Collapsed by Default) */}
        <div className={`rounded-xl border overflow-hidden ${sectionCardCls}`}>
          <button
            type="button"
            onClick={() => {
              playDeskClick();
              setIsSoftwareOpen((prev) => !prev);
            }}
            aria-expanded={isSoftwareOpen}
            className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-sans font-semibold transition-colors cursor-pointer ${rowHoverCls}`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <Monitor className={`w-4 h-4 shrink-0 ${accentTextCls}`} />
              <span className={primaryTextCls}>Software Info</span>
            </span>
            <span className="flex items-center gap-2 shrink-0">
              <span className={`text-[11px] font-mono tabular-nums ${mutedTextCls}`}>
                v{CURRENT_APP_VERSION} · {softwareSize.label}
              </span>
              {isSoftwareOpen ? (
                <ChevronDown className={`w-4 h-4 ${subtleTextCls}`} />
              ) : (
                <ChevronRight className={`w-4 h-4 ${subtleTextCls}`} />
              )}
            </span>
          </button>

          {isSoftwareOpen && (
            <div className={`px-3.5 pb-3 pt-1 border-t grid grid-cols-2 gap-2 text-xs ${isPearl ? 'border-[#e6d3dc]' : 'border-zinc-800/80'}`}>
              <div className={`p-2.5 rounded-lg border flex items-center gap-2 ${innerTileCls}`}>
                <Code2 className={`w-4 h-4 shrink-0 ${accentTextCls}`} />
                <div className="min-w-0 flex-1">
                  <span className={`text-[10px] font-sans block truncate ${subtleTextCls}`}>
                    Software Version
                  </span>
                  <div className="mt-0.5 flex items-center justify-between gap-1">
                    <span className={`font-mono font-semibold text-xs ${primaryTextCls}`}>
                      v{CURRENT_APP_VERSION}
                    </span>
                    {onOpenWhatsNew && (
                      <button
                        type="button"
                        onClick={() => {
                          playDeskClick();
                          onClose();
                          onOpenWhatsNew();
                        }}
                        className={`text-[11px] font-sans font-medium cursor-pointer ${
                          isPearl
                            ? 'text-[#be123c] hover:text-[#9f1239]'
                            : 'text-emerald-400 hover:text-emerald-300'
                        }`}
                      >
                        Notes
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div
                className={`p-2.5 rounded-lg border flex items-center gap-2 ${innerTileCls}`}
                title="Space this app uses in your browser: saved data and offline files. The app's code folder on disk is not included."
              >
                <Database className="w-4 h-4 shrink-0 text-cyan-400" />
                <div className="min-w-0 flex-1">
                  <span className={`text-[10px] font-sans block truncate ${subtleTextCls}`}>
                    Browser storage used
                  </span>
                  <span className={`mt-0.5 font-mono font-semibold text-xs block tabular-nums ${primaryTextCls}`}>
                    {softwareSize.label}
                  </span>
                </div>
              </div>

              <div className={`p-2.5 rounded-lg border flex items-center gap-2 ${innerTileCls}`}>
                <Calendar className={`w-4 h-4 shrink-0 ${accentTextCls}`} />
                <div className="min-w-0 flex-1">
                  <span className={`text-[10px] font-sans block truncate ${subtleTextCls}`}>
                    Joined Since
                  </span>
                  <span className={`mt-0.5 font-sans font-semibold text-xs block truncate ${primaryTextCls}`}>
                    {joinedSinceLabel}
                  </span>
                </div>
              </div>

              <div className={`p-2.5 rounded-lg border flex items-center gap-2 ${innerTileCls}`}>
                <HardDrive className={`w-4 h-4 shrink-0 ${accentTextCls}`} />
                <div className="min-w-0 flex-1">
                  <span className={`text-[10px] font-sans block truncate ${subtleTextCls}`}>
                    Data Storage
                  </span>
                  <span className={`mt-0.5 font-sans font-semibold text-xs block truncate ${accentTextCls}`}>
                    On this device
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className={`rounded-xl border overflow-hidden ${sectionCardCls}`}>
          <button
            type="button"
            onClick={() => {
              playDeskClick();
              setIsComingSoonOpen((prev) => !prev);
            }}
            aria-expanded={isComingSoonOpen}
            className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-sans font-semibold transition-colors cursor-pointer ${rowHoverCls}`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <Rocket className={`w-4 h-4 shrink-0 ${accentTextCls}`} />
              <span className={primaryTextCls}>Coming Soon</span>
            </span>
            <span className="flex items-center gap-2 shrink-0">
              <span className={`text-[11px] font-sans ${mutedTextCls}`}>Planned updates</span>
              {isComingSoonOpen ? (
                <ChevronDown className={`w-4 h-4 ${subtleTextCls}`} />
              ) : (
                <ChevronRight className={`w-4 h-4 ${subtleTextCls}`} />
              )}
            </span>
          </button>

          {isComingSoonOpen && (
            <div className={`px-3.5 pb-3 pt-2 border-t grid grid-cols-2 gap-2 text-xs ${isPearl ? 'border-[#e6d3dc]' : 'border-zinc-800/80'}`}>
              <button
                type="button"
                onClick={() => {
                  if (!onOpenScreenTime) return;
                  playDeskClick();
                  onClose();
                  onOpenScreenTime();
                }}
                className={`col-span-2 p-2.5 rounded-lg border text-left flex items-start gap-2.5 transition-colors ${
                  onOpenScreenTime ? 'cursor-pointer' : 'cursor-default'
                } ${
                  isPearl
                    ? 'bg-amber-50 border-amber-400/80 hover:bg-amber-100/80'
                    : 'bg-amber-500/10 border-amber-400/50 hover:bg-amber-500/15'
                }`}
              >
                <MonitorSmartphone
                  className={`w-4 h-4 shrink-0 mt-0.5 ${isPearl ? 'text-amber-700' : 'text-amber-300'}`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-semibold text-[11px] leading-snug ${
                        isPearl ? 'text-amber-900' : 'text-amber-200'
                      }`}
                    >
                      Screen Time
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[9px] font-mono uppercase tracking-wider shrink-0 ${
                        isPearl
                          ? 'bg-amber-100 border-amber-400 text-amber-800'
                          : 'bg-amber-400/20 border-amber-400/50 text-amber-300'
                      }`}
                    >
                      Coming Soon
                    </span>
                  </div>
                  <div className={`text-[10px] leading-snug mt-0.5 ${mutedTextCls}`}>
                    Track app usage &amp; daily screen time in one screen with category donut, app bars, hourly timeline &amp; soft limits.
                  </div>
                </div>
              </button>

              <div className={`p-2.5 rounded-lg border flex items-start gap-2 ${innerTileCls}`}>
                <Gamepad2 className="w-3.5 h-3.5 text-purple-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className={`font-semibold text-[11px] leading-snug ${primaryTextCls}`}>
                    Custom Game Modes
                  </div>
                  <div className={`text-[10px] leading-snug mt-0.5 ${mutedTextCls}`}>
                    New study/break goal modes
                  </div>
                </div>
              </div>

              <div className={`p-2.5 rounded-lg border flex items-start gap-2 ${innerTileCls}`}>
                <Link2 className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className={`font-semibold text-[11px] leading-snug ${primaryTextCls}`}>
                    AI API Integration
                  </div>
                  <div className={`text-[10px] leading-snug mt-0.5 ${mutedTextCls}`}>
                    Paste your API key in Settings soon
                  </div>
                </div>
              </div>

              <div className={`p-2.5 rounded-lg border flex items-start gap-2 ${innerTileCls}`}>
                <Palette className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className={`font-semibold text-[11px] leading-snug ${primaryTextCls}`}>
                    New Themes
                  </div>
                  <div className={`text-[10px] leading-snug mt-0.5 ${mutedTextCls}`}>
                    Fresh layouts &amp; progress cards
                  </div>
                </div>
              </div>

              <div className={`p-2.5 rounded-lg border flex items-start gap-2 ${innerTileCls}`}>
                <Archive className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className={`font-semibold text-[11px] leading-snug ${primaryTextCls}`}>
                    Lifetime Archives
                  </div>
                  <div className={`text-[10px] leading-snug mt-0.5 ${mutedTextCls}`}>
                    Enhanced portable backups
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 6. FOOTER ACTIONS */}
        {(onOpenSettings || onOpenTutorial) && (
          <div
            className={`rounded-xl border divide-y overflow-hidden ${sectionCardCls} ${
              isPearl ? 'divide-[#e6d3dc]' : 'divide-zinc-800/80'
            }`}
          >
            {onOpenSettings && (
              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  onClose();
                  onOpenSettings();
                }}
                className={`w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-medium transition-colors cursor-pointer ${rowHoverCls}`}
              >
                <span className="flex items-center gap-2.5">
                  <Settings className={`w-4 h-4 ${mutedTextCls}`} />
                  <span className={primaryTextCls}>Settings</span>
                </span>
                <ChevronRight className={`w-4 h-4 ${subtleTextCls}`} />
              </button>
            )}

            {onOpenTutorial && (
              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  onClose();
                  onOpenTutorial();
                }}
                className={`w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-medium transition-colors cursor-pointer ${rowHoverCls}`}
              >
                <span className="flex items-center gap-2.5">
                  <HelpCircle className={`w-4 h-4 ${mutedTextCls}`} />
                  <span className={primaryTextCls}>Help &amp; Support</span>
                </span>
                <ChevronRight className={`w-4 h-4 ${subtleTextCls}`} />
              </button>
            )}
          </div>
        )}

        {deskEnabled && onToggleDeskBoundary ? (
          <button
            type="button"
            onClick={() => {
              playDeskClick();
              onClose();
              onToggleDeskBoundary(isDeskLoggedIn ? 'stop' : 'start');
            }}
            className={`w-full py-2.5 px-4 rounded-xl border flex items-center justify-center gap-2 text-xs font-semibold transition-colors cursor-pointer ${
              isDeskLoggedIn
                ? isPearl
                  ? 'border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-700'
                  : 'border-zinc-800 bg-[#0d1316]/90 hover:border-red-500/40 hover:bg-red-950/25 text-red-400'
                : isPearl
                ? 'border-[#f0cbd8] bg-[#fff1f2] hover:bg-[#ffe4e6] text-[#be123c]'
                : 'border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300'
            }`}
          >
            {isDeskLoggedIn ? (
              <>
                <LogOut className="w-3.5 h-3.5" />
                <span>Desk Logout</span>
              </>
            ) : (
              <>
                <LogIn className="w-3.5 h-3.5" />
                <span>Desk Login</span>
              </>
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              playDeskClick();
              onClose();
            }}
            className={`w-full py-2.5 px-4 rounded-xl border flex items-center justify-center gap-2 text-xs font-semibold transition-colors cursor-pointer ${sectionCardCls} ${rowHoverCls}`}
          >
            <span>Close</span>
          </button>
        )}
      </div>
    </div>
  );
};
