export interface ReleaseTutorialPreferences {
  seenFeatureTutorialVersions?: readonly string[];
  doNotShowFeatureUpdates?: boolean;
  // Kept in the type so legacy preferences can be passed through. This setting
  // only controls the full walkthrough and intentionally does not suppress release guides.
  doNotShowAgain?: boolean;
}

export interface ReleaseTutorialStep {
  id: string;
  targetElementId: string;
  targetTab: 'desk' | 'timeline' | 'achievements' | 'vault';
  opensModal?: 'account' | 'settings';
  settingsTab?: 'games' | 'look' | 'layout' | 'reminders' | 'data';
  sectionTag: string;
  title: string;
  whatItIsFor: string;
  howToUse?: string[];
  iconKey:
    | 'command'
    | 'timetable'
    | 'tasks'
    | 'focus'
    | 'break'
    | 'sleep'
    | 'habits'
    | 'timeline'
    | 'vault'
    | 'achievements'
    | 'profile'
    | 'games'
    | 'look'
    | 'layout'
    | 'reminders'
    | 'data';
}

/**
 * Register the existing walkthrough steps that explain each release's new features.
 * When CURRENT_APP_VERSION changes, add either custom release steps below or matching
 * walkthrough step IDs here so update guides stay minimal and never replay from scratch.
 */
export const RELEASE_TUTORIAL_STEP_IDS_BY_VERSION: Readonly<Record<string, readonly string[]>> = {
  '2.15.0': Object.freeze(['profile-identity', 'settings-games', 'settings-data']),
  '2.17.1': Object.freeze([
    'v2171-partial-focus',
    'v2171-profile-level',
    'v2171-weekly-progress',
    'v2171-reminders-alarms',
  ]),
  '2.17.2': Object.freeze([
    'v2172-xp-and-streak',
    'v2172-sleep-and-habits',
    'v2172-tasks-and-graphs',
    'v2172-kaira-and-vault',
  ]),
};

export const RELEASE_TUTORIAL_CUSTOM_STEPS_BY_VERSION: Readonly<
  Record<string, readonly ReleaseTutorialStep[]>
> = {
  '2.17.1': Object.freeze([
    {
      id: 'v2171-partial-focus',
      targetElementId: 'section-focus',
      targetTab: 'desk',
      sectionTag: 'v2.17.1 · Study Focus',
      title: 'Partial Focus Resume & Cleaner Study',
      whatItIsFor:
        'Stop & Save now saves partial Pomodoro circle progress and resumes exact remaining minutes across focus games, with the extra Study break button removed.',
      iconKey: 'focus',
    },
    {
      id: 'v2171-profile-level',
      targetElementId: 'section-account-xp',
      targetTab: 'desk',
      opensModal: 'account',
      sectionTag: 'v2.17.1 · Profile Level',
      title: 'Weekly XP Level Card & Fixed Math',
      whatItIsFor:
        'Your Level card now includes a Mon-Sun Weekly XP breakdown and fixed 600 XP earned and remaining counters.',
      iconKey: 'achievements',
    },
    {
      id: 'v2171-weekly-progress',
      targetElementId: 'section-timeline',
      targetTab: 'desk',
      sectionTag: 'v2.17.1 · Progress',
      title: 'Weekly Format Shown First',
      whatItIsFor:
        'The Progress studio now defaults to Weekly view so your 7-day focus and habit trends appear right away.',
      iconKey: 'timeline',
    },
    {
      id: 'v2171-reminders-alarms',
      targetElementId: 'section-settings-reminders',
      targetTab: 'desk',
      opensModal: 'settings',
      settingsTab: 'reminders',
      sectionTag: 'v2.17.1 · Alerts & Alarms',
      title: 'Always-On Alerts & Today-Only Alarms',
      whatItIsFor:
        'Desktop notifications now stay enabled across restarts by default, and clock alarms run for today only and auto-delete after ringing.',
      iconKey: 'reminders',
    },
  ]),
  '2.17.2': Object.freeze([
    {
      id: 'v2172-xp-and-streak',
      targetElementId: 'section-account-xp',
      targetTab: 'desk',
      opensModal: 'account',
      sectionTag: 'v2.17.2 · XP & Streak',
      title: 'New XP Math & Open Streak',
      whatItIsFor:
        'Tap (i) beside Piggybank for exact XP rules. Profile streak now tracks daily app opens.',
      iconKey: 'achievements',
    },
    {
      id: 'v2172-sleep-and-habits',
      targetElementId: 'section-habits',
      targetTab: 'desk',
      sectionTag: 'v2.17.2 · Sleep & Habits',
      title: 'Habits Controls, XP Toggle & Tiers',
      whatItIsFor:
        'Customize manages existing habits, Edit opens one directly, and bottom + adds new habits. Earn XP switch is fixed, Sleep adds +, and streaks hit Crown (10+), Red Glow (20+), and Gold Master (50+).',
      iconKey: 'habits',
    },
    {
      id: 'v2172-tasks-and-graphs',
      targetElementId: 'section-tasks',
      targetTab: 'desk',
      sectionTag: 'v2.17.2 · Tasks & Graphs',
      title: 'Done Date & Graph Arrows',
      whatItIsFor:
        'Completed tasks now show their completed date, and progress graphs include < > arrows to step periods.',
      iconKey: 'tasks',
    },
    {
      id: 'v2172-kaira-and-vault',
      targetElementId: 'section-focus',
      targetTab: 'desk',
      sectionTag: 'v2.17.2 · Kaira & Vault',
      title: 'Kaira Rename & Bank-Only Vault',
      whatItIsFor:
        'Assistant is now Kaira with required setup answers. Vault of Lost Time appears only in 6h Bank mode.',
      iconKey: 'focus',
    },
  ]),
};

const NO_TUTORIAL_STEPS: readonly string[] = Object.freeze([]);
const NO_CUSTOM_RELEASE_STEPS: readonly ReleaseTutorialStep[] = Object.freeze([]);

export function getReleaseTutorialStepIds(version: string): readonly string[] {
  return RELEASE_TUTORIAL_STEP_IDS_BY_VERSION[version] ?? NO_TUTORIAL_STEPS;
}

export function getReleaseTutorialSteps(version: string): readonly ReleaseTutorialStep[] {
  return RELEASE_TUTORIAL_CUSTOM_STEPS_BY_VERSION[version] ?? NO_CUSTOM_RELEASE_STEPS;
}

export function hasReleaseTutorial(version: string): boolean {
  return (
    getReleaseTutorialSteps(version).length > 0 || getReleaseTutorialStepIds(version).length > 0
  );
}

export function shouldShowReleaseTutorial(
  version: string,
  preferences: ReleaseTutorialPreferences = {}
): boolean {
  if (!hasReleaseTutorial(version) || preferences.doNotShowFeatureUpdates) {
    return false;
  }
  return !preferences.seenFeatureTutorialVersions?.includes(version);
}

export function markReleaseTutorialSeen<T extends ReleaseTutorialPreferences>(
  preferences: T,
  version: string
): T {
  if (!hasReleaseTutorial(version)) return preferences;

  const seenVersions = Array.isArray(preferences.seenFeatureTutorialVersions)
    ? preferences.seenFeatureTutorialVersions.filter((item): item is string => typeof item === 'string')
    : [];
  if (seenVersions.includes(version)) return preferences;

  return {
    ...preferences,
    seenFeatureTutorialVersions: [...seenVersions, version],
  };
}
