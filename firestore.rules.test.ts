import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const rulesSource = fs.readFileSync(rulesPath, 'utf8');

test('firestore.rules enforces global default-deny safety net', () => {
  assert.match(rulesSource, /rules_version\s*=\s*'2'/);
  assert.match(
    rulesSource,
    /match\s+\/\{document=\*\*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;\s*\}/
  );
});

test('firestore.rules restricts all list and item operations to authenticated owner UID', () => {
  assert.match(
    rulesSource,
    /function\s+isOwner\(userId\)\s*\{\s*return\s+isSignedIn\(\)\s*&&\s*request\.auth\.uid\s*==\s*userId;\s*\}/
  );
  assert.match(rulesSource, /match\s+\/users\/\{userId\}\/lists\/\{listId\}/);
  assert.match(rulesSource, /match\s+\/items\/\{itemId\}/);
  assert.match(rulesSource, /existing\(\)\.ownerId\s*==\s*request\.auth\.uid/);
  assert.match(rulesSource, /data\.ownerId\s*==\s*request\.auth\.uid/);
  assert.doesNotMatch(rulesSource, /allow\s+read:\s*if\s+isSignedIn\(\)/);
  assert.doesNotMatch(rulesSource, /allow\s+list:\s*if\s+isSignedIn\(\)/);
});

test('firestore.rules enforces schema keys, dueDate bounds, immutability, timestamps, and ID validation', () => {
  // Path variable hardening
  assert.match(rulesSource, /function\s+isValidId\(id\)/);
  assert.match(rulesSource, /function\s+isValidDueDate\(val\)/);
  assert.match(rulesSource, /isValidId\(listId\)/);
  assert.match(rulesSource, /isValidId\(itemId\)/);

  // Strict field allowlists (anti-shadow-field)
  assert.match(
    rulesSource,
    /data\.keys\(\)\.hasAll\(\['ownerId',\s*'name',\s*'openCount',\s*'createdAt',\s*'updatedAt'\]\)/
  );
  assert.match(
    rulesSource,
    /data\.keys\(\)\.hasOnly\(\['ownerId',\s*'name',\s*'openCount',\s*'createdAt',\s*'updatedAt'\]\)/
  );
  assert.match(
    rulesSource,
    /data\.keys\(\)\.hasAll\(\['ownerId',\s*'listId',\s*'text',\s*'completed',\s*'createdAt',\s*'updatedAt'\]\)/
  );
  assert.match(
    rulesSource,
    /data\.keys\(\)\.hasOnly\(\['ownerId',\s*'listId',\s*'text',\s*'completed',\s*'dueDate',\s*'order',\s*'category',\s*'createdAt',\s*'updatedAt'\]\)/
  );

  // Immutable fields & server timestamps
  assert.match(rulesSource, /incoming\(\)\.ownerId\s*==\s*existing\(\)\.ownerId/);
  assert.match(rulesSource, /incoming\(\)\.listId\s*==\s*existing\(\)\.listId/);
  assert.match(rulesSource, /incoming\(\)\.createdAt\s*==\s*existing\(\)\.createdAt/);
  assert.match(rulesSource, /incoming\(\)\.createdAt\s*==\s*request\.time/);
  assert.match(rulesSource, /incoming\(\)\.updatedAt\s*==\s*request\.time/);

  // Action-based affectedKeys update allowlists
  assert.match(
    rulesSource,
    /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['name',\s*'updatedAt'\]\)/
  );
  assert.match(
    rulesSource,
    /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['openCount',\s*'updatedAt'\]\)/
  );
  assert.match(
    rulesSource,
    /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['text',\s*'updatedAt'\]\)/
  );
  assert.match(
    rulesSource,
    /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['dueDate',\s*'updatedAt'\]\)/
  );
  assert.match(
    rulesSource,
    /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['text',\s*'dueDate',\s*'updatedAt'\]\)/
  );
  assert.match(
    rulesSource,
    /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['completed',\s*'updatedAt'\]\)/
  );
  assert.match(
    rulesSource,
    /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['order',\s*'updatedAt'\]\)/
  );
  assert.match(
    rulesSource,
    /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['category',\s*'updatedAt'\]\)/
  );
  assert.match(
    rulesSource,
    /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['text',\s*'category',\s*'updatedAt'\]\)/
  );
});

test('firestore.rules enforces parent list existence and ownership on items', () => {
  assert.match(rulesSource, /parentListExists\(userId,\s*listId\)/);
  assert.match(rulesSource, /parentListOwnerMatches\(userId,\s*listId\)/);
});
