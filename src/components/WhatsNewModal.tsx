import { ShieldCheck, Sparkles, X } from 'lucide-react';
import React from 'react';
import { playDeskClick, playEarnedChime } from '../lib/audioAlert';

export const CURRENT_APP_VERSION = '2.13.2';
export const RELEASE_CODENAME = 'XP Piggybank & Sub-Habits';
export const SEEN_VERSION_STORAGE_KEY = 'ptt_seen_app_version_v1';

interface WhatsNewModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ReleaseNoteItem {
  id: string;
  primary: string;
  detail?: string;
}

const RELEASE_ITEMS: ReleaseNoteItem[] = [
  {
    id: 'xp',
    primary: 'All logged activities build Level XP & protect streaks.',
    detail: '600 XP = 1 level · App open: +1–2 XP/hr.',
  },
  {
    id: 'piggy',
    primary: "Today's XP grows in Piggybank and deposits next morning.",
    detail: 'Unused-day penalty: -60% · debt floor: -100 XP.',
  },
  {
    id: 'subhabits',
    primary: 'Add notes and split habits into equal steps for auto-100%.',
    detail: 'Convert existing habits anytime.',
  },
  {
    id: 'menus',
    primary: 'Progress, Analyze, Task Move, and Studio menus stay on-screen.',
  },
];

const GARLAND_LIGHTS = [
  { x: 26, y: 12, color: '#f87171' },
  { x: 68, y: 15, color: '#fbbf24' },
  { x: 114, y: 14, color: '#34d399' },
  { x: 162, y: 11, color: '#f87171' },
  { x: 210, y: 13, color: '#fbbf24' },
  { x: 256, y: 15, color: '#2dd4bf' },
  { x: 304, y: 12, color: '#f87171' },
  { x: 350, y: 10, color: '#fbbf24' },
  { x: 396, y: 13, color: '#34d399' },
  { x: 432, y: 15, color: '#f87171' },
];

export const WhatsNewModal: React.FC<WhatsNewModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  const isDecember = new Date().getMonth() === 11;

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
          <circle cx="12%" cy="18%" r="1.2" fill="#e2e8f0" />
          <circle cx="88%" cy="14%" r="1.5" fill="#fde68a" />
          <circle cx="92%" cy="46%" r="1.1" fill="#e2e8f0" />
          <circle cx="8%" cy="68%" r="1.3" fill="#a7f3d0" />
          <circle cx="82%" cy="82%" r="1.2" fill="#e2e8f0" />
          <circle cx="24%" cy="88%" r="1" fill="#fde68a" />
        </svg>
      )}

      <div
        className="w-full max-w-md max-h-[90vh] overflow-y-auto overflow-x-hidden bg-[#08120e] border border-emerald-500/25 rounded-2xl shadow-[0_24px_64px_rgba(0,0,0,0.88)] relative my-4"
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
              stroke="rgba(167, 243, 208, 0.25)"
              strokeWidth="1.25"
            />
            {GARLAND_LIGHTS.map((bulb, i) => (
              <g key={i}>
                <circle cx={bulb.x} cy={bulb.y} r="5.5" fill={bulb.color} opacity="0.18" />
                <circle cx={bulb.x} cy={bulb.y} r="2.3" fill={bulb.color} opacity="0.92" />
              </g>
            ))}
          </svg>
        )}

        <div className={`px-6 pb-5 ${isDecember ? 'pt-1' : 'pt-6'} space-y-4`}>
          {/* Close + Festive Star Accent */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-mono font-semibold text-emerald-400">
              {isDecember ? (
                <svg width="16" height="14" viewBox="0 0 16 14" aria-hidden="true" className="shrink-0">
                  <path
                    d="M2 12 L10 3"
                    stroke="#34d399"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                  <circle cx="11.5" cy="2.5" r="1.4" fill="#fbbf24" />
                  <circle cx="13" cy="6.5" r="1.2" fill="#f87171" />
                </svg>
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              )}
              <span>v{CURRENT_APP_VERSION}</span>
            </div>

            <div className="flex items-center gap-1.5">
              {isDecember && (
                <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" className="text-amber-300 opacity-90">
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
                className="p-1.5 text-zinc-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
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
              className="font-display text-2xl font-bold tracking-tight text-white text-balance"
            >
              {RELEASE_CODENAME}
            </h2>
            <p className="text-xs font-sans text-zinc-400">
              Logs, XP, tasks &amp; habits stay intact.
            </p>
          </div>

          {/* Short, Precise Highlights Card */}
          <ul className="rounded-xl bg-[#040a07]/90 border border-emerald-500/20 px-4 py-3.5 space-y-3">
            {RELEASE_ITEMS.map((item) => (
              <li key={item.id} className="flex items-start gap-2.5 text-xs font-sans leading-relaxed">
                <span
                  aria-hidden="true"
                  className="mt-[7px] w-1.5 h-1.5 rounded-[1px] bg-emerald-400 shrink-0"
                />
                <div className="space-y-0.5 min-w-0">
                  <p className="text-zinc-100 font-medium">{item.primary}</p>
                  {item.detail && (
                    <p className="text-[11px] font-mono tabular-nums text-zinc-400">
                      {item.detail}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>

          {/* Footer */}
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-emerald-500/15">
            <span className="text-xs font-sans text-zinc-400 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Local data safe</span>
            </span>
            <button
              type="button"
              onClick={() => {
                playEarnedChime();
                onClose();
              }}
              className="interactive-press flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-zinc-950 bg-emerald-400 hover:bg-emerald-300 rounded-xl transition-colors cursor-pointer shrink-0 whitespace-nowrap shadow-[0_6px_20px_rgba(52,211,153,0.22)]"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Continue</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
