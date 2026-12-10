import assert from 'node:assert/strict';
import test from 'node:test';
import {
  resetAllLocalAppData,
  STORAGE_KEYS,
  writeLocalData,
} from '../localDb';
import {
  createDefaultOnboardingRecord,
  recommendStudyPlanFromAnswers,
  sanitizeOnboardingRecord,
  shouldLaunchFirstTimeOnboarding,
} from '../onboarding';

function setupMockStorage(): Map<string, string> {
  const store = new Map<string, string>();
  const mockLocalStorage = {
    get length() {
      return store.size;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
    removeItem(key: string) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };

  Object.defineProperty(globalThis, 'localStorage', {
    value: mockLocalStorage,
    configurable: true,
  });
  Object.defineProperty(globalThis, 'sessionStorage', {
    value: mockLocalStorage,
    configurable: true,
  });

  return store;
}

test('Onboarding rubric selects matching study mode, awards personal archetype tag, and appreciates user by name', () => {
  const examRec = recommendStudyPlanFromAnswers({
    userName: 'Aarav',
    purpose: 'exam_mastery',
    referralSource: 'friend_circle',
    rhythm: 'quota_6h',
    challenge: 'unstructured_hours',
  });
  assert.equal(examRec.recommendedMode, 'bank');
  assert.equal(examRec.archetypeTag, 'Deep Work Architect');
  assert.ok(examRec.appreciationHeadline.includes('Aarav'));
  assert.equal(examRec.starterSteps.length, 3);

  const memoryRec = recommendStudyPlanFromAnswers({
    userName: 'Maya',
    purpose: 'memory_retention',
    referralSource: 'youtube_creator',
    rhythm: 'exam_50',
    challenge: 'forgetting_material',
  });
  assert.ok(
    memoryRec.recommendedMode === 'spaced_repetition' ||
      memoryRec.recommendedMode === 'active_recall'
  );
  assert.ok(memoryRec.appreciationHeadline.includes('Maya'));

  const sprintRec = recommendStudyPlanFromAnswers({
    userName: 'Alex',
    purpose: 'deep_craft',
    referralSource: 'github_opensource',
    rhythm: 'sprint_25',
    challenge: 'overwork_burnout',
  });
  assert.equal(sprintRec.recommendedMode, 'pomodoro');
  assert.equal(sprintRec.archetypeTag, 'Rhythm Sprinter');

  const kaizenRec = recommendStudyPlanFromAnswers({
    userName: 'Lina',
    purpose: 'gentle_consistency',
    referralSource: 'reddit_community',
    rhythm: 'micro_steps',
    challenge: 'procrastination_start',
  });
  assert.equal(kaizenRec.recommendedMode, 'kaizen');
  assert.equal(kaizenRec.archetypeTag, 'Steady Kaizen Builder');

  const hanseiRec = recommendStudyPlanFromAnswers({
    userName: 'Kenji',
    purpose: 'mindful_balance',
    referralSource: 'search_discovery',
    rhythm: 'reflective_flow',
    challenge: 'lack_of_review',
  });
  assert.equal(hanseiRec.recommendedMode, 'hansei');
  assert.equal(hanseiRec.archetypeTag, 'Reflective Scholar');
});

test('shouldLaunchFirstTimeOnboarding triggers only on fresh/reset devices and preserves upgrading users', () => {
  const fresh = createDefaultOnboardingRecord();

  assert.equal(
    shouldLaunchFirstTimeOnboarding({
      onboarding: fresh,
      entriesCount: 0,
      totalXp: 0,
      tutorialDoNotShowAgain: false,
      hasSeenAnyVersion: false,
    }),
    true
  );

  // Returning user upgrading from an earlier release
  assert.equal(
    shouldLaunchFirstTimeOnboarding({
      onboarding: fresh,
      entriesCount: 12,
      totalXp: 0,
      tutorialDoNotShowAgain: false,
      hasSeenAnyVersion: false,
    }),
    false
  );

  assert.equal(
    shouldLaunchFirstTimeOnboarding({
      onboarding: fresh,
      entriesCount: 0,
      totalXp: 150,
      tutorialDoNotShowAgain: false,
      hasSeenAnyVersion: false,
    }),
    false
  );

  assert.equal(
    shouldLaunchFirstTimeOnboarding({
      onboarding: fresh,
      entriesCount: 0,
      totalXp: 0,
      tutorialDoNotShowAgain: true,
      hasSeenAnyVersion: false,
    }),
    false
  );

  assert.equal(
    shouldLaunchFirstTimeOnboarding({
      onboarding: fresh,
      entriesCount: 0,
      totalXp: 0,
      tutorialDoNotShowAgain: false,
      hasSeenAnyVersion: true,
    }),
    false
  );

  // Completed onboarding never re-launches
  assert.equal(
    shouldLaunchFirstTimeOnboarding({
      onboarding: sanitizeOnboardingRecord({ version: 1, completed: true }),
      entriesCount: 0,
      totalXp: 0,
      tutorialDoNotShowAgain: false,
      hasSeenAnyVersion: false,
    }),
    false
  );
});

test('resetAllLocalAppData clears stored tracker records, UI prefs, seen version, and onboarding flags', async () => {
  const store = setupMockStorage();

  await writeLocalData(STORAGE_KEYS.PROFILE, {
    displayName: 'Alex',
    archetypeTag: 'Rhythm Sprinter',
    totalXp: 420,
  });
  await writeLocalData(STORAGE_KEYS.ONBOARDING, { version: 1, completed: true });
  await writeLocalData(STORAGE_KEYS.TUTORIAL_PREFS, {
    doNotShowAgain: true,
    claimedBonus: true,
  });
  localStorage.setItem('ptt_seen_app_version_v1', '2.15.0');
  localStorage.setItem('ptt_studio_theme_v1', 'pearl');
  sessionStorage.setItem('hasSeenDeskIntro', 'true');

  assert.ok(store.size >= 5);

  await resetAllLocalAppData();

  assert.equal(localStorage.getItem('ptt_seen_app_version_v1'), null);
  assert.equal(localStorage.getItem('ptt_studio_theme_v1'), null);
  assert.equal(localStorage.getItem('ptt_offline_onboarding'), null);
  assert.equal(localStorage.getItem('ptt_offline_profile'), null);
  assert.equal(sessionStorage.getItem('hasSeenDeskIntro'), null);

  assert.equal(
    shouldLaunchFirstTimeOnboarding({
      onboarding: sanitizeOnboardingRecord(null),
      entriesCount: 0,
      totalXp: 0,
      tutorialDoNotShowAgain: false,
      hasSeenAnyVersion: false,
    }),
    true
  );
});
