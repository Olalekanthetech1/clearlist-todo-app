import { useState, type FormEvent, type DragEvent } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  GripVertical,
  Pencil,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type { TaskCategory, TodoItem } from '../types/todo';
import {
  formatDueDateLabel,
  getDueDateStatus,
} from '../utils/todoSorting';
import { validateCategory, validateDueDate, validateItemText } from '../utils/validation';

export const CATEGORY_OPTIONS: TaskCategory[] = [
  'General',
  'Work',
  'Personal',
  'Shopping',
  'Finance',
  'Health',
];

export function getCategoryBadgeClass(category: TaskCategory): string {
  switch (category) {
    case 'Work':
      return 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200 dark:border-purple-900';
    case 'Personal':
      return 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-900';
    case 'Shopping':
      return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900';
    case 'Finance':
      return 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-900';
    case 'Health':
      return 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-900';
    case 'General':
    default:
      return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700';
  }
}

interface TodoItemRowProps {
  item: TodoItem;
  todayIso: string;
  index: number;
  totalCount: number;
  canReorder: boolean;
  isDragging?: boolean;
  isDragOver?: boolean;
  onDragStart?: (event: DragEvent<HTMLLIElement>) => void;
  onDragOver?: (event: DragEvent<HTMLLIElement>) => void;
  onDragLeave?: (event: DragEvent<HTMLLIElement>) => void;
  onDrop?: (event: DragEvent<HTMLLIElement>) => void;
  onDragEnd?: (event: DragEvent<HTMLLIElement>) => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onToggle: (item: TodoItem) => Promise<void>;
  onEdit: (
    itemId: string,
    newText: string,
    newDueDate: string | null,
    newCategory: TaskCategory
  ) => Promise<void>;
  onDelete: (item: TodoItem) => Promise<void>;
}

