import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  Check,
  Eye,
  Flame,
  Moon,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import React from 'react';
import { playDeskClick } from '../lib/audioAlert';
import { formatMinutesHm } from '../lib/progressAnalytics';
import { ActivityStreakStats } from '../lib/streak';
import {
  StudioThemeId,
  WeeklyMetricComparison,
  WeeklyReviewSnapshot,
} from '../types/tracker';
import { ActivityStreakButton } from './ActivityStreakButton';
import { KAIRA_PORTRAIT_URL } from './KairaWeeklyReviewPresentation';

interface WeeklyReviewTabProps {
  reviews: WeeklyReviewSnapshot[];
  currentWeekPreview: WeeklyReviewSnapshot;
  seenWeekStarts: string[];
  recentlyDeletedReview: WeeklyReviewSnapshot | null;
  onOpenPresentation: (review: WeeklyReviewSnapshot) => void;
  onDeleteReview: (weekStart: string) => void;
  onUndoDeleteReview: () => void;
  onDismissUndoBanner: () => void;
  onBackToDesk: () => void;
  studioTheme: StudioThemeId;
  activityStreaks?: Record<string, ActivityStreakStats>;
}

const WEEKDAY_TINY = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function ComparisonLabel({
  comparison,
  isPearl,
}: {
  comparison: WeeklyMetricComparison;
  isPearl: boolean;
}) {
  if (comparison.status === 'new') {
    return (
      <span
        className={`text-[11px] font-mono font-semibold ${
          isPearl ? 'text-[#065f46]' : 'text-emerald-300'
        }`}
      >
        New
      </span>
    );
  }
  if (comparison.status === 'insufficient' || comparison.pctChange === null) {
    return (
      <span
        className={`text-[11px] font-mono ${
          isPearl ? 'text-[#7a5c6d]' : 'text-zinc-400'
        }`}
      >
        Not enough data
      </span>
    );
  }
  const colorCls =
    comparison.direction === 'up'
      ? isPearl
        ? 'text-[#065f46]'
        : 'text-emerald-300'
      : comparison.direction === 'down'
      ? isPearl
        ? 'text-[#92400e]'
        : 'text-amber-300'
      : isPearl
      ? 'text-[#6d4558]'
      : 'text-zinc-300';

  return <span className={`text-[11px] font-mono tabular-nums ${colorCls}`}>{comparison.label}</span>;
}

function MiniGoalRing({
  pct,
  colorHex,
  trackHex,
  size = 46,
  isPearl,
}: {
  pct: number;
  colorHex: string;
  trackHex: string;
  size?: number;
  isPearl: boolean;
}) {
  const safePct = Math.max(0, Math.min(100, Math.round(pct)));
  const strokeWidth = 4.5;
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (safePct / 100) * c;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={trackHex} strokeWidth={strokeWidth} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={colorHex}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
      </svg>
      <span
        className={`absolute text-[10px] font-mono font-bold tabular-nums ${
          isPearl ? 'text-[#1f0e19]' : 'text-zinc-100'
        }`}
      >
        {safePct}%
      </span>
    </div>
  );
}

