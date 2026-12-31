# SCAAMS 2.0 — Development Log

> **Organization:** EditoLabs  
> **Repository:** `scaams-platform` (`https://github.com/deepak06012229/scaams-platform.git`)

---

## 2026-12-27 — Infrastructure & Database Implementation Resume

### Milestone 0A: Architecture Blueprint & Schema Implementation (Pre-Migration)
- Completed complete backend architecture blueprint (`documentation/backend/`, 11 technical documents including `SCHEMA_CHANGE_REGISTER.md` with G1–G11, 21 new models, Transactional Outbox, and SaaS subscription capability).
- Updated `prisma/schema.prisma` (`66` models, `71` enums) and generated Prisma Client `7.8.0`.
- Executed `npx prisma format` and `npx prisma validate` (`0` errors, `0` warnings).
- Verified offline Prisma PostgreSQL DDL (`66` tables, `233` FKs: `207` `RESTRICT`, `20` `SET NULL`, `6` `CASCADE`; `98` unique indexes, `104` non-unique indexes) against `database/sql/001_companion_constraints.sql` (`0` errors).

### Milestone 0B: Docker Infrastructure Setup (Completed)
- Verified Docker `29.10.2` and Docker Compose `v5.8.1` with `infrastructure/docker/docker-compose.yml` (`docker compose config` passed exit `0`).
- Resolved Docker Hub / Quay `minio/minio` & `minio/mc` access restrictions by switching MinIO services cleanly to `pgsty/minio:latest` and `pgsty/mc:latest` (verifying `curl`, `mc`, and `/usr/bin/docker-entrypoint.sh`).
- Started and verified local containers via `docker compose up -d`:
  - `scaams-postgres` (`postgres:16-alpine`, `5432`): healthy; PostgreSQL 16.16 running with `scaams` and least-privilege `scaams_app` role.
  - `scaams-redis` (`redis:7-alpine`, `6379`): healthy; verified `PING` -> `+PONG`.
  - `scaams-minio` (`pgsty/minio:latest`, `9000`/`9001`) + `scaams-minio-init` (exited `0`): healthy; private bucket `scaams-private` created and accessible (`200 OK` on `/minio/health/live`).
  - `scaams-mailpit` (`axllent/mailpit:latest`, `1025`/`8025`): healthy; SMTP banner verified (`220 ... Mailpit ESMTP Service ready`) and web API `200 OK`.
  - `scaams-clamav`: configured under optional `security` Compose profile (`CLAMAV_ENABLED=false` in local `.env`).

### Milestone 0C: Initial Database Migration & Constraint Verification (Completed)
- Appended `REVOKE UPDATE, DELETE ON TABLE audit_logs, enrollment_movement_logs, result_publication_histories FROM scaams_app;` to `database/sql/001_companion_constraints.sql`.
- Generated initial Prisma migration (`prisma/migrations/20261227141128_init_scaams_v2_schema/migration.sql`, `--create-only`), inspected SQL (`0` destructive `DROP`/`TRUNCATE`/`DELETE FROM` statements; `71` enums, `66` tables, `233` FKs, `13` Prisma partial indexes), and integrated `001_companion_constraints.sql`.
- Applied migration cleanly via `npx prisma migrate deploy` and verified `npx prisma migrate status` (`Database schema is up to date!`).
- Verified live PostgreSQL 16 catalog: `67` tables (`66` domain + `_prisma_migrations`), `71` enums, `16` triggers, `3` `btree_gist` exclusion constraints, `67` check constraints, `233` foreign keys.
- Added automated PostgreSQL integration suite [`tests/database/constraints.test.ts`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/tests/database/constraints.test.ts) (`npm run test:db`) and ran `npx tsx --test tests/database/constraints.test.ts`: **8/8 suites PASS, 0 failures, 0 skipped** (covering G1–G11, `AttendanceQrToken` deletion retaining `AttendanceRecord` scope, HOD escalation maker-checker, bidirectional assignment marks triggers, `btree_gist` timetable exclusions, composite tenant FKs, append-only triggers + `scaams_app` `DELETE`/`UPDATE` privilege denials, and Prisma 7 `@prisma/adapter-pg` client query).
- Committed & pushed Step 1 + Step 2 baseline to `origin/main` (`a65aab2`).

