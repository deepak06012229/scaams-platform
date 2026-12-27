# SCAAMS 2.0 — Complete Business Workflows & State Transitions

> **Organization:** EditoLabs  
> **Schema Baseline:** [schema.prisma](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/prisma/schema.prisma) + Proposed Extensions in [DATABASE_GAP_ANALYSIS.md](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/documentation/backend/DATABASE_GAP_ANALYSIS.md)

---

## A. Institution Onboarding Workflow

### Lifecycle & Sequence
1. **Platform Provisioning (`PLATFORM_ADMIN`):**
   - `POST /api/v1/platform/institutions` executes one atomic Prisma transaction:
     - Validates unique `code` and optional `domain` (`WHERE deleted_at IS NULL`).
     - Creates `Institution` (`status = ACTIVE` or `ONBOARDING` via settings flag, `timezone = 'Asia/Kolkata'`, validated default `settings` JSON).
     - Seeds default `CurriculumSemester` rows (Semester 1–8) and optional institution-configurable `RetentionPolicy` templates (explicitly inactive/unapproved until institution legal/Principal sign-off—never treated as legally approved requirements).
     - Creates single-use expiring `InstitutionInvitation` (`intendedRole = PRINCIPAL`, 72-hour TTL, SHA-256 `tokenHash`).
     - Appends `AuditLog` (`PLATFORM_INSTITUTION_PROVISIONED`) and `OutboxEvent` (`invitation.send_principal_invite`) atomically inside the same transaction.
   - Worker Outbox Dispatcher relays `OutboxEvent` to BullMQ `notifications` queue.
2. **Principal Activation (`PUBLIC` w/ invitation token):**
   - Principal opens link -> `GET /api/v1/invitations/validate?token=...`.
   - Submits `POST /api/v1/invitations/accept` (name, password, phone).
   - Inside transaction: marks invitation `ACCEPTED`, creates/links `User` (`ACTIVE`, `emailVerifiedAt = now()`), creates `InstitutionMembership` (`ACTIVE`), creates `MembershipRole(PRINCIPAL)`, creates mandatory `StaffProfile` (`designation = 'Principal'`), logs `AuditLog(PRINCIPAL_ACTIVATED)`.
3. **Academic Setup (`PRINCIPAL`):**
   - Configures `Departments` (`POST /departments`), `AcademicYear` (`POST /academic-years` + activate), `AcademicTerms` (Odd/Even + activate), default `GradingScheme` (`POST /grading-schemes`).
   - Configures `AcademicClass`es (`FE`, `SE`, `TE`, `BE`), `Division`s (`A`, `B`), optional `DivisionBatch`es (`A1`, `A2`, `A3`), and `Subject` catalog.
4. **Staff Invitation & HOD Assignment (`PRINCIPAL`):**
   - Invites faculty via `POST /invitations` (`TEACHER`/`HOD`) or bulk staff CSV import; on acceptance, assigns `Department.hodStaffId` (`PUT /departments/:id/hod`) and maps `SubjectOffering` + `SubjectTeacher`.
5. **Student & Parent Import + Readiness Check (`PRINCIPAL` / `HOD`):**
   - Dry-run & commit student CSV import (`StudentsModule`), creating `User`, `InstitutionMembership`, `MembershipRole(STUDENT)`, `StudentProfile`, `StudentEnrollment`, and optional `ParentStudentLink` / parent invitations.
   - `GET /institution/onboarding-status` verifies readiness checklist before declaring college live.

---

## B. Student & Staff Management Workflow

1. **Profile Creation & Identifier Validation:**
   - Normalized email (`LOWER(email)`) and E.164 phone uniqueness checked globally across active `User`s; `admissionNumber`, `universityPrn`, and `employeeCode` checked per `institutionId` (`WHERE deleted_at IS NULL`).
   - If a user already exists in another institution, attaches a new `InstitutionMembership` without duplicating `User`.
2. **Bulk CSV Import (Two-Phase Safe Pipeline):**
   - **Phase 1 (`POST /students/import/validate`):** Uploads CSV (max 10 MB) -> parses headers & rows in stream -> validates email/phone format, duplicate admission numbers within CSV & DB, department/division/batch codes -> stores validated staging payload in S3/Redis (`AsyncJobRecord`) and returns preview + row error report.
   - **Phase 2 (`POST /students/import/commit`):** Enqueues BullMQ `bulk-imports` job -> processes in batches of 50 rows inside per-batch transactions -> creates `User` (w/ `mustChangePassword = true` or invitation email), `InstitutionMembership`, `MembershipRole`, `StudentProfile`, `StudentEnrollment`, and optional `ParentStudentLink` -> records per-row failures into downloadable error CSV `FileAsset` -> writes summary `AuditLog`.
