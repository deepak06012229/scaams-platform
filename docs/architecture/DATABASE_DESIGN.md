# SCAAMS 2.0 — Production Database Architecture & Schema Design

> **Status:** Complete Schema Proposal (Subject to final review before creating initial migration)  
> **Prisma Schema Proposal:** [schema.prisma](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/prisma/schema.prisma)  
> **Related Documents:** [ER_DIAGRAM.md](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/docs/architecture/ER_DIAGRAM.md) | [ROLE_PERMISSION_MATRIX.md](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/docs/architecture/ROLE_PERMISSION_MATRIX.md) | [DATABASE_DECISIONS.md](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/docs/architecture/DATABASE_DECISIONS.md)

---

## 1. Global Database Standards & Invariants

| Standard | Specification | Enforcement Mechanism |
| :--- | :--- | :--- |
| **Source of Truth** | PostgreSQL 16+ owns all persistent state. Redis holds **zero permanent academic data**. | Service & DB boundaries |
| **Primary Keys** | `UUID` (application-generated **UUIDv7** for B-tree sequential locality; `gen_random_uuid()` SQL fallback). | `@id @db.Uuid` |
| **Timestamps** | Strictly **UTC** (`TIMESTAMPTZ` / `timestamptz(6)`). `institutions.timezone` governs academic date interpretation & UI display. | `@db.Timestamptz(6)` |
| **Tenant Isolation** | Every institution-owned table has `institution_id UUID NOT NULL`, `UNIQUE (institution_id, id)` on parents, and composite FKs `(institution_id, <parent_id>)`. | Composite FKs + NestJS Guard + Optional PostgreSQL RLS |
| **Deletes & History** | `ON DELETE RESTRICT` across academic history. Lifecycle enums + `deleted_at` + `archived_at` preserve historical integrity. | `ON DELETE RESTRICT` + Partial Unique Indexes |
| **Precision** | Explicit `DECIMAL(p, s)` (`NUMERIC`) for marks, weights, credits, percentages, SGPA/CGPA, and coordinates. | `@db.Decimal(...)` |
| **Legacy Traceability** | Nullable `legacy_reference VARCHAR(120)` on migrated master/transactional tables for Python Flask/SQLite ETL lineage. | Partial unique indexes per `(institution_id, legacy_reference)` |

---

## 2. Complete Model Inventory (43 Models / Tables)

### 2.1 Platform & Authentication Scope (5 Models)
| # | Table (`@@map`) | Prisma Model | Purpose | Key Parent(s) |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `institutions` | `Institution` | Multi-institution tenant registry, timezone, configurable policy settings | — |
| 2 | `users` | `User` | Global auth identity (Argon2id password hash, verified email/phone, lockouts) | — |
| 3 | `platform_role_assignments` | `PlatformRoleAssignment` | Scoped platform roles (`PLATFORM_ADMIN`) separate from college roles | `users` |
| 4 | `user_devices` | `UserDevice` | Registered Android/Web devices, Expo push tokens, anti-proxy device ID | `users` |
| 5 | `auth_sessions` | `AuthSession` | Rotating refresh token hashes (Android) / web session tracking, IP & device binding | `users`, `institutions`, `user_devices` |

### 2.2 Institution Membership, Invitations & RBAC Scope (3 Models — Institution-Owned)
| # | Table (`@@map`) | Prisma Model | Purpose | Key Parent(s) |
| :--- | :--- | :--- | :--- | :--- |
| 6 | `institution_memberships` | `InstitutionMembership` | Binds a `User` to an `Institution` (1 active membership per user per college) | `institutions`, `users` |
| 7 | `membership_roles` | `MembershipRole` | Grants 1..N roles (`STUDENT`, `PARENT`, `TEACHER`, `HOD`, `PRINCIPAL`) per membership | `institution_memberships` |
| 8 | `institution_invitations` | `InstitutionInvitation` | Single-use expiring tokens for initial `PRINCIPAL` activation, staff & parent invites | `institutions`, `departments`, `student_profiles` |

