import { useRef, useState, type FormEvent } from 'react';
import { CheckSquare, ListTodo, LogOut, Plus, X } from 'lucide-react';
import type { ThemeMode, TodoList } from '../types/todo';
import { useFocusTrap } from '../utils/useFocusTrap';
import { LIST_DESCRIPTION_MAX_LENGTH, validateListDescription, validateListName } from '../utils/validation';
import { ThemeToggle } from './ThemeToggle';

interface ListSidebarProps {
  userEmail: string;
  lists: TodoList[];
  activeListId: string | null;
  loading: boolean;
  onSelectList: (listId: string) => void;
  onCreateList: (name: string, description: string | null) => Promise<void>;
  onLogOut: () => Promise<void>;
  onThemeAnnounce?: (nextTheme: ThemeMode) => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function ListSidebar({
  userEmail,
  lists,
  activeListId,
  loading,
  onSelectList,
  onCreateList,
  onLogOut,
  onThemeAnnounce,
  mobileOpen = false,
  onCloseMobile,
}: ListSidebarProps) {
  const [newListName, setNewListName] = useState('');
  const [newListDescription, setNewListDescription] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [descriptionError, setDescriptionError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const mobileDrawerRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useFocusTrap(
    mobileOpen,
    mobileDrawerRef,
    () => onCloseMobile?.(),
    closeButtonRef
  );

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validation = validateListName(newListName);
    if (!validation.valid) {
      setNameError(validation.error);
      return;
    }

    const descriptionValidation = validateListDescription(newListDescription);
    if (!descriptionValidation.valid) {
      setDescriptionError(descriptionValidation.error);
      return;
    }

    setNameError(null);
    setDescriptionError(null);
    setCreating(true);
    try {
      await onCreateList(validation.value, descriptionValidation.value);
      setNewListName('');
      setNewListDescription('');
      onCloseMobile?.();
    } catch (err) {
      setNameError(
        err instanceof Error ? err.message : 'Unable to create list.'
      );
    } finally {
      setCreating(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await onLogOut();
    } finally {
      setSigningOut(false);
    }
  };

  const renderSidebarBody = (idPrefix: string) => (
    <div className="flex h-full flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      <div className="h-16 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <CheckSquare
            className="h-5 w-5 text-blue-600 dark:text-blue-400 shrink-0"
            aria-hidden="true"
          />
          <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
            ClearList
          </span>
        </div>
        {onCloseMobile && (
          <button
            ref={idPrefix === 'mobile' ? closeButtonRef : undefined}
            type="button"
            onClick={onCloseMobile}
            aria-label="Close lists menu"
            className="lg:hidden h-10 w-10 inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="p-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
        <form onSubmit={handleCreate} noValidate>
          <label
            htmlFor={`${idPrefix}-new-list-input`}
            className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2"
          >
            Create a list
          </label>
          <div className="flex items-center gap-2">
            <input
              id={`${idPrefix}-new-list-input`}
              type="text"
              value={newListName}
              onChange={(event) => {
                setNewListName(event.target.value);
                if (nameError) setNameError(null);
              }}
              placeholder="New list name"
              disabled={creating}
              aria-invalid={Boolean(nameError)}
              aria-describedby={
                nameError ? `${idPrefix}-new-list-error` : undefined
              }
              className={`min-w-0 flex-1 min-h-10 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border rounded-lg transition-colors placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 dark:focus:border-blue-500 ${
                nameError
                  ? 'border-red-500 dark:border-red-500'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            />
            <button
              type="submit"
              disabled={creating}
              aria-label="Create list"
              className="min-h-10 px-3 py-2 inline-flex items-center justify-center gap-1.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add</span>
            </button>
          </div>
          <label
            htmlFor={`${idPrefix}-new-list-description`}
            className="block mt-3 text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5"
          >
            Description (optional)
          </label>
          <textarea
            id={`${idPrefix}-new-list-description`}
            value={newListDescription}
            onChange={(event) => {
              setNewListDescription(event.target.value);
              if (descriptionError) setDescriptionError(null);
            }}
            placeholder="What is this list for?"
            rows={2}
            maxLength={LIST_DESCRIPTION_MAX_LENGTH}
            disabled={creating}
            aria-invalid={Boolean(descriptionError)}
            aria-describedby={descriptionError ? `${idPrefix}-new-list-description-error` : undefined}
            className="w-full min-h-16 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 dark:focus:border-blue-500 resize-y"
          />
          {descriptionError && (
            <p
              id={`${idPrefix}-new-list-description-error`}
              className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400"
              role="alert"
            >
              {descriptionError}
            </p>
          )}
          {nameError && (
            <p
              id={`${idPrefix}-new-list-error`}
              className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400"
            >
              {nameError}
            </p>
          )}
        </form>
      </div>

      <nav
        aria-label="Your to-do lists"
        className="flex-1 overflow-y-auto px-3 py-4"
      >
        <div className="px-2 mb-2 flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
          <span>Your lists</span>
          <span className="font-mono tabular-nums">{lists.length}</span>
        </div>

        {loading ? (
          <div className="space-y-1.5" aria-busy="true" aria-label="Loading lists">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse"
              />
            ))}
          </div>
        ) : lists.length === 0 ? (
          <div className="px-3 py-6 text-center">
            <ListTodo
              className="h-6 w-6 text-slate-300 dark:text-slate-600 mx-auto mb-2"
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No lists yet
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Create your first list above to get started.
            </p>
          </div>
        ) : (
          <ul className="space-y-1">
            {lists.map((list) => {
              const isActive = list.id === activeListId;
              return (
                <li key={list.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectList(list.id);
                      onCloseMobile?.();
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full min-h-10 px-3 py-2 flex items-center justify-between gap-3 rounded-lg text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400 ${
                      isActive
                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-semibold'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 font-medium'
                    }`}
                  >
                    <span className="truncate">{list.name}</span>
                    <span
                      className={`font-mono text-xs tabular-nums shrink-0 ${
                        isActive
                          ? 'text-blue-700 dark:text-blue-300'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                      aria-label={`${list.openCount} open items`}
                    >
                      {list.openCount} open
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </nav>

      <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 shrink-0 space-y-3">
        <div className="min-w-0">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Signed in as
          </p>
          <p
            className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate"
            title={userEmail}
          >
            {userEmail}
          </p>
        </div>
        <div className="flex items-center justify-between gap-2">
          <ThemeToggle onToggleAnnounce={onThemeAnnounce} />
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="flex-1 min-h-10 px-3 py-2 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400 disabled:opacity-60 whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{signingOut ? 'Signing out...' : 'Sign out'}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:block w-72 shrink-0 h-screen sticky top-0">
        {renderSidebarBody('desktop')}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Lists navigation"
        >
          <div
            className="fixed inset-0 bg-slate-900/45 dark:bg-slate-950/75"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside
            ref={mobileDrawerRef}
            className="relative z-10 w-80 max-w-[85vw] h-full"
          >
            {renderSidebarBody('mobile')}
          </aside>
        </div>
      )}
    </>
  );
}