3. **Academic Role Assignment:**
   - Assigning `HOD`, `TEACHER`, or `PRINCIPAL` via `RolesPermissionsModule` verifies an active `StaffProfile` exists; removing a `TEACHER` checks/warns on active `SubjectOffering` assignments.
4. **Promotion, Detention & Mid-Term Transfer (`EnrollmentsModule`):**
   - **End-of-Term Promotion (`POST /enrollments/promote`):** Takes source `academicTermId` + target `academicTermId` + target `curriculumSemesterId` + target `divisionId` + student decisions (`PROMOTED` vs `DETAINED`). Marks old `StudentEnrollment` as `PROMOTED`/`DETAINED` and inserts new `ACTIVE` `StudentEnrollment` in target term transactionally + audits.
   - **Mid-Term Division/Batch Transfer (`POST /enrollments/:id/transfer`):** Records old division/batch/roll in `EnrollmentMovementLog` (Proposed), updates active enrollment's `divisionId`/`divisionBatchId`/`rollNumber` (or marks `TRANSFERRED` & creates new active enrollment with partial unique `WHERE enrollment_status = 'ACTIVE'`), migrates/drops `SubjectEnrollment` electives if needed, and audits.
5. **Archiving & Graduation:**
   - Sets `StudentProfile.academicStatus = GRADUATED` and `graduatedAt = now()` (anchoring `RetentionPolicy` countdown) or `StaffProfile.employmentStatus = RESIGNED | RETIRED`, keeping all historical attendance, submissions, and results intact (`ON DELETE RESTRICT`).

---

## C. Parent Management & Verification Workflow

1. **Invitation & Contact Verification:**
   - Parents are **never** self-linked by students. Only two trusted sources create `VERIFIED` links (`ParentVerificationSource`):
     - `ADMIN_IMPORT`: Verified institutional admissions import linking parent email/phone to `StudentProfile`.
     - `INVITATION_CODE`: Staff/Admin issues `InstitutionInvitation` (`intendedRole = PARENT`, `studentProfileId`, `relationshipType`) with single-use hashed token sent to parent email/SMS.
   - On acceptance (`POST /invitations/accept`), verifying the invitation token verifies the contact channel, creates/links `User` + `InstitutionMembership` + `MembershipRole(PARENT)`, and inserts `ParentStudentLink` (`verificationStatus = VERIFIED`, `invitationId` FK matching `[institutionId, studentProfileId, invitationId]`).
   - Database trigger `trg_parent_student_no_self_link` guarantees a student cannot link as their own parent.
2. **Multi-Child Support:**
   - A single `InstitutionMembership` (`parentMembershipId`) can hold N `ParentStudentLink` rows across multiple enrolled children (`studentProfileId`), even in different departments/years. `GET /parents/children` returns all verified linked children for context switching.
3. **Granular Visibility & Revocation:**
   - Each `ParentStudentLink` enforces `canViewAttendance`, `canViewResults`, `canViewAssignments`, and `canDownloadSubmissionFiles` (default `false`).
   - Revoking (`POST /parent-links/:id/revoke`) sets `verificationStatus = REVOKED`, records `revokedByUserId`, `revokedAt`, `revocationReason` (Proposed), writes `AuditLog`, and invalidates Redis parent-link cache immediately.

---

## D. Attendance & Dynamic QR Workflow

### Flow Diagram

