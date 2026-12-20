export type EntryType = 'study' | 'break' | 'music' | 'content' | 'day_boundary' | 'sleep' | 'habit' | 'life' | 'desk';
export type ActionType = 'start' | 'stop' | 'tick';
export type EntrySource = 'manual' | 'shortcode' | 'review_queue' | 'hourly_checkin' | 'whatsapp';
export type StudioThemeId = 'emerald' | 'violet' | 'cyan' | 'rose' | 'solar' | 'royal' | 'cosmic' | 'amoled' | 'pearl';
export type StudioTextStyleId =
  | 'auto'
  | 'observatory'
  | 'minimal'
  | 'luxury'
  | 'aurora'
  | 'blueprint'
  | 'zen'
  | 'neopop'
  | 'royal'
  | 'monarch'
  | 'orbit'
  | 'crazy';

export type HabitTrackingModeType = 'timed' | 'tick' | 'counter' | 'subhabits';

export interface SubHabitItem {
  id: string;
  title: string;
  description?: string;
}

export interface HabitModeChange {
  date: string; // 'YYYY-MM-DD'
  from: HabitTrackingModeType;
  to: HabitTrackingModeType;
}

export interface CustomHabit {
  id: string;
  name: string;
  description?: string;
  shortcode: string;
  defaultDurationHours: number;
  dailyTargetMinutes: number;
  colorTheme: 'purple' | 'amber' | 'emerald' | 'blue' | 'rose' | 'bronze' | 'indigo';
  iconType: 'music' | 'dumbbell' | 'book' | 'flame' | 'sparkles' | 'code' | 'heart' | 'moon';
  entryType: EntryType;
  trackingMode?: HabitTrackingModeType;
  dailyTargetCount?: number;
  unitLabel?: string;
  targetFrequency?: 'daily' | 'weekly';
  subHabits?: SubHabitItem[];
  modeHistory?: HabitModeChange[];
  xpEnabled?: boolean;
  isDefault?: boolean;
}

