# SCAAMS 2.0 — NestJS Module Architecture & Dependency Specification

> **Organization:** EditoLabs  
> **Scope:** Complete specification of all 32 NestJS domain/platform modules logically grouped into 7 domain clusters + shared infrastructure/outbox modules.  
> **Constraint:** No module omission; strict acyclic dependency graph; atomic PostgreSQL Transactional Outbox (`OutboxEvent`) relayed to BullMQ for reliable async side effects.

---

## 1. Module Coupling, Logical Grouping & Dependency Rules

To keep the modular monolith easy to navigate without unnecessary fragmentation while retaining strict domain boundaries:

1. **Logical Domain Clustering (7 Clusters + Layer 0 Infrastructure):**
   - **Layer 0 (Global Infrastructure & Outbox):** `ConfigModule`, `DatabaseModule` (`PrismaService`), `RedisModule`, `QueueModule`, `OutboxModule` (`OutboxEvent` writer & dispatcher), `StorageModule`, `MailModule`, `PushModule`, `HealthModule`.
   - **Cluster 1 — Platform, Governance & Audit (`governance/`):** `PlatformAdminModule`, `InstitutionsModule`, `AuditLogsModule`, `RetentionModule`.
   - **Cluster 2 — Identity, Memberships & Scoped RBAC (`identity/`):** `AuthModule`, `UsersModule`, `MembershipsModule`, `RolesPermissionsModule`.
   - **Cluster 3 — Academic Structure, Curriculum & Scheduling (`academic/`):** `DepartmentsModule`, `AcademicYearsModule`, `AcademicTermsModule`, `ClassesModule`, `DivisionsModule`, `SubjectsModule`, `CurriculumModule`, `TimetableModule`.
   - **Cluster 4 — People, Enrollments & Parent Links (`people/`):** `StudentsModule`, `StaffModule`, `EnrollmentsModule`, `ParentsModule`.
   - **Cluster 5 — Teaching, Attendance & Coursework (`classroom/`):** `AttendanceModule`, `AssignmentsModule`, `ResourcesModule`, `FilesModule`.
   - **Cluster 6 — Assessment, Grading & Results (`assessment/`):** `GradingModule`, `ExaminationsModule`, `ResultsModule`.
   - **Cluster 7 — Engagement, Notifications, Reports & Analytics (`engagement/`):** `AnnouncementsModule`, `ActivitiesModule`, `NotificationsModule`, `ReportsModule`, `AnalyticsModule`.
2. **Acyclic Dependency Rule:** Clusters flow cleanly downward (`Governance / Identity -> Academic -> People -> Classroom / Assessment -> Engagement`). Modules within or across clusters communicate through exported read/application services—never reaching across into another module's internal repositories.
3. **Transactional Outbox for Side Effects:** Operational modules (`AuthModule`, `AttendanceModule`, `AssignmentsModule`, `ResultsModule`, `AnnouncementsModule`, `ActivitiesModule`, `PlatformAdminModule`, etc.) **do not** depend on `MailModule` or `PushModule`, and **never** rely solely on post-commit in-memory `EventEmitter2` or unpersisted BullMQ pushes. Instead, they call `OutboxWriterService.enqueue(tx, ...)` inside the same PostgreSQL `$transaction` as their domain mutation and `AuditLog` write. The `OutboxDispatcherService` in `src/worker.ts` atomically relays pending `OutboxEvent` rows to BullMQ queues (`notifications`, `files-security`, `attendance-lifecycle`, etc.).
4. **Shared Policy Helpers vs Cross-Service Reads:** Downstream modules requiring student-to-offering eligibility (`AttendanceModule`, `AssignmentsModule`, `ResourcesModule`, `ResultsModule`) inject the read-only eligibility helper exported by `EnrollmentsModule` rather than duplicating SQL predicates.

---

## 2. Module Dependency Diagram

```mermaid
flowchart TD
    INFRA["Global Infrastructure\nDatabaseModule | RedisModule | QueueModule | StorageModule"]
    AUDIT["30. AuditLogsModule"]
    RBAC["5. RolesPermissionsModule"]

    AUTH["1. AuthModule"]
    USERS["2. UsersModule"]
    INST["3. InstitutionsModule"]
    MEMB["4. MembershipsModule"]
    PADMIN["32. PlatformAdminModule"]

    DEPT["6. DepartmentsModule"]
    YEAR["7. AcademicYearsModule"]
    TERM["8. AcademicTermsModule"]
    CURR["24. CurriculumModule"]
    CLASS["9. ClassesModule"]
    DIV["10. DivisionsModule"]
    SUBJ["11. SubjectsModule"]
    STAFF["14. StaffModule"]
    STUD["13. StudentsModule"]
    ENRL["12. EnrollmentsModule"]
    PAR["15. ParentsModule"]

    FILES["20. FilesModule"]
    TT["16. TimetableModule"]
    ATT["17. AttendanceModule"]
    RES["19. ResourcesModule"]
    ASGN["18. AssignmentsModule"]
    GRAD["23. GradingModule"]
    EXAM["21. ExaminationsModule"]
    RSLT["22. ResultsModule"]
    ANN["25. AnnouncementsModule"]
    ACT["26. ActivitiesModule"]

    NOTIF["27. NotificationsModule"]
    REP["28. ReportsModule"]
    ANA["29. AnalyticsModule"]
    RET["31. RetentionModule"]

    AUTH --> USERS
    AUTH --> MEMB
    AUTH --> PADMIN
    AUTH --> AUDIT
    MEMB --> INST
    MEMB --> USERS
    MEMB --> RBAC
    PADMIN --> INST
    PADMIN --> MEMB
    PADMIN --> AUDIT

    DEPT --> STAFF
    TERM --> YEAR
    CLASS --> DEPT
    DIV --> CLASS
    DIV --> YEAR
    DIV --> STAFF
    SUBJ --> DEPT
    SUBJ --> CURR
    SUBJ --> DIV
    SUBJ --> TERM
    SUBJ --> GRAD

    STAFF --> MEMB
    STAFF --> DEPT
    STUD --> MEMB
    STUD --> DEPT
    ENRL --> STUD
    ENRL --> TERM
    ENRL --> DIV
    ENRL --> SUBJ
    ENRL --> CURR
    PAR --> MEMB
    PAR --> STUD

    TT --> SUBJ
    TT --> STAFF
    TT --> DIV
    TT --> TERM
    ATT --> TT
    ATT --> SUBJ
    ATT --> ENRL
    ATT --> STAFF
    ATT --> RBAC

    RES --> SUBJ
    RES --> ENRL
    RES --> FILES
    ASGN --> SUBJ
    ASGN --> ENRL
    ASGN --> FILES
    ASGN --> PAR

    EXAM --> TERM
    EXAM --> GRAD
    RSLT --> EXAM
    RSLT --> SUBJ
    RSLT --> GRAD
    RSLT --> ENRL
    RSLT --> DEPT
    RSLT --> STAFF

    ANN --> DEPT
    ANN --> CLASS
    ANN --> DIV
    ANN --> SUBJ
    ANN --> FILES
    ACT --> DEPT
    ACT --> TERM
    ACT --> STUD
    ACT --> STAFF
    ACT --> FILES

    NOTIF -.PostgreSQL OutboxEvent -> BullMQ.-> ATT
    NOTIF -.PostgreSQL OutboxEvent -> BullMQ.-> ASGN
    NOTIF -.PostgreSQL OutboxEvent -> BullMQ.-> RSLT
    NOTIF -.PostgreSQL OutboxEvent -> BullMQ.-> ANN
    NOTIF -.PostgreSQL OutboxEvent -> BullMQ.-> ACT

    REP --> ENRL
    REP --> ATT
    REP --> ASGN
    REP --> RSLT
    REP --> FILES
    ANA --> ATT
    ANA --> ASGN
    ANA --> RSLT
    ANA --> ENRL
    RET --> FILES
    RET --> AUDIT
```

---

## 3. API Module Map (`/api/v1`)

