import {
  Archive,
  Award,
  Calendar,
  Camera,
  Check,
  ChevronRight,
  Code2,
  Database,
  Flame,
  Gamepad2,
  HardDrive,
  HelpCircle,
  Link2,
  LogIn,
  LogOut,
  Monitor,
  Palette,
  Pencil,
  Rocket,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocalProfile } from '../context/LocalProfileContext';
import { playDeskClick, playEarnedChime } from '../lib/audioAlert';
import {
  ACCOUNT_AVATAR_CHANGED_EVENT,
  formatJoinedSince,
  measureLocalSoftwareSize,
  processProfilePhotoFile,
  readAccountAvatar,
  writeAccountAvatar,
} from '../lib/softwareMetrics';
import { StudioThemeId } from '../types/tracker';
import { CURRENT_APP_VERSION } from './WhatsNewModal';

interface AccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  studioTheme: StudioThemeId;
  onOpenWhatsNew?: () => void;
  onOpenSettings?: () => void;
  onOpenTutorial?: () => void;
  deskEnabled?: boolean;
  isDeskLoggedIn?: boolean;
  onToggleDeskBoundary?: (action: 'start' | 'stop') => void;
}

const XP_PER_LEVEL = 300;

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'FP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export const AccountModal: React.FC<AccountModalProps> = ({
  isOpen,
  onClose,
  studioTheme,
  onOpenWhatsNew,
  onOpenSettings,
  onOpenTutorial,
  deskEnabled = true,
  isDeskLoggedIn = true,
  onToggleDeskBoundary,
}) => {
  const { profile, updateDisplayName } = useLocalProfile();
  const [avatarUrl, setAvatarUrl] = useState<string | null>(() => readAccountAvatar());
  const [isEditingName, setIsEditingName] = useState(false);
  const [draftName, setDraftName] = useState(profile.displayName || 'Focus Pilot');
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [softwareSize, setSoftwareSize] = useState<{ label: string; detail: string }>({
    label: '—',
    detail: 'Actual local browser storage used on this device',
  });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [anchorPos, setAnchorPos] = useState<{ top: number; right: number }>({
    top: 60,
    right: 16,
  });

  const isPearl = studioTheme === 'pearl';
  const isAmoled = studioTheme === 'amoled';
  const isCosmic = studioTheme === 'cosmic';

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

    let cancelled = false;
    void measureLocalSoftwareSize().then((res) => {
      if (!cancelled) setSoftwareSize(res);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, profile.displayName, avatarUrl]);

  useEffect(() => {
    if (!isOpen) return;

    const updatePos = () => {
      const trigger = document.querySelector('[data-account-trigger="true"]') as HTMLElement | null;
      if (trigger) {
        const rect = trigger.getBoundingClientRect();
        setAnchorPos({
          top: Math.round(rect.bottom + 8),
          right: Math.max(12, Math.round(window.innerWidth - rect.right)),
        });
      } else {
        setAnchorPos({ top: 60, right: 16 });
      }
    };

    updatePos();
    window.addEventListener('resize', updatePos);

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (popoverRef.current?.contains(target)) return;
      if (target.closest('[data-account-trigger="true"]')) return;
      onClose();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', updatePos);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  const joinedSinceLabel = useMemo(
    () => formatJoinedSince(profile.createdAt),
    [profile.createdAt]
  );

  if (!isOpen) return null;

  const level = Math.max(1, profile.level || 1);
  const totalXp = Math.max(0, profile.totalXp || 0);
  const xpIntoLevel = totalXp % XP_PER_LEVEL;
  const xpRemaining = XP_PER_LEVEL - xpIntoLevel;
  const xpPct = Math.min(100, Math.round((xpIntoLevel / XP_PER_LEVEL) * 100));
  const displayName = profile.displayName?.trim() || 'Focus Pilot';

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

  const rowHoverCls = isPearl
    ? 'hover:bg-[#fdf2f6]'
    : isAmoled
    ? 'hover:bg-white/[0.04]'
    : 'hover:bg-white/[0.04]';

  const accentTextCls = isPearl ? 'text-[#be123c]' : 'text-emerald-400';

  return (
    <div
      ref={popoverRef}
      role="dialog"
      aria-modal="false"
      aria-label={`${displayName} profile`}
      style={{ top: `${anchorPos.top}px`, right: `${anchorPos.right}px` }}
      className={`fixed z-[70] w-[calc(100vw-1.5rem)] sm:w-[404px] max-h-[calc(100vh-5rem)] overflow-y-auto border rounded-2xl backdrop-blur-xl animate-in fade-in slide-in-from-top-2 duration-150 ${panelCls}`}
    >
      {/* Top ambient wave & handle header */}
      <div className="relative overflow-hidden px-4 pt-3 pb-4">
        {/* Ambient radial wave glow behind profile */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -top-12 -right-8 w-64 h-44 rounded-full blur-2xl opacity-45 ${
            isPearl
              ? 'bg-gradient-to-br from-rose-300/40 via-pink-200/20 to-transparent'
              : isCosmic
              ? 'bg-gradient-to-br from-violet-500/30 via-cyan-500/15 to-transparent'
              : 'bg-gradient-to-br from-emerald-500/25 via-teal-500/10 to-transparent'
          }`}
        />

        {/* Top grabber bar & Close X */}
        <div className="relative flex items-center justify-center mb-3">
          <div
            className={`w-10 h-1 rounded-full ${
              isPearl ? 'bg-[#e6d3dc]' : 'bg-zinc-700/80'
            }`}
          />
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

        {/* Profile Identity Row */}
        <div className="relative flex items-center gap-4">
          {/* Circular Avatar with Active Ring + Status Dot */}
          <div className="relative shrink-0 group">
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                fileInputRef.current?.click();
              }}
              className={`relative w-20 h-20 rounded-full overflow-hidden border-2 flex items-center justify-center transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                isPearl
                  ? 'border-[#be123c] bg-[#fff1f2] text-[#be123c] shadow-[0_0_20px_rgba(190,18,60,0.18)]'
                  : 'border-emerald-400 bg-emerald-500/15 text-emerald-300 shadow-[0_0_22px_rgba(16,185,129,0.28)]'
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
                <span className="font-display text-2xl font-bold tracking-tight">
                  {getInitials(displayName)}
                </span>
              )}
              <span className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center gap-0.5 text-[10px] font-sans font-semibold text-white transition-opacity">
                <Camera className="w-4 h-4" />
                <span>{avatarUrl ? 'Change' : 'Add photo'}</span>
              </span>
            </button>

            {/* Bottom-right green presence dot */}
            <span
              aria-hidden="true"
              className={`absolute bottom-0.5 right-0.5 w-3.5 h-3.5 rounded-full border-2 ${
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
                className="opacity-0 group-hover:opacity-100 absolute -top-1 -right-1 p-1 rounded-full bg-zinc-900 border border-zinc-700 text-zinc-300 hover:text-red-400 hover:border-red-400/60 shadow-md cursor-pointer transition-opacity"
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

          {/* Name, Streak, Joined, Change Photo */}
          <div className="min-w-0 flex-1 space-y-1.5">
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
              <div className="flex items-center gap-2 min-w-0">
                <h2
                  className={`font-display text-xl font-bold tracking-tight truncate ${
                    isPearl ? 'text-[#2b1624]' : 'text-white'
                  }`}
                >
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

            <div className="space-y-1 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-amber-400">
                <Flame className="w-3.5 h-3.5 shrink-0" />
                <span>{profile.currentStreak || 0}d streak</span>
              </div>

              <div
                className={`flex items-center gap-1.5 ${
                  isPearl ? 'text-[#73485c]' : 'text-zinc-400'
                }`}
              >
                <Calendar className="w-3.5 h-3.5 shrink-0 opacity-80" />
                <span>Joined {joinedSinceLabel}</span>
              </div>

              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  fileInputRef.current?.click();
                }}
                className={`inline-flex items-center gap-1.5 italic font-medium transition-colors cursor-pointer ${
                  isPearl
                    ? 'text-[#be123c] hover:text-[#9f1239]'
                    : 'text-emerald-400 hover:text-emerald-300'
                }`}
              >
                <Camera className="w-3.5 h-3.5 shrink-0 not-italic" />
                <span>{avatarUrl ? 'Change profile photo' : 'Upload profile photo'}</span>
              </button>
            </div>

            {photoError && (
              <p className="text-[11px] font-sans text-red-400">{photoError}</p>
            )}
          </div>
        </div>
      </div>

      {/* Main Stacked Content Cards */}
      <div className="px-4 pb-4 space-y-3">
        {/* Level & XP Card */}
        <div className={`p-3.5 rounded-xl border space-y-2.5 ${sectionCardCls}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              {/* Hexagon/Shield-like Badge */}
              <div
                className={`relative w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${
                  isPearl
                    ? 'bg-[#fff1f2] border-[#fda4af] text-[#be123c]'
                    : 'bg-emerald-500/12 border-emerald-400/50 text-emerald-300 shadow-[0_0_16px_rgba(16,185,129,0.16)]'
                }`}
              >
                <Award className="w-5 h-5" />
              </div>
              <div>
                <div
                  className={`text-[11px] font-sans font-medium ${
                    isPearl ? 'text-[#73485c]' : 'text-zinc-400'
                  }`}
                >
                  Level
                </div>
                <div
                  className={`text-xl font-bold font-mono leading-tight tabular-nums ${
                    isPearl ? 'text-[#2b1624]' : 'text-white'
                  }`}
                >
                  {level}
                </div>
              </div>
            </div>

            <div className="text-right tabular-nums">
              <div className="flex items-baseline justify-end gap-1">
                <span className={`text-base font-bold font-mono ${accentTextCls}`}>
                  {totalXp.toLocaleString()}
                </span>
                <span
                  className={`text-[11px] font-semibold font-mono ${
                    isPearl ? 'text-[#73485c]' : 'text-zinc-400'
                  }`}
                >
                  XP
                </span>
              </div>
              <div
                className={`text-[11px] font-sans ${
                  isPearl ? 'text-[#8c546e]' : 'text-zinc-400'
                }`}
              >
                {xpRemaining} XP to Lv {level + 1}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div
              className={`h-2 w-full rounded-full overflow-hidden border ${
                isPearl
                  ? 'bg-[#f4e7ed] border-[#e6d3dc]'
                  : 'bg-zinc-900 border-zinc-800'
              }`}
            >
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  isPearl
                    ? 'bg-gradient-to-r from-[#be123c] to-[#fb7185]'
                    : isAmoled
                    ? 'bg-white'
                    : isCosmic
                    ? 'bg-gradient-to-r from-violet-400 via-cyan-400 to-emerald-400'
                    : 'bg-gradient-to-r from-emerald-500 to-teal-300'
                }`}
                style={{ width: `${Math.max(4, xpPct)}%` }}
              />
            </div>
            <div
              className={`flex items-center justify-between text-[11px] font-mono tabular-nums ${
                isPearl ? 'text-[#73485c]' : 'text-zinc-400'
              }`}
            >
              <span>
                {xpIntoLevel} / {XP_PER_LEVEL} XP
              </span>
              <span>{xpPct}%</span>
            </div>
          </div>
        </div>

        {/* Software Info Card */}
        <div className={`p-3.5 rounded-xl border space-y-2.5 ${sectionCardCls}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-sans font-semibold">
              <Monitor className={`w-4 h-4 shrink-0 ${accentTextCls}`} />
              <span className={isPearl ? 'text-[#2b1624]' : 'text-white'}>
                Software Info
              </span>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full border text-[11px] font-mono ${
                isPearl
                  ? 'bg-white border-[#e6d3dc] text-[#73485c]'
                  : 'bg-zinc-900/90 border-zinc-800 text-zinc-300'
              }`}
            >
              v{CURRENT_APP_VERSION}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className={`p-2.5 rounded-lg border flex items-center gap-2.5 ${innerTileCls}`}>
              <Code2 className={`w-4 h-4 shrink-0 ${accentTextCls}`} />
              <div className="min-w-0 flex-1">
                <span
                  className={`text-[10px] font-sans block truncate ${
                    isPearl ? 'text-[#8c546e]' : 'text-zinc-400'
                  }`}
                >
                  Software Version
                </span>
                <div className="mt-0.5 flex items-center justify-between gap-1">
                  <span
                    className={`font-mono font-semibold text-xs ${
                      isPearl ? 'text-[#2b1624]' : 'text-zinc-100'
                    }`}
                  >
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
              className={`p-2.5 rounded-lg border flex items-center gap-2.5 ${innerTileCls}`}
              title="Space this app uses in your browser: saved data and offline files. The app's code folder on disk is not included."
            >
              <Database className="w-4 h-4 shrink-0 text-cyan-400" />
              <div className="min-w-0 flex-1">
                <span
                  className={`text-[10px] font-sans block truncate ${
                    isPearl ? 'text-[#8c546e]' : 'text-zinc-400'
                  }`}
                >
                  Browser Storage Used
                </span>
                <span
                  className={`mt-0.5 font-mono font-semibold text-xs block tabular-nums ${
                    isPearl ? 'text-[#2b1624]' : 'text-zinc-100'
                  }`}
                >
                  {softwareSize.label}
                </span>
              </div>
            </div>

            <div className={`p-2.5 rounded-lg border flex items-center gap-2.5 ${innerTileCls}`}>
              <Calendar className={`w-4 h-4 shrink-0 ${accentTextCls}`} />
              <div className="min-w-0 flex-1">
                <span
                  className={`text-[10px] font-sans block truncate ${
                    isPearl ? 'text-[#8c546e]' : 'text-zinc-400'
                  }`}
                >
                  Joined Since
                </span>
                <span
                  className={`mt-0.5 font-sans font-semibold text-xs block truncate ${
                    isPearl ? 'text-[#2b1624]' : 'text-zinc-100'
                  }`}
                >
                  {joinedSinceLabel}
                </span>
              </div>
            </div>

            <div className={`p-2.5 rounded-lg border flex items-center gap-2.5 ${innerTileCls}`}>
              <HardDrive className={`w-4 h-4 shrink-0 ${accentTextCls}`} />
              <div className="min-w-0 flex-1">
                <span
                  className={`text-[10px] font-sans block truncate ${
                    isPearl ? 'text-[#8c546e]' : 'text-zinc-400'
                  }`}
                >
                  Data Storage
                </span>
                <span
                  className={`mt-0.5 font-sans font-semibold text-xs block truncate ${accentTextCls}`}
                >
                  On this device
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Coming Soon · Next Updates Card */}
        <div className={`p-3.5 rounded-xl border space-y-2.5 ${sectionCardCls}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-sans font-semibold">
              <Rocket className={`w-4 h-4 shrink-0 ${accentTextCls}`} />
              <span className={isPearl ? 'text-[#2b1624]' : 'text-white'}>
                Coming Soon &middot; Next Updates
              </span>
            </div>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-mono ${
                isPearl
                  ? 'bg-[#fff1f2] border-[#fda4af] text-[#be123c]'
                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              }`}
            >
              Planned
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className={`p-2.5 rounded-lg border flex items-start gap-2 ${innerTileCls}`}>
              <Gamepad2 className="w-3.5 h-3.5 text-purple-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div
                  className={`font-semibold text-[11px] leading-snug ${
                    isPearl ? 'text-[#2b1624]' : 'text-zinc-100'
                  }`}
                >
                  Custom Game Modes
                </div>
                <div
                  className={`text-[10px] leading-snug mt-0.5 ${
                    isPearl ? 'text-[#73485c]' : 'text-zinc-400'
                  }`}
                >
                  New study/break goal modes
                </div>
              </div>
            </div>

            <div className={`p-2.5 rounded-lg border flex items-start gap-2 ${innerTileCls}`}>
              <Link2 className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div
                  className={`font-semibold text-[11px] leading-snug ${
                    isPearl ? 'text-[#2b1624]' : 'text-zinc-100'
                  }`}
                >
                  AI API Integration
                </div>
                <div
                  className={`text-[10px] leading-snug mt-0.5 ${
                    isPearl ? 'text-[#73485c]' : 'text-zinc-400'
                  }`}
                >
                  Paste your API key in Settings soon
                </div>
              </div>
            </div>

            <div className={`p-2.5 rounded-lg border flex items-start gap-2 ${innerTileCls}`}>
              <Palette className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div
                  className={`font-semibold text-[11px] leading-snug ${
                    isPearl ? 'text-[#2b1624]' : 'text-zinc-100'
                  }`}
                >
                  New Themes
                </div>
                <div
                  className={`text-[10px] leading-snug mt-0.5 ${
                    isPearl ? 'text-[#73485c]' : 'text-zinc-400'
                  }`}
                >
                  Fresh layouts &amp; progress cards
                </div>
              </div>
            </div>

            <div className={`p-2.5 rounded-lg border flex items-start gap-2 ${innerTileCls}`}>
              <Archive className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div
                  className={`font-semibold text-[11px] leading-snug ${
                    isPearl ? 'text-[#2b1624]' : 'text-zinc-100'
                  }`}
                >
                  Lifetime Archives
                </div>
                <div
                  className={`text-[10px] leading-snug mt-0.5 ${
                    isPearl ? 'text-[#73485c]' : 'text-zinc-400'
                  }`}
                >
                  Enhanced portable backups
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Grouped Menu List Card: Settings & Help & Support */}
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
                  <Settings
                    className={`w-4 h-4 ${isPearl ? 'text-[#73485c]' : 'text-zinc-400'}`}
                  />
                  <span className={isPearl ? 'text-[#2b1624]' : 'text-zinc-100'}>
                    Settings
                  </span>
                </span>
                <ChevronRight
                  className={`w-4 h-4 ${isPearl ? 'text-[#8c546e]' : 'text-zinc-500'}`}
                />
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
                  <HelpCircle
                    className={`w-4 h-4 ${isPearl ? 'text-[#73485c]' : 'text-zinc-400'}`}
                  />
                  <span className={isPearl ? 'text-[#2b1624]' : 'text-zinc-100'}>
                    Help &amp; Support
                  </span>
                </span>
                <ChevronRight
                  className={`w-4 h-4 ${isPearl ? 'text-[#8c546e]' : 'text-zinc-500'}`}
                />
              </button>
            )}
          </div>
        )}

        {/* Bottom Primary Session / Close Button */}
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
