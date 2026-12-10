import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const rulesSource = fs.readFileSync(rulesPath, 'utf8');

test('Firestore rules retain a global default-deny safety net', () => {
  assert.match(rulesSource, /rules_version\s*=\s*'2'/);
  assert.match(
    rulesSource,
    /match\s+\/\{document=\*\*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;\s*\}/
  );
});

test('list and item access remains scoped to the authenticated owner', () => {
  assert.match(
    rulesSource,
    /function\s+isOwner\(userId\)\s*\{\s*return\s+isSignedIn\(\)\s*&&\s*request\.auth\.uid\s*==\s*userId;\s*\}/
  );
  assert.match(rulesSource, /match\s+\/users\/\{userId\}\/lists\/\{listId\}/);
  assert.match(rulesSource, /match\s+\/items\/\{itemId\}/);
  assert.match(rulesSource, /existing\(\)\.ownerId\s*==\s*request\.auth\.uid/);
  assert.match(rulesSource, /data\.ownerId\s*==\s*request\.auth\.uid/);
  assert.doesNotMatch(rulesSource, /allow\s+read:\s*if\s+isSignedIn\(\)/);
});

test('list descriptions are optional and only editable list fields are allowed', () => {
  assert.ok(
    rulesSource.includes(
      "data.keys().hasOnly(['ownerId', 'name', 'description', 'openCount', 'createdAt', 'updatedAt'])"
    )
  );
  assert.ok(rulesSource.includes('data.description.size() <= 500'));
  assert.ok(
    rulesSource.includes(
      "affectedKeys().hasOnly(['name', 'description', 'updatedAt'])"
    )
  );
});

test('item updates allow combinations of editable fields only', () => {
  assert.match(
    rulesSource,
    /affectedKeys\(\)\.hasOnly\(\['text',\s*'dueDate',\s*'category',\s*'updatedAt'\]\)/
  );
  assert.match(
    rulesSource,
    /affectedKeys\(\)\.hasAny\(\['text',\s*'dueDate',\s*'category'\]\)/
  );
  assert.match(
    rulesSource,
    /affectedKeys\(\)\.hasOnly\(\['completed',\s*'updatedAt'\]\)/
  );
  assert.match(
    rulesSource,
    /affectedKeys\(\)\.hasOnly\(\['order',\s*'updatedAt'\]\)/
  );
  assert.match(rulesSource, /incoming\(\)\.ownerId\s*==\s*existing\(\)\.ownerId/);
  assert.match(rulesSource, /incoming\(\)\.listId\s*==\s*existing\(\)\.listId/);
  assert.match(rulesSource, /incoming\(\)\.createdAt\s*==\s*existing\(\)\.createdAt/);
});

test('schemas restrict document fields, validate IDs and due dates, and check parent ownership', () => {
  assert.match(rulesSource, /function\s+isValidId\(id\)/);
  assert.match(rulesSource, /function\s+isValidDueDate\(val\)/);
  assert.match(
    rulesSource,
    /data\.keys\(\)\.hasOnly\(\['ownerId',\s*'name',\s*'description',\s*'openCount',\s*'createdAt',\s*'updatedAt'\]\)/
  );
  assert.match(
    rulesSource,
    /data\.keys\(\)\.hasOnly\(\['ownerId',\s*'listId',\s*'text',\s*'completed',\s*'dueDate',\s*'order',\s*'category',\s*'createdAt',\s*'updatedAt'\]\)/
  );
  assert.match(rulesSource, /parentListExists\(userId,\s*listId\)/);
  assert.match(rulesSource, /parentListOwnerMatches\(userId,\s*listId\)/);
});
