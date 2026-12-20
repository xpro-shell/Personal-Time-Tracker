import { formatLocalYMD, shiftYmd } from './sessionRollover';

export const TASKS_STORAGE_KEY = 'ptt_tasks_v1';
export const MAX_TASKS = 1000;
export const MAX_TASK_TITLE_LENGTH = 200;
export const MAX_TASK_DESCRIPTION_LENGTH = 1000;
export const MAX_SUBTASK_TITLE_LENGTH = 140;
export const MAX_SUBTASKS_PER_TASK = 30;

export interface SubTask {
  id: string;
  title: string;
  done: boolean;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  subtasks?: SubTask[];
  dueDate: string | null; // 'YYYY-MM-DD' | null
  done: boolean;
  createdAt: string;
  completedAt: string | null;
  starred?: boolean;
}

interface StoredTasksPayload {
  version: 1;
  tasks: Task[];
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function isRealCalendarYmd(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return false;
  }
  const probe = new Date(year, month - 1, day);
  return (
    probe.getFullYear() === year &&
    probe.getMonth() === month - 1 &&
    probe.getDate() === day
  );
}

export function isValidIsoTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || value.trim().length === 0) return false;
  const ms = Date.parse(value);
  return Number.isFinite(ms);
}

export function sanitizeSubtasks(raw: unknown): SubTask[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const clean: SubTask[] = [];
  for (const item of raw) {
    if (clean.length >= MAX_SUBTASKS_PER_TASK) break;
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.id !== 'string' || rec.id.trim().length === 0) continue;
    if (typeof rec.title !== 'string') continue;
    const title = rec.title.trim().slice(0, MAX_SUBTASK_TITLE_LENGTH);
    if (title.length < 1) continue;
    if (typeof rec.done !== 'boolean') continue;
    if (seen.has(rec.id)) continue;
    seen.add(rec.id);
    clean.push({ id: rec.id, title, done: rec.done });
  }
  return clean.length > 0 ? clean : undefined;
}

export function sanitizeTask(raw: unknown): Task | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  if (typeof obj.id !== 'string' || obj.id.trim().length === 0) return null;
  if (typeof obj.title !== 'string') return null;

  const trimmedTitle = obj.title.trim();
  if (trimmedTitle.length < 1 || trimmedTitle.length > MAX_TASK_TITLE_LENGTH) {
    return null;
  }

  let dueDate: string | null = null;
  if (obj.dueDate === null || obj.dueDate === undefined) {
    dueDate = null;
  } else if (isRealCalendarYmd(obj.dueDate)) {
    dueDate = obj.dueDate;
  } else {
    return null;
  }

  if (typeof obj.done !== 'boolean') return null;
  if (!isValidIsoTimestamp(obj.createdAt)) return null;

  let completedAt: string | null = null;
  if (obj.completedAt === null || obj.completedAt === undefined) {
    completedAt = null;
  } else if (isValidIsoTimestamp(obj.completedAt)) {
    completedAt = obj.completedAt;
  } else {
    return null;
  }

  const description =
    typeof obj.description === 'string'
      ? obj.description.trim().slice(0, MAX_TASK_DESCRIPTION_LENGTH)
      : '';
  const subtasks = sanitizeSubtasks(obj.subtasks);

  return {
    id: obj.id,
    title: trimmedTitle,
    ...(description.length > 0 ? { description } : {}),
    ...(subtasks ? { subtasks } : {}),
    dueDate,
    done: obj.done,
    createdAt: obj.createdAt,
    completedAt,
    ...(typeof obj.starred === 'boolean' ? { starred: obj.starred } : {}),
  };
}

export function readTasks(): Task[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(TASKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return [];
    const record = parsed as Record<string, unknown>;
    if (!Array.isArray(record.tasks)) return [];

    const seenIds = new Set<string>();
    const valid: Task[] = [];
    for (const item of record.tasks) {
      if (valid.length >= MAX_TASKS) break;
      const task = sanitizeTask(item);
      if (!task || seenIds.has(task.id)) continue;
      seenIds.add(task.id);
      valid.push(task);
    }
    return valid;
  } catch {
    return [];
  }
}

export function writeTasks(tasks: Task[]): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    const capped = tasks.slice(0, MAX_TASKS);
    const payload: StoredTasksPayload = {
      version: 1,
      tasks: capped,
    };
    localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function getTodayYmd(now = new Date()): string {
  return formatLocalYMD(now);
}

export function getTomorrowYmd(todayYmd = getTodayYmd()): string {
  return shiftYmd(todayYmd, 1);
}

export function getNextWeekYmd(todayYmd = getTodayYmd()): string {
  return shiftYmd(todayYmd, 7);
}

export function createSubtask(title: string): SubTask | null {
  const cleanTitle = title.trim().slice(0, MAX_SUBTASK_TITLE_LENGTH);
  if (cleanTitle.length < 1) return null;
  return {
    id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: cleanTitle,
    done: false,
  };
}

