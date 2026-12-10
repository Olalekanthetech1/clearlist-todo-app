import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardList,
  Menu,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  clearCompletedItems,
  createItem,
  createList,
  deleteItem,
  deleteList,
  reorderItems,
  renameList,
  subscribeToItems,
  subscribeToLists,
  syncListOpenCount,
  toggleItemCompleted,
  updateItemDetails,
} from '../services/todoService';
import type { TaskCategory, TaskFilter, ThemeMode, TodoItem, TodoList } from '../types/todo';
import {
  filterAndPartitionItems,
  getLocalDateIso,
  reorderArray,
} from '../utils/todoSorting';
import {
  LIST_DESCRIPTION_MAX_LENGTH,
  parseUserFriendlyError,
  validateDueDate,
  validateItemText,
  validateListDescription,
  validateListName,
} from '../utils/validation';
import { ConfirmDialog } from './ConfirmDialog';
import { ListSidebar } from './ListSidebar';
import { ThemeToggle } from './ThemeToggle';
import { CATEGORY_OPTIONS, TodoItemRow } from './TodoItemRow';

const FILTER_OPTIONS: { id: TaskFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'open', label: 'Open' },
  { id: 'done', label: 'Done' },
];

export function WorkspacePage() {
  const { user, logOut } = useAuth();
  const { listId: routeListId } = useParams<{ listId?: string }>();
  const navigate = useNavigate();

  const uid = user?.uid ?? '';
  const userEmail = user?.email ?? '';

  const [lists, setLists] = useState<TodoList[]>([]);
  const [listsLoading, setListsLoading] = useState(true);
  const [listsError, setListsError] = useState<string | null>(null);

  const [items, setItems] = useState<TodoItem[]>([]);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [itemsError, setItemsError] = useState<string | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  // Task filter state
  const [taskFilter, setTaskFilter] = useState<TaskFilter>('all');
  const [clearingCompleted, setClearingCompleted] = useState(false);
  const [draggingItemId, setDraggingItemId] = useState<string | null>(null);
  const [dragOverItemId, setDragOverItemId] = useState<string | null>(null);

  // New item form state
  const [newItemText, setNewItemText] = useState('');
  const [newItemDueDate, setNewItemDueDate] = useState('');
  const [newItemCategory, setNewItemCategory] = useState<TaskCategory>('General');
  const [newItemError, setNewItemError] = useState<string | null>(null);
  const [addingItem, setAddingItem] = useState(false);

  // First-list empty state quick creation form
  const [firstListName, setFirstListName] = useState('');
  const [firstListDescription, setFirstListDescription] = useState('');
  const [firstListError, setFirstListError] = useState<string | null>(null);
  const [creatingFirstList, setCreatingFirstList] = useState(false);

  // List rename state
  const [renamingList, setRenamingList] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const [renameDescriptionDraft, setRenameDescriptionDraft] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const [savingRename, setSavingRename] = useState(false);

  // List delete confirmation state
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingList, setDeletingList] = useState(false);

  const filterTabRefs = useRef<Record<TaskFilter, HTMLButtonElement | null>>({
    all: null,
    open: null,
    done: null,
  });

  const todayIso = getLocalDateIso();

  const announce = (message: string) => {
    setLiveAnnouncement('');
    window.setTimeout(() => {
      setLiveAnnouncement(message);
    }, 20);
  };

  // Subscribe strictly to authenticated user's lists
  useEffect(() => {
    if (!uid) return;
    setListsLoading(true);
    setListsError(null);

    const unsubscribe = subscribeToLists(
      uid,
      (nextLists) => {
        setLists(nextLists);
        setListsLoading(false);
        setListsError(null);
      },
      (err) => {
        setListsError(
          parseUserFriendlyError(err, 'Unable to load your lists.')
        );
        setListsLoading(false);
      }
    );

    return unsubscribe;
  }, [uid]);

  // Resolve active list based on route param or first available list
  const activeList = useMemo(() => {
    if (lists.length === 0) return null;
    if (routeListId) {
      return lists.find((l) => l.id === routeListId) ?? null;
    }
    return lists[0];
  }, [lists, routeListId]);

  const activeListId = activeList?.id ?? null;

  // Redirect root '/' to the first list once lists load
  useEffect(() => {
    if (!listsLoading && !routeListId && lists.length > 0) {
      navigate(`/lists/${lists[0].id}`, { replace: true });
    }
  }, [listsLoading, routeListId, lists, navigate]);

  // Reset edit/rename UI state when switching lists
  useEffect(() => {
    setRenamingList(false);
    setRenameError(null);
    setNewItemError(null);
    setActionError(null);
  }, [activeListId]);

  const activeListPending = activeList?.pendingWrite ?? false;

  // Subscribe to items for the active owned list once the parent list exists on the server
  useEffect(() => {
    if (!uid || !activeListId || activeListPending) {
      if (!activeListId) {
        setItems([]);
        setItemsLoading(false);
        setItemsError(null);
      }
      return;
    }

    setItemsLoading(true);
    setItemsError(null);

    const unsubscribe = subscribeToItems(
      uid,
      activeListId,
      (nextItems) => {
        setItems(nextItems);
        setItemsLoading(false);
        setItemsError(null);
      },
      (err) => {
        setItemsError(
          parseUserFriendlyError(err, 'Unable to load tasks for this list.')
        );
        setItemsLoading(false);
      }
    );

    return unsubscribe;
  }, [uid, activeListId, activeListPending]);

  const {
    openItems,
    completedItems,
    visibleOpenItems,
    visibleCompletedItems,
    openCount,
    completedCount,
    totalCount,
  } = useMemo(
    () => filterAndPartitionItems(items, taskFilter),
    [items, taskFilter]
  );

  // Keep list.openCount synchronized with authoritative item documents if drift ever occurs
  useEffect(() => {
    if (!activeList || activeList.pendingWrite || itemsLoading || itemsError) {
      return;
    }
    if (activeList.openCount === openCount) {
      return;
    }
    const timer = window.setTimeout(() => {
      void syncListOpenCount(activeList.id, openCount).catch(() => {
        // Non-fatal background sync
      });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [activeList, itemsLoading, itemsError, openCount]);

  const handleSelectList = (listId: string) => {
    navigate(`/lists/${listId}`);
  };

  const handleCreateList = async (name: string, description: string | null = null) => {
    setActionError(null);
    try {
      const createdId = await createList(name, description);
      navigate(`/lists/${createdId}`);
      announce(`Created list ${name}.`);
    } catch (err) {
      const message = parseUserFriendlyError(err, 'Unable to create list.');
      setActionError(message);
      throw new Error(message);
    }
  };

  const handleCreateFirstList = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validation = validateListName(firstListName);
    if (!validation.valid) {
      setFirstListError(validation.error);
      return;
    }

    const descriptionValidation = validateListDescription(firstListDescription);
    if (!descriptionValidation.valid) {
      setFirstListError(descriptionValidation.error);
      return;
    }

    setFirstListError(null);
    setCreatingFirstList(true);
    try {
      await handleCreateList(validation.value, descriptionValidation.value);
      setFirstListName('');
      setFirstListDescription('');
    } catch (err) {
      setFirstListError(
        err instanceof Error ? err.message : 'Unable to create list.'
      );
    } finally {
      setCreatingFirstList(false);
    }
  };

  const handleSaveRename = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeList) return;
    const validation = validateListName(renameDraft);
    if (!validation.valid) {
      setRenameError(validation.error);
      return;
    }
    const descriptionValidation = validateListDescription(renameDescriptionDraft);
    if (!descriptionValidation.valid) {
      setRenameError(descriptionValidation.error);
      return;
    }

    const currentDescription = activeList.description?.trim() || null;
    if (
      validation.value === activeList.name &&
      descriptionValidation.value === currentDescription
    ) {
      setRenamingList(false);
      setRenameError(null);
      return;
    }

    setSavingRename(true);
    setRenameError(null);
    setActionError(null);
    try {
      await renameList(activeList.id, validation.value, descriptionValidation.value);
      setRenamingList(false);
      announce(`Updated list ${validation.value}.`);
    } catch (err) {
      setRenameError(parseUserFriendlyError(err, 'Unable to update list.'));
    } finally {
      setSavingRename(false);
    }
  };

  const handleConfirmDeleteList = async () => {
    if (!activeList) return;
    const deletedId = activeList.id;
    const deletedName = activeList.name;
    const remainingLists = lists.filter((l) => l.id !== deletedId);

    setDeletingList(true);
    setActionError(null);
    try {
      await deleteList(deletedId);
      setDeleteDialogOpen(false);
      announce(`Deleted list ${deletedName}.`);
      if (remainingLists.length > 0) {
        navigate(`/lists/${remainingLists[0].id}`, { replace: true });
      } else {
        navigate('/', { replace: true });
      }
    } catch (err) {
      setActionError(parseUserFriendlyError(err, 'Unable to delete list.'));
      setDeleteDialogOpen(false);
    } finally {
      setDeletingList(false);
    }
  };

  const handleAddItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeList) return;

    const validation = validateItemText(newItemText);
    if (!validation.valid) {
      setNewItemError(validation.error);
      return;
    }

    const dueValidation = validateDueDate(newItemDueDate || null);
    if (!dueValidation.valid) {
      setNewItemError(dueValidation.error);
      return;
    }

    setNewItemError(null);
    setActionError(null);
    setAddingItem(true);
    try {
      const nextOrder =
        items.length > 0 ? Math.max(...items.map((i) => i.order ?? 0)) + 1 : 0;
      await createItem(
        activeList.id,
        validation.value,
        dueValidation.value,
        nextOrder,
        newItemCategory
      );
      setNewItemText('');
      setNewItemDueDate('');
      setNewItemCategory('General');
      announce(`Added task ${validation.value}.`);
    } catch (err) {
      setNewItemError(parseUserFriendlyError(err, 'Unable to add task.'));
    } finally {
      setAddingItem(false);
    }
  };

  const handleReorder = async (sourceId: string, targetId: string) => {
    if (!activeList || sourceId === targetId) return;
    const sourceIndex = openItems.findIndex((i) => i.id === sourceId);
    const targetIndex = openItems.findIndex((i) => i.id === targetId);
    if (sourceIndex === -1 || targetIndex === -1) return;

    const sourceItem = openItems[sourceIndex];
    const reorderedOpen = reorderArray(openItems, sourceIndex, targetIndex);

    const orderUpdates = reorderedOpen.map((item, idx) => ({
      id: item.id,
      order: idx,
    }));

    // Optimistically update local items state
    setItems((prev) => {
      const orderMap = new Map(orderUpdates.map((u) => [u.id, u.order]));
      return prev.map((item) =>
        orderMap.has(item.id)
          ? { ...item, order: orderMap.get(item.id)! }
          : item
      );
    });

    try {
      await reorderItems(activeList.id, orderUpdates);
      announce(
        `Moved "${sourceItem.text}" to position ${targetIndex + 1} of ${
          reorderedOpen.length
        }.`
      );
    } catch (err) {
      setActionError(
        parseUserFriendlyError(err, 'Unable to save new task order.')
      );
    }
  };

  const handleMoveItem = async (itemId: string, direction: 'up' | 'down') => {
    const currentIndex = openItems.findIndex((i) => i.id === itemId);
    if (currentIndex === -1) return;
    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= openItems.length) return;
    await handleReorder(itemId, openItems[targetIndex].id);
  };

  const handleToggleItem = async (item: TodoItem) => {
    if (!activeList) return;
    setActionError(null);
    try {
      await toggleItemCompleted(activeList.id, item.id, !item.completed);
      announce(
        item.completed
          ? `Marked ${item.text} as open.`
          : `Marked ${item.text} as done.`
      );
    } catch (err) {
      setActionError(parseUserFriendlyError(err, 'Unable to update task.'));
    }
  };

  const handleEditItem = async (
    itemId: string,
    newText: string,
    newDueDate: string | null,
    newCategory: TaskCategory
  ) => {
    if (!activeList) return;
    setActionError(null);
    try {
      await updateItemDetails(activeList.id, itemId, newText, newDueDate, newCategory);
      announce(`Updated task ${newText}.`);
    } catch (err) {
      const message = parseUserFriendlyError(err, 'Unable to update task.');
      setActionError(message);
      throw new Error(message);
    }
  };

  const handleDeleteItem = async (item: TodoItem) => {
    if (!activeList) return;
    setActionError(null);
    try {
      await deleteItem(activeList.id, item.id, item.completed);
      announce(`Deleted task ${item.text}.`);
    } catch (err) {
      setActionError(parseUserFriendlyError(err, 'Unable to delete task.'));
    }
  };

  const handleClearCompleted = async () => {
    if (!activeList || clearingCompleted || completedItems.length === 0) {
      return;
    }
    setActionError(null);
    setClearingCompleted(true);
    try {
      const removedCount = await clearCompletedItems(activeList.id);
      announce(
        `Cleared ${removedCount} completed ${removedCount === 1 ? 'task' : 'tasks'}.`
      );
    } catch (err) {
      setActionError(
        parseUserFriendlyError(err, 'Unable to clear completed tasks.')
      );
    } finally {
      setClearingCompleted(false);
    }
  };

  const handleFilterSelect = (nextFilter: TaskFilter) => {
    setTaskFilter(nextFilter);
    announce(`Showing ${nextFilter} tasks.`);
  };

  const handleFilterKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    currentIndex: number
  ) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % FILTER_OPTIONS.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex =
        (currentIndex - 1 + FILTER_OPTIONS.length) % FILTER_OPTIONS.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = FILTER_OPTIONS.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const target = FILTER_OPTIONS[nextIndex].id;
      handleFilterSelect(target);
      filterTabRefs.current[target]?.focus();
    }
  };

  const handleThemeAnnounce = (nextTheme: ThemeMode) => {
    announce(`Switched to ${nextTheme} mode.`);
  };

  const routeNotFound =
    !listsLoading && Boolean(routeListId) && activeList === null && lists.length > 0;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col lg:flex-row">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-blue-600 focus:text-white focus:text-sm focus:font-semibold"
      >
        Skip to tasks
      </a>

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      <ListSidebar
        userEmail={userEmail}
        lists={lists}
        activeListId={activeListId}
        loading={listsLoading}
        onSelectList={handleSelectList}
        onCreateList={handleCreateList}
        onLogOut={logOut}
        onThemeAnnounce={handleThemeAnnounce}
        mobileOpen={mobileDrawerOpen}
        onCloseMobile={() => setMobileDrawerOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile top header bar (56px, under 15% mobile sticky cap) */}
        <header className="lg:hidden sticky top-0 z-30 h-14 px-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label="Open lists menu"
            className="h-10 px-2.5 -ml-2 inline-flex items-center gap-2 rounded-lg text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 whitespace-nowrap shrink-0"
          >
            <Menu
              className="h-5 w-5 text-slate-700 dark:text-slate-300"
              aria-hidden="true"
            />
            <span>Lists</span>
          </button>
          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
            {activeList ? activeList.name : 'ClearList'}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <ThemeToggle compact onToggleAnnounce={handleThemeAnnounce} />
            <button
              type="button"
              onClick={() => void logOut()}
              className="h-10 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 whitespace-nowrap shrink-0"
            >
              Sign out
            </button>
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-8 py-6 sm:py-10 focus:outline-none"
        >
          {listsError && (
            <div
              role="alert"
              className="mb-6 flex items-start gap-2.5 rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-sm text-red-800 dark:text-red-300"
            >
              <AlertCircle
                className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{listsError}</span>
            </div>
          )}

          {actionError && (
            <div
              role="alert"
              className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-sm text-red-800 dark:text-red-300"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle
                  className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{actionError}</span>
              </div>
              <button
                type="button"
                onClick={() => setActionError(null)}
                aria-label="Dismiss error"
                className="h-8 w-8 inline-flex items-center justify-center rounded-md text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition-colors shrink-0"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {listsLoading ? (
            <div
              className="space-y-6"
              aria-busy="true"
              aria-label="Loading workspace"
            >
              <div className="h-10 w-56 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse" />
              <div className="h-12 w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
                {[0, 1, 2, 3].map((idx) => (
                  <div key={idx} className="h-14 px-4 flex items-center gap-3">
                    <div className="h-5 w-5 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                    <div className="h-4 w-2/3 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                  </div>
                ))}
              </div>
            </div>
          ) : lists.length === 0 ? (
            <section
              aria-labelledby="empty-lists-heading"
              className="max-w-lg mx-auto mt-8 sm:mt-16 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 shadow-sm"
            >
              <div className="h-11 w-11 rounded-lg bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-4">
                <ClipboardList className="h-6 w-6" aria-hidden="true" />
              </div>
              <h1
                id="empty-lists-heading"
                className="text-xl font-bold text-slate-900 dark:text-slate-100 text-balance"
              >
                Create your first to-do list
              </h1>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Organize tasks into dedicated lists such as Work, Groceries, or
                Weekend Errands. Your lists sync across devices automatically.
              </p>

              <form onSubmit={handleCreateFirstList} noValidate className="mt-6">
                <label
                  htmlFor="first-list-input"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  List name
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    id="first-list-input"
                    type="text"
                    value={firstListName}
                    onChange={(event) => {
                      setFirstListName(event.target.value);
                      if (firstListError) setFirstListError(null);
                    }}
                    placeholder="e.g., Today's Tasks"
                    disabled={creatingFirstList}
                    aria-invalid={Boolean(firstListError)}
                    className={`flex-1 min-h-11 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border rounded-lg placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 dark:focus:border-blue-500 ${
                      firstListError
                        ? 'border-red-500 dark:border-red-500'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  />
                  <button
                    type="submit"
                    disabled={creatingFirstList}
                    className="min-h-11 px-5 py-2.5 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {creatingFirstList ? 'Creating...' : 'Create list'}
                    </span>
                  </button>
                </div>
                <div className="mt-3">
                  <label
                    htmlFor="first-list-description"
                    className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
                  >
                    Description (optional)
                  </label>
                  <textarea
                    id="first-list-description"
                    value={firstListDescription}
                    onChange={(event) => {
                      setFirstListDescription(event.target.value);
                      if (firstListError) setFirstListError(null);
                    }}
                    placeholder="What is this list for?"
                    rows={3}
                    maxLength={LIST_DESCRIPTION_MAX_LENGTH}
                    disabled={creatingFirstList}
                    className="w-full min-h-20 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 dark:focus:border-blue-500 resize-y"
                  />
                  <p className="mt-1 text-right text-xs text-slate-400 dark:text-slate-500">
                    {firstListDescription.length}/{LIST_DESCRIPTION_MAX_LENGTH}
                  </p>
                </div>
                {firstListError && (
                  <p className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                    {firstListError}
                  </p>
                )}
              </form>
            </section>
          ) : routeNotFound ? (
            <section className="max-w-lg mx-auto mt-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 text-center">
              <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                List not found
              </h1>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                This list does not exist or belongs to a different account.
              </p>
              <button
                type="button"
                onClick={() => navigate(`/lists/${lists[0].id}`, { replace: true })}
                className="mt-5 min-h-10 px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap"
              >
                Go to {lists[0].name}
              </button>
            </section>
          ) : activeList ? (
            <div className="space-y-6">
              {/* List Header */}
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                <div className="min-w-0 flex-1">
                  {renamingList ? (
                    <form
                      onSubmit={handleSaveRename}
                      noValidate
                      className="space-y-2"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <label htmlFor="rename-list-input" className="sr-only">
                          List name
                        </label>
                        <input
                          id="rename-list-input"
                          type="text"
                          value={renameDraft}
                          onChange={(event) => {
                            setRenameDraft(event.target.value);
                            if (renameError) setRenameError(null);
                          }}
                          onKeyDown={(event) => {
                            if (event.key === 'Escape') {
                              setRenamingList(false);
                              setRenameError(null);
                            }
                          }}
                          autoFocus
                          disabled={savingRename}
                          aria-invalid={Boolean(renameError)}
                          className={`min-w-0 flex-1 max-w-md min-h-10 px-3 py-2 text-base font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 dark:focus:border-blue-500 ${
                            renameError
                              ? 'border-red-500 dark:border-red-500'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}
                        />
                        <button
                          type="submit"
                          disabled={savingRename}
                          className="min-h-10 px-3.5 py-2 inline-flex items-center gap-1.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                        >
                          <Check className="h-4 w-4" aria-hidden="true" />
                          <span>{savingRename ? 'Saving...' : 'Save'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={savingRename}
                          onClick={() => {
                            setRenamingList(false);
                            setRenameError(null);
                          }}
                          className="min-h-10 px-3 py-2 inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                          <span>Cancel</span>
                        </button>
                      </div>
                      <div className="w-full">
                        <label
                          htmlFor="rename-list-description"
                          className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                        >
                          Description (optional)
                        </label>
                        <textarea
                          id="rename-list-description"
                          value={renameDescriptionDraft}
                          onChange={(event) => {
                            setRenameDescriptionDraft(event.target.value);
                            if (renameError) setRenameError(null);
                          }}
                          rows={3}
                          maxLength={LIST_DESCRIPTION_MAX_LENGTH}
                          disabled={savingRename}
                          placeholder="What is this list for?"
                          className="w-full max-w-xl min-h-20 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 dark:focus:border-blue-500 resize-y"
                        />
                        <p className="mt-1 max-w-xl text-right text-xs text-slate-400 dark:text-slate-500">
                          {renameDescriptionDraft.length}/{LIST_DESCRIPTION_MAX_LENGTH}
                        </p>
                      </div>
                      {renameError && (
                        <p className="text-xs font-medium text-red-600 dark:text-red-400">
                          {renameError}
                        </p>
                      )}
                    </form>
                  ) : (
                    <>
                      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 break-words">
                        {activeList.name}
                      </h1>
                      {activeList.description && (
                        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400 whitespace-pre-wrap break-words">
                          {activeList.description}
                        </p>
                      )}
                      <div className="mt-1.5 flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                        <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {itemsLoading ? activeList.openCount : openCount} open
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {completedCount} done
                        </span>
                      </div>
                    </>
                  )}
                </div>

                {!renamingList && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setRenameDraft(activeList.name);
                        setRenameDescriptionDraft(activeList.description ?? '');
                        setRenameError(null);
                        setRenamingList(true);
                      }}
                      aria-label={`Rename list "${activeList.name}"`}
                      className="min-h-10 px-3.5 py-2 inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400 whitespace-nowrap shrink-0"
                    >
                      <Pencil
                        className="h-4 w-4 text-slate-500 dark:text-slate-400"
                        aria-hidden="true"
                      />
                      <span>Rename</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteDialogOpen(true)}
                      aria-label={`Delete list "${activeList.name}"`}
                      className="min-h-10 px-3.5 py-2 inline-flex items-center gap-1.5 text-sm font-medium text-red-600 dark:text-red-400 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/50 hover:border-red-200 dark:hover:border-red-900 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span>Delete list</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Add Task Form */}
              <form onSubmit={handleAddItem} noValidate>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="flex-1 min-w-0">
                    <label htmlFor="new-item-input" className="sr-only">
                      Add a task to {activeList.name}
                    </label>
                    <input
                      id="new-item-input"
                      type="text"
                      value={newItemText}
                      onChange={(event) => {
                        setNewItemText(event.target.value);
                        if (newItemError) setNewItemError(null);
                      }}
                      placeholder={`Add a task to ${activeList.name}...`}
                      disabled={addingItem}
                      aria-invalid={Boolean(newItemError)}
                      aria-describedby={
                        newItemError ? 'new-item-error' : undefined
                      }
                      className={`w-full min-h-11 px-4 py-2.5 text-sm sm:text-[15px] text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border rounded-xl shadow-xs placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 dark:focus:border-blue-500 ${
                        newItemError
                          ? 'border-red-500 dark:border-red-500'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <div className="flex-1 sm:flex-initial">
                      <label htmlFor="new-item-category" className="sr-only">
                        Task category
                      </label>
                      <select
                        id="new-item-category"
                        value={newItemCategory}
                        onChange={(event) => setNewItemCategory(event.target.value as TaskCategory)}
                        disabled={addingItem}
                        aria-label="Task category"
                        className="w-full sm:w-auto min-h-11 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 dark:focus:border-blue-500"
                      >
                        {CATEGORY_OPTIONS.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex-1 sm:flex-initial">
                      <label htmlFor="new-item-due-date" className="sr-only">
                        Optional due date
                      </label>
                      <input
                        id="new-item-due-date"
                        type="date"
                        value={newItemDueDate}
                        onChange={(event) => {
                          setNewItemDueDate(event.target.value);
                          if (newItemError) setNewItemError(null);
                        }}
                        disabled={addingItem}
                        aria-label="Optional due date"
                        className="w-full sm:w-auto min-h-11 px-3 py-2 text-xs font-mono tabular-nums text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 dark:focus:border-blue-500"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={addingItem}
                      className="min-h-11 px-5 py-2.5 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-700 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400 disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>{addingItem ? 'Adding...' : 'Add task'}</span>
                    </button>
                  </div>
                </div>
                {newItemError && (
                  <p
                    id="new-item-error"
                    className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400"
                  >
                    {newItemError}
                  </p>
                )}
              </form>

              {/* Filter Tabs & Clear Completed */}
              {!itemsLoading && totalCount > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div
                    role="tablist"
                    aria-label="Filter tasks by status"
                    className="inline-flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                  >
                    {FILTER_OPTIONS.map((option, idx) => {
                      const count =
                        option.id === 'all'
                          ? totalCount
                          : option.id === 'open'
                            ? openCount
                            : completedCount;
                      const isSelected = taskFilter === option.id;
                      return (
                        <button
                          key={option.id}
                          ref={(el) => {
                            filterTabRefs.current[option.id] = el;
                          }}
                          type="button"
                          role="tab"
                          aria-selected={isSelected}
                          tabIndex={isSelected ? 0 : -1}
                          onClick={() => handleFilterSelect(option.id)}
                          onKeyDown={(e) => handleFilterKeyDown(e, idx)}
                          className={`min-h-9 px-3 py-1.5 inline-flex items-center gap-1.5 text-xs font-medium rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 whitespace-nowrap shrink-0 ${
                            isSelected
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                          }`}
                        >
                          <span>{option.label}</span>
                          <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {completedCount > 0 && (
                    <button
                      type="button"
                      onClick={handleClearCompleted}
                      disabled={clearingCompleted}
                      className="min-h-9 px-3 py-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-red-600 dark:hover:text-red-400 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {clearingCompleted
                          ? 'Clearing...'
                          : `Clear completed (${completedCount})`}
                      </span>
                    </button>
                  )}
                </div>
              )}

              {itemsError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-sm text-red-800 dark:text-red-300"
                >
                  <AlertCircle
                    className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{itemsError}</span>
                </div>
              )}

              {/* Items List */}
              {itemsLoading ? (
                <div
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800"
                  aria-busy="true"
                  aria-label="Loading tasks"
                >
                  {[0, 1, 2].map((idx) => (
                    <div key={idx} className="h-14 px-4 flex items-center gap-3">
                      <div className="h-5 w-5 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                      <div className="h-4 w-1/2 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                    </div>
                  ))}
                </div>
              ) : items.length === 0 ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-12 text-center">
                  <CheckCircle2
                    className="h-8 w-8 text-slate-300 dark:text-slate-600 mx-auto mb-3"
                    aria-hidden="true"
                  />
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    This list is empty
                  </h2>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Add your first task above to start tracking your work.
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Open items */}
                  {taskFilter !== 'done' && (
                    <section aria-labelledby="open-tasks-heading">
                      <div className="mb-2 flex items-center justify-between px-1">
                        <h2
                          id="open-tasks-heading"
                          className="text-xs font-semibold text-slate-500 dark:text-slate-400"
                        >
                          Open
                        </h2>
                        <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          {visibleOpenItems.length}
                        </span>
                      </div>
                      {visibleOpenItems.length === 0 ? (
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-5 text-sm text-slate-500 dark:text-slate-400 flex items-center justify-between gap-3">
                          <span>All tasks in this list are completed.</span>
                          {taskFilter === 'open' && (
                            <button
                              type="button"
                              onClick={() => handleFilterSelect('all')}
                              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                            >
                              View all tasks
                            </button>
                          )}
                        </div>
                      ) : (
                        <ul
                          data-testid="open-items-list"
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
                        >
                          {visibleOpenItems.map((item, index) => (
                            <TodoItemRow
                              key={item.id}
                              item={item}
                              todayIso={todayIso}
                              index={index}
                              totalCount={visibleOpenItems.length}
                              canReorder={true}
                              isDragging={draggingItemId === item.id}
                              isDragOver={dragOverItemId === item.id}
                              onDragStart={(e) => {
                                setDraggingItemId(item.id);
                                e.dataTransfer.effectAllowed = 'move';
                                e.dataTransfer.setData('text/plain', item.id);
                              }}
                              onDragOver={(e) => {
                                if (!draggingItemId || draggingItemId === item.id) return;
                                e.preventDefault();
                                e.dataTransfer.dropEffect = 'move';
                                if (dragOverItemId !== item.id) {
                                  setDragOverItemId(item.id);
                                }
                              }}
                              onDragLeave={() => {
                                if (dragOverItemId === item.id) {
                                  setDragOverItemId(null);
                                }
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                const sourceId =
                                  draggingItemId ||
                                  e.dataTransfer.getData('text/plain');
                                setDraggingItemId(null);
                                setDragOverItemId(null);
                                if (sourceId && sourceId !== item.id) {
                                  void handleReorder(sourceId, item.id);
                                }
                              }}
                              onDragEnd={() => {
                                setDraggingItemId(null);
                                setDragOverItemId(null);
                              }}
                              onMoveUp={() => void handleMoveItem(item.id, 'up')}
                              onMoveDown={() =>
                                void handleMoveItem(item.id, 'down')
                              }
                              onToggle={handleToggleItem}
                              onEdit={handleEditItem}
                              onDelete={handleDeleteItem}
                            />
                          ))}
                        </ul>
                      )}
                    </section>
                  )}

                  {/* Completed items */}
                  {taskFilter !== 'open' &&
                    (visibleCompletedItems.length > 0 ||
                      taskFilter === 'done') && (
                      <section aria-labelledby="completed-tasks-heading">
                        <div className="mb-2 flex items-center justify-between px-1">
                          <h2
                            id="completed-tasks-heading"
                            className="text-xs font-semibold text-slate-500 dark:text-slate-400"
                          >
                            Completed
                          </h2>
                          <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                            {visibleCompletedItems.length}
                          </span>
                        </div>
                        {visibleCompletedItems.length === 0 ? (
                          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-5 text-sm text-slate-500 dark:text-slate-400 flex items-center justify-between gap-3">
                            <span>No completed tasks yet.</span>
                            <button
                              type="button"
                              onClick={() => handleFilterSelect('all')}
                              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                            >
                              View all tasks
                            </button>
                          </div>
                        ) : (
                          <ul
                            data-testid="completed-items-list"
                            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
                          >
                            {visibleCompletedItems.map((item, index) => (
                              <TodoItemRow
                                key={item.id}
                                item={item}
                                todayIso={todayIso}
                                index={index}
                                totalCount={visibleCompletedItems.length}
                                canReorder={false}
                                onToggle={handleToggleItem}
                                onEdit={handleEditItem}
                                onDelete={handleDeleteItem}
                              />
                            ))}
                          </ul>
                        )}
                      </section>
                    )}
                </div>
              )}
            </div>
          ) : null}
        </main>
      </div>

      <ConfirmDialog
        open={deleteDialogOpen}
        title={
          activeList ? `Delete "${activeList.name}"?` : 'Delete this list?'
        }
        description={
          items.length > 0
            ? `This will permanently delete "${activeList?.name}" and all ${items.length} ${items.length === 1 ? 'task' : 'tasks'} inside it. This action cannot be undone.`
            : `This will permanently delete "${activeList?.name}". This action cannot be undone.`
        }
        confirmLabel="Delete list"
        busy={deletingList}
        onConfirm={handleConfirmDeleteList}
        onCancel={() => setDeleteDialogOpen(false)}
      />
    </div>
  );
}
