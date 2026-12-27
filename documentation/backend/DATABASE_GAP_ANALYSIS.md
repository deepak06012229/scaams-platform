# SCAAMS 2.0 — Database Schema Gap Analysis & Proposed Extensions

> **Organization:** EditoLabs  
> **Reviewed Baseline:** [schema.prisma](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/prisma/schema.prisma) (43 models, 46 enums) | [DATABASE_DESIGN.md](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/docs/architecture/DATABASE_DESIGN.md)  
> **Full Formal Change Register:** [SCHEMA_CHANGE_REGISTER.md](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/documentation/backend/SCHEMA_CHANGE_REGISTER.md)  
> **IMPORTANT:** `prisma/schema.prisma` has **NOT** been modified and no migrations have been generated. All proposals await explicit schema approval.

---

## 1. Executive Summary & Classification

The existing `prisma/schema.prisma` establishes an exceptionally strong multi-tenant academic foundation: UUID primary keys, UTC `Timestamptz(6)` timestamps, composite `(institution_id, id)` tenant isolation FKs, `ON DELETE RESTRICT` academic preservation, Term vs Curriculum Semester separation, optional `DivisionBatch` & `SubjectEnrollment` support, dynamic QR attendance, private `FileAsset` metadata, component-wise grading, `RetentionPolicy`, `LegalHold`, and immutable `AuditLog` triggers.

However, a rigorous line-by-line architecture audit identified **four distinct categories**:
1. **Functionality already well-supported by the existing 43 models.**
2. **11 subtle schema defects, relation conflicts, and index/constraint gaps (`G1`–`G11`) inside existing models** that would cause runtime bugs or prevent historical preservation if left unchanged.
3. **21 new models (plus targeted enum/column additions)** required to deliver all features requested in the SCAAMS 2.0 specification—including a **PostgreSQL-backed Transactional Outbox (`OutboxEvent`)**, auth tokens/MFA, submission versions, timetable, curriculum syllabus/progress, announcements, extracurricular activities, result publication history & corrections, attendance scan attempts & campus Wi-Fi APs, notification preferences, enrollment movement logs, and async job tracking.
4. **Clear separation between PostgreSQL-enforced rules vs backend service-enforced rules.**

---

## 2. Existing Functionality Supported by Current Schema (No New Tables Needed)

| Domain | Supported Models in Current `schema.prisma` | Assessment |
| :--- | :--- | :--- |
| **Multi-Institution & Platform Admin** | `Institution`, `PlatformRoleAssignment`, `InstitutionMembership`, `MembershipRole`, `InstitutionInvitation` | Solid tenancy & multi-role separation (`PLATFORM_ADMIN` isolated from college roles). |
| **Academic Structure** | `Department`, `AcademicYear`, `AcademicTerm`, `CurriculumSemester`, `AcademicClass`, `Division`, `DivisionBatch`, `Subject`, `SubjectOffering`, `SubjectTeacher`, `SubjectEnrollment` | Clean separation of calendar terms (`Odd`/`Even`) vs curriculum levels (`Sem 1–8`), plus core/batch/elective scopes. |
| **People & Verified Parents** | `StudentProfile`, `StaffProfile`, `StudentEnrollment`, `ParentStudentLink` | Verified invitation/import parent linking + granular visibility flags + `canDownloadSubmissionFiles = false` default. |
| **Core Attendance & QR** | `LectureSession`, `AttendanceQrToken`, `AttendanceRecord`, `AttendanceCorrectionRequest` | Supports rotating QR tokens, device binding, audited device exceptions, optional risk signals, and post-lock corrections. |
| **Resources & Basic Assignments** | `CourseResource`, `Assignment`, `AssignmentSubmission`, `FileAsset` | Private S3 metadata, magic-byte MIME tracking, SHA-256, malware `scanStatus`, exclusive arc attachment. |
| **Grading & Results Core** | `GradingScheme`, `SubjectAssessmentComponent`, `ExamCycle`, `ResultBatch`, `StudentResult`, `StudentComponentMark`, `StudentTermSummary` | Component-wise marks, Class/Subject Dept split, Principal escalation flag, `isWithheld` controls, SGPA/CGPA readiness. |
| **Notifications & Compliance** | `Notification`, `NotificationDelivery`, `RetentionPolicy`, `LegalHold`, `AuditLog` | Multi-channel delivery tracking, legal-hold-aware retention rules, immutable audit trails. |

