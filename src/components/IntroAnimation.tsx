import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { playDeskClick, playIntroSound, stopIntroSound } from '../lib/audioAlert';
import {
  ALL_STUDY_GAME_MODE_IDS,
  STUDY_MODE_META,
  StudyGameModeId,
} from '../lib/studyGameModes';
import { TimeCoreLogo } from './TimeCoreLogo';

interface IntroAnimationProps {
  onComplete?: () => void;
  forceShow?: boolean;
  autoShowOnMount?: boolean;
  isPearlTheme?: boolean;
  activeGameMode?: StudyGameModeId;
}

type IntroPhase = 'init' | 'cycle' | 'reveal' | 'messages' | 'ready';

interface WordmarkParts {
  primary: string;
  accent: string;
  fullText: string;
  sizeClass: string;
}

const GAME_WORDMARKS: Record<StudyGameModeId, WordmarkParts> = {
  bank: {
    primary: 'BANK',
    accent: 'game',
    fullText: 'BANKgame',
    sizeClass: 'text-4xl sm:text-5xl tracking-[0.08em]',
  },
  active_recall: {
    primary: 'ACTIVE ',
    accent: 'recall',
    fullText: 'ACTIVE recall',
    sizeClass: 'text-3xl sm:text-5xl tracking-[0.07em]',
  },
  spaced_repetition: {
    primary: 'SPACED ',
    accent: 'repetition',
    fullText: 'SPACED repetition',
    sizeClass: 'text-2xl sm:text-4xl tracking-[0.06em]',
  },
  pomodoro: {
    primary: 'POMODORO ',
    accent: 'mode',
    fullText: 'POMODORO mode',
    sizeClass: 'text-3xl sm:text-5xl tracking-[0.07em]',
  },
  kaizen: {
    primary: 'KAIZEN ',
    accent: 'mode',
    fullText: 'KAIZEN mode',
    sizeClass: 'text-4xl sm:text-5xl tracking-[0.08em]',
  },
  hansei: {
    primary: 'HANSEI ',
    accent: 'reflection',
    fullText: 'HANSEI reflection',
    sizeClass: 'text-2xl sm:text-4xl tracking-[0.06em]',
  },
};

const ROTATING_PHRASES = [
  'TIME IS YOUR CURRENCY.',
  'DISCIPLINE > MOTIVATION.',
  'NO ZERO DAYS.',
  'SYSTEM ONLINE.',
  'PLAYER STATUS: EVOLVING.',
  'DAILY QUEST: IMPROVE YOURSELF.',
  'YOUR FUTURE IS BUILT TODAY.',
  '一歩ずつ',
  '継続は力なり',
  '自分を超えろ',
];

// Deterministic lightweight ambient star/dust coordinates (14 tiny particles, zero WebGL)
const AMBIENT_PARTICLES = [
  { x: 14, y: 22, size: 1.5, dur: '4.6s', delay: '0.1s' },
  { x: 24, y: 68, size: 1.5, dur: '5.1s', delay: '0.4s' },
  { x: 31, y: 34, size: 2, dur: '4.4s', delay: '0.8s' },
  { x: 42, y: 78, size: 1.5, dur: '5.0s', delay: '0.3s' },
  { x: 54, y: 18, size: 1.5, dur: '4.8s', delay: '0.6s' },
  { x: 63, y: 72, size: 2, dur: '5.2s', delay: '0.2s' },
  { x: 74, y: 28, size: 1.5, dur: '4.5s', delay: '0.9s' },
  { x: 82, y: 62, size: 1.5, dur: '4.9s', delay: '0.5s' },
  { x: 88, y: 40, size: 2, dur: '4.7s', delay: '1.1s' },
  { x: 18, y: 48, size: 1.5, dur: '5.3s', delay: '0.7s' },
  { x: 48, y: 84, size: 1.5, dur: '4.6s', delay: '1.2s' },
  { x: 69, y: 16, size: 1.5, dur: '5.0s', delay: '0.25s' },
  { x: 37, y: 14, size: 1.5, dur: '4.9s', delay: '0.95s' },
  { x: 79, y: 80, size: 1.5, dur: '4.4s', delay: '0.65s' },
];

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function pickPhraseSequence(): string[] {
  const corePool = [
    'TIME IS YOUR CURRENCY.',
    'DISCIPLINE > MOTIVATION.',
    'NO ZERO DAYS.',
    'YOUR FUTURE IS BUILT TODAY.',
    'DAILY QUEST: IMPROVE YOURSELF.',
  ];
  const jpPool = ['一歩ずつ', '継続は力なり', '自分を超えろ'];
  const pick = (arr: string[]) => arr[Math.floor(Math.random() * arr.length)];
  return [pick(corePool), pick(jpPool)];
}

