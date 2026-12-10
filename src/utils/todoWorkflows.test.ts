import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DUE_DATE_LENGTH,
  DUE_DATE_PATTERN,
  ID_MAX_LENGTH,
  ID_PATTERN,
  ITEM_TEXT_MAX_LENGTH,
  LIST_DESCRIPTION_MAX_LENGTH,
  LIST_NAME_MAX_LENGTH,
  isValidFirestoreId,
  mapFirebaseAuthError,
  validateAuthForm,
  validateDueDate,
  validateItemText,
  validateListDescription,
  validateListName,
} from './validation';
import {
  buildUserScopedItemPath,
  buildUserScopedListPath,
  chunkArray,
  filterAndPartitionItems,
  formatDueDateLabel,
  getDueDateStatus,
  partitionAndSortItems,
  reorderArray,
  sortLists,
} from './todoSorting';
import type { TodoItem, TodoList } from '../types/todo';

test('validation constants stay synchronized with firebase-blueprint.json', () => {
  const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

  assert.equal(
    LIST_NAME_MAX_LENGTH,
    blueprint.entities.TodoList.properties.name.maxLength
  );
  assert.equal(
    LIST_DESCRIPTION_MAX_LENGTH,
    blueprint.entities.TodoList.properties.description.maxLength
  );
  assert.equal(
    ITEM_TEXT_MAX_LENGTH,
    blueprint.entities.TodoItem.properties.text.maxLength
  );
  assert.equal(
    DUE_DATE_LENGTH,
    blueprint.entities.TodoItem.properties.dueDate.maxLength
  );
  assert.equal(
    DUE_DATE_PATTERN.source,
    blueprint.entities.TodoItem.properties.dueDate.pattern
  );
  assert.equal(
    ID_MAX_LENGTH,
    blueprint.entities.TodoList.properties.ownerId.maxLength
  );
  assert.equal(
    ID_PATTERN.source.replace('\\-', '-'),
    blueprint.entities.TodoList.properties.ownerId.pattern.replace('\\-', '-')
  );
});

test('validateAuthForm rejects empty fields, malformed emails, and supports reset mode', () => {
  const emptyLogin = validateAuthForm('', '', 'login');
  assert.ok(emptyLogin.email);
  assert.ok(emptyLogin.password);

  const badEmail = validateAuthForm('not-an-email', 'secret123', 'login');
  assert.ok(badEmail.email);
  assert.equal(badEmail.password, null);

  const shortSignup = validateAuthForm('user@example.com', '12345', 'signup');
  assert.equal(shortSignup.email, null);
  assert.ok(shortSignup.password);

  const validSignup = validateAuthForm('user@example.com', '123456', 'signup');
  assert.equal(validSignup.email, null);
  assert.equal(validSignup.password, null);

  const validReset = validateAuthForm('user@example.com', '', 'reset');
  assert.equal(validReset.email, null);
  assert.equal(validReset.password, null);

  const emptyReset = validateAuthForm('  ', '', 'reset');
  assert.ok(emptyReset.email);
});

test('validateListName and validateItemText trim whitespace and enforce length bounds', () => {
  assert.equal(validateListName('   ').valid, false);
  assert.equal(validateListName('a'.repeat(LIST_NAME_MAX_LENGTH + 1)).valid, false);

  const okList = validateListName('  Groceries  ');
  assert.equal(okList.valid, true);
  assert.equal(okList.value, 'Groceries');

  assert.equal(validateItemText('  \n ').valid, false);
  assert.equal(validateItemText('x'.repeat(ITEM_TEXT_MAX_LENGTH + 1)).valid, false);

  const okItem = validateItemText('  Buy milk  ');
  assert.equal(okItem.valid, true);
  assert.equal(okItem.value, 'Buy milk');
});

