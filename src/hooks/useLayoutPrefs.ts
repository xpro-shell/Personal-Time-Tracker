import { useCallback, useState } from 'react';

export const LAYOUT_PREFS_STORAGE_KEY = 'ptt_layout_prefs_v1';

export interface LayoutPrefs {
  deskTimer: boolean;
  breakBank: boolean;
  sleep: boolean;
  habits: boolean;
  life: boolean;
  achievements: boolean;
  rankPulse: boolean;
}

export type LayoutSectionKey = keyof LayoutPrefs;
export type LayoutPresetId = 'everything' | 'balanced' | 'pure_focus';

export const DEFAULT_LAYOUT_PREFS: LayoutPrefs = {
  deskTimer: true,
  breakBank: true,
  sleep: true,
  habits: true,
  life: true,
  achievements: true,
  rankPulse: true,
};

export const LAYOUT_PRESETS: Record<LayoutPresetId, LayoutPrefs> = {
  everything: {
    deskTimer: true,
    breakBank: true,
    sleep: true,
    habits: true,
    life: true,
    achievements: true,
    rankPulse: true,
  },
  balanced: {
    deskTimer: true,
    breakBank: true,
    sleep: true,
    habits: true,
    life: false,
    achievements: false,
    rankPulse: false,
  },
  pure_focus: {
    deskTimer: false,
    breakBank: false,
    sleep: false,
    habits: false,
    life: false,
    achievements: false,
    rankPulse: false,
  },
};

const LAYOUT_KEYS: LayoutSectionKey[] = [
  'deskTimer',
  'breakBank',
  'sleep',
  'habits',
  'life',
  'achievements',
  'rankPulse',
];

export function sanitizeLayoutPrefs(raw: unknown): LayoutPrefs {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_LAYOUT_PREFS };
  }
  const obj = raw as Record<string, unknown>;
  const result: LayoutPrefs = { ...DEFAULT_LAYOUT_PREFS };
  for (const key of LAYOUT_KEYS) {
    result[key] = typeof obj[key] === 'boolean' ? (obj[key] as boolean) : true;
  }
  return result;
}

export function readLayoutPrefs(): LayoutPrefs {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_LAYOUT_PREFS };
    const raw = localStorage.getItem(LAYOUT_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LAYOUT_PREFS };
    const parsed = JSON.parse(raw) as unknown;
    return sanitizeLayoutPrefs(parsed);
  } catch {
    return { ...DEFAULT_LAYOUT_PREFS };
  }
}

export function writeLayoutPrefs(prefs: LayoutPrefs): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(LAYOUT_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage write failure
  }
}

export function getActiveLayoutPreset(prefs: LayoutPrefs): LayoutPresetId | 'custom' {
  const matches = (preset: LayoutPrefs) =>
    LAYOUT_KEYS.every((k) => prefs[k] === preset[k]);

  if (matches(LAYOUT_PRESETS.everything)) return 'everything';
  if (matches(LAYOUT_PRESETS.balanced)) return 'balanced';
  if (matches(LAYOUT_PRESETS.pure_focus)) return 'pure_focus';
  return 'custom';
}

export function useLayoutPrefs() {
  const [layoutPrefs, setLayoutPrefsState] = useState<LayoutPrefs>(() => readLayoutPrefs());

  const setLayoutPrefs = useCallback((next: LayoutPrefs | ((prev: LayoutPrefs) => LayoutPrefs)) => {
    setLayoutPrefsState((prev) => {
      const resolved = sanitizeLayoutPrefs(typeof next === 'function' ? next(prev) : next);
      writeLayoutPrefs(resolved);
      return resolved;
    });
  }, []);

  const updateLayoutPref = useCallback(
    (key: LayoutSectionKey, value: boolean) => {
      setLayoutPrefs((prev) => ({
        ...prev,
        [key]: value,
      }));
    },
    [setLayoutPrefs]
  );

  const applyLayoutPreset = useCallback(
    (presetId: LayoutPresetId) => {
      setLayoutPrefs({ ...LAYOUT_PRESETS[presetId] });
    },
    [setLayoutPrefs]
  );

  const reloadLayoutPrefs = useCallback(() => {
    setLayoutPrefsState(readLayoutPrefs());
  }, []);

  return {
    layoutPrefs,
    setLayoutPrefs,
    updateLayoutPref,
    applyLayoutPreset,
    reloadLayoutPrefs,
  };
}
