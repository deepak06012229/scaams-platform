# SCAAMS 2.0 — Comprehensive Testing & Verification Strategy

> **Organization:** EditoLabs  
> **Stack:** Jest (Unit & Integration) | Supertest (HTTP API & Security) | Testcontainers (Real PostgreSQL 16 + Redis 7 + MinIO) | Playwright (End-to-End Flows) | k6 (500-VU Load Testing)

---

## 1. Testing Pyramid & CI Quality Gates

Every pull request must pass automated verification against **real PostgreSQL 16, Redis 7, and MinIO** containers (never SQLite or in-memory mock databases that bypass PostgreSQL triggers, composite FKs, and partial unique indexes):

| Test Layer | Tooling | Target Coverage / Execution Cadence |
| :--- | :--- | :--- |
| **1. Unit Tests** | Jest | Pure domain logic, grading engine, RBAC matrix, QR HMAC, Haversine distance, CSV sanitization, state machines (`>= 85%` domain logic coverage) — every PR. |
| **2. Database & Constraint Integration Tests** | Jest + Prisma + PostgreSQL 16 | Composite tenant FKs, partial unique indexes, `CHECK` constraints, `audit_logs` immutability triggers, `student_component_marks` cross-offering trigger, transaction rollbacks — every PR. |
| **3. HTTP API & Serialization Tests** | Jest + Supertest | All `/api/v1/*` DTO validation, pagination/filtering, response envelopes, sanitized error codes — every PR. |
| **4. Authorization, RBAC & Tenant Isolation Suites** | Jest + Supertest | Exhaustive cross-tenant ID probing, 6-role matrix checks, HOD conflict-of-interest escalation, parent file restriction, `isWithheld` masking — every PR. |
| **5. Concurrency, QR Replay & Background Jobs** | Jest + BullMQ + Redis + PG | 100-thread QR scan bursts, replay attacks, device-lock collision, BullMQ retry/idempotency/DLQ, legal hold purge protection — every PR. |
| **6. End-to-End Functional Tests** | Playwright + NestJS API | Complete institutional workflows across API/Web flows — nightly & pre-release. |
| **7. Security & OWASP API Tests** | Supertest + Static SAST/Trivy | CSRF, JWT tampering, refresh-token reuse revocation, SQLi inputs, magic-byte file spoofing, rate limits — pre-release. |
| **8. Load & Performance Tests** | k6 | 500 concurrent users validating QR scan bursts, dashboards, uploads, and report exports — staging pre-launch. |

---

## 2. Detailed Test Suites & Critical Edge Cases

### 2.1 Unit Tests
- **Grading Engine (`GradingModule`):**
  - Weighted component aggregation (`Internal 20% + Mid-Term 20% + End-Sem 60%`) with rounding modes (`HALF_UP`, `CEIL`).
  - Mandatory component pass enforcement (`isMandatoryToPass = true`): student scores 90% overall, fails Practical component -> `resultStatus = FAIL`.
  - Grade-band boundary precision (`39.99` vs `40.00`), absent component (`isAbsent = true => marksObtained = null`), SGPA/CGPA refusal when `GradingScheme` formula is not validated (`GRADING_FORMULA_NOT_VALIDATED`).
- **Attendance Risk & QR Cryptography:**
  - HMAC-SHA256 signature verification, tamper rejection, clock-skew tolerance, sequence grace window (`seq - 1` accepted strictly within 5s after rotation; rejected at 5.1s).
  - Haversine distance edge cases (`0m`, boundary `radiusM`, invalid `lat > 90` rejected by DTO).
- **CSV Sanitizer:** Leading `=`, `+`, `-`, `@`, `\t`, `\r` escaped cleanly to neutralize Excel formula injection.

