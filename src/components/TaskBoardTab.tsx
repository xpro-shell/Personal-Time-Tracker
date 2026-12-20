import {
  Calendar,
  Check,
  ChevronDown,
  Edit2,
  GripVertical,
  ListChecks,
  ListTodo,
  MoveRight,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnchoredPopover } from './AnchoredPopover';
import { playDeskClick, playEarnedChime } from '../lib/audioAlert';
import {
  createSubtask,
  createTask,
  formatTaskCompletedChip,
  formatTaskDueChip,
  getNextWeekYmd,
  getTaskBoardColumn,
  getTodayYmd,
  getTomorrowYmd,
  isRealCalendarYmd,
  MAX_SUBTASK_TITLE_LENGTH,
  MAX_SUBTASKS_PER_TASK,
  MAX_TASK_DESCRIPTION_LENGTH,
  MAX_TASK_TITLE_LENGTH,
  parseQuickTaskInput,
  sortTasksStarredFirst,
  SubTask,
  Task,
  TaskBoardColumnId,
} from '../lib/tasks';

interface TaskBoardTabProps {
  tasks: Task[];
  onCommitTasks: (updater: (prev: Task[]) => Task[]) => void;
  storageError: string | null;
  onDismissStorageError?: () => void;
  isAmoledTheme?: boolean;
  isPearlTheme?: boolean;
}

interface UndoBannerState {
  message: string;
  snapshot: Task[];
}

const COLUMNS: Array<{ id: TaskBoardColumnId; label: string; hint: string }> = [
  { id: 'today', label: 'Today', hint: 'Due today & overdue' },
  { id: 'tomorrow', label: 'Tomorrow', hint: 'Queued for tomorrow' },
  { id: 'later', label: 'Later', hint: 'Future & undated' },
  { id: 'done', label: 'Done', hint: 'Completed (latest 50)' },
];

