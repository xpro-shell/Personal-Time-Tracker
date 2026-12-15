import { ShieldCheck, Sparkles, X } from 'lucide-react';
import React from 'react';
import { playDeskClick, playEarnedChime } from '../lib/audioAlert';
import { hasReleaseTutorial } from '../lib/releaseTutorials';
import { StudioThemeId } from '../types/tracker';

export const CURRENT_APP_VERSION = '2.17.1';
export const RELEASE_CODENAME = 'Focus Polish, Weekly XP Level & Persistent Alerts';
export const SEEN_VERSION_STORAGE_KEY = 'ptt_seen_app_version_v1';

interface WhatsNewModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLaunchUpdateGuide?: () => void;
  studioTheme?: StudioThemeId;
}

interface ReleaseNoteItem {
  id: string;
  primary: string;
  detail?: string;
}

const RELEASE_ITEMS: ReleaseNoteItem[] = [
  {
    id: 'partial-focus-and-clean-study',
    primary: 'Partial Focus Resume & Streamlined Study Card',
    detail:
      'Stop & Save shows partial Pomodoro progress and resumes exact remaining time across focus games; redundant Study break button removed.',
  },
  {
    id: 'weekly-xp-level-and-progress',
    primary: 'Redesigned Weekly XP Level Card & Weekly Progress Default',
    detail:
      'Profile Level now displays Mon-Sun Weekly XP bars with accurate 600-XP math, and Progress opens in Weekly (7d) format by default.',
  },
  {
    id: 'persistent-alerts-today-alarms',
    primary: 'Persistent Desktop Alerts & Today-Only Auto-Clearing Alarms',
    detail:
      'Desktop notifications default permanently on across restarts, while lightweight clock alarms run for today only and delete right after ringing.',
  },
  {
    id: 'kaira-update-guide',
    primary: 'Kaira Minimal Typewriter Update Guide',
    detail:
      'After an update, Kaira highlights only the newly changed features in a minimal typewriter prompt without replaying the full tour.',
  },
];

const GARLAND_LIGHTS = [
  { x: 26, y: 12, color: '#e11d48' },
  { x: 68, y: 15, color: '#d97706' },
  { x: 114, y: 14, color: '#059669' },
  { x: 162, y: 11, color: '#e11d48' },
  { x: 210, y: 13, color: '#d97706' },
  { x: 256, y: 15, color: '#0284c7' },
  { x: 304, y: 12, color: '#e11d48' },
  { x: 350, y: 10, color: '#d97706' },
  { x: 396, y: 13, color: '#059669' },
  { x: 432, y: 15, color: '#e11d48' },
];