### Milestone 0D: Phase 0 Monorepo Foundation, Outbox & Infrastructure Verification (Completed)
- Built shared TypeScript workspace packages: `@scaams/constants` (canonical permissions matrix, error codes, BullMQ queues, headers/cookies), `@scaams/shared-types`, `@scaams/validation` (strict Zod environment schema & crypto/identifier helpers), `@scaams/api-client` (cookie & mobile bearer HTTP client), and `@scaams/ui-tokens`.
- Built `@scaams/api` and separate headless `@scaams/worker` sharing one NestJS modular monolith codebase: `AppConfigModule`, `AppLoggerModule` (`nestjs-pino` with secret/cookie/password/BSSID redaction), `RequestContext` (`AsyncLocalStorage`), `GlobalExceptionFilter`, `ResponseTransformInterceptor`, `GlobalValidationPipe`, `PrismaModule` (`@prisma/adapter-pg` + txn-scoped `app.current_institution_id`), `RedisModule` (`CacheService`), `QueueModule` (`BullModule` across 8 domain queues), `OutboxModule` (`OutboxWriterService` + `FOR UPDATE SKIP LOCKED` `OutboxDispatcherService`), `StorageModule` (private MinIO/S3 presigned PUT/GET), `MailModule` (SMTP/Mailpit), and `HealthModule` (`/api/v1/health/live` & `/api/v1/health/ready`, plus Swagger `/api/docs`).
- Implemented idempotent `prisma/seed.ts` seeding 4 SaaS `SubscriptionPlan` tiers (`FREE_TRIAL`, `STARTER`, `STANDARD`, `ENTERPRISE`) and optional env-gated `PLATFORM_ADMIN` bootstrap (`SEED_PLATFORM_ADMIN_*`).
- Ran `npm run build` (all 7 workspaces compiled cleanly, exit `0`), `npx prisma db seed` (`seededPlans: 4`), `npm run test:db` (**8/8 PASS**), and `npm run test:phase0` (**8/8 PASS**: Zod env check, `/health/live`, `/health/ready`, Swagger `/api/docs-json`, `@scaams/api-client`, PostgreSQL txn RLS setting, Redis tenant isolation, MinIO private bucket presign roundtrip & unsigned `403`, Argon2id verify, Mailpit SMTP verify, and Transactional Outbox atomic rollback + Worker BullMQ relay).
- Committed & pushed Phase 0 foundation to `origin/main` (`e557ebc`).

### Milestone 1: Phase 1 — Authentication, MFA, Multi-Tenant Sessions & Scoped RBAC (Completed)
- Implemented 3-stage global guard pipeline (`JwtAuthGuard`, `TenantMembershipGuard`, `RolesPermissionsGuard`) + `RateLimitService` enforcing: Bearer JWT (mobile) & `HttpOnly`/`SameSite` cookies + double-submit `X-CSRF-Token` (web), Redis JTI revocation, `passwordChangedAt` invalidation, `X-Institution-Id` spoofing prevention, and strict `PLATFORM_ADMIN` separation from institutional academic data.
- Implemented `AuditLogsModule` (`GET /api/v1/audit-logs`, PII/secret sanitization, cursor pagination), `RolesPermissionsModule` (`/roles-permissions/me`, `/catalog`, `/memberships/:id/roles` requiring `StaffProfile` for `TEACHER`/`HOD`/`PRINCIPAL`), `UsersModule` (`/users/me`, `/devices`), `PlatformAdminModule` (`/platform/plans`, `/platform/institutions`, `/status`, `/invite-principal`, `/platform/audit-logs`), `InstitutionsModule` (`/institution`, `/settings`, `/onboarding-status`), `MembershipsModule` (`/memberships`, `/status`, `/invitations/*` with subscription seat-cap enforcement and `STUDENT`/`PARENT`/`StaffProfile` onboarding), and `AuthModule` (`/auth/login`, `/refresh` with family reuse detection, `/logout`, `/logout-all`, `/sessions`, `/switch-institution`, `/change-password`, `/forgot-password`, `/reset-password`, `/verify-email`, `/resend-verification`, and `/auth/mfa/*` with AES-256-GCM encrypted TOTP secrets + anti-replay step lock + single-use backup codes).
- Verified via complete regression suite (`npm run build && npm run test:all`):
  - `npm run test:db` (`tsx --test`): **8/8 PASS, 0 failures, 0 skipped**
  - `npm run test:phase0` (`tsx --test`): **8/8 PASS, 0 failures, 0 skipped**
  - `npm run test:phase1` (`jest --config apps/api/jest.config.cjs --runInBand`): **4/4 suites PASS, 0 failures, 0 skipped** (covering strict `forbidNonWhitelisted` DTOs, Web CSRF, `PLATFORM_ADMIN` isolation, all 5 institutional role invitations/RBAC, refresh rotation & family reuse revocation, `429` rate limit, brute-force lockout, password reset, email verification, TOTP MFA anti-replay + backup codes, multi-institution switching, tenant suspension, and membership suspension).
