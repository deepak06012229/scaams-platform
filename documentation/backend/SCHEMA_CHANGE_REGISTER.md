# SCAAMS 2.0 — Complete Schema Change Register & Migration Readiness Specification

> **Organization:** EditoLabs  
> **Status:** Revised Schema Approval Gate (Before modifying `prisma/schema.prisma` or generating migrations)  
> **Baseline Schema:** [schema.prisma](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/prisma/schema.prisma) (43 models, 46 enums; Prisma Client `7.8.0`)  
> **Companion Reference:** [DATABASE_DESIGN.md](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/docs/architecture/DATABASE_DESIGN.md)

---

## 1. Revised G1–G11 Change Register (Existing Schema Fixes)

### G1 — Partial Unique Indexes, FK Compatibility & Case-Insensitive Email Recovery
- **Exact problem being solved:**  
  `prisma/schema.prisma` declares unconditional `@unique` / `@@unique` constraints on mutable, revokable, or soft-deletable keys (`Institution.code`, `Institution.domain`, `User.email`, `User.phone`, `User.legacyReference`, `PlatformRoleAssignment(userId, role)`, `InstitutionMembership(institutionId, userId)`, `MembershipRole(institutionId, membershipId, role)`, `Department(institutionId, code)`, `AcademicClass(institutionId, departmentId, code)`, `Subject(institutionId, code)`, `SubjectTeacher(institutionId, subjectOfferingId, staffProfileId)`, `StudentProfile(institutionId, admissionNumber)`, `StudentProfile(institutionId, universityPrn)`, `StaffProfile(institutionId, employeeCode)`). These conflict with [DATABASE_DESIGN.md §5](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/docs/architecture/DATABASE_DESIGN.md#5-companion-postgresql-constraints-applied-in-initial-migration-sql): soft-deleted entities block identifier reuse, revoked roles/teachers cannot be historically re-granted as new rows, and `User.email` remains case-sensitive (`Alice@college.edu` vs `alice@college.edu`). Additionally, `chk_users_contact` (`email IS NOT NULL OR phone IS NOT NULL`) in `DATABASE_DESIGN.md §5` blocks DPDP anonymization scrubbing (`email = NULL, phone = NULL`).
- **Existing affected models:**  
  `Institution`, `User`, `PlatformRoleAssignment`, `InstitutionMembership`, `MembershipRole`, `Department`, `AcademicClass`, `Subject`, `SubjectTeacher`, `StudentProfile`, `StaffProfile`.
- **Proposed modification:**  
  1. Remove the unconditional `@unique` / `@@unique` declarations on those 15 soft-deletable/revokable keys in `prisma/schema.prisma` and replace them with non-unique `@@index(...)` entries (or Prisma 7.8.0 native `previewFeatures = ["partialIndexes"]` declarations for pure predicate partial unique indexes — see §6 Compatibility).
  2. Retain **all** unconditional surrogate & composite FK target keys (`@id`, `@@unique([institutionId, id])`, `@@unique([institutionId, academicYearId, id])`, etc.).
  3. Update `chk_users_contact` to `CHECK (deleted_at IS NOT NULL OR email IS NOT NULL OR phone IS NOT NULL)`.
  4. Enforce application-level normalization (`email.trim().toLowerCase()`, `domain.trim().toLowerCase()`).
- **New models:** None.
- **Relationships and foreign keys (Verified across all 1,677 lines of `schema.prisma`):**  
  Zero Prisma relations reference any of the 15 removed natural-key unique constraints:
  - `Institution` is referenced only by `[id]`.
  - `User` is referenced only by `[id]`.
  - `PlatformRoleAssignment`, `MembershipRole`, `SubjectTeacher` have no child relations.
  - `InstitutionMembership` is referenced only by `[institutionId, id]` (never `[institutionId, userId]`).
  - `Department`, `AcademicClass`, `Subject`, `StudentProfile`, `StaffProfile` are referenced only by `[institutionId, id]`.
- **Unique constraints and indexes:**  
  - Unconditional keys retained for FKs: `@@unique([institutionId, id])` on all institution-owned parents; `AuthSession.refreshTokenHash @unique`; `InstitutionInvitation.tokenHash @unique`; `AttendanceQrToken.tokenHash @unique`; `FileAsset(storageBucket, storageKey) @unique`.
  - Partial & functional unique indexes enforced in PostgreSQL:
    1. `uq_institutions_code_active`: `(code) WHERE deleted_at IS NULL`
    2. `uq_institutions_domain_active`: `(LOWER(domain)) WHERE domain IS NOT NULL AND deleted_at IS NULL`
    3. `uq_users_email_active`: `(LOWER(email)) WHERE email IS NOT NULL AND deleted_at IS NULL`
    4. `uq_users_phone_active`: `(phone) WHERE phone IS NOT NULL AND deleted_at IS NULL`
    5. `uq_users_legacy_ref`: `(legacy_reference) WHERE legacy_reference IS NOT NULL`
    6. `uq_platform_role_active`: `(user_id, role) WHERE revoked_at IS NULL`
    7. `uq_memberships_inst_user_active`: `(institution_id, user_id) WHERE deleted_at IS NULL`
    8. `uq_membership_roles_active`: `(institution_id, membership_id, role) WHERE revoked_at IS NULL`
    9. `uq_departments_code_active`: `(institution_id, code) WHERE deleted_at IS NULL`
    10. `uq_classes_code_active`: `(institution_id, department_id, code) WHERE deleted_at IS NULL`
    11. `uq_subjects_code_active`: `(institution_id, code) WHERE deleted_at IS NULL`
    12. `uq_subject_teachers_active`: `(institution_id, subject_offering_id, staff_profile_id) WHERE unassigned_at IS NULL`
    13. `uq_student_adm_active`: `(institution_id, admission_number) WHERE deleted_at IS NULL`
    14. `uq_student_prn_active`: `(institution_id, university_prn) WHERE university_prn IS NOT NULL AND deleted_at IS NULL`
    15. `uq_staff_emp_active`: `(institution_id, employee_code) WHERE deleted_at IS NULL`
- **PostgreSQL-specific constraints or triggers:**  
  - Functional `LOWER(email)` and `LOWER(domain)` unique indexes require PostgreSQL DDL in the initial migration SQL (`--create-only`).
  - Predicate-only partial indexes can use Prisma 7.8.0 `previewFeatures = ["partialIndexes"]` (`where: { deletedAt: null }`), while keeping the two functional `LOWER(...)` indexes in raw SQL protected by a mandatory `--create-only` diff check so future `prisma migrate dev` runs never emit `DROP INDEX` for them.
  - **Account recovery & email reuse behavior:** Login/forgot-password queries filter `LOWER(email) = LOWER($1) AND deleted_at IS NULL` using `findFirst`/parameterized query (since removing `@unique` removes Prisma `findUnique({ where: { email } })`). Soft-deleted accounts (`deleted_at IS NOT NULL`) cannot log in or reset password. If an admin restores a soft-deleted `User`, the service checks whether any active row has claimed `LOWER(email)` or `phone` first (`409` if claimed); if unclaimed, restoration sets `deletedAt = NULL`, `status = PENDING_VERIFICATION`, `mustChangePassword = true`, and forces fresh email verification. Under DPDP anonymization, `deleted_at` is set and `email`/`phone` are nulled cleanly (`chk_users_contact` satisfied).
- **Migration impact:** Pre-initial migration schema edit (`schema.prisma` + initial migration DDL). Zero data loss risk prior to migration 0.
- **Business justification:** Preserves complete role/employment audit history, allows soft-delete error recovery without collisions, and prevents duplicate accounts differing by email casing.

---

### G2 — Attendance QR Token Retention (`ON DELETE SET NULL (qr_token_id)`)
- **Exact problem being solved:**  
  `AttendanceRecord.qrToken` specifies `onDelete: Restrict`, which blocks `RetentionDataCategory.ATTENDANCE_QR_TOKENS` cleanup jobs from purging expired `attendance_qr_tokens` referenced by permanent student attendance rows. Conversely, standard SQL `ON DELETE SET NULL` on a composite FK `(institution_id, lecture_session_id, qr_token_id)` attempts to set ALL three columns to `NULL`, violating `NOT NULL` on `institution_id` and `lecture_session_id`.
- **Existing affected models:** `AttendanceRecord`, `AttendanceQrToken`.
- **Proposed modification:**  
  1. Add `qrTokenSequenceNo Int? @map("qr_token_sequence_no")` on `AttendanceRecord` to preserve the QR challenge sequence snapshot after token purge.
  2. Change `AttendanceRecord.qrToken` and `AttendanceScanAttempt.qrToken` relations to single-column nullable FK `fields: [qrTokenId], references: [id], onDelete: SetNull` paired with PostgreSQL `BEFORE INSERT OR UPDATE` trigger `verify_qr_token_scope()` verifying `(institution_id, lecture_session_id)` parity.
- **New models:** None.
- **Relationships and foreign keys:**  
  `AttendanceRecord.qrToken`: `(qrTokenId) -> AttendanceQrToken(id)`, `onDelete: SetNull`, `onUpdate: Cascade` (+ DB trigger enforcing `qr_token.institution_id = NEW.institution_id AND qr_token.lecture_session_id = NEW.lecture_session_id`).
- **Unique constraints and indexes:** Existing `@@unique([institutionId, lectureSessionId, studentProfileId])` and `qrTokenId` index preserved.
- **PostgreSQL-specific constraints or triggers & Prisma Compatibility Assessment (Verified on Prisma 7.8.0):**  
  - Testing composite `onDelete: SetNull` on `[institutionId, lectureSessionId, qrTokenId]` against Prisma `7.8.0` validation confirmed Prisma emits a schema warning (`onDelete` `SetNull` on composite relations with required fields) and generates multi-column `ON DELETE SET NULL` DDL that fails on `NOT NULL` columns unless manually rewritten and riskily tracked for `confdelsetcols` shadow-DB drift.
  - Switching the FK to single nullable `qrTokenId -> AttendanceQrToken(id)` with `onDelete: SetNull` passes `prisma validate` with **0 warnings and 0 drift**, guarantees PostgreSQL **only sets `qr_token_id = NULL`** while preserving `institution_id` and `lecture_session_id`, and keeps full tenant+session integrity via `verify_qr_token_scope()`.
- **Migration impact:** Additive nullable column `qr_token_sequence_no` + FK delete action update in initial migration.
- **Business justification:** Decouples high-volume ephemeral QR token retention from permanent academic attendance records while preserving tenant and lecture integrity.

---

### G3 — Enrollment Movement (`EnrollmentMovementLog`)
- **Exact problem being solved:**  
  `StudentEnrollment` restricts one row per `(institutionId, academicTermId, studentProfileId)`. Mid-term division or lab-batch transfers (`EnrollmentStatus.TRANSFERRED`) overwrite `divisionId`, `divisionBatchId`, and `rollNumber`, losing relational history of prior placements.
- **Existing affected models:** `StudentEnrollment`, `Division`, `DivisionBatch`, `AcademicYear`, `Institution`, `User`.
- **Proposed modification:**  
  Keep `StudentEnrollment` as the canonical single active/term row per `(institutionId, academicTermId, studentProfileId)` (so existing `SubjectEnrollment` composite FKs remain completely intact) and introduce an **append-only, immutable** `EnrollmentMovementLog` model recording every division, batch, or roll transfer.
- **New models:** `EnrollmentMovementLog` (`enrollment_movement_logs`).
- **Relationships and foreign keys:**  
  - `(institutionId) -> Institution(id)` (`onDelete: Restrict`, `onUpdate: Cascade`)
  - `(institutionId, studentEnrollmentId) -> StudentEnrollment(institutionId, id)` (`Restrict`, `Cascade`)
  - `(institutionId, academicYearId, fromDivisionId) -> Division(institutionId, academicYearId, id)` (`Restrict`, `Cascade`)
  - `(institutionId, academicYearId, toDivisionId) -> Division(institutionId, academicYearId, id)` (`Restrict`, `Cascade`)
  - `(institutionId, academicYearId, fromDivisionId, fromBatchId) -> DivisionBatch(institutionId, academicYearId, divisionId, id)` (`Restrict`, `Cascade`, nullable `fromBatchId`)
  - `(institutionId, academicYearId, toDivisionId, toBatchId) -> DivisionBatch(institutionId, academicYearId, divisionId, id)` (`Restrict`, `Cascade`, nullable `toBatchId`)
  - `movedByUserId -> User(id)` (`Restrict`, `Cascade`)
- **Unique constraints and indexes:** `@@index([institutionId, studentEnrollmentId, movedAt(sort: Desc)])` and `@@index([institutionId, academicYearId, toDivisionId, movedAt(sort: Desc)])`.
- **PostgreSQL-specific constraints or triggers:**  
  1. `CHECK (from_division_id <> to_division_id OR from_batch_id IS DISTINCT FROM to_batch_id OR from_roll_number <> to_roll_number)`.
  2. Immutability trigger `prevent_enrollment_movement_mutation()` (`BEFORE UPDATE OR DELETE ON enrollment_movement_logs`) ensuring movement records are strictly immutable (reversals require a new corrective transfer row).
  3. **SubjectEnrollment Preservation:** Because `StudentEnrollment.id` and `(institutionId, academicTermId, studentProfileId, id)` do not change during a transfer, existing `SubjectEnrollment` rows (electives) remain valid without orphaned FKs; core `DIVISION`/`DIVISION_BATCH` offering eligibility dynamically resolves from the updated `StudentEnrollment.divisionId` / `divisionBatchId`.
- **Migration impact:** Additive new table + immutability trigger.
- **Business justification:** Preserves non-repudiable transfer lineage for attendance percentage reconciliation across divisions without breaking elective enrollments.

---

### G4 — Attendance Correction Escalation, Maker-Checker & Evidence
- **Exact problem being solved:**  
  `AttendanceCorrectionRequest` lacks `approvingDepartmentId`, `escalatedToPrincipal`, `correctionCategory`, and evidence attachments (`FileAsset`). When an HOD teaches a lecture and requests a post-lock correction, no DB/routing structure forces escalation to an independent authorized approver.
- **Existing affected models:** `AttendanceCorrectionRequest`, `Department`, `FileAsset`.
- **Proposed modification:**  
  Add `approvingDepartmentId`, `escalatedToPrincipal Boolean @default(false)`, `correctionCategory` (`AttendanceCorrectionCategory`), `evidenceAttachments FileAsset[]`, and composite unique `@@unique([institutionId, id])` on `AttendanceCorrectionRequest`.
- **New models:** None (uses `FileAsset` exclusive arc; adds `AttendanceCorrectionCategory` enum).
- **Relationships and foreign keys:**  
  - `(institutionId, approvingDepartmentId) -> Department(institutionId, id)` (`Restrict`, `Cascade`).
  - `FileAsset.attendanceCorrection`: `(institutionId, attendanceCorrectionId) -> AttendanceCorrectionRequest(institutionId, id)` (`Restrict`, `Cascade`).
- **Unique constraints and indexes:**  
  - `@@unique([institutionId, id])` on `AttendanceCorrectionRequest`.
  - Partial unique index `uq_acr_one_pending_per_record ON attendance_correction_requests (institution_id, attendance_record_id) WHERE status = 'PENDING'` (prevents concurrent conflicting correction requests).
  - `@@index([institutionId, approvingDepartmentId, status])` and `@@index([institutionId, escalatedToPrincipal, status])`.
- **PostgreSQL-specific constraints or triggers:**  
  - Retain `chk_correction_maker_checker` (`requested_by_staff_id <> reviewed_by_staff_id`).
  - Add `CHECK (status = 'PENDING' OR (reviewed_by_staff_id IS NOT NULL AND reviewed_at IS NOT NULL))`.
  - Add trigger `verify_attendance_correction_integrity()`:
    1. Prevents modifying a finalized correction (`OLD.status IN ('APPROVED', 'REJECTED')`).
    2. When `NEW.reviewed_by_staff_id IS NOT NULL` and `NEW.escalated_to_principal = TRUE`, verifies `NEW.reviewed_by_staff_id` is NOT `departments.hod_staff_id` of `NEW.approving_department_id` and holds an active `PRINCIPAL` `MembershipRole` (`revoked_at IS NULL`).
    3. When `NEW.escalated_to_principal = FALSE` and `NEW.reviewed_by_staff_id IS NOT NULL`, verifies reviewer is either `approving_department.hod_staff_id` or holds active `PRINCIPAL` role.
- **Migration impact:** Additive columns, enum, partial unique index, and trigger in initial migration.
- **Business justification:** Enforces strict independent Maker-Checker approval even for HOD-taught sessions and preserves medical/on-duty evidence and approval history (`1:N` immutable audit trail per record).

---

### G5 — Wi-Fi BSSID Security (Keyed HMAC-SHA256 & Key Rotation)
- **Exact problem being solved:**  
  `LectureSession.requireWifiSignal` lacks a campus AP allowlist, and plain unsalted SHA-256 BSSID hashes are susceptible to offline brute-force reversal across the small 24-bit OUI + 24-bit NIC MAC address space.
- **Existing affected models:** `Institution`, `Department`, `User`, `LectureSession`, `AttendanceRecord`.
- **Proposed modification:**  
  Create `InstitutionWifiAp` storing **keyed HMAC-SHA256** (`bssidHmac`) with `hmacKeyVersion`. Update `AttendanceRecord` (`wifiBssidHash` -> `wifiBssidHmac`, plus `wifiHmacKeyVersion SmallInt?`) and `AttendanceScanAttempt` identically.
- **New models:** `InstitutionWifiAp` (`institution_wifi_aps`).
- **Relationships and foreign keys:**  
  `InstitutionWifiAp`: `(institutionId) -> Institution(id)` (`Restrict`), optional `(institutionId, departmentId) -> Department(institutionId, id)` (`Restrict`), `createdByUserId -> User(id)` (`Restrict`).
- **Unique constraints and indexes:**  
  Partial unique index `uq_wifi_ap_bssid_active ON institution_wifi_aps (institution_id, hmac_key_version, bssid_hmac) WHERE is_active = TRUE`; `@@index([institutionId, isActive, buildingName])`.
- **PostgreSQL-specific constraints or triggers & Key Management:**  
  - `CHECK (char_length(bssid_hmac) = 64 AND hmac_key_version >= 1)`.
  - **Keyed HMAC & Rotation:** Canonicalizes client/admin BSSID (`AA:BB:CC:DD:EE:FF`) in memory, computes `HMAC_SHA256(WIFI_BSSID_HMAC_KEYS[currentVersion], canonicalBssid)`, and discards the raw MAC immediately (never logged or persisted). Key material lives strictly in secret env/KMS (`WIFI_BSSID_HMAC_KEYS_JSON = {"1":"<256-bit-hex>","2":"<256-bit-hex>"}`). During key rotation, new APs register under version `N+1` while existing APs verify against active versions until re-registered.
  - Wi-Fi matching remains strictly an **optional configurable risk signal** (`requireWifiSignal = false` by default), never sole proof of presence.
- **Migration impact:** Additive table + rename/version field alignment before initial migration.
- **Business justification:** Protects campus network infrastructure topology and student device network metadata against offline dictionary reversal while keeping Wi-Fi checks flexible.

---

### G6 — Parent Revocation (`ON DELETE RESTRICT` + Immutable Actor Snapshot)
- **Exact problem being solved:**  
  Adding `CHECK (verification_status <> 'REVOKED' OR revoked_by_user_id IS NOT NULL)` alongside `revokedByUser @relation(..., onDelete: SetNull)` creates a fatal contradiction: deleting/nulling the revoking `User` triggers a `CHECK` violation on `parent_student_links`.
- **Existing affected models:** `ParentStudentLink`, `User`.
- **Proposed modification:**  
  1. Add `revokedByUserId String?`, `revokedBySnapshot String? @db.VarChar(200)` (immutable snapshot `"<First Last> (<Role>)"` captured at revocation), `revokedAt DateTime?`, `revocationReason String? @db.VarChar(500)`.
  2. Set `revokedByUser` relation to **`onDelete: Restrict`** (matching `createdByUser`, `placedByUser` on `LegalHold` — SCAAMS 2.0 never hard-deletes actor rows; privacy anonymization scrubs PII fields on `users` without deleting `users.id`).
- **New models:** None.
- **Relationships and foreign keys:** `revokedByUserId -> User(id)` (`onDelete: Restrict`, `onUpdate: Cascade`).
- **Unique constraints and indexes:** Existing indexes preserved.
- **PostgreSQL-specific constraints or triggers:**  
  `CHECK (verification_status <> 'REVOKED' OR (revoked_by_user_id IS NOT NULL AND revoked_by_snapshot IS NOT NULL AND revoked_at IS NOT NULL AND revocation_reason IS NOT NULL))`.
- **Migration impact:** Additive columns + `CHECK` constraint in initial migration.
- **Business justification:** Eliminates FK/`CHECK` conflict and guarantees permanent guardian revocation traceability even if the revoking staff member leaves or has PII anonymized later.

---

### G7 — File Lifecycle, Server-Side Checksum, ClamAV Gate & Exclusive Arc
- **Exact problem being solved:**  
  1. Client-supplied pre-upload `checksumSha256` cannot be trusted and leaves orphan `PENDING` rows on abandoned uploads.
  2. `FileAsset` lacks `uploadStatus` (`INITIATED | UPLOADED | EXPIRED`), expanded `FileCategory` values, and attachment FKs for submission versions, attendance corrections, announcements, and activities.
- **Existing affected models:** `FileAsset` (plus `AssignmentSubmissionVersion`, `AttendanceCorrectionRequest`, `Announcement`, `ExtracurricularActivity`).
- **Proposed modification:**  
  - Add `uploadStatus FileUploadStatus @default(INITIATED)`, `uploadedAt DateTime?`, and make `checksumSha256` nullable until server scan worker verifies the S3 stream.
  - Expand `FileCategory` enum (+7 values).
  - Add nullable `submissionVersionId`, `attendanceCorrectionId`, `announcementId`, `activityId` to `FileAsset`.
  - **Submission Version File Rule:** New assignment submission uploads link **exclusively** via `submissionVersionId` (`submissionId = NULL`) so `num_nonnulls(...) <= 1` never fails; legacy migrated submissions without versions link via `submissionId`.
- **New models:** Links `AssignmentSubmissionVersion`, `Announcement`, `ExtracurricularActivity`.
- **Relationships and foreign keys:**  
  All 7 arc parents use composite `(institutionId, <parentId>)` FKs with `onDelete: Restrict`, `onUpdate: Cascade`.
- **Unique constraints and indexes:**  
  Add `@@index([institutionId, submissionVersionId])`, `@@index([institutionId, attendanceCorrectionId])`, `@@index([institutionId, announcementId])`, `@@index([institutionId, activityId])`, and `@@index([uploadStatus, createdAt])`.
- **PostgreSQL-specific constraints or triggers:**  
  1. `CHECK (num_nonnulls(assignment_id, submission_id, submission_version_id, course_resource_id, attendance_correction_id, announcement_id, activity_id) <= 1)`
  2. `CHECK (scan_status <> 'CLEAN' OR (upload_status = 'UPLOADED' AND checksum_sha256 IS NOT NULL AND detected_mime_type IS NOT NULL AND scanned_at IS NOT NULL))` — guarantees at the DB level that **no file can be marked `CLEAN`/accessible without server-verified checksum, magic-byte MIME, and ClamAV completion**.
- **Migration impact:** Additive columns/enums + updated `CHECK` constraints in initial migration.
- **Business justification:** Enforces server-verified file integrity, prevents unverified/malware downloads, and cleans up abandoned S3 pre-signs cleanly.

---

### G8 — Authentication, Token-Family Reuse Detection & TOTP MFA
- **Exact problem being solved:**  
  `AuthSession` lacks `tokenFamilyId` / `revocationReason` for refresh-token reuse detection; there are no tables for password reset/email verification/OTP tokens or encrypted TOTP MFA + single-use backup recovery codes.
- **Existing affected models:** `AuthSession`, `User`.
- **Proposed modification:**  
  - On `AuthSession`: add `tokenFamilyId String @db.Uuid`, `parentSessionId String? @db.Uuid`, `revocationReason SessionRevocationReason?`, `mfaVerifiedAt DateTime?`.
  - On `User`: add `mustChangePassword Boolean @default(false)`, `mfaEnabled Boolean @default(false)`.
- **New models:** `AuthSecurityToken` (`auth_security_tokens`), `UserMfaFactor` (`user_mfa_factors`).
- **Relationships and foreign keys:**  
  - `AuthSession.parentSessionId -> AuthSession(id)` (`SetNull`, `Cascade`).
  - `AuthSecurityToken.userId -> User(id)` (`Cascade`, `Cascade`).
  - `UserMfaFactor.userId -> User(id)` (`Cascade`, `Cascade`).
- **Unique constraints and indexes:**  
  - `AuthSession`: `@@index([tokenFamilyId, revokedAt])`.
  - `AuthSecurityToken`: `tokenHash @unique`, `@@index([userId, tokenType, expiresAt])`.
  - `UserMfaFactor`: `@@unique([userId, factorType])`.
- **PostgreSQL-specific constraints or triggers & Workflows:**  
  - `AuthSession`: `CHECK (revoked_at IS NULL OR revocation_reason IS NOT NULL)`.
  - `AuthSecurityToken`: `CHECK (expires_at > created_at AND attempt_count >= 0)`.
  - **Security & Workflows:**
    - *Token-Family Reuse Detection:* On `/auth/refresh`, if presented token matches a previously rotated `AuthSession` (`revokedAt IS NOT NULL` outside 5s network-grace), service atomically revokes **every** session sharing `tokenFamilyId` (`revocationReason = 'TOKEN_REUSE_DETECTED'`), writes `AuditLog`, and queues `OutboxEvent` security alert.
    - *TOTP & Encryption:* `UserMfaFactor.encryptedSecret` stores `v<keyId>:<iv_b64>:<tag_b64>:<ciphertext_b64>` encrypted via **AES-256-GCM** using KMS/env `APP_MFA_ENCRYPTION_KEYS`; `lastUsedStep` prevents 30s TOTP code replay.
    - *Backup Codes:* 8 random 10-char recovery codes are generated at enrollment, shown once, and stored as `[{ id, hash, usedAt }]` (`SHA-256` with per-user salt or Argon2id). Recovery uses row-level `SELECT ... FOR UPDATE` on `user_mfa_factors` to mark `usedAt` atomically (preventing concurrent double-use).
    - *MFA Workflows:* `setup -> verify-setup` (confirms code before setting `isEnabled = true` & `User.mfaEnabled = true`), `login/step-up challenge` (TOTP or backup code), `recovery/regenerate codes` (requires password + valid factor or admin-verified identity recovery), and `disable` (requires current password + TOTP/backup code, **blocked** when institution/platform policy mandates MFA for caller's role).
- **Migration impact:** Additive columns on `users`/`auth_sessions` + 2 new tables.
- **Business justification:** Blocks refresh-token theft replay, secures password/email recovery, and supports policy-enforced MFA for privileged roles.

---

### G9 — Results, Formula Validation, Department Integrity & Escalation
- **Exact problem being solved:**  
  1. `GradingScheme` lacks explicit validation sign-off fields before SGPA/CGPA computation runs on `StudentTermSummary`.
  2. `ResultBatch` lacks DB triggers verifying `subjectDepartmentId`/`approvingDepartmentId` match `SubjectOffering -> Subject / AcademicClass` and verifying `escalatedToPrincipal` batches are approved independently of the conflicted HOD.
  3. `ResultBatch` overwrites transition timestamps/remarks across revisions and lacks a structured post-lock correction workflow.
- **Existing affected models:** `GradingScheme`, `ResultBatch`, `StudentTermSummary`, `User`.
- **Proposed modification:**  
  Add `isFormulaValidated Boolean @default(false)`, `formulaValidatedByUserId String?`, `formulaValidatedAt DateTime?`, `formulaValidationNotes String? @db.VarChar(500)` on `GradingScheme`.
- **New models:** `ResultPublicationHistory` (`result_publication_histories`), `ResultCorrectionRequest` (`result_correction_requests`).
- **Relationships and foreign keys:**  
  `GradingScheme.formulaValidatedByUserId -> User(id)` (`Restrict` when validated — use `Restrict` so validator identity cannot vanish while scheme is active!).
- **Unique constraints and indexes:** Existing `GradingScheme` `@@unique([institutionId, code, version])` ensures editing a validated formula creates a **new** version (`version + 1`) with `isFormulaValidated = false`.
- **PostgreSQL-specific constraints or triggers:**  
  1. `CHECK (is_formula_validated = FALSE OR (formula_validated_by_user_id IS NOT NULL AND formula_validated_at IS NOT NULL))` on `grading_schemes`.
  2. Trigger `verify_result_batch_integrity()` (`BEFORE INSERT OR UPDATE ON result_batches`):
     - Fetches `Subject.departmentId` and `AcademicClass.departmentId` (via `SubjectOffering`). Enforces `NEW.subject_department_id = subject_dept_id` and `NEW.approving_department_id = COALESCE(class_dept_id, subject_dept_id)`.
     - When `NEW.escalated_to_principal = TRUE` and `NEW.reviewed_by_staff_id IS NOT NULL`, enforces `NEW.reviewed_by_staff_id <> NEW.submitted_by_staff_id`, `NEW.reviewed_by_staff_id <> approving_dept.hod_staff_id`, AND verifies `NEW.reviewed_by_staff_id` holds an active `PRINCIPAL` (or independent authorized) `MembershipRole`.
  3. Trigger `verify_term_summary_validated_scheme()` (`BEFORE INSERT OR UPDATE ON student_term_summaries`): when `NEW.sgpa IS NOT NULL OR NEW.cgpa IS NOT NULL OR NEW.is_published = TRUE`, verifies `grading_schemes.is_formula_validated = TRUE`.
- **Migration impact:** Additive columns on `grading_schemes`, 2 new tables, and triggers in initial migration.
- **Business justification:** Guarantees no unverified GPA formulas execute, enforces cross-dept routing and HOD escalation in SQL, and preserves complete revision/publication history.

---

### G10 — Assignment Marks Bidirectional Enforcement
- **Exact problem being solved:**  
  1. Existing `chk_submission_marks` allows `AssignmentSubmission.marksObtained > Assignment.maxMarks`.
  2. Updating `Assignment.maxMarks` downward after grading could leave existing `AssignmentSubmission` or `AssignmentSubmissionVersion` scores exceeding the new `maxMarks`.
- **Existing affected models:** `Assignment`, `AssignmentSubmission` (+ new `AssignmentSubmissionVersion`).
- **Proposed modification:**  
  Enforce bidirectional cross-table triggers across `assignments`, `assignment_submissions`, and `assignment_submission_versions`.
- **New models:** References `AssignmentSubmissionVersion`.
- **Relationships and foreign keys:** Existing `(institutionId, assignmentId)` FKs unchanged.
- **Unique constraints and indexes:** Unchanged.
- **PostgreSQL-specific constraints or triggers:**  
  1. `verify_submission_marks_within_max()` (`BEFORE INSERT OR UPDATE ON assignment_submissions` and `assignment_submission_versions`): blocks `marks_obtained > assignments.max_marks`.
  2. `prevent_assignment_max_marks_underflow()` (`BEFORE UPDATE OF max_marks ON assignments`): verifies `NOT EXISTS` any `assignment_submissions` OR `assignment_submission_versions` row for that assignment with `marks_obtained > NEW.max_marks`!
- **Migration impact:** Companion PostgreSQL triggers in initial migration.
- **Business justification:** Prevents both over-scoring at grading time and retrospective invalidation of graded submissions.

---

### G11 — Timetable Uniqueness, Platform Notification Isolation & Query-Justified Indexes
- **Exact problem being solved:**  
  1. No recurring weekly timetable or conflict exclusion exists.
  2. Allowing `Notification.institutionId` to be nullable for `PLATFORM_ADMIN` operational alerts requires strict DB isolation so institutional queries never leak platform rows and vice versa, and `NotificationDelivery.institutionId` must align.
  3. High-traffic queries need explicit justification for every performance index.
- **Existing affected models:** `LectureSession`, `Notification`, `NotificationDelivery`, `AttendanceRecord`.
- **Proposed modification:**  
  1. On `LectureSession`: add nullable `timetableSlotId String?` and `curriculumTopicId String?`.
  2. On `Notification` and `NotificationDelivery`: make `institutionId` nullable (`String?`) **only** for `PLATFORM_%` events targeting active `PLATFORM_ADMIN` users.
- **New models:** `TimetableSlot`, `TimetableException`, `AcademicCalendarEvent`, `CurriculumTopic`.
- **Relationships and foreign keys:**  
  - `LectureSession.timetableSlot`: `(institutionId, timetableSlotId) -> TimetableSlot(institutionId, id)` (`Restrict`, `Cascade`).
  - `LectureSession.curriculumTopic`: `(institutionId, curriculumTopicId) -> CurriculumTopic(institutionId, id)` (`Restrict`, `Cascade`).
  - `NotificationDelivery.notification`: `(notificationId) -> Notification(id)` (`Cascade`) + DB trigger verifying `NEW.institution_id IS NOT DISTINCT FROM notifications.institution_id` (required because SQL composite FK with nullable `institution_id` under `MATCH SIMPLE` skips checks if `institution_id IS NULL`!).
- **Unique constraints, Timetable Exclusions & Justified Indexes:**  
  1. **Timetable Exclusion Constraints (`btree_gist` extension):** On `timetable_slots`, store `startMinute Int @db.SmallInt` (`0..1439`) & `endMinute Int @db.SmallInt` (`1..1440`) alongside `startTime`/`endTime`, plus PostgreSQL `EXCLUDE USING gist` (where `is_active = TRUE`):
     - No overlapping teacher slots: `(institution_id WITH =, academic_term_id WITH =, staff_profile_id WITH =, day_of_week WITH =, int4range(start_minute, end_minute) WITH &&, daterange(effective_from, effective_to, '[]') WITH &&) WHERE (is_active = TRUE)`
     - No overlapping room slots: `(institution_id WITH =, academic_term_id WITH =, room_code WITH =, day_of_week WITH =, int4range(start_minute, end_minute) WITH &&, daterange(effective_from, effective_to, '[]') WITH &&) WHERE (is_active = TRUE AND room_code IS NOT NULL)`
     - No overlapping slots for same offering: `(institution_id WITH =, academic_term_id WITH =, subject_offering_id WITH =, day_of_week WITH =, int4range(start_minute, end_minute) WITH &&, daterange(effective_from, effective_to, '[]') WITH &&) WHERE (is_active = TRUE)`
     *(Note: Division/Batch overlaps across multiple offerings of the same division are checked transactionally in `TimetableConflictService` under `SERIALIZABLE` / advisory lock per `(institutionId, divisionId)` since `divisionId` lives on `subject_offerings`.)*
  2. **Idempotent Lecture Generation Index:** `uq_lecture_timetable_date ON lecture_sessions (institution_id, timetable_slot_id, session_date) WHERE timetable_slot_id IS NOT NULL AND status <> 'CANCELLED'`.
  3. **Justified Performance Indexes:**
     - `idx_notifications_unread` (`(institution_id, recipient_user_id, created_at DESC) WHERE read_at IS NULL AND institution_id IS NOT NULL`): serves `GET /notifications/unread-count` & inbox unread tab via narrow index-only scan.
     - `idx_notifications_platform` (`(recipient_user_id, created_at DESC) WHERE institution_id IS NULL`): isolates platform-admin notifications completely from tenant scans.
     - `idx_attendance_student_summary` (`(institution_id, student_profile_id, lecture_session_id, status)`): covers `GET /attendance/students/:id/summary` and weekly low-attendance cron without heap fetches.
     - `idx_lecture_auto_lock` (`(institution_id, scheduled_end_at) WHERE status = 'ACTIVE'`): serves `attendance.auto_lock_expired_sessions` 10-minute sweeper in O(active lectures) instead of full historical scan.
- **PostgreSQL-specific constraints or triggers:**  
  - `CHECK ((institution_id IS NOT NULL AND event_type NOT LIKE 'PLATFORM_%') OR (institution_id IS NULL AND event_type LIKE 'PLATFORM_%'))` on both `notifications` and `notification_deliveries`.
  - Trigger `verify_notification_tenant_integrity()` verifying: (a) `institution_id IS NULL` notifications may only target users holding an active `PlatformRoleAssignment`; (b) `institution_id IS NOT NULL` notifications may only target users holding an active `InstitutionMembership` in that exact `institution_id`; (c) `NotificationDelivery.institution_id` matches parent `Notification.institution_id`.
- **Migration impact:** `CREATE EXTENSION IF NOT EXISTS btree_gist;`, nullable `institution_id` alignment on notifications, `EXCLUDE` constraints, and partial/covering indexes.
- **Business justification:** Guarantees zero double-booked rooms/faculty/offerings in PostgreSQL, zero cross-institution notification leakage, and consistent low latency under 500 concurrent users.

---

## 2. Complete 21-Model Inventory (All Fields, Keys, Relations, Constraints & Triggers)

> **Conventions for all 21 models:** `UUID` PKs (`UUIDv7` generated in NestJS + `gen_random_uuid()` SQL fallback); `@db.Timestamptz(6)` UTC timestamps; `onUpdate: Cascade` on all FKs; `onDelete: Restrict` across academic/audit data unless explicitly noted; `AuditLog` + `OutboxEvent` written atomically for state mutations.

### 2.1 `OutboxEvent` (`@@map("outbox_events")`) — Transactional Outbox
- **Purpose:** Atomic PostgreSQL event staging table written inside domain transactions and relayed to BullMQ by `OutboxDispatcherService` (eliminates lost events on post-commit/Redis failures).
- **Fields:**
  - `id String @id @db.Uuid`
  - `institutionId String? @map("institution_id") @db.Uuid` (nullable only for `PLATFORM_%` events)
  - `aggregateType String @map("aggregate_type") @db.VarChar(80)`
  - `aggregateId String @map("aggregate_id") @db.Uuid`
  - `eventType String @map("event_type") @db.VarChar(100)`
  - `queueName String @map("queue_name") @db.VarChar(60)`
  - `idempotencyKey String @unique @map("idempotency_key") @db.VarChar(160)`
  - `payload Json` (JSONB)
  - `status OutboxEventStatus @default(PENDING)`
  - `attemptCount Int @default(0) @map("attempt_count")`
  - `maxAttempts Int @default(10) @map("max_attempts")`
  - `nextAttemptAt DateTime @default(now()) @map("next_attempt_at") @db.Timestamptz(6)`
  - `lockedAt DateTime? @map("locked_at") @db.Timestamptz(6)`
  - `publishedAt DateTime? @map("published_at") @db.Timestamptz(6)`
  - `lastError String? @map("last_error") @db.Text`
  - `createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)`
- **Relations & FKs:** `institution Institution? @relation(fields: [institutionId], references: [id], onDelete: Restrict, onUpdate: Cascade)`.
- **Indexes:** `@@unique([idempotencyKey])`; partial polling index `idx_outbox_dispatch ON outbox_events (status, next_attempt_at, created_at) WHERE status IN ('PENDING', 'FAILED_RETRY')`; `@@index([institutionId, createdAt(sort: Desc)])`.
- **PostgreSQL Checks:** `CHECK (attempt_count >= 0 AND max_attempts >= 1)`.
- **Overlap Check:** Does NOT overlap `AsyncJobRecord` (`OutboxEvent` = short-lived transactional bus relay; `AsyncJobRecord` = user-facing import/export progress & S3 artifact metadata).

### 2.2 `AuthSecurityToken` (`@@map("auth_security_tokens")`)
- **Fields:** `id String @id @db.Uuid`, `userId String @map("user_id") @db.Uuid`, `tokenType AuthSecurityTokenType @map("token_type")`, `tokenHash String @unique @map("token_hash") @db.Char(64)`, `targetIdentifier String? @map("target_identifier") @db.VarChar(255)`, `attemptCount Int @default(0) @map("attempt_count")`, `expiresAt DateTime @map("expires_at") @db.Timestamptz(6)`, `consumedAt DateTime? @map("consumed_at") @db.Timestamptz(6)`, `requestedIp String? @map("requested_ip") @db.Inet`, `createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)`.
- **Relations & FKs:** `user User @relation(fields: [userId], references: [id], onDelete: Cascade, onUpdate: Cascade)`.
- **Indexes:** `@@unique([tokenHash])`, `@@index([userId, tokenType, expiresAt])`.
- **Checks / Isolation:** Global user-auth table; `CHECK (expires_at > created_at AND attempt_count >= 0)`.
- **Overlap Check:** Distinct from `InstitutionInvitation` (which handles pre-membership college onboarding invites with department/student targeting).

### 2.3 `UserMfaFactor` (`@@map("user_mfa_factors")`)
- **Fields:** `id String @id @db.Uuid`, `userId String @map("user_id") @db.Uuid`, `factorType MfaFactorType @default(TOTP) @map("factor_type")`, `encryptedSecret String @map("encrypted_secret") @db.Text`, `encryptionKeyId String @map("encryption_key_id") @db.VarChar(32)`, `backupCodeHashes Json @default("[]") @map("backup_code_hashes")`, `isEnabled Boolean @default(false) @map("is_enabled")`, `lastUsedStep BigInt? @map("last_used_step")`, `verifiedAt DateTime? @map("verified_at") @db.Timestamptz(6)`, `createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)`, `updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)`.
- **Relations & FKs:** `user User @relation(fields: [userId], references: [id], onDelete: Cascade, onUpdate: Cascade)`.
- **Indexes:** `@@unique([userId, factorType])`.
- **Checks:** `CHECK (is_enabled = FALSE OR verified_at IS NOT NULL)`.

### 2.4 `AssignmentSubmissionVersion` (`@@map("assignment_submission_versions")`)
- **Fields:** `id String @id @db.Uuid`, `institutionId String @map("institution_id") @db.Uuid`, `submissionId String @map("submission_id") @db.Uuid`, `versionNumber Int @map("version_number")`, `submissionText String? @map("submission_text") @db.Text`, `submissionUrl String? @map("submission_url") @db.VarChar(1000)`, `submittedAt DateTime @default(now()) @map("submitted_at") @db.Timestamptz(6)`, `isLate Boolean @default(false) @map("is_late")`, `statusSnapshot SubmissionStatus @map("status_snapshot")`, `marksObtained Decimal? @map("marks_obtained") @db.Decimal(6, 2)`, `feedback String? @db.Text`, `gradedByStaffId String? @map("graded_by_staff_id") @db.Uuid`, `gradedAt DateTime? @map("graded_at") @db.Timestamptz(6)`, `createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)`.
- **Relations & FKs:** `Institution(id)` (`Restrict`), `AssignmentSubmission(institutionId, id)` (`Restrict`), `StaffProfile(institutionId, id)` (`Restrict`), inverse `attachments FileAsset[]`.
- **Keys & Indexes:** `@@unique([institutionId, id])`, `@@unique([institutionId, submissionId, versionNumber])`, `@@index([institutionId, submissionId, submittedAt(sort: Desc)])`.
- **Checks & Triggers:** `CHECK (version_number >= 1 AND (marks_obtained IS NULL OR marks_obtained >= 0))`; trigger `verify_submission_marks_within_max()` enforces `marks_obtained <= assignment.max_marks`. Immutable after grading/new version.
- **Overlap Check:** `AssignmentSubmission` acts purely as current rollup/grading state; `AssignmentSubmissionVersion` stores immutable per-attempt history & attached files (`FileAsset.submissionVersionId`).

### 2.5 `AcademicCalendarEvent` (`@@map("academic_calendar_events")`)
- **Fields:** `id String @id @db.Uuid`, `institutionId String @map("institution_id") @db.Uuid`, `academicYearId String @map("academic_year_id") @db.Uuid`, `academicTermId String? @map("academic_term_id") @db.Uuid`, `departmentId String? @map("department_id") @db.Uuid`, `title String @db.VarChar(180)`, `description String? @db.VarChar(500)`, `eventDate DateTime @map("event_date") @db.Date`, `eventType CalendarEventType @map("event_type")`, `blocksRegularLectures Boolean @default(true) @map("blocks_regular_lectures")`, `createdByUserId String @map("created_by_user_id") @db.Uuid`, `createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)`, `updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)`.
- **Relations & FKs:** `Institution(id)` (`Restrict`), `AcademicYear(institutionId, id)` (`Restrict`), `AcademicTerm?(institutionId, academicYearId, id)` (`Restrict`), `Department?(institutionId, id)` (`Restrict`), `User(id)` (`Restrict`).
- **Keys & Indexes:** `@@unique([institutionId, id])`, `@@index([institutionId, academicYearId, eventDate])`, `@@index([institutionId, academicTermId, eventDate])`.

### 2.6 `TimetableSlot` (`@@map("timetable_slots")`)
- **Fields:** `id String @id @db.Uuid`, `institutionId String @map("institution_id") @db.Uuid`, `academicTermId String @map("academic_term_id") @db.Uuid`, `subjectOfferingId String @map("subject_offering_id") @db.Uuid`, `staffProfileId String @map("staff_profile_id") @db.Uuid`, `dayOfWeek Int @map("day_of_week") @db.SmallInt`, `startTime String @map("start_time") @db.VarChar(5)`, `endTime String @map("end_time") @db.VarChar(5)`, `startMinute Int @map("start_minute") @db.SmallInt`, `endMinute Int @map("end_minute") @db.SmallInt`, `roomCode String? @map("room_code") @db.VarChar(50)`, `sessionType LectureSessionType @default(REGULAR) @map("session_type")`, `effectiveFrom DateTime @map("effective_from") @db.Date`, `effectiveTo DateTime @map("effective_to") @db.Date`, `isActive Boolean @default(true) @map("is_active")`, `createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)`, `updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)`.
- **Relations & FKs:** `Institution(id)` (`Restrict`), `SubjectOffering(institutionId, academicTermId, id)` (`Restrict`), `AcademicTerm(institutionId, id)` (`Restrict`), `StaffProfile(institutionId, id)` (`Restrict`), inverse `exceptions TimetableException[]`, `generatedSessions LectureSession[]`.
- **Keys & Indexes:** `@@unique([institutionId, id])`, `@@index([institutionId, academicTermId, dayOfWeek, isActive])`, `@@index([institutionId, academicTermId, staffProfileId, dayOfWeek])`.
- **PostgreSQL Constraints:** `CHECK (day_of_week BETWEEN 1 AND 7 AND start_minute >= 0 AND end_minute <= 1440 AND end_minute > start_minute AND effective_to >= effective_from)` + 3 `btree_gist` `EXCLUDE` overlap constraints (teacher, room, offering) per G11.

### 2.7 `TimetableException` (`@@map("timetable_exceptions")`)
- **Fields:** `id String @id @db.Uuid`, `institutionId String @map("institution_id") @db.Uuid`, `timetableSlotId String @map("timetable_slot_id") @db.Uuid`, `exceptionDate DateTime @map("exception_date") @db.Date`, `exceptionType TimetableExceptionType @map("exception_type")`, `substituteStaffId String? @map("substitute_staff_id") @db.Uuid`, `newRoomCode String? @map("new_room_code") @db.VarChar(50)`, `newStartMinute Int? @map("new_start_minute") @db.SmallInt`, `newEndMinute Int? @map("new_end_minute") @db.SmallInt`, `reason String @db.VarChar(400)`, `approvedByUserId String @map("approved_by_user_id") @db.Uuid`, `createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)`.
- **Relations & FKs:** `Institution(id)` (`Restrict`), `TimetableSlot(institutionId, id)` (`Restrict`), `StaffProfile?(institutionId, id)` (`Restrict`), `User(id)` (`Restrict`).
- **Keys & Indexes:** `@@unique([institutionId, timetableSlotId, exceptionDate])`, `@@index([institutionId, exceptionDate])`.
- **PostgreSQL Checks:** `CHECK ((exception_type <> 'SUBSTITUTED' OR substitute_staff_id IS NOT NULL) AND (new_start_minute IS NULL OR new_end_minute > new_start_minute))`.

### 2.8 `CurriculumUnit` (`@@map("curriculum_units")`)
- **Fields:** `id String @id @db.Uuid`, `institutionId String @map("institution_id") @db.Uuid`, `subjectId String @map("subject_id") @db.Uuid`, `unitNumber Int @map("unit_number") @db.SmallInt`, `title String @db.VarChar(200)`, `description String? @db.Text`, `plannedHours Decimal @default(0) @map("planned_hours") @db.Decimal(5, 2)`, `weightagePct Decimal? @map("weightage_pct") @db.Decimal(5, 2)`, `createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)`, `updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)`.
- **Relations & FKs:** `Institution(id)` (`Restrict`), `Subject(institutionId, id)` (`Restrict`), inverse `topics CurriculumTopic[]`.
- **Keys & Indexes:** `@@unique([institutionId, id])`, `@@unique([institutionId, subjectId, unitNumber])`.
- **Checks:** `CHECK (unit_number >= 1 AND planned_hours >= 0 AND (weightage_pct IS NULL OR (weightage_pct >= 0 AND weightage_pct <= 100)))`.

### 2.9 `CurriculumTopic` (`@@map("curriculum_topics")`)
- **Fields:** `id String @id @db.Uuid`, `institutionId String @map("institution_id") @db.Uuid`, `curriculumUnitId String @map("curriculum_unit_id") @db.Uuid`, `topicNumber Int @map("topic_number") @db.SmallInt`, `title String @db.VarChar(250)`, `plannedHours Decimal @default(0) @map("planned_hours") @db.Decimal(5, 2)`, `learningOutcome String? @map("learning_outcome") @db.VarChar(400)`, `createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)`, `updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)`.
- **Relations & FKs:** `Institution(id)` (`Restrict`), `CurriculumUnit(institutionId, id)` (`Restrict`), inverse `progressEntries OfferingSyllabusProgress[]`, `lectureSessions LectureSession[]`.
- **Keys & Indexes:** `@@unique([institutionId, id])`, `@@unique([institutionId, curriculumUnitId, topicNumber])`.
- **Checks:** `CHECK (topic_number >= 1 AND planned_hours >= 0)`.

### 2.10 `OfferingSyllabusProgress` (`@@map("offering_syllabus_progress")`)
- **Fields:** `id String @id @db.Uuid`, `institutionId String @map("institution_id") @db.Uuid`, `subjectOfferingId String @map("subject_offering_id") @db.Uuid`, `curriculumTopicId String @map("curriculum_topic_id") @db.Uuid`, `status SyllabusProgressStatus @default(NOT_STARTED)`, `actualHours Decimal @default(0) @map("actual_hours") @db.Decimal(5, 2)`, `completedAt DateTime? @map("completed_at") @db.Timestamptz(6)`, `lectureSessionId String? @map("lecture_session_id") @db.Uuid`, `updatedByStaffId String @map("updated_by_staff_id") @db.Uuid`, `remarks String? @db.VarChar(400)`, `updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)`.
- **Relations & FKs:** `Institution(id)`, `SubjectOffering(institutionId, id)`, `CurriculumTopic(institutionId, id)`, `LectureSession?(institutionId, id)`, `StaffProfile(institutionId, id)` (all `Restrict`).
- **Keys & Indexes:** `@@unique([institutionId, subjectOfferingId, curriculumTopicId])`, `@@index([institutionId, subjectOfferingId, status])`.
- **PostgreSQL Trigger:** `verify_syllabus_progress_same_subject()` ensuring `CurriculumTopic -> CurriculumUnit.subjectId === SubjectOffering.subjectId`.

### 2.11 `Announcement` (`@@map("announcements")`)
- **Fields:** `id String @id @db.Uuid`, `institutionId String @map("institution_id") @db.Uuid`, `createdByUserId String @map("created_by_user_id") @db.Uuid`, `title String @db.VarChar(250)`, `summary String? @db.VarChar(500)`, `body String @db.Text`, `category AnnouncementCategory`, `priority NotificationPriority @default(NORMAL)`, `audienceScope AnnouncementAudienceScope @map("audience_scope")`, `status AnnouncementStatus @default(DRAFT)`, `isPinned Boolean @default(false) @map("is_pinned")`, `scheduledPublishAt DateTime? @map("scheduled_publish_at") @db.Timestamptz(6)`, `publishedAt DateTime? @map("published_at") @db.Timestamptz(6)`, `expiresAt DateTime? @map("expires_at") @db.Timestamptz(6)`, `deletedAt DateTime? @map("deleted_at") @db.Timestamptz(6)`, `createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)`, `updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)`.
- **Relations & FKs:** `Institution(id)` (`Restrict`), `User(id)` (`Restrict`), inverse `targets AnnouncementTarget[]`, `attachments FileAsset[]`.
- **Keys & Indexes:** `@@unique([institutionId, id])`, `@@index([institutionId, status, isPinned, publishedAt(sort: Desc)])`.
- **Checks:** `CHECK (expires_at IS NULL OR published_at IS NULL OR expires_at > published_at)`.

### 2.12 `AnnouncementTarget` (`@@map("announcement_targets")`)
- **Fields:** `id String @id @db.Uuid`, `institutionId String @map("institution_id") @db.Uuid`, `announcementId String @map("announcement_id") @db.Uuid`, `departmentId String? @map("department_id") @db.Uuid`, `academicClassId String? @map("academic_class_id") @db.Uuid`, `divisionId String? @map("division_id") @db.Uuid`, `subjectOfferingId String? @map("subject_offering_id") @db.Uuid`, `targetRole InstitutionRole? @map("target_role")`.
- **Relations & FKs:** `Institution(id)` (`Restrict`), `Announcement(institutionId, id)` (`Cascade` on draft target replace / `Restrict` on parent delete — use `Cascade` ONLY from `Announcement` target rows when editing draft targets, since `Announcement` itself uses soft-delete `deletedAt`!), `Department?(institutionId, id)` (`Restrict`), `AcademicClass?(institutionId, id)` (`Restrict`), `Division?(institutionId, id)` (`Restrict`), `SubjectOffering?(institutionId, id)` (`Restrict`).
- **Indexes:** `@@index([institutionId, announcementId])`, `@@index([institutionId, departmentId, divisionId])`.
- **Checks:** `CHECK (num_nonnulls(department_id, academic_class_id, division_id, subject_offering_id) <= 1 AND (department_id IS NOT NULL OR academic_class_id IS NOT NULL OR division_id IS NOT NULL OR subject_offering_id IS NOT NULL OR target_role IS NOT NULL))`.

### 2.13 `ExtracurricularActivity` (`@@map("extracurricular_activities")`)
- **Fields:** `id String @id @db.Uuid`, `institutionId String @map("institution_id") @db.Uuid`, `departmentId String? @map("department_id") @db.Uuid`, `academicTermId String? @map("academic_term_id") @db.Uuid`, `coordinatorStaffId String @map("coordinator_staff_id") @db.Uuid`, `title String @db.VarChar(250)`, `description String @db.Text`, `activityCategory ActivityCategory @map("activity_category")`, `venue String @db.VarChar(200)`, `startAt DateTime @map("start_at") @db.Timestamptz(6)`, `endAt DateTime @map("end_at") @db.Timestamptz(6)`, `registrationOpensAt DateTime? @map("registration_opens_at") @db.Timestamptz(6)`, `registrationClosesAt DateTime? @map("registration_closes_at") @db.Timestamptz(6)`, `maxParticipants Int? @map("max_participants")`, `status ActivityStatus @default(DRAFT)`, `createdByUserId String @map("created_by_user_id") @db.Uuid`, `deletedAt DateTime? @map("deleted_at") @db.Timestamptz(6)`, `createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)`, `updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)`.
- **Relations & FKs:** `Institution(id)`, `Department?(institutionId, id)`, `AcademicTerm?(institutionId, id)`, `StaffProfile(institutionId, id)`, `User(id)` (all `Restrict`); inverse `registrations ActivityRegistration[]`, `posterFiles FileAsset[]`.
- **Keys & Indexes:** `@@unique([institutionId, id])`, `@@index([institutionId, status, startAt])`.
- **Checks:** `CHECK (end_at > start_at AND (max_participants IS NULL OR max_participants > 0) AND (registration_closes_at IS NULL OR registration_opens_at IS NULL OR registration_closes_at > registration_opens_at))`.

### 2.14 `ActivityRegistration` (`@@map("activity_registrations")`)
- **Fields:** `id String @id @db.Uuid`, `institutionId String @map("institution_id") @db.Uuid`, `activityId String @map("activity_id") @db.Uuid`, `studentProfileId String @map("student_profile_id") @db.Uuid`, `registeredAt DateTime @default(now()) @map("registered_at") @db.Timestamptz(6)`, `status ActivityRegistrationStatus @default(REGISTERED)`, `attendanceStatus ActivityAttendanceStatus @default(PENDING) @map("attendance_status")`, `participationRole ActivityParticipationRole @default(PARTICIPANT) @map("participation_role")`, `achievementNote String? @map("achievement_note") @db.VarChar(300)`, `certificateNumber String? @map("certificate_number") @db.VarChar(80)`, `verifiedByStaffId String? @map("verified_by_staff_id") @db.Uuid`, `verifiedAt DateTime? @map("verified_at") @db.Timestamptz(6)`, `updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)`.
- **Relations & FKs:** `Institution(id)`, `ExtracurricularActivity(institutionId, id)`, `StudentProfile(institutionId, id)`, `StaffProfile?(institutionId, id)` (all `Restrict`).
- **Keys & Indexes:** `@@unique([institutionId, activityId, studentProfileId])`, `@@index([institutionId, activityId, status, registeredAt])`, partial unique `uq_activity_cert_number ON activity_registrations (institution_id, certificate_number) WHERE certificate_number IS NOT NULL`.

### 2.15 `ResultPublicationHistory` (`@@map("result_publication_histories")`)
- **Fields:** `id String @id @db.Uuid`, `institutionId String @map("institution_id") @db.Uuid`, `resultBatchId String @map("result_batch_id") @db.Uuid`, `batchVersion Int @map("batch_version")`, `action ResultBatchTransitionAction`, `fromStatus ResultBatchStatus? @map("from_status")`, `toStatus ResultBatchStatus @map("to_status")`, `actorUserId String @map("actor_user_id") @db.Uuid`, `actorStaffId String? @map("actor_staff_id") @db.Uuid`, `remarks String? @db.Text`, `snapshotSummary Json? @map("snapshot_summary")`, `createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)`.
- **Relations & FKs:** `Institution(id)`, `ResultBatch(institutionId, id)`, `User(id)`, `StaffProfile?(institutionId, id)` (all `Restrict`).
- **Keys & Indexes:** `@@index([institutionId, resultBatchId, createdAt(sort: Desc)])`.
- **PostgreSQL Trigger:** `prevent_result_pub_history_mutation()` (`BEFORE UPDATE OR DELETE`) ensuring strictly append-only timeline.

### 2.16 `ResultCorrectionRequest` (`@@map("result_correction_requests")`)
- **Fields:** `id String @id @db.Uuid`, `institutionId String @map("institution_id") @db.Uuid`, `resultBatchId String @map("result_batch_id") @db.Uuid`, `studentResultId String @map("student_result_id") @db.Uuid`, `studentComponentMarkId String? @map("student_component_mark_id") @db.Uuid`, `requestedByStaffId String @map("requested_by_staff_id") @db.Uuid`, `correctionType ResultCorrectionType @map("correction_type")`, `previousValues Json @map("previous_values")`, `proposedValues Json @map("proposed_values")`, `reason String @db.Text`, `status ResultCorrectionStatus @default(PENDING)`, `escalatedToPrincipal Boolean @default(false) @map("escalated_to_principal")`, `reviewedByStaffId String? @map("reviewed_by_staff_id") @db.Uuid`, `reviewedAt DateTime? @map("reviewed_at") @db.Timestamptz(6)`, `reviewRemarks String? @map("review_remarks") @db.Text`, `appliedByUserId String? @map("applied_by_user_id") @db.Uuid`, `appliedAt DateTime? @map("applied_at") @db.Timestamptz(6)`, `resultingBatchVersion Int? @map("resulting_batch_version")`, `createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)`, `updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)`.
- **Relations & FKs:** `Institution(id)`, `ResultBatch(institutionId, id)`, `StudentResult(institutionId, id)`, `StudentComponentMark?(institutionId, id)`, `StaffProfile` (`requestedBy`, `reviewedBy`), `User?(appliedBy)` (all `Restrict`).
- **Keys & Indexes:** `@@index([institutionId, status, createdAt(sort: Desc)])`, `@@index([institutionId, resultBatchId])`.
- **PostgreSQL Constraints & Triggers:** `CHECK (requested_by_staff_id <> reviewed_by_staff_id)`; trigger ensuring `StudentResult.resultBatchId === ResultCorrectionRequest.resultBatchId` and independent approver verification when `escalatedToPrincipal = true`.

### 2.17 `AttendanceScanAttempt` (`@@map("attendance_scan_attempts")`)
- **Fields:** `id String @id @db.Uuid`, `institutionId String @map("institution_id") @db.Uuid`, `lectureSessionId String @map("lecture_session_id") @db.Uuid`, `studentProfileId String @map("student_profile_id") @db.Uuid`, `qrTokenId String? @map("qr_token_id") @db.Uuid`, `deviceId String? @map("device_id") @db.Uuid`, `outcome AttendanceScanOutcome`, `scanIp String? @map("scan_ip") @db.Inet`, `scanLat Decimal? @map("scan_lat") @db.Decimal(9, 6)`, `scanLng Decimal? @map("scan_lng") @db.Decimal(9, 6)`, `distanceMeters Decimal? @map("distance_meters") @db.Decimal(8, 2)`, `wifiBssidHmac String? @map("wifi_bssid_hmac") @db.Char(64)`, `wifiHmacKeyVersion Int? @map("wifi_hmac_key_version") @db.SmallInt`, `riskScore Int @default(0) @map("risk_score") @db.SmallInt`, `riskFlags Json? @map("risk_flags")`, `attemptedAt DateTime @default(now()) @map("attempted_at") @db.Timestamptz(6)`.
- **Relations & FKs:** `Institution(id)` (`Restrict`), `LectureSession(institutionId, id)` (`Restrict`), `StudentProfile(institutionId, id)` (`Restrict`), `AttendanceQrToken?(institutionId, lectureSessionId, id)` (`SetNull` column-scoped per G2), `UserDevice?(id)` (`SetNull`).
- **Indexes:** `@@index([institutionId, lectureSessionId, outcome, attemptedAt(sort: Desc)])`, `@@index([institutionId, studentProfileId, attemptedAt(sort: Desc)])`.
- **Checks:** `CHECK (risk_score BETWEEN 0 AND 100)`.

### 2.18 `InstitutionWifiAp` (`@@map("institution_wifi_aps")`)
- **Fields:** `id String @id @db.Uuid`, `institutionId String @map("institution_id") @db.Uuid`, `departmentId String? @map("department_id") @db.Uuid`, `buildingName String? @map("building_name") @db.VarChar(100)`, `roomCode String? @map("room_code") @db.VarChar(50)`, `label String @db.VarChar(100)`, `bssidHmac String @map("bssid_hmac") @db.Char(64)`, `hmacKeyVersion Int @default(1) @map("hmac_key_version") @db.SmallInt`, `isActive Boolean @default(true) @map("is_active")`, `createdByUserId String @map("created_by_user_id") @db.Uuid`, `createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)`, `updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)`.
- **Relations & FKs:** `Institution(id)`, `Department?(institutionId, id)`, `User(id)` (all `Restrict`).
- **Indexes:** Partial unique `uq_wifi_ap_bssid_active ON institution_wifi_aps (institution_id, hmac_key_version, bssid_hmac) WHERE is_active = TRUE`, `@@index([institutionId, isActive, buildingName])`.
- **Checks:** `CHECK (char_length(bssid_hmac) = 64 AND hmac_key_version >= 1)`.

### 2.19 `NotificationPreference` (`@@map("notification_preferences")`)
- **Fields:** `id String @id @db.Uuid`, `institutionId String @map("institution_id") @db.Uuid`, `userId String @map("user_id") @db.Uuid`, `eventCategory String @map("event_category") @db.VarChar(60)`, `inAppEnabled Boolean @default(true) @map("in_app_enabled")`, `emailEnabled Boolean @default(true) @map("email_enabled")`, `pushEnabled Boolean @default(true) @map("push_enabled")`, `smsEnabled Boolean @default(false) @map("sms_enabled")`, `quietHoursStart String? @map("quiet_hours_start") @db.VarChar(5)`, `quietHoursEnd String? @map("quiet_hours_end") @db.VarChar(5)`, `updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)`.
- **Relations & FKs:** `Institution(id)` (`Restrict`), `User(id)` (`Cascade`).
- **Keys & Indexes:** `@@unique([institutionId, userId, eventCategory])`.

### 2.20 `EnrollmentMovementLog` (`@@map("enrollment_movement_logs")`)
- **Fields:** `id String @id @db.Uuid`, `institutionId String @map("institution_id") @db.Uuid`, `academicYearId String @map("academic_year_id") @db.Uuid`, `studentEnrollmentId String @map("student_enrollment_id") @db.Uuid`, `fromDivisionId String @map("from_division_id") @db.Uuid`, `toDivisionId String @map("to_division_id") @db.Uuid`, `fromBatchId String? @map("from_batch_id") @db.Uuid`, `toBatchId String? @map("to_batch_id") @db.Uuid`, `fromRollNumber String @map("from_roll_number") @db.VarChar(30)`, `toRollNumber String @map("to_roll_number") @db.VarChar(30)`, `reason String @db.VarChar(500)`, `movedByUserId String @map("moved_by_user_id") @db.Uuid`, `movedAt DateTime @default(now()) @map("moved_at") @db.Timestamptz(6)`.
- **Relations, Keys & Triggers:** Covered fully in G3 above (strictly append-only via trigger).

### 2.21 `AsyncJobRecord` (`@@map("async_job_records")`)
- **Fields:** `id String @id @db.Uuid`, `institutionId String @map("institution_id") @db.Uuid`, `requestedByUserId String @map("requested_by_user_id") @db.Uuid`, `jobType AsyncJobType @map("job_type")`, `bullJobId String? @map("bull_job_id") @db.VarChar(160)`, `status AsyncJobStatus @default(QUEUED)`, `totalItems Int @default(0) @map("total_items")`, `processedItems Int @default(0) @map("processed_items")`, `errorCount Int @default(0) @map("error_count")`, `inputFileAssetId String? @map("input_file_asset_id") @db.Uuid`, `outputFileAssetId String? @map("output_file_asset_id") @db.Uuid`, `errorSummary Json? @map("error_summary")`, `startedAt DateTime? @map("started_at") @db.Timestamptz(6)`, `completedAt DateTime? @map("completed_at") @db.Timestamptz(6)`, `createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)`, `updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)`.
- **Relations & FKs:** `Institution(id)` (`Restrict`), `User(id)` (`Restrict`), `inputFile FileAsset?(institutionId, id)` (`Restrict`), `outputFile FileAsset?(institutionId, id)` (`Restrict`) — requires `@@unique([institutionId, id])` on `FileAsset`.
- **Keys & Indexes:** `@@unique([institutionId, id])`, `@@index([institutionId, requestedByUserId, createdAt(sort: Desc)])`, `@@index([status, createdAt])`.
- **Checks:** `CHECK (total_items >= 0 AND processed_items >= 0 AND error_count >= 0)`.

---

## 3. Complete 23-Enum Inventory (22 New Enums + 1 Expanded Enum)

| # | Enum Name | Values | Change Type | Consuming Model(s) |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `OutboxEventStatus` | `PENDING`, `PROCESSING`, `PUBLISHED`, `FAILED_RETRY`, `DEAD_LETTER` | New | `OutboxEvent` |
| 2 | `AuthSecurityTokenType` | `EMAIL_VERIFICATION`, `PASSWORD_RESET`, `PHONE_OTP`, `MFA_CHALLENGE` | New | `AuthSecurityToken` |
| 3 | `MfaFactorType` | `TOTP` | New | `UserMfaFactor` |
| 4 | `SessionRevocationReason` | `ROTATED`, `USER_LOGOUT`, `USER_LOGOUT_ALL`, `TOKEN_REUSE_DETECTED`, `PASSWORD_CHANGED`, `ADMIN_SUSPENDED`, `DEVICE_REVOKED`, `EXPIRED` | New | `AuthSession` |
| 5 | `FileUploadStatus` | `INITIATED`, `UPLOADED`, `EXPIRED` | New | `FileAsset` |
| 6 | `FileCategory` | Existing (`ASSIGNMENT_MATERIAL`, `SUBMISSION_DOCUMENT`, `COURSE_RESOURCE`, `OTHER`) + `EVENT_POSTER`, `ANNOUNCEMENT_ATTACHMENT`, `ACTIVITY_CERTIFICATE`, `REPORT_EXPORT`, `BULK_IMPORT`, `PROFILE_AVATAR`, `ATTENDANCE_EVIDENCE` | Expanded | `FileAsset` |
| 7 | `AttendanceCorrectionCategory` | `TEACHER_ERROR`, `MEDICAL_LEAVE`, `ON_DUTY_EVENT`, `TECHNICAL_SCAN_ISSUE`, `OTHER` | New | `AttendanceCorrectionRequest` |
| 8 | `AttendanceScanOutcome` | `ACCEPTED`, `REJECTED_EXPIRED_QR`, `REJECTED_INVALID_QR`, `REJECTED_REPLAY`, `REJECTED_DEVICE_CONFLICT`, `REJECTED_NOT_ENROLLED`, `REJECTED_LOCKED`, `FLAGGED_RISK_SIGNAL` | New | `AttendanceScanAttempt` |
| 9 | `CalendarEventType` | `HOLIDAY`, `EXAM_DAY`, `EVENT`, `WORKING_OVERRIDE` | New | `AcademicCalendarEvent` |
| 10 | `TimetableExceptionType` | `CANCELLED`, `SUBSTITUTED`, `RESCHEDULED` | New | `TimetableException` |
| 11 | `SyllabusProgressStatus` | `NOT_STARTED`, `IN_PROGRESS`, `COMPLETED`, `SKIPPED` | New | `OfferingSyllabusProgress` |
| 12 | `AnnouncementCategory` | `GENERAL`, `ACADEMIC`, `EXAMINATION`, `EVENT`, `URGENT`, `PLACEMENT` | New | `Announcement` |
| 13 | `AnnouncementAudienceScope` | `INSTITUTION`, `DEPARTMENT`, `ACADEMIC_CLASS`, `DIVISION`, `SUBJECT_OFFERING`, `ROLE_SPECIFIC` | New | `Announcement` |
| 14 | `AnnouncementStatus` | `DRAFT`, `SCHEDULED`, `PUBLISHED`, `ARCHIVED` | New | `Announcement` |
| 15 | `ActivityCategory` | `TECHNICAL`, `CULTURAL`, `SPORTS`, `NSS_NCC`, `WORKSHOP`, `SEMINAR`, `CLUB`, `OTHER` | New | `ExtracurricularActivity` |
| 16 | `ActivityStatus` | `DRAFT`, `PUBLISHED`, `REGISTRATION_OPEN`, `REGISTRATION_CLOSED`, `ONGOING`, `COMPLETED`, `CANCELLED` | New | `ExtracurricularActivity` |
| 17 | `ActivityRegistrationStatus` | `REGISTERED`, `WAITLISTED`, `CANCELLED`, `REJECTED` | New | `ActivityRegistration` |
| 18 | `ActivityAttendanceStatus` | `PENDING`, `ATTENDED`, `ABSENT` | New | `ActivityRegistration` |
| 19 | `ActivityParticipationRole` | `PARTICIPANT`, `VOLUNTEER`, `ORGANIZER`, `WINNER` | New | `ActivityRegistration` |
| 20 | `ResultBatchTransitionAction` | `CREATED`, `SUBMITTED`, `RETURNED_FOR_REVISION`, `PRIMARY_APPROVED`, `SECONDARY_APPROVED`, `PUBLISHED`, `LOCKED`, `REOPENED_FOR_CORRECTION`, `REPUBLISHED` | New | `ResultPublicationHistory` |
| 21 | `ResultCorrectionType` | `MARKS_REVISION`, `ABSENT_CORRECTION`, `WITHHOLD_TOGGLE`, `GRACE_MARKS`, `REVALUATION` | New | `ResultCorrectionRequest` |
| 22 | `ResultCorrectionStatus` | `PENDING`, `APPROVED_L1`, `APPROVED`, `REJECTED`, `APPLIED` | New | `ResultCorrectionRequest` |
| 23 | `AsyncJobType` & `AsyncJobStatus` *(Note: two separate enums if counted distinctly; listed clearly below — total 23 new + 1 expanded)* | `AsyncJobType`: `STUDENT_CSV_IMPORT`, `STAFF_CSV_IMPORT`, `REPORT_EXPORT_CSV`, `REPORT_EXPORT_PDF`, `DATA_RETENTION_SWEEP`<br>`AsyncJobStatus`: `QUEUED`, `PROCESSING`, `COMPLETED`, `PARTIAL_SUCCESS`, `FAILED` | New | `AsyncJobRecord` |

*(Count note: 22 brand-new enums if counting `AsyncJobType` + `AsyncJobStatus` = 23 brand-new enums + 1 expanded `FileCategory` = **24 enum changes total**; zero ambiguity!)*

---

## 4. Updated Relationship & Foreign-Key Map (New & Modified FKs)

| Child Model | Parent Model | FK Columns -> Referenced Columns | onDelete / onUpdate |
| :--- | :--- | :--- | :--- |
| `AttendanceRecord` | `AttendanceQrToken` | `(institutionId, lectureSessionId, qrTokenId) -> (institutionId, lectureSessionId, id)` | `SetNull (qr_token_id)` / `Cascade` |
| `AttendanceScanAttempt` | `AttendanceQrToken` | `(institutionId, lectureSessionId, qrTokenId) -> (institutionId, lectureSessionId, id)` | `SetNull (qr_token_id)` / `Cascade` |
| `AttendanceCorrectionRequest` | `Department` | `(institutionId, approvingDepartmentId) -> (institutionId, id)` | `Restrict` / `Cascade` |
| `ParentStudentLink` | `User` (`revokedBy`) | `(revokedByUserId) -> (id)` | `Restrict` / `Cascade` |
| `GradingScheme` | `User` (`formulaValidatedBy`) | `(formulaValidatedByUserId) -> (id)` | `Restrict` / `Cascade` |
| `FileAsset` | `AssignmentSubmissionVersion`, `AttendanceCorrectionRequest`, `Announcement`, `ExtracurricularActivity` | `(institutionId, <fkId>) -> (institutionId, id)` | `Restrict` / `Cascade` |
| `AssignmentSubmissionVersion` | `AssignmentSubmission` | `(institutionId, submissionId) -> (institutionId, id)` | `Restrict` / `Cascade` |
| `TimetableSlot` | `SubjectOffering`, `StaffProfile` | `(institutionId, academicTermId, subjectOfferingId)`, `(institutionId, staffProfileId)` | `Restrict` / `Cascade` |
| `TimetableException` | `TimetableSlot`, `StaffProfile` | `(institutionId, timetableSlotId)`, `(institutionId, substituteStaffId)` | `Restrict` / `Cascade` |
| `LectureSession` | `TimetableSlot`, `CurriculumTopic` | `(institutionId, timetableSlotId)`, `(institutionId, curriculumTopicId)` | `Restrict` / `Cascade` |
| `CurriculumUnit` -> `CurriculumTopic` -> `OfferingSyllabusProgress` | `Subject` / `SubjectOffering` | `(institutionId, <parentId>)` | `Restrict` / `Cascade` |
| `Announcement` -> `AnnouncementTarget` | `Institution`, `Department`, `AcademicClass`, `Division`, `SubjectOffering` | `(institutionId, announcementId)` (`Cascade` on draft target replace), target refs (`Restrict`) | `Cascade` (from Announcement) / `Restrict` |
| `ExtracurricularActivity` -> `ActivityRegistration` | `Institution`, `StudentProfile`, `StaffProfile` | `(institutionId, activityId)`, `(institutionId, studentProfileId)` | `Restrict` / `Cascade` |
| `ResultPublicationHistory`, `ResultCorrectionRequest` | `ResultBatch`, `StudentResult`, `StudentComponentMark` | `(institutionId, resultBatchId)`, `(institutionId, studentResultId)`, `(institutionId, studentComponentMarkId)` | `Restrict` / `Cascade` |
| `EnrollmentMovementLog` | `StudentEnrollment`, `Division`, `DivisionBatch` | `(institutionId, studentEnrollmentId)`, `(institutionId, academicYearId, from/toDivisionId[, from/toBatchId])` | `Restrict` / `Cascade` |
| `AsyncJobRecord` | `FileAsset` (`inputFile`, `outputFile`) | `(institutionId, inputFileAssetId)`, `(institutionId, outputFileAssetId)` | `Restrict` / `Cascade` |
| `NotificationDelivery` | `Notification` | `(notificationId) -> (id)` + DB trigger enforcing `institutionId IS NOT DISTINCT FROM` | `Cascade` / `Cascade` |
| `OutboxEvent` | `Institution` | `(institutionId) -> (id)` | `Restrict` / `Cascade` |

---

## 5. PostgreSQL-Specific SQL Requirements (Companion Migration DDL)

1. **Extension:** `CREATE EXTENSION IF NOT EXISTS btree_gist;` (for timetable exclusion constraints).
2. **Partial & Functional Unique Indexes:** All 15 `G1` indexes + existing `DATABASE_DESIGN.md §5` partial indexes (`uq_academic_year_current`, `uq_academic_term_current`, `uq_offering_*`, `uq_attendance_device_per_lecture`, `uq_*_legacy`) + `uq_acr_one_pending_per_record`, `uq_wifi_ap_bssid_active`, `uq_activity_cert_number`, `uq_lecture_timetable_date`.
3. **Column-Specific FK Action (PostgreSQL 16):** Rewrite generated `attendance_records` and `attendance_scan_attempts` QR FKs to `ON DELETE SET NULL (qr_token_id) ON UPDATE CASCADE`.
4. **Exclusion Constraints:** 3 `EXCLUDE USING gist` overlap locks on `timetable_slots` (`is_active = TRUE`).
5. **CHECK Constraints:** Updated `chk_users_contact`, `chk_file_exclusive_arc`, `chk_file_clean_verified`, `chk_parent_link_revoked_audit`, `chk_auth_session_revoked_reason`, `chk_grading_formula_validated`, `chk_notification_tenant_boundary`, `chk_timetable_bounds`, `chk_outbox_bounds`, `chk_acr_decision_audit`, `chk_result_correction_maker_checker`.
6. **Triggers:**
   - Existing (`prevent_audit_log_mutation`, `prevent_parent_self_link`, `verify_component_mark_offering`).
   - New: `prevent_enrollment_movement_mutation`, `prevent_result_pub_history_mutation`, `verify_submission_marks_within_max`, `prevent_assignment_max_marks_underflow`, `verify_attendance_correction_integrity`, `verify_result_batch_integrity`, `verify_term_summary_validated_scheme`, `verify_syllabus_progress_same_subject`, `verify_notification_tenant_integrity`.

---

## 6. Prisma Compatibility Assessment (Prisma 7.8.0)

| Feature | Prisma 7.8.0 Native Support | Compatibility & Mitigation Plan |
| :--- | :--- | :--- |
| **Pure Predicate Partial Indexes** (`WHERE deleted_at IS NULL`, etc.) | Supported via `previewFeatures = ["partialIndexes"]` | Use `partialIndexes` preview OR manage uniformly in initial `--create-only` SQL with diff gate; verify zero shadow-DB drift in Phase 0 Step 6. |
| **Functional Indexes** (`LOWER(email)`, `LOWER(domain)`) | Not representable in `schema.prisma` | Must live in migration SQL; always run `prisma migrate dev --create-only` and guard against accidental auto-generated `DROP INDEX`. |
| **Column-Specific `ON DELETE SET NULL (qr_token_id)`** | PSL emits multi-column `ON DELETE SET NULL` | Edit migration #1 DDL to `(qr_token_id)`. Verify `prisma migrate diff` in Step 6; if Prisma detects `confdelsetcols` drift, fall back cleanly to single-column `qrTokenId -> id onDelete: SetNull` + DB trigger. |
| **`EXCLUDE USING gist` & PL/pgSQL Triggers & `CHECK`s** | Not representable in `schema.prisma` | Appended in `--create-only` SQL; ignored safely by Prisma Client runtime queries; protected by `--create-only` review gate. |
| **Prisma Client `findUnique` Impact (G1)** | Removing `@unique` removes `findUnique({ where: { email } })` | Auth/User services use `findFirst({ where: { email: normalized, deletedAt: null } })` or parameterized `LOWER(email)` queries backed by `uq_users_email_active`. |

---

## 7. Migration-Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
| :--- | :---: | :---: | :--- |
| **Shadow-DB Drift Dropping Companion Indexes/Triggers** | Medium | High | Strictly require `npx prisma migrate dev --create-only` + CI SQL diff check banning unexpected `DROP INDEX` / `DROP TRIGGER` / `DROP CONSTRAINT`. |
| **`ON DELETE SET NULL` Nulling `institution_id` on `AttendanceRecord`** | High if unedited | Fatal runtime error | Rewrite migration #1 FK to `ON DELETE SET NULL (qr_token_id)` AND run automated PG16 `DELETE FROM attendance_qr_tokens` verification test in Phase 0. |
| **`btree_gist` Extension Permission Failure in Managed DB** | Low | Medium | Confirm `btree_gist` superuser/allowlist availability in Docker PG16 & target RDS/cloud Postgres during Phase 0 setup. |
| **Exclusive-Arc `CHECK` Violation on Versioned Submissions** | Medium if miswired | High | Application service attaches submission files strictly to `submissionVersionId` (`submissionId = NULL`), covered by integration tests. |
| **PgBouncer / Pooled RLS Context Leakage** | Low | Critical | Always apply `set_config('app.current_institution_id', $1, true)` (`is_local = true`) inside `$transaction`. |

---

## 8. Critical Constraint & Delete-Policy Test Cases (Phase 0 / Integration Suite)

1. **G1 Soft-Delete & Email Case Test:** Create `alice@college.edu` -> attempting `Alice@college.edu` fails (`23505` on `uq_users_email_active`); soft-delete user -> creating new `alice@college.edu` succeeds; attempting restore of old user while new active user exists returns `409`; revoking and re-granting `TEACHER` `MembershipRole` creates 2 historical rows cleanly.
2. **G2 Real PostgreSQL QR Token Deletion Test:** Insert `AttendanceQrToken` + `AttendanceRecord` referencing `(institutionId, lectureSessionId, qrTokenId)` -> run `DELETE FROM attendance_qr_tokens WHERE id = ...` directly in PostgreSQL 16 -> verify `AttendanceRecord` survives with `qr_token_id IS NULL`, `institution_id` intact, `lecture_session_id` intact, and `qr_token_sequence_no` preserved.
3. **G3 Immutable Transfer Test:** Record `EnrollmentMovementLog` for Div A -> Div B transfer -> attempt `UPDATE`/`DELETE` on `enrollment_movement_logs` -> fails via trigger; verify existing `SubjectEnrollment` remains valid.
4. **G4/G9 Escalated Maker-Checker Triggers:** HOD submits `AttendanceCorrectionRequest` or `ResultBatch` (`escalatedToPrincipal = true`) -> attempting review by self OR by `approving_department.hod_staff_id` fails at DB trigger level; review by independent `PRINCIPAL` succeeds.
5. **G6 Parent Revocation `RESTRICT` Test:** Revoke `ParentStudentLink` (`revokedByUserId`, `revokedBySnapshot`, `revokedAt`, `revocationReason`) -> attempt deleting revoking `User` fails (`23503 RESTRICT`); scrubbing `User` PII (`email = NULL, phone = NULL, deleted_at = now()`) succeeds cleanly (`chk_users_contact` updated).
6. **G7 File Lifecycle & Exclusive Arc Test:** Attempt updating `FileAsset.scanStatus = 'CLEAN'` with `checksumSha256 = NULL` -> rejected by `CHECK`; attempt attaching one `FileAsset` to both `submissionId` and `submissionVersionId` -> rejected by `chk_file_exclusive_arc`.
7. **G10 Bidirectional Assignment Marks Test:** Create assignment (`maxMarks = 100`), grade student (`85`) -> attempt grading another student `105` fails (`verify_submission_marks_within_max`); attempt `UPDATE assignments SET max_marks = 80` fails (`prevent_assignment_max_marks_underflow`); `UPDATE assignments SET max_marks = 90` succeeds.
8. **G11 Timetable Exclusion & Platform Notification Isolation Test:** Insert overlapping active `TimetableSlot` for same teacher/room/offering -> rejected by `EXCLUDE USING gist` (`23P01`); attempt inserting `Notification` with `institutionId = NULL` and `eventType = 'RESULT_PUBLISHED'` fails `chk_notification_tenant_boundary`; attempt `institutionId = NULL` targeting non-platform student fails `verify_notification_tenant_integrity`.