export const WhatsNewModal: React.FC<WhatsNewModalProps> = ({
  isOpen,
  onClose,
  onLaunchUpdateGuide,
  studioTheme = 'pearl',
}) => {
  if (!isOpen) return null;

  const isDecember = new Date().getMonth() === 11;
  const isPearl = studioTheme === 'pearl';
  const canOpenUpdateGuide =
    Boolean(onLaunchUpdateGuide) && hasReleaseTutorial(CURRENT_APP_VERSION);

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="whats-new-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Subtle December Winter Starlight Backdrop */}
      {isDecember && (
        <svg
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 w-full h-full opacity-40"
          preserveAspectRatio="none"
        >
          <circle cx="12%" cy="18%" r="1.2" fill={isPearl ? '#be123c' : '#e2e8f0'} />
          <circle cx="88%" cy="14%" r="1.5" fill={isPearl ? '#d97706' : '#fde68a'} />
          <circle cx="92%" cy="46%" r="1.1" fill={isPearl ? '#be123c' : '#e2e8f0'} />
          <circle cx="8%" cy="68%" r="1.3" fill={isPearl ? '#059669' : '#a7f3d0'} />
          <circle cx="82%" cy="82%" r="1.2" fill={isPearl ? '#be123c' : '#e2e8f0'} />
          <circle cx="24%" cy="88%" r="1" fill={isPearl ? '#d97706' : '#fde68a'} />
        </svg>
      )}

      <div
        data-preserve-dark={isPearl ? undefined : 'true'}
        className={`w-full max-w-md max-h-[90vh] overflow-y-auto overflow-x-hidden rounded-2xl relative my-4 border ${
          isPearl
            ? 'bg-[#ffffff] border-[#d5b4c4] text-[#1f0e19] shadow-[0_24px_60px_rgba(136,19,55,0.22)]'
            : 'bg-[#08120e] border-emerald-500/30 text-zinc-100 shadow-[0_24px_64px_rgba(0,0,0,0.88)]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Subtle Festive December Garland String */}
        {isDecember && (
          <svg
            viewBox="0 0 448 24"
            aria-hidden="true"
            className="w-full h-6 block pointer-events-none select-none"
            preserveAspectRatio="none"
          >
            <path
              d="M -4 8 Q 74 20 156 11 T 308 12 T 452 14"
              fill="none"
              stroke={isPearl ? 'rgba(159, 18, 57, 0.25)' : 'rgba(167, 243, 208, 0.28)'}
              strokeWidth="1.25"
            />
            {GARLAND_LIGHTS.map((bulb, i) => (
              <g key={i}>
                <circle cx={bulb.x} cy={bulb.y} r="5.5" fill={bulb.color} opacity="0.2" />
                <circle cx={bulb.x} cy={bulb.y} r="2.3" fill={bulb.color} opacity="0.95" />
              </g>
            ))}
          </svg>
        )}

        <div className={`px-6 pb-5 ${isDecember ? 'pt-1' : 'pt-6'} space-y-4`}>
          {/* Close + Version Row */}
          <div className="flex items-center justify-between gap-3">
            <div
              className={`flex items-center gap-2 text-xs font-mono font-semibold ${
                isPearl ? 'text-[#065f46]' : 'text-emerald-400'
              }`}
            >
              {isDecember ? (
                <svg width="16" height="14" viewBox="0 0 16 14" aria-hidden="true" className="shrink-0">
                  <path
                    d="M2 12 L10 3"
                    stroke={isPearl ? '#065f46' : '#34d399'}
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                  <circle cx="11.5" cy="2.5" r="1.4" fill="#d97706" />
                  <circle cx="13" cy="6.5" r="1.2" fill="#e11d48" />
                </svg>
              ) : (
                <Sparkles
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isPearl ? 'text-[#065f46]' : 'text-emerald-400'
                  }`}
                />
              )}
              <span>v{CURRENT_APP_VERSION}</span>
            </div>

            <div className="flex items-center gap-1.5">
              {isDecember && (
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  className={isPearl ? 'text-[#d97706]' : 'text-amber-300 opacity-90'}
                >
                  <path
                    d="M12 2 L14.4 9.6 L22 12 L14.4 14.4 L12 22 L9.6 14.4 L2 12 L9.6 9.6 Z"
                    fill="currentColor"
                  />
                </svg>
              )}
              <button
                type="button"
                onClick={() => {
                  playDeskClick();
                  onClose();
                }}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  isPearl
                    ? 'text-[#523346] hover:text-[#1f0e19] hover:bg-[#f3e6ed]'
                    : 'text-zinc-400 hover:text-white hover:bg-white/10'
                }`}
                aria-label="Close release notes"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Title & Subtitle */}
          <div className="space-y-1">
            <h2
              id="whats-new-title"
              className={`font-display text-2xl font-bold tracking-tight text-balance ${
                isPearl ? 'text-[#9f1239]' : 'text-white'
              }`}
            >
              {RELEASE_CODENAME}
            </h2>
            <p className={`text-xs font-sans ${isPearl ? 'text-[#523346]' : 'text-zinc-300'}`}>
              Logs, XP, tasks &amp; habits stay intact.
            </p>
          </div>

          {/* Highlights Tray */}
          <ul
            className={`rounded-xl border px-4 py-3.5 space-y-2.5 ${
              isPearl
                ? 'bg-[#f3e6ed] border-[#d2b1c1]'
                : 'bg-[#040a07]/90 border-emerald-500/25'
            }`}
          >
            {RELEASE_ITEMS.map((item) => (
              <li key={item.id} className="flex items-start gap-2.5 text-xs font-sans leading-relaxed">
                <span
                  aria-hidden="true"
                  className={`mt-[7px] w-1.5 h-1.5 rounded-[1px] shrink-0 ${
                    isPearl ? 'bg-[#065f46]' : 'bg-emerald-400'
                  }`}
                />
                <div className="space-y-0.5 min-w-0">
                  <p className={`font-semibold ${isPearl ? 'text-[#1f0e19]' : 'text-zinc-100'}`}>
                    {item.primary}
                  </p>
                  {item.detail && (
                    <p
                      className={`text-[11px] font-mono tabular-nums ${
                        isPearl ? 'text-[#523346]' : 'text-zinc-300'
                      }`}
                    >
                      {item.detail}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>

          {/* Footer */}
          <div
            className={`flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t ${
              isPearl ? 'border-[#e2c8d5]' : 'border-emerald-500/20'
            }`}
          >
            <span
              className={`text-xs font-sans flex items-center gap-2 font-medium ${
                isPearl ? 'text-[#523346]' : 'text-zinc-300'
              }`}
            >
              <ShieldCheck
                className={`w-4 h-4 shrink-0 ${isPearl ? 'text-[#065f46]' : 'text-emerald-400'}`}
              />
              <span>Local data safe</span>
            </span>
            <div className="flex items-center gap-2 shrink-0 ml-auto">
              {canOpenUpdateGuide && (
                <button
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    onLaunchUpdateGuide?.();
                  }}
                  title={`Open Kaira guide for v${CURRENT_APP_VERSION} changes only`}
                  aria-label={`Open Kaira guide for v${CURRENT_APP_VERSION} updates`}
                  className={`interactive-press flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                    isPearl
                      ? 'border-[#d2b1c1] bg-[#fdf6f9] hover:bg-[#f3e6ed] text-[#9f1239]'
                      : 'border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span>Kaira Guide</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  playEarnedChime();
                  onClose();
                }}
                className={`interactive-press flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                  isPearl
                    ? 'bg-[#065f46] hover:bg-[#047857] text-white shadow-sm'
                    : 'bg-emerald-400 hover:bg-emerald-300 text-zinc-950 shadow-[0_6px_20px_rgba(52,211,153,0.22)]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Continue</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
