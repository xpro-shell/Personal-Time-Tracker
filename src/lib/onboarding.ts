import { STUDY_MODE_META, StudyGameModeId } from './studyGameModes';

export type OnboardingPurposeId =
  | 'exam_mastery'
  | 'memory_retention'
  | 'deep_craft'
  | 'gentle_consistency'
  | 'mindful_balance';

export type OnboardingReferralId =
  | 'friend_circle'
  | 'youtube_creator'
  | 'reddit_community'
  | 'search_discovery'
  | 'github_opensource'
  | 'other';

export type OnboardingRhythmId =
  | 'quota_6h'
  | 'sprint_25'
  | 'exam_50'
  | 'micro_steps'
  | 'reflective_flow';

export type OnboardingChallengeId =
  | 'procrastination_start'
  | 'forgetting_material'
  | 'overwork_burnout'
  | 'unstructured_hours'
  | 'lack_of_review';

export interface OnboardingAnswers {
  userName: string;
  purpose: OnboardingPurposeId;
  referralSource: OnboardingReferralId;
  rhythm: OnboardingRhythmId;
  challenge: OnboardingChallengeId;
}

export interface OnboardingRecommendation {
  recommendedMode: StudyGameModeId;
  archetypeTag: string;
  appreciationHeadline: string;
  appreciationBody: string;
  planSummary: string;
  sessionTargetLabel: string;
  breakRuleLabel: string;
  dailyPaceLabel: string;
  starterSteps: string[];
}

export interface OnboardingRecord {
  version: 1;
  completed: boolean;
  completedAt?: string;
  answers?: OnboardingAnswers;
  recommendation?: OnboardingRecommendation;
}

export interface OnboardingChoiceOption<T extends string> {
  id: T;
  label: string;
  description: string;
}

export const ONBOARDING_PURPOSE_OPTIONS: OnboardingChoiceOption<OnboardingPurposeId>[] = [
  {
    id: 'exam_mastery',
    label: 'Competitive Exams & Heavy Coursework',
    description: 'High-stakes syllabus prep requiring serious daily study volume and accountability.',
  },
  {
    id: 'memory_retention',
    label: 'Long-Term Retention & Concept Mastery',
    description: 'Remembering difficult concepts cleanly without notes over days and weeks.',
  },
  {
    id: 'deep_craft',
    label: 'Coding, Design & Skill Building',
    description: 'Clean focus sprints with structured recovery breaks to stay sharp.',
  },
  {
    id: 'gentle_consistency',
    label: 'Building a Daily Study Habit Gradually',
    description: 'Starting realistic and stepping up daily minutes sustainably without burnout.',
  },
  {
    id: 'mindful_balance',
    label: 'Calm, Deliberate Learning & Reflection',
    description: 'Learning thoughtfully, noting mistakes, and refining my approach every day.',
  },
];

export const ONBOARDING_REFERRAL_OPTIONS: OnboardingChoiceOption<OnboardingReferralId>[] = [
  {
    id: 'friend_circle',
    label: 'Friend or Study Partner',
    description: 'Recommended by someone in my circle or study group.',
  },
  {
    id: 'youtube_creator',
    label: 'YouTube or Study Video',
    description: 'Saw a focus setup, walkthrough, or productivity breakdown.',
  },
  {
    id: 'reddit_community',
    label: 'Reddit / Student Forum',
    description: 'Discovered through a study or productivity thread.',
  },
  {
    id: 'search_discovery',
    label: 'Web Search or App Store',
    description: 'Searched for an offline-first focus & time tracker.',
  },
  {
    id: 'github_opensource',
    label: 'GitHub / Developer Showcase',
    description: 'Found the project directly via code or release notes.',
  },
  {
    id: 'other',
    label: 'Just Exploring / Direct Link',
    description: 'Came across it directly and wanted to try it out.',
  },
];

