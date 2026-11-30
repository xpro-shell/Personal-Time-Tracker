import { CheckCircle2, ShieldCheck, Wrench, X } from 'lucide-react';
import React from 'react';
import { playDeskClick, playEarnedChime } from '../lib/audioAlert';

export const CURRENT_APP_VERSION = '2.11.0';
export const RELEASE_CODENAME = 'Clean Progress & Nested Timetable';
export const SEEN_VERSION_STORAGE_KEY = 'ptt_seen_app_version_v1';

interface WhatsNewModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const RELEASE_HIGHLIGHTS = [
  'Progress has a date mover and new numbers (Focus vs goal, Efficiency, Effectiveness, Longest focus, vs usual).',
  'Gaps shows untracked time in your waking hours (turn on the Gaps card in Progress).',
  'The Timetable nests overlapping blocks inside the bigger block.',
  'A shorter "Wrap Up Today" window.',
  'The Desk Timer is now "Desk Presence".',
  'A new Account window, and backups plus the midnight reset note are in Settings > Data.',
];

export const WhatsNewModal: React.FC<WhatsNewModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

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
      <div
        className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-[var(--surface-panel)] border border-zinc-800 rounded-2xl p-6 shadow-2xl relative space-y-5 my-4"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => {
            playDeskClick();
            onClose();
          }}
          className="absolute top-4 right-4 p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800/80 rounded-lg transition-colors cursor-pointer"
          aria-label="Close release notes"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Version Header */}
        <div className="space-y-1.5 pr-8">
          <div className="flex items-center gap-2 text-xs font-mono text-emerald-400">
            <Wrench className="w-3.5 h-3.5" />
            <span>Version {CURRENT_APP_VERSION}</span>
          </div>
          <h2
            id="whats-new-title"
            className="font-display text-2xl font-bold tracking-tight text-white"
          >
            v{CURRENT_APP_VERSION} · {RELEASE_CODENAME}
          </h2>
          <p className="text-xs font-sans text-zinc-400">
            All your saved logs, XP, tasks, and habits stay intact.
          </p>
        </div>

        {/* Highlights Card */}
        <div className="p-3.5 rounded-xl bg-zinc-950/75 border border-zinc-800/90 space-y-2.5">
          <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block">
            What&apos;s New
          </span>
          <ul className="space-y-2">
            {RELEASE_HIGHLIGHTS.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2.5 text-xs font-sans text-zinc-300 leading-relaxed"
              >
                <span
                  aria-hidden="true"
                  className="mt-1.5 w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Footer CTA */}
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-zinc-800/80">
          <span className="text-[11px] font-mono text-zinc-500 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Local data safe</span>
          </span>
          <button
            type="button"
            onClick={() => {
              playEarnedChime();
              onClose();
            }}
            className="interactive-press flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-zinc-950 bg-emerald-400 hover:bg-emerald-300 rounded-xl transition-colors cursor-pointer shrink-0"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Continue</span>
          </button>
        </div>
      </div>
    </div>
  );
};