```mermaid
sequenceDiagram
    autonumber
    participant T as Teacher (Web/App)
    participant API as NestJS AttendanceModule
    participant RED as Redis (QR + Replay Lock)
    participant PG as PostgreSQL (Source of Truth)
    participant S as Student (Android/Web)
    participant HOD as HOD / Principal

    T->>API: POST /attendance/sessions/:id/start
    API->>PG: Verify SubjectTeacher & LectureSession=SCHEDULED -> set ACTIVE
    API->>API: Generate signed QR payload (HMAC-SHA256) + sequenceNo=1
    API->>PG: Insert AttendanceQrToken (SHA-256 tokenHash, expiresAt)
    API->>RED: SET qr:active:{sessionId} (tokenHash, seq, expiresAt)
    API-->>T: 200 Active Session + QR Token (rotates every N sec)

    loop Every qrRotationSeconds (e.g. 15s)
        T->>API: POST /attendance/sessions/:id/qr/rotate
        API->>PG: Insert AttendanceQrToken (seq+1)
        API->>RED: Update qr:active:{sessionId} (retain previous seq for 5s grace)
        API-->>T: 200 Next Rotating QR Token
    end

    S->>API: POST /attendance/scan (qrToken, deviceId, lat/lng?, wifiBssid?)
    API->>RED: Rate limit + Verify QR tokenHash (current or 5s previous grace)
    API->>RED: SET qr:scan:{sessionId}:{studentId} 1 NX EX 300 (Replay Lock)
    API->>PG: Verify Student Enrollment (DIVISION / BATCH / ELECTIVE)
    API->>API: Evaluate Risk Signals (Geofence / WiFi BSSID -> RiskFlags, NOT proof)
    API->>PG: Tx: Insert AttendanceRecord (enforce 1-device partial unique index) + AttendanceScanAttempt
    alt Device Collision (2nd student on same phone)
        PG-->>API: Unique index violation uq_attendance_device_per_lecture
        API->>PG: Log AttendanceScanAttempt (REJECTED_DEVICE_CONFLICT)
        API-->>S: 409 Device already used in this lecture (Request Teacher Exception)
    else Success
        API-->>S: 201 Attendance Marked (PRESENT, verificationSignals logged)
    end

    T->>API: POST /attendance/sessions/:id/lock
    API->>PG: Tx: Set status=LOCKED, Bulk Insert ABSENT (SYSTEM_FINALIZE) for unmarked enrolled students + AuditLog
    API-->>T: 200 Session Locked

    Note over T,HOD: Post-Lock Corrections Require Approval
    T->>API: POST /attendance/corrections (recordId, newStatus, reason, evidenceFile?)
    API->>PG: Insert AttendanceCorrectionRequest (PENDING; escalate if T==HOD)
    HOD->>API: POST /attendance/corrections/:id/review (APPROVED)
    API->>PG: Tx: Verify HOD != requester, Update AttendanceRecord + Request + AuditLog
```

### Detailed Step Rules
1. **Start Lecture:** Assigned `SubjectTeacher` starts `LectureSession` (`SCHEDULED` -> `ACTIVE`). Backend generates rotating QR challenge signed with server HMAC secret (`payload = { sid, seq, exp, nonce }`) and stores SHA-256 `tokenHash` in `AttendanceQrToken` (PostgreSQL) + Redis active cache.
2. **QR Rotation:** Rotates every `qrRotationSeconds` (`5..120s`, default `15s`). Previous token has a strict 5-second grace window to tolerate camera scan latency before invalidation.
3. **Student Scan Validation Pipeline:**
   - **Signature & Expiry:** Reject expired or tampered QR payloads (`422 QR_EXPIRED` / `400 QR_INVALID`).
   - **Session State:** Must be `ACTIVE` and within `qrWindowExpiresAt` if set.
   - **Enrollment Eligibility:** Evaluates canonical `DIVISION` / `DIVISION_BATCH` / `ELECTIVE` predicate for student's `ACTIVE` enrollment.
   - **Replay Protection:** Redis `SET NX` lock + PostgreSQL `UNIQUE (institution_id, lecture_session_id, student_profile_id)` guarantees zero duplicate records even under race conditions.
   - **Device Lock:** Registered `UserDevice` (`isTrusted = true`) verified; partial unique index blocks a second student scanning from the same device unless a teacher/HOD/Principal explicitly records an audited exception (`isDeviceException = true`, `deviceExceptionReason`, `deviceExceptionApprovedById`, `AuditLog`).
   - **Risk Signals (Never Conclusive Proof):** If `requireGeofence = true`, computes Haversine distance and records `scanLat`, `scanLng`, `distanceMeters`. If `requireWifiSignal = true`, computes keyed HMAC-SHA256 of the ephemeral normalized BSSID (`wifiBssidHmac`, `wifiHmacKeyVersion` — discarding the raw MAC without logging or storing it) and matches against institution's `InstitutionWifiAp` allowlist. Outcomes are stored in `verificationSignals` JSONB (`{ geoStatus, distanceMeters, wifiMatched, riskScore, riskFlags }`). **Policy:** Geofence/Wi-Fi anomalies flag `AttendanceScanAttempt` and surface warnings to the teacher—they are **risk signals, never conclusive proof of presence or absence**.