### 2.3 Academic Structure & Curriculum Scope (11 Models — Institution-Owned)
| # | Table (`@@map`) | Prisma Model | Purpose | Key Parent(s) |
| :--- | :--- | :--- | :--- | :--- |
| 9 | `departments` | `Department` | College departments (`CSE`, `ECE`, etc.) + current `hod_staff_id` | `institutions`, `staff_profiles` |
| 10 | `academic_years` | `AcademicYear` | Academic year calendar (`2026-2027`) with single-current partial unique constraint | `institutions` |
| 11 | `academic_terms` | `AcademicTerm` | Calendar terms inside a year (`Odd 2026-27`, `Even 2026-27`, `Summer`) | `academic_years` |
| 12 | `curriculum_semesters` | `CurriculumSemester` | Curriculum levels (`Semester 1`..`Semester 8`), separated from calendar terms | `institutions` |
| 13 | `classes` | `AcademicClass` | Program/year cohort within a department (`FE-CSE`, `SY-CSE`, etc.) | `departments` |
| 14 | `divisions` | `Division` | Year-scoped section (`A`, `B`, `C`) inside a class + optional class mentor | `academic_years`, `classes` |
| 15 | `division_batches` | `DivisionBatch` | Optional Day-1 practical/lab batches (`A1`, `A2`, `A3`) inside a division | `divisions` |
| 16 | `subjects` | `Subject` | Subject catalog owned by a department (theory, practical, elective metadata) | `departments`, `curriculum_semesters` |
| 17 | `subject_offerings` | `SubjectOffering` | Concrete offering in an `AcademicTerm` for a `Division`, `DivisionBatch`, or `ELECTIVE` | `academic_terms`, `curriculum_semesters`, `divisions`, `division_batches`, `subjects`, `grading_schemes` |
| 18 | `subject_teachers` | `SubjectTeacher` | Assigns primary/co-teachers (`staff_profiles`) to a `SubjectOffering` | `subject_offerings`, `staff_profiles` |
| 19 | `subject_enrollments` | `SubjectEnrollment` | Optional Day-1 student-level enrollment for `ELECTIVE` offerings | `subject_offerings`, `student_profiles`, `student_enrollments` |

### 2.4 People, Enrollments & Parent-Child Relationships (4 Models — Institution-Owned)
| # | Table (`@@map`) | Prisma Model | Purpose | Key Parent(s) |
| :--- | :--- | :--- | :--- | :--- |
| 20 | `student_profiles` | `StudentProfile` | Student identity in college (admission no, PRN, home department, graduation date) | `institution_memberships`, `departments` |
| 21 | `staff_profiles` | `StaffProfile` | Unified staff profile for `TEACHER`, `HOD`, and `PRINCIPAL` (employee code, dept) | `institution_memberships`, `departments` |
| 22 | `student_enrollments` | `StudentEnrollment` | Term-scoped placement in `(academic_term, curriculum_semester, division, optional batch)` + roll no | `student_profiles`, `academic_terms`, `curriculum_semesters`, `divisions`, `division_batches` |
| 23 | `parent_student_links` | `ParentStudentLink` | Verified M:N parent-child link with granular attendance/results/file-download flags | `institution_memberships`, `student_profiles`, `institution_invitations` |

### 2.5 Attendance, QR Engine & Post-Lock Corrections (4 Models — Institution-Owned)
| # | Table (`@@map`) | Prisma Model | Purpose | Key Parent(s) |
| :--- | :--- | :--- | :--- | :--- |
| 24 | `lecture_sessions` | `LectureSession` | Scheduled/live/locked lecture with QR config & optional geofence/Wi-Fi settings | `subject_offerings`, `staff_profiles` |
| 25 | `attendance_qr_tokens` | `AttendanceQrToken` | SHA-256 hash & sequence metadata of time-limited rotating QR challenges | `lecture_sessions` |
| 26 | `attendance_records` | `AttendanceRecord` | Authoritative student attendance, source, QR ref, optional geo/Wi-Fi signals & device exception | `lecture_sessions`, `student_profiles`, `attendance_qr_tokens`, `user_devices` |
| 27 | `attendance_correction_requests` | `AttendanceCorrectionRequest` | Post-lock teacher correction requests requiring HOD approval + audit | `lecture_sessions`, `attendance_records`, `staff_profiles` |