test('validateListDescription is optional, trims whitespace, and enforces its length limit', () => {
  assert.deepEqual(validateListDescription(null), {
    valid: true,
    value: null,
    error: null,
  });
  assert.deepEqual(validateListDescription('   '), {
    valid: true,
    value: null,
    error: null,
  });
  assert.deepEqual(validateListDescription('  Study plan  '), {
    valid: true,
    value: 'Study plan',
    error: null,
  });
  assert.equal(validateListDescription('x'.repeat(LIST_DESCRIPTION_MAX_LENGTH)).valid, true);
  assert.equal(validateListDescription('x'.repeat(LIST_DESCRIPTION_MAX_LENGTH + 1)).valid, false);
});

test('validateDueDate accepts null/valid calendar dates and rejects invalid dates', () => {
  assert.deepEqual(validateDueDate(null), { valid: true, value: null, error: null });
  assert.deepEqual(validateDueDate(''), { valid: true, value: null, error: null });
  assert.deepEqual(validateDueDate('2024-02-29'), {
    valid: true,
    value: '2024-02-29',
    error: null,
  });

  assert.equal(validateDueDate('2026-02-29').valid, false);
  assert.equal(validateDueDate('2026-13-01').valid, false);
  assert.equal(validateDueDate('12/09/2026').valid, false);
});

test('isValidFirestoreId and user-scoped path builders block traversal and invalid IDs', () => {
  assert.equal(isValidFirestoreId('user_123-abc'), true);
  assert.equal(isValidFirestoreId('../otherUser'), false);
  assert.equal(isValidFirestoreId('user/sub'), false);
  assert.equal(isValidFirestoreId(''), false);

  assert.equal(buildUserScopedListPath('uid_1'), 'users/uid_1/lists');
  assert.equal(
    buildUserScopedListPath('uid_1', 'list_9'),
    'users/uid_1/lists/list_9'
  );
  assert.equal(
    buildUserScopedItemPath('uid_1', 'list_9', 'item_4'),
    'users/uid_1/lists/list_9/items/item_4'
  );

  assert.throws(() => buildUserScopedListPath('../evil', 'list_1'));
  assert.throws(() => buildUserScopedItemPath('uid_1', 'list/bad', 'item_1'));
});

test('sortLists, partitionAndSortItems, and filterAndPartitionItems order and filter accurately', () => {
  const lists: TodoList[] = [
    {
      id: 'b',
      ownerId: 'u1',
      name: 'Work',
      openCount: 2,
      createdAtMs: 200,
      updatedAtMs: 200,
    },
    {
      id: 'a',
      ownerId: 'u1',
      name: 'Personal',
      openCount: 1,
      createdAtMs: 100,
      updatedAtMs: 100,
    },
  ];
  assert.deepEqual(
    sortLists(lists).map((l) => l.id),
    ['a', 'b']
  );

  const items: TodoItem[] = [
    {
      id: 'i2',
      ownerId: 'u1',
      listId: 'a',
      text: 'Done task',
      completed: true,
      dueDate: '2026-12-01',
      order: 2,
      category: 'General',
      createdAtMs: 100,
      updatedAtMs: 300,
    },
    {
      id: 'i1',
      ownerId: 'u1',
      listId: 'a',
      text: 'Open task 1',
      completed: false,
      dueDate: '2026-12-08',
      order: 0,
      category: 'Work',
      createdAtMs: 50,
      updatedAtMs: 50,
    },
    {
      id: 'i3',
      ownerId: 'u1',
      listId: 'a',
      text: 'Open task 2',
      completed: false,
      dueDate: null,
      order: 1,
      category: 'Personal',
      createdAtMs: 150,
      updatedAtMs: 150,
    },
  ];

  const partitioned = partitionAndSortItems(items);
  assert.equal(partitioned.openCount, 2);
  assert.deepEqual(
    partitioned.openItems.map((i) => i.id),
    ['i1', 'i3']
  );
  assert.deepEqual(
    partitioned.completedItems.map((i) => i.id),
    ['i2']
  );

  // If order is customized, order takes priority for open items
  const reorderedItems = [
    { ...items[1], order: 5 },
    { ...items[2], order: 1 },
  ];
  const sortedReordered = partitionAndSortItems(reorderedItems);
  assert.deepEqual(
    sortedReordered.openItems.map((i) => i.id),
    ['i3', 'i1']
  );

  const openOnly = filterAndPartitionItems(items, 'open');
  assert.equal(openOnly.visibleOpenItems.length, 2);
  assert.equal(openOnly.visibleCompletedItems.length, 0);

  const doneOnly = filterAndPartitionItems(items, 'done');
  assert.equal(doneOnly.visibleOpenItems.length, 0);
  assert.equal(doneOnly.visibleCompletedItems.length, 1);

  const all = filterAndPartitionItems(items, 'all');
  assert.equal(all.visibleOpenItems.length, 2);
  assert.equal(all.visibleCompletedItems.length, 1);
  assert.equal(all.totalCount, 3);
});