export const TaskBoardTab: React.FC<TaskBoardTabProps> = ({
  tasks,
  onCommitTasks,
  storageError,
  onDismissStorageError,
  isAmoledTheme = false,
  isPearlTheme = false,
}) => {
  const [todayYmd, setTodayYmd] = useState<string>(() => getTodayYmd());
  const [mobileColumn, setMobileColumn] = useState<TaskBoardColumnId>('today');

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
  const [moveMenuTaskId, setMoveMenuTaskId] = useState<string | null>(null);

  const [undoBanner, setUndoBanner] = useState<UndoBannerState | null>(null);
  const [confirmClearDone, setConfirmClearDone] = useState(false);

  // Pointer Events drag-and-drop between columns (works for both mouse & touch)
  const [dragState, setDragState] = useState<{
    taskId: string;
    title: string;
    sourceCol: TaskBoardColumnId;
    startX: number;
    startY: number;
    clientX: number;
    clientY: number;
    isDragging: boolean;
    targetCol: TaskBoardColumnId | null;
  } | null>(null);
  const dragRef = useRef(dragState);
  dragRef.current = dragState;

  const columnRefs = useRef<Partial<Record<TaskBoardColumnId, HTMLDivElement | null>>>({});
  const datePopoverRef = useRef<HTMLDivElement | null>(null);
  const dateButtonRef = useRef<HTMLButtonElement | null>(null);
  const moveMenuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const editInputRef = useRef<HTMLInputElement | null>(null);
  const skipBlurSaveRef = useRef(false);
  const undoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const syncToday = () => {
      const next = getTodayYmd();
      setTodayYmd((prev) => (prev === next ? prev : next));
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncToday();
    };
    document.addEventListener('visibilitychange', onVisibility);
    const id = window.setInterval(syncToday, 60000);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(id);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
    };
  }, []);

  useLayoutEffect(() => {
    if (!isDatePopoverOpen) return;
    const updatePosition = () => {
      const btn = dateButtonRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const width = 224;
      const estimatedHeight = 250;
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

  useEffect(() => {
    if (!isDatePopoverOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        isDatePopoverOpen &&
        !datePopoverRef.current?.contains(target) &&
        !dateButtonRef.current?.contains(target)
      ) {
        setIsDatePopoverOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsDatePopoverOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isDatePopoverOpen]);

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

  const moveTaskToColumn = (taskId: string, targetCol: TaskBoardColumnId) => {
    const tomorrowYmd = getTomorrowYmd(todayYmd);
    const nowIso = new Date().toISOString();

    onCommitTasks((prev) => {
      const target = prev.find((t) => t.id === taskId);
      if (!target) return prev;
      const currentCol = getTaskBoardColumn(target, todayYmd);
      if (currentCol === targetCol) return prev;

      if (targetCol === 'done') {
        playEarnedChime();
        showUndo(`Completed "${target.title}"`, prev);
        return prev.map((t) =>
          t.id === taskId ? { ...t, done: true, completedAt: nowIso } : t
        );
      }

      playDeskClick();
      const nextDueDate =
        targetCol === 'today' ? todayYmd : targetCol === 'tomorrow' ? tomorrowYmd : null;
      return prev.map((t) =>
        t.id === taskId
          ? { ...t, done: false, completedAt: null, dueDate: nextDueDate }
          : t
      );
    });
    setMoveMenuTaskId(null);
  };

  useEffect(() => {
    if (!dragState) return;

    const findTargetColumn = (clientX: number, clientY: number): TaskBoardColumnId | null => {
      for (const col of COLUMNS) {
        const el = columnRefs.current[col.id];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom
        ) {
          return col.id;
        }
      }
      return null;
    };

    const onPointerMove = (e: PointerEvent) => {
      const cur = dragRef.current;
      if (!cur) return;
      const dist = Math.hypot(e.clientX - cur.startX, e.clientY - cur.startY);
      const isDragging = cur.isDragging || dist > 6;
      const targetCol = isDragging ? findTargetColumn(e.clientX, e.clientY) : null;
      setDragState({
        ...cur,
        clientX: e.clientX,
        clientY: e.clientY,
        isDragging,
        targetCol,
      });
    };

    const finishDrag = () => {
      const cur = dragRef.current;
      if (cur && cur.isDragging && cur.targetCol && cur.targetCol !== cur.sourceCol) {
        moveTaskToColumn(cur.taskId, cur.targetCol);
      }
      setDragState(null);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!dragState, todayYmd]);

  const startCardDrag = (
    task: Task,
    sourceCol: TaskBoardColumnId,
    e: React.PointerEvent<HTMLElement>,
    fromHandle: boolean
  ) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (!fromHandle) {
      if (e.pointerType !== 'mouse') return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, input, textarea, [data-move-menu], [data-no-drag]')) return;
    } else {
      e.preventDefault();
      e.stopPropagation();
    }
    setDragState({
      taskId: task.id,
      title: task.title,
      sourceCol,
      startX: e.clientX,
      startY: e.clientY,
      clientX: e.clientX,
      clientY: e.clientY,
      isDragging: false,
      targetCol: sourceCol,
    });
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
    setMobileColumn(getTaskBoardColumn(created, todayYmd));
  };

  const handleToggleDone = (task: Task) => {
    if (!task.done) {
      moveTaskToColumn(task.id, 'done');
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

  const handleClearCompleted = () => {
    playDeskClick();
    onCommitTasks((prev) => prev.filter((t) => !t.done));
    setConfirmClearDone(false);
  };

  const columnTasks = useMemo(() => {
    const todayList: Task[] = [];
    const tomorrowList: Task[] = [];
    const laterList: Task[] = [];
    const doneList: Task[] = [];

    for (const t of tasks) {
      const col = getTaskBoardColumn(t, todayYmd);
      if (col === 'today') todayList.push(t);
      else if (col === 'tomorrow') tomorrowList.push(t);
      else if (col === 'later') laterList.push(t);
      else doneList.push(t);
    }

    const sortedDone = [...doneList]
      .sort((a, b) => {
        const aKey = a.completedAt || a.createdAt;
        const bKey = b.completedAt || b.createdAt;
        if (aKey !== bKey) return aKey > bKey ? -1 : 1;
        return a.id > b.id ? -1 : a.id < b.id ? 1 : 0;
      })
      .slice(0, 50);

    return {
      today: sortTasksStarredFirst(todayList, todayYmd),
      tomorrow: sortTasksStarredFirst(tomorrowList, todayYmd),
      later: sortTasksStarredFirst(laterList, todayYmd),
      done: sortedDone,
      totalDoneCount: doneList.length,
    };
  }, [tasks, todayYmd]);

  const draftDueChip = useMemo(
    () => formatTaskDueChip(draftDueDate, todayYmd),
    [draftDueDate, todayYmd]
  );

  const surfaceCls = isAmoledTheme
    ? 'bg-black border-white/25'
    : 'bg-[var(--surface-card)] border-zinc-800/90';

  const wellCls = isAmoledTheme
    ? 'bg-black border-white/20'
    : 'bg-zinc-950/80 border-zinc-800';

  const cardCls = isAmoledTheme
    ? 'bg-black border-white/20 hover:border-white/40'
    : 'bg-zinc-950/75 border-zinc-800/80 hover:border-zinc-700';

  const starredEdgeCls = isPearlTheme
    ? 'border-l-2 border-l-[#e11d48]'
    : isAmoledTheme
    ? 'border-l-2 border-l-white'
    : 'border-l-2 border-l-amber-400';

  const renderColumn = (colMeta: { id: TaskBoardColumnId; label: string; hint: string }) => {
    const items = columnTasks[colMeta.id];
    const isDropTarget =
      dragState?.isDragging &&
      dragState.targetCol === colMeta.id &&
      dragState.sourceCol !== colMeta.id;

    return (
      <div
        key={colMeta.id}
        ref={(el) => {
          columnRefs.current[colMeta.id] = el;
        }}
        className={`rounded-2xl border p-3.5 sm:p-4 flex flex-col gap-3 min-h-[260px] transition-all duration-150 motion-reduce:transition-none ${surfaceCls} ${
          isDropTarget
            ? isPearlTheme
              ? 'ring-2 ring-[#e11d48]/50 border-[#e11d48]'
              : isAmoledTheme
              ? 'ring-2 ring-white/70 border-white'
              : 'ring-2 ring-emerald-400/60 border-emerald-400/70'
            : ''
        }`}
      >
        {/* Column Header */}
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-zinc-800/80">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="font-display text-sm sm:text-base font-bold text-white truncate">
                {colMeta.label}
              </h3>
              <span className="text-xs font-mono tabular-nums text-zinc-400">
                {items.length}
              </span>
            </div>
            <p className="text-[11px] font-sans text-zinc-400 truncate">{colMeta.hint}</p>
          </div>

          {colMeta.id === 'done' && columnTasks.totalDoneCount > 0 && (
            <div className="shrink-0">
              {!confirmClearDone ? (
                <button
                  type="button"
                  onClick={() => {
                    playDeskClick();
                    setConfirmClearDone(true);
                  }}
                  className="px-2 py-1 rounded-lg border border-zinc-800 bg-zinc-950 hover:border-red-500/45 hover:text-red-300 text-[11px] font-medium text-zinc-300 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Clear completed
                </button>
              ) : (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleClearCompleted}
                    className="px-2 py-1 rounded-lg bg-red-500/20 border border-red-500/45 text-red-300 hover:bg-red-500/30 text-[11px] font-semibold cursor-pointer"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playDeskClick();
                      setConfirmClearDone(false);
                    }}
                    className="px-2 py-1 rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-300 hover:text-white text-[11px] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Column Cards */}
        {items.length === 0 ? (
          <div
            className={`flex-1 rounded-xl border border-dashed p-5 flex items-center justify-center text-center text-xs text-zinc-400 ${
              isAmoledTheme ? 'border-white/20 bg-black' : 'border-zinc-800/80 bg-zinc-950/35'
            }`}
          >
            {isDropTarget ? `Drop to move to ${colMeta.label}` : `No tasks in ${colMeta.label}`}
          </div>
        ) : (
          <div className="space-y-2.5">
            {items.map((task) => {
              const isBeingDragged = dragState?.isDragging && dragState.taskId === task.id;
              const isEditing = editingTaskId === task.id;
              const isExpanded = expandedTaskId === task.id;
              const dueChip = task.done
                ? formatTaskCompletedChip(task.completedAt, todayYmd)
                : formatTaskDueChip(task.dueDate, todayYmd);
              const isMenuOpen = moveMenuTaskId === task.id;
              const subs = task.subtasks || [];
              const doneSubs = subs.filter((s) => s.done).length;
              const descVal = descDraftByTask[task.id] ?? task.description ?? '';
              const newSubVal = subtaskInputByTask[task.id] || '';

              return (
                <div
                  key={task.id}
                  onPointerDown={(e) => startCardDrag(task, colMeta.id, e, false)}
                  className={`group relative rounded-xl border p-3 space-y-2.5 transition-all duration-150 motion-reduce:transition-none ${cardCls} ${
                    task.starred ? starredEdgeCls : ''
                  } ${isBeingDragged ? 'opacity-40 scale-[0.98]' : ''}`}
                >
                  <div className="flex items-start gap-2.5">
                    <button
                      type="button"
                      onPointerDown={(e) => startCardDrag(task, colMeta.id, e, true)}
                      aria-label={`Drag "${task.title}" to another column`}
                      title="Drag to move column"
                      className="mt-0.5 p-0.5 -ml-1 rounded text-zinc-500 hover:text-white cursor-grab active:cursor-grabbing touch-none shrink-0"
                    >
                      <GripVertical className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={task.done}
                      aria-label={`Mark "${task.title}" as ${task.done ? 'not done' : 'done'}`}
                      onClick={() => handleToggleDone(task)}
                      className={`mt-0.5 w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-all duration-200 motion-reduce:transition-none cursor-pointer ${
                        task.done
                          ? 'bg-emerald-400 border-emerald-400 text-zinc-950'
                          : 'border-zinc-500 hover:border-emerald-400 text-transparent'
                      }`}
                    >
                      <Check className="w-3 h-3 stroke-[3]" />
                    </button>

                    <div className="min-w-0 flex-1 space-y-1">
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
                          className={`w-full px-2 py-1 rounded-lg border text-xs text-white focus:outline-none focus:border-emerald-400 ${wellCls}`}
                        />
                      ) : (
                        <p
                          className={`text-xs sm:text-sm font-medium break-words leading-snug ${
                            task.done ? 'line-through text-zinc-400' : 'text-white'
                          }`}
                        >
                          {task.title}
                        </p>
                      )}

                      {!isEditing && !isExpanded && task.description && (
                        <p className="text-[11px] font-sans text-zinc-400 line-clamp-2 leading-snug">
                          {task.description}
                        </p>
                      )}

                      {!isEditing && (dueChip || subs.length > 0) && (
                        <div className="flex flex-wrap items-center gap-2">
                          {dueChip && (
                            <span
                              className={`text-[11px] font-mono tabular-nums ${
                                task.done
                                  ? 'text-emerald-400/90'
                                  : dueChip.isOverdue
                                  ? 'text-red-400 font-semibold'
                                  : dueChip.isToday
                                  ? 'text-emerald-400'
                                  : 'text-zinc-400'
                              }`}
                            >
                              {dueChip.label}
                            </span>
                          )}
                          {subs.length > 0 && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[10px] font-mono text-zinc-300 tabular-nums">
                              <ListChecks className="w-2.5 h-2.5 text-emerald-400" />
                              <span>
                                {doneSubs}/{subs.length}
                              </span>
                            </span>
                          )}
                        </div>
                      )}
                    </div>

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
                          : 'text-zinc-500 hover:text-zinc-200'
                      }`}
                    >
                      <Star className={`w-3.5 h-3.5 ${task.starred ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  {/* Expanded Subtasks & Description Editor */}
                  {isExpanded && (
                    <div
                      data-no-drag
                      className="pt-2 border-t border-zinc-800/70 space-y-2.5"
                    >
                      <textarea
                        rows={2}
                        value={descVal}
                        maxLength={MAX_TASK_DESCRIPTION_LENGTH}
                        onChange={(e) =>
                          setDescDraftByTask((prev) => ({ ...prev, [task.id]: e.target.value }))
                        }
                        onBlur={() => handleCommitDescription(task)}
                        placeholder="Add description or notes..."
                        aria-label={`Description for ${task.title}`}
                        className={`w-full px-2 py-1.5 rounded-lg border text-[11px] text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400 resize-y ${wellCls}`}
                      />

                      <div className="space-y-1.5">
                        {subs.length > 0 && (
                          <ul className="space-y-1">
                            {subs.map((sub) => (
                              <li
                                key={sub.id}
                                className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-zinc-900/55 border border-zinc-800/75"
                              >
                                <button
                                  type="button"
                                  role="checkbox"
                                  aria-checked={sub.done}
                                  aria-label={`Mark subtask "${sub.title}" as ${sub.done ? 'not done' : 'done'}`}
                                  onClick={() => handleToggleSubtask(task.id, sub.id)}
                                  className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                                    sub.done
                                      ? 'bg-emerald-400 border-emerald-400 text-zinc-950'
                                      : 'border-zinc-500 hover:border-emerald-400 text-transparent'
                                  }`}
                                >
                                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                                </button>
                                <span
                                  className={`flex-1 min-w-0 text-[11px] break-words ${
                                    sub.done ? 'line-through text-zinc-500' : 'text-zinc-200'
                                  }`}
                                >
                                  {sub.title}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSubtask(task.id, sub.id)}
                                  aria-label={`Remove subtask "${sub.title}"`}
                                  className="p-0.5 text-zinc-500 hover:text-red-400 cursor-pointer shrink-0"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}

                        {subs.length < MAX_SUBTASKS_PER_TASK && (
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              value={newSubVal}
                              maxLength={MAX_SUBTASK_TITLE_LENGTH}
                              onChange={(e) =>
                                setSubtaskInputByTask((prev) => ({
                                  ...prev,
                                  [task.id]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleAddTaskSubtask(task.id);
                                }
                              }}
                              placeholder="Add subtask..."
                              aria-label={`Add subtask to ${task.title}`}
                              className={`flex-1 min-w-0 px-2 py-1 rounded-lg border text-[11px] text-white placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400 ${wellCls}`}
                            />
                            <button
                              type="button"
                              disabled={newSubVal.trim().length === 0}
                              onClick={() => handleAddTaskSubtask(task.id)}
                              className="px-2 py-1 rounded-lg border border-zinc-700 bg-zinc-900 hover:border-emerald-400/60 disabled:opacity-40 text-[11px] font-semibold text-zinc-200 cursor-pointer shrink-0"
                            >
                              +
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Card Action Bar: Move to... + Details + Edit + Delete */}
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-zinc-800/60">
                    <div className="relative" data-move-menu>
                      <button
                        type="button"
                        onClick={(e) => {
                          playDeskClick();
                          moveMenuTriggerRef.current = e.currentTarget;
                          setMoveMenuTaskId(isMenuOpen ? null : task.id);
                        }}
                        aria-expanded={isMenuOpen}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-zinc-800 bg-zinc-950 hover:border-zinc-600 text-[11px] font-mono text-zinc-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <MoveRight className="w-3 h-3 text-emerald-400 shrink-0" />
                        <span>Move to...</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleToggleExpandTask(task)}
                        aria-expanded={isExpanded}
                        aria-label={isExpanded ? `Hide details for "${task.title}"` : `Subtasks & description for "${task.title}"`}
                        title="Subtasks & description"
                        className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                          isExpanded || task.description || subs.length > 0
                            ? 'text-emerald-300 hover:bg-zinc-900'
                            : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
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
                        onClick={() => startInlineEdit(task)}
                        aria-label={`Edit "${task.title}"`}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-900 transition-colors cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTask(task)}
                        aria-label={`Delete "${task.title}"`}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Task Board Header + Quick Add */}
      <div className={`studio-card studio-card-static p-5 sm:p-6 rounded-2xl border space-y-4 ${surfaceCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`p-2.5 rounded-xl border shrink-0 ${
                isPearlTheme
                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
              }`}
            >
              <ListTodo className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white truncate">
                Task Board
              </h2>
              <p className="text-xs font-sans text-zinc-400 mt-0.5">
                Drag cards between columns or use &quot;Move to...&quot; — tasks never touch timers or XP.
              </p>
            </div>
          </div>
        </div>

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

        {/* Quick Add Form + Optional Details */}
        <form onSubmit={handleAddTask} className="relative space-y-2.5">
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <input
              type="text"
              value={draftTitle}
              maxLength={MAX_TASK_TITLE_LENGTH}
              onChange={(e) => setDraftTitle(e.target.value)}
              placeholder='Add a task... (end with "today" or "tomorrow")'
              aria-label="New task title"
              className={`min-w-0 flex-1 w-full sm:w-auto px-3.5 py-2.5 rounded-xl border text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400 ${wellCls}`}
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
                  className={`h-10 px-2.5 rounded-xl border flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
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
                className="interactive-press h-10 px-3.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-45 disabled:cursor-not-allowed text-zinc-950 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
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

        {/* Undo Banner */}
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
      </div>

      {/* Mobile (360px) Segmented Column Selector */}
      <div
        role="tablist"
        aria-label="Task Board columns"
        className={`grid grid-cols-4 gap-1 p-1 rounded-xl border md:hidden ${wellCls}`}
      >
        {COLUMNS.map((col) => {
          const active = mobileColumn === col.id;
          const count = columnTasks[col.id].length;
          return (
            <button
              key={col.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                playDeskClick();
                setMobileColumn(col.id);
              }}
              className={`px-1.5 py-2 rounded-lg text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap truncate flex items-center justify-center gap-1 ${
                active
                  ? isAmoledTheme
                    ? 'bg-white text-black font-bold'
                    : 'bg-emerald-400 text-zinc-950 font-bold'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <span className="truncate">{col.label}</span>
              <span className="text-[10px] font-mono tabular-nums opacity-80">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Mobile Single Column View */}
      <div className="md:hidden">
        {renderColumn(COLUMNS.find((c) => c.id === mobileColumn) || COLUMNS[0])}
      </div>

      {/* Desktop 4-Column Board */}
      <div className="hidden md:grid md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
        {COLUMNS.map((col) => renderColumn(col))}
      </div>

      {/* Portal Column Move Menu */}
      <AnchoredPopover
        isOpen={!!moveMenuTaskId}
        anchorRef={moveMenuTriggerRef}
        onClose={() => setMoveMenuTaskId(null)}
        align="left"
        widthPx={172}
        className={`rounded-xl border p-1.5 shadow-2xl space-y-0.5 ${
          isAmoledTheme
            ? 'bg-black border-white/30'
            : 'bg-[var(--surface-panel)] border-zinc-700/90'
        }`}
      >
        {(() => {
          const activeTask = moveMenuTaskId
            ? tasks.find((t) => t.id === moveMenuTaskId)
            : null;
          if (!activeTask) return null;
          const activeCol = getTaskBoardColumn(activeTask, todayYmd);
          return COLUMNS.map((dest) => {
            const isCurrent = dest.id === activeCol;
            return (
              <button
                key={dest.id}
                type="button"
                role="menuitem"
                disabled={isCurrent}
                onClick={() => moveTaskToColumn(activeTask.id, dest.id)}
                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between transition-colors ${
                  isCurrent
                    ? 'opacity-45 cursor-default text-zinc-400'
                    : 'text-zinc-100 hover:bg-zinc-900 cursor-pointer'
                }`}
              >
                <span>{dest.label}</span>
                {isCurrent && <Check className="w-3 h-3" />}
              </button>
            );
          });
        })()}
      </AnchoredPopover>

      {/* Floating Drag Pill Portal */}
      {dragState?.isDragging &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            style={{
              left: `${Math.min(window.innerWidth - 220, Math.max(12, dragState.clientX + 12))}px`,
              top: `${Math.max(12, Math.min(window.innerHeight - 48, dragState.clientY - 18))}px`,
            }}
            className="pointer-events-none fixed z-[9998] px-3 py-1.5 rounded-lg border border-emerald-400/70 bg-[var(--surface-panel)]/95 backdrop-blur-md text-xs font-medium text-white shadow-2xl flex items-center gap-2"
          >
            <GripVertical className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="truncate max-w-[180px]">{dragState.title}</span>
          </div>,
          document.body
        )}
    </div>
  );
};
