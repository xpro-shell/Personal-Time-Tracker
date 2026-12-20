import React, { createContext, useContext, useEffect, useState } from 'react';
import { readLocalAsync, readLocalSync, STORAGE_KEYS, writeLocalData } from '../lib/localDb';
import { formatLocalYMD, shiftYmd } from '../lib/sessionRollover';
import { UserProfile } from '../types/tracker';

import { clampTotalXp, computeLevelFromTotalXp } from '../lib/xpLedger';

export function computeNextAppOpenStreak(
  prev: Pick<UserProfile, 'appOpenStreak' | 'highestAppOpenStreak' | 'lastAppOpenDate' | 'currentStreak'>,
  todayYmd: string
): { appOpenStreak: number; highestAppOpenStreak: number; lastAppOpenDate: string; changed: boolean } {
  const safePrevStreak = Math.max(
    0,
    Math.round(typeof prev.appOpenStreak === 'number' ? prev.appOpenStreak : prev.currentStreak || 0)
  );
  const safePrevBest = Math.max(
    safePrevStreak,
    Math.round(prev.highestAppOpenStreak || 0)
  );
  const lastDate = prev.lastAppOpenDate;

  if (lastDate === todayYmd) {
    const streak = Math.max(1, safePrevStreak);
    const best = Math.max(safePrevBest, streak);
    return {
      appOpenStreak: streak,
      highestAppOpenStreak: best,
      lastAppOpenDate: todayYmd,
      changed: streak !== prev.appOpenStreak || best !== prev.highestAppOpenStreak,
    };
  }

  const yesterdayYmd = shiftYmd(todayYmd, -1);
  let nextStreak = 1;
  if (lastDate === yesterdayYmd) {
    nextStreak = Math.max(1, safePrevStreak) + 1;
  } else if (!lastDate && safePrevStreak > 0) {
    nextStreak = safePrevStreak + 1;
  }

  const nextBest = Math.max(safePrevBest, nextStreak);
  return {
    appOpenStreak: nextStreak,
    highestAppOpenStreak: nextBest,
    lastAppOpenDate: todayYmd,
    changed: true,
  };
}

interface LocalProfileContextType {
  profile: UserProfile;
  loading: boolean;
  updateDisplayName: (newName: string) => void;
  updateOnboardingIdentity: (newName: string, archetypeTag?: string) => void;
  addXp: (amount: number) => void;
  syncXpAndLevel: (totalXp: number, minLevel?: number) => void;
  updateStreak: (newStreak: number) => void;
  recordAppOpen: (todayYmd?: string) => void;
}