| # | Module | Base Route Prefix(es) | Primary Actors |
| :-: | :--- | :--- | :--- |
| 1 | `AuthModule` | `/api/v1/auth` | Public, All Authenticated Users |
| 2 | `UsersModule` | `/api/v1/users/me`, `/api/v1/devices` | All Authenticated Users |
| 3 | `InstitutionsModule` | `/api/v1/institution` | Principal, HOD, All Members (read summary) |
| 4 | `MembershipsModule` | `/api/v1/memberships`, `/api/v1/invitations` | Principal, HOD, Invited Users |
| 5 | `RolesPermissionsModule` | `/api/v1/roles-permissions` | Principal, All Users (`/me/permissions`) |
| 6 | `DepartmentsModule` | `/api/v1/departments` | Principal, HOD, Institution Members (read) |
| 7 | `AcademicYearsModule` | `/api/v1/academic-years` | Principal, All Members (read) |
| 8 | `AcademicTermsModule` | `/api/v1/academic-terms` | Principal, All Members (read) |
| 9 | `ClassesModule` | `/api/v1/classes` | Principal, HOD, All Members (read) |
| 10 | `DivisionsModule` | `/api/v1/divisions`, `/api/v1/division-batches` | Principal, HOD, Class Teacher, Members (read) |
| 11 | `SubjectsModule` | `/api/v1/subjects`, `/api/v1/subject-offerings` | Principal, HOD, Teacher, Student/Parent (read) |
| 12 | `EnrollmentsModule` | `/api/v1/enrollments`, `/api/v1/subject-enrollments` | Principal, HOD, Teacher (read), Student/Parent (own) |
| 13 | `StudentsModule` | `/api/v1/students` | Principal, HOD, Teacher (assigned), Student (own) |
| 14 | `StaffModule` | `/api/v1/staff` | Principal, HOD (dept), Staff (own) |
| 15 | `ParentsModule` | `/api/v1/parents`, `/api/v1/parent-links` | Principal, HOD, Parent (linked), Student (own) |
| 16 | `TimetableModule` | `/api/v1/timetable`, `/api/v1/calendar-events` | Principal, HOD, Teacher, Student, Parent |
| 17 | `AttendanceModule` | `/api/v1/attendance` | Teacher, HOD, Principal, Student, Parent |
| 18 | `AssignmentsModule` | `/api/v1/assignments`, `/api/v1/submissions` | Teacher, Student, Parent (scoped), HOD/Principal |
| 19 | `ResourcesModule` | `/api/v1/resources` | Teacher, Student, Parent (scoped), HOD/Principal |
| 20 | `FilesModule` | `/api/v1/files` | Authenticated Uploaders & Authorized Readers |
| 21 | `ExaminationsModule` | `/api/v1/exam-cycles`, `/api/v1/assessment-components` | Principal, HOD, Teacher, Student/Parent (read) |
| 22 | `ResultsModule` | `/api/v1/results` | Teacher, HOD, Principal, Student, Parent |
| 23 | `GradingModule` | `/api/v1/grading-schemes` | Principal, HOD, Teacher (read), Student/Parent (read) |
| 24 | `CurriculumModule` | `/api/v1/curriculum` | Principal, HOD, Teacher, Student/Parent (read) |
| 25 | `AnnouncementsModule` | `/api/v1/announcements` | Principal, HOD, Teacher, Student, Parent |
| 26 | `ActivitiesModule` | `/api/v1/activities` | Principal, HOD, Teacher, Student, Parent |
| 27 | `NotificationsModule` | `/api/v1/notifications`, `/api/v1/notification-preferences` | All Authenticated Users |
| 28 | `ReportsModule` | `/api/v1/reports` | Principal, HOD, Teacher (assigned), Student/Parent (own) |
| 29 | `AnalyticsModule` | `/api/v1/analytics` | Principal, HOD, Teacher (assigned) |
| 30 | `AuditLogsModule` | `/api/v1/audit-logs` | Principal, HOD (dept), Platform Admin (platform scope) |
| 31 | `RetentionModule` | `/api/v1/retention` | Principal, Platform Admin (oversight) |
| 32 | `PlatformAdminModule` | `/api/v1/platform` | `PLATFORM_ADMIN` only |

---

## 4. Detailed Specification of All 32 NestJS Modules

> **Schema Notation:** **(Existing)** = model already in `prisma/schema.prisma`; **(Proposed)** = new model or schema extension detailed in [DATABASE_GAP_ANALYSIS.md](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/documentation/backend/DATABASE_GAP_ANALYSIS.md).

