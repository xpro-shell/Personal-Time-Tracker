export interface ReleaseTutorialPreferences {
  seenFeatureTutorialVersions?: readonly string[];
  doNotShowFeatureUpdates?: boolean;
  // Kept in the type so legacy preferences can be passed through. This setting
  // only controls the full walkthrough and intentionally does not suppress release guides.
  doNotShowAgain?: boolean;
}

/**
 * Register the existing walkthrough steps that explain each release's new features.
 * When CURRENT_APP_VERSION changes, add the relevant step IDs for that release here.
 * This keeps update guides short and prevents replaying the full tutorial.
 */
export const RELEASE_TUTORIAL_STEP_IDS_BY_VERSION: Readonly<Record<string, readonly string[]>> = {
  '2.15.0': Object.freeze(['profile-identity', 'settings-games', 'settings-data']),
};

const NO_TUTORIAL_STEPS: readonly string[] = Object.freeze([]);

export function getReleaseTutorialStepIds(version: string): readonly string[] {
  return RELEASE_TUTORIAL_STEP_IDS_BY_VERSION[version] ?? NO_TUTORIAL_STEPS;
}

export function shouldShowReleaseTutorial(
  version: string,
  preferences: ReleaseTutorialPreferences = {}
): boolean {
  if (getReleaseTutorialStepIds(version).length === 0 || preferences.doNotShowFeatureUpdates) {
    return false;
  }
  return !preferences.seenFeatureTutorialVersions?.includes(version);
}

export function markReleaseTutorialSeen<T extends ReleaseTutorialPreferences>(
  preferences: T,
  version: string
): T {
  if (getReleaseTutorialStepIds(version).length === 0) return preferences;

  const seenVersions = Array.isArray(preferences.seenFeatureTutorialVersions)
    ? preferences.seenFeatureTutorialVersions.filter((item): item is string => typeof item === 'string')
    : [];
  if (seenVersions.includes(version)) return preferences;

  return {
    ...preferences,
    seenFeatureTutorialVersions: [...seenVersions, version],
  };
}
