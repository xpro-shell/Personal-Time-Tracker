import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Flame,
  Minus,
  Moon,
  Sparkles,
  Sun,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import React, { useEffect, useState } from 'react';
import { playDeskClick, playEarnedChime } from '../lib/audioAlert';
import { formatMinutesHm } from '../lib/progressAnalytics';
import { ActivityStreakStats } from '../lib/streak';
import {
  StudioThemeId,
  WeeklyActivityHighlight,
  WeeklyMetricComparison,
  WeeklyReviewSnapshot,
} from '../types/tracker';
import { ActivityStreakButton } from './ActivityStreakButton';

export const KAIRA_PORTRAIT_URL =
  '/assets/aistudio/Gemini_Generated_Image_bkaz23bkaz23bkaz_a951a293.png';

interface KairaWeeklyReviewPresentationProps {
  review: WeeklyReviewSnapshot | null;
  isOpen: boolean;
  onClose: () => void;
  onFinish?: (review: WeeklyReviewSnapshot) => void;
  studioTheme: StudioThemeId;
  activityStreaks?: Record<string, ActivityStreakStats>;
}

type ReviewSlideIndex = 0 | 1 | 2 | 3 | 4;

const TOTAL_SLIDES = 5;
const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKDAY_TINY = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function TypewriterText({
  text,
  speedMs = 15,
  reduceMotion,
  className = '',
  cursorColorClass = 'bg-emerald-400',
}: {
  text: string;
  speedMs?: number;
  reduceMotion: boolean;
  className?: string;
  cursorColorClass?: string;
}) {
  const [visibleCount, setVisibleCount] = useState<number>(() =>
    reduceMotion ? text.length : 0
  );

  useEffect(() => {
    if (reduceMotion) {
      setVisibleCount(text.length);
      return;
    }
    setVisibleCount(0);
    if (!text) return;

    let current = 0;
    const step = text.length > 110 ? 2 : 1;
    const timer = window.setInterval(() => {
      current = Math.min(text.length, current + step);
      setVisibleCount(current);
      if (current >= text.length) {
        window.clearInterval(timer);
      }
    }, speedMs);

    return () => window.clearInterval(timer);
  }, [text, speedMs, reduceMotion]);

  const isTyping = !reduceMotion && visibleCount < text.length;

  return (
    <span className={className} aria-label={text}>
      {text.slice(0, visibleCount)}
      {isTyping && (
        <span
          aria-hidden="true"
          className={`inline-block w-[2px] h-[0.95em] align-middle ml-0.5 ${cursorColorClass}`}
        />
      )}
    </span>
  );
}

function ComparisonNote({
  comparison,
  isPearl,
}: {
  comparison: WeeklyMetricComparison;
  isPearl: boolean;
}) {
  if (comparison.status === 'new') {
    return (
      <span
        className={`inline-flex items-center gap-1 text-[11px] font-mono font-semibold whitespace-nowrap shrink-0 ${
          isPearl ? 'text-[#065f46]' : 'text-emerald-300'
        }`}
      >
        <Sparkles className="w-3 h-3 shrink-0" />
        <span>New this week</span>
      </span>
    );
  }

  if (comparison.status === 'insufficient' || comparison.pctChange === null) {
    return (
      <span
        className={`text-[11px] font-mono whitespace-nowrap shrink-0 ${
          isPearl ? 'text-[#6d4558]' : 'text-zinc-400'
        }`}
      >
        Not enough data
      </span>
    );
  }

  const isUp = comparison.direction === 'up';
  const isDown = comparison.direction === 'down';

  return (
    <span
      className={`inline-flex items-center gap-1 text-[11px] font-mono font-semibold tabular-nums whitespace-nowrap shrink-0 ${
        isUp
          ? isPearl
            ? 'text-[#065f46]'
            : 'text-emerald-300'
          : isDown
          ? isPearl
            ? 'text-[#92400e]'
            : 'text-amber-300'
          : isPearl
          ? 'text-[#5c3c4f]'
          : 'text-zinc-300'
      }`}
    >
      {isUp && <TrendingUp className="w-3 h-3 shrink-0" />}
      {isDown && <TrendingDown className="w-3 h-3 shrink-0" />}
      {!isUp && !isDown && <Minus className="w-3 h-3 shrink-0" />}
      <span>{comparison.label}</span>
    </span>
  );
}

function MorningGlowIllustration({
  isPearl,
  reduceMotion,
}: {
  isPearl: boolean;
  reduceMotion: boolean;
}) {
  const sunFill = isPearl ? '#f59e0b' : '#fbbf24';
  const rayStroke = isPearl ? '#d97706' : '#fde68a';
  const hillFill = isPearl ? 'rgba(5, 150, 105, 0.16)' : 'rgba(52, 211, 153, 0.18)';
  const ridgeStroke = isPearl ? '#059669' : '#34d399';

  return (
    <svg
      viewBox="0 0 88 56"
      className="w-14 h-9 shrink-0 block select-none"
      aria-hidden="true"
    >
      <motion.g
        initial={reduceMotion ? false : { opacity: 0.4, y: 5 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.55, ease: [0.16, 1, 0.3, 1] }}
      >
        <circle cx="44" cy="34" r="16" fill={sunFill} opacity="0.16" />
        <circle cx="44" cy="34" r="10" fill={sunFill} opacity="0.92" />
        {[
          { x1: 44, y1: 12, x2: 44, y2: 18 },
          { x1: 24, y1: 18, x2: 29, y2: 22 },
          { x1: 64, y1: 18, x2: 59, y2: 22 },
          { x1: 16, y1: 31, x2: 23, y2: 32 },
          { x1: 72, y1: 31, x2: 65, y2: 32 },
        ].map((ray, i) => (
          <motion.line
            key={i}
            x1={ray.x1}
            y1={ray.y1}
            x2={ray.x2}
            y2={ray.y2}
            stroke={rayStroke}
            strokeWidth="2"
            strokeLinecap="round"
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={reduceMotion ? { opacity: 0.9 } : { opacity: [0.45, 1, 0.45] }}
            transition={
              reduceMotion
                ? { duration: 0 }
                : { duration: 2.6, repeat: Infinity, delay: i * 0.14, ease: 'easeInOut' }
            }
          />
        ))}
      </motion.g>
      <path d="M4 50 Q26 36 52 44 T84 42 L84 54 L4 54 Z" fill={hillFill} />
      <path
        d="M4 50 Q26 36 52 44 T84 42"
        fill="none"
        stroke={ridgeStroke}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function RecoveryGrowthIllustration({
  isPearl,
  reduceMotion,
}: {
  isPearl: boolean;
  reduceMotion: boolean;
}) {
  const dipStroke = isPearl ? '#d97706' : '#fbbf24';
  const riseStroke = isPearl ? '#059669' : '#34d399';

  return (
    <svg
      viewBox="0 0 88 56"
      className="w-14 h-9 shrink-0 block select-none"
      aria-hidden="true"
    >
      <line
        x1="8"
        y1="44"
        x2="80"
        y2="44"
        stroke={isPearl ? 'rgba(136,19,55,0.16)' : 'rgba(255,255,255,0.12)'}
        strokeDasharray="3 3"
        strokeWidth="1.2"
      />
      <motion.path
        d="M10 26 Q24 38 40 36 Q56 34 74 14"
        fill="none"
        stroke={dipStroke}
        strokeWidth="2.5"
        strokeLinecap="round"
        initial={reduceMotion ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: reduceMotion ? 0 : 0.7, ease: [0.16, 1, 0.3, 1] }}
      />
      <motion.path
        d="M66 14 L74 14 L74 22"
        fill="none"
        stroke={riseStroke}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={reduceMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: reduceMotion ? 0 : 0.25, delay: reduceMotion ? 0 : 0.5 }}
      />
      <motion.circle
        cx="40"
        cy="36"
        r="3"
        fill={dipStroke}
        initial={reduceMotion ? false : { scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ duration: reduceMotion ? 0 : 0.25, delay: reduceMotion ? 0 : 0.3 }}
      />
      <motion.circle
        cx="74"
        cy="14"
        r="3.5"
        fill={riseStroke}
        initial={reduceMotion ? false : { scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ duration: reduceMotion ? 0 : 0.25, delay: reduceMotion ? 0 : 0.6 }}
      />
    </svg>
  );
}