- Committed & pushed Phase 1 milestone to `origin/main` (`f47cbda`).

## 2026-12-31 — Phase 2: Academic Structure, Timetable, Curriculum, People & Parents

### Milestone 2.1: DepartmentsModule (`/api/v1/departments`) (Completed)
- Added shared pagination & allowlisted sort helpers in [`pagination-query.dto.ts`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/common/dto/pagination-query.dto.ts) and Phase 2 domain error codes (`RESOURCE_IN_USE`, `CAPACITY_EXCEEDED`, `SELF_LINK_FORBIDDEN`) in [`packages/constants/src/index.ts`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/packages/constants/src/index.ts).
- Implemented [`DepartmentsModule`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/modules/academic/departments/departments.module.ts): `GET /departments`, `GET /departments/:id`, `POST /departments`, `PATCH /departments/:id`, `PUT /departments/:id/hod` (transactionally validates active staff membership and syncs/revokes `HOD` `MembershipRole`), and `DELETE /departments/:id` (soft-delete guarded against active classes/subjects/staff/students).
- Executed `npm run build` (`0` errors across all 7 workspaces) and `npx jest --config apps/api/jest.config.cjs tests/phase2/departments.spec.ts --runInBand`: **2/2 tests PASS, 0 failures, 0 skipped**.
- Committed & pushed Milestone 2.1 (`db3d30f`).

### Milestone 2.2: AcademicYearsModule & AcademicTermsModule (Completed)
- Implemented [`AcademicYearsModule`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/modules/academic/academic-years/academic-years.module.ts) (`/api/v1/academic-years`: list, current, create, update with child-term window validation, transactional activate clearing prior `isCurrent`, close/archive guarding against open terms) and [`AcademicTermsModule`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/modules/academic/academic-terms/academic-terms.module.ts) (`/api/v1/academic-terms`: list, current, create within parent year dates, update, activate requiring active parent year, close guarding against active lectures / pending result batches).
- Executed `npm run build` (`0` errors) and `npx jest --config apps/api/jest.config.cjs tests/phase2/academic-years-terms.spec.ts --runInBand`: **1/1 test PASS, 0 failures, 0 skipped**.
- Committed & pushed Milestone 2.2 (`c5eee40`).

### Milestone 2.3: ClassesModule & DivisionsModule (Completed)
- Implemented [`ClassesModule`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/modules/academic/classes/classes.module.ts) (`/api/v1/classes`: HOD department-scoped create/update/soft-delete with in-use guard) and [`DivisionsModule`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/modules/academic/divisions/divisions.module.ts) (`/api/v1/divisions`, `/api/v1/divisions/:id/batches`, `/api/v1/division-batches`: HOD department scope, class teacher assignment, division/batch capacity guards against `maxCapacity` overflow & active enrollments).
- Executed `npm run build` (`0` errors) and `npx jest --config apps/api/jest.config.cjs tests/phase2/classes-divisions.spec.ts --runInBand`: **1/1 test PASS, 0 failures, 0 skipped**.
- Committed & pushed Milestone 2.3 (`f8ed284`).