export const ONBOARDING_RHYTHM_OPTIONS: OnboardingChoiceOption<OnboardingRhythmId>[] = [
  {
    id: 'quota_6h',
    label: 'Full 6-Hour Disciplined Workday',
    description: 'Track a full 6h quota with a strict 2h break bank and shortfall accountability.',
  },
  {
    id: 'sprint_25',
    label: '25–45m Timed Focus Cycles',
    description: 'Crisp timed rounds paired with automatic short breaks and long recovery pauses.',
  },
  {
    id: 'exam_50',
    label: 'Deep 30–50m Recall & Self-Testing',
    description: 'Focused study blocks ending with closed-notes recall checks.',
  },
  {
    id: 'micro_steps',
    label: 'Small Daily Steps (30–90m to start)',
    description: 'Grow daily endurance bit by bit at a pace I personally approve.',
  },
  {
    id: 'reflective_flow',
    label: 'Flexible Sessions + End-of-Day Reflection',
    description: 'Unforced timing wrapped up with private daily insight prompts.',
  },
];

export const ONBOARDING_CHALLENGE_OPTIONS: OnboardingChoiceOption<OnboardingChallengeId>[] = [
  {
    id: 'procrastination_start',
    label: 'Starting feels overwhelming',
    description: 'Hard to get momentum going when targets feel huge.',
  },
  {
    id: 'forgetting_material',
    label: 'I forget what I studied a week ago',
    description: 'Passive reading fades quickly without active review intervals.',
  },
  {
    id: 'overwork_burnout',
    label: 'Losing focus or skipping breaks',
    description: 'Pushing too hard early and crashing before finishing the day.',
  },
  {
    id: 'unstructured_hours',
    label: 'Hours slip away untracked',
    description: 'Hard to see where desk time actually went across the day.',
  },
  {
    id: 'lack_of_review',
    label: 'Repeating the same mistakes',
    description: 'Rarely pausing to check what worked and what to adjust tomorrow.',
  },
];

export function createDefaultOnboardingRecord(): OnboardingRecord {
  return {
    version: 1,
    completed: false,
  };
}

export function sanitizeOnboardingRecord(raw: unknown): OnboardingRecord {
  if (!raw || typeof raw !== 'object') {
    return createDefaultOnboardingRecord();
  }
  const obj = raw as Record<string, unknown>;
  const completed = obj.completed === true;
  if (!completed) {
    return createDefaultOnboardingRecord();
  }
  return {
    version: 1,
    completed: true,
    completedAt: typeof obj.completedAt === 'string' ? obj.completedAt : undefined,
    answers:
      obj.answers && typeof obj.answers === 'object'
        ? (obj.answers as OnboardingAnswers)
        : undefined,
    recommendation:
      obj.recommendation && typeof obj.recommendation === 'object'
        ? (obj.recommendation as OnboardingRecommendation)
        : undefined,
  };
}

/**
 * Deterministically selects the best-fit Study Game Mode, assigns a motivating
 * personal archetype tag, and produces a concrete study plan tailored to the user.
 */