### 2.2 Database Integration Tests (Real PostgreSQL 16)
Verify every DB-level invariant works as designed:
1. **Cross-Tenant Composite FK Rejection:** Attempt inserting `StudentEnrollment` referencing Institution A's `studentProfileId` with Institution B's `divisionId` -> must fail with PostgreSQL FK violation (`23503`).
2. **`audit_logs` Immutability:** Attempt `UPDATE audit_logs SET reason = 'tampered'` and `DELETE FROM audit_logs` using both Prisma and raw app DB role -> must raise exception from `trg_audit_logs_immutable` + insufficient privilege.
3. **Self-Parent Link Trigger:** Attempt inserting `ParentStudentLink` where `parentMembershipId === studentProfile.membershipId` -> rejected by `trg_parent_student_no_self_link`.
4. **Cross-Offering Component Mark Trigger:** Attempt inserting `StudentComponentMark` referencing an assessment component from Subject B into Subject A's `ResultBatch` -> rejected by `trg_component_mark_same_offering`.
5. **Maker-Checker DB Constraints:** Attempt inserting `ResultBatch` with `submittedByStaffId === reviewedByStaffId` or `AttendanceCorrectionRequest` with `requestedByStaffId === reviewedByStaffId` -> rejected by `CHECK` constraint.
6. **Partial Unique Index & Email Case Tests (G1):** Create `alice@college.edu` -> attempting `Alice@college.edu` fails (`23505` on `uq_users_email_active`); soft-delete user -> creating new `alice@college.edu` succeeds; revoke `TEACHER` role on a membership (`revokedAt = now()`), then re-grant `TEACHER` role -> succeeds as new historical row; attempting two active `TEACHER` rows simultaneously fails.
7. **QR Token Deletion Retention Test (G2):** Insert `AttendanceQrToken` + `AttendanceRecord` referencing `(institutionId, lectureSessionId, qrTokenId)` -> execute real PostgreSQL `DELETE FROM attendance_qr_tokens WHERE id = ...` -> verify `AttendanceRecord` remains intact with `qr_token_id IS NULL`, `institution_id` preserved, `lecture_session_id` preserved, and `qr_token_sequence_no` preserved.
8. **Immutable Enrollment Movement & Parent Revocation `RESTRICT` (G3/G6):** Verify `UPDATE`/`DELETE` on `enrollment_movement_logs` fails via trigger while `SubjectEnrollment` remains intact; revoke `ParentStudentLink` (`revokedByUserId`, `revokedBySnapshot`) -> verify deleting revoking `User` fails (`23503 RESTRICT`) while DPDP PII scrub (`email = NULL, phone = NULL, deleted_at = now()`) succeeds.
9. **Bidirectional Assignment Marks & Timetable Overlap (G10/G11):** Grade student `105/100` -> rejected by `verify_submission_marks_within_max`; grade `85/100` then attempt `UPDATE assignments SET max_marks = 80` -> rejected by `prevent_assignment_max_marks_underflow`; insert overlapping active `TimetableSlot` for same teacher/room/offering -> rejected by `EXCLUDE USING gist`; verify platform notification tenant isolation trigger blocks `institution_id IS NULL` for non-platform recipients.

### 2.3 Authorization & Tenant Isolation Tests
- **Cross-Institution Probing Matrix:** User authenticated in Institution A calls `GET/PATCH/DELETE` across all 32 modules using valid UUIDs belonging to Institution B (students, lectures, assignments, files, results, audit logs, notifications) -> **100% must return `403` or `404` with zero data leakage**.
- **Platform Admin Isolation:** Authenticated `PLATFORM_ADMIN` attempts `GET /api/v1/students`, `GET /api/v1/results/batches`, `GET /api/v1/files/:id/download-url` without an institutional membership -> rejected `403`.
- **Parent Visibility Boundaries:**
  - `PENDING` or `REVOKED` parent attempts to read child attendance/results -> `403`.
  - `VERIFIED` parent with `canViewResults = false` requests child results -> `403`.
  - `VERIFIED` parent with `canViewAssignments = true` & `canDownloadSubmissionFiles = false` calls `GET /files/:submissionFileId/download-url` -> `403 PARENT_DOWNLOAD_RESTRICTED`.
- **Teacher Offering Scope:** Teacher A assigned to `Div A` attempts to start `Div B`'s lecture, enter marks for `Div B`, or view `Div B`'s student dossier -> `403`.
- **Elective & Lab Batch Eligibility:** Student in Batch `A1` cannot scan QR for Batch `A2` practical (`403 NOT_ENROLLED`), and student not in `SubjectEnrollment` cannot submit an `ELECTIVE` assignment (`403`).

### 2.4 Attendance Concurrency & QR Replay Tests
1. **Duplicate Student Scan Race Condition:** Fire 20 parallel `POST /attendance/scan` requests for the same `(lectureSessionId, studentProfileId)` using `Promise.all` -> exactly **1** returns `201 Created`, 19 return `409 ALREADY_MARKED`, and exactly 1 `attendance_records` row exists.
2. **QR Token Replay Across Students:** Student A scans valid QR token, passes phone or screenshots QR to Student B:
   - Student B using same phone -> blocked by `uq_attendance_device_per_lecture` (`409 ATTENDANCE_DEVICE_CONFLICT`), recorded in `AttendanceScanAttempt`.
   - Student B scanning an expired token after `15s + 5s` grace -> rejected (`422 QR_EXPIRED`).
   - Approved device exception (`isDeviceException = true` by teacher/HOD) -> allows second student on shared device with mandatory reason + `AuditLog`.
3. **Post-Lock Immutability:**
   - Teacher locks lecture -> unmarked enrolled students automatically receive `ABSENT` (`SYSTEM_FINALIZE`).
   - Teacher attempts `POST /attendance/sessions/:id/manual` on locked session -> rejected `409 SESSION_LOCKED`.
   - Teacher submits `AttendanceCorrectionRequest` -> HOD (different staff) approves -> record updates + `AuditLog` appended.
   - HOD submits correction for own lecture -> escalated to `PRINCIPAL`; same HOD attempting `POST /corrections/:id/review` returns `403 SELF_APPROVAL_FORBIDDEN`.