### Milestone 2.4: SubjectsModule & SubjectOfferings (Completed)
- Implemented [`SubjectsModule`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/modules/academic/subjects/subjects.module.ts) (`/api/v1/subjects`, `/api/v1/subject-offerings`, `/api/v1/subject-offerings/:id/teachers`: HOD department scope, primary `SubjectTeacher` swap inside a single transaction, and role-scoped `buildOfferingVisibilityWhere` helper exported for downstream Phase 2 modules).
- Executed `npm run build` (`0` errors) and `npx jest --config apps/api/jest.config.cjs tests/phase2/subjects.spec.ts --runInBand`: **1/1 test PASS, 0 failures, 0 skipped**.
- Committed & pushed Milestone 2.4 (`e4774ab`).

### Milestone 2.5: CurriculumModule (Completed)
- Added shared [`scope.util.ts`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/common/utils/scope.util.ts) (`assertDepartmentScope`) and implemented [`CurriculumModule`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/modules/academic/curriculum/curriculum.module.ts) (`/api/v1/curriculum/semesters`, `/subjects/:subjectId/syllabus`, `/subjects/:subjectId/units`, `/units/:unitId`, `/units/:unitId/topics`, `/offerings/:offeringId/progress`, `/offerings/:offeringId/topics/:topicId/progress` with Principal/HOD/assigned-teacher scoping, weightage <= 100% validation, cross-subject guard, and computed completionPercentage).
- Executed `npm run build` (`0` errors) and `npx jest --config apps/api/jest.config.cjs tests/phase2/curriculum.spec.ts --runInBand`: **1/1 test PASS, 0 failures, 0 skipped**.
- Committed & pushed Milestone 2.5 (`6951dcd`).

### Milestone 2.6: TimetableModule & Academic Calendar (Completed)
- Implemented [`TimetableModule`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/modules/academic/timetable/timetable.module.ts) (`/api/v1/timetable`, `/timetable/my-schedule`, `/timetable/slots`, `/timetable/exceptions`, `/timetable/generate-sessions`, `/calendar-events`) with teacher/room/division conflict detection + `23P01` exclusion fallback, parallel batch labs support, timezone-aware `LectureSession` materialization respecting holidays & overrides idempotently, and role-scoped schedule views.
- Executed `npm run build` (`0` errors) and `npx jest --config apps/api/jest.config.cjs tests/phase2/timetable.spec.ts --runInBand`: **1/1 test PASS, 0 failures, 0 skipped**.
- Committed & pushed Milestone 2.6 (`6f4b378`).

### Milestone 2.7: StudentsModule, StaffModule & Bulk CSV Worker (Completed)
- Extended [`csv.util.ts`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/common/utils/csv.util.ts) (`parseCsvBuffer`, `buildCsvBuffer`), added [`BulkImportsModule`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/modules/people/bulk-imports/bulk-imports.module.ts) & [`BulkImportsWorkerProcessor`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/worker.module.ts) for BullMQ `bulk-imports` jobs with MinIO error CSV exports & subscription quota checks, and implemented [`StudentsModule`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/modules/people/students/students.module.ts) (`/api/v1/students/*` with strict Teacher assigned-offering visibility scope & CSV validate/commit/status) plus [`StaffModule`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/modules/people/staff/staff.module.ts) (`/api/v1/staff/*` with active-HOD deactivation protection & CSV import).
- Executed `npm run build` (`0` errors) and `npx jest --config apps/api/jest.config.cjs tests/phase2/students-staff.spec.ts --runInBand`: **1/1 test PASS, 0 failures, 0 skipped**.
- Committed & pushed Milestone 2.7 (`cf8497e`).

