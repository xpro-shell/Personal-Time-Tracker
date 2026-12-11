import { useCallback, useState } from 'react';

export const LAYOUT_PREFS_STORAGE_KEY = 'ptt_layout_prefs_v1';

export type HomepageFocusFirst = 'command' | 'timetable' | 'focus' | 'habits' | 'timeline';

export type DeskSectionId =
  | 'command'
  | 'timetable'
  | 'tasks'
  | 'focus'
  | 'habits'
  | 'timeline';

export type HomeSectionId = DeskSectionId;

export type AppTabId =
  | 'desk'
  | 'timeline'
  | 'weekly_review'
  | 'timetable'
  | 'tasks'
  | 'achievements'
  | 'vault'
  | 'screentime';

export const DEFAULT_SECTION_ORDER: DeskSectionId[] = [
  'command',
  'timetable',
  'tasks',
  'focus',
  'habits',
  'timeline',
];

export const SECTION_ORDER_PRESETS: Record<
  'tracker_first' | 'planner_first' | 'tasks_first',
  DeskSectionId[]
> = {
  tracker_first: ['command', 'focus', 'tasks', 'timetable', 'habits', 'timeline'],
  planner_first: ['timetable', 'tasks', 'command', 'focus', 'habits', 'timeline'],
  tasks_first: ['tasks', 'command', 'timetable', 'focus', 'habits', 'timeline'],
};

export const DEFAULT_TAB_ORDER: AppTabId[] = [
  'desk',
  'timeline',
  'weekly_review',
  'timetable',
  'tasks',
  'achievements',
  'vault',
  'screentime',
];

export interface LayoutPrefs {
  deskTimer: boolean;
  timetable: boolean;
  tasks: boolean;
  breakBank: boolean;
  sleep: boolean;
  habits: boolean;
  life: boolean;
  achievements: boolean;
  rankPulse: boolean;
  focusFirst: HomepageFocusFirst;
  sectionOrder: HomeSectionId[];
  tabOrder: AppTabId[];
  vaultAutoSummarize: boolean;
}

export type LayoutSectionKey =
  | 'deskTimer'
  | 'timetable'
  | 'tasks'
  | 'breakBank'
  | 'sleep'
  | 'habits'
  | 'life'
  | 'achievements'
  | 'rankPulse';

export type LayoutPresetId = 'everything' | 'balanced' | 'pure_focus';

const VALID_FOCUS_FIRST: ReadonlySet<HomepageFocusFirst> = new Set([
  'command',
  'timetable',
  'focus',
  'habits',
  'timeline',
]);

const VALID_SECTION_IDS: ReadonlySet<HomeSectionId> = new Set(DEFAULT_SECTION_ORDER);
const VALID_TAB_IDS: ReadonlySet<AppTabId> = new Set(DEFAULT_TAB_ORDER);

export const DEFAULT_LAYOUT_PREFS: LayoutPrefs = {
  deskTimer: true,
  timetable: false,
  tasks: true,
  breakBank: true,
  sleep: true,
  habits: true,
  life: true,
  achievements: true,
  rankPulse: true,
  focusFirst: 'command',
  sectionOrder: [...DEFAULT_SECTION_ORDER],
  tabOrder: [...DEFAULT_TAB_ORDER],
  vaultAutoSummarize: true,
};

export const LAYOUT_PRESETS: Record<
  LayoutPresetId,
  Omit<LayoutPrefs, 'focusFirst' | 'sectionOrder' | 'tabOrder' | 'vaultAutoSummarize'>
> = {
  everything: {
    deskTimer: true,
    timetable: true,
    tasks: true,
    breakBank: true,
    sleep: true,
    habits: true,
    life: true,
    achievements: true,
    rankPulse: true,
  },
  balanced: {
    deskTimer: true,
    timetable: false,
    tasks: true,
    breakBank: true,
    sleep: true,
    habits: true,
    life: false,
    achievements: false,
    rankPulse: false,
  },
  pure_focus: {
    deskTimer: false,
    timetable: false,
    tasks: true,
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
  'timetable',
  'tasks',
  'breakBank',
  'sleep',
  'habits',
  'life',
  'achievements',
  'rankPulse',
];

function sanitizeOrderList<T extends string>(
  raw: unknown,
  validSet: ReadonlySet<T>,
  defaults: readonly T[]
): T[] {
  if (!Array.isArray(raw)) return [...defaults];
  const seen = new Set<T>();
  const clean: T[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && validSet.has(item as T) && !seen.has(item as T)) {
      seen.add(item as T);
      clean.push(item as T);
    }
  }
  for (const def of defaults) {
    if (!seen.has(def)) {
      seen.add(def);
      clean.push(def);
    }
  }
  return clean;
}

export function mergeVisibleOrder<T extends string>(
  fullOrder: readonly T[],
  visibleNewOrder: readonly T[]
): T[] {
  const visibleSet = new Set<T>(visibleNewOrder);
  let cursor = 0;
  return fullOrder.map((item) => {
    if (visibleSet.has(item) && cursor < visibleNewOrder.length) {
      return visibleNewOrder[cursor++];
    }
    return item;
  });
}

function deriveFocusFirstFromOrder(order: readonly HomeSectionId[]): HomepageFocusFirst {
  for (const id of order) {
    if (id !== 'tasks' && VALID_FOCUS_FIRST.has(id as HomepageFocusFirst)) {
      return id as HomepageFocusFirst;
    }
  }
  return 'command';
}

