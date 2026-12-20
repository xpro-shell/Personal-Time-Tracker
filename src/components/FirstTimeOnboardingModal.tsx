import confetti from 'canvas-confetti';
import { ArrowLeft, ArrowRight, Check, Sparkles, UserCheck } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import React, { useMemo, useState } from 'react';
import { playDeskClick, playEarnedChime } from '../lib/audioAlert';
import { KAIRA_PORTRAIT_URL } from './KairaWeeklyReviewPresentation';
import {
  ONBOARDING_CHALLENGE_OPTIONS,
  ONBOARDING_PURPOSE_OPTIONS,
  ONBOARDING_REFERRAL_OPTIONS,
  ONBOARDING_RHYTHM_OPTIONS,
  OnboardingAnswers,
  OnboardingChallengeId,
  OnboardingPurposeId,
  OnboardingRecommendation,
  OnboardingReferralId,
  OnboardingRhythmId,
  recommendStudyPlanFromAnswers,
} from '../lib/onboarding';
import {
  ALL_STUDY_GAME_MODE_IDS,
  STUDY_MODE_META,
  StudyGameModeId,
} from '../lib/studyGameModes';
import { StudioThemeId } from '../types/tracker';

interface FirstTimeOnboardingModalProps {
  isOpen: boolean;
  studioTheme: StudioThemeId;
  onComplete: (result: {
    answers: OnboardingAnswers;
    recommendation: OnboardingRecommendation;
    selectedMode: StudyGameModeId;
    startTutorial: boolean;
  }) => void;
}

type OnboardingStepIndex = 0 | 1 | 2 | 3 | 4 | 5;

const STEP_SIDEBAR_QUOTES: Record<OnboardingStepIndex, string> = {
  0: 'Hi there! Before we set up your desk, tell me what name I should greet you by.',
  1: 'Understanding your real goal lets me calibrate the best focus game mode automatically.',
  2: 'Knowing where learners discover this workspace helps shape what guides matter most.',
  3: 'Your natural session rhythm decides break timing and daily pacing—no forced stress.',
  4: 'Name the biggest friction point right now and I will pick a mode built to solve it.',
  5: 'Your personalized study game and daily plan are ready. Let me walk you through it!',
};