### 2.6 Course Resources, Assignments, Submissions & Private Object Storage (4 Models — Institution-Owned)
| # | Table (`@@map`) | Prisma Model | Purpose | Key Parent(s) |
| :--- | :--- | :--- | :--- | :--- |
| 28 | `course_resources` | `CourseResource` | Syllabus, lecture notes, lab manuals, slides & reference links per `SubjectOffering` | `subject_offerings`, `staff_profiles` |
| 29 | `assignments` | `Assignment` | Coursework issued for a `SubjectOffering` with deadlines & mark bounds | `subject_offerings`, `staff_profiles` |
| 30 | `assignment_submissions` | `AssignmentSubmission` | Authoritative submission per `(assignment, student)` with revision & grading state | `assignments`, `student_profiles`, `staff_profiles` |
| 31 | `file_assets` | `FileAsset` | S3/R2/MinIO object metadata, magic-byte MIME, SHA-256, malware scan status (exclusive arc) | `course_resources`, `assignments`, `assignment_submissions`, `users` |

### 2.7 Grading Schemes, Results Approval & SGPA/CGPA Readiness (7 Models — Institution-Owned)
| # | Table (`@@map`) | Prisma Model | Purpose | Key Parent(s) |
| :--- | :--- | :--- | :--- | :--- |
| 32 | `grading_schemes` | `GradingScheme` | Versioned configurable grading bands & aggregation rules (no hardcoded formulas) | `institutions` |
| 33 | `subject_assessment_components` | `SubjectAssessmentComponent` | Configurable Internal, External, Practical, Assignment, Viva components & weights | `subject_offerings` |
| 34 | `exam_cycles` | `ExamCycle` | Assessment cycles within an `AcademicTerm` | `academic_terms`, `grading_schemes` |
| 35 | `result_batches` | `ResultBatch` | Approval & publication unit (Class Dept HOD -> optional Subject Dept HOD -> Principal escalation) | `exam_cycles`, `subject_offerings`, `departments`, `grading_schemes` |
| 36 | `student_results` | `StudentResult` | Aggregated subject result, grade, credits earned & individual withholding (`is_withheld`, `withheld_reason`) | `result_batches`, `student_profiles`, `users` |
| 37 | `student_component_marks` | `StudentComponentMark` | Separate component-wise marks per student inside a `StudentResult` | `student_results`, `subject_assessment_components` |
| 38 | `student_term_summaries` | `StudentTermSummary` | Term SGPA/CGPA summary linked to exact `GradingScheme` version (enabled post validation) | `student_profiles`, `academic_terms`, `curriculum_semesters`, `grading_schemes` |

### 2.8 Notifications, Governance & Immutable Audit Logs (5 Models)
| # | Table (`@@map`) | Prisma Model | Purpose | Key Parent(s) |
| :--- | :--- | :--- | :--- | :--- |
| 39 | `notifications` | `Notification` | Unified Web & Android notification inbox | `institutions`, `users` |
| 40 | `notification_deliveries` | `NotificationDelivery` | BullMQ external delivery attempts (`PUSH_EXPO`, `EMAIL`, `SMS`) | `notifications`, `user_devices` |
| 41 | `retention_policies` | `RetentionPolicy` | Configurable per-institution retention durations & archival actions | `institutions`, `users` |
| 42 | `legal_holds` | `LegalHold` | Prevents automated archival or deletion on targeted cohorts/records | `institutions`, `users` |
| 43 | `audit_logs` | `AuditLog` | Append-only immutable audit trail (`actor_role` + `actor_platform_role`, JSON diffs & reason) | `institutions`, `users` |

---

## 3. Core Database Enums & State Transitions

All 46 enums are formally defined in [schema.prisma](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/prisma/schema.prisma). Key workflow state machines:

- **`InvitationStatus`**: `PENDING` → `ACCEPTED` | `EXPIRED` | `REVOKED`
- **`SubjectOfferingScope`**:
  - `DIVISION`: Mandatory for all students enrolled in `division_id`.
  - `DIVISION_BATCH`: Mandatory for students assigned to `division_batch_id` (`A1`, `A2`, `A3`).
  - `ELECTIVE`: Student-level enrollment required in `subject_enrollments` (`division_id` optional for cross-division electives).
