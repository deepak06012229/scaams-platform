# SCAAMS 2.0 — Architecture Decision Records, Migration Plan & Remaining Assumptions

> **Status:** Updated per Approved Architecture Decisions (Pre-Migration Final Review)  
> **Prisma Schema Proposal:** [schema.prisma](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/prisma/schema.prisma)  
> **Related Documents:** [DATABASE_DESIGN.md](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/docs/architecture/DATABASE_DESIGN.md) | [ER_DIAGRAM.md](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/docs/architecture/ER_DIAGRAM.md) | [ROLE_PERMISSION_MATRIX.md](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/docs/architecture/ROLE_PERMISSION_MATRIX.md)

---

## 1. Confirmed Architecture Decision Records (ADRs)

### ADR-001: Scoped Platform Role (`PLATFORM_ADMIN`) vs Institution Roles
- **Approved Decision:** Use `platform_role_assignments` (`PLATFORM_ADMIN`) instead of a boolean `is_platform_admin` flag on `users`, keeping platform-level tenancy governance completely separated from college roles (`membership_roles`).
- **Onboarding Flow:** Initial `PLATFORM_ADMIN` and first institution are bootstrapped via secure CLI/seed. Subsequent institutions and their initial `PRINCIPAL` are onboarded through `institution_invitations` using single-use, expiring hashed tokens.

### ADR-002: Multi-Role Memberships & Cross-Department Result Approval
- **Approved Decision:** Support multiple roles per user within the same institution (`HOD + TEACHER`, `TEACHER + PARENT`, `PRINCIPAL + TEACHER` where policy permits) via `institution_memberships` + `membership_roles`.
- **Cross-Department Results:** `result_batches` stores both `approving_department_id` (Class Department HOD, default approver) and `subject_department_id` separately, supports optional second-level review (`requires_subject_dept_review`), and escalates to `PRINCIPAL` (`escalated_to_principal = true`) whenever the submitting teacher is also the designated HOD approver.

### ADR-003: Separation of Academic Terms vs Curriculum Semesters + Optional Batches & Electives
- **Approved Decision:** Separate calendar terms (`academic_terms`: `Odd 2026–27`, `Even 2026–27`) from curriculum levels (`curriculum_semesters`: `Semester 1..8`).
- **Day-1 Optional Extensions:** Support practical/lab batches (`division_batches`: `A1`, `A2`, `A3`) and student-level electives (`subject_enrollments`) optionally—colleges that only use division-wide core offerings need zero rows in `division_batches` or `subject_enrollments`.

### ADR-004: Hybrid Dynamic QR Attendance with Audited Exceptions & Post-Lock HOD Approval
- **Approved Decision:** Allow Web and Android QR scanning using signed, rotating, time-limited, replay-protected tokens (`attendance_qr_tokens` in PostgreSQL + short-TTL active/replay cache in Redis).
- **Risk Controls:** Default 1-student-per-device-per-lecture lock enforced via partial unique index (`WHERE scanned_device_id IS NOT NULL AND is_device_exception = FALSE`), with audited exceptions (`is_device_exception = TRUE`) for shared or replaced phones. GPS geofencing and campus Wi-Fi BSSID signals are optional (`false` by default) and logged as verification signals, never sole attendance proof.
- **Post-Lock Immutability:** Teachers may correct attendance before lock; after `LOCKED`, edits go through `attendance_correction_requests` requiring HOD approval and immutable `audit_logs`.

### ADR-005: Component-Wise Grading, Scheme Versioning & SGPA/CGPA Readiness
- **Approved Decision:** Store component-wise marks separately (`subject_assessment_components` + `student_component_marks`), aggregate via configurable `grading_schemes` rules, and preserve `grading_scheme_id` version per published `result_batches` and `student_term_summaries`.
- **No Unverified Formulas:** `student_term_summaries` prepares `sgpa` and `cgpa` storage without hardcoding University of Mumbai or other formulas until validated against official regulations.

### ADR-006: Private S3-Compatible Object Storage & Parent File Boundaries
- **Approved Decision:** Store files privately in S3-compatible object storage (MinIO in dev; configurable AWS S3 or Cloudflare R2 in prod). Validate extension, MIME type, magic-byte content (`detected_mime_type`), and malware scan (`scan_status`), serving downloads solely via short-lived signed URLs.
- **Parent Access:** Parents see status, marks, and teacher feedback (`can_view_assignments = true`) while raw submission downloads remain disabled (`can_download_submission_files = false`) unless explicitly authorized by policy.

