# Firestore Security Specification

## 1. Data Invariants
1. **Strict User Ownership**: Every `TodoList` under `/users/{userId}/lists/{listId}` and every `TodoItem` under `/users/{userId}/lists/{listId}/items/{itemId}` belongs strictly to the authenticated Firebase user whose `request.auth.uid == userId` and `data.ownerId == request.auth.uid`.
2. **No Cross-User Access**: Signed-out visitors (`request.auth == null`) and other authenticated users (`request.auth.uid != userId`) can never `get`, `list`, `create`, `update`, or `delete` another user's lists or items.
3. **Referential & Structural Integrity**:
   - A `TodoItem` can only be created if its parent `TodoList` exists and belongs to `request.auth.uid`.
   - `ownerId`, `listId`, and `createdAt` are immutable after creation.
   - `createdAt` (on create) and `updatedAt` (on create and update) must strictly equal server `request.time`.
   - `name` (1–100 non-whitespace chars), `text` (1–500 non-whitespace chars), `openCount` (integer 0–10000), optional `dueDate` (`null` or `YYYY-MM-DD`), optional `order` (integer 0–100000), and document IDs (`^[a-zA-Z0-9_-]+$`, 1–128 chars) are strictly bounded.
4. **No Shadow Fields**: Strict `keys().hasAll(...)` and `keys().hasOnly(...)` on all writes, plus `affectedKeys().hasOnly(...)` on every update action.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated List Read**: `auth = null`, `GET /users/userA/lists/list1` -> `PERMISSION_DENIED`.
2. **Cross-User List Read**: `auth.uid = "userB"`, `GET /users/userA/lists/list1` -> `PERMISSION_DENIED`.
3. **Unscoped Collection Scrape**: `auth.uid = "userB"`, `LIST /users/userA/lists` (or missing `ownerId == request.auth.uid` constraint) -> `PERMISSION_DENIED`.
4. **Owner Spoofing on List Create**: `auth.uid = "userB"`, `CREATE /users/userB/lists/list1` with `{ ownerId: "userA", ... }` -> `PERMISSION_DENIED`.
5. **Shadow Field Injection on List Create**: `auth.uid = "userA"`, `CREATE /users/userA/lists/list1` with extra `{ isAdmin: true }` -> `PERMISSION_DENIED`.
6. **Client Timestamp Forgery**: `auth.uid = "userA"`, `CREATE /users/userA/lists/list1` with `createdAt` set in the past/future instead of `request.time` -> `PERMISSION_DENIED`.
7. **ID Poisoning**: `auth.uid = "userA"`, `CREATE /users/userA/lists/<1500-char string>` -> `PERMISSION_DENIED`.
8. **Payload Bloat (Denial of Wallet)**: `auth.uid = "userA"`, `CREATE /users/userA/lists/list1/items/item1` with 2,000-character `text` -> `PERMISSION_DENIED`.
9. **Immutable Owner Mutation on Update**: `auth.uid = "userA"`, `UPDATE /users/userA/lists/list1` changing `ownerId` to `"userB"` -> `PERMISSION_DENIED`.
10. **Immutable ListId Mutation on Item Update**: `auth.uid = "userA"`, `UPDATE /users/userA/lists/list1/items/item1` changing `listId` to `"list2"` -> `PERMISSION_DENIED`.
11. **Orphaned Item Creation**: `auth.uid = "userA"`, `CREATE /users/userA/lists/nonexistent/items/item1` -> `PERMISSION_DENIED`.
12. **Type Poisoning on Update**: `auth.uid = "userA"`, `UPDATE /users/userA/lists/list1/items/item1` setting `completed: "yes"` (string instead of boolean) or `openCount: -1` -> `PERMISSION_DENIED`.