### Milestone 2.8: EnrollmentsModule & Electives (Completed)
- Implemented [`EnrollmentsModule`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/modules/people/enrollments/enrollments.module.ts) (`/api/v1/enrollments`, `/enrollments/:id`, `/enrollments/promote`, `/enrollments/:id/transfer`, `/subject-enrollments`, `DELETE /subject-enrollments/:id`) enforcing division/batch capacities, unique roll numbers, transactional batch promotion/detention, mid-term transfers with immutable `EnrollmentMovementLog` while preserving elective `SubjectEnrollment` rows, and exporting `isStudentEnrolledInOffering` for Phase 3.
- Executed `npm run build` (`0` errors) and `npx jest --config apps/api/jest.config.cjs tests/phase2/enrollments.spec.ts --runInBand`: **1/1 test PASS, 0 failures, 0 skipped**.
- Committed & pushed Milestone 2.8 (`c3dac22`).

### Milestone 2.9: ParentsModule & Guardian Links (Completed)
- Implemented [`ParentsModule`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/modules/people/parents/parents.module.ts) (`/api/v1/parents/children`, `/api/v1/parent-links`, `PATCH /parent-links/:id/permissions`, `POST /parent-links/:id/verify`, `POST /parent-links/:id/revoke`) enforcing multi-child verified access, granular visibility permission flags, `SELF_LINK_FORBIDDEN` (`422`), HOD department scope, immutable revocation snapshot audit + outbox email notification, and exported `assertParentChildAccess` for Phase 3.
- Executed `npm run build` (`0` errors) and `npx jest --config apps/api/jest.config.cjs tests/phase2/parents.spec.ts --runInBand`: **1/1 test PASS, 0 failures, 0 skipped**.
- Committed & pushed Milestone 2.9 (`30ba6fe`).

### Phase 2 Exit Verification & Full Regression Sign-Off (Completed)
- `npx prisma validate` & `npx prisma migrate status`: schema valid and up to date (`1 migration applied` on `scaams_dev`).
- `npm run build`: 7/7 workspaces (`constants`, `shared-types`, `validation`, `api-client`, `ui-tokens`, `api`, `worker`) compiled with `0` errors.
- Swagger/OpenAPI inspection verified **105** registered `/api/v1/*` paths across Phase 0–2 modules.
- Executed `npm run test:all`:
  - `test:db`: **8/8 tests PASS** (`0` failed, `0` skipped)
  - `test:phase0`: **8/8 tests PASS** (`0` failed, `0` skipped)
  - `test:phase1`: **1/1 suite, 4/4 tests PASS** (`0` failed, `0` skipped)
  - `test:phase2`: **9/9 suites, 10/10 tests PASS** (`0` failed, `0` skipped)
- All 4 Docker dev containers (`scaams-postgres`, `scaams-redis`, `scaams-minio`, `scaams-mailpit`) healthy. Phase 2 exit criteria satisfied; ready for Phase 3 upon approval.
- Committed & pushed Phase 2 exit update (`788c892`).

---

## Phase 3 Milestones

### Milestone 3.1: FilesModule & Secure Storage Lifecycle (Completed)
- Updated `ErrorCodes` in `@scaams/constants` with Phase 3 domain codes (`FILE_TOO_LARGE`, `UNSUPPORTED_MIME`, `FILE_SCAN_NOT_CLEAN`, `PARENT_DOWNLOAD_RESTRICTED`, `SESSION_NOT_ACTIVE`, `SESSION_LOCKED`, `ALREADY_MARKED`, `SELF_APPROVAL_FORBIDDEN`, `GRADING_FORMULA_NOT_VALIDATED`, `WEIGHT_SUM_EXCEEDS_100`, `MARKS_EXCEED_MAX`, `NOT_ENROLLED`), added `clamav` getter in `AppConfigService`, and wired `test:phase3` into [package.json](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/package.json) & [jest.config.cjs](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/jest.config.cjs).
- Implemented [`FilesModule`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/modules/content/files/files.module.ts) (`/api/v1/files/presign-upload`, `/:id/complete`, `/:id`, `/:id/download-url`, `DELETE /:id`) and `FilesSecurityWorkerProcessor` in [`worker.module.ts`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/worker.module.ts) with MIME allowlists, 25 MB limit, server-side SHA-256 verification, magic-byte spoofing rejection, EICAR + optional ClamAV TCP scanning, short-lived signed downloads, parent submission restriction, and `attachCleanFilesToEntity` helper.
- Executed `npm run build` (`0` errors) and `npx jest --config apps/api/jest.config.cjs tests/phase3/files.spec.ts --runInBand`: **1/1 test PASS, 0 failures, 0 skipped**.
- Committed & pushed Milestone 3.1 (`2293d56`).