---

## 3. Subtle Bugs, Constraint Mismatches & Gaps in Existing `schema.prisma`

These existing-model issues should be fixed before generating the initial PostgreSQL migration:

| # | Existing Model / Relation | Observed Issue / Conflict | Required Fix & Justification |
| :-: | :--- | :--- | :--- |
| **G1** | `Institution`, `User`, `MembershipRole`, `PlatformRoleAssignment`, `SubjectTeacher`, `Department`, `AcademicClass`, `Subject`, `StudentProfile`, `StaffProfile` | **`@@unique` vs Partial Unique Index Conflict:** `schema.prisma` declares standard Prisma `@unique` / `@@unique` constraints on fields like `MembershipRole(institutionId, membershipId, role)`, `PlatformRoleAssignment(userId, role)`, `SubjectTeacher(institutionId, subjectOfferingId, staffProfileId)`, `User.email`, `Department.code`, `StudentProfile.admissionNumber`. Meanwhile `DATABASE_DESIGN.md §5` adds partial unique indexes (`WHERE deleted_at IS NULL` or `WHERE revoked_at IS NULL` / `WHERE unassigned_at IS NULL`). If Prisma emits the non-partial `UNIQUE` constraint, **you cannot re-grant a revoked role, re-assign an unassigned teacher, or reuse a soft-deleted code/email**, AND `User.email @unique` remains case-sensitive in Postgres! | Remove non-partial `@@unique` / `@unique` on soft-deletable/revokable historical keys in `schema.prisma` (keeping `@@index` for lookup performance) and rely strictly on the companion PostgreSQL partial & functional (`LOWER(email)`) unique indexes in the migration SQL. |
| **G2** | `AttendanceRecord.qrToken` | **Retention Purge Conflict (`onDelete: Restrict`):** `AttendanceRecord.qrToken` specifies `onDelete: Restrict`, yet `RetentionDataCategory.ATTENDANCE_QR_TOKENS` exists to purge high-volume expired QR tokens earlier than permanent `AttendanceRecord`s. Plain composite `ON DELETE SET NULL` would attempt to null `institution_id` and `lecture_session_id` too! | Add `qrTokenSequenceNo` snapshot and set `onDelete: SetNull` paired with PostgreSQL 16 column-specific `ON DELETE SET NULL (qr_token_id)` (preserving `institution_id` and `lecture_session_id`; see zero-drift fallback in [SCHEMA_CHANGE_REGISTER.md](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/documentation/backend/SCHEMA_CHANGE_REGISTER.md#g2--attendance-qr-token-retention-on-delete-set-null-qr_token_id)). |
| **G3** | `StudentEnrollment` | **Mid-Term Division Transfer History Blocked:** `@@unique([institutionId, academicTermId, studentProfileId])` permits only ONE row per student per term. Updating the row in place erases previous division/batch/roll history. | Keep single `StudentEnrollment` row per term (preserving `SubjectEnrollment` composite FKs intact) and add strictly immutable `EnrollmentMovementLog` (`BEFORE UPDATE OR DELETE` trigger) recording every division/batch/roll transfer. |
| **G4** | `AttendanceCorrectionRequest` | **Missing HOD Escalation & Evidence Fields:** Unlike `ResultBatch`, `AttendanceCorrectionRequest` lacks `approvingDepartmentId` and `escalatedToPrincipal`, plus `correctionCategory` and evidence attachments (`FileAsset`). | Add `approvingDepartmentId`, `escalatedToPrincipal`, `correctionCategory`, `FileAsset.attendanceCorrectionId` exclusive-arc evidence, `uq_acr_one_pending_per_record`, and DB trigger enforcing genuine independent approval on escalations. |
| **G5** | `LectureSession.requireWifiSignal` | **Missing Campus Wi-Fi BSSID Allowlist:** `LectureSession` has `requireWifiSignal Boolean` and `AttendanceRecord` stores network BSSID identifiers, but there is NO allowlist table and plain SHA-256 MAC hashing is vulnerable to offline brute force. | Add `InstitutionWifiAp` model storing **keyed HMAC-SHA256** (`bssidHmac` + `hmacKeyVersion`, never raw BSSIDs) and align `AttendanceRecord` / `AttendanceScanAttempt` to `wifiBssidHmac` + `wifiHmacKeyVersion` (strictly an optional risk signal). |
| **G6** | `ParentStudentLink` | **Missing Revocation Metadata:** Model has `verifiedByUserId` and `verifiedAt` but lacks `revokedByUserId`, `revokedAt`, and `revocationReason` (and `SetNull` would violate a mandatory `CHECK`). | Add `revokedByUserId` (`onDelete: Restrict`), `revokedBySnapshot` (immutable actor snapshot), `revokedAt`, and `revocationReason` + `CHECK` constraint when `verificationStatus = 'REVOKED'`. |
| **G7** | `FileAsset` | **Pre-Signed Upload Lifecycle & Checksum Chicken-and-Egg:** `checksumSha256` is non-null `@db.Char(64)`, `FileAsset` has no `uploadStatus` (`INITIATED` -> `UPLOADED` -> `EXPIRED`), and `FileCategory` lacks new event/report/evidence categories. | Add `uploadStatus`, `uploadedAt`, make `checksumSha256` nullable until server scan worker verifies S3 stream, expand `FileCategory`, extend exclusive arc (`submissionVersionId`, `attendanceCorrectionId`, `announcementId`, `activityId`), and require server-verified checksum + MIME + ClamAV before `CLEAN`. |
| **G8** | `AuthSession` & `User` | **Refresh Token Reuse Detection & Forced Password Change:** `AuthSession` lacks `tokenFamilyId`, `parentSessionId`, and `revocationReason` required to detect stolen refresh-token replay across rotations. `User` lacks `mustChangePassword` and `mfaEnabled` summary flags. | Add `tokenFamilyId`, `parentSessionId`, `revocationReason`, `mfaVerifiedAt` on `AuthSession`; add `mustChangePassword`, `mfaEnabled` on `User` alongside `AuthSecurityToken` and `UserMfaFactor`. |
| **G9** | `ResultBatch` & `StudentTermSummary` | **Department & Formula Validation Gaps:** No column or DB trigger verifies `ResultBatch.subjectDepartmentId === Subject.departmentId`, enforces independent review on escalated HOD batches, or blocks SGPA/CGPA on unvalidated `GradingScheme` formulas. | Add `isFormulaValidated`, `formulaValidatedByUserId`, `formulaValidatedAt` on `GradingScheme` + PostgreSQL integrity triggers on `result_batches` and `student_term_summaries` + `ResultPublicationHistory` & `ResultCorrectionRequest`. |
| **G10** | `AssignmentSubmission` | **Bidirectional Max Marks Enforcement:** `chk_submission_marks` only checks `marks_obtained >= 0`, not `<= assignment.max_marks` or reducing `assignment.max_marks` below already-awarded scores. | Add bidirectional PostgreSQL triggers (`verify_submission_marks_within_max` on submissions/versions AND `prevent_assignment_max_marks_underflow` on `assignments`). |
| **G11** | `LectureSession` & `Notification` | **Timetable Linkage, Notification Tenant Boundary & Hot-Path Indexes:** `LectureSession` lacks optional `timetableSlotId`/`curriculumTopicId`; platform-level notifications need strict DB isolation; hot queries need justified indexes. | Add nullable `timetableSlotId` & `curriculumTopicId` on `LectureSession`, strict `PLATFORM_%` DB isolation on nullable `Notification`/`NotificationDelivery`, `btree_gist` timetable exclusions, and query-justified indexes. |

---

## 4. Proposed New Models (Complete Gap Coverage)

Every new model maintains strict multi-tenant composite FKs `(institutionId, parentId)` where institution-owned, `UUIDv7` primary keys, `Timestamptz(6)` timestamps, and `ON DELETE RESTRICT` historical preservation:

### 4.1 Security Tokens & Optional MFA (`AuthModule`)
1. **`AuthSecurityToken`** (`auth_security_tokens`)
   - **Purpose:** Stores single-use expiring SHA-256 hashes for `EMAIL_VERIFICATION`, `PASSWORD_RESET`, `PHONE_OTP`, and `MFA_CHALLENGE` (replaces ad-hoc Redis-only tokens so token consumption & rate abuse are durably audited).
   - **Key Fields:** `id`, `userId`, `tokenType` (`AuthSecurityTokenType`), `tokenHash` (`@unique @db.Char(64)`), `targetIdentifier` (email/phone snapshot), `attemptCount` (for OTPs), `expiresAt`, `consumedAt`, `requestedIp`, `createdAt`.
2. **`UserMfaFactor`** (`user_mfa_factors`)
   - **Purpose:** Supports optional (or policy-required for `PRINCIPAL`, `HOD`, `PLATFORM_ADMIN`) TOTP MFA + single-use backup codes.
   - **Key Fields:** `id`, `userId`, `factorType` (`TOTP`), `encryptedSecret` (AES-256-GCM ciphertext), `backupCodeHashes` (JSON array of hashed single-use codes), `isEnabled`, `verifiedAt`, `lastUsedStep` (replay guard), `createdAt`, `updatedAt`.

### 4.2 Assignment Submission Versioning (`AssignmentsModule`)
3. **`AssignmentSubmissionVersion`** (`assignment_submission_versions`)
   - **Purpose:** Preserves immutable history of every student submission/resubmission (`attemptCount = 1, 2, ...`), attached files (`FileAsset.submissionVersionId`), submission timestamps, late flags, and teacher feedback/grades per revision cycle.
   - **Key Fields:** `id`, `institutionId`, `submissionId`, `versionNumber`, `submissionText`, `submissionUrl`, `submittedAt`, `isLate`, `statusSnapshot` (`SubmissionStatus`), `marksObtained`, `feedback`, `gradedByStaffId`, `gradedAt`, `createdAt`.
   - **Constraints:** `@@unique([institutionId, id])`, `@@unique([institutionId, submissionId, versionNumber])`, `CHECK (version_number >= 1)`.

### 4.3 Timetable, Calendar Holidays & Lecture Generation (`TimetableModule`)
4. **`AcademicCalendarEvent`** (`academic_calendar_events`)
   - **Purpose:** Tracks institution/department holidays, examination blocks, and special working Saturdays so timetable generation and attendance analytics know non-instructional dates.
   - **Key Fields:** `id`, `institutionId`, `academicYearId`, `academicTermId?`, `departmentId?`, `title`, `eventDate`, `eventType` (`HOLIDAY | EXAM_DAY | EVENT | WORKING_OVERRIDE`), `blocksRegularLectures`, `createdByUserId`, `createdAt`.
5. **`TimetableSlot`** (`timetable_slots`)
   - **Purpose:** Recurring weekly schedule per `(academicTermId, subjectOfferingId, dayOfWeek, startTime, endTime, roomCode)`.
   - **Key Fields:** `id`, `institutionId`, `academicTermId`, `subjectOfferingId`, `staffProfileId`, `dayOfWeek` (`1..7`), `startTime` (`@db.Time`), `endTime` (`@db.Time`), `roomCode`, `sessionType` (`LectureSessionType`), `effectiveFrom`, `effectiveTo`, `isActive`, `createdAt`, `updatedAt`.
   - **Constraints:** `CHECK (day_of_week BETWEEN 1 AND 7 AND end_time > start_time AND effective_to >= effective_from)`. Service + optional PostgreSQL `EXCLUDE USING gist` range check blocks double-booked rooms, teachers, or divisions.
6. **`TimetableException`** (`timetable_exceptions`)
   - **Purpose:** Single-date cancellations, room shifts, or substitute teacher assignments overriding a `TimetableSlot`.
   - **Key Fields:** `id`, `institutionId`, `timetableSlotId`, `exceptionDate`, `exceptionType` (`CANCELLED | SUBSTITUTED | RESCHEDULED`), `substituteStaffId?`, `newRoomCode?`, `newStartTime?`, `newEndTime?`, `reason`, `approvedByUserId`, `createdAt`.

### 4.4 Curriculum Units & Syllabus Progress (`CurriculumModule`)
7. **`CurriculumUnit`** (`curriculum_units`)
   - **Purpose:** Canonical syllabus modules/units owned by a catalog `Subject`.
   - **Key Fields:** `id`, `institutionId`, `subjectId`, `unitNumber`, `title`, `description?`, `plannedHours` (`Decimal(5,2)`), `weightagePct?`, `createdAt`, `updatedAt`.
   - **Constraints:** `@@unique([institutionId, subjectId, unitNumber])`.
8. **`CurriculumTopic`** (`curriculum_topics`)
   - **Purpose:** Granular topics inside a `CurriculumUnit` with planned lecture hours and learning outcomes.
   - **Key Fields:** `id`, `institutionId`, `curriculumUnitId`, `topicNumber`, `title`, `plannedHours` (`Decimal(5,2)`), `learningOutcome?`.
9. **`OfferingSyllabusProgress`** (`offering_syllabus_progress`)
   - **Purpose:** Tracks actual delivery status of each `CurriculumTopic` per concrete term `SubjectOffering` (and links optionally to `LectureSession.curriculumTopicId`).
   - **Key Fields:** `id`, `institutionId`, `subjectOfferingId`, `curriculumTopicId`, `status` (`NOT_STARTED | IN_PROGRESS | COMPLETED | SKIPPED`), `actualHours`, `completedAt?`, `lectureSessionId?`, `updatedByStaffId`, `remarks?`, `updatedAt`.
   - **Constraints:** `@@unique([institutionId, subjectOfferingId, curriculumTopicId])`.

### 4.5 Announcements & Targeting (`AnnouncementsModule`)
10. **`Announcement`** (`announcements`)
    - **Purpose:** Official institutional, departmental, class, division, or subject circulars with pinning, scheduling, expiration, and file/poster attachments (`FileAsset.announcementId`).
    - **Key Fields:** `id`, `institutionId`, `createdByUserId`, `title`, `summary?`, `body`, `category` (`GENERAL | ACADEMIC | EXAMINATION | EVENT | URGENT | PLACEMENT`), `priority` (`NotificationPriority`), `audienceScope` (`INSTITUTION | DEPARTMENT | ACADEMIC_CLASS | DIVISION | SUBJECT_OFFERING | ROLE_SPECIFIC`), `status` (`DRAFT | SCHEDULED | PUBLISHED | ARCHIVED`), `isPinned`, `scheduledPublishAt?`, `publishedAt?`, `expiresAt?`, `deletedAt?`, `createdAt`, `updatedAt`.
11. **`AnnouncementTarget`** (`announcement_targets`)
    - **Purpose:** Normalized, FK-enforced audience routing rows for an `Announcement`.
    - **Key Fields:** `id`, `institutionId`, `announcementId`, `departmentId?`, `academicClassId?`, `divisionId?`, `subjectOfferingId?`, `targetRole?` (`InstitutionRole`).

### 4.6 Extracurricular Activities & Participation (`ActivitiesModule`)
12. **`ExtracurricularActivity`** (`extracurricular_activities`)
    - **Purpose:** Institutional/departmental clubs, workshops, hackathons, cultural/sports events, and event posters (`FileAsset.activityId`).
    - **Key Fields:** `id`, `institutionId`, `departmentId?`, `academicTermId?`, `coordinatorStaffId`, `title`, `description`, `activityCategory` (`TECHNICAL | CULTURAL | SPORTS | NSS_NCC | WORKSHOP | SEMINAR | CLUB | OTHER`), `venue`, `startAt`, `endAt`, `registrationOpensAt?`, `registrationClosesAt?`, `maxParticipants?`, `status` (`DRAFT | PUBLISHED | REGISTRATION_OPEN | REGISTRATION_CLOSED | ONGOING | COMPLETED | CANCELLED`), `createdByUserId`, `deletedAt?`, `createdAt`, `updatedAt`.
13. **`ActivityRegistration`** (`activity_registrations`)
    - **Purpose:** Student registrations, capacity waitlisting, event attendance, participation role (`PARTICIPANT | VOLUNTEER | ORGANIZER | WINNER`), achievement notes, and certificate tracking.
    - **Key Fields:** `id`, `institutionId`, `activityId`, `studentProfileId`, `registeredAt`, `status` (`REGISTERED | WAITLISTED | CANCELLED | REJECTED`), `attendanceStatus` (`PENDING | ATTENDED | ABSENT`), `participationRole`, `achievementNote?`, `certificateNumber?`, `verifiedByStaffId?`, `verifiedAt?`, `updatedAt`.
    - **Constraints:** `@@unique([institutionId, activityId, studentProfileId])`.

### 4.7 Result Publication History & Post-Lock Corrections (`ResultsModule`)
14. **`ResultPublicationHistory`** (`result_publication_histories`)
    - **Purpose:** Immutable timeline of every `ResultBatch` workflow transition (`SUBMITTED`, `RETURNED`, `PRIMARY_APPROVED`, `SECONDARY_APPROVED`, `PUBLISHED`, `LOCKED`, `REOPENED_FOR_CORRECTION`, `REPUBLISHED`) preserving prior remarks, timestamps, and batch summary snapshots across re-submissions and version bumps (`version = 1, 2, ...`).
    - **Key Fields:** `id`, `institutionId`, `resultBatchId`, `batchVersion`, `action`, `actorUserId`, `actorStaffId?`, `remarks?`, `snapshotSummary` (`Json?`), `createdAt`.
15. **`ResultCorrectionRequest`** (`result_correction_requests`)
    - **Purpose:** Formal post-publication/post-lock marks, absence, grace-mark, or withholding correction workflow requiring HOD & Principal authorization.
    - **Key Fields:** `id`, `institutionId`, `resultBatchId`, `studentResultId`, `studentComponentMarkId?`, `requestedByStaffId`, `correctionType` (`MARKS_REVISION | ABSENT_CORRECTION | WITHHOLD_TOGGLE | GRACE_MARKS | REVALUATION`), `previousValues` (`Json`), `proposedValues` (`Json`), `reason`, `status` (`PENDING | APPROVED_L1 | APPROVED | REJECTED | APPLIED`), `escalatedToPrincipal`, `reviewedByStaffId?`, `reviewedAt?`, `reviewRemarks?`, `appliedByUserId?`, `appliedAt?`, `resultingBatchVersion?`, `createdAt`, `updatedAt`.
    - **Constraints:** `CHECK (requested_by_staff_id <> reviewed_by_staff_id)`.

### 4.8 Attendance Evidence, Wi-Fi Allowlist & Scan Telemetry (`AttendanceModule`)
16. **`AttendanceScanAttempt`** (`attendance_scan_attempts`)
    - **Purpose:** Records rejected, replayed, device-conflicted, and risk-flagged QR scan attempts separately from `AttendanceRecord` (which only holds one authoritative final status row per student/lecture), empowering teacher/HOD classroom anomaly reviews without polluting `AuditLog`.
    - **Key Fields:** `id`, `institutionId`, `lectureSessionId`, `studentProfileId`, `qrTokenId?`, `deviceId?`, `outcome` (`ACCEPTED | REJECTED_EXPIRED_QR | REJECTED_INVALID_QR | REJECTED_REPLAY | REJECTED_DEVICE_CONFLICT | REJECTED_NOT_ENROLLED | REJECTED_LOCKED | FLAGGED_RISK_SIGNAL`), `scanIp?`, `scanLat?`, `scanLng?`, `distanceMeters?`, `wifiBssidHmac?`, `wifiHmacKeyVersion?`, `riskScore` (`SmallInt`), `riskFlags` (`Json?`), `attemptedAt`.
17. **`InstitutionWifiAp`** (`institution_wifi_aps`)
    - **Purpose:** Stores authorized campus/room Wi-Fi BSSID **keyed HMAC-SHA256** digests (`bssidHmac` + `hmacKeyVersion`, never raw BSSIDs) so `LectureSession.requireWifiSignal` has an authoritative allowlist to evaluate risk signals against.
    - **Key Fields:** `id`, `institutionId`, `departmentId?`, `buildingName?`, `roomCode?`, `label`, `bssidHmac` (`@db.Char(64)`), `hmacKeyVersion`, `isActive`, `createdByUserId`, `createdAt`, `updatedAt`.

### 4.9 Notification Preferences, Enrollment Transfers, Async Jobs & Transactional Outbox
18. **`NotificationPreference`** (`notification_preferences`)
    - **Purpose:** Per-user, per-institution channel preferences (`inAppEnabled`, `emailEnabled`, `pushEnabled`, `smsEnabled`, optional quiet hours) respected by `NotificationsModule` (except mandatory security/statutory alerts).
    - **Constraints:** `@@unique([institutionId, userId, eventCategory])`.
19. **`EnrollmentMovementLog`** (`enrollment_movement_logs`)
    - **Purpose:** Preserves mid-term division/batch/roll transfers (`fromDivisionId`, `toDivisionId`, `fromBatchId`, `toBatchId`, `fromRollNumber`, `toRollNumber`, `reason`, `movedByUserId`, `movedAt`) without breaking `SubjectEnrollment` composite FKs.
20. **`AsyncJobRecord`** (`async_job_records`)
    - **Purpose:** PostgreSQL source-of-truth tracker for BullMQ CSV bulk imports and async PDF/CSV report exports (`jobType`, `bullJobId`, `status`, `totalItems`, `processedItems`, `errorCount`, `inputFileAssetId?`, `outputFileAssetId?`, `errorSummary`, `requestedByUserId`, `startedAt`, `completedAt`, `createdAt`).
21. **`OutboxEvent`** (`outbox_events`)
    - **Purpose:** PostgreSQL-backed **Transactional Outbox** written atomically inside business `$transaction`s alongside domain mutations and `AuditLog` rows, and relayed reliably to BullMQ by `OutboxDispatcherService` with retry, `idempotencyKey`, and `DEAD_LETTER` tracking.

---

## 5. Business Rules Enforcement Matrix (Database vs Service Layer)

| Rule Category | Enforced at PostgreSQL Level (Mandatory) | Enforced by NestJS Service / Policy Layer |
| :--- | :--- | :--- |
| **Tenant Isolation** | Composite FKs `(institution_id, parent_id)`, `NOT NULL institution_id`, optional RLS `current_institution_id` | `TenantMembershipGuard`, `AsyncLocalStorage` Prisma extension, returning `404` on cross-tenant IDs |
| **Uniqueness & Soft Deletes** | Partial unique indexes (`WHERE deleted_at IS NULL`, `WHERE revoked_at IS NULL`), functional `LOWER(email)` | Normalization (`email.trim().toLowerCase()`), friendly `409 Conflict` error translation |
| **Attendance Integrity** | `UNIQUE (institution_id, lecture_session_id, student_profile_id)`, partial unique `1-device-per-lecture`, `CHECK` device exception audit fields | Redis `SET NX` replay guard, rotating HMAC verification, optional geofence/Wi-Fi risk scoring, auto-absent lock |
| **Maker-Checker Controls** | `CHECK (submitted_by_staff_id <> reviewed_by_staff_id)`, `CHECK (requested_by_staff_id <> reviewed_by_staff_id)`, `trg_parent_student_no_self_link` | Auto-flagging `escalatedToPrincipal = true` when submitting teacher is Class/Subject HOD |
| **Audit Immutability** | `BEFORE UPDATE OR DELETE` trigger on `audit_logs` + `REVOKE UPDATE, DELETE` on app role | Writing `AuditLog` inside domain `$transaction` + secret/PII redaction via `AuditSanitizerService` |
| **Cross-Offering / Marks Bounds** | `trg_component_mark_same_offering`, `CHECK (0 <= marks <= max_marks_snapshot)`, bidirectional assignment `max_marks` triggers (`verify_submission_marks_within_max`, `prevent_assignment_max_marks_underflow`) | Dynamic offering eligibility predicate (`DIVISION` \| `DIVISION_BATCH` \| `ELECTIVE`), deadline & late-cutoff enforcement |
| **Grading & SGPA/CGPA** | Immutable `GradingScheme` version FK on `ResultBatch` & `StudentTermSummary` | Policy validation (`isFormulaValidated = true` before SGPA calculation), withholding concealment (`isWithheld`) |
| **Capacity & Waitlisting** | `CHECK (max_capacity > 0)`, unique registration per student/activity | Pessimistic row lock (`SELECT ... FOR UPDATE`) on `ExtracurricularActivity` registration & waitlist auto-promotion |
| **Storage & Malware Safety** | `CHECK (num_nonnulls(...) <= 1)` exclusive arc, `size_bytes > 0` | Magic-byte check, ClamAV scan before signed GET, Parent raw submission file download block |
| **Retention & Legal Holds** | `CHECK` bounds on `retention_days > 0` & `legal_holds` scope consistency | Institution-configurable policies (provisional placeholders never treated as legal mandates); nightly BullMQ sweep checks active `LegalHold` intersections before archival/DPDP scrubbing |

---

## 6. Critical Transactions & Status Transitions Summary

1. **Institution Provisioning (`PLATFORM_ADMIN`):** Single `$transaction` creates `Institution`, 8 `CurriculumSemester`s, optional unapproved starter `RetentionPolicy` templates, `InstitutionInvitation` (`PRINCIPAL`), `AuditLog`, and `OutboxEvent` (`invitation.send_principal_invite`).
2. **Invitation Acceptance:** Single `$transaction` locks invitation (`FOR UPDATE`), marks `ACCEPTED`, upserts `User`, creates `InstitutionMembership` + `MembershipRole` + (`StaffProfile` or `ParentStudentLink`), and writes `AuditLog`.
3. **Refresh Token Rotation:** Single `$transaction` revokes old `AuthSession` (`ROTATED`) and creates successor in same `tokenFamilyId`; reuse detection revokes all sessions in `tokenFamilyId` and writes `OutboxEvent` security alert.
4. **Lecture Lock:** Single `$transaction` locks `LectureSession` (`FOR UPDATE`), sets `LOCKED`, executes set-based `INSERT ... SELECT` marking unmarked enrolled students `ABSENT`, and writes `AuditLog` + `OutboxEvent`.
5. **Result Publication & Correction:** Single `$transaction` validates approval state, increments `version`, updates `ResultBatch` + `StudentResult`s, inserts `ResultPublicationHistory`, writes `AuditLog` and `OutboxEvent` (`result_batch.published`), relayed to BullMQ by the Outbox Dispatcher.

---

## 7. Next Action Upon Human Approval

Once [SCHEMA_CHANGE_REGISTER.md](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/documentation/backend/SCHEMA_CHANGE_REGISTER.md) is reviewed and explicitly approved:
1. Update `prisma/schema.prisma` cleanly (preserving all existing models and adding approved G1–G11 fixes + new models).
2. Run `npx prisma format`, `npx prisma validate`, and `npx prisma generate`.
3. Present the exact `schema.prisma` diff before generating the initial migration + companion PostgreSQL constraints SQL.