### ADR-007: Authentication & Verified Parent Onboarding
- **Approved Decision:** Primary email + Argon2id password login (`HttpOnly; Secure; SameSite` cookies on Web; short-lived JWT + rotating refresh tokens on Android), optional phone OTP recovery, and future SSO readiness.
- **Parent Verification:** Only admin-imported or single-use expiring invitation code links (`institution_invitations`) create trusted `VERIFIED` `parent_student_links`; unverified students cannot self-link parents.

### ADR-008: Configurable Retention Policies & Legal Holds
- **Approved Decision:** Replace hardcoded purge timelines with institution-configurable `retention_policies` (provisional operational defaults: 7 years post-graduation for academic records, 7 years post-event for `audit_logs`, separate security login event retention) plus `legal_holds` to block archival/deletion under active investigations, all audited in `audit_logs`.

### ADR-009: Controlled Legacy ETL Migration (Python Flask / SQLite / SQLAlchemy)
- **Approved Decision:** Extract, clean, validate, and stage legacy SQLite records into PostgreSQL using `legacy_reference` columns and partial unique indexes for idempotency, excluding test accounts, duplicates, dummy data, and broken links, with full pre-cutover reconciliation reports.

---

## 2. Proposed Migration Plan (Incremental & Non-Destructive)

### Phase A — Schema & Initial Migration Setup (Upon Final Approval)
1. **Initialize Prisma Workspace (`Prisma 7+`):** Configure `prisma.config.ts` with PostgreSQL 16+ `DATABASE_URL`, install `@prisma/client` / `@prisma/adapter-pg`, and add UUIDv7 helper utility in NestJS alongside [schema.prisma](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/prisma/schema.prisma).
2. **Generate Initial Migration Draft (`--create-only`):**
   - Run `npx prisma migrate dev --create-only --name init_scaams_v2_schema`.
   - Append the **Companion PostgreSQL Constraints SQL** ([DATABASE_DESIGN.md §5](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/docs/architecture/DATABASE_DESIGN.md#5-companion-postgresql-constraints-applied-in-initial-migration-sql)) (partial unique indexes, functional `LOWER(email)` unique index, domain `CHECK` constraints, `student_component_marks` cross-offering trigger, `audit_logs` immutability trigger, `parent_student_links` self-link trigger, and `REVOKE UPDATE, DELETE` permissions for the app DB role).
3. **Apply & Verify Against Clean Postgres 16:**
   - Apply via `npx prisma migrate deploy` (staging/CI) and verify via integration tests:
     - Cross-tenant composite FK rejection test.
     - Maker-checker self-approval rejection test.
     - Duplicate attendance & device-lock partial index test + audited exception test.
     - `audit_logs` `UPDATE`/`DELETE` trigger rejection test.
4. **Secure Bootstrap Seed (`prisma/seed.ts`):**
   - Idempotently seed `PLATFORM_ADMIN`, optional initial `Institution` + `curriculum_semesters` (Sem 1–8) + default `retention_policies` + initial `PRINCIPAL` invitation token (never hardcoded weak passwords).

### Phase B — Incremental Future Migrations Policy
1. **Strictly Incremental Migrations:** Every subsequent change uses `prisma migrate dev` (dev) and `prisma migrate deploy` (staging/prod). `prisma db push` is forbidden outside local scratch prototypes.
2. **No Unreviewed Destructive Changes:** Any migration containing `DROP TABLE`, `DROP COLUMN`, `ALTER COLUMN ... TYPE`, or `TRUNCATE` requires explicit architectural review and an **Expand-and-Contract** two-release rollout.
3. **Lock-Safe Production Operations:** New `CHECK` constraints use `NOT VALID` followed by `VALIDATE CONSTRAINT`; large-table indexes use `CREATE INDEX CONCURRENTLY`.

### Phase C — Legacy Flask/SQLite ETL Migration Pipeline (Separate Pre-Launch Phase)
1. **Inspect & Profile Source SQLite DB:** Export schema + data quality report (orphans, missing emails/roll numbers, duplicate identities, non-UTC naive timestamps, test accounts).
2. **Staging Dry-Run Import:** Execute idempotent TypeScript/Python ETL script against a staging PostgreSQL clone, mapping SQLite primary keys to `legacy_reference` (`<legacy_table>:<legacy_id>`).
3. **Reconcile & Obtain Sign-Off:** Generate automated reconciliation report comparing source vs target counts (students, valid attendance marks, assignments, exam marks) before approving production cutover.

---

## 3. Remaining Assumptions to Confirm Before Initial Migration

While all major architectural questions are resolved, the following implementation-level assumptions should be confirmed (or acknowledged as configurable defaults):

1. **Curriculum Semesters Scope (`1..8` vs Multi-Degree Lengths):**
   - *Assumption:* `curriculum_semesters` is institution-scoped (`semester_number` 1..12, `year_level` 1..6) so 4-year B.Tech (Sem 1–8), 3-year degree (Sem 1–6), or 2-year PG (Sem 1–4) programs within the same college can share canonical semester labels without duplicating rows per department.
   - *Alternative:* If a college wants department-specific semester structures (e.g., different credit thresholds per degree program), `curriculum_semesters` or a `programs` table can be introduced before initial migration.
2. **Lab Batch Assignment Granularity:**
   - *Assumption:* A student enrolled in a division belongs to at most **one** `division_batch` (`A1`, `A2`, `A3`) per `academic_term` (`student_enrollments.division_batch_id`), used across all practical offerings of that division.
   - *Alternative:* If a division uses *different* batch splits for different labs (e.g., Batch A1 for Physics Lab vs Group X for Workshop), those offerings would use `offering_scope = 'ELECTIVE'` + `subject_enrollments`.
3. **Class-Level / Institution-Wide `SubjectOffering` Approving Department:**
   - *Assumption:* When `offering_scope = 'ELECTIVE'` spans multiple divisions of the same class (`academic_class_id` set, `division_id = NULL`), `approving_department_id` on `result_batches` is the `AcademicClass.departmentId`. For cross-department open electives (`academic_class_id = NULL`), `approving_department_id` defaults to `Subject.departmentId`.
4. **Principal Role Separation in `ResultBatch`:**
   - *Assumption:* When an HOD submits marks for a subject they teach, `escalated_to_principal = true` routes approval to a user holding `PRINCIPAL` (or another designated independent approver configured in `institution_settings`), and `reviewed_by_staff_id` records that approver's `StaffProfile.id` (requiring every `PRINCIPAL` to also have a `staff_profiles` row).
5. **Security & Login Events Storage Boundary:**
   - *Assumption:* High-value security events (failed login lockouts, role grants/revocations, suspicious QR replay / device collision attempts, retention policy updates) write to `audit_logs` (`actor_type`, `action`, `ip_address`, `created_at`), while raw high-frequency HTTP access logs go to structured application logs—avoiding a separate bloated `login_events` table unless dedicated queryable login-history analytics are required for users.
6. **File Size & Malware Scanner Integration:**
   - *Assumption:* Initial `25 MB` max upload limit and allowed MIME allowlists live in `institutions.settings` (configurable per institution/category), enforced before issuing S3/MinIO pre-signed upload URLs; an async BullMQ ClamAV/scanner worker updates `file_assets.scan_status` from `PENDING` to `CLEAN`/`INFECTED` before allowing signed downloads.
7. **Legacy SQLite Schema Availability:**
   - *Assumption:* The existing Python Flask + SQLite database file/schema will be inspected in a subsequent step to write the exact ETL mapping script; no fields from that SQLite schema have been guessed or hardcoded yet beyond nullable `legacy_reference` columns.
8. **Prisma 7+ Client Generator & `prisma.config.ts`:**
   - *Assumption:* `prisma/schema.prisma` targets Prisma 7+ (`provider = "prisma-client"`, `output = "./generated"`, datasource URL externalized for `prisma.config.ts`). During NestJS bootstrap, `PrismaService` will connect using `@prisma/adapter-pg` and `prisma.config.ts` (or switch `provider` to `"prisma-client-js"` if pinning Prisma 6).
9. **Soft-Deleted Identifiers & Uniqueness:**
   - *Assumption:* Standard `UNIQUE` constraints on `users.email`, `users.phone`, `student_profiles.admission_number`, `staff_profiles.employee_code`, `departments.code`, and `subjects.code` intentionally block duplicate reuse of academic/identity identifiers. When a `User` is permanently anonymized under privacy deletion, `email` and `phone` are scrubbed to `NULL` (or anonymized tombstones) while preserving `audit_logs`.
