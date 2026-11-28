import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { playDeskClick, playIntroSound, stopIntroSound } from '../lib/audioAlert';
import { TimeCoreLogo } from './TimeCoreLogo';

interface IntroAnimationProps {
  onComplete?: () => void;
  forceShow?: boolean;
  autoShowOnMount?: boolean;
  isPearlTheme?: boolean;
}

type IntroPhase = 'init' | 'reveal' | 'messages' | 'ready';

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
  // Always keep a crisp 3-message progression: 1 core philosophy, 1 quest/status, 1 Japanese motto
  const corePool = [
    'TIME IS YOUR CURRENCY.',
    'DISCIPLINE > MOTIVATION.',
    'NO ZERO DAYS.',
    'YOUR FUTURE IS BUILT TODAY.',
  ];
  const questPool = [
    'PLAYER STATUS: EVOLVING.',
    'DAILY QUEST: IMPROVE YOURSELF.',
    'SYSTEM ONLINE.',
  ];
  const jpPool = ['一歩ずつ', '継続は力なり', '自分を超えろ'];

  const pick = (arr: string[]) => arr[Math.floor(Math.random() * arr.length)];
  return [pick(corePool), pick(questPool), pick(jpPool)];
}

export const IntroAnimation: React.FC<IntroAnimationProps> = ({
  onComplete,
  forceShow = false,
  autoShowOnMount = true,
  isPearlTheme = false,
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
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [sequenceKey, setSequenceKey] = useState(0);
  const [hasGlitchedOnce, setHasGlitchedOnce] = useState(false);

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

  // Orchestrate the ~5.6s 4-phase startup sequence cleanly
  useEffect(() => {
    if (!visible) return;
    if (reducedMotion) {
      setPhase('ready');
      return;
    }

    const timers: number[] = [];
    // Phase 2: Reveal BANKgame with controlled brief glitch (at 1.65s)
    timers.push(
      window.setTimeout(() => {
        setPhase('reveal');
        setHasGlitchedOnce(true);
      }, 1650)
    );
    // Phase 3: Rotating system messages (3 concise messages, ~920ms each)
    timers.push(
      window.setTimeout(() => {
        setPhase('messages');
        setPhraseIndex(0);
      }, 2750)
    );
    timers.push(window.setTimeout(() => setPhraseIndex(1), 3670));
    timers.push(window.setTimeout(() => setPhraseIndex(2), 4590));
    // Phase 4: Settled final welcome screen (at 5.55s)
    timers.push(
      window.setTimeout(() => {
        setPhase('ready');
      }, 5550)
    );

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [visible, sequenceKey, reducedMotion]);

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
  const showWordmark = phase !== 'init' || reducedMotion;
  const currentPhrase =
    phraseQueue[Math.min(phraseIndex, phraseQueue.length - 1)] || ROTATING_PHRASES[0];

  return (
    <div
      data-preserve-dark={isPearlTheme ? undefined : 'true'}
      onClick={handleDismiss}
      role="dialog"
      aria-modal="true"
      aria-label="BANKgame startup welcome screen. Click anywhere or press Enter to enter."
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
          <span>PERSONAL PROGRESSION OS</span>
        </div>
      </div>

      {/* Main Centered Stage */}
      <div className="relative z-10 w-full max-w-xl px-6 py-8 flex flex-col items-center text-center">
        {/* Time Core Logo with Subtle Illumination Underneath */}
        <div className="relative flex flex-col items-center justify-center mb-6 sm:mb-7">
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

        {/* Phase 1 Technical Init Message vs Phase 2+ BANKgame Wordmark */}
        <div className="min-h-[88px] sm:min-h-[104px] flex flex-col items-center justify-center">
          {!showWordmark ? (
            <p className={`font-mono text-xs sm:text-sm tracking-[0.22em] uppercase ${isPearlTheme ? 'text-[#be123c]' : 'text-emerald-300/90'}`}>
              INITIALIZING PERSONAL SYSTEM...
            </p>
          ) : (
            <div className="space-y-2.5">
              <h1
                className={`font-sans text-4xl sm:text-5xl font-bold tracking-[0.08em] ${isPearlTheme ? 'text-[#2b1624]' : 'text-white'} leading-none ${
                  phase === 'reveal' && hasGlitchedOnce && !reducedMotion
                    ? 'bankgame-glitch-once'
                    : ''
                }`}
                data-text="BANKgame"
              >
                <span>BANK</span>
                <span className={`${isPearlTheme ? 'text-[#be123c]' : 'text-emerald-400'} font-semibold`}>game</span>
              </h1>

              {isSettled && (
                <p className={`font-mono text-xs sm:text-sm font-medium tracking-[0.28em] uppercase ${isPearlTheme ? 'text-[#9d174d]' : 'text-emerald-300'}`}>
                  LEVEL UP YOUR LIFE
                </p>
              )}
            </div>
          )}
        </div>

        {/* Phase 3 Rotating Message Slot OR Phase 4 Pillars */}
        <div className="min-h-[44px] flex items-center justify-center mt-2">
          {phase === 'messages' && !reducedMotion && (
            <p
              key={`phrase-${phraseIndex}`}
              className={`bankgame-phrase-enter font-mono text-xs sm:text-sm tracking-[0.18em] ${isPearlTheme ? 'text-[#5b3f50]' : 'text-zinc-300'}`}
            >
              {currentPhrase}
            </p>
          )}

          {isSettled && (
            <p className={`font-sans text-xs sm:text-sm tracking-wide ${isPearlTheme ? 'text-[#5b3f50]' : 'text-zinc-400'}`}>
              Focus · Habits · Sleep · Achievements · Accountability
            </p>
          )}
        </div>

        {/* Minimal Discoverable Enter Action (Available immediately to skip, highlighted at Phase 4) */}
        <div className="mt-8 sm:mt-10 flex flex-col items-center gap-3">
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