- **`LectureSessionStatus`**: `SCHEDULED` → `ACTIVE` → `LOCKED` (or `CANCELLED`). Pre-lock edits are allowed directly by assigned Teacher (audited); post-lock edits require `AttendanceCorrectionRequest` approved by HOD.
- **`ResultBatchStatus`**:
  ```text
  DRAFT ──(Submit)──▶ SUBMITTED ──(Class HOD / Principal Approves)──▶ APPROVED ──▶ PUBLISHED ──▶ LOCKED
    ▲                     │                                              ▲
    │                     ├──(If requires_subject_dept_review = true)────┼──▶ PENDING_SECONDARY_REVIEW
    └──(Teacher Edits)◀───┴── REVISION_REQUESTED ◀──(Rejected w/ Remarks)┘       (Subject Dept HOD)
  ```
- **`StudentResultStatus`**: `PASS`, `FAIL`, `ABSENT`, `WITHHELD`, `EXEMPTED`
- **`TermResultStatus`**: `PENDING`, `PASS`, `ATKT`, `FAIL`, `WITHHELD`

---

## 4. Tenant Isolation & Domain Design Highlights

### 4.1 Multi-Institution Isolation
1. **Composite Tenant FKs:** Every parent table exposes `@@unique([institutionId, id])`, and every child references `(institutionId, parentId)`. Where sibling period consistency matters (`academic_year_id`, `academic_term_id`, `division_id`, `lecture_session_id`), 3- and 4-column composite FKs make invalid hierarchy pairings impossible at the database level.
2. **Prisma Client Extension + `AsyncLocalStorage`:** Automatically injects and validates `institutionId` on every institution-owned operation.
3. **Optional PostgreSQL Row-Level Security (RLS):** Transaction-scoped `set_config('app.current_institution_id', $1, true)` ensures connection-pool safety under PgBouncer.

### 4.2 Dynamic QR Attendance (Web & Android)
- **PostgreSQL + Redis Split:** Active rotating token hashes and replay counters (`SET qr:scan:{sessionId}:{studentId} 1 NX EX 300`) live briefly in Redis for fast O(1) classroom bursts, backed permanently by `attendance_qr_tokens` and `attendance_records` in PostgreSQL.
- **Duplicate & Anti-Proxy Enforcement:**
  - `UNIQUE (institution_id, lecture_session_id, student_profile_id)` blocks double-marking.
  - Partial unique index `WHERE scanned_device_id IS NOT NULL AND is_device_exception = FALSE` enforces 1 student per device per lecture while allowing audited shared-device / replacement-device exceptions (`device_exception_reason` + `device_exception_approved_by_user_id` + `audit_logs`).
- **Optional Risk Signals:** `require_geofence` and `require_wifi_signal` default to `false` for initial release; when enabled, `attendance_records` records coordinates, distance, BSSID hash, and evaluation JSON (`verification_signals`) without treating Wi-Fi alone as attendance proof.

### 4.3 Course Resources, Assignments, Private Storage & Parent Controls
- `course_resources` stores syllabus documents, lecture notes, lab manuals, slides, and reference links per `SubjectOffering`.
- Files are stored privately in MinIO (dev) or AWS S3 / Cloudflare R2 (prod). `file_assets` stores bucket, key, declared & magic-byte `detected_mime_type`, SHA-256 checksum, and malware `scan_status`.
- `CHECK (num_nonnulls(assignment_id, submission_id, course_resource_id) <= 1)` enforces exclusive ownership, never exposing permanent public URLs.
- `parent_student_links.can_download_submission_files` defaults to `false`, separating status/marks/feedback visibility (`can_view_assignments = true`) from raw submission downloads.

### 4.4 Results, Component Marks & SGPA/CGPA Readiness
- `subject_assessment_components` defines separate grading components (Internal, External, Practical, Assignment, Viva) per offering.
- `student_component_marks` stores raw component scores separately with `max_marks_snapshot`.
- `result_batches.grading_scheme_id` locks the exact `GradingScheme` version (grade bands + aggregation config) used when calculating `student_results` and `student_term_summaries` (`sgpa`, `cgpa`), avoiding any hardcoded university formulas until institutional regulations are validated.

