# VAANIKHATA AI Security Specification

## 1. Data Invariants
1. **Strict Account Isolation**: Every user profile, business, customer, transaction, custom table, and table row resides under `/users/{userId}` and is accessible only when `request.auth != null && request.auth.uid == userId`.
2. **Strict Business Isolation**: Every customer, transaction, and custom table must exist under `/users/{userId}/businesses/{businessId}` and carry matching `ownerId == userId` and `businessId == businessId`, with parent existence verified via `exists()`.
3. **Immutable Ownership & Timestamps**: `ownerId`, `uid`, `businessId`, `tableId`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must equal `request.time`.
4. **No Enumeration**: `list` is strictly denied on `/users` and `/usernameLookup`. `list` on business subcollections is only permitted when `request.auth.uid == userId`.
5. **Strict Key & Size Validation**: Every write uses `hasAll` / `hasOnly` on create, `affectedKeys().hasOnly(...)` on update, string `.size()` limits, bounded array sizes (`<= 20` / `<= 30`), and `isValidId()` regex checks.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-User Read**: Authenticated User B attempts `get` on `/users/userA/businesses/biz1`. -> `PERMISSION_DENIED`.
2. **Cross-User List**: Authenticated User B attempts `list` on `/users/userA/businesses/biz1/customers`. -> `PERMISSION_DENIED`.
3. **Username Table Scrape**: Any user attempts `list` on `/usernameLookup`. -> `PERMISSION_DENIED`.
4. **Identity Spoofing on Create**: User A attempts to create a business under `/users/userA/businesses/biz1` with `ownerId: "userB"`. -> `PERMISSION_DENIED`.
5. **Shadow Field Injection**: User A attempts to create a customer with an extra ghost field `isAdmin: true`. -> `PERMISSION_DENIED`.
6. **Immutable Field Mutation**: User A attempts to update `createdAt` or `ownerId` on an existing transaction. -> `PERMISSION_DENIED`.
7. **Fake Timestamp Injection**: User A attempts to create a transaction with a backdated `createdAt` != `request.time`. -> `PERMISSION_DENIED`.
8. **Orphaned Sub-resource Write**: User A attempts to create a customer under a nonexistent `businessId`. -> `PERMISSION_DENIED`.
9. **ID Poisoning**: User A attempts to create a business with document ID containing invalid characters or length > 128 (`"../../evil"`). -> `PERMISSION_DENIED`.
10. **Negative Transaction Amount**: User A attempts to write a transaction with `amount: -500`. -> `PERMISSION_DENIED`.
11. **Invalid Transaction Type**: User A attempts to write a transaction with `type: "hacked"`. -> `PERMISSION_DENIED`.
12. **Unbounded Array / Type Poisoning**: User A attempts to write `customerColumns` with 50 items or non-list type. -> `PERMISSION_DENIED`.