function CardMomentumBanner({
  mood,
  title,
  message,
  isPearl,
  reduceMotion,
  bannerKey,
}: {
  mood: 'morning' | 'improve';
  title: string;
  message: string;
  isPearl: boolean;
  reduceMotion: boolean;
  bannerKey: string;
}) {
  const isMorning = mood === 'morning';

  return (
    <motion.div
      key={bannerKey}
      initial={reduceMotion ? false : { opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
      className={`px-3.5 py-2.5 rounded-xl border flex items-center gap-3 ${
        isMorning
          ? isPearl
            ? 'bg-gradient-to-r from-[#fffbeb] via-[#fffdf4] to-[#ecfdf5] border-[#f59e0b]/35 text-[#1f0e19]'
            : 'bg-gradient-to-r from-amber-500/12 via-emerald-500/10 to-zinc-900/60 border-amber-400/30 text-zinc-100'
          : isPearl
          ? 'bg-gradient-to-r from-[#fff7ed] to-[#fdf8fa] border-[#f59e0b]/40 text-[#1f0e19]'
          : 'bg-gradient-to-r from-amber-500/10 to-zinc-900/75 border-amber-400/30 text-zinc-100'
      }`}
    >
      {isMorning ? (
        <MorningGlowIllustration isPearl={isPearl} reduceMotion={reduceMotion} />
      ) : (
        <RecoveryGrowthIllustration isPearl={isPearl} reduceMotion={reduceMotion} />
      )}

      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold">
          {isMorning ? (
            <Sun
              className={`w-3 h-3 shrink-0 ${
                isPearl ? 'text-[#d97706]' : 'text-amber-300'
              }`}
            />
          ) : (
            <TrendingUp
              className={`w-3 h-3 shrink-0 ${
                isPearl ? 'text-[#059669]' : 'text-emerald-300'
              }`}
            />
          )}
          <span className={isPearl ? 'text-[#92400e]' : 'text-amber-200'}>{title}</span>
        </div>
        <p className={`text-[11.5px] leading-snug ${isPearl ? 'text-[#4d2f42]' : 'text-zinc-300'}`}>
          <TypewriterText
            text={message}
            speedMs={12}
            reduceMotion={reduceMotion}
            cursorColorClass={isPearl ? 'bg-[#be123c]' : 'bg-emerald-400'}
          />
        </p>
      </div>
    </motion.div>
  );
}

function CircularGoalRing({
  pct,
  colorHex,
  trackHex,
  size = 74,
  strokeWidth = 7,
  label,
  sublabel,
  isPearl,
  reduceMotion,
}: {
  pct: number;
  colorHex: string;
  trackHex: string;
  size?: number;
  strokeWidth?: number;
  label: string;
  sublabel?: string;
  isPearl: boolean;
  reduceMotion: boolean;
}) {
  const safePct = Math.max(0, Math.min(100, Math.round(pct)));
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;
  const offset = circumference - (safePct / 100) * circumference;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      aria-label={`${label} ${sublabel || ''}`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={trackHex}
          strokeWidth={strokeWidth}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={colorHex}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={reduceMotion ? false : { strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: reduceMotion ? 0 : 0.65, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
        <span
          className={`font-mono font-bold tabular-nums ${
            size >= 68 ? 'text-sm' : 'text-[11px]'
          } ${isPearl ? 'text-[#1f0e19]' : 'text-white'}`}
        >
          {label}
        </span>
        {sublabel && (
          <span
            className={`text-[9.5px] mt-0.5 ${isPearl ? 'text-[#6d4558]' : 'text-zinc-400'}`}
          >
            {sublabel}
          </span>
        )}
      </div>
    </div>
  );
}

function LabeledProgressBar({
  label,
  pct,
  rightText,
  colorHex,
  isPearl,
  reduceMotion,
}: {
  label: string;
  pct: number;
  rightText: string;
  colorHex: string;
  isPearl: boolean;
  reduceMotion: boolean;
}) {
  const safePct = Math.max(0, Math.min(100, Math.round(pct)));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-[11.5px]">
        <span className={`font-medium truncate ${isPearl ? 'text-[#3a2030]' : 'text-zinc-200'}`}>
          {label}
        </span>
        <span
          className={`font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
            isPearl ? 'text-[#523346]' : 'text-zinc-300'
          }`}
        >
          {rightText}
        </span>
      </div>
      <div
        className={`h-1.5 w-full rounded-full overflow-hidden ${
          isPearl ? 'bg-[#ecd9e2]' : 'bg-zinc-800/90'
        }`}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={safePct}
      >
        <motion.div
          className="h-full rounded-full origin-left"
          initial={reduceMotion ? false : { scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: reduceMotion ? 0 : 0.5, ease: [0.16, 1, 0.3, 1] }}
          style={{
            width: `${safePct}%`,
            backgroundColor: colorHex,
          }}
        />
      </div>
    </div>
  );
}

function WeeklyStudyBarChart({
  dailyMinutes,
  targetMinutesPerDay,
  elapsedDays,
  isPreview,
  isPearl,
  reduceMotion,
}: {
  dailyMinutes: number[];
  targetMinutesPerDay: number;
  elapsedDays: number;
  isPreview: boolean;
  isPearl: boolean;
  reduceMotion: boolean;
}) {
  const maxVal = Math.max(60, targetMinutesPerDay, ...dailyMinutes);
  const accent = isPearl ? '#059669' : '#34d399';
  const mutedBar = isPearl ? '#e7d5df' : '#1f2926';
  const textCol = isPearl ? '#6d4558' : '#9ca3af';
  const chartBottom = 80;
  const maxHeight = 60;
  const targetY = chartBottom - Math.round((targetMinutesPerDay / maxVal) * maxHeight);

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11.5px]">
        <span className={isPearl ? 'text-[#523346] font-medium' : 'text-zinc-300 font-medium'}>
          Daily Focus Cadence (Mon–Sun)
        </span>
        {targetMinutesPerDay > 0 && (
          <span
            className={`font-mono text-[10.5px] tabular-nums ${
              isPearl ? 'text-[#6d4558]' : 'text-zinc-400'
            }`}
          >
            Target line · {formatMinutesHm(targetMinutesPerDay)}
          </span>
        )}
      </div>

      <svg
        viewBox="0 0 364 100"
        className="w-full h-24 block select-none"
        role="img"
        aria-label="Daily study minutes Monday through Sunday"
      >
        {targetMinutesPerDay > 0 && (
          <line
            x1="8"
            y1={targetY}
            x2="356"
            y2={targetY}
            stroke={isPearl ? 'rgba(6, 95, 70, 0.25)' : 'rgba(52, 211, 153, 0.28)'}
            strokeDasharray="4 4"
            strokeWidth="1"
          />
        )}

        {dailyMinutes.slice(0, 7).map((mins, idx) => {
          const isFuturePreview = isPreview && idx + 1 > elapsedDays;
          const barHeight = mins > 0 ? Math.max(7, Math.round((mins / maxVal) * maxHeight)) : 4;
          const x = 14 + idx * 50;
          const y = chartBottom - barHeight;
          const metTarget = targetMinutesPerDay > 0 && mins >= targetMinutesPerDay;
          const fill = isFuturePreview
            ? 'transparent'
            : mins > 0
            ? accent
            : mutedBar;

          return (
            <g key={WEEKDAY_SHORT[idx]}>
              {mins > 0 && !isFuturePreview && (
                <motion.text
                  x={x + 14}
                  y={Math.max(11, y - 4)}
                  textAnchor="middle"
                  fontSize="9"
                  fontFamily="ui-monospace, SFMono-Regular, monospace"
                  fontWeight={metTarget ? '700' : '500'}
                  fill={isPearl ? '#1f0e19' : '#e4e4e7'}
                  initial={reduceMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{
                    duration: reduceMotion ? 0 : 0.22,
                    delay: reduceMotion ? 0 : 0.1 + idx * 0.04,
                  }}
                >
                  {mins >= 60
                    ? `${Math.floor(mins / 60)}h${mins % 60 ? `${mins % 60}` : ''}`
                    : `${mins}m`}
                </motion.text>
              )}
              <motion.rect
                x={x}
                y={y}
                width="28"
                height={barHeight}
                rx="6"
                fill={fill}
                fillOpacity={mins > 0 && !metTarget ? 0.65 : 1}
                stroke={
                  isFuturePreview
                    ? isPearl
                      ? 'rgba(136,19,55,0.18)'
                      : 'rgba(255,255,255,0.12)'
                    : 'none'
                }
                strokeDasharray={isFuturePreview ? '3 3' : undefined}
                style={{ transformOrigin: `${x + 14}px ${chartBottom}px` }}
                initial={reduceMotion ? false : { scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{
                  duration: reduceMotion ? 0 : 0.38,
                  delay: reduceMotion ? 0 : idx * 0.04,
                  ease: [0.16, 1, 0.3, 1],
                }}
              />
              <text
                x={x + 14}
                y="95"
                textAnchor="middle"
                fontSize="10"
                fontFamily="ui-monospace, SFMono-Regular, monospace"
                fill={textCol}
              >
                {WEEKDAY_SHORT[idx]}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function WeeklySleepWaveChart({
  dailySleepMinutes,
  targetMinutesPerNight,
  elapsedDays,
  isPreview,
  isPearl,
  reduceMotion,
}: {
  dailySleepMinutes: number[];
  targetMinutesPerNight: number;
  elapsedDays: number;
  isPreview: boolean;
  isPearl: boolean;
  reduceMotion: boolean;
}) {
  const maxMins = Math.max(600, ...dailySleepMinutes);
  const strokeColor = isPearl ? '#0284c7' : '#38bdf8';
  const textCol = isPearl ? '#6d4558' : '#9ca3af';
  const baseLineY = 78;
  const maxAmplitude = 58;
  const targetY = baseLineY - Math.round((targetMinutesPerNight / maxMins) * maxAmplitude);

  const activePoints = dailySleepMinutes.slice(0, 7).map((mins, idx) => {
    const x = 28 + idx * 51;
    const isFuture = isPreview && idx + 1 > elapsedDays;
    const y = mins > 0 ? baseLineY - Math.round((mins / maxMins) * maxAmplitude) : null;
    return { idx, x, y, mins, isFuture };
  });

  const loggedPoints = activePoints.filter(
    (p): p is { idx: number; x: number; y: number; mins: number; isFuture: boolean } =>
      p.y !== null && !p.isFuture
  );

  const linePath =
    loggedPoints.length >= 2
      ? loggedPoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')
      : '';

  const areaPath =
    loggedPoints.length >= 2
      ? `${linePath} L ${loggedPoints[loggedPoints.length - 1].x} ${baseLineY} L ${loggedPoints[0].x} ${baseLineY} Z`
      : '';

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11.5px]">
        <span className={isPearl ? 'text-[#523346] font-medium' : 'text-zinc-300 font-medium'}>
          Nightly Sleep Curve (Mon–Sun)
        </span>
        <span
          className={`font-mono text-[10.5px] tabular-nums ${
            isPearl ? 'text-[#6d4558]' : 'text-zinc-400'
          }`}
        >
          8h restorative line
        </span>
      </div>

      <svg
        viewBox="0 0 364 98"
        className="w-full h-24 block select-none"
        role="img"
        aria-label="Sleep duration curve Monday through Sunday"
      >
        <defs>
          <linearGradient id="kairaSleepGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.34" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.02" />
          </linearGradient>
        </defs>

        <line
          x1="12"
          y1={targetY}
          x2="352"
          y2={targetY}
          stroke={isPearl ? 'rgba(2, 132, 199, 0.3)' : 'rgba(56, 189, 248, 0.3)'}
          strokeDasharray="4 4"
          strokeWidth="1"
        />
        <line
          x1="12"
          y1={baseLineY}
          x2="352"
          y2={baseLineY}
          stroke={isPearl ? 'rgba(31, 14, 25, 0.12)' : 'rgba(255, 255, 255, 0.1)'}
          strokeWidth="1"
        />

        {areaPath && (
          <motion.path
            d={areaPath}
            fill="url(#kairaSleepGrad)"
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: reduceMotion ? 0 : 0.4, delay: reduceMotion ? 0 : 0.12 }}
          />
        )}
        {linePath && (
          <motion.path
            d={linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={reduceMotion ? false : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: reduceMotion ? 0 : 0.65, ease: [0.16, 1, 0.3, 1] }}
          />
        )}

        {activePoints.map((pt) => (
          <g key={WEEKDAY_SHORT[pt.idx]}>
            {pt.y !== null && !pt.isFuture ? (
              <>
                <motion.circle
                  cx={pt.x}
                  cy={pt.y}
                  r="4"
                  fill={strokeColor}
                  initial={reduceMotion ? false : { scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{
                    duration: reduceMotion ? 0 : 0.22,
                    delay: reduceMotion ? 0 : 0.12 + pt.idx * 0.04,
                  }}
                />
                <text
                  x={pt.x}
                  y={Math.max(11, pt.y - 7)}
                  textAnchor="middle"
                  fontSize="9"
                  fontFamily="ui-monospace, SFMono-Regular, monospace"
                  fontWeight="600"
                  fill={isPearl ? '#1f0e19' : '#e4e4e7'}
                >
                  {(pt.mins / 60).toFixed(1).replace(/\.0$/, '')}h
                </text>
              </>
            ) : (
              <circle
                cx={pt.x}
                cy={baseLineY}
                r="2.4"
                fill={isPearl ? '#d9c0cd' : '#3f3f46'}
                opacity={pt.isFuture ? 0.35 : 0.75}
              />
            )}
            <text
              x={pt.x}
              y="93"
              textAnchor="middle"
              fontSize="10"
              fontFamily="ui-monospace, SFMono-Regular, monospace"
              fill={textCol}
            >
              {WEEKDAY_SHORT[pt.idx]}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

function ActivitySpotlightCard({
  item,
  rank,
  isPearl,
  reduceMotion,
  streakStats,
}: {
  item: WeeklyActivityHighlight;
  rank: number;
  isPearl: boolean;
  reduceMotion: boolean;
  streakStats?: ActivityStreakStats;
}) {
  const isHero = rank === 1;
  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: reduceMotion ? 0 : 0.24,
        delay: reduceMotion ? 0 : (rank - 1) * 0.07,
        ease: [0.16, 1, 0.3, 1],
      }}
      className={`px-3 py-2.5 rounded-xl border flex items-center gap-3 ${
        isHero
          ? isPearl
            ? 'bg-[#fff7fa] border-[#dfc1cf]'
            : 'bg-zinc-900/90 border-zinc-700/80'
          : isPearl
          ? 'bg-[#fdfafb] border-[#e8d5df]'
          : 'bg-zinc-900/55 border-zinc-800'
      }`}
    >
      <CircularGoalRing
        pct={item.pctOfTarget}
        colorHex={item.colorHex}
        trackHex={isPearl ? '#ecd9e2' : '#27272a'}
        size={isHero ? 50 : 44}
        strokeWidth={isHero ? 5 : 4.5}
        label={`${item.pctOfTarget}%`}
        isPearl={isPearl}
        reduceMotion={reduceMotion}
      />

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`text-[11px] font-mono font-bold tabular-nums ${
                isPearl ? 'text-[#7a5c6d]' : 'text-zinc-400'
              }`}
            >
              0{rank}.
            </span>
            <h3
              className={`text-xs sm:text-sm font-bold truncate ${
                isPearl ? 'text-[#1f0e19]' : 'text-white'
              }`}
            >
              {item.label}
            </h3>
            {streakStats && (
              <ActivityStreakButton
                currentStreak={streakStats.currentStreak}
                highestStreak={streakStats.highestStreak}
                unit={streakStats.unit}
                activityName={item.label}
                isPearl={isPearl}
                compact
                alignPopover="left"
              />
            )}
          </div>
          <div className="flex items-baseline gap-2 shrink-0">
            <span
              className={`text-xs sm:text-sm font-mono font-bold tabular-nums ${
                isPearl ? 'text-[#1f0e19]' : 'text-zinc-100'
              }`}
            >
              {item.formattedValue}
            </span>
            <ComparisonNote comparison={item.comparison} isPearl={isPearl} />
          </div>
        </div>

        <LabeledProgressBar
          label={item.progressBarLabel}
          pct={item.pctOfTarget}
          rightText={`Target · ${item.formattedTarget}`}
          colorHex={item.colorHex}
          isPearl={isPearl}
          reduceMotion={reduceMotion}
        />

        {item.metricKind === 'tick' && item.eventCount > item.completedDays && (
          <p
            className={`text-[10.5px] font-mono tabular-nums ${
              isPearl ? 'text-[#6d4558]' : 'text-zinc-400'
            }`}
          >
            {item.eventCount} check-off events across {item.completedDays}{' '}
            {item.completedDays === 1 ? 'day' : 'days'}
          </p>
        )}
      </div>
    </motion.div>
  );
}

export const KairaWeeklyReviewPresentation: React.FC<KairaWeeklyReviewPresentationProps> = ({
  review,
  isOpen,
  onClose,
  onFinish,
  studioTheme,
  activityStreaks,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const reduceMotion = Boolean(prefersReducedMotion);
  const [slideIndex, setSlideIndex] = useState<ReviewSlideIndex>(0);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setSlideIndex(0);
    setImgFailed(false);
  }, [isOpen, review?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (slideIndex < 4) {
          setSlideIndex((prev) => (prev + 1) as ReviewSlideIndex);
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (slideIndex > 0) {
          setSlideIndex((prev) => (prev - 1) as ReviewSlideIndex);
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, slideIndex, onClose]);

  if (!isOpen || !review) return null;

  const isPearl = studioTheme === 'pearl';
  const isFinalCard = slideIndex === 4;

  const studyStreak = activityStreaks?.study;
  const sleepStreak = activityStreaks?.sleep;

  const kairaMessage = (() => {
    switch (slideIndex) {
      case 0:
        return review.kairaIntroLine;
      case 1:
        return review.sleep.nightsLogged > 0
          ? `Recovery drives focus. You logged ${review.sleep.nightsLogged} ${
              review.sleep.nightsLogged === 1 ? 'night' : 'nights'
            } averaging ${formatMinutesHm(review.sleep.averageMinutesPerNight)}.`
          : 'No sleep logs added for this week yet. Tracking sleep shows how rest shapes your focus.';
      case 2:
        return review.topActivity
          ? `${review.topActivity.label} led this week at ${review.topActivity.formattedValue}. Every activity keeps its own real unit.`
          : 'Log study blocks, sleep, check-offs, counters, or routines to build your visual deck.';
      case 3:
        return review.consistency.mostConsistentHabit
          ? `Steady follow-through beats sprints—${review.consistency.mostConsistentHabit.label} led your week.`
          : 'Daily rhythm builds one clean check-in at a time.';
      case 4:
        return review.kairaSignOffLine;
    }
  })();

  const cardMomentum = (() => {
    switch (slideIndex) {
      case 0: {
        const down = review.study.comparison.direction === 'down' || review.study.totalMinutes === 0;
        if (down) {
          return {
            mood: 'improve' as const,
            title: review.study.totalMinutes === 0 ? 'Fresh Start Ahead' : 'Room to Rebuild Momentum',
            message:
              review.study.totalMinutes === 0
                ? 'Start with one quiet 25-minute morning focus block to set your weekly curve moving.'
                : `Study eased ${
                    review.study.comparison.pctChange ? `${Math.abs(review.study.comparison.pctChange)}%` : 'a bit'
                  } vs last week—locking one early morning session boosts consistency.`,
          };
        }
        return {
          mood: 'morning' as const,
          title: 'Bright Morning Momentum',
          message:
            review.study.comparison.status === 'new'
              ? `Strong start: ${formatMinutesHm(review.study.totalMinutes)} logged across ${review.study.daysStudied} active days.`
              : `Focused output climbed ${review.study.comparison.shortBadge} across ${review.study.daysStudied} active days.`,
        };
      }
      case 1: {
        const lowSleep =
          review.sleep.nightsLogged === 0 ||
          review.sleep.comparison.direction === 'down' ||
          review.sleep.averageMinutesPerNight < 405;
        if (lowSleep) {
          return {
            mood: 'improve' as const,
            title: review.sleep.nightsLogged === 0 ? 'Track Recovery Nights' : 'Lift Nightly Recovery',
            message:
              review.sleep.nightsLogged === 0
                ? 'Logging sleep tonight unlocks your recovery curve and morning energy balance.'
                : `Averaging ${formatMinutesHm(review.sleep.averageMinutesPerNight)}—moving wind-down 25 minutes earlier lifts focus clarity.`,
          };
        }
        return {
          mood: 'morning' as const,
          title: 'Restored Morning Readiness',
          message: `Solid ${formatMinutesHm(review.sleep.averageMinutesPerNight)} nightly average across ${review.sleep.nightsLogged} ${
            review.sleep.nightsLogged === 1 ? 'night' : 'nights'
          } powers steady daytime output.`,
        };
      }
      case 2: {
        const topDown = !review.topActivity || review.topActivity.comparison.direction === 'down';
        if (topDown) {
          return {
            mood: 'improve' as const,
            title: review.topActivity ? 'Steady Growth Next Week' : 'Build Your Habit Base',
            message: review.topActivity
              ? `${review.topActivity.label} dipped ${review.topActivity.comparison.shortBadge}—one quick mid-week check-in helps close the gap.`
              : 'Track a check-off, counter, or routine habit on Desk to highlight your wins here.',
          };
        }
        return {
          mood: 'morning' as const,
          title: 'Strong Activity Highlights',
          message: `${review.topActivity!.label} set the pace at ${review.topActivity!.formattedValue} with clean progress.`,
        };
      }
      case 3: {
        const lowConsistency =
          review.consistency.comparison.direction === 'down' || review.consistency.goalRatePct < 55;
        if (lowConsistency) {
          return {
            mood: 'improve' as const,
            title: 'Grow Daily Follow-Through',
            message: `Goal pace landed at ${review.consistency.goalRatePct}%—one morning anchor habit makes streaks easier to hold.`,
          };
        }
        return {
          mood: 'morning' as const,
          title: 'Consistent Morning Rhythm',
          message: `You hit ${review.consistency.overallGoalDaysHit} of ${review.consistency.totalScheduledDays} scheduled days (${review.consistency.goalRatePct}% pace).`,
        };
      }
      case 4: {
        const dipped =
          !review.hasAnyActivity ||
          (review.study.comparison.direction === 'down' && review.consistency.goalRatePct < 55);
        if (dipped) {
          return {
            mood: 'improve' as const,
            title: 'Next Week Growth Plan',
            message: 'Lighter weeks clear space to reset—pick one morning block and one habit to restart strong.',
          };
        }
        return {
          mood: 'morning' as const,
          title: 'Week Wrapped Strong',
          message: `${review.weekLabel} closed with real forward rhythm across your study and habits.`,
        };
      }
    }
  })();

  const handleNext = () => {
    playDeskClick();
    if (slideIndex < 4) {
      const next = (slideIndex + 1) as ReviewSlideIndex;
      if (next === 4) {
        playEarnedChime();
      }
      setSlideIndex(next);
      return;
    }
    playEarnedChime();
    onFinish?.(review);
    onClose();
  };

  const handleBack = () => {
    if (slideIndex === 0) return;
    playDeskClick();
    setSlideIndex((prev) => (prev - 1) as ReviewSlideIndex);
  };

  const handleSkip = () => {
    playDeskClick();
    onFinish?.(review);
    onClose();
  };

  const slideTitles: Record<ReviewSlideIndex, string> = {
    0: 'Focused Study Rhythm',
    1: 'Restorative Sleep Balance',
    2: 'Top Activities & Habits',
    3: 'Consistency & Goal Pace',
    4: "Kaira's Weekly Summary",
  };

  const slideKickers: Record<ReviewSlideIndex, string> = {
    0: '01. Focus Output',
    1: '02. Recovery Window',
    2: '03. Native Metrics',
    3: '04. Daily Habit Pulse',
    4: '05. Week Archive Card',
  };

  const perDayStudyTarget =
    review.study.weekdayGoalDays > 0 && review.study.weeklyTargetMinutes > 0
      ? Math.round(review.study.weeklyTargetMinutes / review.study.weekdayGoalDays)
      : 180;

  return (
    <div
      data-preserve-dark={isPearl ? undefined : 'true'}
      role="dialog"
      aria-modal="true"
      aria-labelledby="weekly-review-modal-heading"
      className={`fixed inset-0 z-[88] flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto lg:overflow-hidden ${
        isPearl ? 'bg-[#fbf7f9]/95 text-[#1f0e19]' : 'bg-[#050708]/95 text-zinc-100'
      } backdrop-blur-md`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Layered Story Deck Wrapper */}
      <div className="relative w-full max-w-6xl my-auto">
        <div
          aria-hidden="true"
          className={`hidden md:block absolute -inset-x-2.5 top-2.5 -bottom-2 rounded-3xl border pointer-events-none ${
            isPearl
              ? 'bg-[#f4e7ee]/65 border-[#dfbfd0]'
              : 'bg-[#09120e]/70 border-emerald-500/15'
          }`}
        />

        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.18, ease: [0.16, 1, 0.3, 1] }}
          onClick={(e) => e.stopPropagation()}
          className={`relative w-full rounded-2xl border overflow-hidden ${
            isPearl
              ? 'bg-[#ffffff] border-[#d8b8c9] shadow-[0_24px_70px_rgba(136,19,55,0.16)]'
              : 'bg-[#0a100d] border-zinc-800 shadow-[0_24px_80px_rgba(0,0,0,0.9)]'
          }`}
        >
          {/* Interactive 5-Card Story Progress Segments */}
          <div
            className={`px-4 pt-2.5 pb-2 flex items-center gap-2 border-b ${
              isPearl ? 'bg-[#fdf9fb] border-[#eedbe4]' : 'bg-[#070b09] border-zinc-800/80'
            }`}
            aria-label="Weekly review story cards"
          >
            {Array.from({ length: TOTAL_SLIDES }).map((_, idx) => {
              const sIdx = idx as ReviewSlideIndex;
              const isPastOrCurrent = idx <= slideIndex;
              const isCurrent = idx === slideIndex;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    setSlideIndex(sIdx);
                  }}
                  aria-label={`Jump to card ${idx + 1}: ${slideTitles[sIdx]}`}
                  aria-current={isCurrent ? 'step' : undefined}
                  className="flex-1 py-1 cursor-pointer group focus-visible:outline-none"
                >
                  <span
                    className={`block h-1.5 w-full rounded-full transition-colors ${
                      isPastOrCurrent
                        ? isPearl
                          ? 'bg-[#be123c]'
                          : 'bg-emerald-400'
                        : isPearl
                        ? 'bg-[#e7d4de] group-hover:bg-[#d5b3c4]'
                        : 'bg-zinc-800 group-hover:bg-zinc-700'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            {/* Left Stage: Kaira Static Full-Body Portrait + Speech Card Dock Below (Always Visible) */}
            <div
              className={`lg:col-span-5 flex flex-col justify-between bg-gradient-to-b from-[#fdf9f8] via-[#f9eff1] to-[#f3e3e7] border-b lg:border-b-0 lg:border-r ${
                isPearl ? 'border-[#e8d5df]' : 'border-zinc-800/70'
              }`}
            >
              {/* Top Companion Identity */}
              <div className="flex items-center justify-between gap-2 px-4 pt-3 text-[11px] font-mono tabular-nums text-[#6d4558]">
                <span className="font-semibold tracking-wide text-[#3a2030]">
                  Kaira · Study Companion
                </span>
                <span>
                  {String(slideIndex + 1).padStart(2, '0')} / 0{TOTAL_SLIDES}
                </span>
              </div>

              {/* Static Full-Body Consistent Portrait (Zero Zoom / Zero Bobbing / Never Fades Out) */}
              <div className="flex-1 flex items-center justify-center px-3 py-1 min-h-0">
                {!imgFailed ? (
                  <img
                    src={KAIRA_PORTRAIT_URL}
                    referrerPolicy="no-referrer"
                    alt="Kaira with dark ponytail, off-shoulder cream jacket over black sporty top and black athletic shorts, holding a tablet and coffee"
                    onError={() => setImgFailed(true)}
                    className="w-auto h-[250px] sm:h-[290px] lg:h-[360px] max-w-full object-contain select-none"
                  />
                ) : (
                  <div className="w-full py-12 flex flex-col items-center justify-center text-center text-[#3a2030]">
                    <Sparkles className="w-8 h-8 text-[#be123c] mb-2" />
                    <p className="text-base font-semibold">Kaira</p>
                    <p className="text-xs text-[#6d4558] mt-1">Weekly Review Companion</p>
                  </div>
                )}
              </div>

              {/* Clean Spoken Quote Card Beneath Portrait (Never Covers Her Outfit or Face) */}
              <div
                className={`mx-3.5 mb-3.5 px-3.5 py-2.5 rounded-xl border space-y-0.5 ${
                  isPearl
                    ? 'bg-[#ffffff]/92 border-[#dfc3d1] text-[#1f0e19] shadow-xs'
                    : 'bg-[#101614]/94 border-zinc-800/90 text-zinc-100 shadow-md'
                }`}
              >
                <p
                  className={`text-[10.5px] font-mono font-semibold ${
                    isPearl ? 'text-[#be123c]' : 'text-emerald-300'
                  }`}
                >
                  {isFinalCard ? "Kaira's note" : 'Kaira says'}
                </p>
                <p className="text-xs sm:text-[13px] leading-snug font-medium text-pretty min-h-[2.7em]">
                  &ldquo;
                  <TypewriterText
                    text={kairaMessage}
                    speedMs={15}
                    reduceMotion={reduceMotion}
                    cursorColorClass={isPearl ? 'bg-[#be123c]' : 'bg-emerald-300'}
                  />
                  &rdquo;
                </p>
              </div>
            </div>

            {/* Right Stage: Compact Zero-Scroll Visual Cards + Controls */}
            <div className="lg:col-span-7 p-4 sm:p-5 flex flex-col justify-between gap-2.5">
              {/* Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div
                    className={`flex flex-wrap items-center gap-1.5 text-[11px] font-mono ${
                      isPearl ? 'text-[#6d4558]' : 'text-zinc-400'
                    }`}
                  >
                    <span
                      className={
                        isPearl ? 'text-[#be123c] font-semibold' : 'text-emerald-400 font-semibold'
                      }
                    >
                      {slideKickers[slideIndex]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{review.weekLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{review.isPreview ? 'Live Preview' : 'Completed Week'}</span>
                  </div>
                  <h2
                    id="weekly-review-modal-heading"
                    className={`font-display text-xl sm:text-2xl font-bold tracking-tight text-balance ${
                      isPearl ? 'text-[#1f0e19]' : 'text-white'
                    }`}
                  >
                    {slideTitles[slideIndex]}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    onClose();
                  }}
                  aria-label="Close Weekly Review"
                  className={`min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-xl border transition-colors cursor-pointer shrink-0 ${
                    isPearl
                      ? 'bg-[#fdf8fa] border-[#e6d3dc] text-[#523346] hover:text-[#1f0e19] hover:border-[#be123c]'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white hover:border-zinc-600'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Dynamic Morning / Growth-Coaching Visual Banner */}
              <CardMomentumBanner
                bannerKey={`${review.id}_${slideIndex}`}
                mood={cardMomentum.mood}
                title={cardMomentum.title}
                message={cardMomentum.message}
                isPearl={isPearl}
                reduceMotion={reduceMotion}
              />

              {/* Active Card Content */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={slideIndex}
                  initial={reduceMotion ? false : { opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, x: -6 }}
                  transition={{ duration: reduceMotion ? 0 : 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="flex-1 flex flex-col justify-center space-y-2.5"
                >
                  {slideIndex === 0 && (
                    <div className="space-y-2.5">
                      <div
                        className={`p-3.5 sm:p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                          isPearl ? 'bg-[#fdf8fa] border-[#e6d3dc]' : 'bg-zinc-900/65 border-zinc-800'
                        }`}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <CircularGoalRing
                            pct={review.study.pctOfTarget}
                            colorHex={isPearl ? '#059669' : '#34d399'}
                            trackHex={isPearl ? '#e7d5df' : '#27272a'}
                            size={70}
                            strokeWidth={7}
                            label={`${review.study.pctOfTarget}%`}
                            sublabel="goal"
                            isPearl={isPearl}
                            reduceMotion={reduceMotion}
                          />
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-2 text-xs font-medium">
                              <span className="inline-flex items-center gap-1">
                                <BookOpen
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    isPearl ? 'text-[#059669]' : 'text-emerald-400'
                                  }`}
                                />
                                <span className={isPearl ? 'text-[#523346]' : 'text-zinc-300'}>
                                  Total focused study
                                </span>
                              </span>
                              {studyStreak && (
                                <ActivityStreakButton
                                  currentStreak={studyStreak.currentStreak}
                                  highestStreak={studyStreak.highestStreak}
                                  unit={studyStreak.unit}
                                  activityName="Study"
                                  isPearl={isPearl}
                                  compact
                                  alignPopover="left"
                                />
                              )}
                            </div>
                            <p className="text-2xl sm:text-[1.7rem] font-mono font-bold tracking-tight tabular-nums">
                              {formatMinutesHm(review.study.totalMinutes)}
                            </p>
                            <ComparisonNote comparison={review.study.comparison} isPearl={isPearl} />
                          </div>
                        </div>

                        <div
                          className={`grid grid-cols-2 sm:flex sm:flex-col gap-2.5 pt-2.5 sm:pt-0 sm:pl-4 border-t sm:border-t-0 sm:border-l text-xs ${
                            isPearl ? 'border-[#e6d3dc]' : 'border-zinc-800'
                          }`}
                        >
                          <div>
                            <span className={isPearl ? 'text-[#6d4558]' : 'text-zinc-400'}>
                              Days studied
                            </span>
                            <p className="font-mono font-bold text-sm mt-0.5 tabular-nums">
                              {review.study.daysStudied} of {review.study.elapsedDays}
                            </p>
                          </div>
                          <div>
                            <span className={isPearl ? 'text-[#6d4558]' : 'text-zinc-400'}>
                              {review.isPreview
                                ? `Avg / day (${review.study.elapsedDays}d)`
                                : 'Avg / day (7-day)'}
                            </span>
                            <p className="font-mono font-bold text-sm mt-0.5 tabular-nums">
                              {formatMinutesHm(review.study.averageMinutesPerDay)}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div
                        className={`p-3.5 rounded-2xl border space-y-2 ${
                          isPearl ? 'bg-[#ffffff] border-[#e6d3dc]' : 'bg-zinc-900/45 border-zinc-800'
                        }`}
                      >
                        {Array.isArray(review.dailyStudyMinutes) &&
                          review.dailyStudyMinutes.length === 7 && (
                            <WeeklyStudyBarChart
                              dailyMinutes={review.dailyStudyMinutes}
                              targetMinutesPerDay={perDayStudyTarget}
                              elapsedDays={review.study.elapsedDays}
                              isPreview={review.isPreview}
                              isPearl={isPearl}
                              reduceMotion={reduceMotion}
                            />
                          )}

                        <div className="pt-1.5 border-t border-current/10">
                          <LabeledProgressBar
                            label={review.study.progressBarLabel}
                            pct={review.study.pctOfTarget}
                            rightText={`${review.study.pctOfTarget}%`}
                            colorHex={isPearl ? '#059669' : '#34d399'}
                            isPearl={isPearl}
                            reduceMotion={reduceMotion}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {slideIndex === 1 && (
                    <div className="space-y-2.5">
                      <div
                        className={`p-3.5 sm:p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                          isPearl ? 'bg-[#fdf8fa] border-[#e6d3dc]' : 'bg-zinc-900/65 border-zinc-800'
                        }`}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <CircularGoalRing
                            pct={review.sleep.pctOfTarget}
                            colorHex={isPearl ? '#0284c7' : '#38bdf8'}
                            trackHex={isPearl ? '#e7d5df' : '#27272a'}
                            size={70}
                            strokeWidth={7}
                            label={`${review.sleep.pctOfTarget}%`}
                            sublabel="of 8h"
                            isPearl={isPearl}
                            reduceMotion={reduceMotion}
                          />
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-2 text-xs font-medium">
                              <span className="inline-flex items-center gap-1">
                                <Moon
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    isPearl ? 'text-[#0284c7]' : 'text-sky-400'
                                  }`}
                                />
                                <span className={isPearl ? 'text-[#523346]' : 'text-zinc-300'}>
                                  Average per night
                                </span>
                              </span>
                              {sleepStreak && (
                                <ActivityStreakButton
                                  currentStreak={sleepStreak.currentStreak}
                                  highestStreak={sleepStreak.highestStreak}
                                  unit={sleepStreak.unit}
                                  activityName="Sleep"
                                  isPearl={isPearl}
                                  compact
                                  alignPopover="left"
                                />
                              )}
                            </div>
                            <p className="text-2xl sm:text-[1.7rem] font-mono font-bold tracking-tight tabular-nums">
                              {review.sleep.nightsLogged > 0
                                ? formatMinutesHm(review.sleep.averageMinutesPerNight)
                                : 'No logs'}
                            </p>
                            <ComparisonNote comparison={review.sleep.comparison} isPearl={isPearl} />
                          </div>
                        </div>

                        <div
                          className={`grid grid-cols-2 sm:flex sm:flex-col gap-2.5 pt-2.5 sm:pt-0 sm:pl-4 border-t sm:border-t-0 sm:border-l text-xs ${
                            isPearl ? 'border-[#e6d3dc]' : 'border-zinc-800'
                          }`}
                        >
                          <div>
                            <span className={isPearl ? 'text-[#6d4558]' : 'text-zinc-400'}>
                              Total sleep
                            </span>
                            <p className="font-mono font-bold text-sm mt-0.5 tabular-nums">
                              {review.sleep.nightsLogged > 0
                                ? formatMinutesHm(review.sleep.totalMinutes)
                                : '0m'}
                            </p>
                          </div>
                          <div>
                            <span className={isPearl ? 'text-[#6d4558]' : 'text-zinc-400'}>
                              Nights logged
                            </span>
                            <p className="font-mono font-bold text-sm mt-0.5 tabular-nums">
                              {review.sleep.nightsLogged} of {review.study.elapsedDays}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div
                        className={`p-3.5 rounded-2xl border space-y-2 ${
                          isPearl ? 'bg-[#ffffff] border-[#e6d3dc]' : 'bg-zinc-900/45 border-zinc-800'
                        }`}
                      >
                        {Array.isArray(review.dailySleepMinutes) &&
                          review.dailySleepMinutes.length === 7 && (
                            <WeeklySleepWaveChart
                              dailySleepMinutes={review.dailySleepMinutes}
                              targetMinutesPerNight={review.sleep.targetMinutesPerNight}
                              elapsedDays={review.study.elapsedDays}
                              isPreview={review.isPreview}
                              isPearl={isPearl}
                              reduceMotion={reduceMotion}
                            />
                          )}

                        <div className="pt-1.5 border-t border-current/10 space-y-1">
                          <LabeledProgressBar
                            label={review.sleep.progressBarLabel}
                            pct={review.sleep.pctOfTarget}
                            rightText={
                              review.sleep.nightsLogged > 0
                                ? `${formatMinutesHm(review.sleep.averageMinutesPerNight)} / ${formatMinutesHm(
                                    review.sleep.targetMinutesPerNight
                                  )}`
                                : 'No sleep logged'
                            }
                            colorHex={isPearl ? '#0284c7' : '#38bdf8'}
                            isPearl={isPearl}
                            reduceMotion={reduceMotion}
                          />
                          <p className={`text-[10.5px] ${isPearl ? 'text-[#6d4558]' : 'text-zinc-400'}`}>
                            Overnight sleep stays attached to its assigned local date cleanly.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {slideIndex === 2 && (
                    <div className="space-y-2">
                      {review.topActivities.length > 0 ? (
                        <>
                          {review.topActivity && (
                            <p
                              className={`text-[11.5px] font-medium ${
                                isPearl ? 'text-[#523346]' : 'text-zinc-300'
                              }`}
                            >
                              Leading highlight ·{' '}
                              <strong className={isPearl ? 'text-[#1f0e19]' : 'text-white'}>
                                {review.topActivity.label}
                              </strong>{' '}
                              ({review.topActivity.formattedValue})
                            </p>
                          )}
                          <div className="space-y-2">
                            {review.topActivities.map((item, idx) => (
                              <ActivitySpotlightCard
                                key={item.id}
                                item={item}
                                rank={idx + 1}
                                isPearl={isPearl}
                                reduceMotion={reduceMotion}
                                streakStats={activityStreaks?.[item.id]}
                              />
                            ))}
                          </div>
                        </>
                      ) : (
                        <div
                          className={`p-6 rounded-2xl border text-center space-y-1.5 ${
                            isPearl ? 'bg-[#fdf8fa] border-[#e6d3dc]' : 'bg-zinc-900/70 border-zinc-800'
                          }`}
                        >
                          <p className="text-sm font-semibold">No activity logs recorded this week</p>
                          <p className={`text-xs ${isPearl ? 'text-[#6d4558]' : 'text-zinc-400'}`}>
                            Log study sessions, sleep, check-offs, counters, or sub-habits on Desk to populate your top cards.
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {slideIndex === 3 && (
                    <div className="space-y-2.5">
                      <div
                        className={`p-3.5 sm:p-4 rounded-2xl border space-y-3 ${
                          isPearl ? 'bg-[#fdf8fa] border-[#e6d3dc]' : 'bg-zinc-900/65 border-zinc-800'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3.5">
                            <CircularGoalRing
                              pct={review.consistency.goalRatePct}
                              colorHex={isPearl ? '#be123c' : '#fbbf24'}
                              trackHex={isPearl ? '#e7d5df' : '#27272a'}
                              size={64}
                              strokeWidth={6}
                              label={`${review.consistency.goalRatePct}%`}
                              sublabel="pace"
                              isPearl={isPearl}
                              reduceMotion={reduceMotion}
                            />
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-1.5 text-xs font-medium">
                                <Flame
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    isPearl ? 'text-[#be123c]' : 'text-amber-400'
                                  }`}
                                />
                                <span className={isPearl ? 'text-[#523346]' : 'text-zinc-300'}>
                                  Weekly goal follow-through
                                </span>
                              </div>
                              <p className="text-xl sm:text-2xl font-mono font-bold tabular-nums">
                                {review.consistency.overallGoalDaysHit} of{' '}
                                {review.consistency.totalScheduledDays} days
                              </p>
                              <ComparisonNote
                                comparison={review.consistency.comparison}
                                isPearl={isPearl}
                              />
                            </div>
                          </div>
                        </div>

                        {Array.isArray(review.dailyGoalStatus) &&
                          review.dailyGoalStatus.length === 7 && (
                            <div className="pt-2 border-t border-current/10">
                              <div className="grid grid-cols-7 gap-1.5">
                                {review.dailyGoalStatus.map((status, idx) => {
                                  const isHit = status === 'hit';
                                  const isPartial = status === 'partial';
                                  const isRest = status === 'rest';
                                  return (
                                    <motion.div
                                      key={WEEKDAY_SHORT[idx]}
                                      initial={reduceMotion ? false : { opacity: 0, y: 5 }}
                                      animate={{ opacity: 1, y: 0 }}
                                      transition={{
                                        duration: reduceMotion ? 0 : 0.2,
                                        delay: reduceMotion ? 0 : idx * 0.04,
                                      }}
                                      className="flex flex-col items-center gap-1"
                                    >
                                      <span
                                        className={`w-8 h-8 rounded-lg border flex items-center justify-center text-xs font-mono font-semibold ${
                                          isHit
                                            ? isPearl
                                              ? 'bg-[#059669] border-[#059669] text-white'
                                              : 'bg-emerald-400 border-emerald-400 text-zinc-950'
                                            : isPartial
                                            ? isPearl
                                              ? 'bg-[#fffbeb] border-[#f59e0b]/60 text-[#92400e]'
                                              : 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                                            : isRest
                                            ? isPearl
                                              ? 'bg-[#f4e8ee] border-[#dcc3cf] text-[#6d4558]'
                                              : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                                            : isPearl
                                            ? 'bg-[#ffffff] border-[#e7d4de] text-[#a58696]'
                                            : 'bg-zinc-950 border-zinc-800 text-zinc-600'
                                        }`}
                                        title={`${WEEKDAY_SHORT[idx]}: ${
                                          isHit
                                            ? 'Goal met'
                                            : isPartial
                                            ? 'Activity logged'
                                            : isRest
                                            ? 'Rest day'
                                            : 'No logs'
                                        }`}
                                      >
                                        {isHit ? (
                                          <Check className="w-3.5 h-3.5" />
                                        ) : isRest ? (
                                          <Moon className="w-3 h-3" />
                                        ) : isPartial ? (
                                          '½'
                                        ) : (
                                          '—'
                                        )}
                                      </span>
                                      <span
                                        className={`text-[10px] font-mono ${
                                          isPearl ? 'text-[#6d4558]' : 'text-zinc-400'
                                        }`}
                                      >
                                        {WEEKDAY_TINY[idx]}
                                      </span>
                                    </motion.div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                        <LabeledProgressBar
                          label={review.consistency.progressBarLabel}
                          pct={review.consistency.goalRatePct}
                          rightText={`${review.consistency.goalRatePct}%`}
                          colorHex={isPearl ? '#be123c' : '#fbbf24'}
                          isPearl={isPearl}
                          reduceMotion={reduceMotion}
                        />
                      </div>

                      {review.consistency.mostConsistentHabit ? (
                        <div className="space-y-1.5">
                          <p
                            className={`text-[11.5px] font-medium ${
                              isPearl ? 'text-[#523346]' : 'text-zinc-300'
                            }`}
                          >
                            Most Consistent Habit
                          </p>
                          <ActivitySpotlightCard
                            item={review.consistency.mostConsistentHabit}
                            rank={1}
                            isPearl={isPearl}
                            reduceMotion={reduceMotion}
                            streakStats={activityStreaks?.[review.consistency.mostConsistentHabit.id]}
                          />
                        </div>
                      ) : (
                        <div
                          className={`p-3 rounded-xl border text-xs ${
                            isPearl
                              ? 'bg-[#fdf8fa] border-[#e6d3dc] text-[#523346]'
                              : 'bg-zinc-900/70 border-zinc-800 text-zinc-400'
                          }`}
                        >
                          No custom habits were logged this week. Log any check-off, counter, timed, or routine habit to highlight your steadiness here.
                        </div>
                      )}
                    </div>
                  )}

                  {slideIndex === 4 && (
                    <div className="space-y-3">
                      <div
                        className={`p-4 rounded-2xl border space-y-3.5 ${
                          isPearl
                            ? 'bg-gradient-to-br from-[#fff8fb] to-[#fdf1f6] border-[#dfb8ca]'
                            : 'bg-gradient-to-br from-[#0e1914] to-[#0b100e] border-emerald-500/25'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <p
                              className={`text-[11px] font-mono font-semibold ${
                                isPearl ? 'text-[#be123c]' : 'text-emerald-300'
                              }`}
                            >
                              {review.weekLabel}
                            </p>
                            <p className="text-sm sm:text-base font-medium leading-snug text-pretty">
                              <TypewriterText
                                text={review.kairaSummaryLine}
                                speedMs={14}
                                reduceMotion={reduceMotion}
                                cursorColorClass={isPearl ? 'bg-[#be123c]' : 'bg-emerald-400'}
                              />
                            </p>
                          </div>
                          <CircularGoalRing
                            pct={review.consistency.goalRatePct}
                            colorHex={isPearl ? '#be123c' : '#34d399'}
                            trackHex={isPearl ? '#e7d5df' : '#1f2926'}
                            size={58}
                            strokeWidth={5.5}
                            label={`${review.consistency.goalRatePct}%`}
                            isPearl={isPearl}
                            reduceMotion={reduceMotion}
                          />
                        </div>

                        <div
                          className={`grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t text-xs ${
                            isPearl ? 'border-[#e6ccd9]' : 'border-white/10'
                          }`}
                        >
                          <div className="space-y-1">
                            <span className={isPearl ? 'text-[#6d4558]' : 'text-zinc-400'}>
                              Study
                            </span>
                            <p className="font-mono font-bold text-sm sm:text-base tabular-nums">
                              {formatMinutesHm(review.study.totalMinutes)}
                            </p>
                            {studyStreak && (
                              <ActivityStreakButton
                                currentStreak={studyStreak.currentStreak}
                                highestStreak={studyStreak.highestStreak}
                                unit={studyStreak.unit}
                                activityName="Study"
                                isPearl={isPearl}
                                compact
                                alignPopover="left"
                              />
                            )}
                          </div>
                          <div className="space-y-1">
                            <span className={isPearl ? 'text-[#6d4558]' : 'text-zinc-400'}>
                              Sleep Avg
                            </span>
                            <p className="font-mono font-bold text-sm sm:text-base tabular-nums">
                              {review.sleep.nightsLogged > 0
                                ? formatMinutesHm(review.sleep.averageMinutesPerNight)
                                : 'No logs'}
                            </p>
                            {sleepStreak && (
                              <ActivityStreakButton
                                currentStreak={sleepStreak.currentStreak}
                                highestStreak={sleepStreak.highestStreak}
                                unit={sleepStreak.unit}
                                activityName="Sleep"
                                isPearl={isPearl}
                                compact
                                alignPopover="left"
                              />
                            )}
                          </div>
                          <div className="space-y-1">
                            <span className={isPearl ? 'text-[#6d4558]' : 'text-zinc-400'}>
                              Top Highlight
                            </span>
                            <p className="font-semibold text-xs sm:text-sm mt-0.5 truncate">
                              {review.topActivity ? review.topActivity.label : '—'}
                            </p>
                            {review.topActivity && activityStreaks?.[review.topActivity.id] && (
                              <ActivityStreakButton
                                currentStreak={activityStreaks[review.topActivity.id].currentStreak}
                                highestStreak={activityStreaks[review.topActivity.id].highestStreak}
                                unit={activityStreaks[review.topActivity.id].unit}
                                activityName={review.topActivity.label}
                                isPearl={isPearl}
                                compact
                                alignPopover="left"
                              />
                            )}
                          </div>
                          <div className="space-y-1">
                            <span className={isPearl ? 'text-[#6d4558]' : 'text-zinc-400'}>
                              Goal Days
                            </span>
                            <p className="font-mono font-bold text-sm sm:text-base tabular-nums">
                              {review.consistency.overallGoalDaysHit}/
                              {review.consistency.totalScheduledDays}
                            </p>
                          </div>
                        </div>
                      </div>

                      <p
                        className={`text-[11.5px] leading-snug ${
                          isPearl ? 'text-[#523346]' : 'text-zinc-400'
                        }`}
                      >
                        {review.isPreview
                          ? 'Live preview of your active week. Your permanent card saves automatically after Sunday.'
                          : 'Saved in your Weekly Review archive. Deleting any review card keeps all activity logs, habits, XP, and streaks intact.'}
                      </p>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>

              {/* Footer Controls: Back / Skip / Close / Next */}
              <div
                className={`flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t ${
                  isPearl ? 'border-[#eedbe4]' : 'border-zinc-800/80'
                }`}
              >
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={slideIndex === 0}
                    onClick={handleBack}
                    className={`min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 ${
                      isPearl
                        ? 'bg-[#ffffff] border-[#dfc5d2] text-[#3a2030] hover:border-[#be123c]'
                        : 'bg-zinc-900 border-zinc-700 text-zinc-200 hover:border-zinc-500'
                    }`}
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSkip}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isPearl
                        ? 'text-[#6d4558] hover:text-[#1f0e19] hover:bg-[#f5ebf0]'
                        : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900'
                    }`}
                  >
                    Skip
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      onClose();
                    }}
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isPearl
                        ? 'bg-[#ffffff] border-[#dfc5d2] text-[#523346] hover:text-[#1f0e19]'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:text-white'
                    }`}
                  >
                    Close
                  </button>

                  <button
                    type="button"
                    onClick={handleNext}
                    className={`min-h-[36px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isPearl
                        ? 'bg-[#be123c] hover:bg-[#9f1239] text-white'
                        : 'bg-emerald-400 hover:bg-emerald-300 text-zinc-950'
                    }`}
                  >
                    <span>{isFinalCard ? 'Finish Review' : 'Next'}</span>
                    {!isFinalCard && <ArrowRight className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
};