### 4.5 Configurable Retention & Legal Holds
- `retention_policies` configures institutional retention per category (`ACADEMIC_RECORDS`, `AUDIT_LOGS`, `SECURITY_LOGIN_EVENTS`, `ATTENDANCE_QR_TOKENS`, `NOTIFICATIONS`, `FILE_ASSETS`, `EXAM_RECORDS`) using provisional operational defaults (e.g., 2,555 days / 7 years post-graduation or post-event) subject to institutional & Indian data-protection sign-off.
- `legal_holds` suspends automated archival or controlled deletion for targeted institutions, departments, terms, batches, or students; all retention changes and archival executions are logged in `audit_logs`.

---

## 5. Companion PostgreSQL Constraints (Applied in Initial Migration SQL)

Because Prisma schema syntax does not natively emit `CHECK` constraints, partial (`WHERE ...`) unique indexes, functional indexes (`LOWER(email)`), or triggers, the initial migration (`prisma migrate dev --create-only`) will append these PostgreSQL DDL rules:

```sql
-- ============================================================================
-- 1. PARTIAL & FUNCTIONAL UNIQUE INDEXES (SOFT-DELETE & ACTIVE-STATE SAFE)
-- ============================================================================
CREATE UNIQUE INDEX uq_institutions_code_active ON institutions (code) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX uq_institutions_domain_active ON institutions (LOWER(domain)) WHERE domain IS NOT NULL AND deleted_at IS NULL;

CREATE UNIQUE INDEX uq_users_email_active ON users (LOWER(email)) WHERE email IS NOT NULL AND deleted_at IS NULL;
CREATE UNIQUE INDEX uq_users_phone_active ON users (phone) WHERE phone IS NOT NULL AND deleted_at IS NULL;
CREATE UNIQUE INDEX uq_users_legacy_ref ON users (legacy_reference) WHERE legacy_reference IS NOT NULL;

CREATE UNIQUE INDEX uq_platform_role_active ON platform_role_assignments (user_id, role) WHERE revoked_at IS NULL;
CREATE UNIQUE INDEX uq_memberships_inst_user_active ON institution_memberships (institution_id, user_id) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX uq_membership_roles_active ON membership_roles (institution_id, membership_id, role) WHERE revoked_at IS NULL;

CREATE UNIQUE INDEX uq_departments_code_active ON departments (institution_id, code) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX uq_classes_code_active ON classes (institution_id, department_id, code) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX uq_subjects_code_active ON subjects (institution_id, code) WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX uq_academic_year_current ON academic_years (institution_id) WHERE is_current = TRUE;
CREATE UNIQUE INDEX uq_academic_term_current ON academic_terms (institution_id) WHERE is_current = TRUE;

-- SubjectOffering scope-aware uniqueness
CREATE UNIQUE INDEX uq_offering_division ON subject_offerings (institution_id, academic_term_id, division_id, subject_id)
  WHERE offering_scope = 'DIVISION';
CREATE UNIQUE INDEX uq_offering_batch ON subject_offerings (institution_id, academic_term_id, division_id, division_batch_id, subject_id)
  WHERE offering_scope = 'DIVISION_BATCH';
CREATE UNIQUE INDEX uq_offering_elective_class ON subject_offerings (institution_id, academic_term_id, curriculum_semester_id, academic_class_id, subject_id)
  WHERE offering_scope = 'ELECTIVE' AND division_id IS NULL AND academic_class_id IS NOT NULL;
CREATE UNIQUE INDEX uq_offering_elective_inst ON subject_offerings (institution_id, academic_term_id, curriculum_semester_id, subject_id)
  WHERE offering_scope = 'ELECTIVE' AND division_id IS NULL AND academic_class_id IS NULL;

CREATE UNIQUE INDEX uq_subject_teachers_active ON subject_teachers (institution_id, subject_offering_id, staff_profile_id) WHERE unassigned_at IS NULL;
CREATE UNIQUE INDEX uq_subject_teachers_primary ON subject_teachers (institution_id, subject_offering_id) WHERE is_primary = TRUE AND unassigned_at IS NULL;

CREATE UNIQUE INDEX uq_student_adm_active ON student_profiles (institution_id, admission_number) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX uq_student_prn_active ON student_profiles (institution_id, university_prn) WHERE university_prn IS NOT NULL AND deleted_at IS NULL;
CREATE UNIQUE INDEX uq_staff_emp_active ON staff_profiles (institution_id, employee_code) WHERE deleted_at IS NULL;

-- Anti-Proxy 1-Device-Per-Lecture Default Lock (respects audited exceptions)
CREATE UNIQUE INDEX uq_attendance_device_per_lecture ON attendance_records (institution_id, lecture_session_id, scanned_device_id)
  WHERE scanned_device_id IS NOT NULL AND is_device_exception = FALSE;

-- Legacy ETL Idempotency Partial Unique Indexes
CREATE UNIQUE INDEX uq_dept_legacy ON departments (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_year_legacy ON academic_years (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_term_legacy ON academic_terms (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_class_legacy ON classes (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_div_legacy ON divisions (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_subject_legacy ON subjects (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_student_legacy ON student_profiles (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_staff_legacy ON staff_profiles (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_enrollment_legacy ON student_enrollments (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_lecture_legacy ON lecture_sessions (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_attendance_legacy ON attendance_records (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_assignment_legacy ON assignments (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_resource_legacy ON course_resources (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_offering_legacy ON subject_offerings (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_submission_legacy ON assignment_submissions (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_exam_cycle_legacy ON exam_cycles (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_result_batch_legacy ON result_batches (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_student_result_legacy ON student_results (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;
CREATE UNIQUE INDEX uq_term_summary_legacy ON student_term_summaries (institution_id, legacy_reference) WHERE legacy_reference IS NOT NULL;

-- ============================================================================
-- 2. DOMAIN & INVARIANT CHECK CONSTRAINTS
-- ============================================================================
ALTER TABLE users ADD CONSTRAINT chk_users_contact CHECK (email IS NOT NULL OR phone IS NOT NULL);
ALTER TABLE users ADD CONSTRAINT chk_users_failed_logins CHECK (failed_login_attempts >= 0);

ALTER TABLE institution_invitations ADD CONSTRAINT chk_invitation_contact CHECK (email IS NOT NULL OR phone IS NOT NULL);
ALTER TABLE institution_invitations ADD CONSTRAINT chk_invitation_parent_target CHECK (
  (student_profile_id IS NULL AND relationship_type IS NULL)
  OR (intended_role = 'PARENT' AND student_profile_id IS NOT NULL AND relationship_type IS NOT NULL)
);

ALTER TABLE academic_years ADD CONSTRAINT chk_academic_year_dates CHECK (end_date > start_date);
ALTER TABLE academic_terms ADD CONSTRAINT chk_academic_term_dates CHECK (end_date > start_date);
ALTER TABLE academic_terms ADD CONSTRAINT chk_academic_term_num CHECK (term_number BETWEEN 1 AND 4);
ALTER TABLE curriculum_semesters ADD CONSTRAINT chk_curriculum_sem_num CHECK (semester_number BETWEEN 1 AND 12);
ALTER TABLE curriculum_semesters ADD CONSTRAINT chk_curriculum_sem_year CHECK (year_level BETWEEN 1 AND 6);
ALTER TABLE classes ADD CONSTRAINT chk_classes_year_level CHECK (year_level BETWEEN 1 AND 10);
ALTER TABLE divisions ADD CONSTRAINT chk_divisions_capacity CHECK (max_capacity IS NULL OR max_capacity > 0);
ALTER TABLE division_batches ADD CONSTRAINT chk_batches_capacity CHECK (max_capacity IS NULL OR max_capacity > 0);

ALTER TABLE subjects ADD CONSTRAINT chk_subjects_marks CHECK (
  credits >= 0 AND default_max_marks > 0 AND default_passing_marks >= 0 AND default_passing_marks <= default_max_marks
);
ALTER TABLE subject_offerings ADD CONSTRAINT chk_offering_marks CHECK (max_marks > 0 AND passing_marks >= 0 AND passing_marks <= max_marks);
ALTER TABLE subject_offerings ADD CONSTRAINT chk_offering_scope_consistency CHECK (
  (offering_scope = 'DIVISION' AND academic_class_id IS NOT NULL AND division_id IS NOT NULL AND division_batch_id IS NULL)
  OR (offering_scope = 'DIVISION_BATCH' AND academic_class_id IS NOT NULL AND division_id IS NOT NULL AND division_batch_id IS NOT NULL)
  OR (offering_scope = 'ELECTIVE' AND division_batch_id IS NULL AND (division_id IS NULL OR academic_class_id IS NOT NULL))
);

ALTER TABLE lecture_sessions ADD CONSTRAINT chk_lecture_window CHECK (scheduled_end_at > scheduled_start_at);
ALTER TABLE lecture_sessions ADD CONSTRAINT chk_qr_rotation CHECK (qr_rotation_seconds BETWEEN 5 AND 120);
ALTER TABLE lecture_sessions ADD CONSTRAINT chk_geofence_fields CHECK (
  require_geofence = FALSE OR (geofence_lat IS NOT NULL AND geofence_lng IS NOT NULL AND geofence_radius_m > 0)
);
ALTER TABLE attendance_qr_tokens ADD CONSTRAINT chk_qr_expiry CHECK (expires_at > issued_at);
ALTER TABLE attendance_records ADD CONSTRAINT chk_device_exception_audit CHECK (
  is_device_exception = FALSE OR (device_exception_reason IS NOT NULL AND device_exception_approved_by_user_id IS NOT NULL)
);
ALTER TABLE attendance_correction_requests ADD CONSTRAINT chk_correction_status_diff CHECK (previous_status <> requested_status);
ALTER TABLE attendance_correction_requests ADD CONSTRAINT chk_correction_maker_checker CHECK (
  reviewed_by_staff_id IS NULL OR requested_by_staff_id <> reviewed_by_staff_id
);

ALTER TABLE assignments ADD CONSTRAINT chk_assignment_marks CHECK (
  max_marks > 0 AND (passing_marks IS NULL OR (passing_marks >= 0 AND passing_marks <= max_marks))
);
ALTER TABLE assignments ADD CONSTRAINT chk_assignment_cutoff CHECK (late_cutoff_at IS NULL OR late_cutoff_at >= due_at);
ALTER TABLE assignment_submissions ADD CONSTRAINT chk_submission_marks CHECK (
  attempt_count >= 1 AND (marks_obtained IS NULL OR marks_obtained >= 0)
);
ALTER TABLE file_assets ADD CONSTRAINT chk_file_size CHECK (size_bytes > 0);
ALTER TABLE file_assets ADD CONSTRAINT chk_file_exclusive_arc CHECK (num_nonnulls(assignment_id, submission_id, course_resource_id) <= 1);

ALTER TABLE grading_schemes ADD CONSTRAINT chk_grading_scheme_pct CHECK (passing_percentage BETWEEN 0 AND 100);
ALTER TABLE grading_schemes ADD CONSTRAINT chk_grading_scheme_pts CHECK (max_grade_points IS NULL OR max_grade_points > 0);
ALTER TABLE grading_schemes ADD CONSTRAINT chk_grading_scheme_dates CHECK (effective_to IS NULL OR effective_to >= effective_from);

ALTER TABLE subject_assessment_components ADD CONSTRAINT chk_component_bounds CHECK (
  max_marks > 0 AND min_passing_marks >= 0 AND min_passing_marks <= max_marks AND weight_percentage > 0 AND weight_percentage <= 100
);
ALTER TABLE exam_cycles ADD CONSTRAINT chk_exam_submission_window CHECK (
  submission_closes_at IS NULL OR submission_opens_at IS NULL OR submission_closes_at > submission_opens_at
);
ALTER TABLE result_batches ADD CONSTRAINT chk_batch_marks CHECK (max_marks > 0 AND passing_marks >= 0 AND passing_marks <= max_marks);
ALTER TABLE result_batches ADD CONSTRAINT chk_batch_scheme_required CHECK (
  status IN ('DRAFT', 'REVISION_REQUESTED') OR grading_scheme_id IS NOT NULL
);
ALTER TABLE result_batches ADD CONSTRAINT chk_batch_maker_checker_l1 CHECK (
  submitted_by_staff_id IS NULL OR reviewed_by_staff_id IS NULL OR submitted_by_staff_id <> reviewed_by_staff_id
);
ALTER TABLE result_batches ADD CONSTRAINT chk_batch_maker_checker_l2 CHECK (
  submitted_by_staff_id IS NULL OR secondary_reviewed_by_staff_id IS NULL OR submitted_by_staff_id <> secondary_reviewed_by_staff_id
);
ALTER TABLE student_results ADD CONSTRAINT chk_result_marks CHECK (
  total_max_marks > 0 AND (total_marks_obtained IS NULL OR (total_marks_obtained >= 0 AND total_marks_obtained <= total_max_marks))
);
ALTER TABLE student_results ADD CONSTRAINT chk_result_absent CHECK ((is_absent = TRUE AND total_marks_obtained IS NULL) OR (is_absent = FALSE));
ALTER TABLE student_results ADD CONSTRAINT chk_result_withheld_audit CHECK (
  is_withheld = FALSE OR (withheld_reason IS NOT NULL AND withheld_by_user_id IS NOT NULL AND withheld_at IS NOT NULL)
);
ALTER TABLE audit_logs ADD CONSTRAINT chk_audit_role_exclusivity CHECK (
  NOT (actor_role IS NOT NULL AND actor_platform_role IS NOT NULL)
);
ALTER TABLE student_component_marks ADD CONSTRAINT chk_component_marks CHECK (
  max_marks_snapshot > 0 AND (marks_obtained IS NULL OR (marks_obtained >= 0 AND marks_obtained <= max_marks_snapshot))
);
ALTER TABLE student_component_marks ADD CONSTRAINT chk_component_absent CHECK ((is_absent = TRUE AND marks_obtained IS NULL) OR (is_absent = FALSE));
ALTER TABLE student_term_summaries ADD CONSTRAINT chk_term_credits CHECK (
  total_credits_attempted >= 0 AND total_credits_earned >= 0 AND total_credits_earned <= total_credits_attempted
);

ALTER TABLE retention_policies ADD CONSTRAINT chk_retention_days CHECK (retention_days > 0);
ALTER TABLE legal_holds ADD CONSTRAINT chk_legal_hold_scope CHECK (
  (scope_type = 'INSTITUTION' AND scope_entity_id IS NULL)
  OR (scope_type <> 'INSTITUTION' AND scope_entity_id IS NOT NULL)
);

-- ============================================================================
-- 3. IMMUTABILITY & INTEGRITY TRIGGERS
-- ============================================================================
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation() RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only and cannot be updated or deleted';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

CREATE OR REPLACE FUNCTION prevent_parent_self_link() RETURNS TRIGGER AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM student_profiles sp
    WHERE sp.institution_id = NEW.institution_id
      AND sp.id = NEW.student_profile_id
      AND sp.membership_id = NEW.parent_membership_id
  ) THEN
    RAISE EXCEPTION 'A student membership cannot be linked as their own parent';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_parent_student_no_self_link
  BEFORE INSERT OR UPDATE ON parent_student_links
  FOR EACH ROW EXECUTE FUNCTION prevent_parent_self_link();

CREATE OR REPLACE FUNCTION verify_component_mark_offering() RETURNS TRIGGER AS $$
DECLARE
  batch_offering_id UUID;
  comp_offering_id UUID;
BEGIN
  SELECT rb.subject_offering_id INTO batch_offering_id
  FROM student_results sr
  JOIN result_batches rb ON rb.institution_id = sr.institution_id AND rb.id = sr.result_batch_id
  WHERE sr.institution_id = NEW.institution_id AND sr.id = NEW.student_result_id;

  SELECT sac.subject_offering_id INTO comp_offering_id
  FROM subject_assessment_components sac
  WHERE sac.institution_id = NEW.institution_id AND sac.id = NEW.assessment_component_id;

  IF batch_offering_id IS DISTINCT FROM comp_offering_id THEN
    RAISE EXCEPTION 'Assessment component does not belong to the result batch subject offering';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_component_mark_same_offering
  BEFORE INSERT OR UPDATE ON student_component_marks
  FOR EACH ROW EXECUTE FUNCTION verify_component_mark_offering();
```