function buildModeSequence(activeMode: StudyGameModeId): StudyGameModeId[] {
  const others = ALL_STUDY_GAME_MODE_IDS.filter((id) => id !== activeMode);
  return [...others, activeMode];
}

export const IntroAnimation: React.FC<IntroAnimationProps> = ({
  onComplete,
  forceShow = false,
  autoShowOnMount = true,
  isPearlTheme = false,
  activeGameMode = 'bank',
}) => {
  const [visible, setVisible] = useState(() => {
    if (forceShow) return true;
    return autoShowOnMount;
  });
  const [fading, setFading] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(prefersReducedMotion);
  const [phase, setPhase] = useState<IntroPhase>(() =>
    prefersReducedMotion() ? 'ready' : 'init'
  );
  const [cycleIndex, setCycleIndex] = useState(0);
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [sequenceKey, setSequenceKey] = useState(0);
  const [hasGlitchedOnce, setHasGlitchedOnce] = useState(false);

  const modeSequence = useMemo(
    () => buildModeSequence(activeGameMode),
    [activeGameMode]
  );

  const phraseQueue = useMemo(() => {
    void sequenceKey;
    return pickPhraseSequence();
  }, [sequenceKey]);

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  // Listen to live prefers-reduced-motion changes
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Replay whenever forceShow turns true
  useEffect(() => {
    if (forceShow) {
      const rm = prefersReducedMotion();
      setReducedMotion(rm);
      setFading(false);
      setCycleIndex(0);
      setPhraseIndex(0);
      setHasGlitchedOnce(false);
      setSequenceKey((k) => k + 1);
      setPhase(rm ? 'ready' : 'init');
      setVisible(true);
    }
  }, [forceShow]);

  // Play configured Intro Sound whenever intro appears and stop cleanly on cleanup
  useEffect(() => {
    if (!visible) return;
    playIntroSound();
    return () => {
      stopIntroSound();
    };
  }, [visible, sequenceKey]);

  // Orchestrate the ~5.6s multi-game startup sequence, ending locked on the selected mode
  useEffect(() => {
    if (!visible) return;
    if (reducedMotion) {
      setPhase('ready');
      return;
    }

    const timers: number[] = [];

    // Phase 2: Step through all non-active study game modes one by one (0..4, 380ms each)
    const cycleStartMs = 1050;
    const stepMs = 380;
    const otherCount = Math.max(0, modeSequence.length - 1);

    for (let i = 0; i < otherCount; i += 1) {
      timers.push(
        window.setTimeout(() => {
          setPhase('cycle');
          setCycleIndex(i);
        }, cycleStartMs + i * stepMs)
      );
    }

    // Phase 3: Lock onto the active selected game mode with brief glitch reveal
    const revealAtMs = cycleStartMs + otherCount * stepMs;
    timers.push(
      window.setTimeout(() => {
        setCycleIndex(modeSequence.length - 1);
        setPhase('reveal');
        setHasGlitchedOnce(true);
      }, revealAtMs)
    );

    // Phase 4: Rotating philosophy / motto messages while active mode holds
    const messagesAtMs = revealAtMs + 950;
    timers.push(
      window.setTimeout(() => {
        setPhase('messages');
        setPhraseIndex(0);
      }, messagesAtMs)
    );
    timers.push(window.setTimeout(() => setPhraseIndex(1), messagesAtMs + 820));

    // Phase 5: Settled welcome screen on active game mode
    timers.push(
      window.setTimeout(() => {
        setPhase('ready');
      }, messagesAtMs + 1680)
    );

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [visible, sequenceKey, reducedMotion, modeSequence.length]);

  const handleDismiss = useCallback(() => {
    if (fading) return;
    stopIntroSound();
    playDeskClick();
    setFading(true);
    window.setTimeout(() => {
      setVisible(false);
      setFading(false);
      try {
        sessionStorage.setItem('hasSeenDeskIntro', 'true');
      } catch {
        // ignore storage restriction
      }
      onCompleteRef.current?.();
    }, reducedMotion ? 80 : 240);
  }, [fading, reducedMotion]);

  // Allow Enter or Space to continue immediately from any phase
  useEffect(() => {
    if (!visible) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleDismiss();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [visible, handleDismiss]);

  if (!visible) return null;

  const isSettled = phase === 'ready' || reducedMotion;
  const isCycling = phase === 'cycle' && !reducedMotion;
  const displayedModeId: StudyGameModeId = isCycling
    ? modeSequence[Math.min(cycleIndex, modeSequence.length - 1)] || activeGameMode
    : activeGameMode;
  const displayedMeta = STUDY_MODE_META[displayedModeId] || STUDY_MODE_META.bank;
  const activeMeta = STUDY_MODE_META[activeGameMode] || STUDY_MODE_META.bank;
  const displayedWordmark = GAME_WORDMARKS[displayedModeId] || GAME_WORDMARKS.bank;

  const showWordmark = phase !== 'init' || reducedMotion;
  const currentPhrase =
    phraseQueue[Math.min(phraseIndex, phraseQueue.length - 1)] || ROTATING_PHRASES[0];

  return (
    <div
      data-preserve-dark={isPearlTheme ? undefined : 'true'}
      onClick={handleDismiss}
      role="dialog"
      aria-modal="true"
      aria-label={`${activeMeta.title} startup welcome screen. Click anywhere or press Enter to enter.`}
      className={`fixed inset-0 z-[90] flex flex-col items-center justify-center min-h-[100dvh] ${
        isPearlTheme ? 'bg-[#fbf7f9] text-[#2b1624]' : 'bg-[#060709] text-zinc-100'
      } cursor-pointer select-none overflow-hidden transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Faint Geometric Hairline Grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: isPearlTheme
            ? 'linear-gradient(to right, rgba(190,18,60,0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(190,18,60,0.045) 1px, transparent 1px)'
            : 'linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
          maskImage: 'radial-gradient(circle at center, black 18%, transparent 74%)',
          WebkitMaskImage: 'radial-gradient(circle at center, black 18%, transparent 74%)',
        }}
      />

      {/* Soft Scanlines Texture (dark mode only) */}
      {!isPearlTheme && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              'repeating-linear-gradient(to bottom, transparent 0px, transparent 2px, rgba(0,0,0,0.55) 3px)',
          }}
        />
      )}

      {/* Subtle Ambient Radial Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-1000"
        style={{
          background: isPearlTheme
            ? 'radial-gradient(circle at 50% 44%, rgba(225, 29, 72, 0.08) 0%, rgba(225, 29, 72, 0.02) 38%, transparent 70%)'
            : isSettled
            ? 'radial-gradient(circle at 50% 44%, rgba(16, 185, 129, 0.14) 0%, rgba(16, 185, 129, 0.03) 34%, transparent 66%)'
            : 'radial-gradient(circle at 50% 46%, rgba(16, 185, 129, 0.11) 0%, transparent 56%)',
        }}
      />

      {/* Phase 1 Single Vertical Scan Sweep (stops after completion) */}
      {!isSettled && (
        <div
          key={`scan-${sequenceKey}`}
          aria-hidden="true"
          className={`bankgame-scan-beam pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-transparent ${
            isPearlTheme ? 'via-rose-500/12' : 'via-emerald-400/10'
          } to-transparent`}
        />
      )}

      {/* Tiny Sparse Floating Particles (only active during intro sequence, stop cleanly once settled) */}
      {!isSettled && (
        <div key={`particles-${sequenceKey}`} aria-hidden="true" className="pointer-events-none absolute inset-0">
          {AMBIENT_PARTICLES.map((p, idx) => (
            <span
              key={idx}
              className={`bankgame-particle absolute rounded-full ${
                isPearlTheme ? 'bg-rose-400/45' : 'bg-emerald-300/60'
              }`}
              style={
                {
                  left: `${p.x}%`,
                  top: `${p.y}%`,
                  width: `${p.size}px`,
                  height: `${p.size}px`,
                  '--p-dur': p.dur,
                  '--p-delay': p.delay,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}

      {/* Subtle Corner System Reticles */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-5 sm:inset-8">
        <div className={`absolute top-0 left-0 w-4 h-4 border-t border-l ${isPearlTheme ? 'border-[#e6d3dc]' : 'border-zinc-800/90'}`} />
        <div className={`absolute top-0 right-0 w-4 h-4 border-t border-r ${isPearlTheme ? 'border-[#e6d3dc]' : 'border-zinc-800/90'}`} />
        <div className={`absolute bottom-0 left-0 w-4 h-4 border-b border-l ${isPearlTheme ? 'border-[#e6d3dc]' : 'border-zinc-800/90'}`} />
        <div className={`absolute bottom-0 right-0 w-4 h-4 border-b border-r ${isPearlTheme ? 'border-[#e6d3dc]' : 'border-zinc-800/90'}`} />
        <div className={`hidden sm:flex items-center justify-between text-[10px] font-mono tracking-[0.22em] ${isPearlTheme ? 'text-[#7a5c6d]' : 'text-zinc-600'} px-3 pt-1`}>
          <span>TIMECORE // MK-I</span>
          <span>ACTIVE: {activeMeta.shortLabel.toUpperCase()}</span>
        </div>
      </div>

      {/* Main Centered Stage */}
      <div className="relative z-10 w-full max-w-2xl px-6 py-8 flex flex-col items-center text-center">
        {/* Time Core Logo with Subtle Illumination Underneath */}
        <div className="relative flex flex-col items-center justify-center mb-5 sm:mb-6">
          <div
            aria-hidden="true"
            className="absolute -bottom-2 w-32 h-8 rounded-full blur-xl transition-opacity duration-700"
            style={{
              background: isPearlTheme
                ? 'radial-gradient(circle, rgba(225, 29, 72, 0.22), transparent 72%)'
                : 'radial-gradient(circle, rgba(52, 211, 153, 0.34), transparent 72%)',
              opacity: isSettled ? 0.9 : 0.6,
            }}
          />
          <TimeCoreLogo
            key={`logo-${sequenceKey}`}
            size={96}
            className="w-20 h-20 sm:w-24 sm:h-24 relative z-10"
            animateAssembly={!reducedMotion}
            settled={isSettled}
            reducedMotion={reducedMotion}
            isPearlTheme={isPearlTheme}
          />
        </div>

        {/* Phase 1 Technical Init Message vs Phase 2+ Study Game Wordmark */}
        <div className="min-h-[104px] sm:min-h-[116px] flex flex-col items-center justify-center">
          {!showWordmark ? (
            <p className={`font-mono text-xs sm:text-sm tracking-[0.22em] uppercase ${isPearlTheme ? 'text-[#be123c]' : 'text-emerald-300/90'}`}>
              INITIALIZING STUDY MODES...
            </p>
          ) : (
            <div className="space-y-2.5 flex flex-col items-center">
              {/* Step Counter / Active Game Eyebrow */}
              <div
                className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[10px] font-mono uppercase tracking-[0.2em] border ${
                  isCycling
                    ? isPearlTheme
                      ? 'bg-[#fff5f7] border-[#e6d3dc] text-[#7a5c6d]'
                      : 'bg-zinc-900/80 border-zinc-800 text-zinc-400'
                    : isPearlTheme
                    ? 'bg-[#ffe8ee] border-[#f4b9c7] text-[#9d174d]'
                    : 'bg-emerald-500/10 border-emerald-400/35 text-emerald-300'
                }`}
              >
                {isCycling ? (
                  <span>
                    STUDY GAME 0{cycleIndex + 1} / 0{modeSequence.length}
                  </span>
                ) : (
                  <span>ACTIVE STUDY GAME · {activeMeta.shortLabel}</span>
                )}
              </div>

              {/* Dynamic Game Mode Hero Wordmark */}
              <h1
                key={`wordmark-${displayedModeId}-${phase === 'reveal' ? 'lock' : 'step'}`}
                className={`font-sans ${displayedWordmark.sizeClass} font-bold ${
                  isPearlTheme ? 'text-[#2b1624]' : 'text-white'
                } leading-none ${
                  phase === 'reveal' && hasGlitchedOnce && !reducedMotion
                    ? 'bankgame-glitch-once'
                    : isCycling
                    ? 'bankgame-phrase-enter'
                    : ''
                }`}
                data-text={displayedWordmark.fullText}
              >
                <span>{displayedWordmark.primary}</span>
                <span className={isPearlTheme ? 'text-[#be123c]' : 'text-emerald-400'}>
                  {displayedWordmark.accent}
                </span>
              </h1>

              {isSettled && (
                <p className={`font-mono text-xs sm:text-sm font-medium tracking-[0.26em] uppercase ${isPearlTheme ? 'text-[#9d174d]' : 'text-emerald-300'}`}>
                  LEVEL UP YOUR LIFE
                </p>
              )}
            </div>
          )}
        </div>

        {/* Phase 2 Mode Roster Progress / Phase 3 Message / Phase 4 Active Tagline & All Games Strip */}
        <div className="min-h-[64px] flex flex-col items-center justify-center mt-2.5 gap-3">
          {isCycling && (
            <>
              <p className={`font-sans text-xs sm:text-sm ${isPearlTheme ? 'text-[#5b3f50]' : 'text-zinc-300'}`}>
                {displayedMeta.tagline}
              </p>
              <div className="flex items-center gap-2" aria-hidden="true">
                {modeSequence.map((modeId, idx) => {
                  const isCurrent = idx === cycleIndex;
                  const isPassed = idx < cycleIndex;
                  return (
                    <span
                      key={modeId}
                      className={`h-1.5 rounded-full transition-all duration-200 ${
                        isCurrent
                          ? `w-6 ${isPearlTheme ? 'bg-[#be123c]' : 'bg-emerald-400'}`
                          : isPassed
                          ? `w-2.5 ${isPearlTheme ? 'bg-[#e11d48]/45' : 'bg-emerald-400/45'}`
                          : `w-2 ${isPearlTheme ? 'bg-[#e6d3dc]' : 'bg-zinc-800'}`
                      }`}
                    />
                  );
                })}
              </div>
            </>
          )}

          {phase === 'messages' && !reducedMotion && (
            <p
              key={`phrase-${phraseIndex}`}
              className={`bankgame-phrase-enter font-mono text-xs sm:text-sm tracking-[0.18em] ${isPearlTheme ? 'text-[#5b3f50]' : 'text-zinc-300'}`}
            >
              {currentPhrase}
            </p>
          )}

          {isSettled && (
            <>
              <p className={`font-sans text-xs sm:text-sm tracking-wide ${isPearlTheme ? 'text-[#5b3f50]' : 'text-zinc-300'}`}>
                {activeMeta.tagline} · Habits · Sleep · Achievements
              </p>
              <div className="flex flex-wrap items-center justify-center gap-1.5 max-w-xl">
                {ALL_STUDY_GAME_MODE_IDS.map((modeId) => {
                  const isSelected = modeId === activeGameMode;
                  const meta = STUDY_MODE_META[modeId];
                  return (
                    <span
                      key={modeId}
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono tracking-wide border transition-colors ${
                        isSelected
                          ? isPearlTheme
                            ? 'bg-[#be123c] border-[#be123c] text-[#ffffff] font-semibold'
                            : 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200 font-semibold'
                          : isPearlTheme
                          ? 'bg-[#ffffff] border-[#e6d3dc] text-[#7a5c6d]'
                          : 'bg-zinc-900/60 border-zinc-800 text-zinc-500'
                      }`}
                    >
                      {meta.shortLabel}
                    </span>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Minimal Discoverable Enter Action (Available immediately to skip, highlighted at Phase 4) */}
        <div className="mt-7 sm:mt-9 flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleDismiss();
            }}
            className={`group inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 rounded-xl font-mono text-xs tracking-[0.18em] uppercase whitespace-nowrap transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${
              isPearlTheme
                ? isSettled
                  ? 'border border-[#be123c] bg-[#be123c] text-[#ffffff] hover:bg-[#9f1239] shadow-sm focus-visible:ring-[#e11d48]'
                  : 'border border-[#e6d3dc] bg-[#ffffff] text-[#2b1624] hover:border-[#be123c] hover:text-[#be123c] focus-visible:ring-[#e11d48]'
                : isSettled
                ? 'border border-emerald-400/50 bg-emerald-500/12 text-emerald-200 hover:bg-emerald-500/22 hover:border-emerald-300 shadow-[0_0_24px_-8px_rgba(16,185,129,0.45)] focus-visible:ring-emerald-400'
                : 'border border-zinc-800/90 bg-zinc-950/60 text-zinc-400 hover:text-emerald-200 hover:border-emerald-500/40 focus-visible:ring-emerald-400'
            }`}
          >
            <span>ENTER YOUR UNIVERSE</span>
            <span
              aria-hidden="true"
              className={`transition-transform duration-200 group-hover:translate-x-1 ${
                isPearlTheme ? (isSettled ? 'text-[#ffffff]' : 'text-[#be123c]') : 'text-emerald-400'
              }`}
            >
              →
            </span>
          </button>

          <span className={`text-[11px] font-sans ${isPearlTheme ? 'text-[#7a5c6d]' : 'text-zinc-600'}`}>
            {isSettled
              ? 'Click anywhere or press Enter / Space'
              : 'Tap anywhere or press Enter / Space to enter immediately'}
          </span>
        </div>
      </div>
    </div>
  );
};
