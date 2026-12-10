import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type { TodoItem, TodoList } from '../types/todo';
import {
  buildUserScopedItemPath,
  buildUserScopedListPath,
  chunkArray,
  sortLists,
} from '../utils/todoSorting';
import {
  isValidFirestoreId,
  validateCategory,
  validateDueDate,
  validateItemText,
  validateListDescription,
  validateListName,
} from '../utils/validation';

const MAX_LISTS_QUERY = 100;
const MAX_ITEMS_QUERY = 1000;
const DELETE_BATCH_CHUNK = 400;

function requireAuthenticatedUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid || !isValidFirestoreId(uid)) {
    throw new Error('You must be signed in to perform this action.');
  }
  return uid;
}

function timestampToMs(value: unknown): number {
  if (
    value &&
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof (value as Timestamp).toMillis === 'function'
  ) {
    return (value as Timestamp).toMillis();
  }
  return Date.now();
}

export function subscribeToLists(
  expectedUid: string,
  onData: (lists: TodoList[]) => void,
  onError: (error: Error) => void
): () => void {
  const uid = auth.currentUser?.uid;
  if (!uid || uid !== expectedUid || !isValidFirestoreId(uid)) {
    return () => {};
  }

  const listsPath = buildUserScopedListPath(uid);
  const listsQuery = query(
    collection(db, listsPath),
    where('ownerId', '==', uid),
    limit(MAX_LISTS_QUERY)
  );

  return onSnapshot(
    listsQuery,
    (snapshot) => {
      const lists: TodoList[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: String(data.ownerId ?? uid),
          name: String(data.name ?? ''),
          description: typeof data.description === 'string' ? data.description : null,
          openCount: typeof data.openCount === 'number' ? data.openCount : 0,
          createdAtMs: timestampToMs(data.createdAt),
          updatedAtMs: timestampToMs(data.updatedAt),
          pendingWrite: docSnap.metadata.hasPendingWrites,
        };
      });
      onData(sortLists(lists));
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, listsPath);
      } catch (wrappedError) {
        onError(
          wrappedError instanceof Error
            ? wrappedError
            : new Error('Unable to load your lists.')
        );
      }
    }
  );
}

export function subscribeToItems(
  expectedUid: string,
  listId: string,
  onData: (items: TodoItem[]) => void,
  onError: (error: Error) => void
): () => void {
  const uid = auth.currentUser?.uid;
  if (
    !uid ||
    uid !== expectedUid ||
    !isValidFirestoreId(uid) ||
    !isValidFirestoreId(listId)
  ) {
    return () => {};
  }

  const itemsPath = buildUserScopedItemPath(uid, listId);
  const itemsQuery = query(
    collection(db, itemsPath),
    where('ownerId', '==', uid),
    limit(MAX_ITEMS_QUERY)
  );

  return onSnapshot(
    itemsQuery,
    (snapshot) => {
      const items: TodoItem[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const dueDateCheck =
          typeof data.dueDate === 'string'
            ? validateDueDate(data.dueDate)
            : { valid: true, value: null, error: null };
        return {
          id: docSnap.id,
          ownerId: String(data.ownerId ?? uid),
          listId: String(data.listId ?? listId),
          text: String(data.text ?? ''),
          completed: Boolean(data.completed),
          dueDate: dueDateCheck.valid ? dueDateCheck.value : null,
          order:
            typeof data.order === 'number' && Number.isFinite(data.order)
              ? Math.max(0, Math.trunc(data.order))
              : 0,
          category: validateCategory(data.category),
          createdAtMs: timestampToMs(data.createdAt),
          updatedAtMs: timestampToMs(data.updatedAt),
        };
      });
      onData(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, itemsPath);
      } catch (wrappedError) {
        onError(
          wrappedError instanceof Error
            ? wrappedError
            : new Error('Unable to load items for this list.')
        );
      }
    }
  );
}