4. **Session Lock & Auto-Absent:** Teacher locks session (or BullMQ `attendance.auto_lock_expired_sessions` locks sessions past `scheduledEndAt + grace`). A single transactional `INSERT ... SELECT` marks all unmarked eligible students `ABSENT` with `markingSource = SYSTEM_FINALIZE`.
5. **Pre-Lock vs Post-Lock Corrections:**
   - While `ACTIVE`, assigned teacher can mark/override manually (`MANUAL_TEACHER` / `MANUAL_OVERRIDE`, `overrideReason`, `AuditLog`).
   - Once `LOCKED`, direct updates to `AttendanceRecord` are blocked at the service layer. Teacher creates `AttendanceCorrectionRequest` (optionally attaching supporting medical/duty `FileAsset`). Department HOD (non-requester) or `PRINCIPAL` (if HOD is requester -> `escalatedToPrincipal = true`) reviews and approves/rejects inside a transaction that updates `AttendanceRecord` and writes `AuditLog`.

---

## E. Assignments & Resubmission Workflow

1. **Draft & Publish (`TEACHER`):**
   - Teacher creates `Assignment` (`DRAFT`) on an assigned `SubjectOffering`, attaches prompt `FileAsset`s (`ASSIGNMENT_MATERIAL`), sets `dueAt`, `allowLateSubmission`, `lateCutoffAt >= dueAt`, `submissionMode` (`FILE_UPLOAD | TEXT_ENTRY | LINK | HYBRID | OFFLINE`), `maxMarks`, `passingMarks`.
   - `POST /assignments/:id/publish` transitions `DRAFT -> PUBLISHED`, sets `publishedAt = now()`, and writes `OutboxEvent` (`assignment.published`) atomically in the same transaction -> Outbox Dispatcher relays to BullMQ to notify enrolled students & eligible parents.
2. **Student Submission & Resubmission (`STUDENT`):**
   - Verifies student is enrolled in `assignment.subjectOfferingId` and `assignment.status === 'PUBLISHED'`.
   - Checks deadline: if `now() > dueAt`:
     - If `allowLateSubmission = false` -> reject `422 DEADLINE_PASSED`.
     - If `lateCutoffAt != null && now() > lateCutoffAt` -> reject `422 LATE_CUTOFF_PASSED`.
     - Otherwise mark `isLate = true` and `status = LATE_SUBMITTED`.
   - Uploads any files via `FilesModule` pre-signed PUT -> ClamAV scan (`SUBMISSION_DOCUMENT`).
   - Creates/updates `AssignmentSubmission` (`attemptCount` incremented) AND inserts an immutable `AssignmentSubmissionVersion` (Proposed) row linking `FileAsset.submissionVersionId`, `submissionText`, `submissionUrl`, `submittedAt`, `isLate`.
3. **Review & Grading (`TEACHER`):**
   - Teacher inspects latest (and prior) submission versions, downloads scanned `CLEAN` files via signed URL, and either:
     - Returns for revision (`RETURNED_FOR_REVISION`) with feedback -> student can submit a new version (subject to teacher/deadline rules).
     - Grades (`GRADED`) validating `0 <= marksObtained <= assignment.maxMarks` -> stamps `marksObtained`, `feedback`, `gradedByStaffId`, `gradedAt` onto both `AssignmentSubmission` and active `AssignmentSubmissionVersion`, writes `AuditLog`, notifies student & permitted parents.
4. **Parent Visibility:**
   - Parents with `canViewAssignments = true` see assignment metadata, submission status, `isLate`, marks, and teacher feedback—**raw submission files remain blocked** unless `canDownloadSubmissionFiles = true` AND institution policy allows.

---

## F. Examinations & Results Approval Workflow

### Results Approval Flow Diagram

