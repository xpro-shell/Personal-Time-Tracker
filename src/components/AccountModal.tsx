import {
  Award,
  Bot,
  Camera,
  Check,
  DatabaseBackup,
  Edit2,
  Flame,
  Gamepad2,
  HardDrive,
  Palette,
  Rocket,
  Sparkles,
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
}

const XP_PER_LEVEL = 300;

function getRankTitle(level: number): string {
  if (level >= 15) return 'Grandmaster';
  if (level >= 10) return 'Time Architect';
  if (level >= 6) return 'Deep Specialist';
  if (level >= 3) return 'Momentum Builder';
  return 'Focus Starter';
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

export const AccountModal: React.FC<AccountModalProps> = ({
  isOpen,
  onClose,
  studioTheme,
  onOpenWhatsNew,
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

  const joinedSinceLabel = useMemo(
    () => formatJoinedSince(profile.createdAt),
    [profile.createdAt]
  );

  const popoverRef = useRef<HTMLDivElement>(null);
  const [anchorPos, setAnchorPos] = useState<{ top: number; right: number }>({
    top: 60,
    right: 16,
  });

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

  if (!isOpen) return null;

  const level = Math.max(1, profile.level || 1);
  const totalXp = Math.max(0, profile.totalXp || 0);
  const xpIntoLevel = totalXp % XP_PER_LEVEL;
  const xpRemaining = XP_PER_LEVEL - xpIntoLevel;
  const xpPct = Math.min(100, Math.round((xpIntoLevel / XP_PER_LEVEL) * 100));
  const rankTitle = getRankTitle(level);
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
    ? 'bg-[#ffffff] border-[#e6d3dc] text-[#2b1624]'
    : isAmoled
    ? 'bg-black border-white/25 text-white'
    : isCosmic
    ? 'bg-[#070a18] border-violet-400/35 text-zinc-100'
    : 'bg-[var(--surface-panel)] border-zinc-800 text-zinc-100';

  const subCardCls = isPearl
    ? 'bg-[#fbf7f9] border-[#e6d3dc]'
    : isAmoled
    ? 'bg-black border-white/20'
    : isCosmic
    ? 'bg-[#0b1024]/85 border-indigo-400/20'
    : 'bg-zinc-950/75 border-zinc-800/90';

  return (
    <div
      ref={popoverRef}
      role="dialog"
      aria-modal="false"
      aria-labelledby="account-modal-title"
      style={{ top: `${anchorPos.top}px`, right: `${anchorPos.right}px` }}
      className={`fixed z-[70] w-[calc(100vw-1.5rem)] sm:w-[376px] max-h-[calc(100vh-5.25rem)] overflow-y-auto border rounded-2xl p-4 sm:p-5 shadow-2xl space-y-4 animate-in fade-in slide-in-from-top-2 duration-150 ${panelCls}`}
    >
      <button
        type="button"
        onClick={() => {
          playDeskClick();
          onClose();
        }}
        className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800/70 absolute top-3.5 right-3.5 cursor-pointer transition-colors"
        aria-label="Close Account"
      >
        <X className="w-4 h-4" />
      </button>

      {/* Popover Header */}
      <div className="pr-8">
        <span className="label-scandi text-emerald-400 block">Profile &amp; Account</span>
        <h2
          id="account-modal-title"
          className="font-display text-lg font-bold tracking-tight text-white mt-0.5"
        >
          Your Local Account
        </h2>
      </div>

      {/* Premium Profile & Avatar Card */}
      <div
        className={`p-3.5 sm:p-4 rounded-2xl border space-y-3.5 ${
          isPearl
            ? 'bg-gradient-to-br from-[#fff5f7] via-[#ffffff] to-[#fdf2f6] border-[#f0cbd8]'
            : isAmoled
            ? 'bg-black border-white/25'
            : isCosmic
            ? 'bg-gradient-to-br from-[#0e1330] via-[#090d20] to-[#130d29] border-violet-400/35'
            : 'bg-gradient-to-br from-emerald-950/35 via-zinc-950/95 to-zinc-900/90 border-emerald-500/30'
        }`}
      >
        <div className="flex items-center gap-3.5">
            {/* YouTube-style Circular Avatar */}
            <div className="relative self-start shrink-0 group">
              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  fileInputRef.current?.click();
                }}
                className={`relative w-20 h-20 rounded-full overflow-hidden border-2 flex items-center justify-center transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                  isPearl
                    ? 'border-[#be123c]/40 bg-[#fff1f2] text-[#be123c]'
                    : isAmoled
                    ? 'border-white/50 bg-zinc-950 text-white'
                    : 'border-emerald-400/55 bg-emerald-500/15 text-emerald-300'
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

              {avatarUrl && (
                <button
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    writeAccountAvatar(null);
                    setAvatarUrl(null);
                  }}
                  className="absolute -bottom-1 -right-1 p-1.5 rounded-full bg-zinc-900 border border-zinc-700 text-zinc-300 hover:text-red-400 hover:border-red-400/60 shadow-md cursor-pointer transition-colors"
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

            {/* Name & Profile Meta */}
            <div className="min-w-0 flex-1 space-y-2">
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
                    className="flex-1 min-w-0 px-3 py-1.5 text-sm font-sans bg-zinc-950 border border-emerald-400 rounded-lg text-zinc-100 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSaveName}
                    className="p-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-zinc-950 cursor-pointer shrink-0"
                    title="Save name"
                    aria-label="Save name"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 min-w-0">
                  <h3 className="font-display text-lg font-bold text-white truncate">
                    {displayName}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      setDraftName(displayName);
                      setIsEditingName(true);
                    }}
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-emerald-300 hover:bg-zinc-900/80 transition-colors cursor-pointer shrink-0"
                    title="Rename profile"
                    aria-label="Rename profile"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-zinc-400">
                <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                  <Flame className="w-3.5 h-3.5" />
                  <span>{profile.currentStreak || 0}d streak</span>
                </span>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span>Joined {joinedSinceLabel}</span>
              </div>

              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  fileInputRef.current?.click();
                }}
                className="text-[11px] font-sans text-emerald-400 hover:text-emerald-300 cursor-pointer"
              >
                {avatarUrl ? 'Change profile photo' : 'Upload profile photo'}
              </button>

              {photoError && (
                <p className="text-[11px] font-sans text-red-400">{photoError}</p>
              )}
            </div>
          </div>

          {/* Premium Level & XP Card */}
          <div
            className={`p-3.5 rounded-xl border space-y-2.5 ${
              isPearl
                ? 'bg-[#ffffff] border-[#f0e2e9]'
                : isAmoled
                ? 'bg-black border-white/25'
                : 'bg-zinc-950/85 border-zinc-800/90'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div
                  className={`p-1.5 rounded-lg border ${
                    isPearl
                      ? 'bg-[#fff1f2] border-[#fda4af] text-[#be123c]'
                      : 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                  }`}
                >
                  <Award className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-mono font-bold text-white tabular-nums">
                      Level {level}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold border ${
                        isPearl
                          ? 'bg-[#fff1f2] border-[#fda4af] text-[#be123c]'
                          : isAmoled
                          ? 'bg-white text-black border-white'
                          : 'bg-emerald-400/15 border-emerald-400/40 text-emerald-300'
                      }`}
                    >
                      {rankTitle}
                    </span>
                  </div>
                </div>
              </div>

              <div className="text-right font-mono tabular-nums">
                <div className="text-sm font-bold text-emerald-400">
                  {totalXp.toLocaleString()} XP
                </div>
                <div className="text-[10px] text-zinc-500">
                  {xpRemaining} XP to Lv {level + 1}
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <div className="h-2 w-full rounded-full bg-zinc-900 border border-zinc-800 overflow-hidden">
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
              <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500 tabular-nums">
                <span>{xpIntoLevel} / {XP_PER_LEVEL} XP</span>
                <span>{xpPct}%</span>
              </div>
            </div>
          </div>
        </div>

        {/* Software & Profile Details */}
        <div className={`p-4 rounded-xl border space-y-3 ${subCardCls}`}>
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-zinc-400 font-semibold">
            <HardDrive className="w-3.5 h-3.5 text-emerald-400" />
            <span>Software Info</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-2.5 rounded-lg bg-zinc-900/60 border border-zinc-800/80">
              <span className="text-[10px] font-mono text-zinc-500 block">Software Version</span>
              <div className="mt-0.5 flex items-center justify-between gap-1">
                <span className="font-mono font-semibold text-zinc-100">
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
                    className="text-[10px] font-mono text-cyan-300 hover:text-cyan-200 cursor-pointer"
                  >
                    Notes
                  </button>
                )}
              </div>
            </div>

            <div
              className="p-2.5 rounded-lg bg-zinc-900/60 border border-zinc-800/80"
              title="Space this app uses in your browser: saved data and offline files. The app's code folder on disk is not included."
            >
              <span className="text-[10px] font-mono text-zinc-500 block">Browser storage used</span>
              <span className="mt-0.5 font-mono font-semibold text-zinc-100 block tabular-nums">
                {softwareSize.label}
              </span>
            </div>

            <div className="p-2.5 rounded-lg bg-zinc-900/60 border border-zinc-800/80">
              <span className="text-[10px] font-mono text-zinc-500 block">Joined Since</span>
              <span className="mt-0.5 font-mono font-semibold text-zinc-100 block">
                {joinedSinceLabel}
              </span>
            </div>

            <div className="p-2.5 rounded-lg bg-zinc-900/60 border border-zinc-800/80">
              <span className="text-[10px] font-mono text-zinc-500 block">Data Storage</span>
              <span className="mt-0.5 font-sans font-semibold text-emerald-400 block">
                On this device
              </span>
            </div>
          </div>
        </div>

        {/* Coming Soon · Next Updates */}
        <div className={`p-4 rounded-xl border space-y-2.5 ${subCardCls}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-zinc-300 font-semibold">
              <Rocket className="w-3.5 h-3.5 text-cyan-400" />
              <span>Coming Soon · Next Updates</span>
            </div>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-900 border border-zinc-800 text-[10px] font-mono text-zinc-400">
              <Sparkles className="w-2.5 h-2.5 text-cyan-400" />
              <span>Planned</span>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <div className="p-2.5 rounded-lg bg-zinc-900/50 border border-zinc-800/70 flex items-start gap-2">
              <Gamepad2 className="w-3.5 h-3.5 text-purple-300 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-zinc-200 text-[11px]">Custom Game Modes</div>
                <div className="text-[10px] text-zinc-400">New study/break goal modes</div>
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-zinc-900/50 border border-zinc-800/70 flex items-start gap-2">
              <Bot className="w-3.5 h-3.5 text-cyan-300 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-zinc-200 text-[11px]">AI API Integration</div>
                <div className="text-[10px] text-zinc-400">Paste your API key in Settings soon</div>
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-zinc-900/50 border border-zinc-800/70 flex items-start gap-2">
              <Palette className="w-3.5 h-3.5 text-emerald-300 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-zinc-200 text-[11px]">New Themes</div>
                <div className="text-[10px] text-zinc-400">Fresh layouts &amp; progress cards</div>
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-zinc-900/50 border border-zinc-800/70 flex items-start gap-2">
              <DatabaseBackup className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-zinc-200 text-[11px]">Lifetime Archives</div>
                <div className="text-[10px] text-zinc-400">Enhanced portable backups</div>
              </div>
            </div>
          </div>
        </div>
    </div>
  );
};
