import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getReleaseTutorialSteps,
  hasReleaseTutorial,
  markReleaseTutorialSeen,
  shouldShowReleaseTutorial,
} from '../releaseTutorials';

test('v2.17.1 release tutorial exposes only the finalized v2.17.1 updated feature guide steps', () => {
  assert.equal(hasReleaseTutorial('2.17.1'), true);
  const steps = getReleaseTutorialSteps('2.17.1');
  assert.equal(steps.length, 4);
  assert.deepEqual(
    steps.map((step) => step.id),
    [
      'v2171-partial-focus',
      'v2171-profile-level',
      'v2171-weekly-progress',
      'v2171-reminders-alarms',
    ]
  );
  assert.equal(steps[0].targetElementId, 'section-focus');
  assert.equal(steps[1].targetElementId, 'section-account-xp');
  assert.equal(steps[1].opensModal, 'account');
  assert.equal(steps[2].targetElementId, 'section-timeline');
  assert.equal(steps[3].targetElementId, 'section-settings-reminders');
  assert.equal(steps[3].opensModal, 'settings');
  assert.equal(steps[3].settingsTab, 'reminders');
});

test('v2.17.1 update guide shows for existing users even when doNotShowAgain is true, and marks seen cleanly', () => {
  const existingUserPrefs = {
    doNotShowAgain: true,
    seenFeatureTutorialVersions: ['2.15.0'],
  };

  assert.equal(shouldShowReleaseTutorial('2.17.1', existingUserPrefs), true);

  const afterSeen = markReleaseTutorialSeen(existingUserPrefs, '2.17.1');
  assert.deepEqual(afterSeen.seenFeatureTutorialVersions, ['2.15.0', '2.17.1']);
  assert.equal(afterSeen.doNotShowAgain, true);
  assert.equal(shouldShowReleaseTutorial('2.17.1', afterSeen), false);
});

test('doNotShowFeatureUpdates suppresses release update guides cleanly', () => {
  assert.equal(
    shouldShowReleaseTutorial('2.17.1', {
      doNotShowFeatureUpdates: true,
      seenFeatureTutorialVersions: [],
    }),
    false
  );
  assert.equal(shouldShowReleaseTutorial('2.99.0', {}), false);
});
