import {
  AlignLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ListChecks,
  ListTodo,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { playDeskClick, playEarnedChime } from '../lib/audioAlert';
import { formatLocalYMD } from '../lib/sessionRollover';
import {
  createSubtask,
  createTask,
  formatTaskCompletedChip,
  formatTaskDueChip,
  getNextWeekYmd,
  getTodayYmd,
  getTomorrowYmd,
  isRealCalendarYmd,
  MAX_SUBTASK_TITLE_LENGTH,
  MAX_SUBTASKS_PER_TASK,
  MAX_TASK_DESCRIPTION_LENGTH,
  MAX_TASK_TITLE_LENGTH,
  parseQuickTaskInput,
  sortOpenTasks,
  sortTasksStarredFirst,
  SubTask,
  Task,
} from '../lib/tasks';

interface TasksSectionProps {
  tasks: Task[];
  onCommitTasks: (updater: (prev: Task[]) => Task[]) => void;
  storageError: string | null;
  onDismissStorageError?: () => void;
  onOpenTaskBoard?: () => void;
  isAmoledTheme?: boolean;
  isPearlTheme?: boolean;
}

interface UndoBannerState {
  message: string;
  snapshot: Task[];
}

export const TasksSection: React.FC<TasksSectionProps> = ({
  tasks,
  onCommitTasks,
  storageError,
  onDismissStorageError,
  onOpenTaskBoard,
  isAmoledTheme = false,
  isPearlTheme = false,
}) => {
  const ringGradId = useId();
  const [todayYmd, setTodayYmd] = useState<string>(() => getTodayYmd());
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDueDate, setDraftDueDate] = useState<string | null>(() => getTodayYmd());
  const [isDraftDetailsOpen, setIsDraftDetailsOpen] = useState(false);
  const [draftDescription, setDraftDescription] = useState('');
  const [draftSubtasks, setDraftSubtasks] = useState<SubTask[]>([]);
  const [draftSubtaskInput, setDraftSubtaskInput] = useState('');
  const [isDatePopoverOpen, setIsDatePopoverOpen] = useState(false);
  const [datePopoverCoords, setDatePopoverCoords] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });

  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [descDraftByTask, setDescDraftByTask] = useState<Record<string, string>>({});
  const [subtaskInputByTask, setSubtaskInputByTask] = useState<Record<string, string>>({});
  const [completingIds, setCompletingIds] = useState<Set<string>>(() => new Set());
  const [isDoneExpanded, setIsDoneExpanded] = useState(false);

  const [undoBanner, setUndoBanner] = useState<UndoBannerState | null>(null);

  const datePopoverRef = useRef<HTMLDivElement | null>(null);
  const dateButtonRef = useRef<HTMLButtonElement | null>(null);
  const editInputRef = useRef<HTMLInputElement | null>(null);
  const skipBlurSaveRef = useRef(false);
  const undoTimerRef = useRef<number | null>(null);
  const completeTimersRef = useRef<Map<string, number>>(new Map());

  // Keep real local "today" date fresh on tab visibility & every 60s
  useEffect(() => {
    const syncToday = () => {
      const next = getTodayYmd();
      setTodayYmd((prev) => (prev === next ? prev : next));
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncToday();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    const intervalId = window.setInterval(syncToday, 60000);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(intervalId);
    };
  }, []);

  // Cleanup pending completion & undo timers on unmount
  useEffect(() => {
    const timersMap = completeTimersRef.current;
    return () => {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
      for (const timerId of timersMap.values()) {
        window.clearTimeout(timerId);
      }
      timersMap.clear();
    };
  }, []);

  // Position portaled Due Date popover cleanly within the viewport
  useLayoutEffect(() => {
    if (!isDatePopoverOpen) return;
    const updatePosition = () => {
      const btn = dateButtonRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const width = 224;
      const estimatedHeight = 264;
      const preferredLeft = rect.right - width;
      const clampedLeft = Math.max(8, Math.min(preferredLeft, window.innerWidth - width - 8));
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const top =
        spaceBelow >= estimatedHeight || rect.top < estimatedHeight
          ? rect.bottom + 8
          : Math.max(8, rect.top - estimatedHeight - 8);
      setDatePopoverCoords({ top, left: clampedLeft });
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isDatePopoverOpen]);

  // Close date picker popover on outside pointer down or Escape
  useEffect(() => {
    if (!isDatePopoverOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        datePopoverRef.current?.contains(target) ||
        dateButtonRef.current?.contains(target)
      ) {
        return;
      }
      setIsDatePopoverOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsDatePopoverOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isDatePopoverOpen]);

  // Focus inline edit input when entering edit mode
  useEffect(() => {
    if (!editingTaskId) return;
    const id = window.setTimeout(() => {
      editInputRef.current?.focus();
      editInputRef.current?.select();
    }, 10);
    return () => window.clearTimeout(id);
  }, [editingTaskId]);

  const showUndo = (message: string, snapshot: Task[]) => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
    }
    setUndoBanner({ message, snapshot });
    undoTimerRef.current = window.setTimeout(() => {
      setUndoBanner(null);
      undoTimerRef.current = null;
    }, 5000);
  };

  const handleAddDraftSubtask = () => {
    if (draftSubtasks.length >= MAX_SUBTASKS_PER_TASK) return;
    const sub = createSubtask(draftSubtaskInput);
    if (!sub) return;
    playDeskClick();
    setDraftSubtasks((prev) => [...prev, sub]);
    setDraftSubtaskInput('');
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const { title, dueDate } = parseQuickTaskInput(draftTitle, draftDueDate, todayYmd);
    const created = createTask(title, dueDate, {
      description: draftDescription,
      subtasks: draftSubtasks,
    });
    if (!created) return;

    playEarnedChime();
    onCommitTasks((prev) => [created, ...prev]);
    setDraftTitle('');
    setDraftDescription('');
    setDraftSubtasks([]);
    setDraftSubtaskInput('');
    setIsDraftDetailsOpen(false);
    setIsDatePopoverOpen(false);
  };

  const handleToggleDone = (task: Task) => {
    if (!task.done) {
      if (completingIds.has(task.id)) return;
      playEarnedChime();
      setCompletingIds((prev) => {
        const next = new Set(prev);
        next.add(task.id);
        return next;
      });
      const timerId = window.setTimeout(() => {
        completeTimersRef.current.delete(task.id);
        setCompletingIds((prev) => {
          const next = new Set(prev);
          next.delete(task.id);
          return next;
        });
        onCommitTasks((prev) => {
          const target = prev.find((t) => t.id === task.id);
          if (!target || target.done) return prev;
          showUndo(`Completed "${target.title}"`, prev);
          const nowIso = new Date().toISOString();
          return prev.map((t) =>
            t.id === task.id ? { ...t, done: true, completedAt: nowIso } : t
          );
        });
      }, 220);
      completeTimersRef.current.set(task.id, timerId);
      return;
    }

    playDeskClick();
    onCommitTasks((prev) =>
      prev.map((t) =>
        t.id === task.id ? { ...t, done: false, completedAt: null } : t
      )
    );
  };

  const handleToggleStar = (task: Task) => {
    playDeskClick();
    onCommitTasks((prev) =>
      prev.map((t) =>
        t.id === task.id ? { ...t, starred: !t.starred } : t
      )
    );
  };

  const handleDeleteTask = (task: Task) => {
    playDeskClick();
    const pendingTimer = completeTimersRef.current.get(task.id);
    if (pendingTimer !== undefined) {
      window.clearTimeout(pendingTimer);
      completeTimersRef.current.delete(task.id);
    }
    onCommitTasks((prev) => {
      if (!prev.some((t) => t.id === task.id)) return prev;
      showUndo(`Deleted "${task.title}"`, prev);
      return prev.filter((t) => t.id !== task.id);
    });
  };

  const handleUndoAction = () => {
    if (!undoBanner) return;
    playDeskClick();
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    const snapshot = undoBanner.snapshot;
    setUndoBanner(null);
    onCommitTasks(() => snapshot);
  };

  const startInlineEdit = (task: Task) => {
    skipBlurSaveRef.current = false;
    setEditingTaskId(task.id);
    setEditingValue(task.title);
  };

  const commitInlineEdit = (task: Task) => {
    if (skipBlurSaveRef.current) {
      skipBlurSaveRef.current = false;
      return;
    }
    const clean = editingValue.trim();
    setEditingTaskId(null);
    if (clean.length < 1 || clean.length > MAX_TASK_TITLE_LENGTH || clean === task.title) {
      return;
    }
    playDeskClick();
    onCommitTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, title: clean } : t))
    );
  };

  const cancelInlineEdit = () => {
    skipBlurSaveRef.current = true;
    setEditingTaskId(null);
    setEditingValue('');
  };

  const handleToggleExpandTask = (task: Task) => {
    playDeskClick();
    setExpandedTaskId((prev) => {
      if (prev === task.id) return null;
      setDescDraftByTask((d) => ({ ...d, [task.id]: task.description || '' }));
      return task.id;
    });
  };

  const handleCommitDescription = (task: Task) => {
    const raw = descDraftByTask[task.id] ?? task.description ?? '';
    const clean = raw.trim().slice(0, MAX_TASK_DESCRIPTION_LENGTH);
    const prevClean = (task.description || '').trim();
    if (clean === prevClean) return;
    playDeskClick();
    onCommitTasks((prev) =>
      prev.map((t) => {
        if (t.id !== task.id) return t;
        if (!clean) {
          const rest = { ...t };
          delete rest.description;
          return rest;
        }
        return { ...t, description: clean };
      })
    );
  };

  const handleAddTaskSubtask = (taskId: string) => {
    const raw = subtaskInputByTask[taskId] || '';
    const sub = createSubtask(raw);
    if (!sub) return;
    playDeskClick();
    onCommitTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t;
        const current = t.subtasks || [];
        if (current.length >= MAX_SUBTASKS_PER_TASK) return t;
        return { ...t, subtasks: [...current, sub] };
      })
    );
    setSubtaskInputByTask((prev) => ({ ...prev, [taskId]: '' }));
  };

  const handleToggleSubtask = (taskId: string, subtaskId: string) => {
    playDeskClick();
    onCommitTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId || !t.subtasks) return t;
        return {
          ...t,
          subtasks: t.subtasks.map((s) =>
            s.id === subtaskId ? { ...s, done: !s.done } : s
          ),
        };
      })
    );
  };

  const handleDeleteSubtask = (taskId: string, subtaskId: string) => {
    playDeskClick();
    onCommitTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId || !t.subtasks) return t;
        const nextSubs = t.subtasks.filter((s) => s.id !== subtaskId);
        if (nextSubs.length === 0) {
          const rest = { ...t };
          delete rest.subtasks;
          return rest;
        }
        return { ...t, subtasks: nextSubs };
      })
    );
  };

  // Tasks planned for today (open due <= todayYmd + tasks completed today) & Hero Up Next
  const {
    heroTask,
    nextOpenTasks,
    remainingOpenCount,
    doneTodayTasks,
    doneTodayCount,
    plannedTodayCount,
  } = useMemo(() => {
    const openAll = tasks.filter((t) => !t.done);
    const starredOpen = sortOpenTasks(
      openAll.filter((t) => t.starred),
      todayYmd
    );
    const orderedOpen = sortTasksStarredFirst(openAll, todayYmd);
    const hero = starredOpen[0] || orderedOpen[0] || null;
    const rest = hero ? orderedOpen.filter((t) => t.id !== hero.id) : [];

    const completedToday = tasks
      .filter((t) => {
        if (!t.done) return false;
        if (t.completedAt) {
          const dt = new Date(t.completedAt);
          if (!Number.isNaN(dt.getTime()) && formatLocalYMD(dt) === todayYmd) {
            return true;
          }
        }
        return t.dueDate === todayYmd;
      })
      .sort((a, b) => {
        const aKey = a.completedAt || a.createdAt;
        const bKey = b.completedAt || b.createdAt;
        return aKey > bKey ? -1 : aKey < bKey ? 1 : 0;
      });

    const openTodayCount = openAll.filter(
      (t) => t.dueDate !== null && t.dueDate <= todayYmd
    ).length;

    return {
      heroTask: hero,
      nextOpenTasks: rest.slice(0, 4),
      remainingOpenCount: Math.max(0, rest.length - 4),
      doneTodayTasks: completedToday,
      doneTodayCount: completedToday.length,
      plannedTodayCount: openTodayCount + completedToday.length,
    };
  }, [tasks, todayYmd]);

  const ringProgress =
    plannedTodayCount > 0 ? Math.min(1, doneTodayCount / plannedTodayCount) : 0;
  const ringRadius = 26;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - ringProgress);

  const draftDueChip = useMemo(
    () => formatTaskDueChip(draftDueDate, todayYmd),
    [draftDueDate, todayYmd]
  );

  const cardSurfaceCls = isAmoledTheme
    ? 'bg-black border-white/25'
    : 'bg-gradient-to-br from-[#0e1a17] via-[var(--surface-card)] to-[var(--surface-card)] border-emerald-500/20 hover:border-emerald-400/45';

  const wellCls = isAmoledTheme
    ? 'bg-black border-white/20'
    : 'bg-zinc-950/80 border-zinc-800';

  const rowCls = isAmoledTheme
    ? 'bg-black border-white/15 hover:border-white/35'
    : 'bg-zinc-950/65 border-zinc-800/80 hover:border-zinc-700';

  const starredEdgeCls = isPearlTheme
    ? 'border-l-2 border-l-[#e11d48]'
    : isAmoledTheme
    ? 'border-l-2 border-l-white'
    : 'border-l-2 border-l-amber-400';

  const heroStarredCls = isPearlTheme
    ? 'border-[#fecdd3] bg-[#fff5f6]'
    : isAmoledTheme
    ? 'border-white/40 bg-black'
    : 'border-amber-400/35 bg-zinc-950/85';

  const renderTaskDetailsDrawer = (task: Task) => {
    const subtasks = task.subtasks || [];
    const doneSubs = subtasks.filter((s) => s.done).length;
    const descVal = descDraftByTask[task.id] ?? task.description ?? '';
    const newSubVal = subtaskInputByTask[task.id] || '';

    return (
      <div className="mt-3 pt-3 border-t border-zinc-800/75 space-y-3">
        <div className="space-y-1">
          <label className="block text-[10px] font-mono uppercase tracking-wider text-zinc-400">
            Description
          </label>
          <textarea
            rows={2}
            value={descVal}
            maxLength={MAX_TASK_DESCRIPTION_LENGTH}
            onChange={(e) =>
              setDescDraftByTask((prev) => ({ ...prev, [task.id]: e.target.value }))
            }
            onBlur={() => handleCommitDescription(task)}
            placeholder="Add notes, links, or context..."
            aria-label={`Description for ${task.title}`}
            className={`w-full px-2.5 py-1.5 rounded-lg border text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400 resize-y ${wellCls}`}
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
              Subtasks {subtasks.length > 0 ? `(${doneSubs}/${subtasks.length})` : ''}
            </span>
          </div>

          {subtasks.length > 0 && (
            <ul className="space-y-1">
              {subtasks.map((sub) => (
                <li
                  key={sub.id}
                  className="flex items-center gap-2 px-2 py-1 rounded-lg bg-zinc-900/50 border border-zinc-800/70"
                >
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={sub.done}
                    aria-label={`Mark subtask "${sub.title}" as ${sub.done ? 'not done' : 'done'}`}
                    onClick={() => handleToggleSubtask(task.id, sub.id)}
                    className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      sub.done
                        ? 'bg-emerald-400 border-emerald-400 text-zinc-950'
                        : 'border-zinc-500 hover:border-emerald-400 text-transparent'
                    }`}
                  >
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </button>
                  <span
                    className={`flex-1 min-w-0 text-xs break-words ${
                      sub.done ? 'line-through text-zinc-500' : 'text-zinc-200'
                    }`}
                  >
                    {sub.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteSubtask(task.id, sub.id)}
                    aria-label={`Remove subtask "${sub.title}"`}
                    className="p-0.5 rounded text-zinc-500 hover:text-red-400 cursor-pointer shrink-0"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {subtasks.length < MAX_SUBTASKS_PER_TASK && (
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={newSubVal}
                maxLength={MAX_SUBTASK_TITLE_LENGTH}
                onChange={(e) =>
                  setSubtaskInputByTask((prev) => ({ ...prev, [task.id]: e.target.value }))
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddTaskSubtask(task.id);
                  }
                }}
                placeholder="Add a subtask..."
                aria-label={`Add subtask to ${task.title}`}
                className={`flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400 ${wellCls}`}
              />
              <button
                type="button"
                disabled={newSubVal.trim().length === 0}
                onClick={() => handleAddTaskSubtask(task.id)}
                className="px-2.5 py-1.5 rounded-lg border border-zinc-700 bg-zinc-900 hover:border-emerald-400/60 disabled:opacity-40 text-xs font-semibold text-zinc-200 hover:text-white transition-colors cursor-pointer shrink-0 flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                <span>Step</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className={`studio-card studio-card-static relative rounded-2xl border p-5 sm:p-6 space-y-5 ${cardSurfaceCls}`}
    >
      {/* Header + Circular Today Ring + Open Task Board */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-zinc-800/80">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`p-2 rounded-lg border shrink-0 ${
              isPearlTheme
                ? 'bg-rose-50 border-rose-200 text-rose-700'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
            }`}
          >
            <ListTodo className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-lg sm:text-xl font-bold tracking-tight text-white truncate">
              Today Focus
            </h3>
            <p className="text-xs font-sans text-zinc-400">
              {plannedTodayCount === 0
                ? 'Nothing planned for today yet'
                : doneTodayCount >= plannedTodayCount
                ? 'All planned tasks for today completed'
                : `${plannedTodayCount - doneTodayCount} remaining for today`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3.5 shrink-0 ml-auto">
          {/* Circular Progress Ring */}
          <div
            className="relative w-16 h-16 shrink-0 flex items-center justify-center"
            aria-label={`Today tasks progress: ${doneTodayCount} of ${plannedTodayCount}`}
          >
            <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
              <defs>
                <linearGradient id={ringGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                  {isPearlTheme ? (
                    <>
                      <stop offset="0%" stopColor="#e11d48" />
                      <stop offset="100%" stopColor="#ec4899" />
                    </>
                  ) : isAmoledTheme ? (
                    <>
                      <stop offset="0%" stopColor="#ffffff" />
                      <stop offset="100%" stopColor="#d4d4d8" />
                    </>
                  ) : (
                    <>
                      <stop offset="0%" stopColor="#34d399" />
                      <stop offset="100%" stopColor="#2dd4bf" />
                    </>
                  )}
                </linearGradient>
              </defs>
              <circle
                cx="32"
                cy="32"
                r={ringRadius}
                fill="none"
                stroke="currentColor"
                strokeWidth="4.5"
                className={isPearlTheme ? 'text-[#f0e2e9]' : 'text-zinc-800/90'}
              />
              <circle
                cx="32"
                cy="32"
                r={ringRadius}
                fill="none"
                stroke={`url(#${ringGradId})`}
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringDashOffset}
                className="transition-[stroke-dashoffset] duration-500 ease-out motion-reduce:transition-none"
              />
            </svg>
            <span className="absolute text-xs font-mono font-bold text-white tabular-nums">
              {doneTodayCount}/{plannedTodayCount}
            </span>
          </div>

          {onOpenTaskBoard && (
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onOpenTaskBoard();
              }}
              className="interactive-press inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-700/80 bg-zinc-950/90 hover:border-emerald-400/60 text-xs font-semibold text-zinc-100 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Open Task Board</span>
              <ArrowRight className="w-3.5 h-3.5 text-emerald-400" />
            </button>
          )}
        </div>
      </div>

      {/* Storage Error Banner */}
      {storageError && (
        <div
          role="alert"
          className="px-3 py-2.5 rounded-xl border border-red-500/45 bg-red-500/15 text-red-300 flex items-center justify-between gap-2 text-xs"
        >
          <span>{storageError}</span>
          {onDismissStorageError && (
            <button
              type="button"
              onClick={onDismissStorageError}
              className="p-1 rounded-md hover:bg-red-500/20 text-red-200 cursor-pointer"
              aria-label="Dismiss storage warning"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Hero "Up next" Card */}
      {heroTask ? (
        (() => {
          const isCompleting = completingIds.has(heroTask.id);
          const isChecked = heroTask.done || isCompleting;
          const isEditing = editingTaskId === heroTask.id;
          const isExpanded = expandedTaskId === heroTask.id;
          const dueChip = formatTaskDueChip(heroTask.dueDate, todayYmd);
          const heroSubs = heroTask.subtasks || [];
          const heroDoneSubs = heroSubs.filter((s) => s.done).length;

          return (
            <div
              className={`rounded-xl border p-4 sm:p-5 transition-all duration-200 motion-reduce:transition-none ${
                heroTask.starred ? `${heroStarredCls} ${starredEdgeCls}` : rowCls
              } ${isCompleting ? 'opacity-55 scale-[0.99]' : ''}`}
            >
              <div className="flex items-start gap-3.5">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={isChecked}
                  aria-label={`Mark "${heroTask.title}" as done`}
                  onClick={() => handleToggleDone(heroTask)}
                  className={`mt-0.5 w-7 h-7 rounded-full border-2 flex items-center justify-center shrink-0 transition-all duration-200 motion-reduce:transition-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                    isChecked
                      ? 'bg-emerald-400 border-emerald-400 text-zinc-950 scale-105'
                      : 'border-zinc-500 hover:border-emerald-400 hover:scale-105 text-transparent'
                  }`}
                >
                  <Check className="w-4 h-4 stroke-[3]" />
                </button>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-emerald-400">
                    <span>Up next</span>
                    {dueChip && (
                      <>
                        <span aria-hidden="true" className="text-zinc-700">·</span>
                        <span
                          className={
                            dueChip.isOverdue
                              ? 'text-red-400 font-semibold'
                              : dueChip.isToday
                              ? 'text-emerald-300'
                              : 'text-zinc-400'
                          }
                        >
                          {dueChip.label}
                        </span>
                      </>
                    )}
                    {heroSubs.length > 0 && (
                      <>
                        <span aria-hidden="true" className="text-zinc-700">·</span>
                        <span className="inline-flex items-center gap-1 text-zinc-300 normal-case">
                          <ListChecks className="w-3 h-3 text-emerald-400" />
                          <span>
                            {heroDoneSubs}/{heroSubs.length} steps
                          </span>
                        </span>
                      </>
                    )}
                  </div>

                  {isEditing ? (
                    <input
                      ref={editInputRef}
                      type="text"
                      value={editingValue}
                      maxLength={MAX_TASK_TITLE_LENGTH}
                      onChange={(e) => setEditingValue(e.target.value)}
                      onBlur={() => commitInlineEdit(heroTask)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitInlineEdit(heroTask);
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          cancelInlineEdit();
                        }
                      }}
                      aria-label="Edit task title"
                      className={`w-full px-2.5 py-1.5 rounded-lg border text-base font-medium text-white focus:outline-none focus:border-emerald-400 ${wellCls}`}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => startInlineEdit(heroTask)}
                      className={`text-left text-base sm:text-lg font-display font-semibold break-words transition-colors cursor-text rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                        isChecked ? 'line-through text-zinc-400' : 'text-white hover:text-emerald-200'
                      }`}
                    >
                      {heroTask.title}
                    </button>
                  )}

                  {!isExpanded && heroTask.description && (
                    <p className="text-xs font-sans text-zinc-400 line-clamp-2 leading-relaxed">
                      {heroTask.description}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleExpandTask(heroTask)}
                    aria-expanded={isExpanded}
                    aria-label={isExpanded ? 'Hide task details' : 'Show subtasks & description'}
                    title="Subtasks & description"
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      isExpanded || heroTask.description || heroSubs.length > 0
                        ? 'text-emerald-300 hover:bg-zinc-900'
                        : 'text-zinc-500 hover:text-zinc-200 hover:bg-zinc-900'
                    }`}
                  >
                    <ChevronDown
                      className={`w-4 h-4 transition-transform duration-150 ${
                        isExpanded ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleStar(heroTask)}
                    aria-pressed={!!heroTask.starred}
                    aria-label={heroTask.starred ? 'Unstar task' : 'Star task'}
                    title={heroTask.starred ? 'Unstar priority task' : 'Star as Up next priority'}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer shrink-0 ${
                      heroTask.starred
                        ? isPearlTheme
                          ? 'text-[#be123c]'
                          : 'text-amber-300'
                        : 'text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    <Star className={`w-4 h-4 ${heroTask.starred ? 'fill-current' : ''}`} />
                  </button>
                </div>
              </div>

              {isExpanded && renderTaskDetailsDrawer(heroTask)}
            </div>
          );
        })()
      ) : (
        <div
          className={`rounded-xl border border-dashed p-5 text-center space-y-1 ${
            isAmoledTheme ? 'border-white/20 bg-black' : 'border-zinc-800/90 bg-zinc-950/40'
          }`}
        >
          <CheckCircle2 className="w-5 h-5 mx-auto text-emerald-400/80" />
          <p className="text-sm font-semibold text-white">All clear</p>
          <p className="text-xs text-zinc-400">
            Add a task below — end with &quot;today&quot; or &quot;tomorrow&quot; to set its due date quickly.
          </p>
        </div>
      )}

      {/* Quick-Add Bar + Optional Description & Subtasks */}
      <form
        onSubmit={handleAddTask}
        className={`relative space-y-2.5 ${
          isDatePopoverOpen ? 'z-30' : 'z-10'
        }`}
      >
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          <input
            type="text"
            value={draftTitle}
            maxLength={MAX_TASK_TITLE_LENGTH}
            onChange={(e) => setDraftTitle(e.target.value)}
            placeholder='Add a task... (tip: end with "today" or "tomorrow")'
            aria-label="New task title"
            className={`min-w-0 flex-1 w-full sm:w-auto px-3.5 py-2.5 rounded-xl border text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400 focus-visible:ring-2 focus-visible:ring-emerald-400/50 ${wellCls}`}
          />

          <div className="flex items-center gap-2 shrink-0 ml-auto sm:ml-0">
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                setIsDraftDetailsOpen((v) => !v);
              }}
              aria-expanded={isDraftDetailsOpen}
              aria-label="Add description and subtasks"
              title="Add description or subtasks"
              className={`h-10 px-2.5 rounded-xl border flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
                isDraftDetailsOpen || draftDescription.trim().length > 0 || draftSubtasks.length > 0
                  ? 'border-emerald-500/45 bg-emerald-500/10 text-emerald-300'
                  : `${wellCls} text-zinc-400 hover:text-white`
              }`}
            >
              <ListChecks className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">
                {draftSubtasks.length > 0 ? `Steps (${draftSubtasks.length})` : 'Details'}
              </span>
            </button>

            <div className="relative">
              <button
                ref={dateButtonRef}
                type="button"
                onClick={() => {
                  playDeskClick();
                  setIsDatePopoverOpen((v) => !v);
                }}
                aria-label="Pick due date"
                aria-expanded={isDatePopoverOpen}
                className={`h-10 px-2.5 rounded-xl border flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                  draftDueChip
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:border-emerald-400/70'
                    : `${wellCls} text-zinc-400 hover:text-white`
                }`}
              >
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span className="max-w-[84px] truncate">
                  {draftDueChip ? draftDueChip.label : 'No date'}
                </span>
              </button>

              {isDatePopoverOpen &&
                typeof document !== 'undefined' &&
                createPortal(
                  <div
                    ref={datePopoverRef}
                    role="dialog"
                    aria-label="Choose due date"
                    style={{
                      position: 'fixed',
                      top: `${datePopoverCoords.top}px`,
                      left: `${datePopoverCoords.left}px`,
                    }}
                    className={`z-[85] w-56 rounded-xl border p-2.5 shadow-2xl space-y-1.5 ${
                      isPearlTheme
                        ? 'bg-[#ffffff] border-[#e6d3dc]'
                        : isAmoledTheme
                        ? 'bg-black border-white/30'
                        : 'bg-[#121216] border-zinc-700/90'
                    }`}
                  >
                    <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-400 px-1 pb-1">
                      Due Date
                    </div>
                    {(
                      [
                        { label: 'Today', value: todayYmd },
                        { label: 'Tomorrow', value: getTomorrowYmd(todayYmd) },
                        { label: 'Next week', value: getNextWeekYmd(todayYmd) },
                        { label: 'No date', value: null },
                      ] as Array<{ label: string; value: string | null }>
                    ).map((opt) => {
                      const active = draftDueDate === opt.value;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => {
                            playDeskClick();
                            setDraftDueDate(opt.value);
                            setIsDatePopoverOpen(false);
                          }}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                            active
                              ? 'bg-emerald-400 text-zinc-950 font-bold'
                              : 'text-zinc-200 hover:bg-zinc-900'
                          }`}
                        >
                          <span>{opt.label}</span>
                          {opt.value && (
                            <span
                              className={`text-[10px] font-mono ${
                                active ? 'text-zinc-950/80' : 'text-zinc-500'
                              }`}
                            >
                              {opt.value.slice(5)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                    <div className="pt-1.5 mt-1 border-t border-zinc-800 space-y-1">
                      <label className="block text-[11px] text-zinc-400 px-1">Pick a date</label>
                      <input
                        type="date"
                        value={draftDueDate || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (!val) {
                            setDraftDueDate(null);
                          } else if (isRealCalendarYmd(val)) {
                            setDraftDueDate(val);
                            setIsDatePopoverOpen(false);
                          }
                        }}
                        aria-label="Pick a custom due date"
                        className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono text-white focus:outline-none focus:border-emerald-400 ${wellCls}`}
                      />
                    </div>
                  </div>,
                  document.body
                )}
            </div>

            <button
              type="submit"
              disabled={draftTitle.trim().length === 0}
              className="interactive-press h-10 px-3.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-45 disabled:cursor-not-allowed text-zinc-950 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
        </div>

        {isDraftDetailsOpen && (
          <div className={`rounded-xl border p-3 space-y-2.5 ${wellCls}`}>
            <textarea
              rows={2}
              value={draftDescription}
              maxLength={MAX_TASK_DESCRIPTION_LENGTH}
              onChange={(e) => setDraftDescription(e.target.value)}
              placeholder="Description or notes (optional)..."
              aria-label="New task description"
              className="w-full px-2.5 py-1.5 rounded-lg border border-zinc-800 bg-zinc-950/60 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400 resize-y"
            />

            <div className="space-y-1.5">
              {draftSubtasks.length > 0 && (
                <ul className="space-y-1">
                  {draftSubtasks.map((sub) => (
                    <li
                      key={sub.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-zinc-900/60 border border-zinc-800 text-xs text-zinc-200"
                    >
                      <span className="truncate">{sub.title}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftSubtasks((prev) => prev.filter((s) => s.id !== sub.id))
                        }
                        aria-label={`Remove draft subtask "${sub.title}"`}
                        className="p-0.5 text-zinc-500 hover:text-red-400 cursor-pointer shrink-0"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {draftSubtasks.length < MAX_SUBTASKS_PER_TASK && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={draftSubtaskInput}
                    maxLength={MAX_SUBTASK_TITLE_LENGTH}
                    onChange={(e) => setDraftSubtaskInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddDraftSubtask();
                      }
                    }}
                    placeholder="Add a subtask step (press Enter)..."
                    aria-label="New task subtask"
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-zinc-800 bg-zinc-950/60 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
                  />
                  <button
                    type="button"
                    disabled={draftSubtaskInput.trim().length === 0}
                    onClick={handleAddDraftSubtask}
                    className="px-2.5 py-1.5 rounded-lg border border-zinc-700 bg-zinc-900 hover:border-emerald-400/60 disabled:opacity-40 text-xs font-semibold text-zinc-200 hover:text-white cursor-pointer shrink-0"
                  >
                    + Step
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </form>

      {/* Undo Banner (5s) */}
      {undoBanner && (
        <div
          role="status"
          aria-live="polite"
          className={`px-3.5 py-2 rounded-xl border flex items-center justify-between gap-3 text-xs ${
            isAmoledTheme
              ? 'bg-black border-white/25 text-white'
              : 'bg-zinc-950/90 border-emerald-500/35 text-zinc-200'
          }`}
        >
          <span className="truncate">{undoBanner.message}</span>
          <button
            type="button"
            onClick={handleUndoAction}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-400 text-zinc-950 hover:bg-emerald-300 text-[11px] font-bold shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Undo</span>
          </button>
        </div>
      )}

      {/* Next 4 Open Tasks */}
      {nextOpenTasks.length > 0 && (
        <div className="space-y-2">
          <ul className="space-y-2" aria-label="Next open tasks">
            {nextOpenTasks.map((task) => {
              const isCompleting = completingIds.has(task.id);
              const isChecked = task.done || isCompleting;
              const isEditing = editingTaskId === task.id;
              const isExpanded = expandedTaskId === task.id;
              const dueChip = formatTaskDueChip(task.dueDate, todayYmd);
              const subs = task.subtasks || [];
              const doneSubs = subs.filter((s) => s.done).length;
              const hasDetails = Boolean(task.description) || subs.length > 0;

              return (
                <li
                  key={task.id}
                  className={`group rounded-xl border px-3 py-2.5 transition-all duration-200 motion-reduce:transition-none ${rowCls} ${
                    task.starred ? starredEdgeCls : ''
                  } ${isCompleting ? 'opacity-50' : ''}`}
                >
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={isChecked}
                      aria-label={`Mark "${task.title}" as done`}
                      onClick={() => handleToggleDone(task)}
                      className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-all duration-200 motion-reduce:transition-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                        isChecked
                          ? 'bg-emerald-400 border-emerald-400 text-zinc-950 scale-105'
                          : 'border-zinc-500 hover:border-emerald-400 text-transparent'
                      }`}
                    >
                      <Check className="w-3 h-3 stroke-[3]" />
                    </button>

                    <div className="min-w-0 flex-1 flex flex-wrap items-center gap-2">
                      {isEditing ? (
                        <input
                          ref={editInputRef}
                          type="text"
                          value={editingValue}
                          maxLength={MAX_TASK_TITLE_LENGTH}
                          onChange={(e) => setEditingValue(e.target.value)}
                          onBlur={() => commitInlineEdit(task)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              commitInlineEdit(task);
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              cancelInlineEdit();
                            }
                          }}
                          aria-label="Edit task title"
                          className={`min-w-0 flex-1 px-2 py-1 rounded-lg border text-sm text-white focus:outline-none focus:border-emerald-400 ${wellCls}`}
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => startInlineEdit(task)}
                          className={`min-w-0 text-left text-sm font-medium break-words transition-colors cursor-text rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                            isChecked
                              ? 'line-through text-zinc-400'
                              : 'text-white hover:text-emerald-200'
                          }`}
                        >
                          {task.title}
                        </button>
                      )}

                      {dueChip && !isEditing && (
                        <span
                          className={`text-[11px] font-mono tabular-nums shrink-0 ${
                            dueChip.isOverdue
                              ? 'text-red-400 font-semibold'
                              : dueChip.isToday
                              ? 'text-emerald-400'
                              : 'text-zinc-400'
                          }`}
                        >
                          {dueChip.label}
                        </span>
                      )}

                      {!isEditing && subs.length > 0 && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[10px] font-mono text-zinc-300 tabular-nums shrink-0">
                          <ListChecks className="w-2.5 h-2.5 text-emerald-400" />
                          <span>
                            {doneSubs}/{subs.length}
                          </span>
                        </span>
                      )}

                      {!isEditing && task.description && (
                        <span
                          title={task.description}
                          className="inline-flex items-center text-zinc-400 shrink-0"
                        >
                          <AlignLeft className="w-3 h-3" />
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleExpandTask(task)}
                      aria-expanded={isExpanded}
                      aria-label={isExpanded ? `Hide details for "${task.title}"` : `Edit details for "${task.title}"`}
                      title="Subtasks & description"
                      className={`p-1 rounded-lg transition-colors cursor-pointer shrink-0 ${
                        isExpanded || hasDetails
                          ? 'text-emerald-300 hover:bg-zinc-900'
                          : 'text-zinc-500 hover:text-zinc-200 opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 focus:opacity-100'
                      }`}
                    >
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-150 ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleStar(task)}
                      aria-pressed={!!task.starred}
                      aria-label={task.starred ? `Unstar "${task.title}"` : `Star "${task.title}"`}
                      className={`p-1 rounded-lg transition-colors cursor-pointer shrink-0 ${
                        task.starred
                          ? isPearlTheme
                            ? 'text-[#be123c]'
                            : 'text-amber-300'
                          : 'text-zinc-500 hover:text-zinc-200 opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 focus:opacity-100'
                      }`}
                    >
                      <Star className={`w-3.5 h-3.5 ${task.starred ? 'fill-current' : ''}`} />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteTask(task)}
                      aria-label={`Delete "${task.title}"`}
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-red-400 hover:bg-red-500/10 opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 focus:opacity-100 transition-opacity shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {isExpanded && renderTaskDetailsDrawer(task)}
                </li>
              );
            })}
          </ul>

          {remainingOpenCount > 0 && onOpenTaskBoard && (
            <button
              type="button"
              onClick={() => {
                playDeskClick();
                onOpenTaskBoard();
              }}
              className="text-xs font-mono text-zinc-400 hover:text-emerald-300 transition-colors cursor-pointer px-1"
            >
              +{remainingOpenCount} more open {remainingOpenCount === 1 ? 'task' : 'tasks'} on Task Board →
            </button>
          )}
        </div>
      )}

      {/* Collapsed "Done today" row */}
      {doneTodayTasks.length > 0 && (
        <div className="pt-2 border-t border-zinc-800/70">
          <button
            type="button"
            onClick={() => {
              playDeskClick();
              setIsDoneExpanded((v) => !v);
            }}
            aria-expanded={isDoneExpanded}
            className="w-full py-1.5 px-1 flex items-center justify-between text-xs font-mono text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
          >
            <span>Done today ({doneTodayTasks.length})</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-200 motion-reduce:transition-none ${
                isDoneExpanded ? 'rotate-180' : ''
              }`}
            />
          </button>

          {isDoneExpanded && (
            <ul className="mt-2 space-y-1.5" aria-label="Tasks completed today">
              {doneTodayTasks.map((task) => (
                <li
                  key={task.id}
                  className={`rounded-xl border px-3 py-2 flex items-center gap-3 opacity-80 ${rowCls}`}
                >
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={true}
                    aria-label={`Mark "${task.title}" as not done`}
                    onClick={() => handleToggleDone(task)}
                    className="w-5 h-5 rounded-full border bg-emerald-400 border-emerald-400 text-zinc-950 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Check className="w-3 h-3 stroke-[3]" />
                  </button>
                  <span className="min-w-0 flex-1 text-xs font-medium line-through text-zinc-400 truncate">
                    {task.title}
                  </span>
                  {(() => {
                    const completedChip = formatTaskCompletedChip(task.completedAt, todayYmd);
                    return completedChip ? (
                      <span className="text-[10px] font-mono text-emerald-400/90 whitespace-nowrap shrink-0 tabular-nums">
                        {completedChip.label}
                      </span>
                    ) : null;
                  })()}
                  <button
                    type="button"
                    onClick={() => handleDeleteTask(task)}
                    aria-label={`Delete "${task.title}"`}
                    className="p-1 rounded-lg text-zinc-500 hover:text-red-400 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