export function TodoItemRow({
  item,
  todayIso,
  index,
  totalCount,
  canReorder,
  isDragging = false,
  isDragOver = false,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
  onMoveUp,
  onMoveDown,
  onToggle,
  onEdit,
  onDelete,
}: TodoItemRowProps) {
  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState(item.text);
  const [draftDueDate, setDraftDueDate] = useState(item.dueDate ?? '');
  const [draftCategory, setDraftCategory] = useState<TaskCategory>(item.category ?? 'General');
  const [editError, setEditError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const dueStatus = getDueDateStatus(item.dueDate, item.completed, todayIso);
  const isOverdue = dueStatus === 'overdue';
  const isDueToday = dueStatus === 'today';

  const handleToggle = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onToggle(item);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const textValidation = validateItemText(draftText);
    if (!textValidation.valid) {
      setEditError(textValidation.error);
      return;
    }

    const dueValidation = validateDueDate(draftDueDate || null);
    if (!dueValidation.valid) {
      setEditError(dueValidation.error);
      return;
    }

    const validatedCategory = validateCategory(draftCategory);

    if (
      textValidation.value === item.text &&
      dueValidation.value === item.dueDate &&
      validatedCategory === item.category
    ) {
      setEditing(false);
      setEditError(null);
      return;
    }

    setBusy(true);
    setEditError(null);
    try {
      await onEdit(item.id, textValidation.value, dueValidation.value, validatedCategory);
      setEditing(false);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Unable to save task.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onDelete(item);
    } finally {
      setBusy(false);
    }
  };

  if (editing) {
    return (
      <li className="px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 last:border-b-0">
        <form onSubmit={handleSaveEdit} noValidate className="space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <label htmlFor={`edit-item-${item.id}`} className="sr-only">
              Edit task text
            </label>
            <input
              id={`edit-item-${item.id}`}
              type="text"
              value={draftText}
              onChange={(event) => {
                setDraftText(event.target.value);
                if (editError) setEditError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  setEditing(false);
                  setDraftText(item.text);
                  setDraftDueDate(item.dueDate ?? '');
                  setDraftCategory(item.category ?? 'General');
                  setEditError(null);
                }
              }}
              autoFocus
              disabled={busy}
              aria-invalid={Boolean(editError)}
              className={`min-w-0 flex-1 min-h-10 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 dark:focus:border-blue-500 ${
                editError
                  ? 'border-red-500 dark:border-red-500'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            />
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <label htmlFor={`edit-category-${item.id}`} className="sr-only">
                Task category
              </label>
              <select
                id={`edit-category-${item.id}`}
                value={draftCategory}
                onChange={(event) => setDraftCategory(event.target.value as TaskCategory)}
                disabled={busy}
                className="min-h-10 px-2.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 dark:focus:border-blue-500"
              >
                {CATEGORY_OPTIONS.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <label htmlFor={`edit-date-${item.id}`} className="sr-only">
                Due date for {item.text}
              </label>
              <input
                id={`edit-date-${item.id}`}
                type="date"
                value={draftDueDate}
                onChange={(event) => {
                  setDraftDueDate(event.target.value);
                  if (editError) setEditError(null);
                }}
                disabled={busy}
                aria-label="Edit due date"
                className="min-h-10 px-2.5 py-2 text-xs font-mono tabular-nums text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 dark:focus:border-blue-500"
              />
              {draftDueDate && (
                <button
                  type="button"
                  onClick={() => setDraftDueDate('')}
                  disabled={busy}
                  aria-label="Clear due date"
                  className="min-h-10 px-2.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  Clear date
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              {editError && (
                <p className="text-xs font-medium text-red-600 dark:text-red-400">
                  {editError}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="submit"
                disabled={busy}
                className="min-h-10 px-3.5 py-2 inline-flex items-center gap-1.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-60 whitespace-nowrap"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>{busy ? 'Saving...' : 'Save'}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setEditing(false);
                  setDraftText(item.text);
                  setDraftDueDate(item.dueDate ?? '');
                  setDraftCategory(item.category ?? 'General');
                  setEditError(null);
                }}
                className="min-h-10 px-3 py-2 inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-60 whitespace-nowrap"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span>Cancel</span>
              </button>
            </div>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li
      data-testid={`todo-item-${item.id}`}
      data-completed={item.completed ? 'true' : 'false'}
      data-due-status={dueStatus}
      draggable={canReorder && !item.completed && !busy}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      aria-roledescription={
        canReorder && !item.completed ? 'reorderable task' : undefined
      }
      className={`group px-4 py-3 flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 last:border-b-0 transition-all duration-150 ${
        isDragging
          ? 'opacity-40 border-dashed border-blue-400 bg-blue-50/30 dark:bg-blue-950/20'
          : isDragOver
            ? 'border-t-2 border-t-blue-600 dark:border-t-blue-400 bg-blue-50/20 dark:bg-blue-950/20'
            : item.completed
              ? 'bg-slate-50/70 dark:bg-slate-900/50'
              : isOverdue
                ? 'bg-red-50/40 dark:bg-red-950/20 hover:bg-red-50/60 dark:hover:bg-red-950/30'
                : 'bg-white dark:bg-slate-900 hover:bg-slate-50/60 dark:hover:bg-slate-800/50'
      }`}
    >
      <div className="flex items-start sm:items-center gap-2 sm:gap-3 min-w-0 flex-1">
        {canReorder && !item.completed && (
          <div
            role="button"
            tabIndex={0}
            title="Drag to reorder or press Alt+Up / Alt+Down"
            aria-label={`Reorder "${item.text}". Current position ${
              index + 1
            } of ${totalCount}. Press Alt+Up or Alt+Down to move.`}
            onKeyDown={(e) => {
              if ((e.altKey || e.metaKey) && e.key === 'ArrowUp' && onMoveUp) {
                e.preventDefault();
                onMoveUp();
              } else if (
                (e.altKey || e.metaKey) &&
                e.key === 'ArrowDown' &&
                onMoveDown
              ) {
                e.preventDefault();
                onMoveDown();
              }
            }}
            className="h-10 w-6 -ml-2 shrink-0 inline-flex items-center justify-center text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 cursor-grab active:cursor-grabbing rounded focus-visible:outline-2 focus-visible:outline-blue-600 select-none"
          >
            <GripVertical className="h-4 w-4" aria-hidden="true" />
          </div>
        )}

        <button
          type="button"
          role="checkbox"
          aria-checked={item.completed}
          aria-label={
            item.completed
              ? `Mark "${item.text}" as not done`
              : `Mark "${item.text}" as done`
          }
          onClick={handleToggle}
          disabled={busy}
          className={`h-11 w-11 shrink-0 inline-flex items-center justify-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400 disabled:opacity-60 ${
            canReorder && !item.completed ? '' : '-ml-2'
          }`}
        >
          <span
            className={`h-5 w-5 rounded-md border flex items-center justify-center transition-colors ${
              item.completed
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-600 group-hover:border-blue-600 dark:group-hover:border-blue-400'
            }`}
          >
            {item.completed && (
              <Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
            )}
          </span>
        </button>

        <div className="min-w-0 flex-1 py-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`block text-sm sm:text-[15px] leading-snug break-words ${
                item.completed
                  ? 'line-through text-slate-400 dark:text-slate-500'
                  : 'text-slate-900 dark:text-slate-100 font-medium dark:font-semibold'
              }`}
            >
              {item.text}
            </span>

            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border ${getCategoryBadgeClass(
                item.category ?? 'General'
              )}`}
            >
              <Tag className="h-3 w-3 shrink-0 opacity-70" aria-hidden="true" />
              <span>{item.category ?? 'General'}</span>
            </span>
          </div>

          {item.dueDate && (
            <div
              className={`mt-1 flex items-center gap-1.5 text-xs ${
                item.completed
                  ? 'text-slate-400 dark:text-slate-500'
                  : isOverdue
                    ? 'text-red-700 dark:text-red-400 font-semibold'
                    : isDueToday
                      ? 'text-amber-700 dark:text-amber-400 font-medium'
                      : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {isOverdue ? (
                <AlertTriangle
                  className="h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <Calendar
                  className="h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
              )}
              <span className="font-mono tabular-nums">
                {isOverdue
                  ? `Overdue · ${formatDueDateLabel(item.dueDate, todayIso)}`
                  : isDueToday
                    ? 'Due today'
                    : `Due ${formatDueDateLabel(item.dueDate, todayIso)}`}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {canReorder && !item.completed && (
          <div className="flex items-center gap-0.5 mr-0.5">
            <button
              type="button"
              onClick={onMoveUp}
              disabled={busy || index === 0}
              aria-label={`Move "${item.text}" up`}
              title="Move up"
              className="h-9 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 dark:text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-20 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onMoveDown}
              disabled={busy || index === totalCount - 1}
              aria-label={`Move "${item.text}" down`}
              title="Move down"
              className="h-9 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 dark:text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-20 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            setDraftText(item.text);
            setDraftDueDate(item.dueDate ?? '');
            setDraftCategory(item.category ?? 'General');
            setEditError(null);
            setEditing(true);
          }}
          disabled={busy}
          aria-label={`Edit "${item.text}"`}
          className="h-10 w-10 inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400 disabled:opacity-50"
        >
          <Pencil className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={handleDelete}
          disabled={busy}
          aria-label={`Delete "${item.text}"`}
          className="h-10 w-10 inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 disabled:opacity-50"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}
