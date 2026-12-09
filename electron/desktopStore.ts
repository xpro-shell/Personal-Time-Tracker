import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_DESKTOP_PREFERENCES,
  DesktopPreferences,
  DesktopTimerSyncSnapshot,
  mergeDesktopPreferences,
  sanitizeDesktopPreferences,
  sanitizeTimerSyncSnapshot,
} from './validation';

const PREFERENCES_FILE = 'desktop-preferences.json';
const TIMER_STATE_FILE = 'desktop-timer-state.json';

function readJsonSafe(filePath: string): unknown {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  try {
    const dir = path.dirname(filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmpPath, filePath);
  } catch {
    // Ignore transient disk write failures safely without deleting existing file
  }
}

export class DesktopUserDataStore {
  private readonly prefsPath: string;
  private readonly timerPath: string;
  private cachedPrefs: DesktopPreferences | null = null;
  private cachedTimer: DesktopTimerSyncSnapshot | null = null;

  constructor(userDataDir: string) {
    const base = path.resolve(userDataDir);
    this.prefsPath = path.join(base, PREFERENCES_FILE);
    this.timerPath = path.join(base, TIMER_STATE_FILE);
  }

  getPreferences(): DesktopPreferences {
    if (this.cachedPrefs) return this.cachedPrefs;
    const raw = readJsonSafe(this.prefsPath);
    const clean = raw ? sanitizeDesktopPreferences(raw) : { ...DEFAULT_DESKTOP_PREFERENCES };
    this.cachedPrefs = clean;
    return clean;
  }

  updatePreferences(patch: unknown): DesktopPreferences {
    const current = this.getPreferences();
    const next = mergeDesktopPreferences(current, patch);
    this.cachedPrefs = next;
    writeJsonAtomic(this.prefsPath, next);
    return next;
  }

  getTimerSnapshot(): DesktopTimerSyncSnapshot | null {
    if (this.cachedTimer) return this.cachedTimer;
    const raw = readJsonSafe(this.timerPath);
    const clean = sanitizeTimerSyncSnapshot(raw);
    this.cachedTimer = clean;
    return clean;
  }

  saveTimerSnapshot(rawSnapshot: unknown): DesktopTimerSyncSnapshot | null {
    const clean = sanitizeTimerSyncSnapshot(rawSnapshot);
    if (!clean) return null;
    this.cachedTimer = clean;
    writeJsonAtomic(this.timerPath, clean);
    return clean;
  }
}
