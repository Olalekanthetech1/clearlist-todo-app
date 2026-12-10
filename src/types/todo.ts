export type AuthMode = 'login' | 'signup' | 'reset';

export type TaskFilter = 'all' | 'open' | 'done';

export type ThemeMode = 'light' | 'dark';

export type DueDateStatus = 'none' | 'overdue' | 'today' | 'upcoming';

export interface TodoList {
  id: string;
  ownerId: string;
  name: string;
  openCount: number;
  createdAtMs: number;
  updatedAtMs: number;
  pendingWrite?: boolean;
}

export type TaskCategory =
  | 'General'
  | 'Work'
  | 'Personal'
  | 'Shopping'
  | 'Finance'
  | 'Health';

export interface TodoItem {
  id: string;
  ownerId: string;
  listId: string;
  text: string;
  completed: boolean;
  dueDate: string | null;
  order: number;
  category: TaskCategory;
  createdAtMs: number;
  updatedAtMs: number;
}