### 1. `AuthModule`
- **Responsibility:** Authentication lifecycle (login, logout, session refresh/rotation with reuse detection, institution switching, password change/reset, email/phone verification, optional TOTP MFA, brute-force lockout).
- **Services:** `AuthService`, `TokenService`, `SessionService`, `MfaService`, `VerificationTokenService`, `PasswordPolicyService`.
- **Controllers:** `AuthController`, `MfaController`.
- **Database Entities:** `User`, `AuthSession`, `UserDevice`, `PlatformRoleAssignment`, `InstitutionMembership`, `MembershipRole`, `AuditLog` (Existing); `AuthSecurityToken`, `UserMfaFactor` (Proposed).
- **Dependencies:** `UsersModule`, `MembershipsModule`, `PlatformAdminModule`, `AuditLogsModule`, `RedisModule`, `QueueModule` (`notifications` queue for verification/reset emails).
- **Permissions Required:** Public for login/forgot-password/reset/verify; Authenticated for logout, refresh, password change, MFA setup, session revocation.
- **Main Workflows:** Web HttpOnly cookie + CSRF login; Mobile Bearer + rotating refresh token + family revocation on reuse; TOTP MFA enrollment & step-up verification; account lockout after 5 failed attempts; forgot/reset password with single-use SHA-256 token.
- **API Endpoints:** `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/logout-all`, `POST /auth/switch-institution`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/change-password`, `POST /auth/verify-email`, `POST /auth/resend-verification`, `POST /auth/mfa/setup`, `POST /auth/mfa/verify-setup`, `POST /auth/mfa/challenge`, `DELETE /auth/mfa`, `GET /auth/sessions`, `DELETE /auth/sessions/:sessionId`.
- **Events / Background Jobs:** Writes `OutboxEvent` atomically for `auth.login_failed_locked`, `auth.password_reset_requested`, `auth.email_verification_requested`, `auth.token_reuse_detected`, relayed to `notifications` queue by Outbox Dispatcher.

### 2. `UsersModule`
- **Responsibility:** Global user account identity management, profile viewing/updating (`firstName`, `lastName`, avatar), and trusted `UserDevice` registration/revocation for mobile push & anti-proxy binding.
- **Services:** `UsersService`, `UserDevicesService`.
- **Controllers:** `UsersController`, `UserDevicesController`.
- **Database Entities:** `User`, `UserDevice`, `AuthSession`, `AuditLog` (Existing).
- **Dependencies:** `FilesModule` (avatar upload), `AuditLogsModule`.
- **Permissions Required:** `user.self.read`, `user.self.update`, `device.self.manage`; `PRINCIPAL` can suspend/unlock institution-scoped users via `MembershipsModule`.
- **Main Workflows:** Get authenticated profile + memberships + active roles; register/update Expo push token; revoke stolen/lost mobile device (invalidating linked `AuthSession`s).
- **API Endpoints:** `GET /users/me`, `PATCH /users/me`, `GET /devices`, `POST /devices/register`, `PATCH /devices/:deviceId`, `DELETE /devices/:deviceId`.
- **Events / Background Jobs:** Emits `user.device_revoked` -> notifies user via email/in-app.

### 3. `InstitutionsModule`
- **Responsibility:** Institution profile, timezone, operational policy settings (`settings` JSON validated via typed schema: QR interval, geofence defaults, parent file download policy, teacher assessment edit toggle, MFA requirement for privileged roles), campus Wi-Fi BSSID allowlist management, and activation checklist.
- **Services:** `InstitutionsService`, `InstitutionSettingsService`, `CampusWifiService`.
- **Controllers:** `InstitutionsController`.
- **Database Entities:** `Institution`, `AuditLog` (Existing); `InstitutionWifiAp` (Proposed — or typed `settings` + dedicated BSSID table).
- **Dependencies:** `AuditLogsModule`, `RedisModule` (settings cache), `FilesModule` (institution logo).
- **Permissions Required:** `institution.read` (all active members for display metadata/timezone); `institution.update` & `institution.settings.manage` (`PRINCIPAL`).
- **Main Workflows:** Read college settings/timezone; update operational policies (audited diff); manage authorized campus Wi-Fi BSSID hashes; verify onboarding readiness checklist (`departments`, `currentYear`, `currentTerm`, `gradingScheme` present) before activating college.
- **API Endpoints:** `GET /institution`, `PATCH /institution`, `GET /institution/settings`, `PATCH /institution/settings`, `GET /institution/wifi-aps`, `POST /institution/wifi-aps`, `DELETE /institution/wifi-aps/:id`, `GET /institution/onboarding-status`.
- **Events / Background Jobs:** Emits `institution.settings_updated` -> invalidates Redis `inst:{id}:settings` cache.

### 4. `MembershipsModule`
- **Responsibility:** Managing `InstitutionMembership` lifecycle (`INVITED`, `ACTIVE`, `SUSPENDED`, `LEFT`), single-use expiring `InstitutionInvitation` issuance/acceptance/revocation, and user suspension within a specific college without deleting global `User` records.
- **Services:** `MembershipsService`, `InvitationsService`.
- **Controllers:** `MembershipsController`, `InvitationsController`.
- **Database Entities:** `InstitutionMembership`, `MembershipRole`, `InstitutionInvitation`, `User`, `Department`, `StudentProfile`, `AuditLog` (Existing).
- **Dependencies:** `InstitutionsModule`, `UsersModule`, `RolesPermissionsModule`, `AuditLogsModule`, `QueueModule` (`notifications`).
- **Permissions Required:** `invitation.create`, `invitation.read`, `invitation.revoke` (`PRINCIPAL`, or `HOD` for dept scope per policy); `membership.suspend` (`PRINCIPAL`); Public for `POST /invitations/accept` & `GET /invitations/preview`.
- **Main Workflows:** Invite staff/HOD/parent via hashed single-use token; accept invitation (creating/attaching `User`, `InstitutionMembership`, `MembershipRole`, `StaffProfile` or `ParentStudentLink` atomically); suspend/reactivate membership (revoking active `AuthSession`s for that `activeInstitutionId`).
- **API Endpoints:** `GET /memberships`, `PATCH /memberships/:membershipId/status`, `GET /invitations`, `POST /invitations`, `POST /invitations/:id/resend`, `DELETE /invitations/:id`, `GET /invitations/validate`, `POST /invitations/accept`.
- **Events / Background Jobs:** Writes `OutboxEvent` (`invitation.send_email`) atomically inside invitation transaction; cron `invitations.expire_stale`.

### 5. `RolesPermissionsModule`
- **Responsibility:** Authoritative definition and runtime evaluation of all institutional permissions, multi-role aggregation, policy-toggled permissions, and `MembershipRole` assignment/revocation (with maker-checker / Principal governance).
- **Services:** `RolesPermissionsService`, `RoleAssignmentService`.
- **Controllers:** `RolesPermissionsController`.
- **Database Entities:** `MembershipRole`, `InstitutionMembership`, `StaffProfile`, `AuditLog` (Existing).
- **Dependencies:** `InstitutionsModule`, `AuditLogsModule`, `RedisModule`.
- **Permissions Required:** `role.assign`, `role.revoke` (`PRINCIPAL`); `permissions.self.read` (any authenticated member).
- **Main Workflows:** Assign/revoke additional roles (`HOD + TEACHER`, `TEACHER + PARENT`, etc.); enforce invariant that `TEACHER`/`HOD`/`PRINCIPAL` assignments require an active `StaffProfile`; resolve effective permission set for current user & active institution; invalidate Redis auth cache on role change.
- **API Endpoints:** `GET /roles-permissions/me`, `GET /roles-permissions/catalog`, `GET /memberships/:membershipId/roles`, `POST /memberships/:membershipId/roles`, `DELETE /memberships/:membershipId/roles/:roleId`.
- **Events / Background Jobs:** Emits `rbac.role_changed` -> invalidates cached role permissions & optionally flags active sessions for refresh.

### 6. `DepartmentsModule`
- **Responsibility:** Department lifecycle (`CSE`, `ECE`, etc.), active department listing, and assigning/changing the Head of Department (`hodStaffId` -> `StaffProfile`) synchronized with `MembershipRole = HOD`.
- **Services:** `DepartmentsService`.
- **Controllers:** `DepartmentsController`.
- **Database Entities:** `Department`, `StaffProfile`, `MembershipRole`, `AuditLog` (Existing).
- **Dependencies:** `StaffModule`, `RolesPermissionsModule`, `AuditLogsModule`.
- **Permissions Required:** `department.read` (all college members); `department.create`, `department.update`, `department.assign_hod`, `department.archive` (`PRINCIPAL`).
- **Main Workflows:** Create/update department; assign or rotate HOD (transactional update of `Department.hodStaffId` + `MembershipRole` grant/revoke + `AuditLog`); soft-delete unused department.
- **API Endpoints:** `GET /departments`, `GET /departments/:id`, `POST /departments`, `PATCH /departments/:id`, `PUT /departments/:id/hod`, `DELETE /departments/:id`.
- **Events / Background Jobs:** Emits `department.hod_changed`.

### 7. `AcademicYearsModule`
- **Responsibility:** Institution academic year definitions (`2026-2027`), date range checks (`endDate > startDate`), single-`isCurrent` enforcement, and year closing/archival transitions.
- **Services:** `AcademicYearsService`.
- **Controllers:** `AcademicYearsController`.
- **Database Entities:** `AcademicYear`, `AcademicTerm`, `AuditLog` (Existing).
- **Dependencies:** `AuditLogsModule`, `RedisModule`.
- **Permissions Required:** `academic_year.read` (all members); `academic_year.manage` (`PRINCIPAL`).
- **Main Workflows:** Create academic year; switch current academic year atomically (clear prior `isCurrent`, set new `isCurrent` inside serializable/locking transaction); close/archive academic year once all terms are closed.
- **API Endpoints:** `GET /academic-years`, `GET /academic-years/current`, `POST /academic-years`, `PATCH /academic-years/:id`, `POST /academic-years/:id/activate`, `POST /academic-years/:id/close`.
- **Events / Background Jobs:** Emits `academic_year.activated`.

### 8. `AcademicTermsModule`
- **Responsibility:** Calendar terms inside an `AcademicYear` (`ODD`, `EVEN`, `SUMMER`, `FULL_YEAR`), single-current term enforcement, date containment within parent `AcademicYear`, and term status transitions (`UPCOMING` -> `ACTIVE` -> `CLOSED` -> `ARCHIVED`).
- **Services:** `AcademicTermsService`.
- **Controllers:** `AcademicTermsController`.
- **Database Entities:** `AcademicTerm`, `AcademicYear`, `AuditLog` (Existing).
- **Dependencies:** `AcademicYearsModule`, `AuditLogsModule`, `RedisModule`.
- **Permissions Required:** `academic_term.read` (all members); `academic_term.manage` (`PRINCIPAL`).
- **Main Workflows:** Create term inside year boundaries; activate current term atomically; close term (validates open result batches/lecture sessions).
- **API Endpoints:** `GET /academic-terms`, `GET /academic-terms/current`, `POST /academic-terms`, `PATCH /academic-terms/:id`, `POST /academic-terms/:id/activate`, `POST /academic-terms/:id/close`.
- **Events / Background Jobs:** Emits `academic_term.activated`, `academic_term.closed`.

### 9. `ClassesModule`
- **Responsibility:** Department-owned program/year classes (`FE-CSE`, `SY-CSE`, `TY-CSE`, `BE-CSE`) and `yearLevel` taxonomy.
- **Services:** `ClassesService`.
- **Controllers:** `ClassesController`.
- **Database Entities:** `AcademicClass`, `Department`, `AuditLog` (Existing).
- **Dependencies:** `DepartmentsModule`, `AuditLogsModule`.
- **Permissions Required:** `class.read` (all members); `class.manage` (`PRINCIPAL`, `HOD` within own `departmentId`).
- **Main Workflows:** Create/update/soft-delete classes under a department.
- **API Endpoints:** `GET /classes`, `GET /classes/:id`, `POST /classes`, `PATCH /classes/:id`, `DELETE /classes/:id`.
- **Events / Background Jobs:** None.

### 10. `DivisionsModule`
- **Responsibility:** Academic-year-scoped sections (`Div A`, `Div B`), optional `DivisionBatch` lab subdivisions (`A1`, `A2`, `A3`), capacity limits, and `classTeacherStaffId` mentor assignment.
- **Services:** `DivisionsService`, `DivisionBatchesService`.
- **Controllers:** `DivisionsController`.
- **Database Entities:** `Division`, `DivisionBatch`, `AcademicClass`, `AcademicYear`, `StaffProfile`, `AuditLog` (Existing).
- **Dependencies:** `ClassesModule`, `AcademicYearsModule`, `StaffModule`, `AuditLogsModule`.
- **Permissions Required:** `division.read` (all members); `division.manage` (`PRINCIPAL`, `HOD` for dept classes).
- **Main Workflows:** Instantiate divisions for an academic year; assign class teacher mentor; optionally create/toggle lab batches (`A1..A3`) with capacity validation.
- **API Endpoints:** `GET /divisions`, `GET /divisions/:id`, `POST /divisions`, `PATCH /divisions/:id`, `PUT /divisions/:id/class-teacher`, `GET /divisions/:id/batches`, `POST /divisions/:id/batches`, `PATCH /division-batches/:batchId`, `DELETE /division-batches/:batchId`.
- **Events / Background Jobs:** None.

### 11. `SubjectsModule`
- **Responsibility:** Department subject catalog (`Subject`: code, credits, theory/practical/elective type, default marks) + term-bound `SubjectOffering` (`DIVISION`, `DIVISION_BATCH`, or `ELECTIVE` scope) + `SubjectTeacher` assignments (primary & co-teachers).
- **Services:** `SubjectsService`, `SubjectOfferingsService`, `SubjectTeachersService`.
- **Controllers:** `SubjectsController`, `SubjectOfferingsController`.
- **Database Entities:** `Subject`, `SubjectOffering`, `SubjectTeacher`, `Department`, `AcademicTerm`, `CurriculumSemester`, `AcademicClass`, `Division`, `DivisionBatch`, `StaffProfile`, `AuditLog` (Existing).
- **Dependencies:** `DepartmentsModule`, `AcademicTermsModule`, `CurriculumModule`, `DivisionsModule`, `StaffModule`, `GradingModule`, `AuditLogsModule`.
- **Permissions Required:** `subject.read` (members); `subject.manage` (`PRINCIPAL`, `HOD` in dept); `subject_offering.manage` (`PRINCIPAL`, `HOD` in dept); `subject_teacher.assign` (`PRINCIPAL`, `HOD` in dept).
- **Main Workflows:** Create subject catalog; instantiate term offerings validating scope consistency (`DIVISION` vs `DIVISION_BATCH` vs `ELECTIVE`); assign primary/co-teachers with active partial-index safety; expose `isTeacherAssignedToOffering()` & `getTeacherOfferingIds()` helpers.
- **API Endpoints:** `GET /subjects`, `POST /subjects`, `PATCH /subjects/:id`, `DELETE /subjects/:id`, `GET /subject-offerings`, `GET /subject-offerings/:id`, `POST /subject-offerings`, `PATCH /subject-offerings/:id`, `GET /subject-offerings/:id/teachers`, `POST /subject-offerings/:id/teachers`, `DELETE /subject-offerings/:id/teachers/:teacherId`.
- **Events / Background Jobs:** Emits `subject_offering.teacher_assigned`.

### 12. `EnrollmentsModule`
- **Responsibility:** Term-scoped `StudentEnrollment` placement (division, optional batch, roll number, status), optional `SubjectEnrollment` for `ELECTIVE` offerings, student promotion/detention workflows, mid-term division/batch transfers, and canonical student-to-offering eligibility resolution.
- **Services:** `EnrollmentsService`, `ElectiveEnrollmentsService`, `PromotionService`.
- **Controllers:** `EnrollmentsController`.
- **Database Entities:** `StudentEnrollment`, `SubjectEnrollment`, `StudentProfile`, `AcademicTerm`, `CurriculumSemester`, `Division`, `DivisionBatch`, `SubjectOffering`, `AuditLog` (Existing); `EnrollmentMovementLog` (Proposed for mid-term transfer history).
- **Dependencies:** `StudentsModule`, `AcademicTermsModule`, `DivisionsModule`, `SubjectsModule`, `CurriculumModule`, `AuditLogsModule`.
- **Permissions Required:** `enrollment.read` (`PRINCIPAL`, `HOD` dept, `TEACHER` assigned offerings, `STUDENT` own, `PARENT` linked); `enrollment.manage` & `enrollment.promote` (`PRINCIPAL`, `HOD` dept).
- **Main Workflows:** Enroll student into term/division/roll; validate division & batch capacities; enroll/drop elective subjects (`SubjectEnrollment`); batch promote/detain students from closed term to next term; transfer division/batch mid-term with movement log + audit; run canonical eligibility check (`DIVISION` OR `DIVISION_BATCH` OR `ELECTIVE`).
- **API Endpoints:** `GET /enrollments`, `GET /enrollments/:id`, `POST /enrollments`, `PATCH /enrollments/:id`, `POST /enrollments/promote`, `POST /enrollments/:id/transfer`, `GET /subject-enrollments`, `POST /subject-enrollments`, `DELETE /subject-enrollments/:id`.
- **Events / Background Jobs:** Emits `enrollment.promoted`, `enrollment.transferred`.

### 13. `StudentsModule`
- **Responsibility:** `StudentProfile` management (admission number, university PRN, admission year, home department, academic status `ACTIVE`/`DETAINED`/`GRADUATED`/etc.), academic dossier view, bulk CSV student import orchestration, and student archiving.
- **Services:** `StudentsService`, `StudentImportService`.
- **Controllers:** `StudentsController`.
- **Database Entities:** `StudentProfile`, `InstitutionMembership`, `Department`, `User`, `AuditLog` (Existing); `AsyncJobRecord` (Proposed).
- **Dependencies:** `MembershipsModule`, `DepartmentsModule`, `UsersModule`, `EnrollmentsModule`, `FilesModule`, `QueueModule`, `AuditLogsModule`.
- **Permissions Required:** `student.read` (`PRINCIPAL`, `HOD` dept, `TEACHER` assigned students only, `STUDENT` self, `PARENT` linked); `student.create`, `student.update`, `student.import`, `student.archive` (`PRINCIPAL`, `HOD` dept policy).
- **Main Workflows:** Create student + membership + role + profile transactionally; update academic status / graduation date; upload CSV for dry-run validation -> BullMQ async import -> error CSV + summary report.
- **API Endpoints:** `GET /students`, `GET /students/:id`, `POST /students`, `PATCH /students/:id`, `PATCH /students/:id/status`, `POST /students/import/validate`, `POST /students/import/commit`, `GET /students/import/:jobId`.
- **Events / Background Jobs:** BullMQ queue `bulk-imports` (`students.csv_import`).

### 14. `StaffModule`
- **Responsibility:** Unified `StaffProfile` management for `TEACHER`, `HOD`, and `PRINCIPAL` (employee code, designation, qualification, joining date, primary department, employment status) and bulk staff CSV import.
- **Services:** `StaffService`, `StaffImportService`.
- **Controllers:** `StaffController`.
- **Database Entities:** `StaffProfile`, `InstitutionMembership`, `MembershipRole`, `Department`, `User`, `AuditLog` (Existing); `AsyncJobRecord` (Proposed).
- **Dependencies:** `MembershipsModule`, `UsersModule`, `RolesPermissionsModule`, `QueueModule`, `AuditLogsModule`.
- **Permissions Required:** `staff.read` (`PRINCIPAL`, `HOD` dept, `TEACHER` self + directory basic info); `staff.manage` (`PRINCIPAL`).
- **Main Workflows:** Create staff profile + membership + role atomically; update designation/employment status (`ON_LEAVE`, `RESIGNED`, `SUSPENDED`); trigger safety check before deactivating staff who currently head a department or teach active offerings; CSV bulk import.
- **API Endpoints:** `GET /staff`, `GET /staff/:id`, `POST /staff`, `PATCH /staff/:id`, `PATCH /staff/:id/status`, `POST /staff/import`.
- **Events / Background Jobs:** BullMQ queue `bulk-imports` (`staff.csv_import`).

### 15. `ParentsModule`
- **Responsibility:** Verified `ParentStudentLink` lifecycle (admin-imported or single-use invitation code verification), granular visibility toggles (`canViewAttendance`, `canViewResults`, `canViewAssignments`, `canDownloadSubmissionFiles = false` by default), revocation, and multi-child parent dashboard views.
- **Services:** `ParentsService`, `ParentLinksService`.
- **Controllers:** `ParentsController`.
- **Database Entities:** `ParentStudentLink`, `InstitutionInvitation`, `InstitutionMembership`, `StudentProfile`, `AuditLog` (Existing).
- **Dependencies:** `MembershipsModule`, `StudentsModule`, `AuditLogsModule`.
- **Permissions Required:** `parent_link.manage` (`PRINCIPAL`, `HOD` dept policy); `parent.children.read` (`PARENT` verified links only); `student.parents.read` (`STUDENT` own links, read-only).
- **Main Workflows:** Issue parent invitation tied strictly to `(institutionId, studentProfileId)`; verify parent link; toggle granular permissions; revoke parent link with mandatory reason; list verified linked children for multi-child switcher. **Students can NEVER self-verify parent links.**
- **API Endpoints:** `GET /parents/children`, `GET /parent-links`, `POST /parent-links`, `PATCH /parent-links/:id/permissions`, `POST /parent-links/:id/verify`, `POST /parent-links/:id/revoke`.
- **Events / Background Jobs:** Emits `parent.link_verified`, `parent.link_revoked` -> notifies student & parent.

### 16. `TimetableModule`
- **Responsibility:** Master weekly timetable scheduling per `AcademicTerm` & `SubjectOffering`, room/faculty/division conflict detection, `AcademicCalendarEvent` (holidays, exam breaks, working overrides), timetable exceptions (cancelled/substituted slots), and generation/sync of `LectureSession` schedules.
- **Services:** `TimetableService`, `TimetableConflictService`, `AcademicCalendarService`.
- **Controllers:** `TimetableController`, `AcademicCalendarController`.
- **Database Entities:** `SubjectOffering`, `StaffProfile`, `AcademicTerm`, `Division`, `DivisionBatch`, `LectureSession`, `AuditLog` (Existing); `TimetableSlot`, `TimetableException`, `AcademicCalendarEvent` (Proposed).
- **Dependencies:** `SubjectsModule`, `StaffModule`, `DivisionsModule`, `AcademicTermsModule`, `AuditLogsModule`, `RedisModule`.
- **Permissions Required:** `timetable.read` (Teacher own/offering, Student enrolled, Parent linked, HOD dept, Principal all); `timetable.manage` (`PRINCIPAL`, `HOD` dept).
- **Main Workflows:** Create/edit weekly timetable slots with conflict checks (same teacher, same room, or same division/batch overlapping); define college holidays; record single-date slot cancellation or teacher substitution; generate upcoming `LectureSession` rows from active timetable slots via BullMQ cron or HOD action.
- **API Endpoints:** `GET /timetable`, `GET /timetable/my-schedule`, `POST /timetable/slots`, `PATCH /timetable/slots/:id`, `DELETE /timetable/slots/:id`, `POST /timetable/exceptions`, `POST /timetable/generate-sessions`, `GET /calendar-events`, `POST /calendar-events`, `DELETE /calendar-events/:id`.
- **Events / Background Jobs:** BullMQ scheduled job `timetable.generate_weekly_sessions`; emits `timetable.slot_changed` -> notifies affected students/teachers.

### 17. `AttendanceModule`
- **Responsibility:** Live `LectureSession` lifecycle (`SCHEDULED` -> `ACTIVE` -> `LOCKED` / `CANCELLED`), high-throughput dynamic rotating `AttendanceQrToken` generation & validation, Web & Android QR scan processing with Redis replay locks, optional geofence & Wi-Fi BSSID risk-signal evaluation (never sole proof), 1-device-per-lecture enforcement with audited exceptions, pre-lock manual edits, post-lock `AttendanceCorrectionRequest` (HOD/Principal approval), and attendance summaries.
- **Services:** `LectureSessionsService`, `QrTokenService`, `AttendanceMarkingService`, `AttendanceRiskService`, `AttendanceCorrectionsService`, `AttendanceQueryService`.
- **Controllers:** `LectureSessionsController`, `AttendanceScanController`, `AttendanceCorrectionsController`.
- **Database Entities:** `LectureSession`, `AttendanceQrToken`, `AttendanceRecord`, `AttendanceCorrectionRequest`, `SubjectOffering`, `StudentProfile`, `UserDevice`, `AuditLog` (Existing); `AttendanceScanAttempt`, `InstitutionWifiAp` (Proposed).
- **Dependencies:** `SubjectsModule`, `EnrollmentsModule`, `StaffModule`, `InstitutionsModule`, `TimetableModule`, `FilesModule` (optional correction evidence), `AuditLogsModule`, `RedisModule`, `QueueModule`.
- **Permissions Required:** `lecture.manage` (`TEACHER` assigned offering, `HOD` dept); `attendance.qr.issue` (`TEACHER` assigned); `attendance.scan` (`STUDENT` enrolled); `attendance.mark_manual` (`TEACHER` assigned while `ACTIVE`); `attendance.device_exception.approve` (`TEACHER` pre-lock, `HOD`, `PRINCIPAL`); `attendance.correction.request` (`TEACHER` assigned post-lock); `attendance.correction.review` (`HOD` dept non-requester, `PRINCIPAL` escalations); `attendance.read` (scoped).
- **Main Workflows:** Start session & stream/poll rotating QR tokens (`5–120s`, default `15s`); validate student QR scan transactionally (signature -> Redis replay lock -> enrollment -> device uniqueness -> risk signals -> `AttendanceRecord` + `AttendanceScanAttempt`); lock session & mark unmarked students `ABSENT` (`SYSTEM_FINALIZE`); submit & approve post-lock corrections.
- **API Endpoints:** `GET /attendance/sessions`, `POST /attendance/sessions`, `GET /attendance/sessions/:id`, `POST /attendance/sessions/:id/start`, `GET /attendance/sessions/:id/qr/current`, `POST /attendance/sessions/:id/qr/rotate`, `POST /attendance/scan`, `POST /attendance/sessions/:id/manual`, `POST /attendance/sessions/:id/device-exceptions`, `POST /attendance/sessions/:id/lock`, `POST /attendance/sessions/:id/cancel`, `GET /attendance/corrections`, `POST /attendance/corrections`, `POST /attendance/corrections/:id/review`, `GET /attendance/students/:studentId/summary`, `GET /attendance/offerings/:offeringId/register`.
- **Events / Background Jobs:** Writes `OutboxEvent` (`attendance.session_started` to schedule delayed auto-lock, `attendance.session_locked`, `attendance.correction_reviewed`); cron safety-net `attendance.auto_lock_expired_sessions`.

### 18. `AssignmentsModule`
- **Responsibility:** Coursework creation (`HOMEWORK`, `LAB_WORK`, `PROJECT`, `QUIZ`, `CASE_STUDY`), publication, deadline & late-cutoff enforcement, student submissions & resubmission version tracking, grading & return-for-revision feedback, and parent status/feedback visibility without raw file download access by default.
- **Services:** `AssignmentsService`, `SubmissionsService`, `SubmissionGradingService`.
- **Controllers:** `AssignmentsController`, `SubmissionsController`.
- **Database Entities:** `Assignment`, `AssignmentSubmission`, `FileAsset`, `SubjectOffering`, `StudentProfile`, `AuditLog` (Existing); `AssignmentSubmissionVersion` (Proposed).
- **Dependencies:** `SubjectsModule`, `EnrollmentsModule`, `FilesModule`, `ParentsModule`, `AuditLogsModule`, `QueueModule`.
- **Permissions Required:** `assignment.manage` (`TEACHER` assigned); `assignment.read` (enrolled `STUDENT`, linked `PARENT`, `TEACHER`, `HOD`, `PRINCIPAL`); `submission.submit` (enrolled `STUDENT`); `submission.grade` (`TEACHER` assigned).
- **Main Workflows:** Draft & attach prompt `FileAsset`s -> publish assignment (notify enrolled students); student submits text/link/files (verifies `now <= lateCutoffAt`, sets `isLate`, creates immutable `AssignmentSubmissionVersion` snapshot); teacher grades or returns for revision (`RETURNED_FOR_REVISION`).
- **API Endpoints:** `GET /assignments`, `GET /assignments/:id`, `POST /assignments`, `PATCH /assignments/:id`, `POST /assignments/:id/publish`, `POST /assignments/:id/close`, `DELETE /assignments/:id`, `GET /assignments/:id/submissions`, `GET /assignments/:id/my-submission`, `POST /assignments/:id/submit`, `GET /submissions/:submissionId/versions`, `POST /submissions/:submissionId/grade`.
- **Events / Background Jobs:** Writes `OutboxEvent` (`assignment.published`, `assignment.graded`, `assignment.returned`) atomically; BullMQ cron `assignments.deadline_reminders`.

### 19. `ResourcesModule`
- **Responsibility:** Managing `CourseResource` items (`LECTURE_NOTES`, `SYLLABUS`, `LAB_MANUAL`, `SLIDES`, `REFERENCE_LINK`, `OTHER`) per `SubjectOffering` with draft/publish/archive controls and scoped student/parent access.
- **Services:** `ResourcesService`.
- **Controllers:** `ResourcesController`.
- **Database Entities:** `CourseResource`, `FileAsset`, `SubjectOffering`, `AuditLog` (Existing).
- **Dependencies:** `SubjectsModule`, `EnrollmentsModule`, `FilesModule`, `AuditLogsModule`.
- **Permissions Required:** `resource.manage` (`TEACHER` assigned); `resource.read` (enrolled `STUDENT`, linked `PARENT` w/ policy, `TEACHER`, `HOD`, `PRINCIPAL`).
- **Main Workflows:** Create resource with external URL or private `FileAsset` attachment; publish/unpublish/archive; authorize signed download URL generation via `FilesModule`.
- **API Endpoints:** `GET /resources`, `GET /resources/:id`, `POST /resources`, `PATCH /resources/:id`, `POST /resources/:id/archive`, `DELETE /resources/:id`.
- **Events / Background Jobs:** Emits `resource.published`.

### 20. `FilesModule`
- **Responsibility:** Private S3/MinIO object lifecycle: pre-signed upload initialization (size/MIME/extension checks), upload completion verification (magic-byte check + SHA-256 checksum), async ClamAV malware scanning, `FileAsset` metadata governance, and strict authorization-gated short-lived signed download URLs.
- **Services:** `FilesService`, `FileAuthorizationService`, `FileScanProcessor`.
- **Controllers:** `FilesController`.
- **Database Entities:** `FileAsset`, `AuditLog` (Existing).
- **Dependencies:** `StorageModule`, `InstitutionsModule`, `EnrollmentsModule`, `ParentsModule`, `SubjectsModule`, `QueueModule`, `AuditLogsModule`.
- **Permissions Required:** `file.upload` (authenticated active member for permitted parent entity); `file.download` (verified per parent entity ownership + `scanStatus === CLEAN`, **blocks Parents from student submissions unless `canDownloadSubmissionFiles = true` AND institution policy allows**).
- **Main Workflows:** `POST /files/presign-upload` -> client uploads directly to MinIO/S3 -> `POST /files/:id/complete` -> BullMQ `files-security` job verifies magic bytes, calculates SHA-256, scans via ClamAV -> marks `CLEAN` or `INFECTED` (quarantines/deletes infected object + audits) -> `GET /files/:id/download-url` issues 60–300s signed URL.
- **API Endpoints:** `POST /files/presign-upload`, `POST /files/:id/complete`, `GET /files/:id`, `GET /files/:id/download-url`, `DELETE /files/:id`.
- **Events / Background Jobs:** Writes `OutboxEvent` (`files.scan_requested`) atomically on upload completion -> relayed to BullMQ `files-security` (`files.scan_malware`, `files.cleanup_abandoned_uploads`).

### 21. `ExaminationsModule`
- **Responsibility:** Managing institutional `ExamCycle`s (`INTERNAL_ASSESSMENT`, `MID_TERM`, `PRACTICAL`, `END_SEMESTER`, `CONSOLIDATED`) per `AcademicTerm`, submission window dates, and `SubjectAssessmentComponent` blueprints (Internal, External, Practical, Viva, Assignment weights & pass minima).
- **Services:** `ExamCyclesService`, `AssessmentComponentsService`.
- **Controllers:** `ExaminationsController`.
- **Database Entities:** `ExamCycle`, `SubjectAssessmentComponent`, `AcademicTerm`, `SubjectOffering`, `GradingScheme`, `AuditLog` (Existing).
- **Dependencies:** `AcademicTermsModule`, `SubjectsModule`, `GradingModule`, `AuditLogsModule`.
- **Permissions Required:** `exam_cycle.read` (all members for active/published cycles); `exam_cycle.manage` (`PRINCIPAL`); `assessment_component.manage` (`PRINCIPAL`, `HOD` dept, `TEACHER` if institution policy permits).
- **Main Workflows:** Create & open `ExamCycle` submission windows; configure assessment components per offering validating weight sums & passing bounds; transition exam cycle status (`DRAFT` -> `OPEN_FOR_SUBMISSION` -> `UNDER_REVIEW` -> `PUBLISHED` -> `ARCHIVED`).
- **API Endpoints:** `GET /exam-cycles`, `POST /exam-cycles`, `PATCH /exam-cycles/:id`, `POST /exam-cycles/:id/status`, `GET /assessment-components`, `POST /assessment-components`, `PATCH /assessment-components/:id`, `DELETE /assessment-components/:id`.
- **Events / Background Jobs:** Emits `exam_cycle.opened`, `exam_cycle.published`.

### 22. `ResultsModule`
- **Responsibility:** `ResultBatch` creation, `StudentComponentMark` & `StudentResult` entry, Class-Dept HOD Level 1 approval, optional Subject-Dept HOD Level 2 approval, automatic `Principal` conflict-of-interest escalation (when submitting teacher is HOD), return-for-revision loops, controlled publication (`PUBLISHED` / `scheduledPublishAt`), individual `isWithheld` holds, batch locking (`LOCKED`), `ResultPublicationHistory`, post-publication `ResultCorrectionRequest`, and `StudentTermSummary` (SGPA/CGPA) generation.
- **Services:** `ResultBatchesService`, `MarksEntryService`, `ResultApprovalService`, `ResultCorrectionsService`, `TermSummaryService`.
- **Controllers:** `ResultsController`, `ResultCorrectionsController`.
- **Database Entities:** `ResultBatch`, `StudentResult`, `StudentComponentMark`, `StudentTermSummary`, `ExamCycle`, `SubjectOffering`, `Department`, `GradingScheme`, `AuditLog` (Existing); `ResultPublicationHistory`, `ResultCorrectionRequest` (Proposed).
- **Dependencies:** `ExaminationsModule`, `SubjectsModule`, `GradingModule`, `EnrollmentsModule`, `DepartmentsModule`, `StaffModule`, `AuditLogsModule`, `QueueModule`.
- **Permissions Required:** `result.draft.manage` (`TEACHER` assigned); `result.submit` (`TEACHER` assigned); `result.approve.l1` (`HOD` of `approvingDepartmentId` non-submitter, or `PRINCIPAL` when `escalatedToPrincipal`); `result.approve.l2` (`HOD` of `subjectDepartmentId` non-submitter, or `PRINCIPAL`); `result.publish` (`PRINCIPAL`, or `HOD` if policy allows); `result.lock` & `result.override` (`PRINCIPAL`); `result.withhold` (`PRINCIPAL`, `HOD`); `result.read.published` (`STUDENT` own non-withheld, `PARENT` linked non-withheld).
- **Main Workflows:** Initialize `ResultBatch` -> enter component marks -> compute totals via `GradingModule` -> submit (evaluates `escalatedToPrincipal = (submittedByStaffId === approvingDept.hodStaffId)`) -> L1/L2 approval or revision request -> publish (`ResultPublicationHistory` snapshot + notification job) -> optional correction request workflow -> compute & publish `StudentTermSummary`.
- **API Endpoints:** `GET /results/batches`, `POST /results/batches`, `GET /results/batches/:batchId`, `PUT /results/batches/:batchId/marks`, `POST /results/batches/:batchId/submit`, `POST /results/batches/:batchId/review-l1`, `POST /results/batches/:batchId/review-l2`, `POST /results/batches/:batchId/publish`, `POST /results/batches/:batchId/lock`, `PATCH /results/student-results/:id/withhold`, `GET /results/batches/:batchId/history`, `POST /results/corrections`, `GET /results/corrections`, `POST /results/corrections/:id/review`, `GET /results/students/:studentId`, `GET /results/term-summaries`, `POST /results/term-summaries/compute`, `POST /results/term-summaries/publish`.
- **Events / Background Jobs:** Writes `OutboxEvent` (`result_batch.submitted`, `result_batch.published`, `result_batch.scheduled_publish`, `term_summary.published`) atomically inside publication/approval transactions; relayed to BullMQ `results` & `notifications` queues.

### 23. `GradingModule`
- **Responsibility:** Versioned `GradingScheme` management (`PERCENTAGE`, `TEN_POINT_GPA`, `FOUR_POINT_GPA`, `PASS_FAIL`), grade-band JSON schema validation, deterministic subject-level weighted component aggregation, and policy-driven SGPA/CGPA computation (**strictly from validated institutional rules stored in `GradingScheme.aggregationConfig`, never hardcoded university formulas**).
- **Services:** `GradingSchemesService`, `GradeCalculationEngine`.
- **Controllers:** `GradingSchemesController`.
- **Database Entities:** `GradingScheme`, `AuditLog` (Existing).
- **Dependencies:** `InstitutionsModule`, `AuditLogsModule`.
- **Permissions Required:** `grading_scheme.read` (members); `grading_scheme.manage` (`PRINCIPAL`).
- **Main Workflows:** Create immutable versioned grading scheme; validate non-overlapping grade bands (`minPct..maxPct`, `grade`, `gradePoints`); compute subject pass/fail (checking `isMandatoryToPass` on individual components + overall passing percentage) and term SGPA/CGPA when institutional formula config is enabled & verified.
- **API Endpoints:** `GET /grading-schemes`, `GET /grading-schemes/:id`, `POST /grading-schemes`, `POST /grading-schemes/:id/new-version`, `PATCH /grading-schemes/:id/deactivate`, `POST /grading-schemes/:id/simulate`.
- **Events / Background Jobs:** None (pure deterministic computation engine).

### 24. `CurriculumModule`
- **Responsibility:** Managing `CurriculumSemester` (Semester 1–8 / 1–12), syllabus units (`CurriculumUnit`), syllabus topics (`CurriculumTopic`), planned lecture hours, and per-`SubjectOffering` syllabus completion tracking (`OfferingSyllabusProgress`) linked optionally to `LectureSession`.
- **Services:** `CurriculumSemestersService`, `SyllabusService`, `SyllabusProgressService`.
- **Controllers:** `CurriculumController`.
- **Database Entities:** `CurriculumSemester`, `Subject`, `SubjectOffering`, `LectureSession`, `AuditLog` (Existing); `CurriculumUnit`, `CurriculumTopic`, `OfferingSyllabusProgress` (Proposed).
- **Dependencies:** `InstitutionsModule`, `SubjectsModule`, `AuditLogsModule`.
- **Permissions Required:** `curriculum.read` (all members); `curriculum_semester.manage` (`PRINCIPAL`); `syllabus.manage` (`PRINCIPAL`, `HOD` dept); `syllabus.progress.update` (`TEACHER` assigned offering, `HOD` dept).
- **Main Workflows:** Configure curriculum semesters (Sem 1–8); define units & topics under a `Subject`; track topic completion (`NOT_STARTED`, `IN_PROGRESS`, `COMPLETED`) per `SubjectOffering` as lectures are conducted; expose syllabus coverage % per offering & department.
- **API Endpoints:** `GET /curriculum/semesters`, `POST /curriculum/semesters`, `PATCH /curriculum/semesters/:id`, `GET /curriculum/subjects/:subjectId/syllabus`, `POST /curriculum/subjects/:subjectId/units`, `PATCH /curriculum/units/:unitId`, `POST /curriculum/units/:unitId/topics`, `GET /curriculum/offerings/:offeringId/progress`, `PATCH /curriculum/offerings/:offeringId/topics/:topicId/progress`.
- **Events / Background Jobs:** Emits `curriculum.syllabus_milestone`.

### 25. `AnnouncementsModule`
- **Responsibility:** Institutional, departmental, class, division, offering, or role-targeted announcements & circulars with pinning, scheduled publication, expiration, event poster / attachment support, and fan-out notifications.
- **Services:** `AnnouncementsService`, `AnnouncementAudienceService`.
- **Controllers:** `AnnouncementsController`.
- **Database Entities:** `FileAsset`, `Department`, `AcademicClass`, `Division`, `SubjectOffering`, `AuditLog` (Existing); `Announcement`, `AnnouncementTarget` (Proposed).
- **Dependencies:** `DepartmentsModule`, `ClassesModule`, `DivisionsModule`, `SubjectsModule`, `FilesModule`, `AuditLogsModule`, `QueueModule`.
- **Permissions Required:** `announcement.read` (filtered strictly to targets matching caller's membership/roles/dept/division/offerings); `announcement.publish.institution` (`PRINCIPAL`); `announcement.publish.department` (`HOD` own dept); `announcement.publish.offering` (`TEACHER` assigned offering/division).
- **Main Workflows:** Draft announcement with target rules & optional poster/attachment; validate sender authority matches target scope (e.g., Teacher cannot target whole Institution); publish immediately or schedule -> enqueue BullMQ `notifications` fan-out.
- **API Endpoints:** `GET /announcements`, `GET /announcements/feed`, `GET /announcements/:id`, `POST /announcements`, `PATCH /announcements/:id`, `POST /announcements/:id/publish`, `POST /announcements/:id/archive`, `DELETE /announcements/:id`.
- **Events / Background Jobs:** Writes `OutboxEvent` (`announcement.published`, `announcement.scheduled_publish`) atomically -> relayed to BullMQ `notifications.announcement_fanout`.

### 26. `ActivitiesModule`
- **Responsibility:** Extracurricular events & clubs (`ExtracurricularActivity`), event posters (`FileAsset`), registration windows & capacity/waitlists (`ActivityRegistration`), participation/attendance verification, winner/role tagging, and participation certificate metadata.
- **Services:** `ActivitiesService`, `ActivityRegistrationsService`.
- **Controllers:** `ActivitiesController`.
- **Database Entities:** `Department`, `AcademicTerm`, `StudentProfile`, `StaffProfile`, `FileAsset`, `AuditLog` (Existing); `ExtracurricularActivity`, `ActivityRegistration` (Proposed).
- **Dependencies:** `DepartmentsModule`, `AcademicTermsModule`, `StudentsModule`, `StaffModule`, `FilesModule`, `AuditLogsModule`, `QueueModule`.
- **Permissions Required:** `activity.read` (institution/dept eligible members); `activity.manage` (`PRINCIPAL`, `HOD` dept, designated coordinator `TEACHER`); `activity.register` (`STUDENT` self); `activity.attendance.mark` (activity coordinator `STAFF`, `HOD`, `PRINCIPAL`).
- **Main Workflows:** Create activity & attach event poster; open registration with transactional capacity lock (`REGISTERED` vs `WAITLISTED`); cancel registration (auto-promotes first waitlisted student); coordinator marks attendance & achievement/certificate ref post-event.
- **API Endpoints:** `GET /activities`, `GET /activities/:id`, `POST /activities`, `PATCH /activities/:id`, `POST /activities/:id/status`, `POST /activities/:id/register`, `DELETE /activities/:id/register`, `GET /activities/:id/registrations`, `PATCH /activities/:id/registrations/:regId/participation`.
- **Events / Background Jobs:** Writes `OutboxEvent` (`activity.published`, `activity.waitlist_promoted`, `activity.registration_confirmed`) atomically inside registration/status transactions.

### 27. `NotificationsModule`
- **Responsibility:** Unified in-app inbox (`Notification`), real-time SSE push stream, per-user/category `NotificationPreference` enforcement, multi-channel delivery tracking (`NotificationDelivery`: `IN_APP`, `PUSH_EXPO`, `EMAIL`, `SMS`), retry tracking, and unread management.
- **Services:** `NotificationsService`, `NotificationPreferencesService`, `NotificationDispatcherService`.
- **Controllers:** `NotificationsController`, `NotificationPreferencesController`.
- **Database Entities:** `Notification`, `NotificationDelivery`, `UserDevice`, `User` (Existing); `NotificationPreference` (Proposed).
- **Dependencies:** `UsersModule`, `MailModule`, `PushModule`, `QueueModule`, `RedisModule`.
- **Permissions Required:** `notification.self.read`, `notification.self.update`, `notification_preference.self.manage` (authenticated user, strictly own records).
- **Main Workflows:** Consume domain events -> check user `NotificationPreference` (bypassing opt-out only for mandatory security/statutory alerts) -> batch insert `Notification` rows -> publish SSE event via Redis Pub/Sub -> enqueue `NotificationDelivery` BullMQ jobs -> update `status` (`QUEUED` -> `SENT`/`DELIVERED`/`FAILED`).
- **API Endpoints:** `GET /notifications`, `GET /notifications/unread-count`, `GET /notifications/stream` (SSE), `PATCH /notifications/:id/read`, `POST /notifications/read-all`, `GET /notification-preferences`, `PUT /notification-preferences`.
- **Events / Background Jobs:** BullMQ `notifications` queue (`notifications.dispatch_email`, `notifications.dispatch_push`, `notifications.dispatch_sms`).

### 28. `ReportsModule`
- **Responsibility:** Generating operational and regulatory reports (daily, monthly, semester, subject-wise attendance, `< 75%` defaulter lists, assignment status reports, examination/result sheets, student performance dossiers, department summaries) synchronously for small CSVs/JSON or asynchronously as CSV/PDF `FileAsset`s via BullMQ.
- **Services:** `AttendanceReportsService`, `AcademicReportsService`, `ReportExportService`.
- **Controllers:** `ReportsController`.
- **Database Entities:** Reads across `AttendanceRecord`, `LectureSession`, `Assignment`, `AssignmentSubmission`, `ResultBatch`, `StudentResult`, `StudentTermSummary`, `StudentEnrollment`, `FileAsset` (Existing); `AsyncJobRecord` (Proposed).
- **Dependencies:** `EnrollmentsModule`, `AttendanceModule`, `AssignmentsModule`, `ResultsModule`, `FilesModule`, `QueueModule`, `AuditLogsModule`.
- **Permissions Required:** Scoped strictly by role: `PRINCIPAL` (institution-wide), `HOD` (own department), `TEACHER` (assigned offerings only), `STUDENT`/`PARENT` (own/linked performance & attendance summary only — **never defaulter/class rosters**).
- **Main Workflows:** Request JSON preview (paginated) OR trigger async CSV/PDF export -> `AsyncJobRecord` created -> BullMQ `reports-export` worker queries Postgres (read replica if available), sanitizes CSV cells against formula injection, builds PDF/CSV, uploads to private S3 bucket as `FileAsset` (`REPORT_EXPORT`), and notifies requester with short-lived signed download URL.
- **API Endpoints:** `GET /reports/attendance/daily`, `GET /reports/attendance/monthly`, `GET /reports/attendance/semester`, `GET /reports/attendance/subject-wise`, `GET /reports/attendance/defaulters`, `GET /reports/assignments`, `GET /reports/examinations`, `GET /reports/students/:studentId/performance`, `POST /reports/exports`, `GET /reports/exports/:jobId`.
- **Events / Background Jobs:** BullMQ queue `reports-export` (`reports.generate_pdf`, `reports.generate_csv`).

### 29. `AnalyticsModule`
- **Responsibility:** Aggregated institutional and departmental KPIs (attendance trends, chronic absenteeism cohorts, assignment submission timeliness, syllabus completion rates, exam pass rates, grade distributions) accelerated via Redis read-through caching with short TTLs and tenant/dept cache keys.
- **Services:** `AnalyticsService`, `AnalyticsCacheService`.
- **Controllers:** `AnalyticsController`.
- **Database Entities:** Read-only SQL aggregates over `AttendanceRecord`, `LectureSession`, `AssignmentSubmission`, `StudentResult`, `OfferingSyllabusProgress`, `StudentEnrollment`, `Department`.
- **Dependencies:** `AttendanceModule`, `AssignmentsModule`, `ResultsModule`, `EnrollmentsModule`, `CurriculumModule`, `RedisModule`.
- **Permissions Required:** `analytics.institution.read` (`PRINCIPAL`); `analytics.department.read` (`HOD` own dept); `analytics.offering.read` (`TEACHER` own offerings). Denied for Students/Parents.
- **Main Workflows:** Check Redis `analytics:{instId}:{scope}:{hash}` -> on miss, run parameterized aggregate SQL -> cache `60s–300s` -> return scoped KPI payloads.
- **API Endpoints:** `GET /analytics/institution/overview`, `GET /analytics/departments/:departmentId/overview`, `GET /analytics/attendance/trends`, `GET /analytics/results/distribution`, `GET /analytics/assignments/engagement`, `GET /analytics/curriculum/progress`.
- **Events / Background Jobs:** Optional nightly BullMQ summary pre-warming for active terms.

### 30. `AuditLogsModule`
- **Responsibility:** Centralized append-only `AuditLog` persistence (always masking passwords/tokens/secrets) and read-only audit trail investigation endpoints for Principal, HOD (department-scoped entities), and Platform Admin (platform-level tenant governance events only).
- **Services:** `AuditLogsService`, `AuditSanitizerService`.
- **Controllers:** `AuditLogsController`.
- **Database Entities:** `AuditLog` (Existing — protected by DB immutability triggers & `REVOKE UPDATE, DELETE`).
- **Dependencies:** `DatabaseModule`.
- **Permissions Required:** `audit.institution.read` (`PRINCIPAL`); `audit.department.read` (`HOD` scoped to own department entities); `audit.platform.read` (`PLATFORM_ADMIN` restricted to `institutionId IS NULL` or tenant lifecycle events). **UPDATE/DELETE endpoints do not exist.**
- **Main Workflows:** Write audit log inside caller's Prisma transaction (`tx.auditLog.create(...)`) or standalone for failed logins; redact sensitive fields; serve cursor-paginated filterable audit logs.
- **API Endpoints:** `GET /audit-logs`, `GET /audit-logs/:id`, `GET /audit-logs/entities/:entityType/:entityId`.
- **Events / Background Jobs:** Consumes critical security events; retention handled exclusively by `RetentionModule`.

### 31. `RetentionModule`
- **Responsibility:** Configurable per-institution `RetentionPolicy` rules (`ACADEMIC_RECORDS`, `AUDIT_LOGS`, `SECURITY_LOGIN_EVENTS`, `ATTENDANCE_QR_TOKENS`, `NOTIFICATIONS`, `FILE_ASSETS`, `EXAM_RECORDS`), `LegalHold` placement/release, DPDP Act data export/erasure orchestration (subject to statutory holds), and automated BullMQ archival/purge jobs.
- **Services:** `RetentionPoliciesService`, `LegalHoldsService`, `ArchivalExecutionService`.
- **Controllers:** `RetentionController`.
- **Database Entities:** `RetentionPolicy`, `LegalHold`, `AuditLog`, plus target tables under retention sweep (Existing).
- **Dependencies:** `InstitutionsModule`, `FilesModule`, `AuditLogsModule`, `QueueModule`.
- **Permissions Required:** `retention.manage` (`PRINCIPAL`, optional MFA step-up); `legal_hold.manage` (`PRINCIPAL`, MFA step-up); `retention.platform.read` (`PLATFORM_ADMIN` policy status oversight).
- **Main Workflows:** Configure/update retention policy (audited); place/release `LegalHold` on institution/dept/student/term/batch; nightly BullMQ cron evaluates expired records -> checks overlapping `LegalHold`s -> archives to cold storage / purges eligible ephemeral items (`ATTENDANCE_QR_TOKENS`, old `Notification`s) -> logs summary in `AuditLog`.
- **API Endpoints:** `GET /retention/policies`, `PUT /retention/policies/:category`, `GET /retention/legal-holds`, `POST /retention/legal-holds`, `POST /retention/legal-holds/:id/release`, `POST /retention/run-dry-check`.
- **Events / Background Jobs:** BullMQ cron `retention.daily_sweep` & `retention.archive_cold_storage`.

### 32. `PlatformAdminModule`
- **Responsibility:** Isolated platform-level operations strictly for `PLATFORM_ADMIN` (`PlatformRoleAssignment`): onboarding/creating new `Institution`s, issuing initial `PRINCIPAL` bootstrap invitations, suspending/archiving institutions, granting/revoking `PLATFORM_ADMIN` role, monitoring platform health/queues/storage metrics. **Explicitly blocked from querying college student profiles, attendance, assignments, or exam marks unless explicitly authorized and audited.**
- **Services:** `PlatformInstitutionsService`, `PlatformGovernanceService`, `PlatformMonitoringService`.
- **Controllers:** `PlatformAdminController`.
- **Database Entities:** `PlatformRoleAssignment`, `Institution`, `InstitutionInvitation`, `AuditLog`, `RetentionPolicy` (Existing).
- **Dependencies:** `InstitutionsModule`, `MembershipsModule`, `AuditLogsModule`, `QueueModule`, `HealthModule`.
- **Permissions Required:** `PlatformRole.PLATFORM_ADMIN` verified via `PlatformAdminGuard` (`platform_role_assignments.revoked_at IS NULL`, MFA strongly enforced).
- **Main Workflows:** Provision new institution + default `CurriculumSemester` (Sem 1–8) + optional institution-configurable `RetentionPolicy` starter placeholders (explicitly flagged unapproved until Principal/legal review) + initial single-use `PRINCIPAL` `InstitutionInvitation` + `OutboxEvent` in one transaction; suspend/reactivate institution; view aggregate platform counts without accessing tenant academic PII.
- **API Endpoints:** `GET /platform/institutions`, `POST /platform/institutions`, `GET /platform/institutions/:id`, `PATCH /platform/institutions/:id/status`, `POST /platform/institutions/:id/principal-invite`, `GET /platform/admins`, `POST /platform/admins`, `DELETE /platform/admins/:assignmentId`, `GET /platform/health-metrics`, `GET /platform/audit-logs`.
- **Events / Background Jobs:** Writes `OutboxEvent` (`platform.institution_created`, `platform.institution_suspended`, `invitation.send_principal_invite`).
