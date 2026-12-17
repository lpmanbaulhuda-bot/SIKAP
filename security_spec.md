# Security Specification — SIKAP Firestore Rules

## 1. Data Invariants
1. **Default Deny**: No path is readable or writable unless explicitly permitted by a matching rule.
2. **Email Verification**: Every authenticated write and role check requires `request.auth.token.email_verified == true`.
3. **PII Isolation**: User emails, phone numbers, and home addresses are isolated under `/users/{uid}/private/{docId}` and readable/writable only by the owner or verified foundation administrator.
4. **Master Gate & Role Scoping**: All `/foundations/{foundationId}/...` subcollections verify active membership at `/foundations/{foundationId}/members/{request.auth.uid}`. Unit-scoped roles (`kepala_unit`, `bendahara_unit`) only read/write documents matching their assigned `unitId`. Class-scoped roles (`wali_kelas`) only list/get documents matching their assigned `classId`. Parents (`orang_tua`) only list/get students, invoices, payments, discount applications, and savings matching `request.auth.uid in resource.data.guardianUids`.
5. **Immutable Financial Ledger**: Posted payments and savings transactions cannot be deleted; status transitions follow strict state machines (`pending -> posted/rejected`, `posted -> reversed`).
6. **Three-Level Discount Approval Integrity**: Discount applications cannot jump directly from `pending_unit_treasurer` to `approved`; they must advance sequentially through `pending_unit_head` -> `pending_foundation_treasurer` -> `approved`.
7. **Temporal Integrity**: `createdAt == request.time` on create; `updatedAt == request.time` on update; `createdAt` and `foundationId` are immutable.

## 2. "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Shadow Update on User Role**: Authenticated parent tries updating `/users/{uid}` or `/foundations/{fId}/members/{uid}` to set `role: "administrator"`.
2. **Email Spoofing**: Unverified account (`email_verified: false`) with email matching `lp.manbaulhuda@gmail.com` attempts write to `/foundations/{fId}/units/kb`.
3. **PII Scraping**: Authenticated teacher (`wali_kelas`) attempts `get` on `/users/{otherUid}/private/contact`.
4. **Blanket List Scraping**: Parent attempts `list` on `/foundations/{fId}/students` without `where('guardianUids', 'array-contains', uid)` scoping.
5. **Cross-Unit Read/Write**: `bendahara_unit` assigned to `unit-kb` attempts to create/read a `savingsTransactions` doc for `unit-mi`.
6. **Cross-Class Read**: `wali_kelas` assigned to `class-4a` attempts `get` on an invoice for `class-5a`.
7. **Discount Stage Skipping**: `bendahara_unit` tries to update `discountApplications/{id}` directly from `pending_unit_treasurer` to `approved` (skipping Kepala Unit & Bendahara Yayasan).
8. **Deleting Posted Payment**: `administrator` or `bendahara_yayasan` attempts `delete` on `/foundations/{fId}/payments/{id}` where `verificationStatus == 'posted'`.
9. **Resource Poisoning via Oversized ID**: Client attempts `create` at `/foundations/{fId}/invoices/<200-char-junk-id>` (rejected by `isValidId`).
10. **Ghost Field Injection**: Client submits valid `Student` fields plus extra shadow field `isExemptFromBilling: true` (rejected by `keys().hasOnly`).
11. **Timestamp Forgery**: Client creates an `Invoice` with `createdAt` set to a past client timestamp instead of `request.time`.
12. **Type Poisoning on Monetary Amount**: Client updates `Payment.amount` to a float or string (`"150000"`) instead of an integer (`int`).
