# Security Specification — FitSpin Shared 4-Digit PIN Sync

## 1. Data Invariants
1. **No Enumeration of PIN Spaces**: `allow list` on `/sharedSpaces` and `/sharedSpaces/{shareKey}/private` is always `false`. Clients can only read a single document at `/sharedSpaces/{shareKey}` when they know the exact 64-character SHA-256 `shareKey` derived from the 4-digit Share PIN.
2. **Owner-Only Mutations**: Only an email-verified authenticated Firebase user whose `request.auth.uid` matches `ownerUid` (immutable after creation) can create, update, or delete a `SharedSpace` or its private `ownerLock`.
3. **Private Secret Isolation**: The `editPinHash` for Owner Edit PIN verification lives exclusively in `/sharedSpaces/{shareKey}/private/ownerLock`, protected by a Master Gate lookup against the parent `SharedSpace.ownerUid` so read-only viewers never receive any PIN hash.
4. **Strict Payload & Temporal Validation**: Every write passes `isValidSharedSpace` or `isValidOwnerLock`, enforcing exact key allowlists (`hasAll`/`hasOnly`), bounded list sizes, string length bounds, and server timestamps (`request.time`).

## 2. Adversarial Payloads Blocked (`PERMISSION_DENIED`)
1. Listing `/sharedSpaces` without a specific `shareKey` (`allow list: if false`).
2. Writing a `SharedSpace` when unauthenticated (`request.auth == null`).
3. Writing a `SharedSpace` with `email_verified == false`.
4. Creating a `SharedSpace` with `ownerUid` spoofed to another user's UID.
5. Updating another owner's `SharedSpace` (`existing().ownerUid != request.auth.uid`).
6. Injecting a ghost field (e.g., `isAdmin: true`) into `/sharedSpaces/{shareKey}` or `journey`.
7. Poisoning `{shareKey}` with an invalid ID (e.g., short string or 1.5KB junk string).
8. Forging `createdAt` or `updatedAt` with a client timestamp instead of `request.time`.
9. Attempting to mutate immutable `ownerUid` or `createdAt` during `update`.
10. Injecting > 500 items into `stickerLogs` / `weights` / `spinHistory` or non-map elements.
11. Reading `/sharedSpaces/{shareKey}/private/ownerLock` as a non-owner viewer.
12. Storing an unhashed or malformed `editPinHash` in `ownerLock` (must match `^[a-f0-9]{64}$`).
