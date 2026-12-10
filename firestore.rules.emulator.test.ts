import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import fs from 'node:fs';
import path from 'node:path';

const projectId = 'demo-clearlist-rules';
const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
const listPath = 'users/alice/lists/list_1';
const itemPath = listPath + '/items/item_1';
const originalTimestamp = Timestamp.fromDate(new Date('2026-01-01T00:00:00.000Z'));

let testEnv: RulesTestEnvironment;

function env(): RulesTestEnvironment {
  if (!testEnv) {
    throw new Error('Firestore Rules test environment has not been initialized.');
  }
  return testEnv;
}

async function seedListAndItem(): Promise<void> {
  await env().withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, listPath), {
      ownerId: 'alice',
      name: 'Personal',
      openCount: 1,
      createdAt: originalTimestamp,
      updatedAt: originalTimestamp,
    });
    await setDoc(doc(db, itemPath), {
      ownerId: 'alice',
      listId: 'list_1',
      text: 'Prepare review',
      completed: false,
      dueDate: '2026-12-15',
      order: 0,
      category: 'General',
      createdAt: originalTimestamp,
      updatedAt: originalTimestamp,
    });
  });
}

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: {
      rules,
      host: '127.0.0.1',
      port: 8080,
    },
  });
});

beforeEach(async () => {
  await env().clearFirestore();
});

after(async () => {
  await testEnv?.cleanup();
});

test('signed-out users cannot read lists or nested tasks', async () => {
  await seedListAndItem();
  const db = env().unauthenticatedContext().firestore();

  await assertFails(getDoc(doc(db, listPath)));
  await assertFails(
    getDocs(query(collection(db, 'users/alice/lists'), where('ownerId', '==', 'alice')))
  );
  await assertFails(getDoc(doc(db, itemPath)));
  await assertFails(
    getDocs(query(collection(db, listPath + '/items'), where('ownerId', '==', 'alice')))
  );
});

test('owners can read their own data, while other users cannot read or query it', async () => {
  await seedListAndItem();

  const aliceDb = env().authenticatedContext('alice').firestore();
  await assertSucceeds(getDoc(doc(aliceDb, listPath)));
  await assertSucceeds(
    getDocs(query(collection(aliceDb, 'users/alice/lists'), where('ownerId', '==', 'alice')))
  );
  await assertSucceeds(getDoc(doc(aliceDb, itemPath)));
  await assertSucceeds(
    getDocs(query(collection(aliceDb, listPath + '/items'), where('ownerId', '==', 'alice')))
  );

  const bobDb = env().authenticatedContext('bob').firestore();
  await assertFails(getDoc(doc(bobDb, listPath)));
  await assertFails(
    getDocs(query(collection(bobDb, 'users/alice/lists'), where('ownerId', '==', 'alice')))
  );
  await assertFails(getDoc(doc(bobDb, itemPath)));
  await assertFails(
    getDocs(query(collection(bobDb, listPath + '/items'), where('ownerId', '==', 'alice')))
  );
  await assertFails(
    updateDoc(doc(bobDb, itemPath), {
      text: 'Attempted cross-user edit',
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(deleteDoc(doc(bobDb, itemPath)));
});

test('owners can create lists and tasks and edit text, due date, and category together', async () => {
  const db = env().authenticatedContext('alice').firestore();
  const newListPath = 'users/alice/lists/new_list';
  const newItemPath = newListPath + '/items/new_item';

  await assertSucceeds(
    setDoc(doc(db, newListPath), {
      ownerId: 'alice',
      name: 'Study',
      openCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  await assertSucceeds(
    setDoc(doc(db, newItemPath), {
      ownerId: 'alice',
      listId: 'new_list',
      text: 'Read chapter one',
      completed: false,
      dueDate: '2026-12-15',
      order: 0,
      category: 'General',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  await assertSucceeds(
    updateDoc(doc(db, newItemPath), {
      text: 'Read and summarize chapter one',
      dueDate: '2026-12-20',
      category: 'Work',
      updatedAt: serverTimestamp(),
    })
  );

  const updated = await getDoc(doc(db, newItemPath));
  assert.equal(updated.data()?.text, 'Read and summarize chapter one');
  assert.equal(updated.data()?.dueDate, '2026-12-20');
  assert.equal(updated.data()?.category, 'Work');

  await assertSucceeds(
    updateDoc(doc(db, newItemPath), {
      completed: true,
      updatedAt: serverTimestamp(),
    })
  );
  await assertSucceeds(
    updateDoc(doc(db, newItemPath), {
      order: 1,
      updatedAt: serverTimestamp(),
    })
  );
  await assertSucceeds(deleteDoc(doc(db, newItemPath)));
  await assertSucceeds(deleteDoc(doc(db, newListPath)));
});

test('list descriptions are optional, editable, bounded, and owner-scoped', async () => {
  const aliceDb = env().authenticatedContext('alice').firestore();
  const descriptionListPath = 'users/alice/lists/description_list';
  const listRef = doc(aliceDb, descriptionListPath);

  await assertSucceeds(
    setDoc(listRef, {
      ownerId: 'alice',
      name: 'Study plan',
      description: 'A list for organizing study sessions and coursework.',
      openCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  await assertSucceeds(
    updateDoc(listRef, {
      description: 'A revised description for the study plan.',
      updatedAt: serverTimestamp(),
    })
  );
  assert.equal(
    (await getDoc(listRef)).data()?.description,
    'A revised description for the study plan.'
  );

  await assertSucceeds(
    updateDoc(listRef, {
      name: 'Updated study plan',
      description: null,
      updatedAt: serverTimestamp(),
    })
  );
  assert.equal((await getDoc(listRef)).data()?.description, null);

  await assertFails(
    updateDoc(listRef, {
      description: 'x'.repeat(501),
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    updateDoc(listRef, {
      description: 42,
      updatedAt: serverTimestamp(),
    })
  );

  const bobDb = env().authenticatedContext('bob').firestore();
  await assertFails(
    updateDoc(doc(bobDb, descriptionListPath), {
      description: 'Attempted cross-user description edit',
      updatedAt: serverTimestamp(),
    })
  );
});

test('owners cannot modify protected task fields or add unexpected fields', async () => {
  await seedListAndItem();
  const db = env().authenticatedContext('alice').firestore();
  const itemRef = doc(db, itemPath);

  await assertFails(
    updateDoc(itemRef, {
      ownerId: 'bob',
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    updateDoc(itemRef, {
      listId: 'another_list',
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    updateDoc(itemRef, {
      createdAt: Timestamp.fromDate(new Date('2026-01-02T00:00:00.000Z')),
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    updateDoc(itemRef, {
      administrator: true,
      updatedAt: serverTimestamp(),
    })
  );
});

test('a user cannot create a task under another user’s list path', async () => {
  const bobDb = env().authenticatedContext('bob').firestore();
  await assertFails(
    setDoc(doc(bobDb, 'users/alice/lists/list_1/items/foreign_item'), {
      ownerId: 'bob',
      listId: 'list_1',
      text: 'Cross-user task',
      completed: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
});
