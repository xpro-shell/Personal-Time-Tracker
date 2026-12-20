import { CheckCircle2, Gift, ShieldCheck, Sparkles, Star, TreePine, X } from 'lucide-react';
import React from 'react';
import { playDeskClick, playEarnedChime } from '../lib/audioAlert';
import { hasReleaseTutorial } from '../lib/releaseTutorials';
import { StudioThemeId } from '../types/tracker';

export const CURRENT_APP_VERSION = '2.17.2';
export const RELEASE_CODENAME = 'XP Math, Streaks & Kaira Polish';
export const SEEN_VERSION_STORAGE_KEY = 'ptt_seen_app_version_v1';

interface WhatsNewModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLaunchUpdateGuide?: () => void;
  studioTheme?: StudioThemeId;
}

type ReleaseNoteIcon = 'gift' | 'star' | 'check' | 'tree';

interface ReleaseNoteItem {
  id: string;
  icon: ReleaseNoteIcon;
  primary: string;
  detail: string;
}

const RELEASE_ITEMS: ReleaseNoteItem[] = [
  {
    id: 'xp-rules-and-info',
    icon: 'gift',
    primary: 'Rebalanced XP & Piggybank Info',
    detail: 'New hourly XP rates, habit toggle & breakdown.',
  },
  {
    id: 'streaks-and-master-badge',
    icon: 'star',
    primary: 'Streaks & 50-Day Master',
    detail: 'Auto streak increments, Crown & Gold Master badges.',
  },
  {
    id: 'tasks-sleep-and-graphs',
    icon: 'check',
    primary: 'Tasks & Progress Arrows',
    detail: "Completion dates, sleep '+' button, graph navigation.",
  },
  {
    id: 'kaira-and-vault-cleanup',
    icon: 'tree',
    primary: 'Kaira Setup & Bank-Only Vault',
    detail: 'Assistant renamed, first-run setup, 6h Bank mode.',
  },
];

function ReleaseItemIcon({ icon }: { icon: ReleaseNoteIcon }) {
  const cls = 'w-4 h-4 shrink-0 text-[#0b5e47] mt-[1px]';
  switch (icon) {
    case 'gift':
      return <Gift className={cls} strokeWidth={1.85} />;
    case 'star':
      return <Star className={cls} strokeWidth={1.85} />;
    case 'check':
      return <CheckCircle2 className={cls} strokeWidth={1.85} />;
    case 'tree':
      return <TreePine className={cls} strokeWidth={1.85} />;
  }
}

function HollySprigIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Leaves */}
      <path
        d="M12 12 C8 7, 4 5, 2 7 C4 9, 4 12, 2 14 C6 15, 9 14, 12 12 Z"
        fill="#4f7c6b"
      />
      <path
        d="M15 12 C18 6, 22 4, 25 5 C23 8, 24 11, 26 13 C22 14, 18 14, 15 12 Z"
        fill="#3b6b59"
      />
      <path
        d="M13 13 C12 17, 14 21, 16 22 C17 19, 19 18, 21 18 C19 15, 16 14, 13 13 Z"
        fill="#5b8b79"
      />
      {/* Berries */}
      <circle cx="13.5" cy="11.5" r="2.2" fill="#be2b42" />
      <circle cx="16.2" cy="13.8" r="2" fill="#a61e34" />
      <circle cx="11.8" cy="14.2" r="1.9" fill="#d94257" />
      <circle cx="12.9" cy="10.8" r="0.55" fill="#ffd9df" opacity="0.8" />
    </svg>
  );
}

function SnowflakeMark({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <g stroke="currentColor" strokeWidth="1.25" strokeLinecap="round">
        <line x1="12" y1="2.5" x2="12" y2="21.5" />
        <line x1="2.5" y1="12" x2="21.5" y2="12" />
        <line x1="5.3" y1="5.3" x2="18.7" y2="18.7" />
        <line x1="18.7" y1="5.3" x2="5.3" y2="18.7" />
        <path d="M9.6 5 L12 7.2 L14.4 5" />
        <path d="M9.6 19 L12 16.8 L14.4 19" />
        <path d="M5 9.6 L7.2 12 L5 14.4" />
        <path d="M19 9.6 L16.8 12 L19 14.4" />
      </g>
    </svg>
  );
}

