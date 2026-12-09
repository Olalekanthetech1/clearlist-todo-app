import type {
  DueDateStatus,
  TaskFilter,
  TodoItem,
  TodoList,
} from '../types/todo';
import { isValidFirestoreId, validateDueDate } from './validation';

const MONTH_NAMES = [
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
];

export function sortLists(lists: TodoList[]): TodoList[] {
  return [...lists].sort((a, b) => {
    if (a.createdAtMs !== b.createdAtMs) {
      return a.createdAtMs - b.createdAtMs;
    }
    return a.id.localeCompare(b.id);
  });
}

export function partitionAndSortItems(items: TodoItem[]): {
  openItems: TodoItem[];
  completedItems: TodoItem[];
  openCount: number;
} {
  const openItems: TodoItem[] = [];
  const completedItems: TodoItem[] = [];

  for (const item of items) {
    if (item.completed) {
      completedItems.push(item);
    } else {
      openItems.push(item);
    }
  }

  openItems.sort((a, b) => {
    if (a.order !== b.order) {
      return a.order - b.order;
    }
    if (a.createdAtMs !== b.createdAtMs) {
      return a.createdAtMs - b.createdAtMs;
    }
    return a.id.localeCompare(b.id);
  });

  completedItems.sort((a, b) => {
    if (a.updatedAtMs !== b.updatedAtMs) {
      return b.updatedAtMs - a.updatedAtMs;
    }
    return a.id.localeCompare(b.id);
  });

  return {
    openItems,
    completedItems,
    openCount: openItems.length,
  };
}

export function filterAndPartitionItems(
  items: TodoItem[],
  filter: TaskFilter
): {
  openItems: TodoItem[];
  completedItems: TodoItem[];
  visibleOpenItems: TodoItem[];
  visibleCompletedItems: TodoItem[];
  openCount: number;
  completedCount: number;
  totalCount: number;
} {
  const { openItems, completedItems, openCount } = partitionAndSortItems(items);

  return {
    openItems,
    completedItems,
    visibleOpenItems: filter === 'done' ? [] : openItems,
    visibleCompletedItems: filter === 'open' ? [] : completedItems,
    openCount,
    completedCount: completedItems.length,
    totalCount: items.length,
  };
}

export function getLocalDateIso(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const [yearStr, monthStr, dayStr] = isoDate.split('-');
  const date = new Date(
    Date.UTC(Number(yearStr), Number(monthStr) - 1, Number(dayStr) + days)
  );
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDueDateStatus(
  dueDate: string | null | undefined,
  completed: boolean,
  todayIso: string = getLocalDateIso()
): DueDateStatus {
  if (!dueDate) {
    return 'none';
  }
  const check = validateDueDate(dueDate);
  if (!check.valid || !check.value) {
    return 'none';
  }
  if (completed) {
    return 'upcoming';
  }
  if (check.value < todayIso) {
    return 'overdue';
  }
  if (check.value === todayIso) {
    return 'today';
  }
  return 'upcoming';
}

export function formatDueDateLabel(
  dueDate: string,
  todayIso: string = getLocalDateIso()
): string {
  const check = validateDueDate(dueDate);
  if (!check.valid || !check.value) {
    return dueDate;
  }

  if (check.value === todayIso) {
    return 'Today';
  }
  if (check.value === addDaysToIsoDate(todayIso, 1)) {
    return 'Tomorrow';
  }
  if (check.value === addDaysToIsoDate(todayIso, -1)) {
    return 'Yesterday';
  }

  const [yearStr, monthStr, dayStr] = check.value.split('-');
  const monthName = MONTH_NAMES[Number(monthStr) - 1] ?? monthStr;
  const dayNum = Number(dayStr);
  const currentYear = todayIso.slice(0, 4);

  if (yearStr !== currentYear) {
    return `${monthName} ${dayNum}, ${yearStr}`;
  }
  return `${monthName} ${dayNum}`;
}

export function reorderArray<T>(
  list: readonly T[],
  startIndex: number,
  endIndex: number
): T[] {
  if (
    startIndex < 0 ||
    startIndex >= list.length ||
    endIndex < 0 ||
    endIndex >= list.length ||
    startIndex === endIndex
  ) {
    return [...list];
  }
  const result = [...list];
  const [removed] = result.splice(startIndex, 1);
  result.splice(endIndex, 0, removed);
  return result;
}

export function chunkArray<T>(items: readonly T[], chunkSize: number): T[][] {
  if (chunkSize <= 0 || !Number.isInteger(chunkSize)) {
    throw new Error('chunkSize must be a positive integer.');
  }
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    chunks.push(items.slice(i, i + chunkSize));
  }
  return chunks;
}

export function buildUserScopedListPath(uid: string, listId?: string): string {
  if (!isValidFirestoreId(uid)) {
    throw new Error('Authenticated user ID is missing or invalid.');
  }
  if (listId === undefined) {
    return `users/${uid}/lists`;
  }
  if (!isValidFirestoreId(listId)) {
    throw new Error('List ID is invalid.');
  }
  return `users/${uid}/lists/${listId}`;
}

export function buildUserScopedItemPath(
  uid: string,
  listId: string,
  itemId?: string
): string {
  const listPath = buildUserScopedListPath(uid, listId);
  if (itemId === undefined) {
    return `${listPath}/items`;
  }
  if (!isValidFirestoreId(itemId)) {
    throw new Error('Item ID is invalid.');
  }
  return `${listPath}/items/${itemId}`;
}