### Milestone 3.2: AttendanceModule & Dynamic QR Engine (Completed)
- Added shared `getEnrolledRosterForOffering` to [`EnrollmentsModule`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/modules/people/enrollments/enrollments.module.ts) and implemented [`AttendanceModule`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/modules/classroom/attendance/attendance.module.ts) (`/api/v1/attendance/*`) plus `AttendanceLifecycleWorkerProcessor` in [`worker.module.ts`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/worker.module.ts) covering HMAC-signed rotating QR tokens, replay/shared-device protection, soft Haversine GPS & keyed-HMAC Wi-Fi risk signals (zero raw BSSID stored), pre-lock manual/exception marks, lock finalization (`SYSTEM_FINALIZE`), post-lock corrections with maker-checker & HOD->Principal escalation, offering register & parent-scoped student summaries.
- Executed `npm run build` (`0` errors) and `npx jest --config apps/api/jest.config.cjs tests/phase3/attendance.spec.ts --runInBand`: **1/1 test PASS, 0 failures, 0 skipped**.
- Committed & pushed Milestone 3.2 (`bd1cc95`).

### Milestone 3.3: AssignmentsModule & Submission Versioning (Completed)
- Implemented [`AssignmentsModule`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/modules/classroom/assignments/assignments.module.ts) (`/api/v1/assignments/*`, `/api/v1/submissions/*`) with draft hiding, student publish outbox notifications, mode & deadline/late-cutoff validation, immutable `AssignmentSubmissionVersion` snapshots w/ clean MinIO file attachment binding, G10 bidirectional `maxMarks` bounds & underflow protection, and parent attachment masking.
- Executed `npm run build` (`0` errors) and `npx jest --config apps/api/jest.config.cjs tests/phase3/assignments.spec.ts --runInBand`: **1/1 test PASS, 0 failures, 0 skipped**.
- Committed & pushed Milestone 3.3 (`15afb29`).

### Milestone 3.4: ResourcesModule & Categorized Storage Access (Completed)
- Added shared `assertOfferingStaffScope` to [`scope.util.ts`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/common/utils/scope.util.ts) and implemented [`ResourcesModule`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/modules/content/resources/resources.module.ts) (`/api/v1/resources/*`) supporting department/class/subject/offering categorization, draft/archive hiding from students/parents, and private signed-URL access through `FilesModule`.
- Executed `npm run build` (`0` errors) and `npx jest --config apps/api/jest.config.cjs tests/phase3/resources.spec.ts --runInBand`: **1/1 test PASS, 0 failures, 0 skipped**.
- **Stage 3A (Classroom Foundation) Completed.**

### Milestone 3.5: ExaminationsModule & Assessment Components (Completed)
- Implemented [`ExaminationsModule`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/modules/assessment/examinations/examinations.module.ts) (`/api/v1/exam-cycles/*` and `/api/v1/assessment-components/*`) with `ExamCycle` lifecycle state transitions, offering-level eligible roster checks, and `SubjectAssessmentComponent` management enforcing component mark bounds, `weightPercentage <= 100%` (`WEIGHT_SUM_EXCEEDS_100`), and in-use deletion protection.
- Executed `npm run build` (`0` errors) and `npx jest --config apps/api/jest.config.cjs tests/phase3/examinations.spec.ts --runInBand`: **1/1 test PASS, 0 failures, 0 skipped**.

### Milestone 3.6: GradingModule & Safe Formula Evaluation (Completed)
- Implemented [`GradingModule`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/modules/assessment/grading/grading.module.ts) (`/api/v1/grading-schemes/*`) with zero-`eval` structured JSON grading band & aggregation config validation (`OVERLAPPING_BANDS`, `BAND_COVERAGE_GAP`, `GRADE_POINTS_EXCEED_MAX`), deterministic simulation (including mandatory-component failure & absent handling), Principal formal formula sign-off (`isFormulaValidated`), immutable `version + 1` cloning, and validated-only SGPA/CGPA computation helpers exported for `ResultsModule`.
- Executed `npm run build` (`0` errors) and `npx jest --config apps/api/jest.config.cjs tests/phase3/grading.spec.ts --runInBand`: **1/1 test PASS, 0 failures, 0 skipped**.