function MiniWeekVisualStrip({
  review,
  isPearl,
}: {
  review: WeeklyReviewSnapshot;
  isPearl: boolean;
}) {
  const studyBars = Array.isArray(review.dailyStudyMinutes) && review.dailyStudyMinutes.length === 7
    ? review.dailyStudyMinutes
    : null;
  const goalStatuses = Array.isArray(review.dailyGoalStatus) && review.dailyGoalStatus.length === 7
    ? review.dailyGoalStatus
    : null;

  if (!studyBars && !goalStatuses) return null;

  const maxMins = studyBars ? Math.max(60, ...studyBars) : 60;
  const accent = isPearl ? '#be123c' : '#34d399';
  const muted = isPearl ? '#e7d5df' : '#27272a';

  return (
    <div className="flex items-end justify-between gap-4 py-1">
      {studyBars && (
        <div className="flex-1 space-y-1">
          <div className="flex items-end gap-1.5 h-10">
            {studyBars.map((mins, idx) => {
              const hPct = mins > 0 ? Math.max(18, Math.round((mins / maxMins) * 100)) : 10;
              return (
                <div key={idx} className="flex-1 flex flex-col items-center justify-end h-full">
                  <div
                    className="w-full max-w-[18px] rounded-[3px]"
                    style={{
                      height: `${hPct}%`,
                      backgroundColor: mins > 0 ? accent : muted,
                      opacity: mins > 0 ? 1 : 0.7,
                    }}
                    title={`${WEEKDAY_TINY[idx]}: ${formatMinutesHm(mins)}`}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex items-center gap-1.5">
            {WEEKDAY_TINY.map((lbl, idx) => (
              <span
                key={idx}
                className={`flex-1 text-center text-[9.5px] font-mono ${
                  isPearl ? 'text-[#7a5c6d]' : 'text-zinc-500'
                }`}
              >
                {lbl}
              </span>
            ))}
          </div>
        </div>
      )}

      {goalStatuses && (
        <div className="flex items-center gap-1 shrink-0 pb-3.5" aria-label="Daily goal status Monday to Sunday">
          {goalStatuses.map((status, idx) => (
            <span
              key={idx}
              className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-mono ${
                status === 'hit'
                  ? isPearl
                    ? 'bg-[#059669] text-white'
                    : 'bg-emerald-400 text-zinc-950'
                  : status === 'partial'
                  ? isPearl
                    ? 'bg-[#fef3c7] text-[#92400e]'
                    : 'bg-amber-500/20 text-amber-300'
                  : status === 'rest'
                  ? isPearl
                    ? 'bg-[#f4e8ee] text-[#6d4558]'
                    : 'bg-zinc-800 text-zinc-400'
                  : isPearl
                  ? 'bg-[#f7edf2] text-[#b395a5]'
                  : 'bg-zinc-900 text-zinc-600'
              }`}
              title={`${WEEKDAY_TINY[idx]}: ${status}`}
            >
              {status === 'hit' ? (
                <Check className="w-3 h-3" />
              ) : status === 'rest' ? (
                <Moon className="w-2.5 h-2.5" />
              ) : (
                WEEKDAY_TINY[idx]
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export const WeeklyReviewTab: React.FC<WeeklyReviewTabProps> = ({
  reviews,
  currentWeekPreview,
  seenWeekStarts,
  recentlyDeletedReview,
  onOpenPresentation,
  onDeleteReview,
  onUndoDeleteReview,
  onDismissUndoBanner,
  onBackToDesk,
  studioTheme,
  activityStreaks,
}) => {
  const isPearl = studioTheme === 'pearl';
  const isAmoled = studioTheme === 'amoled';
  const isCosmic = studioTheme === 'cosmic';

  const cardShellCls = isPearl
    ? 'bg-[#ffffff] border-[#d9bccb] text-[#1f0e19] shadow-xs'
    : isAmoled
    ? 'bg-[#030506] border-white/15 text-white'
    : isCosmic
    ? 'bg-[#0b1024]/90 border-indigo-400/25 text-zinc-100'
    : 'bg-[var(--surface-card)] border-zinc-800/90 text-zinc-100';

  const subtleSurfaceCls = isPearl
    ? 'bg-[#fbf6f8]'
    : isAmoled
    ? 'bg-[#080a0c]'
    : 'bg-zinc-950/60';

  const mutedCls = isPearl ? 'text-[#5c3c4f]' : 'text-zinc-400';

  return (
    <div id="section-weekly-review" className="space-y-6">
      {/* Editorial Header + Live Current-Week Card */}
      <section className={`p-5 sm:p-6 rounded-2xl border space-y-5 ${cardShellCls}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-16 h-20 rounded-xl overflow-hidden border shrink-0 border-current/15 bg-[#faf0f2]">
              <img
                src={KAIRA_PORTRAIT_URL}
                referrerPolicy="no-referrer"
                alt="Kaira, Weekly Review companion"
                className="w-full h-full object-cover object-top"
              />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                <span className={isPearl ? 'text-[#be123c] font-semibold' : 'text-emerald-400 font-semibold'}>
                  Kaira&apos;s Weekly Review
                </span>
                <span className={mutedCls}>·</span>
                <span className={mutedCls}>Monday – Sunday Decks</span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-balance">
                Weekly Review Archive
              </h1>
              <p className={`text-xs sm:text-sm ${mutedCls}`}>
                One visual summary deck saves after each week wraps. Deleting a card keeps all logs, habits, XP, and streaks untouched.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onOpenPresentation(currentWeekPreview);
              }}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isPearl
                  ? 'bg-[#fdf2f6] border-[#e2b4c7] text-[#9f1239] hover:border-[#be123c]'
                  : 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200 hover:bg-emerald-500/25'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview Live Deck</span>
            </button>
          </div>
        </div>

        {/* Live Current Incomplete Week Strip (Non-finalized Preview) */}
        <div className={`p-4 sm:p-5 rounded-xl border border-current/10 space-y-4 ${subtleSurfaceCls}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <MiniGoalRing
                pct={currentWeekPreview.consistency.goalRatePct}
                colorHex={isPearl ? '#be123c' : '#34d399'}
                trackHex={isPearl ? '#ecd9e2' : '#27272a'}
                size={42}
                isPearl={isPearl}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <CalendarDays
                    className={`w-3.5 h-3.5 shrink-0 ${isPearl ? 'text-[#be123c]' : 'text-emerald-400'}`}
                  />
                  <span className="text-sm font-semibold truncate">
                    {currentWeekPreview.weekLabel}
                  </span>
                </div>
                <p className={`text-xs font-mono ${mutedCls}`}>
                  Live preview · Day {currentWeekPreview.study.elapsedDays} of 7
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onOpenPresentation(currentWeekPreview);
              }}
              className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                isPearl
                  ? 'bg-[#be123c] hover:bg-[#9f1239] text-white'
                  : 'bg-emerald-400 hover:bg-emerald-300 text-zinc-950'
              }`}
            >
              <Play className="w-3 h-3" />
              <span>Open Story Deck</span>
            </button>
          </div>

          <MiniWeekVisualStrip review={currentWeekPreview} isPearl={isPearl} />

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-current/10 text-xs">
            <div>
              <div className="flex items-center gap-1.5">
                <span className={mutedCls}>Study so far</span>
                {activityStreaks?.study && (
                  <ActivityStreakButton
                    currentStreak={activityStreaks.study.currentStreak}
                    highestStreak={activityStreaks.study.highestStreak}
                    unit={activityStreaks.study.unit}
                    activityName="Study"
                    isPearl={isPearl}
                    compact
                    alignPopover="left"
                  />
                )}
              </div>
              <p className="font-mono font-bold text-sm mt-0.5 tabular-nums">
                {formatMinutesHm(currentWeekPreview.study.totalMinutes)}
              </p>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className={mutedCls}>Sleep avg</span>
                {activityStreaks?.sleep && (
                  <ActivityStreakButton
                    currentStreak={activityStreaks.sleep.currentStreak}
                    highestStreak={activityStreaks.sleep.highestStreak}
                    unit={activityStreaks.sleep.unit}
                    activityName="Sleep"
                    isPearl={isPearl}
                    compact
                    alignPopover="left"
                  />
                )}
              </div>
              <p className="font-mono font-bold text-sm mt-0.5 tabular-nums">
                {currentWeekPreview.sleep.nightsLogged > 0
                  ? formatMinutesHm(currentWeekPreview.sleep.averageMinutesPerNight)
                  : 'No logs'}
              </p>
            </div>
            <div>
              <span className={mutedCls}>Top activity</span>
              <p className="font-semibold text-sm mt-0.5 truncate">
                {currentWeekPreview.topActivity
                  ? `${currentWeekPreview.topActivity.label} (${currentWeekPreview.topActivity.formattedValue})`
                  : 'None yet'}
              </p>
            </div>
            <div>
              <span className={mutedCls}>Goal pace</span>
              <p className="font-mono font-bold text-sm mt-0.5 tabular-nums">
                {currentWeekPreview.consistency.overallGoalDaysHit}/
                {currentWeekPreview.consistency.totalScheduledDays} days
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Undo Bar after Review Card Deletion */}
      {recentlyDeletedReview && (
        <div
          role="status"
          className={`px-4 py-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
            isPearl
              ? 'bg-[#fffbeb] border-[#f59e0b]/45 text-[#78350f]'
              : 'bg-amber-950/35 border-amber-400/35 text-amber-100'
          }`}
        >
          <p className="text-xs sm:text-sm">
            Removed saved review card for <strong>{recentlyDeletedReview.weekLabel}</strong>. Your underlying activity logs, habits, XP, and streaks stay untouched.
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onUndoDeleteReview();
              }}
              className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
                isPearl
                  ? 'bg-[#78350f] text-white hover:bg-[#92400e]'
                  : 'bg-amber-400 text-zinc-950 hover:bg-amber-300'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onDismissUndoBanner();
              }}
              className="text-xs opacity-75 hover:opacity-100 px-2 py-1 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Saved Completed Weekly Review Visual Cards */}
      {reviews.length === 0 ? (
        <section className={`p-8 rounded-2xl border text-center space-y-4 ${cardShellCls}`}>
          <div className="max-w-md mx-auto space-y-2">
            <Sparkles
              className={`w-7 h-7 mx-auto ${isPearl ? 'text-[#be123c]' : 'text-emerald-400'}`}
            />
            <h2 className="font-display text-xl font-bold">
              No completed weekly reviews yet
            </h2>
            <p className={`text-sm leading-relaxed ${mutedCls}`}>
              At the end of each Monday–Sunday week, Kaira saves one weekly review card here automatically. While your week is still underway, open the live story deck anytime.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onOpenPresentation(currentWeekPreview);
              }}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                isPearl
                  ? 'bg-[#be123c] hover:bg-[#9f1239] text-white'
                  : 'bg-emerald-400 hover:bg-emerald-300 text-zinc-950'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview Current Week</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onBackToDesk();
              }}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                isPearl
                  ? 'bg-[#ffffff] border-[#dfc5d2] text-[#3a2030] hover:border-[#be123c]'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-200 hover:border-zinc-500'
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to Homepage</span>
            </button>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {reviews.map((review) => {
            const isUnseen = !seenWeekStarts.includes(review.weekStart);
            return (
              <article
                key={review.id}
                className={`p-5 sm:p-6 rounded-2xl border space-y-5 flex flex-col justify-between ${cardShellCls}`}
              >
                <div className="space-y-4">
                  {/* Card Header + Circular Pace Ring */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <MiniGoalRing
                        pct={review.consistency.goalRatePct}
                        colorHex={isPearl ? '#be123c' : '#34d399'}
                        trackHex={isPearl ? '#ecd9e2' : '#27272a'}
                        size={48}
                        isPearl={isPearl}
                      />
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                          {isUnseen && (
                            <span
                              className={`font-semibold ${
                                isPearl ? 'text-[#be123c]' : 'text-emerald-400'
                              }`}
                            >
                              New
                            </span>
                          )}
                          {isUnseen && <span className={mutedCls}>·</span>}
                          <span className={mutedCls}>Completed Week</span>
                          <span className={mutedCls}>·</span>
                          <span className={mutedCls}>{review.weekStart}</span>
                        </div>
                        <h2 className="font-display text-xl font-bold tracking-tight truncate">
                          {review.weekLabel}
                        </h2>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        playDeskClick();
                        onDeleteReview(review.weekStart);
                      }}
                      aria-label={`Delete weekly review for ${review.weekLabel}`}
                      title="Delete review card (keeps all logs)"
                      className={`min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border transition-colors cursor-pointer shrink-0 ${
                        isPearl
                          ? 'bg-[#fdf8fa] border-[#e6d3dc] text-[#7a5c6d] hover:text-[#be123c] hover:border-[#be123c]'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-rose-300 hover:border-rose-400/40'
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Brain Pal Visual Strip: Mon–Sun Focus Bars + Goal Matrix */}
                  <div className={`px-3.5 py-3 rounded-xl ${subtleSurfaceCls}`}>
                    <MiniWeekVisualStrip review={review} isPearl={isPearl} />
                  </div>

                  {/* Clean Two-Column Metric Split (Hairline separated, single elevation) */}
                  <div className="grid grid-cols-2 gap-4 pt-1 border-t border-current/10">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1 text-xs">
                        <span className={`inline-flex items-center gap-1 ${mutedCls}`}>
                          <BookOpen className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span>Study</span>
                        </span>
                        <ComparisonLabel comparison={review.study.comparison} isPearl={isPearl} />
                      </div>
                      <p className="text-xl font-mono font-bold tabular-nums">
                        {formatMinutesHm(review.study.totalMinutes)}
                      </p>
                      <p className={`text-[11px] font-mono tabular-nums ${mutedCls}`}>
                        {review.study.daysStudied}d · avg {formatMinutesHm(review.study.averageMinutesPerDay)}/day
                      </p>
                    </div>

                    <div className="space-y-1 pl-4 border-l border-current/10">
                      <div className="flex items-center justify-between gap-1 text-xs">
                        <span className={`inline-flex items-center gap-1 ${mutedCls}`}>
                          <Moon className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                          <span>Sleep</span>
                        </span>
                        <ComparisonLabel comparison={review.sleep.comparison} isPearl={isPearl} />
                      </div>
                      <p className="text-xl font-mono font-bold tabular-nums">
                        {review.sleep.nightsLogged > 0
                          ? `${formatMinutesHm(review.sleep.averageMinutesPerNight)}/night`
                          : 'No logs'}
                      </p>
                      <p className={`text-[11px] font-mono tabular-nums ${mutedCls}`}>
                        {review.sleep.nightsLogged > 0
                          ? `${formatMinutesHm(review.sleep.totalMinutes)} · ${review.sleep.nightsLogged} nights`
                          : '0 nights logged'}
                      </p>
                    </div>
                  </div>

                  {/* Native Top 3 Activities & Consistency */}
                  <div className="pt-3 border-t border-current/10 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className={`font-semibold ${isPearl ? 'text-[#3a2030]' : 'text-zinc-200'}`}>
                        Top Highlights
                      </span>
                      <span className={`inline-flex items-center gap-1 font-mono tabular-nums ${mutedCls}`}>
                        <Flame className="w-3.5 h-3.5 text-amber-400" />
                        <span>
                          {review.consistency.overallGoalDaysHit}/{review.consistency.totalScheduledDays} goal days
                        </span>
                      </span>
                    </div>

                    {review.topActivities.length > 0 ? (
                      <ul className="space-y-2">
                        {review.topActivities.map((act) => {
                          const actStreak = activityStreaks?.[act.id];
                          return (
                          <li key={act.id} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="flex items-center gap-2 min-w-0">
                                <span
                                  className="w-2 h-2 rounded-[2px] shrink-0"
                                  style={{ backgroundColor: act.colorHex }}
                                />
                                <span className="truncate font-medium">{act.label}</span>
                                {actStreak && (
                                  <ActivityStreakButton
                                    currentStreak={actStreak.currentStreak}
                                    highestStreak={actStreak.highestStreak}
                                    unit={actStreak.unit}
                                    activityName={act.label}
                                    isPearl={isPearl}
                                    compact
                                    alignPopover="left"
                                  />
                                )}
                              </span>
                              <span className="font-mono font-semibold tabular-nums shrink-0">
                                {act.formattedValue}
                              </span>
                            </div>
                            <div
                              className={`h-1.5 w-full rounded-full overflow-hidden ${
                                isPearl ? 'bg-[#ecd9e2]' : 'bg-zinc-800/80'
                              }`}
                              title={act.progressBarLabel}
                            >
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${act.pctOfTarget}%`,
                                  backgroundColor: act.colorHex,
                                }}
                              />
                            </div>
                          </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className={`text-xs ${mutedCls}`}>
                        Quiet week · {review.kairaSummaryLine}
                      </p>
                    )}

                    {review.consistency.mostConsistentHabit && (
                      <p className={`text-[11px] pt-1 ${mutedCls}`}>
                        Most consistent:{' '}
                        <strong className={isPearl ? 'text-[#1f0e19]' : 'text-zinc-200'}>
                          {review.consistency.mostConsistentHabit.label}
                        </strong>{' '}
                        ({review.consistency.mostConsistentHabit.formattedValue})
                      </p>
                    )}
                  </div>
                </div>

                {/* Footer Replay Deck CTA */}
                <div className="flex items-center justify-between gap-3 pt-3 border-t border-current/10">
                  <p className={`text-xs truncate ${mutedCls}`}>{review.kairaSummaryLine}</p>
                  <button
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      onOpenPresentation(review);
                    }}
                    className={`min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isPearl
                        ? 'bg-[#be123c] hover:bg-[#9f1239] text-white'
                        : 'bg-emerald-400 hover:bg-emerald-300 text-zinc-950'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Open Story Deck</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