export async function createList(
  rawName: string,
  rawDescription: string | null = null
): Promise<string> {
  const uid = requireAuthenticatedUid();
  const validation = validateListName(rawName);
  if (!validation.valid) {
    throw new Error(validation.error ?? 'Invalid list name.');
  }
  const descriptionValidation = validateListDescription(rawDescription);
  if (!descriptionValidation.valid) {
    throw new Error(descriptionValidation.error ?? 'Invalid list description.');
  }

  const listsPath = buildUserScopedListPath(uid);
  const newListRef = doc(collection(db, listsPath));
  const listPath = buildUserScopedListPath(uid, newListRef.id);

  try {
    await setDoc(newListRef, {
      ownerId: uid,
      name: validation.value,
      description: descriptionValidation.value,
      openCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return newListRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, listPath);
  }
}

export async function renameList(
  listId: string,
  rawName: string,
  rawDescription: string | null = null
): Promise<void> {
  const uid = requireAuthenticatedUid();
  const validation = validateListName(rawName);
  if (!validation.valid) {
    throw new Error(validation.error ?? 'Invalid list name.');
  }
  const descriptionValidation = validateListDescription(rawDescription);
  if (!descriptionValidation.valid) {
    throw new Error(descriptionValidation.error ?? 'Invalid list description.');
  }

  const listPath = buildUserScopedListPath(uid, listId);
  const listRef = doc(db, listPath);

  try {
    await updateDoc(listRef, {
      name: validation.value,
      description: descriptionValidation.value,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, listPath);
  }
}

export async function deleteList(listId: string): Promise<void> {
  const uid = requireAuthenticatedUid();
  const listPath = buildUserScopedListPath(uid, listId);
  const itemsPath = buildUserScopedItemPath(uid, listId);

  try {
    // Delete all child items in chunks while the parent list still exists
    // so Firestore Security Rules parent ownership verification succeeds.
    while (true) {
      const itemsQuery = query(
        collection(db, itemsPath),
        where('ownerId', '==', uid),
        limit(DELETE_BATCH_CHUNK)
      );
      const snapshot = await getDocs(itemsQuery);
      if (snapshot.empty) {
        break;
      }
      const batch = writeBatch(db);
      for (const docSnap of snapshot.docs) {
        batch.delete(docSnap.ref);
      }
      await batch.commit();
      if (snapshot.size < DELETE_BATCH_CHUNK) {
        break;
      }
    }

    await deleteDoc(doc(db, listPath));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, listPath);
  }
}

export async function createItem(
  listId: string,
  rawText: string,
  rawDueDate: string | null = null,
  targetOrder: number = 0,
  rawCategory: string | null = null
): Promise<string> {
  const uid = requireAuthenticatedUid();
  const validation = validateItemText(rawText);
  if (!validation.valid) {
    throw new Error(validation.error ?? 'Invalid task text.');
  }

  const dueDateValidation = validateDueDate(rawDueDate);
  if (!dueDateValidation.valid) {
    throw new Error(dueDateValidation.error ?? 'Invalid due date.');
  }

  const category = validateCategory(rawCategory);

  const safeOrder =
    Number.isFinite(targetOrder) && targetOrder >= 0
      ? Math.min(100000, Math.trunc(targetOrder))
      : 0;

  const listPath = buildUserScopedListPath(uid, listId);
  const itemsPath = buildUserScopedItemPath(uid, listId);
  const itemRef = doc(collection(db, itemsPath));
  const itemPath = buildUserScopedItemPath(uid, listId, itemRef.id);

  try {
    const batch = writeBatch(db);
    batch.set(itemRef, {
      ownerId: uid,
      listId,
      text: validation.value,
      completed: false,
      dueDate: dueDateValidation.value,
      order: safeOrder,
      category,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, listPath), {
      openCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return itemRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, itemPath);
  }
}

export async function reorderItems(
  listId: string,
  orderedItems: { id: string; order: number }[]
): Promise<void> {
  const uid = requireAuthenticatedUid();
  if (orderedItems.length === 0) return;

  const chunks = chunkArray(orderedItems, DELETE_BATCH_CHUNK);
  for (const chunk of chunks) {
    const batch = writeBatch(db);
    for (const { id: itemId, order: nextOrder } of chunk) {
      const safeOrder = Math.max(0, Math.min(100000, Math.trunc(nextOrder)));
      const itemPath = buildUserScopedItemPath(uid, listId, itemId);
      batch.update(doc(db, itemPath), {
        order: safeOrder,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        buildUserScopedItemPath(uid, listId)
      );
    }
  }
}

export async function updateItemDetails(
  listId: string,
  itemId: string,
  rawText: string,
  rawDueDate: string | null,
  rawCategory: string | null = null
): Promise<void> {
  const uid = requireAuthenticatedUid();
  const validation = validateItemText(rawText);
  if (!validation.valid) {
    throw new Error(validation.error ?? 'Invalid task text.');
  }

  const dueDateValidation = validateDueDate(rawDueDate);
  if (!dueDateValidation.valid) {
    throw new Error(dueDateValidation.error ?? 'Invalid due date.');
  }

  const category = validateCategory(rawCategory);

  const itemPath = buildUserScopedItemPath(uid, listId, itemId);
  try {
    await updateDoc(doc(db, itemPath), {
      text: validation.value,
      dueDate: dueDateValidation.value,
      category,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, itemPath);
  }
}

export async function toggleItemCompleted(
  listId: string,
  itemId: string,
  nextCompleted: boolean
): Promise<void> {
  const uid = requireAuthenticatedUid();
  const listPath = buildUserScopedListPath(uid, listId);
  const itemPath = buildUserScopedItemPath(uid, listId, itemId);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, itemPath), {
      completed: nextCompleted,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, listPath), {
      openCount: increment(nextCompleted ? -1 : 1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, itemPath);
  }
}

export async function deleteItem(
  listId: string,
  itemId: string,
  wasCompleted: boolean
): Promise<void> {
  const uid = requireAuthenticatedUid();
  const listPath = buildUserScopedListPath(uid, listId);
  const itemPath = buildUserScopedItemPath(uid, listId, itemId);

  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, itemPath));
    if (!wasCompleted) {
      batch.update(doc(db, listPath), {
        openCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, itemPath);
  }
}

export async function clearCompletedItems(listId: string): Promise<number> {
  const uid = requireAuthenticatedUid();
  const itemsPath = buildUserScopedItemPath(uid, listId);

  try {
    const snapshot = await getDocs(
      query(
        collection(db, itemsPath),
        where('ownerId', '==', uid),
        limit(MAX_ITEMS_QUERY)
      )
    );

    const completedRefs = snapshot.docs
      .filter((docSnap) => docSnap.data().completed === true)
      .map((docSnap) => docSnap.ref);

    if (completedRefs.length === 0) {
      return 0;
    }

    const chunks = chunkArray(completedRefs, DELETE_BATCH_CHUNK);
    for (const refChunk of chunks) {
      const batch = writeBatch(db);
      for (const ref of refChunk) {
        batch.delete(ref);
      }
      await batch.commit();
    }

    return completedRefs.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, itemsPath);
  }
}

export async function syncListOpenCount(
  listId: string,
  openCount: number
): Promise<void> {
  const uid = requireAuthenticatedUid();
  const safeCount = Math.max(0, Math.min(10000, Math.trunc(openCount)));
  const listPath = buildUserScopedListPath(uid, listId);

  try {
    await updateDoc(doc(db, listPath), {
      openCount: safeCount,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, listPath);
  }
}