```mermaid
flowchart TD
    START["Teacher Creates ResultBatch\n(ExamCycle + SubjectOffering)\nStatus: DRAFT"] --> MARKS["Enter StudentComponentMarks\n(Validate maxMarks & absent flags)"]
    MARKS --> CALC["GradingModule Aggregates\nStudentResult Totals & Grade Bands\n(Locks GradingScheme Version)"]
    CALC --> SUBMIT{"Teacher Submits\nPOST /results/batches/:id/submit"}

    SUBMIT --> COI{"Conflict of Interest Check:\nsubmittedByStaffId ==\napprovingDept.hodStaffId ?"}
    COI -- Yes --> ESC["escalatedToPrincipal = true\nStatus: SUBMITTED\n(Routed to PRINCIPAL)"]
    COI -- No --> L1["Status: SUBMITTED\n(Routed to Class Dept HOD)"]

    ESC --> REV1{"L1 Review:\nPrincipal Approves or Returns?"}
    L1 --> REV1

    REV1 -- "Return w/ Remarks" --> REVREQ["Status: REVISION_REQUESTED\nLog ResultPublicationHistory"]
    REVREQ --> MARKS

    REV1 -- "Approve L1" --> L2CHK{"requiresSubjectDeptReview == true\nAND subjectDept != approvingDept ?"}
    L2CHK -- Yes --> L2["Status: PENDING_SECONDARY_REVIEW\n(Subject Dept HOD or Principal if submitter)"]
    L2CHK -- No --> APPR["Status: APPROVED\nLog ResultPublicationHistory"]

    L2 --> REV2{"L2 Review:\nApprove or Return?"}
    REV2 -- "Return w/ Remarks" --> REVREQ
    REV2 -- "Approve L2" --> APPR

    APPR --> PUB["Authorized Publish\nStatus: PUBLISHED\nSnapshot ResultPublicationHistory\nNotify Students/Parents (Mask isWithheld)"]
    PUB --> LOCK["Lock Batch\nStatus: LOCKED"]
    LOCK --> CORR["Post-Lock Correction Request\n(HOD/Principal Approval + AuditLog)\nIncrements ResultBatch.version"]
```

### Detailed Step Rules
1. **Grading Scheme & Assessment Setup:**
   - Principal defines versioned `GradingScheme` (`gradeBands` JSON, `aggregationConfig` JSON, `effectiveFrom`).
   - HOD/Principal (or assigned Teacher if policy allows) defines `SubjectAssessmentComponent`s (Internal, Mid-Term, External, Practical, Viva) for a `SubjectOffering`.
   - Principal opens `ExamCycle` (`OPEN_FOR_SUBMISSION`).
2. **Marks Entry & Validation (`TEACHER`):**
   - Creates `ResultBatch` (recording `approvingDepartmentId` = Class Dept, `subjectDepartmentId` = Subject Dept, `gradingSchemeId` snapshot).
   - Enters component marks (`StudentComponentMark`); DB trigger `trg_component_mark_same_offering` ensures component belongs to the batch's offering; `CHECK` ensures `0 <= marksObtained <= maxMarksSnapshot` and `isAbsent = true => marksObtained IS NULL`.
   - `GradingModule` aggregates component scores using `weightPercentage` and mandatory component pass rules (`isMandatoryToPass`), computing `StudentResult` totals, percentage, grade, gradePoints, and `resultStatus`.
3. **Submission & Conflict-of-Interest Escalation:**
   - `POST /results/batches/:id/submit` checks all enrolled students are accounted for (marked or `isAbsent` / `isExempted`).
   - Evaluates maker-checker conflict: if `submittedByStaffId === approvingDepartment.hodStaffId`, sets `escalatedToPrincipal = true` so the HOD **cannot** approve their own taught subject's marks and routes approval to an **independent authorized approver (`PRINCIPAL` or designated independent authority)**.
   - Logs transition in `ResultPublicationHistory` (Proposed), `AuditLog`, and `OutboxEvent` (`result_batch.submitted`) atomically.
4. **Multi-Level Approval & Publication:**
   - **Level 1 (`review-l1`):** Class Dept HOD (or independent `PRINCIPAL` / authorized approver if `escalatedToPrincipal = true`). Enforces `submittedByStaffId !== reviewedByStaffId`. Either returns (`REVISION_REQUESTED`) with remarks or approves (`APPROVED` or `PENDING_SECONDARY_REVIEW` if `requiresSubjectDeptReview = true`).
   - **Level 2 (`review-l2`):** Subject Dept HOD (or independent `PRINCIPAL` if submitter is Subject Dept HOD).
   - **Publish (`publish`):** Immediate or `scheduledPublishAt`. Records `publishedAt`, `publishedByUserId`, `ResultPublicationHistory` snapshot, and atomic `OutboxEvent` (`result_batch.published`) relayed to BullMQ for student/parent notifications.
   - **Withholding:** Individual `StudentResult.isWithheld = true` (e.g., pending malpractice review or fee/admin hold per policy) masks marks/grade/status from `STUDENT` and `PARENT` API responses (`resultStatus: 'WITHHELD'`, marks/grade `null`).
