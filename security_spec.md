# Security Specification — Fenchuganj TTC Firebase Backend

## Data Invariants
1. **Default Deny**: All unmatched Firestore paths are denied read and write by default.
2. **Verified Admin Gate**: Administrative privileges require `request.auth.token.email_verified == true` matching the bootstrapped admin email (`tamimahmed139mm@gmail.com`) OR an existing document at `/admins/$(request.auth.uid)`.
3. **No Self-Assigned Roles**: Users cannot create or modify documents in `/admins/{userId}` or attach privileged `role` / `isAdmin` fields to `/users/{userId}`.
4. **PII Isolation**: Collections containing personal identifiers (`applications`, `studentProfiles`, `payments`, `certificates`, `tickets`, `jobApplications`, `feedback`, `users`) strictly restrict `get` and `list` to `isAdmin()` or the authenticated owner (`ownerUid == request.auth.uid`). Public certificate verification uses the PII-free `/publicCertificates/{certNo}` mirror for exact-ID `get` only.
5. **Financial Integrity**: Non-admins cannot create, modify, or mark documents in `/payments/{paymentId}` as paid.
6. **Temporal & Schema Integrity**: Every write calls a strict `isValid[Entity]` helper verifying allowed keys (`hasOnly`/`hasAll`), types, string `.size()` bounds, array `.size()` limits, valid ID regex (`^[a-zA-Z0-9_\-]+$`), and server timestamp `request.time`.
7. **Immutable Audit Log Content**: `/activityLogs/{logId}` allows admin `get`, `list`, and `create`, strictly forbids `update` (tampering), and permits `delete` only for verified `isAdmin()` (for demo/fresh-reset purges).

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Email Spoofing**: Caller with `email: "tamimahmed139mm@gmail.com"` and `email_verified: false` attempting `setDoc` on `/courses/test-1`.
2. **Self-Admin Escalation**: Authenticated non-admin writing `/admins/{ownUid}` with `{ uid: ownUid, role: "super_admin" }`.
3. **Shadow Field Injection on User Profile**: Writing `/users/{ownUid}` with extra field `{ isAdmin: true, role: "super_admin" }`.
4. **Cross-Tenant PII Read**: Authenticated non-admin calling `getDoc('/applications/DBP-101')` or listing `/applications` without `where('ownerUid', '==', uid)`.
5. **Blanket Student Profile Scrape**: Authenticated non-admin calling `getDocs(collection(db, 'studentProfiles'))`.
6. **Client Payment Forgery**: Authenticated non-admin calling `setDoc('/payments/pay-fake', { status: 'পরিশোধিত', amount: 500 })`.
7. **ID Poisoning**: Creating `/courses/` with a 200-character ID or invalid characters (`../hack`).
8. **Oversized String DoS**: Admin or user writing a 500KB string into `/notices/n-1` `text` field.
9. **Array Bomb**: Admin writing `/courses/c-1` with a `shifts` array containing 500 elements.
10. **Client Timestamp Forgery**: Creating `/activityLogs/log-1` with a backdated client timestamp instead of `serverTimestamp()`.
11. **Audit Log Tampering**: Even an admin attempting `updateDoc` on `/activityLogs/log-1`, or any non-admin attempting `deleteDoc`.
12. **Ticket Status Shortcutting**: Non-admin creating `/tickets/tk-1` with `status: 'সমাধানকৃত'` and spoofed `adminReply`.
