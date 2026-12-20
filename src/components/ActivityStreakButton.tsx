import { Crown, Flame, Trophy, X } from 'lucide-react';
import React, { useRef, useState } from 'react';
import { playDeskClick } from '../lib/audioAlert';
import { AnchoredPopover } from './AnchoredPopover';

interface ActivityStreakButtonProps {
  currentStreak: number;
  highestStreak: number;
  unit?: 'd' | 'w';
  activityName?: string;
  labelSuffix?: string;
  isPearl?: boolean;
  compact?: boolean;
  alignPopover?: 'left' | 'right';
  className?: string;
}

export const ActivityStreakButton: React.FC<ActivityStreakButtonProps> = ({
  currentStreak,
  highestStreak,
  unit = 'd',
  activityName,
  labelSuffix,
  isPearl = false,
  compact = false,
  alignPopover = 'right',
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const safeCurrent = Math.max(0, Math.round(currentStreak || 0));
  const safeHighest = Math.max(safeCurrent, Math.round(highestStreak || 0));
  const unitPlural =
    unit === 'w'
      ? safeHighest === 1
        ? 'week'
        : 'weeks'
      : safeHighest === 1
      ? 'day'
      : 'days';

  const currentPlural =
    unit === 'w'
      ? safeCurrent === 1
        ? 'week'
        : 'weeks'
      : safeCurrent === 1
      ? 'day'
      : 'days';

  const isActive = safeCurrent > 0;
  const isAtRecord = safeCurrent > 0 && safeCurrent >= safeHighest;
  const isMaster = safeCurrent >= 50 || (unit === 'd' && safeHighest >= 50);
  const tier: 'none' | 'flame' | 'crown' | 'red_glow' | 'gold_master' =
    safeCurrent >= 50
      ? 'gold_master'
      : safeCurrent >= 20
      ? 'red_glow'
      : safeCurrent >= 10
      ? 'crown'
      : isActive
      ? 'flame'
      : 'none';

  const statusLine =
    tier === 'gold_master'
      ? 'Master streak unlocked! Golden glowing legend.'
      : tier === 'red_glow'
      ? `Crimson streak! ${Math.max(0, 50 - safeCurrent)} more to Master.`
      : tier === 'crown'
      ? `Crowned streak! ${Math.max(0, 20 - safeCurrent)} more to Red Glow.`
      : safeCurrent === 0 && safeHighest === 0
      ? `Complete a log to start your ${unit === 'w' ? 'weekly' : 'daily'} streak.`
      : isAtRecord
      ? 'New or tied all-time personal best!'
      : safeCurrent > 0
      ? `${safeHighest - safeCurrent} more ${unit === 'w' ? 'wk' : 'd'} to tie your highest streak.`
      : `Best run so far: ${safeHighest} ${unitPlural}.`;

  const triggerAriaLabel = `${activityName ? `${activityName} streak: ` : 'Streak: '}${safeCurrent}${unit}${tier === 'gold_master' ? ' Master' : ''}. Highest streak: ${safeHighest}${unit}. Tap to view highest streak.`;

  const buttonTierClasses =
    tier === 'gold_master'
      ? isPearl
        ? 'bg-gradient-to-r from-amber-100 to-yellow-100 border-amber-500 text-amber-900 shadow-[0_0_16px_-2px_rgba(245,158,11,0.75)]'
        : 'bg-gradient-to-r from-amber-500/25 via-yellow-400/20 to-amber-500/25 border-amber-300/90 text-amber-200 shadow-[0_0_18px_-2px_rgba(251,191,36,0.8)]'
      : tier === 'red_glow'
      ? isPearl
        ? 'bg-rose-50 border-rose-500 text-rose-700 shadow-[0_0_12px_-2px_rgba(244,63,94,0.55)]'
        : 'bg-rose-500/20 border-rose-400/80 text-rose-200 shadow-[0_0_14px_-2px_rgba(244,63,94,0.68)]'
      : tier === 'crown'
      ? isPearl
        ? 'bg-violet-50 border-violet-500/70 text-violet-800'
        : 'bg-violet-500/18 border-violet-400/65 text-violet-200'
      : isOpen
      ? isPearl
        ? 'bg-[#fffbeb] border-[#d97706] text-[#92400e]'
        : 'bg-amber-500/20 border-amber-400/70 text-amber-200'
      : isActive
      ? isPearl
        ? 'bg-[#fffbeb]/80 border-[#f59e0b]/40 text-[#b45309] hover:border-[#d97706]'
        : 'bg-amber-500/10 border-amber-500/30 text-amber-300 hover:border-amber-400/60 hover:bg-amber-500/18'
      : isPearl
      ? 'bg-[#fdf8fa] border-[#e2c6d4] text-[#6d4558] hover:border-[#b894a6] hover:text-[#1f0e19]'
      : 'bg-zinc-900/80 border-zinc-800 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200';

  const iconClass = `${compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} shrink-0 ${
    tier === 'gold_master'
      ? isPearl
        ? 'text-amber-600'
        : 'text-yellow-300'
      : tier === 'red_glow'
      ? isPearl
        ? 'text-rose-600'
        : 'text-rose-400'
      : tier === 'crown'
      ? isPearl
        ? 'text-violet-700'
        : 'text-violet-300'
      : isActive
      ? isPearl
        ? 'text-[#d97706]'
        : 'text-amber-400'
      : 'opacity-70'
  }`;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          playDeskClick();
          setIsOpen((prev) => !prev);
        }}
        aria-expanded={isOpen}
        aria-label={triggerAriaLabel}
        title={`Current streak: ${safeCurrent}${unit}${tier === 'gold_master' ? ' · Master' : ''} · Highest: ${safeHighest}${unit}`}
        className={`inline-flex items-center gap-1 rounded-lg border transition-all cursor-pointer whitespace-nowrap shrink-0 font-mono font-semibold tabular-nums ${
          compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-1 text-xs'
        } ${buttonTierClasses} ${className}`}
      >
        {tier === 'crown' || tier === 'red_glow' || tier === 'gold_master' ? (
          <Crown className={iconClass} />
        ) : (
          <Flame className={iconClass} />
        )}
        <span>
          {safeCurrent}
          {unit}
          {labelSuffix ? ` ${labelSuffix}` : ''}
        </span>
        {tier === 'gold_master' && (
          <span
            className={`ml-0.5 px-1 rounded text-[9px] font-sans font-bold uppercase tracking-wide ${
              isPearl ? 'bg-amber-500/20 text-amber-900' : 'bg-yellow-300/20 text-yellow-200'
            }`}
          >
            Master
          </span>
        )}
      </button>

      <AnchoredPopover
        isOpen={isOpen}
        anchorRef={triggerRef}
        onClose={() => setIsOpen(false)}
        align={alignPopover}
        widthPx={236}
        className={`rounded-xl border p-3.5 shadow-2xl ${
          isPearl
            ? 'bg-[#ffffff] border-[#d5b4c4] text-[#1f0e19]'
            : 'bg-[#101318] border-zinc-700/85 text-zinc-100'
        }`}
      >
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-[11px] font-mono font-semibold truncate ${
                isPearl ? 'text-[#6d4558]' : 'text-zinc-400'
              }`}
            >
              {activityName ? `${activityName} Streak` : 'Activity Streak'}
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close streak details"
              className={`p-0.5 rounded transition-colors cursor-pointer ${
                isPearl
                  ? 'text-[#7a5c6d] hover:text-[#1f0e19]'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {isMaster && (
            <div
              className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[10px] font-sans font-bold uppercase tracking-wider ${
                isPearl
                  ? 'bg-amber-100 border-amber-400 text-amber-900'
                  : 'bg-amber-500/15 border-amber-300/60 text-amber-200 shadow-[0_0_12px_-4px_rgba(251,191,36,0.7)]'
              }`}
            >
              <Crown className="w-3 h-3 shrink-0" />
              <span>Master Streak Unlocked</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div
              className={`p-2 rounded-lg border ${
                isPearl
                  ? 'bg-[#fdf8fa] border-[#ead7e1]'
                  : 'bg-zinc-900/85 border-zinc-800'
              }`}
            >
              <div className="flex items-center gap-1 text-[10px] font-mono opacity-80">
                {tier === 'crown' || tier === 'red_glow' || tier === 'gold_master' ? (
                  <Crown className={`w-3 h-3 shrink-0 ${tier === 'gold_master' ? 'text-yellow-300' : tier === 'red_glow' ? 'text-rose-400' : 'text-violet-300'}`} />
                ) : (
                  <Flame
                    className={`w-3 h-3 shrink-0 ${
                      isPearl ? 'text-[#d97706]' : 'text-amber-400'
                    }`}
                  />
                )}
                <span>Current</span>
              </div>
              <p className="font-mono text-sm font-bold tabular-nums mt-0.5">
                {safeCurrent} {currentPlural}
              </p>
            </div>

            <div
              className={`p-2 rounded-lg border ${
                isPearl
                  ? 'bg-[#fffbeb] border-[#f59e0b]/45 text-[#78350f]'
                  : 'bg-amber-500/12 border-amber-400/35 text-amber-200'
              }`}
            >
              <div className="flex items-center gap-1 text-[10px] font-mono">
                <Trophy
                  className={`w-3 h-3 shrink-0 ${
                    isPearl ? 'text-[#b45309]' : 'text-amber-300'
                  }`}
                />
                <span>Highest</span>
              </div>
              <p className="font-mono text-sm font-bold tabular-nums mt-0.5">
                {safeHighest} {unitPlural}
              </p>
            </div>
          </div>

          <p
            className={`text-[11px] leading-snug ${
              isPearl ? 'text-[#523346]' : 'text-zinc-400'
            }`}
          >
            {statusLine}
          </p>
        </div>
      </AnchoredPopover>
    </>
  );
};
