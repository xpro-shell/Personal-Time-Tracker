import { ChevronDown, GripVertical, MonitorSmartphone, Settings, Sparkles } from 'lucide-react';
import { Reorder } from 'motion/react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocalProfile } from '../context/LocalProfileContext';
import { AppTabId, DEFAULT_TAB_ORDER } from '../hooks/useLayoutPrefs';
import {
  ACCOUNT_AVATAR_CHANGED_EVENT,
  readAccountAvatar,
} from '../lib/softwareMetrics';
import { TimeCoreLogo } from './TimeCoreLogo';
import { CURRENT_APP_VERSION } from './WhatsNewModal';

interface TopBarProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  tabOrder?: AppTabId[];
  onReorderTabs?: (visibleOrder: AppTabId[]) => void;
  vaultCount?: number;
  achievementsCount?: number;
  hasUnseenWeeklyReview?: boolean;
  showAchievementsTab?: boolean;
  showTasksTab?: boolean;
  showVaultTab?: boolean;
  onOpenSettings?: () => void;
  onOpenAccount?: () => void;
  isAccountOpen?: boolean;
  onReplayIntro?: () => void;
  onOpenWhatsNew?: () => void;
  isPearlTheme?: boolean;
  activeModeTitle?: string;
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

export const TopBar: React.FC<TopBarProps> = ({
  currentTab,
  onSelectTab,
  tabOrder = DEFAULT_TAB_ORDER,
  onReorderTabs,
  vaultCount = 0,
  achievementsCount = 0,
  hasUnseenWeeklyReview = false,
  showAchievementsTab = true,
  showTasksTab = true,
  showVaultTab = true,
  onOpenSettings,
  onOpenAccount,
  isAccountOpen = false,
  onReplayIntro,
  onOpenWhatsNew,
  isPearlTheme = false,
  activeModeTitle = 'Bank Mode',
}) => {
  const { profile } = useLocalProfile();
  const [avatarUrl, setAvatarUrl] = useState<string | null>(() => readAccountAvatar());
  const lastTabDragEndedAtRef = useRef(0);

  useEffect(() => {
    const syncAvatar = () => setAvatarUrl(readAccountAvatar());
    window.addEventListener(ACCOUNT_AVATAR_CHANGED_EVENT, syncAvatar);
    window.addEventListener('ptt-data-imported', syncAvatar);
    return () => {
      window.removeEventListener(ACCOUNT_AVATAR_CHANGED_EVENT, syncAvatar);
      window.removeEventListener('ptt-data-imported', syncAvatar);
    };
  }, []);

  const navLinks = useMemo(() => {
    const labelMap: Record<AppTabId, string> = {
      desk: 'Homepage',
      timeline: 'Progress & Graphs',
      weekly_review: 'Weekly Review',
      timetable: 'Timetable & Focus',
      tasks: 'Tasks',
      achievements: `Achievements${achievementsCount > 0 ? ` (${achievementsCount})` : ''}`,
      vault: `Vault of Lost Time${vaultCount > 0 ? ` (${vaultCount})` : ''}`,
      screentime: 'Screen Time',
    };
    return tabOrder
      .filter((id) => {
        if (id === 'achievements') return showAchievementsTab;
        if (id === 'tasks') return showTasksTab;
        if (id === 'vault') return showVaultTab;
        return true;
      })
      .map((id) => ({ id, label: labelMap[id] }));
  }, [tabOrder, showAchievementsTab, showTasksTab, showVaultTab, achievementsCount, vaultCount]);

  const visibleTabIds = useMemo(() => navLinks.map((l) => l.id), [navLinks]);
  const displayName = profile.displayName?.trim() || 'Focus Pilot';

  return (
    <header className="cosmic-topbar sticky top-0 z-50 bg-[var(--surface-topbar)] backdrop-blur-md border-b border-zinc-800/80 transition-colors duration-500">
      <div className="flex items-center justify-between gap-3 lg:gap-6 px-4 sm:px-6 py-3">
        {/* Zone 1: Editorial Luxury Brand Wordmark + Time Core Logo */}
        <div className="flex items-center gap-2.5 shrink-0">
          <TimeCoreLogo size={22} className="shrink-0" isPearlTheme={isPearlTheme} />
          <button
            type="button"
            onClick={() => {
              onSelectTab('desk');
              onReplayIntro?.();
            }}
            className="font-display text-base sm:text-lg font-semibold tracking-tight text-zinc-100 hover:text-emerald-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer text-left"
            title={`${activeModeTitle} · Day Flow · Click to replay intro`}
          >
            Day Flow
          </button>
        </div>

        {/* Zone 2: Desktop Minimal Navigation Links (Smoothly Drag-to-Reorder) */}
        <Reorder.Group
          as="nav"
          axis="x"
          values={visibleTabIds}
          onReorder={(newOrder) => onReorderTabs?.(newOrder)}
          aria-label="Primary navigation (drag tabs to reorder)"
          className="hidden lg:flex items-center gap-4 text-[11px] font-sans uppercase tracking-[0.12em] font-medium text-zinc-400"
        >
          {navLinks.map((link) => (
            <Reorder.Item
              key={link.id}
              value={link.id}
              as="div"
              transition={{ type: 'spring', stiffness: 460, damping: 34 }}
              whileDrag={{ scale: 1.04, zIndex: 25 }}
              onDragStart={() => {
                lastTabDragEndedAtRef.current = Date.now();
              }}
              onDragEnd={() => {
                lastTabDragEndedAtRef.current = Date.now();
              }}
              className="group/nav relative flex items-center select-none shrink-0"
            >
              <button
                type="button"
                onClick={() => {
                  if (Date.now() - lastTabDragEndedAtRef.current < 200) return;
                  onSelectTab(link.id);
                }}
                title={
                  link.id === 'screentime'
                    ? 'Screen Time · Coming Soon · Click to preview or drag to reorder'
                    : 'Click to open · Drag left or right to reorder'
                }
                className={
                  link.id === 'screentime'
                    ? `inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 px-2.5 py-1 rounded-lg border cursor-grab active:cursor-grabbing ${
                        currentTab === link.id
                          ? isPearlTheme
                            ? 'bg-[#fef3c7] border-[#d97706] text-[#78350f] font-semibold shadow-sm'
                            : 'bg-amber-400/20 border-amber-300 text-amber-200 font-semibold shadow-[0_0_16px_-4px_rgba(251,191,36,0.6)]'
                          : isPearlTheme
                          ? 'bg-[#fffbeb] border-[#d97706]/55 text-[#92400e] hover:bg-[#fef3c7] font-semibold'
                          : 'bg-amber-500/10 border-amber-400/45 text-amber-300 hover:bg-amber-400/20 hover:border-amber-300 shadow-[0_0_12px_-5px_rgba(251,191,36,0.45)]'
                      }`
                    : `inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 py-1 border-b cursor-grab active:cursor-grabbing ${
                        currentTab === link.id
                          ? 'text-white border-emerald-400 font-semibold'
                          : 'border-transparent hover:text-zinc-200'
                      }`
                }
              >
                <GripVertical
                  className="w-2.5 h-2.5 opacity-0 group-hover/nav:opacity-60 transition-opacity shrink-0 -ml-1"
                  aria-hidden="true"
                />
                {link.id === 'screentime' && (
                  <MonitorSmartphone className="w-3 h-3 shrink-0" aria-hidden="true" />
                )}
                <span>{link.label}</span>
                {link.id === 'weekly_review' && hasUnseenWeeklyReview && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      isPearlTheme ? 'bg-[#be123c]' : 'bg-emerald-400'
                    }`}
                    title="New weekly review ready"
                    aria-label="New weekly review ready"
                  />
                )}
                {link.id === 'screentime' && (
                  <span
                    className={`text-[9px] font-mono uppercase tracking-wider px-1 py-0.5 rounded leading-none ${
                      isPearlTheme
                        ? 'bg-[#fde68a] text-[#78350f]'
                        : 'bg-amber-400/20 text-amber-200'
                    }`}
                  >
                    Soon
                  </span>
                )}
              </button>
            </Reorder.Item>
          ))}
        </Reorder.Group>

        {/* Zone 3: Version, Intro, Settings & Account */}
        <div className="flex items-center gap-2 shrink-0">
          {onOpenWhatsNew && (
            <button
              type="button"
              onClick={onOpenWhatsNew}
              className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 text-xs font-mono text-cyan-300 hover:text-cyan-200 bg-[var(--surface-card)] border border-zinc-800 hover:border-cyan-400/50 rounded-lg transition-colors cursor-pointer"
              title={`Version ${CURRENT_APP_VERSION}`}
            >
              <span>v{CURRENT_APP_VERSION}</span>
            </button>
          )}

          {onReplayIntro && (
            <button
              type="button"
              onClick={onReplayIntro}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono text-zinc-300 hover:text-white bg-[var(--surface-card)] border border-zinc-800 hover:border-emerald-500/50 rounded-lg transition-colors cursor-pointer"
              title="Play intro animation & guided tour"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden sm:inline">Intro</span>
            </button>
          )}

          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono text-zinc-300 hover:text-white bg-[var(--surface-card)] border border-zinc-800 hover:border-emerald-500/50 rounded-lg transition-colors cursor-pointer"
              title="Settings"
              aria-label="Settings"
            >
              <Settings className="w-3.5 h-3.5 text-emerald-400" />
            </button>
          )}

          {onOpenAccount && (
            <button
              type="button"
              data-account-trigger="true"
              onClick={onOpenAccount}
              aria-expanded={isAccountOpen}
              aria-haspopup="dialog"
              className={`group relative h-9 rounded-full pl-1 pr-2 py-1 flex items-center gap-1.5 border transition-all duration-200 cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                isPearlTheme
                  ? `bg-[#ffffff] ${isAccountOpen ? 'border-[#e11d48] ring-2 ring-[#e11d48]/20' : 'border-[#e6d3dc] hover:border-[#e11d48]/70'} shadow-xs hover:shadow-sm`
                  : `bg-[var(--surface-card)] ${isAccountOpen ? 'border-emerald-400 ring-2 ring-emerald-400/20' : 'border-emerald-500/35 hover:border-emerald-400/80'} shadow-[0_0_12px_rgba(16,185,129,0.12)] hover:shadow-[0_0_16px_rgba(52,211,153,0.28)]`
              }`}
              title={`${displayName} · Profile`}
              aria-label={`Profile menu (${displayName})`}
            >
              <span
                className={`w-7 h-7 rounded-full overflow-hidden flex items-center justify-center text-[10px] font-mono font-bold tracking-tight transition-transform duration-200 group-hover:scale-[1.03] shrink-0 ${
                  isPearlTheme
                    ? 'bg-gradient-to-br from-rose-500/15 to-pink-500/20 text-[#be123c] border border-[#f0e2e9]'
                    : 'bg-gradient-to-br from-emerald-500/25 via-emerald-500/10 to-teal-400/20 text-emerald-300 border border-emerald-400/40'
                }`}
              >
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={displayName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  getInitials(displayName)
                )}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 shrink-0 ${
                  isAccountOpen ? 'rotate-180' : ''
                } ${isPearlTheme ? 'text-[#8c546e]' : 'text-zinc-400 group-hover:text-zinc-200'}`}
                aria-hidden="true"
              />
            </button>
          )}
        </div>
      </div>

      {/* Compact Mobile & Tablet Tab Strip */}
      <nav className="flex lg:hidden items-center gap-4 px-4 py-2 border-t border-zinc-800/60 overflow-x-auto scrollbar-none text-[10px] font-sans uppercase tracking-[0.12em] font-medium text-zinc-400">
        {navLinks.map((link) => (
          <button
            key={link.id}
            type="button"
            onClick={() => onSelectTab(link.id)}
            className={
              link.id === 'screentime'
                ? `inline-flex items-center gap-1 whitespace-nowrap shrink-0 px-2 py-0.5 rounded-md border transition-colors cursor-pointer ${
                    currentTab === link.id
                      ? isPearlTheme
                        ? 'bg-[#fef3c7] border-[#d97706] text-[#78350f] font-semibold'
                        : 'bg-amber-400/20 border-amber-300 text-amber-200 font-semibold'
                      : isPearlTheme
                      ? 'bg-[#fffbeb] border-[#d97706]/55 text-[#92400e]'
                      : 'bg-amber-500/10 border-amber-400/45 text-amber-300'
                  }`
                : `whitespace-nowrap shrink-0 py-0.5 border-b transition-colors cursor-pointer ${
                    currentTab === link.id
                      ? 'text-white border-emerald-400 font-semibold'
                      : 'border-transparent hover:text-zinc-200'
                  }`
            }
          >
            <span className="inline-flex items-center gap-1">
              <span>{link.label}</span>
              {link.id === 'weekly_review' && hasUnseenWeeklyReview && (
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    isPearlTheme ? 'bg-[#be123c]' : 'bg-emerald-400'
                  }`}
                />
              )}
            </span>
            {link.id === 'screentime' && (
              <span className="text-[8px] font-mono uppercase opacity-90">· Soon</span>
            )}
          </button>
        ))}
      </nav>
    </header>
  );
};