### 2.5 Assignment Submission & File Security Tests
- **Deadline & Late Cutoff:**
  - Submit at `dueAt - 1s` -> `SUBMITTED`, `isLate = false`.
  - Submit at `dueAt + 1s` (`allowLateSubmission = true`, `< lateCutoffAt`) -> `LATE_SUBMITTED`, `isLate = true`.
  - Submit at `lateCutoffAt + 1s` -> rejected `422 LATE_CUTOFF_PASSED`.
- **Submission Resubmission Versioning:** Submit v1 (`file1.pdf`) -> teacher marks `RETURNED_FOR_REVISION` -> student submits v2 (`file2.pdf`) -> verify v1 files, text, timestamps, and v1 teacher feedback remain preserved in `AssignmentSubmissionVersion`.
- **File Security & Malware Simulation:**
  - Upload valid EICAR test virus file -> ClamAV worker marks `scanStatus = INFECTED`, removes object from active bucket, `GET /files/:id/download-url` returns `422 FILE_SCAN_NOT_CLEAN`.
  - Upload `.exe` binary renamed to `homework.pdf` (`declaredMimeType = application/pdf`) -> magic-byte check rejects upload.

### 2.6 Results Approval, Escalation & Withholding Tests
- **HOD Conflict of Interest:** Teacher who is also `Department.hodStaffId` submits `ResultBatch` -> `escalatedToPrincipal` auto-sets to `true`; that HOD attempting `POST /review-l1` gets `403`; `PRINCIPAL` successfully approves.
- **Cross-Department Level 2 Review:** `requiresSubjectDeptReview = true` (`CS` student taking `MATH` subject) -> Class Dept HOD approves L1 (`PENDING_SECONDARY_REVIEW`) -> `MATH` HOD approves L2 (`APPROVED`).
- **Withholding & Concealment:**
  - Batch `APPROVED` (not `PUBLISHED`) -> Student/Parent `GET /results/students/:id` returns empty/excludes unpublished batch.
  - Batch `PUBLISHED`, Student X has `isWithheld = true` -> Student X & Parent see `{ isWithheld: true, resultStatus: 'WITHHELD', totalMarksObtained: null, grade: null }`, and Student X's `StudentTermSummary` stays `WITHHELD` without leaking missing marks.
- **Post-Lock Correction:** Approved `ResultCorrectionRequest` updates mark, increments `ResultBatch.version` (`1 -> 2`), and writes `ResultPublicationHistory` + `AuditLog`.

### 2.7 Background Jobs, Transactional Outbox & Retention Tests
- **Transactional Outbox Atomicity & Replay:**
  - Simulate DB constraint failure mid-transaction after `OutboxEvent` creation -> verify rollback leaves **0** `outbox_events` rows in PostgreSQL and **0** jobs dispatched to BullMQ.
  - Simulate Redis temporary downtime when domain transaction commits -> verify `OutboxEvent` remains `PENDING` in PostgreSQL and dispatches cleanly once Redis recovers.
  - Verify duplicate dispatcher poll / retry uses deterministic `jobId = outboxEvent.idempotencyKey` (zero duplicate BullMQ jobs) and moves failing jobs exceeding `maxAttempts` to `DEAD_LETTER`.
- **Retry & Idempotency:** Simulate transient SMTP timeout on `notifications.dispatch_email` -> retries with backoff, succeeds on attempt 2 without creating duplicate `NotificationDelivery` rows.
- **Legal Hold Blocking:** Place active `LegalHold` (`STUDENT_PROFILE` or `ACADEMIC_TERM`) -> execute `retention.daily_sweep` -> verify targeted expired records remain untouched and `AuditLog` logs skipped-due-to-hold.

### 2.8 Security & Load Tests (Playwright & k6)
- **Security Suite:**
  - Refresh token reuse: Replay an already-rotated mobile refresh token -> verify entire `tokenFamilyId` revokes immediately (`401`) and subsequent legitimate refresh token also fails.
  - Web CSRF rejection: Send cookie-authenticated `POST /departments` without `X-CSRF-Token` -> rejected `403`.
  - Brute-force lockout: 5 wrong passwords lock account (`lockedUntil` set); 6th attempt with even correct password returns `403 ACCOUNT_LOCKED`.
- **Playwright E2E Suite:** Full multi-role journey (Platform Admin creates college -> Principal activates & configures dept/term/class/offering -> Teacher starts lecture -> Student scans QR -> Student submits assignment -> Teacher grades -> Teacher submits result batch -> HOD approves -> Principal publishes -> Parent views child attendance/results & blocked from raw submission file).
- **k6 Load Suite (500 Concurrent Users):** Validate p95/p99 targets from [PERFORMANCE_AND_SCALABILITY.md](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/documentation/backend/PERFORMANCE_AND_SCALABILITY.md) with zero unexpected `5xx` responses and zero connection-pool exhaustion.