export function recommendStudyPlanFromAnswers(
  answers: OnboardingAnswers
): OnboardingRecommendation {
  const safeName = answers.userName.trim() || 'Focus Pilot';

  const scores: Record<StudyGameModeId, number> = {
    bank: 0,
    active_recall: 0,
    spaced_repetition: 0,
    pomodoro: 0,
    kaizen: 0,
    hansei: 0,
  };

  switch (answers.purpose) {
    case 'exam_mastery':
      scores.bank += 3;
      scores.active_recall += 2;
      scores.pomodoro += 1;
      break;
    case 'memory_retention':
      scores.spaced_repetition += 3;
      scores.active_recall += 3;
      break;
    case 'deep_craft':
      scores.pomodoro += 3;
      scores.active_recall += 1;
      break;
    case 'gentle_consistency':
      scores.kaizen += 4;
      scores.pomodoro += 1;
      break;
    case 'mindful_balance':
      scores.hansei += 4;
      scores.kaizen += 1;
      break;
  }

  switch (answers.rhythm) {
    case 'quota_6h':
      scores.bank += 5;
      break;
    case 'sprint_25':
      scores.pomodoro += 5;
      break;
    case 'exam_50':
      scores.active_recall += 4;
      scores.spaced_repetition += 2;
      break;
    case 'micro_steps':
      scores.kaizen += 5;
      break;
    case 'reflective_flow':
      scores.hansei += 5;
      break;
  }

  switch (answers.challenge) {
    case 'procrastination_start':
      scores.kaizen += 2;
      scores.pomodoro += 2;
      break;
    case 'forgetting_material':
      scores.spaced_repetition += 4;
      scores.active_recall += 3;
      break;
    case 'overwork_burnout':
      scores.pomodoro += 3;
      scores.hansei += 1;
      break;
    case 'unstructured_hours':
      scores.bank += 3;
      scores.pomodoro += 1;
      break;
    case 'lack_of_review':
      scores.hansei += 3;
      scores.active_recall += 2;
      break;
  }

  const orderedPriority: StudyGameModeId[] = [
    'pomodoro',
    'active_recall',
    'spaced_repetition',
    'kaizen',
    'hansei',
    'bank',
  ];

  let recommendedMode: StudyGameModeId = 'pomodoro';
  let topScore = -1;
  for (const modeId of orderedPriority) {
    if (scores[modeId] > topScore) {
      topScore = scores[modeId];
      recommendedMode = modeId;
    }
  }

  const modeTitle = STUDY_MODE_META[recommendedMode].title;

  switch (recommendedMode) {
    case 'bank':
      return {
        recommendedMode: 'bank',
        archetypeTag: 'Deep Work Architect',
        appreciationHeadline: `${safeName}, you're a true Deep Work Architect.`,
        appreciationBody: `Aiming for serious daily mastery takes real grit. I've paired you with ${modeTitle} so every focused hour is guarded with full accountability and structured rest.`,
        planSummary:
          'Run a structured 6-hour daily focus quota supported by a strict 2-hour Break Bank and honest end-of-day carry-forward.',
        sessionTargetLabel: '6h 00m Daily Quota',
        breakRuleLabel: '2h 00m Break Bank',
        dailyPaceLabel: 'Deep blocks + Vault protection',
        starterSteps: [
          'Click Study (S on) whenever you dive into focused work on a chosen topic.',
          'Use Break (bon) when stepping away so your 2h Break Bank stays visible and honest.',
          'At day end, review your Timeline and archive or carry forward any unmet minutes.',
        ],
      };

    case 'active_recall':
      return {
        recommendedMode: 'active_recall',
        archetypeTag: 'Retrieval Tactician',
        appreciationHeadline: `${safeName}, you're an insightful Retrieval Tactician.`,
        appreciationBody: `You care about genuinely knowing your craft—not just watching hours pass. ${modeTitle} turns every session into real memory proof.`,
        planSummary:
          'Study in clean 30–50m blocks, hide your notes, and finish with a quick self-test to prove what stuck.',
        sessionTargetLabel: '30m Recall Blocks',
        breakRuleLabel: '5–10m Recovery Breaks',
        dailyPaceLabel: 'Study -> Hide Notes -> Self-Test',
        starterSteps: [
          'Enter your topic and start a 30m Active Recall block.',
          'Flip "Hide Notes" before your final check and explain key concepts without peeking.',
          'Rate your recall honestly and take a 5m refresher break before the next topic.',
        ],
      };

    case 'spaced_repetition':
      return {
        recommendedMode: 'spaced_repetition',
        archetypeTag: 'Memory Strategist',
        appreciationHeadline: `${safeName}, you're a sharp Memory Strategist.`,
        appreciationBody: `Long-term retention beats cramming every single time. ${modeTitle} keeps your topics surfacing right before they fade.`,
        planSummary:
          'Queue your core subjects with 1, 3, and 7-day review intervals and clear due topics in focused 25m decks.',
        sessionTargetLabel: '25m Review Sessions',
        breakRuleLabel: 'Flexible Review Breathers',
        dailyPaceLabel: '1 · 3 · 7+ Day Intervals',
        starterSteps: [
          'Add 2–3 key subjects to your Spaced Repetition deck right inside the Focus studio.',
          'Work through today’s due reviews and mark each one Done to advance its next date.',
          'Snooze or reschedule any topic freely when life shifts—dates stay locked reliably.',
        ],
      };

    case 'kaizen':
      return {
        recommendedMode: 'kaizen',
        archetypeTag: 'Steady Kaizen Builder',
        appreciationHeadline: `${safeName}, you're a Steady Kaizen Builder.`,
        appreciationBody: `Choosing sustainable daily growth over burnout shows real wisdom. ${modeTitle} starts approachable and only grows when you confirm.`,
        planSummary:
          'Hit an approachable daily target with 30m focus blocks and step up smoothly by +10m only when you say yes.',
        sessionTargetLabel: '45m Daily Starter Target',
        breakRuleLabel: '5–10m Kaizen Breaks',
        dailyPaceLabel: 'Small steps + confirmed growth',
        starterSteps: [
          'Begin with a comfortable 30–45m daily milestone you know you can win today.',
          'Complete a calm 30m block and watch your daily milestone progress fill cleanly.',
          'Whenever you feel ready, confirm (or pause) the gentle step-up prompt.',
        ],
      };

    case 'hansei':
      return {
        recommendedMode: 'hansei',
        archetypeTag: 'Reflective Scholar',
        appreciationHeadline: `${safeName}, you're a thoughtful Reflective Scholar.`,
        appreciationBody: `Real mastery comes from noticing what worked and refining gently. ${modeTitle} protects calm focus and private reflection.`,
        planSummary:
          'Study at a clear, unforced pace and close sessions with a private 5-minute reflection on lessons and next steps.',
        sessionTargetLabel: 'Calm Focus + 5m Reflection',
        breakRuleLabel: 'Unforced Mindful Pauses',
        dailyPaceLabel: 'Private Learning Journal',
        starterSteps: [
          'Focus naturally on any topic without harsh quota pressure.',
          'Open the 5m Hansei reflection prompt after a session to jot down one insight and one hurdle.',
          'Adjust your next day calmly from your private reflection log anytime.',
        ],
      };

    case 'pomodoro':
    default:
      return {
        recommendedMode: 'pomodoro',
        archetypeTag: 'Rhythm Sprinter',
        appreciationHeadline: `${safeName}, you're an unstoppable Rhythm Sprinter.`,
        appreciationBody: `Structured focus bursts paired with clean breaks keep energy high all day. I've set up ${modeTitle} so your pace feels effortless and sharp.`,
        planSummary:
          'Work in crisp 25-minute focus rounds with 5-minute short breaks, unlocking a 20-minute long recharge every 4 rounds.',
        sessionTargetLabel: '25m Focus · 4 Rounds',
        breakRuleLabel: '5m Short · 20m Long Break',
        dailyPaceLabel: 'Classic / Sprint / Exam Presets',
        starterSteps: [
          'Hit Start Round to launch a crisp 25m focus timer (or pick Sprint / Exam in Settings).',
          'Take your 5m short break as soon as the round completes so focus stays fresh.',
          'Complete 4 rounds cleanly to unlock your earned 20m long recovery break.',
        ],
      };
  }
}

/**
 * Protects existing users upgrading to v2.15.0 from seeing fresh-install onboarding.
 * Returns true ONLY when the device has no recorded onboarding completion AND no
 * existing user data (entries, XP, seen versions, or dismissed tutorial).
 */
export function shouldLaunchFirstTimeOnboarding(input: {
  onboarding: OnboardingRecord;
  entriesCount: number;
  totalXp: number;
  tutorialDoNotShowAgain: boolean;
  hasSeenAnyVersion: boolean;
}): boolean {
  if (input.onboarding.completed) return false;
  if (input.entriesCount > 0) return false;
  if (input.totalXp > 0) return false;
  if (input.tutorialDoNotShowAgain) return false;
  if (input.hasSeenAnyVersion) return false;
  return true;
}
