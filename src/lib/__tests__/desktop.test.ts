import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { DesktopUserDataStore } from '../../../electron/desktopStore';
import {
  APP_ORIGIN,
  isAllowedExternalUrl,
  isTrustedAppUrl,
  mergeDesktopPreferences,
  resolveAppDistFilePath,
  sanitizeAiServerUrl,
  sanitizeDesktopNotificationInput,
  sanitizeTimerControlAction,
  sanitizeTimerSyncSnapshot,
} from '../../../electron/validation';
import {
  resolveAiServerEndpoints,
  validateOptionalAiServerUrl,
} from '../electronBridge';
import { buildGrowthAnalyticsSnapshot } from '../growthChatbotEngine';

test('Electron URL & navigation security: blocks unsafe schemes and untrusted origins', () => {
  assert.equal(isAllowedExternalUrl('https://github.com/example'), true);
  assert.equal(isAllowedExternalUrl('http://localhost:3000'), true);
  assert.equal(isAllowedExternalUrl('javascript:alert(1)'), false);
  assert.equal(isAllowedExternalUrl('file:///C:/Windows/System32/calc.exe'), false);
  assert.equal(isAllowedExternalUrl('data:text/html,<script>'), false);
  assert.equal(isAllowedExternalUrl(''), false);

  assert.equal(isTrustedAppUrl(`${APP_ORIGIN}/`), true);
  assert.equal(isTrustedAppUrl(`${APP_ORIGIN}/#desktop-timer`), true);
  assert.equal(isTrustedAppUrl('http://127.0.0.1:3000/', 'http://127.0.0.1:3000'), true);
  assert.equal(isTrustedAppUrl('https://evil.example.com/', 'http://127.0.0.1:3000'), false);
});

test('Electron protocol confinement: keeps asset reads strictly inside dist directory', () => {
  const tmpDist = fs.mkdtempSync(path.join(os.tmpdir(), 'ptt-dist-'));
  try {
    const assetsDir = path.join(tmpDist, 'assets');
    fs.mkdirSync(assetsDir, { recursive: true });
    const indexHtml = path.join(tmpDist, 'index.html');
    const jsBundle = path.join(assetsDir, 'app.js');
    fs.writeFileSync(indexHtml, '<!doctype html>', 'utf8');
    fs.writeFileSync(jsBundle, 'console.log(1);', 'utf8');

    assert.equal(resolveAppDistFilePath(tmpDist, `${APP_ORIGIN}/`), indexHtml);
    assert.equal(resolveAppDistFilePath(tmpDist, `${APP_ORIGIN}/assets/app.js`), jsBundle);
    assert.equal(resolveAppDistFilePath(tmpDist, `${APP_ORIGIN}/desk`), indexHtml);

    // Traversal, null bytes, missing static files, and wrong hosts are rejected
    assert.equal(resolveAppDistFilePath(tmpDist, `${APP_ORIGIN}/../package.json`), null);
    assert.equal(resolveAppDistFilePath(tmpDist, `${APP_ORIGIN}/assets/%2e%2e/package.json`), null);
    assert.equal(resolveAppDistFilePath(tmpDist, `${APP_ORIGIN}/assets/missing.js`), null);
    assert.equal(resolveAppDistFilePath(tmpDist, 'https://other-host/assets/app.js'), null);
  } finally {
    fs.rmSync(tmpDist, { recursive: true, force: true });
  }
});

test('Electron AI endpoint validation: offline by default, rejects insecure remote URLs & credentials', () => {
  assert.deepEqual(sanitizeAiServerUrl(''), { ok: true, url: '' });
  assert.deepEqual(sanitizeAiServerUrl('https://tracker.example.com///'), {
    ok: true,
    url: 'https://tracker.example.com',
  });
  assert.equal(sanitizeAiServerUrl('http://remote.example.com').ok, false);
  assert.equal(sanitizeAiServerUrl('https://user:pass@tracker.example.com').ok, false);
  assert.equal(sanitizeAiServerUrl('https://169.254.169.254').ok, false);
  assert.equal(validateOptionalAiServerUrl('http://localhost:3000').ok, true);

  // Packaged app:// runtime without custom URL stays offline (zero /api network attempts)
  const offlineRes = resolveAiServerEndpoints({
    isElectron: true,
    originProtocol: 'app:',
    configuredServerUrl: '',
  });
  assert.equal(offlineRes.enabled, false);
  assert.equal(offlineRes.statusUrl, null);

  // Configured valid URL enables server endpoints
  const remoteRes = resolveAiServerEndpoints({
    isElectron: true,
    originProtocol: 'app:',
    configuredServerUrl: 'https://tracker.example.com/',
  });
  assert.equal(remoteRes.enabled, true);
  assert.equal(remoteRes.statusUrl, 'https://tracker.example.com/api/growth-status');
  assert.equal(remoteRes.chatUrl, 'https://tracker.example.com/api/growth-chat');
});

