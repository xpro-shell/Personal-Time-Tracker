import { Check, Clock, Edit2, GripVertical, HardDrive, Settings, Sparkles } from 'lucide-react';
import { Reorder } from 'motion/react';
import React, { useMemo, useRef, useState } from 'react';
import { useLocalProfile } from '../context/LocalProfileContext';
import { AppTabId, DEFAULT_TAB_ORDER } from '../hooks/useLayoutPrefs';
import { PWAInstallButton } from './PWAInstallButton';
import { TimeCoreLogo } from './TimeCoreLogo';
import { CURRENT_APP_VERSION } from './WhatsNewModal';

interface TopBarProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  tabOrder?: AppTabId[];
  onReorderTabs?: (visibleOrder: AppTabId[]) => void;
  vaultCount?: number;
  achievementsCount?: number;
  showAchievementsTab?: boolean;
  showTasksTab?: boolean;
  onOpenSettings?: () => void;
  onOpenResetInfo?: () => void;
  onReplayIntro?: () => void;
  onOpenWhatsNew?: () => void;
  isPearlTheme?: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  currentTab,
  onSelectTab,
  tabOrder = DEFAULT_TAB_ORDER,
  onReorderTabs,
  vaultCount = 0,
  achievementsCount = 0,
  showAchievementsTab = true,
  showTasksTab = true,
  onOpenSettings,
  onOpenResetInfo,
  onReplayIntro,
  onOpenWhatsNew,
  isPearlTheme = false,
}) => {
  const { profile, updateDisplayName } = useLocalProfile();
  const [isEditingName, setIsEditingName] = useState(false);
  const [draftName, setDraftName] = useState(profile.displayName || 'Focus Pilot');
  const lastTabDragEndedAtRef = useRef(0);

  const navLinks = useMemo(() => {
    const labelMap: Record<AppTabId, string> = {
      desk: 'Homepage',
      timeline: 'Progress & Graphs',
      timetable: 'Timetable & Focus',
      tasks: 'Tasks',
      achievements: `Achievements${achievementsCount > 0 ? ` (${achievementsCount})` : ''}`,
      vault: `Vault of Lost Time${vaultCount > 0 ? ` (${vaultCount})` : ''}`,
    };
    return tabOrder
      .filter((id) => {
        if (id === 'achievements') return showAchievementsTab;
        if (id === 'tasks') return showTasksTab;
        return true;
      })
      .map((id) => ({ id, label: labelMap[id] }));
  }, [tabOrder, showAchievementsTab, showTasksTab, achievementsCount, vaultCount]);

  const visibleTabIds = useMemo(() => navLinks.map((l) => l.id), [navLinks]);

  const handleSaveName = () => {
    if (draftName.trim()) {
      updateDisplayName(draftName.trim());
    }
    setIsEditingName(false);
  };

  return (
    <header className="cosmic-topbar sticky top-0 z-40 bg-[var(--surface-topbar)] backdrop-blur-md border-b border-zinc-800/80 transition-colors duration-500">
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
            title="BANKgame · Personal Time Tracker · Click to replay intro"
          >
            Personal Time Tracker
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
                title="Click to open · Drag left or right to reorder"
                className={`inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 py-1 border-b cursor-grab active:cursor-grabbing ${
                  currentTab === link.id
                    ? 'text-white border-emerald-400 font-semibold'
                    : 'border-transparent hover:text-zinc-200'
                }`}
              >
                <GripVertical
                  className="w-2.5 h-2.5 opacity-0 group-hover/nav:opacity-60 transition-opacity shrink-0 -ml-1"
                  aria-hidden="true"
                />
                <span>{link.label}</span>
              </button>
            </Reorder.Item>
          ))}
        </Reorder.Group>

        {/* Zone 3: Offline Local Pilot Profile + Reset + Install */}
        <div className="flex items-center gap-2 shrink-0">
          {onOpenResetInfo && (
            <button
              type="button"
              onClick={onOpenResetInfo}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono text-zinc-300 hover:text-white bg-[var(--surface-card)] border border-zinc-800 hover:border-emerald-500/50 rounded-lg transition-colors cursor-pointer"
              title="When does tracker reset? Midnight 00:00 & Day Logout info"
            >
              <Clock className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden sm:inline">Reset:</span>
              <span className="text-emerald-400 font-semibold">00:00</span>
            </button>
          )}

          {onOpenWhatsNew && (
            <button
              type="button"
              onClick={onOpenWhatsNew}
              className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 text-xs font-mono text-cyan-300 hover:text-cyan-200 bg-[var(--surface-card)] border border-zinc-800 hover:border-cyan-400/50 rounded-lg transition-colors cursor-pointer"
              title={`See what changed in v${CURRENT_APP_VERSION}`}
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

          <PWAInstallButton />

          {/* Local Offline Profile Summary */}
          <div className="flex items-center gap-2 pl-2 border-l border-zinc-800/80 text-xs font-mono tabular-nums text-zinc-400">
            <span title="Offline Local Vault" className="hidden sm:inline-flex items-center shrink-0">
              <HardDrive className="w-3.5 h-3.5 text-emerald-400" />
            </span>
            {isEditingName ? (
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveName();
                    if (e.key === 'Escape') setIsEditingName(false);
                  }}
                  autoFocus
                  maxLength={24}
                  className="w-24 px-1.5 py-0.5 text-xs bg-zinc-950 border border-emerald-400 rounded text-zinc-100 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleSaveName}
                  className="p-0.5 text-emerald-400 hover:text-emerald-300 cursor-pointer"
                  title="Save name"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setDraftName(profile.displayName);
                  setIsEditingName(true);
                }}
                className="hidden sm:flex items-center gap-1 text-zinc-200 hover:text-emerald-300 font-medium cursor-pointer"
                title="Click to rename local profile"
              >
                <span>{profile.displayName}</span>
                <Edit2 className="w-3 h-3 text-zinc-500" />
              </button>
            )}
            <span aria-hidden="true" className="hidden sm:inline text-zinc-700">·</span>
            <span className="text-emerald-400 font-semibold">Lv {profile.level}</span>
            <span aria-hidden="true" className="hidden md:inline text-zinc-700">·</span>
            <span className="hidden md:inline text-zinc-300">{profile.totalXp} XP</span>
          </div>
        </div>
      </div>

      {/* Compact Mobile & Tablet Tab Strip */}
      <nav className="flex lg:hidden items-center gap-4 px-4 py-2 border-t border-zinc-800/60 overflow-x-auto scrollbar-none text-[10px] font-sans uppercase tracking-[0.12em] font-medium text-zinc-400">
        {navLinks.map((link) => (
          <button
            key={link.id}
            type="button"
            onClick={() => onSelectTab(link.id)}
            className={`whitespace-nowrap shrink-0 py-0.5 border-b transition-colors cursor-pointer ${
              currentTab === link.id
                ? 'text-white border-emerald-400 font-semibold'
                : 'border-transparent hover:text-zinc-200'
            }`}
          >
            {link.label}
          </button>
        ))}
      </nav>
    </header>
  );
};