const createDefaultProfile = (): UserProfile => {
  const now = new Date();
  const nowIso = now.toISOString();
  const today = formatLocalYMD(now);
  return {
    email: 'local@desktop.app',
    displayName: 'Focus Pilot',
    totalXp: 0,
    level: 1,
    currentStreak: 1,
    lastActiveDate: today,
    appOpenStreak: 1,
    highestAppOpenStreak: 1,
    lastAppOpenDate: today,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
};

function parseIsoMs(iso?: string): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

const LocalProfileContext = createContext<LocalProfileContextType>({
  profile: createDefaultProfile(),
  loading: false,
  updateDisplayName: () => {},
  updateOnboardingIdentity: () => {},
  addXp: () => {},
  syncXpAndLevel: () => {},
  updateStreak: () => {},
  recordAppOpen: () => {},
});

export const useLocalProfile = () => useContext(LocalProfileContext);

export const LocalProfileProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [profile, setProfile] = useState<UserProfile>(() => {
    const base = {
      ...createDefaultProfile(),
      ...readLocalSync<Partial<UserProfile>>(STORAGE_KEYS.PROFILE, {}),
    };
    const today = formatLocalYMD(new Date());
    const nextOpen = computeNextAppOpenStreak(base, today);
    if (nextOpen.changed) {
      return {
        ...base,
        appOpenStreak: nextOpen.appOpenStreak,
        highestAppOpenStreak: nextOpen.highestAppOpenStreak,
        lastAppOpenDate: nextOpen.lastAppOpenDate,
      };
    }
    return base;
  });
  const [loading, setLoading] = useState<boolean>(true);

  const recordAppOpen = (overrideTodayYmd?: string) => {
    const today = overrideTodayYmd || formatLocalYMD(new Date());
    setProfile((prev) => {
      const nextOpen = computeNextAppOpenStreak(prev, today);
      if (!nextOpen.changed) return prev;
      const updated: UserProfile = {
        ...prev,
        appOpenStreak: nextOpen.appOpenStreak,
        highestAppOpenStreak: nextOpen.highestAppOpenStreak,
        lastAppOpenDate: nextOpen.lastAppOpenDate,
        updatedAt: new Date().toISOString(),
      };
      void writeLocalData(STORAGE_KEYS.PROFILE, updated);
      return updated;
    });
  };

  useEffect(() => {
    let active = true;

    const hydrateProfile = (forceOverwrite = false) => {
      readLocalAsync<Partial<UserProfile>>(STORAGE_KEYS.PROFILE, createDefaultProfile()).then(
        (loaded) => {
          if (!active) return;
          const today = formatLocalYMD(new Date());
          const rawNormalized: UserProfile = {
            ...createDefaultProfile(),
            ...loaded,
          };
          const nextOpen = computeNextAppOpenStreak(rawNormalized, today);
          const normalized: UserProfile = nextOpen.changed
            ? {
                ...rawNormalized,
                appOpenStreak: nextOpen.appOpenStreak,
                highestAppOpenStreak: nextOpen.highestAppOpenStreak,
                lastAppOpenDate: nextOpen.lastAppOpenDate,
                updatedAt: new Date().toISOString(),
              }
            : rawNormalized;
          if (nextOpen.changed) {
            void writeLocalData(STORAGE_KEYS.PROFILE, normalized);
          }
          setProfile((prev) => {
            if (forceOverwrite) return normalized;
            const prevUpdated = parseIsoMs(prev.updatedAt);
            const loadedUpdated = parseIsoMs(rawNormalized.updatedAt);
            // Keep whichever version is newer, or prefer the one with recorded XP if same/fresh mount
            if (prevUpdated > loadedUpdated && prev.totalXp !== 0) {
              const prevOpen = computeNextAppOpenStreak(prev, today);
              if (prevOpen.changed) {
                const updatedPrev = {
                  ...prev,
                  appOpenStreak: prevOpen.appOpenStreak,
                  highestAppOpenStreak: prevOpen.highestAppOpenStreak,
                  lastAppOpenDate: prevOpen.lastAppOpenDate,
                  updatedAt: new Date().toISOString(),
                };
                void writeLocalData(STORAGE_KEYS.PROFILE, updatedPrev);
                return updatedPrev;
              }
              return prev;
            }
            if (loaded.totalXp === undefined && prev.totalXp !== 0) {
              return prev;
            }
            return normalized;
          });
          setLoading(false);
        }
      );
    };

    hydrateProfile(false);

    const handleImported = () => hydrateProfile(true);
    const handleVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        recordAppOpen();
      }
    };
    window.addEventListener('ptt-data-imported', handleImported);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      active = false;
      window.removeEventListener('ptt-data-imported', handleImported);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const updateDisplayName = (newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    setProfile((prev) => {
      const updated: UserProfile = {
        ...prev,
        displayName: trimmed,
        updatedAt: new Date().toISOString(),
      };
      void writeLocalData(STORAGE_KEYS.PROFILE, updated);
      return updated;
    });
  };

  const updateOnboardingIdentity = (newName: string, archetypeTag?: string) => {
    const trimmed = newName.trim();
    setProfile((prev) => {
      const updated: UserProfile = {
        ...prev,
        ...(trimmed ? { displayName: trimmed } : {}),
        ...(archetypeTag ? { archetypeTag } : {}),
        updatedAt: new Date().toISOString(),
      };
      void writeLocalData(STORAGE_KEYS.PROFILE, updated);
      return updated;
    });
  };

  const addXp = (amount: number) => {
    setProfile((prev) => {
      const newXp = clampTotalXp((prev.totalXp || 0) + amount);
      // Monotonic level rule: level can go up when totalXp exceeds higher thresholds, never down.
      const newLevel = Math.max(1, prev.level || 1, computeLevelFromTotalXp(newXp));
      if (newXp === prev.totalXp && newLevel === prev.level) {
        return prev;
      }
      const updated: UserProfile = {
        ...prev,
        totalXp: newXp,
        level: newLevel,
        updatedAt: new Date().toISOString(),
      };
      void writeLocalData(STORAGE_KEYS.PROFILE, updated);
      return updated;
    });
  };

  const syncXpAndLevel = (totalXp: number, minLevel = 1) => {
    const safeXp = clampTotalXp(Number.isFinite(totalXp) ? totalXp : 0);
    setProfile((prev) => {
      const safeLevel = Math.max(1, prev.level || 1, minLevel, computeLevelFromTotalXp(safeXp));
      if (safeXp === Math.round(prev.totalXp || 0) && safeLevel === (prev.level || 1)) {
        return prev;
      }
      const updated: UserProfile = {
        ...prev,
        totalXp: safeXp,
        level: safeLevel,
        updatedAt: new Date().toISOString(),
      };
      void writeLocalData(STORAGE_KEYS.PROFILE, updated);
      return updated;
    });
  };

  const updateStreak = (newStreak: number) => {
    setProfile((prev) => {
      const updated: UserProfile = {
        ...prev,
        currentStreak: Math.max(0, newStreak),
        lastActiveDate: formatLocalYMD(new Date()),
        updatedAt: new Date().toISOString(),
      };
      void writeLocalData(STORAGE_KEYS.PROFILE, updated);
      return updated;
    });
  };

  return (
    <LocalProfileContext.Provider
      value={{
        profile,
        loading,
        updateDisplayName,
        updateOnboardingIdentity,
        addXp,
        syncXpAndLevel,
        updateStreak,
        recordAppOpen,
      }}
    >
      {children}
    </LocalProfileContext.Provider>
  );
};