test('Electron IPC validation & per-user AppData persistence survive restarts safely', () => {
  const tmpUserData = fs.mkdtempSync(path.join(os.tmpdir(), 'ptt-userdata-'));
  try {
    const store1 = new DesktopUserDataStore(tmpUserData);
    assert.equal(store1.getPreferences().trayEnabled, false);
    assert.equal(store1.getPreferences().aiServerUrl, '');

    const updated = store1.updatePreferences({
      trayEnabled: true,
      aiServerUrl: 'https://coach.example.com/',
      mainBounds: { x: 100, y: 100, width: 1280, height: 800 },
    });
    assert.equal(updated.trayEnabled, true);
    assert.equal(updated.aiServerUrl, 'https://coach.example.com');

    // Invalid URL inside patch must not overwrite valid preference
    const mergedInvalid = mergeDesktopPreferences(updated, {
      aiServerUrl: 'javascript:evil()',
      trayEnabled: false,
    });
    assert.equal(mergedInvalid.aiServerUrl, 'https://coach.example.com');
    assert.equal(mergedInvalid.trayEnabled, false);

    // Save running timer snapshot across restart
    const targetEndMs = Date.now() + 15 * 60_000;
    const savedTimer = store1.saveTimerSnapshot({
      updatedAtMs: Date.now(),
      activeTab: 'timer',
      studioTheme: 'emerald',
      countdown: {
        status: 'running',
        durationMs: 25 * 60_000,
        targetEndMs,
        remainingPausedMs: 15 * 60_000,
        label: 'Deep Focus',
      },
      stopwatch: {
        status: 'idle',
        startedAtMs: null,
        accumulatedMs: 0,
        laps: [],
      },
    });
    assert.ok(savedTimer);

    // Simulate fresh process restart with new DesktopUserDataStore on same userData dir
    const store2 = new DesktopUserDataStore(tmpUserData);
    assert.equal(store2.getPreferences().trayEnabled, true);
    assert.equal(store2.getPreferences().aiServerUrl, 'https://coach.example.com');
    assert.equal(store2.getTimerSnapshot()?.countdown.status, 'running');
    assert.equal(store2.getTimerSnapshot()?.countdown.targetEndMs, targetEndMs);
  } finally {
    fs.rmSync(tmpUserData, { recursive: true, force: true });
  }
});

test('Electron IPC payload sanitizers & private bad-habits isolation', () => {
  assert.equal(sanitizeDesktopNotificationInput(null), null);
  assert.equal(sanitizeDesktopNotificationInput({ title: '   ' }), null);

  const notif = sanitizeDesktopNotificationInput({
    id: 'rem_1',
    title: 'Focus\nCheck-In',
    body: 'Keep going on deep work\u0007',
    kind: 'study_motivation',
    routeTarget: { tab: 'desk', sectionId: 'section-study' },
  });
  assert.equal(notif?.title, 'Focus Check-In');
  assert.equal(notif?.body, 'Keep going on deep work');
  assert.deepEqual(notif?.routeTarget, { tab: 'desk', sectionId: 'section-study' });

  assert.equal(sanitizeTimerControlAction('toggle_countdown'), 'toggle_countdown');
  assert.equal(sanitizeTimerControlAction('rm -rf /'), null);

  assert.equal(
    sanitizeTimerSyncSnapshot({ countdown: 'bad', stopwatch: {} }),
    null
  );

  // Ensure analytics summary payload never exposes private badHabits data
  const snapshot = buildGrowthAnalyticsSnapshot({
    entries: [],
    habits: [],
    vaultEntries: [],
    achievementsCount: 0,
    profile: {
      email: 'local@desktop.app',
      displayName: 'Focus Pilot',
      totalXp: 120,
      level: 1,
      currentStreak: 2,
      lastActiveDate: '2026-12-08',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-08T00:00:00.000Z',
    },
    selectedDate: '2026-12-08',
  });
  const jsonText = JSON.stringify(snapshot).toLowerCase();
  assert.equal(jsonText.includes('badhabit'), false);
  assert.equal(jsonText.includes('did_it'), false);
});