export const WhatsNewModal: React.FC<WhatsNewModalProps> = ({
  isOpen,
  onClose,
  onLaunchUpdateGuide,
}) => {
  if (!isOpen) return null;

  const canOpenUpdateGuide =
    Boolean(onLaunchUpdateGuide) && hasReleaseTutorial(CURRENT_APP_VERSION);

  const garlandBulbs = [
    { x: 26, y: 28, color: '#ef5350', glow: '#fca5a5', r: 3.1 },
    { x: 64, y: 31, color: '#f5a623', glow: '#fde68a', r: 3.1 },
    { x: 112, y: 24, color: '#2ea87e', glow: '#86efac', r: 3.1 },
    { x: 158, y: 17, color: '#ec4899', glow: '#f9a8d4', r: 2.8 },
    { x: 282, y: 24, color: '#38bdf8', glow: '#bae6fd', r: 3.1 },
    { x: 342, y: 23, color: '#ef5350', glow: '#fca5a5', r: 3.1 },
    { x: 386, y: 20, color: '#f5a623', glow: '#fde68a', r: 3.1 },
    { x: 422, y: 25, color: '#ef4444', glow: '#fca5a5', r: 3.1 },
  ];

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="whats-new-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-[448px] max-h-[92vh] overflow-y-auto overflow-x-hidden rounded-[22px] relative my-4 border bg-[#fcf7f8] border-[#e6d1da] text-[#1f0e19] shadow-[0_24px_60px_rgba(92,24,49,0.22)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Festive Botanical Garland Banner */}
        <div className="relative w-full h-[54px] pointer-events-none select-none overflow-hidden">
          <svg
            viewBox="0 0 448 54"
            className="w-full h-full block"
            preserveAspectRatio="xMidYMin slice"
            aria-hidden="true"
          >
            {/* Pine Sprigs Left */}
            <g stroke="#527a68" strokeWidth="1.2" strokeLinecap="round" opacity="0.82">
              <path d="M18 10 Q40 24 62 28" fill="none" />
              <path d="M32 18 L24 26 M36 20 L28 31 M42 22 L37 35 M48 24 L45 37 M52 25 L55 36 M40 16 L46 10 M48 19 L55 13 M30 14 L34 6" />
              <path d="M62 8 Q78 22 104 20" fill="none" />
              <path d="M74 14 L67 22 M80 16 L76 26 M86 17 L85 27 M78 13 L82 6 M88 15 L94 8" />
            </g>

            {/* Pink Berry Sprig Left-Center */}
            <g opacity="0.72">
              <path d="M126 16 Q136 26 146 28" stroke="#c98998" strokeWidth="1" fill="none" />
              <circle cx="131" cy="22" r="2" fill="#e6a0af" />
              <circle cx="139" cy="27" r="2.2" fill="#e294a6" />
              <circle cx="145" cy="23" r="1.6" fill="#ebb2be" />
            </g>

            {/* Pine Sprigs Center */}
            <g stroke="#497362" strokeWidth="1.25" strokeLinecap="round" opacity="0.85">
              <path d="M182 26 Q220 22 258 14" fill="none" />
              <path d="M196 24 L188 16 M202 23 L197 14 M210 22 L206 12 M200 26 L195 36 M208 24 L206 36 M216 23 L218 34 M236 18 L242 27 M242 16 L250 25 M246 14 L254 9" />
            </g>

            {/* Center Holly Cluster */}
            <g transform="translate(210, 4) scale(1.05)">
              <path d="M14 14 C8 8, 3 5, 1 8 C3 11, 3 14, 1 17 C6 18, 11 17, 14 14 Z" fill="#4f7c6b" />
              <path d="M17 13 C22 7, 27 5, 30 7 C27 10, 28 13, 30 16 C25 17, 20 16, 17 13 Z" fill="#3b6b59" />
              <circle cx="14" cy="14" r="2.6" fill="#be2b42" />
              <circle cx="18" cy="16" r="2.3" fill="#a61e34" />
              <circle cx="12.5" cy="17.8" r="2.1" fill="#d94257" />
              <circle cx="13.3" cy="13.2" r="0.65" fill="#ffe1e6" />
            </g>

            {/* Pink Berry Sprig Right-Center */}
            <g opacity="0.72">
              <path d="M294 24 Q306 20 316 14" stroke="#c98998" strokeWidth="1" fill="none" />
              <circle cx="301" cy="23" r="1.9" fill="#e6a0af" />
              <circle cx="309" cy="19" r="2.1" fill="#e294a6" />
            </g>

            {/* Pine Sprigs Right */}
            <g stroke="#527a68" strokeWidth="1.2" strokeLinecap="round" opacity="0.82">
              <path d="M366 10 Q398 22 426 24" fill="none" />
              <path d="M380 15 L373 24 M388 18 L382 29 M396 20 L392 33 M404 22 L404 35 M412 23 L418 34 M420 24 L428 31 M392 16 L397 8 M406 18 L413 10" />
            </g>

            {/* Draped Garland Wires */}
            <path
              d="M -6 10 Q 68 38 154 14 Q 218 -2 276 20 Q 354 38 456 6"
              fill="none"
              stroke="rgba(124, 58, 72, 0.34)"
              strokeWidth="1.15"
            />
            <path
              d="M -6 22 Q 74 6 164 26 Q 238 40 316 14 Q 382 2 456 20"
              fill="none"
              stroke="rgba(82, 122, 104, 0.35)"
              strokeWidth="1.05"
            />

            {/* Glowing Fairy Bulbs */}
            {garlandBulbs.map((b, i) => (
              <g key={i}>
                <circle cx={b.x} cy={b.y} r={b.r * 2.5} fill={b.glow} opacity="0.48" />
                <line
                  x1={b.x}
                  y1={b.y - 5.2}
                  x2={b.x}
                  y2={b.y - b.r + 0.3}
                  stroke="#527a68"
                  strokeWidth="1"
                />
                <circle cx={b.x} cy={b.y} r={b.r} fill={b.color} />
                <circle cx={b.x - 0.9} cy={b.y - 1} r={0.95} fill="#ffffff" opacity="0.72" />
              </g>
            ))}

            {/* Soft Gold Sparkles */}
            <g fill="#dfb35b" opacity="0.9">
              <path d="M98 11 L99.4 14.2 L102.6 15.6 L99.4 17 L98 20.2 L96.6 17 L93.4 15.6 L96.6 14.2 Z" />
              <path d="M180 6 L181.2 8.8 L184 10 L181.2 11.2 L180 14 L178.8 11.2 L176 10 L178.8 8.8 Z" />
              <path d="M262 31 L263.8 35.2 L268 37 L263.8 38.8 L262 43 L260.2 38.8 L256 37 L260.2 35.2 Z" />
              <path d="M352 7 L353.1 9.6 L355.7 10.7 L353.1 11.8 L352 14.4 L350.9 11.8 L348.3 10.7 L350.9 9.6 Z" />
              <circle cx="144" cy="39" r="1.4" />
              <circle cx="316" cy="36" r="1.4" />
            </g>
          </svg>
        </div>

        {/* Subtle Side Snowflakes */}
        <SnowflakeMark className="pointer-events-none select-none w-5 h-5 text-[#d7b6c4] opacity-75 absolute left-3 top-[66px]" />
        <SnowflakeMark className="pointer-events-none select-none w-6 h-6 text-[#d2aebf] opacity-80 absolute right-3 top-[74px]" />

        <div className="px-6 pt-1 pb-5 relative">
          {/* Version Pill + Close Row */}
          <div className="flex items-center justify-between gap-3 mb-5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#e9f4ef] border border-[#c3ded2] text-[#0b5e47] text-xs font-mono font-semibold shadow-[0_1px_2px_rgba(11,94,71,0.06)]">
              <Sparkles className="w-3.5 h-3.5 shrink-0 text-[#0b5e47]" strokeWidth={1.9} />
              <span>v{CURRENT_APP_VERSION}</span>
            </span>

            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onClose();
              }}
              className="p-1.5 rounded-lg transition-colors cursor-pointer text-[#4a3740] hover:text-[#1f0e19] hover:bg-[#f2e4eb]"
              aria-label="Close release notes"
            >
              <X className="w-4 h-4" strokeWidth={2} />
            </button>
          </div>

          {/* Title & Subtitle */}
          <div className="space-y-1.5 mb-5">
            <h2
              id="whats-new-title"
              className="font-display text-[25px] leading-tight font-bold tracking-tight text-[#7c1434] flex items-center gap-2 flex-wrap"
            >
              <span>{RELEASE_CODENAME}</span>
              <HollySprigIcon className="w-6 h-5 shrink-0 -mt-0.5" />
            </h2>
            <p className="text-[13px] font-sans text-[#4f3b44]">
              Logs, XP, tasks &amp; habits stay intact.
            </p>
          </div>

          {/* Soft Rose Highlights Tray */}
          <ul className="rounded-2xl border px-5 py-4 space-y-4 bg-[#f6eaef] border-[#e2cbd5] relative">
            {RELEASE_ITEMS.map((item) => (
              <li key={item.id} className="flex items-start gap-3">
                <ReleaseItemIcon icon={item.icon} />
                <div className="space-y-0.5 min-w-0">
                  <p className="text-[13px] font-sans font-semibold leading-snug text-[#1f0e19]">
                    {item.primary}
                  </p>
                  <p className="text-[12px] font-mono leading-relaxed text-[#4f3b44]">
                    {item.detail}
                  </p>
                </div>
              </li>
            ))}
          </ul>

          {/* Bottom Corner Decorative Snowflakes */}
          <div className="relative h-6 pointer-events-none select-none">
            <SnowflakeMark className="w-4 h-4 text-[#d8b8c6] opacity-75 absolute -left-3 top-1.5" />
            <SnowflakeMark className="w-4 h-4 text-[#d8b8c6] opacity-75 absolute -right-3 top-1.5" />
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3.5 border-t border-[#e9d7df]">
            <span className="text-[13px] font-sans flex items-center gap-2 font-medium text-[#4a3740]">
              <ShieldCheck className="w-4 h-4 shrink-0 text-[#0b5e47]" strokeWidth={1.9} />
              <span>Local data safe</span>
            </span>

            <div className="flex items-center gap-2.5 shrink-0 ml-auto">
              {canOpenUpdateGuide && (
                <button
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    onLaunchUpdateGuide?.();
                  }}
                  title={`Open Kaira guide for v${CURRENT_APP_VERSION} changes only`}
                  aria-label={`Open Kaira guide for v${CURRENT_APP_VERSION} updates`}
                  className="interactive-press inline-flex items-center gap-1.5 px-3.5 py-2 text-[12px] font-semibold rounded-xl border transition-colors cursor-pointer shrink-0 whitespace-nowrap border-[#d8bcc8] bg-[#ffffff] hover:bg-[#f6eaef] text-[#881437]"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0 text-[#881437]" strokeWidth={1.9} />
                  <span>Kaira Guide</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  playEarnedChime();
                  onClose();
                }}
                className="interactive-press inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold rounded-xl transition-colors cursor-pointer shrink-0 whitespace-nowrap bg-[#0b5e47] hover:bg-[#084d3a] text-[#ffffff] shadow-[0_6px_18px_-4px_rgba(11,94,71,0.45)]"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#ffffff]" strokeWidth={1.9} />
                <span className="text-[#ffffff]">Continue</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