export function sanitizeLayoutPrefs(raw: unknown): LayoutPrefs {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      ...DEFAULT_LAYOUT_PREFS,
      sectionOrder: [...DEFAULT_SECTION_ORDER],
      tabOrder: [...DEFAULT_TAB_ORDER],
    };
  }
  const obj = raw as Record<string, unknown>;
  const result: LayoutPrefs = {
    ...DEFAULT_LAYOUT_PREFS,
    sectionOrder: [...DEFAULT_SECTION_ORDER],
    tabOrder: [...DEFAULT_TAB_ORDER],
  };
  for (const key of LAYOUT_KEYS) {
    result[key] =
      typeof obj[key] === 'boolean' ? (obj[key] as boolean) : DEFAULT_LAYOUT_PREFS[key];
  }

  const rawFocusFirst = obj.focusFirst as HomepageFocusFirst;
  const validFocusFirst =
    typeof rawFocusFirst === 'string' && VALID_FOCUS_FIRST.has(rawFocusFirst)
      ? rawFocusFirst
      : 'command';

  if (Array.isArray(obj.sectionOrder)) {
    result.sectionOrder = sanitizeOrderList(
      obj.sectionOrder,
      VALID_SECTION_IDS,
      DEFAULT_SECTION_ORDER
    );
  } else {
    // Migrate existing focusFirst preference seamlessly
    result.sectionOrder =
      validFocusFirst === 'command'
        ? [...DEFAULT_SECTION_ORDER]
        : [
            validFocusFirst,
            ...DEFAULT_SECTION_ORDER.filter((id) => id !== validFocusFirst),
          ];
  }

  result.focusFirst = Array.isArray(obj.sectionOrder)
    ? deriveFocusFirstFromOrder(result.sectionOrder)
    : validFocusFirst;

  result.tabOrder = sanitizeOrderList(obj.tabOrder, VALID_TAB_IDS, DEFAULT_TAB_ORDER);
  result.vaultAutoSummarize =
    typeof obj.vaultAutoSummarize === 'boolean' ? obj.vaultAutoSummarize : true;
  return result;
}

export function readLayoutPrefs(): LayoutPrefs {
  try {
    if (typeof localStorage === 'undefined') {
      return sanitizeLayoutPrefs(null);
    }
    const raw = localStorage.getItem(LAYOUT_PREFS_STORAGE_KEY);
    if (!raw) return sanitizeLayoutPrefs(null);
    const parsed = JSON.parse(raw) as unknown;
    return sanitizeLayoutPrefs(parsed);
  } catch {
    return sanitizeLayoutPrefs(null);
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
  const matches = (
    preset: Omit<LayoutPrefs, 'focusFirst' | 'sectionOrder' | 'tabOrder' | 'vaultAutoSummarize'>
  ) => LAYOUT_KEYS.every((k) => prefs[k] === preset[k]);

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

  const updateFocusFirst = useCallback(
    (focusFirst: HomepageFocusFirst) => {
      setLayoutPrefs((prev) => ({
        ...prev,
        focusFirst,
        sectionOrder: [focusFirst, ...prev.sectionOrder.filter((id) => id !== focusFirst)],
      }));
    },
    [setLayoutPrefs]
  );

  const updateSectionOrder = useCallback(
    (nextOrder: HomeSectionId[]) => {
      setLayoutPrefs((prev) => {
        const clean = sanitizeOrderList(nextOrder, VALID_SECTION_IDS, DEFAULT_SECTION_ORDER);
        return {
          ...prev,
          sectionOrder: clean,
          focusFirst: deriveFocusFirstFromOrder(clean),
        };
      });
    },
    [setLayoutPrefs]
  );

  const updateTabOrder = useCallback(
    (nextOrder: AppTabId[]) => {
      setLayoutPrefs((prev) => ({
        ...prev,
        tabOrder: sanitizeOrderList(nextOrder, VALID_TAB_IDS, DEFAULT_TAB_ORDER),
      }));
    },
    [setLayoutPrefs]
  );

  const resetLayoutOrder = useCallback(() => {
    setLayoutPrefs((prev) => ({
      ...prev,
      focusFirst: 'command',
      sectionOrder: [...DEFAULT_SECTION_ORDER],
      tabOrder: [...DEFAULT_TAB_ORDER],
    }));
  }, [setLayoutPrefs]);

  const applyLayoutPreset = useCallback(
    (presetId: LayoutPresetId) => {
      setLayoutPrefs((prev) => ({
        ...LAYOUT_PRESETS[presetId],
        focusFirst: prev.focusFirst,
        sectionOrder: prev.sectionOrder,
        tabOrder: prev.tabOrder,
        vaultAutoSummarize: prev.vaultAutoSummarize,
      }));
    },
    [setLayoutPrefs]
  );

  const updateVaultAutoSummarize = useCallback(
    (enabled: boolean) => {
      setLayoutPrefs((prev) => ({
        ...prev,
        vaultAutoSummarize: enabled,
      }));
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
    updateFocusFirst,
    updateSectionOrder,
    updateTabOrder,
    resetLayoutOrder,
    applyLayoutPreset,
    updateVaultAutoSummarize,
    reloadLayoutPrefs,
  };
}