5. **Post-Publication / Post-Lock Correction Workflow:**
   - Once `PUBLISHED`/`LOCKED`, direct edits are blocked. Authorized staff submits `ResultCorrectionRequest` (Proposed) with reason & evidence -> reviewed by Class HOD & Principal (enforcing maker-checker) -> upon approval, applies change inside a transaction, increments `ResultBatch.version`, writes `ResultPublicationHistory` + `AuditLog`, recalculates `StudentTermSummary` if published, and notifies affected student.
6. **SGPA / CGPA Calculation:**
   - `POST /results/term-summaries/compute` runs **only** when the institution's `GradingScheme.aggregationConfig` has been explicitly validated and marked active (`validatedAt` / `isFormulaApproved = true`). Never hardcodes unverified university formulas. Skips/marks `WITHHELD` if any subject result for the student in that term has `isWithheld = true` so partial GPA never leaks withheld marks.

---

## G. Notifications Workflow

1. Domain transaction commits domain state + `AuditLog` + `OutboxEvent` atomically to PostgreSQL (`assignment.published`, `attendance.low_attendance`, `result_batch.published`, `announcement.published`, `activity.waitlist_promoted`).
2. Worker Outbox Dispatcher relays pending `OutboxEvent` rows to BullMQ `notifications` queue with `idempotencyKey`.
3. `NotificationsModule` worker resolves target recipients and reads each user's `NotificationPreference` (`inAppEnabled`, `emailEnabled`, `pushEnabled`, `smsEnabled`, `quietHours`). Mandatory institutional/security notifications bypass opt-out flags.
4. Bulk-inserts `Notification` rows in PostgreSQL + publishes Redis Pub/Sub payload for live SSE connected web/mobile clients.
5. Enqueues channel-specific BullMQ `notifications` jobs creating `NotificationDelivery` records (`QUEUED`).
6. Workers dispatch via `MailService` / `ExpoPushService`, updating `NotificationDelivery.status` (`SENT` / `DELIVERED` / `FAILED` / `BOUNCED`), `providerMessageId`, `attemptCount`, and `lastError`.

---

## H. Reports & Analytics Workflow

- **Attendance Reports:** Daily session logs, Monthly calendars, Semester cumulative %, Subject-wise breakdowns, and Defaulter lists (`< configuredThreshold%`, e.g. 75%) using denominator = `LOCKED` `LectureSession`s (excluding `CANCELLED`) and numerator = `PRESENT` + `LATE` + (`EXCUSED` weighted per institution policy).
- **Assignment & Examination Reports:** Submission timeliness stats, pending grading queues, exam pass/fail matrices, grade distributions, and individual student performance dossiers.
- **Sync vs Async Execution:** Paginated JSON previews & small CSVs (`<= 2,000` rows) stream synchronously with CSV formula neutralization (`=`, `+`, `-`, `@` prefixed with `'`). Large CSVs and all styled PDFs enqueue BullMQ `reports-export` jobs tracked via `AsyncJobRecord` (Proposed), saving encrypted private `FileAsset`s (`REPORT_EXPORT`) with 300-second signed download URLs.

---

## I. Activities, Announcements, Timetable & Curriculum Workflows

- **Timetable & Calendar:** HOD/Principal defines weekly `TimetableSlot`s (conflict-checked across teacher, room, division/batch) and `AcademicCalendarEvent`s (holidays/exam days). Weekly BullMQ cron (or manual trigger) materializes `LectureSession`s skipping holidays and applying `TimetableException` overrides.
- **Curriculum Progress:** Department defines `CurriculumUnit` + `CurriculumTopic` per `Subject`. Teacher links conducted `LectureSession`s to topics and updates `OfferingSyllabusProgress` (`NOT_STARTED` -> `IN_PROGRESS` -> `COMPLETED`), surfacing department syllabus coverage analytics.
- **Announcements:** Principal/HOD/Teacher drafts announcement targeted via `AnnouncementTarget` (institution, department, class, division, offering, role filter), attaches poster/PDF (`FileAsset`), schedules or publishes, triggering filtered feed visibility and notifications.
- **Extracurricular Activities:** Coordinator creates `ExtracurricularActivity` with poster, registration window, `maxParticipants`, and eligibility scope. Student registration runs inside a `SERIALIZABLE` or row-locked transaction (`SELECT ... FOR UPDATE` on activity) so capacity is never overbooked and excess students cleanly enter `WAITLISTED` (auto-promoted on cancellation). Coordinator marks attendance & achievement/certificate references post-event.