export const FirstTimeOnboardingModal: React.FC<FirstTimeOnboardingModalProps> = ({
  isOpen,
  studioTheme,
  onComplete,
}) => {
  const [stepIndex, setStepIndex] = useState<OnboardingStepIndex>(0);
  const [userName, setUserName] = useState('');
  const [purpose, setPurpose] = useState<OnboardingPurposeId | null>(null);
  const [referralSource, setReferralSource] = useState<OnboardingReferralId | null>(null);
  const [rhythm, setRhythm] = useState<OnboardingRhythmId | null>(null);
  const [challenge, setChallenge] = useState<OnboardingChallengeId | null>(null);
  const [overrideMode, setOverrideMode] = useState<StudyGameModeId | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const answers: OnboardingAnswers = useMemo(
    () => ({
      userName: userName.trim(),
      purpose: purpose ?? 'deep_craft',
      referralSource: referralSource ?? 'youtube_creator',
      rhythm: rhythm ?? 'sprint_25',
      challenge: challenge ?? 'overwork_burnout',
    }),
    [userName, purpose, referralSource, rhythm, challenge]
  );

  const recommendation = useMemo(
    () => recommendStudyPlanFromAnswers(answers),
    [answers]
  );

  if (!isOpen) return null;

  const isPearl = studioTheme === 'pearl';
  const effectiveMode = overrideMode ?? recommendation.recommendedMode;
  const activeModeMeta = STUDY_MODE_META[effectiveMode];
  const progressPct = Math.round(((stepIndex + 1) / 6) * 100);
  const isSummaryStep = stepIndex === 5;
  const canProceed =
    stepIndex === 0
      ? userName.trim().length > 0
      : stepIndex === 1
      ? purpose !== null
      : stepIndex === 2
      ? referralSource !== null
      : stepIndex === 3
      ? rhythm !== null
      : stepIndex === 4
      ? challenge !== null
      : true;

  const handleNext = () => {
    if (!canProceed) return;
    playDeskClick();
    if (stepIndex === 4) {
      setOverrideMode(null);
      playEarnedChime();
      confetti({
        particleCount: 48,
        spread: 65,
        origin: { y: 0.72 },
        colors: isPearl
          ? ['#be123c', '#f43f5e', '#fbbf24', '#ffffff']
          : ['#10b981', '#34d399', '#e4e4e7', '#ffffff'],
      });
      setStepIndex(5);
      return;
    }
    if (stepIndex < 5) {
      setStepIndex((prev) => (prev + 1) as OnboardingStepIndex);
    }
  };

  const handleBack = () => {
    if (stepIndex === 0) return;
    playDeskClick();
    setStepIndex((prev) => (prev - 1) as OnboardingStepIndex);
  };

  const handleFinish = (startTutorial: boolean) => {
    playEarnedChime();
    onComplete({
      answers,
      recommendation,
      selectedMode: effectiveMode,
      startTutorial,
    });
  };

  return (
    <div
      data-preserve-dark={isPearl ? undefined : 'true'}
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-heading"
      className={`fixed inset-0 z-[85] flex items-center justify-center p-4 sm:p-6 overflow-y-auto ${
        isPearl
          ? 'bg-[#fbf7f9]/96 text-[#1f0e19]'
          : 'bg-[#060809]/96 text-zinc-100'
      } backdrop-blur-md`}
    >
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className={`w-full max-w-5xl rounded-2xl border overflow-hidden my-auto ${
          isPearl
            ? 'bg-[#ffffff] border-[#e2c6d4] shadow-[0_28px_80px_rgba(136,19,55,0.16)]'
            : 'bg-[#0a100e] border-emerald-500/25 shadow-[0_28px_80px_rgba(0,0,0,0.85)]'
        }`}
      >
        {/* Top Progress Hairline */}
        <div className={`w-full h-1 ${isPearl ? 'bg-[#f4e6ed]' : 'bg-zinc-900'}`}>
          <div
            className={`h-full transition-all duration-300 ${
              isPearl ? 'bg-[#be123c]' : 'bg-emerald-400'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Left Guide Portrait Stage */}
          <div
            className={`lg:col-span-5 p-6 sm:p-7 flex flex-col justify-between gap-5 border-b lg:border-b-0 lg:border-r ${
              isPearl
                ? 'bg-[#fdf5f8] border-[#ecd8e2]'
                : 'bg-[#070c0a] border-zinc-800/80'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-mono tabular-nums">
              <span className={isPearl ? 'text-[#9f1239] font-semibold' : 'text-emerald-300 font-semibold'}>
                Personal Study Mentor
              </span>
              <span className={isPearl ? 'text-[#7a5c6d]' : 'text-zinc-400'}>
                Step {String(stepIndex + 1).padStart(2, '0')} / 06
              </span>
            </div>

            {/* Kaira Static Portrait */}
            <div className="relative mx-auto w-full max-w-[260px] sm:max-w-[290px] aspect-[3/4] rounded-2xl overflow-hidden border shadow-sm transition-all duration-300 flex items-center justify-center bg-[#fbf6f4] border-[#e6d3dc]">
              {!imgFailed ? (
                <img
                  src={KAIRA_PORTRAIT_URL}
                  alt="Kaira, your study mentor welcoming and guiding you"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-[#fdf2f6] to-[#f4e4ec] text-[#523346]">
                  <Sparkles className="w-8 h-8 text-[#be123c] mb-2" />
                  <p className="text-sm font-semibold">Kaira · Study Guide</p>
                  <p className="text-xs opacity-80 mt-1">Ready to tailor your focus workspace</p>
                </div>
              )}
            </div>

            {/* Contextual Spoken Line */}
            <div
              className={`p-4 rounded-xl border text-xs sm:text-sm leading-relaxed ${
                isPearl
                  ? 'bg-[#ffffff] border-[#e6d3dc] text-[#3a2030]'
                  : 'bg-[#0e1513] border-zinc-800 text-zinc-200'
              }`}
            >
              <p className={`text-[11px] font-mono mb-1 ${isPearl ? 'text-[#be123c]' : 'text-emerald-400'}`}>
                Kaira says
              </p>
              <p>
                {isSummaryStep
                  ? recommendation.appreciationHeadline
                  : STEP_SIDEBAR_QUOTES[stepIndex]}
              </p>
            </div>
          </div>

          {/* Right Question / Plan Stage */}
          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between min-h-[500px]">
            <AnimatePresence mode="wait">
              <motion.div
                key={stepIndex}
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-5 flex-1 flex flex-col justify-center"
              >
                {stepIndex === 0 && (
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <p className={`text-xs font-medium ${isPearl ? 'text-[#be123c]' : 'text-emerald-400'}`}>
                        Welcome to Day Flow v2.17.2
                      </p>
                      <h2
                        id="onboarding-heading"
                        className={`font-display text-2xl sm:text-3xl font-bold tracking-tight text-balance ${
                          isPearl ? 'text-[#1f0e19]' : 'text-white'
                        }`}
                      >
                        First, what should I call you?
                      </h2>
                      <p className={`text-sm leading-relaxed ${isPearl ? 'text-[#523346]' : 'text-zinc-300'}`}>
                        Your name personalizes your profile, daily focus greetings, and achievement milestones.
                      </p>
                    </div>

                    <div className="space-y-2 pt-2">
                      <label
                        htmlFor="onboarding-name-input"
                        className={`block text-xs font-medium ${isPearl ? 'text-[#523346]' : 'text-zinc-300'}`}
                      >
                        Your name or nickname
                      </label>
                      <input
                        id="onboarding-name-input"
                        type="text"
                        autoFocus
                        maxLength={40}
                        value={userName}
                        onChange={(e) => setUserName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && userName.trim().length > 0) {
                            e.preventDefault();
                            handleNext();
                          }
                        }}
                        placeholder="e.g. Alex, Aarav, Maya..."
                        className={`w-full px-4 py-3.5 rounded-xl border text-base outline-none transition-colors ${
                          isPearl
                            ? 'bg-[#fdf9fb] border-[#d8bcc9] text-[#1f0e19] placeholder:text-[#9c7d8d] focus:border-[#be123c]'
                            : 'bg-zinc-900/90 border-zinc-700 text-white placeholder:text-zinc-500 focus:border-emerald-400'
                        }`}
                      />
                      <p className={`text-xs ${isPearl ? 'text-[#7a5c6d]' : 'text-zinc-400'}`}>
                        Stored privately on your device—you can change this anytime in Account.
                      </p>
                    </div>
                  </div>
                )}

                {stepIndex === 1 && (
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <p className={`text-xs font-medium ${isPearl ? 'text-[#be123c]' : 'text-emerald-400'}`}>
                        Nice to meet you, {answers.userName}
                      </p>
                      <h2
                        id="onboarding-heading"
                        className={`font-display text-2xl sm:text-3xl font-bold tracking-tight text-balance ${
                          isPearl ? 'text-[#1f0e19]' : 'text-white'
                        }`}
                      >
                        What is your main goal here?
                      </h2>
                      <p className={`text-sm ${isPearl ? 'text-[#523346]' : 'text-zinc-300'}`}>
                        Pick the focus style closest to what you want to achieve this month.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5">
                      {ONBOARDING_PURPOSE_OPTIONS.map((opt) => {
                        const selected = purpose === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              playDeskClick();
                              setPurpose(opt.id);
                            }}
                            className={`w-full text-left px-4 py-3 rounded-xl border transition-all cursor-pointer flex items-start justify-between gap-3 ${
                              selected
                                ? isPearl
                                  ? 'bg-[#fff1f4] border-[#be123c] text-[#1f0e19]'
                                  : 'bg-emerald-500/12 border-emerald-400 text-white'
                                : isPearl
                                ? 'bg-[#ffffff] border-[#e6d3dc] text-[#1f0e19] hover:border-[#be123c]/50'
                                : 'bg-zinc-900/60 border-zinc-800 text-zinc-200 hover:border-zinc-600'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-semibold">{opt.label}</div>
                              <div className={`text-xs mt-0.5 ${isPearl ? 'text-[#523346]' : 'text-zinc-400'}`}>
                                {opt.description}
                              </div>
                            </div>
                            {selected && (
                              <Check className={`w-4 h-4 shrink-0 mt-1 ${isPearl ? 'text-[#be123c]' : 'text-emerald-400'}`} />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {stepIndex === 2 && (
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <p className={`text-xs font-medium ${isPearl ? 'text-[#be123c]' : 'text-emerald-400'}`}>
                        Quick discovery note
                      </p>
                      <h2
                        id="onboarding-heading"
                        className={`font-display text-2xl sm:text-3xl font-bold tracking-tight text-balance ${
                          isPearl ? 'text-[#1f0e19]' : 'text-white'
                        }`}
                      >
                        Where did you hear about us?
                      </h2>
                      <p className={`text-sm ${isPearl ? 'text-[#523346]' : 'text-zinc-300'}`}>
                        Helps us understand how new learners find this focus studio.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {ONBOARDING_REFERRAL_OPTIONS.map((opt) => {
                        const selected = referralSource === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              playDeskClick();
                              setReferralSource(opt.id);
                            }}
                            className={`text-left px-4 py-3 rounded-xl border transition-all cursor-pointer flex items-start justify-between gap-2 ${
                              selected
                                ? isPearl
                                  ? 'bg-[#fff1f4] border-[#be123c] text-[#1f0e19]'
                                  : 'bg-emerald-500/12 border-emerald-400 text-white'
                                : isPearl
                                ? 'bg-[#ffffff] border-[#e6d3dc] text-[#1f0e19] hover:border-[#be123c]/50'
                                : 'bg-zinc-900/60 border-zinc-800 text-zinc-200 hover:border-zinc-600'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-semibold">{opt.label}</div>
                              <div className={`text-xs mt-0.5 ${isPearl ? 'text-[#523346]' : 'text-zinc-400'}`}>
                                {opt.description}
                              </div>
                            </div>
                            {selected && (
                              <Check className={`w-4 h-4 shrink-0 mt-0.5 ${isPearl ? 'text-[#be123c]' : 'text-emerald-400'}`} />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {stepIndex === 3 && (
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <p className={`text-xs font-medium ${isPearl ? 'text-[#be123c]' : 'text-emerald-400'}`}>
                        Daily session rhythm
                      </p>
                      <h2
                        id="onboarding-heading"
                        className={`font-display text-2xl sm:text-3xl font-bold tracking-tight text-balance ${
                          isPearl ? 'text-[#1f0e19]' : 'text-white'
                        }`}
                      >
                        How do you prefer to study day-to-day?
                      </h2>
                      <p className={`text-sm ${isPearl ? 'text-[#523346]' : 'text-zinc-300'}`}>
                        We will automatically pick your matching study game mode from this rhythm.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5">
                      {ONBOARDING_RHYTHM_OPTIONS.map((opt) => {
                        const selected = rhythm === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              playDeskClick();
                              setRhythm(opt.id);
                            }}
                            className={`w-full text-left px-4 py-3 rounded-xl border transition-all cursor-pointer flex items-start justify-between gap-3 ${
                              selected
                                ? isPearl
                                  ? 'bg-[#fff1f4] border-[#be123c] text-[#1f0e19]'
                                  : 'bg-emerald-500/12 border-emerald-400 text-white'
                                : isPearl
                                ? 'bg-[#ffffff] border-[#e6d3dc] text-[#1f0e19] hover:border-[#be123c]/50'
                                : 'bg-zinc-900/60 border-zinc-800 text-zinc-200 hover:border-zinc-600'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-semibold">{opt.label}</div>
                              <div className={`text-xs mt-0.5 ${isPearl ? 'text-[#523346]' : 'text-zinc-400'}`}>
                                {opt.description}
                              </div>
                            </div>
                            {selected && (
                              <Check className={`w-4 h-4 shrink-0 mt-1 ${isPearl ? 'text-[#be123c]' : 'text-emerald-400'}`} />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {stepIndex === 4 && (
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <p className={`text-xs font-medium ${isPearl ? 'text-[#be123c]' : 'text-emerald-400'}`}>
                        Final calibration question
                      </p>
                      <h2
                        id="onboarding-heading"
                        className={`font-display text-2xl sm:text-3xl font-bold tracking-tight text-balance ${
                          isPearl ? 'text-[#1f0e19]' : 'text-white'
                        }`}
                      >
                        What usually holds your focus back?
                      </h2>
                      <p className={`text-sm ${isPearl ? 'text-[#523346]' : 'text-zinc-300'}`}>
                        Your answer fine-tunes your starter game mode and daily plan.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5">
                      {ONBOARDING_CHALLENGE_OPTIONS.map((opt) => {
                        const selected = challenge === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              playDeskClick();
                              setChallenge(opt.id);
                            }}
                            className={`w-full text-left px-4 py-3 rounded-xl border transition-all cursor-pointer flex items-start justify-between gap-3 ${
                              selected
                                ? isPearl
                                  ? 'bg-[#fff1f4] border-[#be123c] text-[#1f0e19]'
                                  : 'bg-emerald-500/12 border-emerald-400 text-white'
                                : isPearl
                                ? 'bg-[#ffffff] border-[#e6d3dc] text-[#1f0e19] hover:border-[#be123c]/50'
                                : 'bg-zinc-900/60 border-zinc-800 text-zinc-200 hover:border-zinc-600'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-semibold">{opt.label}</div>
                              <div className={`text-xs mt-0.5 ${isPearl ? 'text-[#523346]' : 'text-zinc-400'}`}>
                                {opt.description}
                              </div>
                            </div>
                            {selected && (
                              <Check className={`w-4 h-4 shrink-0 mt-1 ${isPearl ? 'text-[#be123c]' : 'text-emerald-400'}`} />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {stepIndex === 5 && (
                  <div className="space-y-5">
                    {/* Archetype Praise Card */}
                    <div className="space-y-2">
                      <div className={`flex items-center gap-2 text-xs font-medium ${isPearl ? 'text-[#be123c]' : 'text-emerald-400'}`}>
                        <UserCheck className="w-4 h-4" />
                        <span>Assigned Identity Tag · {recommendation.archetypeTag}</span>
                      </div>
                      <h2
                        id="onboarding-heading"
                        className={`font-display text-2xl sm:text-3xl font-bold tracking-tight text-balance ${
                          isPearl ? 'text-[#1f0e19]' : 'text-white'
                        }`}
                      >
                        {recommendation.appreciationHeadline}
                      </h2>
                      <p className={`text-sm leading-relaxed ${isPearl ? 'text-[#523346]' : 'text-zinc-300'}`}>
                        {recommendation.appreciationBody}
                      </p>
                    </div>

                    {/* Auto-Selected Game Mode & Plan Breakdown */}
                    <div
                      className={`p-4 rounded-xl border space-y-3.5 ${
                        isPearl
                          ? 'bg-[#fdf8fa] border-[#e4ccd8]'
                          : 'bg-zinc-900/70 border-zinc-800'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className={`text-xs font-mono ${isPearl ? 'text-[#7a5c6d]' : 'text-zinc-400'}`}>
                            Auto-Selected Study Game
                          </div>
                          <div className={`text-lg font-bold ${isPearl ? 'text-[#9f1239]' : 'text-emerald-300'}`}>
                            {activeModeMeta.title}
                          </div>
                        </div>
                        <span className={`text-xs font-mono ${isPearl ? 'text-[#523346]' : 'text-zinc-300'}`}>
                          {activeModeMeta.tagline}
                        </span>
                      </div>

                      <div
                        className={`grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t ${
                          isPearl ? 'border-[#ecd8e2]' : 'border-zinc-800'
                        }`}
                      >
                        <div>
                          <div className={`text-[11px] ${isPearl ? 'text-[#7a5c6d]' : 'text-zinc-400'}`}>Target</div>
                          <div className={`text-xs font-semibold tabular-nums mt-0.5 ${isPearl ? 'text-[#1f0e19]' : 'text-white'}`}>
                            {overrideMode ? activeModeMeta.shortLabel : recommendation.sessionTargetLabel}
                          </div>
                        </div>
                        <div>
                          <div className={`text-[11px] ${isPearl ? 'text-[#7a5c6d]' : 'text-zinc-400'}`}>Breaks</div>
                          <div className={`text-xs font-semibold mt-0.5 ${isPearl ? 'text-[#1f0e19]' : 'text-white'}`}>
                            {overrideMode
                              ? overrideMode === 'bank'
                                ? '2h Break Bank'
                                : 'Mode-Native Recovery'
                              : recommendation.breakRuleLabel}
                          </div>
                        </div>
                        <div>
                          <div className={`text-[11px] ${isPearl ? 'text-[#7a5c6d]' : 'text-zinc-400'}`}>Pace</div>
                          <div className={`text-xs font-semibold mt-0.5 ${isPearl ? 'text-[#1f0e19]' : 'text-white'}`}>
                            {overrideMode ? activeModeMeta.deskSectionHeading : recommendation.dailyPaceLabel}
                          </div>
                        </div>
                      </div>

                      {/* 3-Step Taught Plan */}
                      <div className={`pt-2 border-t space-y-1.5 ${isPearl ? 'border-[#ecd8e2]' : 'border-zinc-800'}`}>
                        <div className={`text-xs font-semibold ${isPearl ? 'text-[#1f0e19]' : 'text-zinc-200'}`}>
                          Your Starter Study Plan
                        </div>
                        <ul className="space-y-1 text-xs leading-relaxed">
                          {(overrideMode
                            ? activeModeMeta.howToPlay.sessionRules.slice(0, 2).concat(activeModeMeta.howToPlay.howProgressCounts)
                            : recommendation.starterSteps
                          ).map((stepText, idx) => (
                            <li key={idx} className={`flex items-start gap-2 ${isPearl ? 'text-[#523346]' : 'text-zinc-300'}`}>
                              <span className={`font-mono font-bold shrink-0 ${isPearl ? 'text-[#be123c]' : 'text-emerald-400'}`}>
                                {idx + 1}.
                              </span>
                              <span>{stepText}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {/* Optional Mode Switcher right before starting */}
                    <div className="space-y-1.5">
                      <span className={`text-xs ${isPearl ? 'text-[#7a5c6d]' : 'text-zinc-400'}`}>
                        Prefer a different starting game? Switch anytime in Settings → Games:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {ALL_STUDY_GAME_MODE_IDS.map((mId) => {
                          const isCurrent = effectiveMode === mId;
                          return (
                            <button
                              key={mId}
                              type="button"
                              onClick={() => {
                                playDeskClick();
                                setOverrideMode(mId === recommendation.recommendedMode ? null : mId);
                              }}
                              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                                isCurrent
                                  ? isPearl
                                    ? 'bg-[#be123c] border-[#be123c] text-white'
                                    : 'bg-emerald-400 border-emerald-400 text-zinc-950 font-semibold'
                                  : isPearl
                                  ? 'bg-[#ffffff] border-[#e6d3dc] text-[#523346] hover:border-[#be123c]'
                                  : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                              }`}
                            >
                              {STUDY_MODE_META[mId].shortLabel}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>

            {/* Footer Controls */}
            <div
              className={`pt-5 mt-6 border-t flex flex-wrap items-center justify-between gap-3 ${
                isPearl ? 'border-[#ecd8e2]' : 'border-zinc-800'
              }`}
            >
              {stepIndex > 0 ? (
                <button
                  type="button"
                  onClick={handleBack}
                  className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isPearl
                      ? 'bg-[#ffffff] border-[#e2c6d4] text-[#523346] hover:border-[#be123c] hover:text-[#1f0e19]'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:text-white hover:border-zinc-700'
                  }`}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
              ) : (
                <span className={`text-xs ${isPearl ? 'text-[#7a5c6d]' : 'text-zinc-500'}`}>
                  Offline-first · 100% private
                </span>
              )}

              {!isSummaryStep ? (
                <div className="flex items-center gap-2.5 ml-auto">
                  {!canProceed && (
                    <span className={`text-[11px] font-mono ${isPearl ? 'text-[#9f1239]/80' : 'text-amber-300/80'}`}>
                      Required
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={!canProceed}
                    onClick={handleNext}
                    className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
                      canProceed ? 'cursor-pointer' : ''
                    } ${
                      isPearl
                        ? 'bg-[#be123c] hover:bg-[#9f1239] text-white shadow-sm'
                        : 'bg-emerald-400 hover:bg-emerald-300 text-zinc-950'
                    }`}
                  >
                    <span>{stepIndex === 4 ? 'Build My Plan' : 'Continue'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2.5 ml-auto">
                  <button
                    type="button"
                    onClick={() => handleFinish(false)}
                    className={`px-4 py-2.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      isPearl
                        ? 'bg-[#ffffff] border-[#e2c6d4] text-[#523346] hover:border-[#be123c]'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:text-white'
                    }`}
                  >
                    Enter workspace directly
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFinish(true)}
                    className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      isPearl
                        ? 'bg-[#be123c] hover:bg-[#9f1239] text-white shadow-sm'
                        : 'bg-emerald-400 hover:bg-emerald-300 text-zinc-950'
                    }`}
                  >
                    <span>Start Guided Tour</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