export function createTask(
  title: string,
  dueDate: string | null,
  options?: { description?: string; subtasks?: SubTask[] }
): Task | null {
  const cleanTitle = title.trim();
  if (cleanTitle.length < 1 || cleanTitle.length > MAX_TASK_TITLE_LENGTH) {
    return null;
  }
  const safeDue = dueDate !== null && isRealCalendarYmd(dueDate) ? dueDate : null;
  if (dueDate !== null && safeDue === null) {
    return null;
  }

  const cleanDesc =
    typeof options?.description === 'string'
      ? options.description.trim().slice(0, MAX_TASK_DESCRIPTION_LENGTH)
      : '';
  const cleanSubtasks = sanitizeSubtasks(options?.subtasks);

  return {
    id: `task_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    title: cleanTitle,
    ...(cleanDesc.length > 0 ? { description: cleanDesc } : {}),
    ...(cleanSubtasks ? { subtasks: cleanSubtasks } : {}),
    dueDate: safeDue,
    done: false,
    createdAt: new Date().toISOString(),
    completedAt: null,
  };
}

export interface TaskDueChipInfo {
  label: string;
  isOverdue: boolean;
  isToday: boolean;
}

export function formatTaskCompletedChip(
  completedAt: string | null | undefined,
  todayYmd: string
): TaskDueChipInfo | null {
  if (!completedAt || !isRealCalendarYmd(todayYmd)) return null;
  const parsed = new Date(completedAt);
  if (Number.isNaN(parsed.getTime())) return null;
  const completedYmd = formatLocalYMD(parsed);
  if (!isRealCalendarYmd(completedYmd)) return null;

  if (completedYmd === todayYmd) {
    return { label: 'Completed today', isOverdue: false, isToday: true };
  }
  const yesterdayYmd = shiftYmd(todayYmd, -1);
  if (completedYmd === yesterdayYmd) {
    return { label: 'Completed yesterday', isOverdue: false, isToday: false };
  }
  const formatted = parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(completedYmd.slice(0, 4) !== todayYmd.slice(0, 4) ? { year: 'numeric' } : {}),
  });
  return { label: `Completed ${formatted}`, isOverdue: false, isToday: false };
}

export function formatTaskDueChip(
  dueDate: string | null,
  todayYmd: string
): TaskDueChipInfo | null {
  if (!dueDate || !isRealCalendarYmd(dueDate) || !isRealCalendarYmd(todayYmd)) {
    return null;
  }

  if (dueDate === todayYmd) {
    return { label: 'Today', isOverdue: false, isToday: true };
  }

  const tomorrowYmd = getTomorrowYmd(todayYmd);
  if (dueDate === tomorrowYmd) {
    return { label: 'Tomorrow', isOverdue: false, isToday: false };
  }

  if (dueDate < todayYmd) {
    const [ty, tm, td] = todayYmd.split('-').map(Number);
    const [dy, dm, dd] = dueDate.split('-').map(Number);
    const diffDays = Math.max(
      1,
      Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(dy, dm - 1, dd)) / 86400000)
    );
    return {
      label: `Overdue ${diffDays}d`,
      isOverdue: true,
      isToday: false,
    };
  }

  const [y, m, d] = dueDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const weekday = WEEKDAY_SHORT[dt.getDay()];
  const month = MONTH_SHORT[dt.getMonth()];
  return {
    label: `${weekday} ${d} ${month}`,
    isOverdue: false,
    isToday: false,
  };
}

export function sortOpenTasks(tasks: Task[], todayYmd: string): Task[] {
  return [...tasks].sort((a, b) => {
    const aOverdue = a.dueDate !== null && a.dueDate < todayYmd;
    const bOverdue = b.dueDate !== null && b.dueDate < todayYmd;
    if (aOverdue !== bOverdue) return aOverdue ? -1 : 1;

    if (a.dueDate !== null && b.dueDate !== null) {
      if (a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;
    } else if (a.dueDate !== null || b.dueDate !== null) {
      return a.dueDate !== null ? -1 : 1;
    }

    if (a.createdAt !== b.createdAt) {
      return a.createdAt < b.createdAt ? -1 : 1;
    }
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export function sortTasksStarredFirst(tasks: Task[], todayYmd: string): Task[] {
  const byDue = sortOpenTasks(tasks, todayYmd);
  return byDue.sort((a, b) => {
    const aStar = !!a.starred;
    const bStar = !!b.starred;
    if (aStar !== bStar) return aStar ? -1 : 1;
    return 0;
  });
}

export function parseQuickTaskInput(
  rawInput: string,
  fallbackDueDate: string | null,
  todayYmd: string
): { title: string; dueDate: string | null } {
  const trimmed = rawInput.trim();
  const match = /^(.+?)\s+(today|tomorrow)$/i.exec(trimmed);
  if (!match) {
    return { title: trimmed, dueDate: fallbackDueDate };
  }
  const cleanTitle = match[1].trim();
  const keyword = match[2].toLowerCase();
  const resolvedDue = keyword === 'today' ? todayYmd : getTomorrowYmd(todayYmd);
  return { title: cleanTitle, dueDate: resolvedDue };
}

export type TaskBoardColumnId = 'today' | 'tomorrow' | 'later' | 'done';

export function getTaskBoardColumn(task: Task, todayYmd: string): TaskBoardColumnId {
  if (task.done) return 'done';
  if (task.dueDate !== null && task.dueDate <= todayYmd) return 'today';
  if (task.dueDate === getTomorrowYmd(todayYmd)) return 'tomorrow';
  return 'later';
}