### Milestone 3.7: ResultsModule, Maker-Checker Approvals & GPA Publication (Completed)
- Implemented [`ResultsModule`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/modules/assessment/results/results.module.ts) (`/api/v1/results/*`, all 18 endpoints) enforcing draft/component mark bounds, `ResultBatch` HOD conflict auto-escalation to Principal, independent L1/L2 maker-checker approvals, append-only `ResultPublicationHistory`, `OutboxWriterService` publication notifications, individual student withholding privacy masking, `canViewResults` parent verification, post-publication/lock `ResultCorrectionRequest` review with atomic `batch.version++`, and validated-formula SGPA/CGPA term summary computation and publication.
- Executed `npm run build` (`0` errors) and `npx jest --config apps/api/jest.config.cjs tests/phase3/results.spec.ts --runInBand`: **1/1 test PASS, 0 failures, 0 skipped**.
- **Stage 3B (Assessment and Results) Completed.**

### Phase 3 Exit Verification & Full Regression (`test:all`)
- Verified Docker Compose infrastructure (`scaams-postgres`, `scaams-redis`, `scaams-minio`, `scaams-mailpit` all `healthy`), `npx prisma validate` (`0` errors), `npx prisma migrate status` (`Database schema is up to date`), and `npm run build` across all 7 workspace packages (`0` compiler errors).
- Executed `npm run test:all`:
  - `test:db`: **8/8 PASS** (`0` failures, `0` skipped)
  - `test:phase0`: **8/8 PASS** (`0` failures, `0` skipped)
  - `test:phase1`: **1/1 suite, 4/4 PASS** (`0` failures, `0` skipped)
  - `test:phase2`: **9/9 suites, 10/10 PASS** (`0` failures, `0` skipped)
  - `test:phase3`: **7/7 suites, 7/7 PASS** (`0` failures, `0` skipped)
- Verified Swagger OpenAPI specification (`/api/docs-json`): **165** REST paths mapped cleanly across all Phase 0–3 modules.
- **Phase 3 Complete — Ready for Phase 4 (`Announcements`, `Activities`, `Notifications`, `Reports`, `Analytics`, `Retention`) & Web App Integration.**

### Milestone Web-1: Next.js Web Application Foundation, Auth/MFA & Role Workspaces (Completed)
- Extended `@scaams/shared-types`, `@scaams/validation`, `@scaams/api-client`, and `UsersService.getMe()` with shared browser-safe Zod auth/password schemas, typed cookie/CSRF-aware API helpers, and profile scope identifiers (`membershipId`, `staffProfileId`, `studentProfileId`, `headedDepartmentIds`).
- Bootstrapped [`@scaams/web`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/web/package.json) (Next.js 15 App Router, React 19, Tailwind CSS v4, TypeScript strict, same-origin `/api/v1/*` proxy rewrite cleanly supporting HttpOnly `scaams_at`/`scaams_rt` + `scaams_csrf` sessions and deduplicated refresh).
- Implemented authentication & onboarding pages (`/`, `/login`, `/mfa`, `/forgot-password`, `/reset-password`, `/verify-email`, `/invitations/accept`), multi-tenant [`AppShell`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/web/src/components/layout/app-shell.tsx) (institution & role switchers), [`role-dashboards.tsx`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/web/src/components/dashboard/role-dashboards.tsx) covering Student, Parent, Teacher, HOD, Principal, and Platform Admin, plus dedicated `/dashboard/attendance`, `/dashboard/assignments`, `/dashboard/results`, `/dashboard/structure`, `/dashboard/security`, and isolated [`phase4-status.ts`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/web/src/lib/phase4-status.ts) tracker (`/dashboard/campus-life`).
- Executed `npm run build` (`0` errors), `npm run typecheck --workspace=@scaams/web` (`0` errors), and `npm run build:web` (`17/17` static/App Router routes built cleanly).