export interface UserProfile {
  email: string;
  displayName: string;
  archetypeTag?: string;
  totalXp: number;
  level: number;
  currentStreak: number;
  lastActiveDate: string;
  appOpenStreak?: number;
  highestAppOpenStreak?: number;
  lastAppOpenDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SessionNote {
  id: string;
  text: string;
  assignedDate: string; // YYYY-MM-DD (original session/record date)
  createdAt: string; // ISO string
}

export interface TimeEntry {
  id: string;
  userId: string;
  type: EntryType;
  action: ActionType;
  topic?: string;
  habitId?: string;
  trackingMode?: HabitTrackingModeType;
  amount?: number;
  unit?: string;
  startTime: string; // ISO string
  endTime?: string;   // ISO string (optional if active)
  durationMinutes?: number;
  habitAmount?: number;
  completedSubHabitIds?: string[];
  assignedDate?: string; // Explicit YYYY-MM-DD owner date (survives post-midnight stop)
  notes?: SessionNote[];
  note?: string;
  source: EntrySource;
  createdAt: string;
}

export interface XpDaySettlement {
  awardedXp: number;
  settledAt: string;
  loggedHoursXp?: number;
  presenceXp?: number;
  activityBonusXp?: number;
  streakBonusXp?: number;
  decayPenaltyXp?: number;
  debtAppliedXp?: number;
  wasInactiveDay?: boolean;
}

export interface XpLedgerState {
  version: 1 | 2;
  initialized: boolean;
  baselineXp: number;
  settledFromDate?: string;
  levelStartXp?: number;
  entryXp: Record<string, number>;
  dayXp: Record<string, XpDaySettlement>;
  bonusXp: Record<string, number>;
  presenceMinutesByDate?: Record<string, number>;
}

export interface VaultEntry {
  id: string;
  userId: string;
  date: string;
  hoursLost: number;
  type: 'unreconciled_study_debt' | 'unreconciled_break';
  note?: string;
  createdAt: string;
}

export interface VaultWeekSummary {
  weekStart: string; // 'YYYY-MM-DD' (Monday)
  totalHoursLost: number;
  studyHoursLost: number;
  breakHoursLost: number;
  entryCount: number;
}

export interface PendingStudyDecision {
  date: string; // 'YYYY-MM-DD'
  deficitMinutes: number;
}

export interface ReviewItem {
  id: string;
  userId: string;
  rawMessage: string;
  timestamp: string;
  reason: string;
  status: 'pending' | 'resolved' | 'dismissed';
  createdAt: string;
}

export interface GapItem {
  id: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  type: 'missing_off' | 'unaccounted_gap';
  description: string;
}

export interface ActiveSession {
  type: EntryType;
  topic?: string;
  habitId?: string;
  startTime: string;
  assignedDate?: string; // Original YYYY-MM-DD date when session started
  notes?: SessionNote[]; // Notes created while session is running
  isPaused?: boolean;
  pausedAt?: string | null;
  accumulatedPausedMs?: number;
  plannedDurationMinutes?: number;
  plannedDurationSeconds?: number;
  blockTargetMinutes?: number;
  gameMode?: 'bank' | 'active_recall' | 'spaced_repetition' | 'pomodoro' | 'kaizen' | 'hansei';
  gamePhase?: 'focus' | 'short_break' | 'long_break' | 'reflection';
  reviewTopicId?: string;
}

export interface AchievementItem {
  id: string;
  title: string;
  emoji: string;
  category?: string;
  showInTicker: boolean;
  createdAt: string;
}

export interface TickerSettings {
  intervalSeconds: number;
  fadeAfterSeconds?: number;
  scrollSpeed?: 'slow' | 'normal' | 'fast';
  enabled: boolean;
}

export type WeeklyComparisonStatus = 'comparable' | 'new' | 'insufficient';

export interface WeeklyMetricComparison {
  status: WeeklyComparisonStatus;
  pctChange: number | null;
  direction: 'up' | 'down' | 'flat';
  label: string;
  shortBadge: string;
}

export interface WeeklyReviewStudySummary {
  totalMinutes: number;
  daysStudied: number;
  elapsedDays: number;
  averageMinutesPerDay: number;
  weekdayGoalDays: number;
  goalDaysMet: number;
  weeklyTargetMinutes: number;
  pctOfTarget: number;
  progressBarLabel: string;
  comparison: WeeklyMetricComparison;
}

export interface WeeklyReviewSleepSummary {
  totalMinutes: number;
  nightsLogged: number;
  averageMinutesPerNight: number;
  targetMinutesPerNight: number;
  pctOfTarget: number;
  progressBarLabel: string;
  comparison: WeeklyMetricComparison;
}

export type WeeklyActivityMetricKind = 'duration' | 'tick' | 'counter' | 'subhabits' | 'events';

export interface WeeklyActivityHighlight {
  id: string;
  label: string;
  colorHex: string;
  metricKind: WeeklyActivityMetricKind;
  trackingMode?: HabitTrackingModeType;
  frequency: 'daily' | 'weekly';
  value: number;
  targetValue: number;
  unitLabel?: string;
  formattedValue: string;
  formattedTarget: string;
  progressBarLabel: string;
  pctOfTarget: number;
  completedDays: number;
  activeDays: number;
  eventCount: number;
  comparison: WeeklyMetricComparison;
}

export interface WeeklyConsistencySummary {
  mostConsistentHabit: WeeklyActivityHighlight | null;
  overallGoalDaysHit: number;
  totalScheduledDays: number;
  goalRatePct: number;
  progressBarLabel: string;
  comparison: WeeklyMetricComparison;
}

export interface WeeklyReviewSnapshot {
  id: string;
  weekStart: string;
  weekEnd: string;
  weekLabel: string;
  isPreview: boolean;
  createdAt: string;
  hasAnyActivity: boolean;
  dailyStudyMinutes?: number[];
  dailySleepMinutes?: number[];
  dailyGoalStatus?: Array<'hit' | 'partial' | 'rest' | 'none'>;
  study: WeeklyReviewStudySummary;
  sleep: WeeklyReviewSleepSummary;
  topActivity: WeeklyActivityHighlight | null;
  topActivities: WeeklyActivityHighlight[];
  consistency: WeeklyConsistencySummary;
  kairaIntroLine: string;
  kairaSummaryLine: string;
  kairaSignOffLine: string;
}

export interface WeeklyReviewStoreState {
  reviews: WeeklyReviewSnapshot[];
  dismissedWeekStarts: string[];
  seenWeekStarts: string[];
}