test('reorderArray shifts items cleanly with boundary safety', () => {
  const original = ['A', 'B', 'C', 'D'];
  assert.deepEqual(reorderArray(original, 0, 2), ['B', 'C', 'A', 'D']);
  assert.deepEqual(reorderArray(original, 3, 0), ['D', 'A', 'B', 'C']);
  assert.deepEqual(reorderArray(original, 1, 1), ['A', 'B', 'C', 'D']);
  assert.deepEqual(reorderArray(original, -1, 2), ['A', 'B', 'C', 'D']);
  assert.deepEqual(reorderArray(original, 0, 99), ['A', 'B', 'C', 'D']);

  // Move item down sequentially
  const step1 = reorderArray(original, 0, 1);
  assert.deepEqual(step1, ['B', 'A', 'C', 'D']);
  const step2 = reorderArray(step1, 1, 2);
  assert.deepEqual(step2, ['B', 'C', 'A', 'D']);

  // Construct batch update mapping for Firestore
  const orderUpdates = step2.map((id, index) => ({ id, order: index }));
  assert.deepEqual(orderUpdates, [
    { id: 'B', order: 0 },
    { id: 'C', order: 1 },
    { id: 'A', order: 2 },
    { id: 'D', order: 3 },
  ]);
});

test('getDueDateStatus and formatDueDateLabel resolve overdue, today, and upcoming dynamically', () => {
  const today = '2026-12-09';
  assert.equal(getDueDateStatus('2026-12-08', false, today), 'overdue');
  assert.equal(getDueDateStatus('2026-12-08', true, today), 'upcoming');
  assert.equal(getDueDateStatus('2026-12-09', false, today), 'today');
  assert.equal(getDueDateStatus('2026-12-10', false, today), 'upcoming');
  assert.equal(getDueDateStatus(null, false, today), 'none');

  assert.equal(formatDueDateLabel('2026-12-09', today), 'Today');
  assert.equal(formatDueDateLabel('2026-12-10', today), 'Tomorrow');
  assert.equal(formatDueDateLabel('2026-12-08', today), 'Yesterday');
  assert.equal(formatDueDateLabel('2026-12-15', today), 'Dec 15');
  assert.equal(formatDueDateLabel('2027-01-05', today), 'Jan 5, 2027');
});

test('chunkArray splits large batch deletes into Firestore-safe chunks', () => {
  const ids = Array.from({ length: 950 }, (_, idx) => `item_${idx}`);
  const chunks = chunkArray(ids, 400);
  assert.deepEqual(
    chunks.map((c) => c.length),
    [400, 400, 150]
  );
  assert.equal(chunks.flat().length, 950);
  assert.throws(() => chunkArray(ids, 0));
});

test('mapFirebaseAuthError returns clear actionable messages across auth and reset codes', () => {
  const wrong = mapFirebaseAuthError({ code: 'auth/invalid-credential' });
  assert.match(wrong, /Invalid email or password/i);

  const duplicate = mapFirebaseAuthError({ code: 'auth/email-already-in-use' });
  assert.match(duplicate, /already exists/i);

  const closedPopup = mapFirebaseAuthError({ code: 'auth/popup-closed-by-user' });
  assert.match(closedPopup, /closed/i);

  const missingEmail = mapFirebaseAuthError({ code: 'auth/missing-email' });
  assert.match(missingEmail, /valid email/i);
});