### Milestone 4.1: AnnouncementsModule & ActivitiesModule (Completed)
- Implemented [`AnnouncementsModule`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/modules/campus-life/announcements/announcements.module.ts) (`/api/v1/announcements*`, personalized `/feed`, strict target authority validation `TARGET_EXCEEDS_AUTHORITY`, attachments via `FilesModule`, atomic notification & outbox fan-out) and [`ActivitiesModule`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/modules/campus-life/activities/activities.module.ts) (`/api/v1/activities*`, `FOR UPDATE` serialized capacity/waitlist registration, automatic waitlist promotion with notification, coordinator/HOD/Principal participation & certificate verification).
- Executed `npm run build` (`0` errors) and `npx jest --config apps/api/jest.config.cjs tests/phase4/announcements-activities.spec.ts --runInBand`: **1/1 test PASS, 0 failures, 0 skipped**.

### Milestone 4.2: NotificationsModule, ReportsModule & Outbox BullMQ Fix (Completed)
- Implemented [`NotificationsModule`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/modules/campus-life/notifications/notifications.module.ts) (`/api/v1/notifications*`, `/api/v1/notification-preferences`, real-time `@Sse('notifications/stream')`, multi-channel delivery tracking) and [`ReportsModule`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/modules/campus-life/reports/reports.module.ts) (`/api/v1/reports/*` daily/monthly/semester/subject attendance, `<75%` defaulters, assignments, examinations, permission-scoped student dossiers, async CSV/PDF export into MinIO).
- Wired `NotificationsWorkerProcessor` and `ReportsExportWorkerProcessor` into [`worker.module.ts`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/worker.module.ts) and fixed BullMQ custom `jobId` sanitization in [`outbox.module.ts`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/infrastructure/outbox/outbox.module.ts) (`Custom Id cannot contain :`).
- Executed `npm run build` (`0` errors), `npm run test:phase0` (**8/8 pass**), and `npx jest --config apps/api/jest.config.cjs tests/phase4/notifications-reports.spec.ts --runInBand`: **1/1 test PASS, 0 failures, 0 skipped**.

### Milestone 4.3: AnalyticsModule & RetentionModule (Completed)
- Implemented [`AnalyticsModule`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/modules/governance/analytics/analytics.module.ts) (`/api/v1/analytics/*`, Redis-cached institution & department KPIs via `CacheService`, attendance DAY/WEEK trends, exam distribution, assignment engagement, and curriculum topic completion progress) and [`RetentionModule`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/api/src/modules/governance/retention/retention.module.ts) (`/api/v1/retention/*`, category policies blocking `AUDIT_LOGS` direct purge, scoped/institution legal holds, dry-check evaluator, and worker archival processor).
- Executed `npm run build` (`0` errors) and `npx jest --config apps/api/jest.config.cjs tests/phase4/analytics-retention.spec.ts --runInBand`: **1/1 test PASS, 0 failures, 0 skipped** (`3ccf9b0`, pushed to `origin/main`).
- **Phase 4 Backend Development Complete.**

### Web Stage 4: Phase 4 Live Next.js Console Integration (Completed)
- Updated [`phase4-status.ts`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/web/src/lib/phase4-status.ts), [`app-shell.tsx`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/web/src/components/layout/app-shell.tsx) (live unread notifications badge), [`dashboard/page.tsx`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/web/src/app/dashboard/page.tsx), [`role-dashboards.tsx`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/web/src/components/dashboard/role-dashboards.tsx) (`PrincipalDashboard` connected to `/api/v1/analytics/institution/overview`), and [`campus-life/page.tsx`](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/apps/web/src/app/dashboard/campus-life/page.tsx) (5-tab console for Announcements, Activities, Notifications+SSE+Preferences, Reports+CSV/PDF Exports, and Analytics+Legal Holds).
- Executed `npm run typecheck --workspace=@scaams/web` (`0` errors) and `npm run build:web` (`17/17` App Router static routes compiled cleanly).
