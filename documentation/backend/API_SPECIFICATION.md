# SCAAMS 2.0 — Complete REST API Specification (`/api/v1`)

> **Organization:** EditoLabs  
> **API Version:** `v1` (`/api/v1`)  
> **Swagger/OpenAPI:** Auto-generated via `@nestjs/swagger` at `/api/docs` (disabled or Basic/IP-protected in production)  
> **Security Baseline:** Zero endpoints expose cross-institution records or unauthorized student data; all mutations validate strict DTOs (`whitelist: true, forbidNonWhitelisted: true`).

---

## 1. Global API Conventions

### 1.1 Standard Headers & Transport
- `Authorization: Bearer <accessToken>` (Mobile) **or** `Cookie: scaams_at=...; scaams_csrf=...` + `X-CSRF-Token: <csrf>` (Web).
- `X-Institution-Id: <uuid>` (Optional assertion header; must match JWT `instId` and active `AuthSession.activeInstitutionId`).
- `X-Request-Id: <id>` (Echoed/generated UUIDv7 correlation ID).
- `Idempotency-Key: <uuid>` (Recommended for `POST /attendance/scan`, `POST /assignments/:id/submit`, `POST /students/import/commit`, `POST /results/batches/:id/publish`).

### 1.2 Standard Pagination, Sorting, Filtering & Search Query DTO
All collection `GET` endpoints accept (unless cursor-paginated):
- `page`: integer `>= 1` (default `1`)
- `limit`: integer `1..100` (default `20`)
- `sortBy`: allowlisted column name (default varies per resource, e.g. `createdAt`)
- `sortOrder`: `'asc' | 'desc'` (default `'desc'`)
- `search`: trimmed string `maxLength(100)` (case-insensitive `ILIKE` / indexed prefix search over allowlisted fields)
- Resource-specific exact filters (`status`, `departmentId`, `academicTermId`, `fromDate`, `toDate`).

Cursor-paginated high-volume endpoints (`GET /audit-logs`, `GET /notifications`) use `cursor` (opaque Base64 `(createdAt, id)` token) and `limit` (`1..100`).

### 1.3 Standard HTTP Status Codes & Error Contract
- `200 OK` (reads, actions returning body), `201 Created` (resource creation), `202 Accepted` (async BullMQ job queued), `204 No Content` (optional idempotent delete).
- `400 Bad Request` (`VALIDATION_ERROR`), `401 Unauthorized` (`AUTH_REQUIRED`, `TOKEN_EXPIRED`, `SESSION_REVOKED`), `403 Forbidden` (`FORBIDDEN_ROLE`, `FORBIDDEN_SCOPE`, `TENANT_MISMATCH`, `MFA_STEP_UP_REQUIRED`), `404 Not Found` (`RESOURCE_NOT_FOUND` — also returned when cross-tenant ID exists elsewhere), `409 Conflict` (`DUPLICATE_IDENTIFIER`, `CONFLICT_STATE`, `ATTENDANCE_DEVICE_CONFLICT`, `TIMETABLE_CONFLICT`), `422 Unprocessable Entity` (`BUSINESS_RULE_VIOLATION`, `QR_EXPIRED`, `DEADLINE_PASSED`), `429 Too Many Requests` (`RATE_LIMIT_EXCEEDED`).

### 1.4 Consolidated Endpoint Inventory (Permissions & Resource Scopes)

Every endpoint in Section 2 enforces the following canonical permission keys and tenant/resource scopes at the NestJS guard + policy layer:

| Module | Endpoint Group | Canonical Permission Key(s) | Allowed Roles & Exact Resource Scope |
| :--- | :--- | :--- | :--- |
| **Health** | `GET /health/live`, `/health/ready` | `public` | Unauthenticated container probe (returns DB/Redis/MinIO status only, zero PII) |
| **1. Auth** | `POST /auth/login`, `/refresh`, `/forgot-password`, `/reset-password`, `/verify-email`, `/resend-verification` | `public` (token/rate-limited) | Public credential/token exchange; refresh bound to `AuthSession.tokenFamilyId` |
| **1. Auth** | `POST /auth/logout`, `/logout-all`, `/switch-institution`, `/change-password`, `/mfa/*`, `GET/DELETE /auth/sessions*` | `auth.session.self` | Authenticated `caller.userId`; `switch-institution` verifies active `InstitutionMembership` |
| **2. Users** | `GET/PATCH /users/me`, `GET/POST/PATCH/DELETE /devices*` | `user.self.manage`, `device.self.manage` | Strictly `caller.userId` (`device.userId === caller.id`) |
| **3. Institutions** | `GET /institution` | `institution.read` | Any active member of `activeInstitutionId` |
| **3. Institutions** | `PATCH /institution`, `PATCH /institution/settings`, `POST/DELETE /institution/wifi-aps*`, `GET /institution/onboarding-status` | `institution.manage`, `institution.settings.manage` | `PRINCIPAL` scoped to `activeInstitutionId` (`GET /institution/settings` & `/wifi-aps` also `HOD`) |
| **4. Memberships** | `GET /memberships`, `GET/POST/DELETE /invitations*`, `PATCH /memberships/:id/status` | `membership.read`, `membership.suspend`, `invitation.manage` | `PRINCIPAL` (`Inst`), `HOD` (own `departmentId` per policy); `GET /invitations/validate` & `POST /invitations/accept` public w/ single-use hashed token |
| **5. Roles** | `GET /roles-permissions/me` | `permissions.self.read` | Authenticated member (`activeInstitutionId` + `caller.membershipId`) |
| **5. Roles** | `GET /roles-permissions/catalog`, `GET/POST/DELETE /memberships/:id/roles*` | `role.assign`, `role.revoke` | `PRINCIPAL` (`Inst` — requires `StaffProfile` for `TEACHER`/`HOD`/`PRINCIPAL`) |
| **6. Departments** | `GET /departments*` | `department.read` | Active members of `activeInstitutionId` |
| **6. Departments** | `POST/PATCH/DELETE /departments*`, `PUT /departments/:id/hod` | `department.manage`, `department.assign_hod` | `PRINCIPAL` (`Inst`) |
| **7. AcademicYears** | `GET /academic-years*`, `POST/PATCH/activate/close /academic-years*` | `academic_year.read` (all), `academic_year.manage` (`PRINCIPAL`) | Read: active members; Write: `PRINCIPAL` (`Inst`) |
| **8. AcademicTerms** | `GET /academic-terms*`, `POST/PATCH/activate/close /academic-terms*` | `academic_term.read` (all), `academic_term.manage` (`PRINCIPAL`) | Read: active members; Write: `PRINCIPAL` (`Inst`) |
| **9. Classes** | `GET /classes*`, `POST/PATCH/DELETE /classes*` | `class.read` (all), `class.manage` | Write: `PRINCIPAL` (`Inst`), `HOD` (`class.departmentId IN caller.headedDeptIds`) |
| **10. Divisions** | `GET /divisions*`, `POST/PATCH/PUT /divisions*`, `POST/PATCH/DELETE /division-batches*` | `division.read` (all), `division.manage` | Write: `PRINCIPAL` (`Inst`), `HOD` (dept classes only) |
| **11. Subjects** | `GET/POST/PATCH/DELETE /subjects*`, `/subject-offerings*`, `/teachers*` | `subject.read`, `subject.manage`, `subject_offering.manage`, `subject_teacher.assign` | Read: Student (enrolled offerings), Teacher (assigned), HOD (dept), Principal (inst); Write: `PRINCIPAL`, `HOD` (dept) |
| **12. Enrollments** | `GET/POST/PATCH /enrollments*`, `POST /enrollments/promote`, `/transfer`, `/subject-enrollments*` | `enrollment.read`, `enrollment.manage`, `enrollment.promote` | Read: `PRINCIPAL`, `HOD` (dept), `TEACHER` (assigned div), `STUDENT` (own), `PARENT` (verified linked); Write: `PRINCIPAL`, `HOD` (dept) |
| **13. Students** | `GET/POST/PATCH /students*`, `POST /students/import/*` | `student.read`, `student.manage`, `student.import` | Read: `PRINCIPAL`, `HOD` (dept), `TEACHER` (assigned offerings only), `STUDENT` (self), `PARENT` (verified link); Write: `PRINCIPAL`, `HOD` (dept policy) |
| **14. Staff** | `GET/POST/PATCH /staff*`, `POST /staff/import` | `staff.read`, `staff.manage` | Read: `PRINCIPAL`, `HOD` (dept), `TEACHER` (self + basic directory); Write: `PRINCIPAL` (`Inst`) |
| **15. Parents** | `GET /parents/children`, `GET/POST/PATCH /parent-links*`, `POST /verify`, `/revoke` | `parent.children.read`, `parent_link.manage` | `PARENT` (strictly `VERIFIED` links); `STUDENT` (own links read-only); Write/Verify/Revoke: `PRINCIPAL`, `HOD` (dept policy) |
| **16. Timetable** | `GET /timetable*`, `GET /calendar-events`, `POST/PATCH/DELETE /timetable/*`, `/calendar-events*` | `timetable.read`, `timetable.manage`, `calendar.manage` | Read: Student (enrolled), Teacher (own/assigned), Parent (verified child), HOD (dept), Principal; Write: `PRINCIPAL`, `HOD` (dept slots) |
| **17. Attendance** | `GET /attendance/sessions*`, `/summary`, `/register` | `attendance.read` | `STUDENT` (own), `PARENT` (`VERIFIED` + `canViewAttendance`), `TEACHER` (assigned), `HOD` (dept), `PRINCIPAL` |
| **17. Attendance** | `POST /attendance/sessions*`, `/start`, `/qr/*`, `/manual`, `/lock`, `/cancel` | `lecture.manage`, `attendance.qr.issue`, `attendance.mark_manual` | `TEACHER` (`SubjectTeacher` active on offering while `ACTIVE`), `HOD` (dept) |
| **17. Attendance** | `POST /attendance/scan` | `attendance.scan` | `STUDENT` enrolled via `DIVISION \| DIVISION_BATCH \| ELECTIVE` while session `ACTIVE` |
| **17. Attendance** | `POST /attendance/sessions/:id/device-exceptions` | `attendance.device_exception.approve` | `TEACHER` (assigned pre-lock), `HOD` (dept), `PRINCIPAL` |
| **17. Attendance** | `POST/GET /attendance/corrections*`, `POST /attendance/corrections/:id/review` | `attendance.correction.request`, `attendance.correction.review` | Request: `TEACHER` (assigned locked session); Review: `HOD` (`dept`, `!= requester`) or independent `PRINCIPAL` (when escalated) |
| **18. Assignments** | `GET /assignments*`, `/my-submission`, `/versions` | `assignment.read` | `STUDENT` (enrolled), `PARENT` (`VERIFIED` + `canViewAssignments`), `TEACHER` (assigned), `HOD` (dept), `PRINCIPAL` |
| **18. Assignments** | `POST/PATCH/publish/close/DELETE /assignments*`, `POST /submissions/:id/grade` | `assignment.manage`, `submission.grade` | `TEACHER` (`SubjectTeacher` active on offering), `HOD` (dept archive/delete) |
| **18. Assignments** | `POST /assignments/:id/submit` | `submission.submit` | Enrolled `STUDENT` before `dueAt`/`lateCutoffAt` |
| **19. Resources** | `GET /resources*`, `POST/PATCH/archive/DELETE /resources*` | `resource.read`, `resource.manage` | Read: enrolled `STUDENT`, verified `PARENT`, assigned `TEACHER`, `HOD`, `PRINCIPAL`; Write: `TEACHER` (assigned), `HOD` (dept) |
| **20. Files** | `POST /files/presign-upload`, `POST /files/:id/complete`, `GET /files/:id*`, `DELETE /files/:id` | `file.upload`, `file.download` | Download requires `scanStatus === 'CLEAN'` + parent entity scope; **blocks `PARENT` on `SUBMISSION_DOCUMENT` unless `canDownloadSubmissionFiles = true` AND institution policy permits** |
| **21. Examinations** | `GET/POST/PATCH/status /exam-cycles*`, `GET/POST/PATCH/DELETE /assessment-components*` | `exam_cycle.read`, `exam_cycle.manage`, `assessment_component.manage` | ExamCycle Write: `PRINCIPAL`; Components Write: `PRINCIPAL`, `HOD` (dept), `TEACHER` (if policy enables) |
| **22. Results** | `GET/POST/PUT /results/batches*`, `POST /submit`, `/review-l1`, `/review-l2`, `/publish`, `/lock`, `/withhold`, `/corrections*`, `/term-summaries*` | `result.draft.manage`, `result.submit`, `result.approve.l1`, `result.approve.l2`, `result.publish`, `result.lock`, `result.withhold`, `result.correction.*`, `result.read.published` | Teacher (assigned `DRAFT`/`REVISION_REQUESTED`), Class HOD (`approvingDepartmentId`, `!= submitter`), Subject HOD (`subjectDepartmentId`, `!= submitter`), Principal (escalations/publish/lock/SGPA), Student/Parent (`PUBLISHED`/`LOCKED` only, masks `isWithheld`) |
| **23. Grading** | `GET/POST/PATCH /grading-schemes*`, `POST /simulate`, `/validate-formula` | `grading_scheme.read`, `grading_scheme.manage`, `grading_scheme.validate_formula` | Write/Version/Validate Formula: `PRINCIPAL` (`Inst` + MFA step-up for formula validation) |
| **24. Curriculum** | `GET/POST/PATCH /curriculum/*` | `curriculum.read`, `curriculum_semester.manage`, `syllabus.manage`, `syllabus.progress.update` | Semesters: `PRINCIPAL`; Units/Topics: `PRINCIPAL`, `HOD` (dept); Progress: `TEACHER` (assigned) |
| **25. Announcements** | `GET /announcements/feed`, `GET/POST/PATCH/publish/archive/DELETE /announcements*` | `announcement.read`, `announcement.publish.*` | Feed filtered to matching `AnnouncementTarget`s; Publish scoped strictly to author's authority (`PRINCIPAL` inst, `HOD` dept, `TEACHER` assigned offering) |
| **26. Activities** | `GET/POST/PATCH/status /activities*`, `POST/DELETE /activities/:id/register`, `GET/PATCH /registrations*` | `activity.read`, `activity.manage`, `activity.register`, `activity.attendance.mark` | Register: `STUDENT`; Manage/Attendance: Coordinator `STAFF`, `HOD` (dept), `PRINCIPAL` |
| **27. Notifications** | `GET/PATCH/POST /notifications*`, `GET/PUT /notification-preferences` | `notification.self.read`, `notification.self.manage`, `notification_preference.self.manage` | Strictly `recipientUserId === caller.id` |
| **28. Reports** | `GET /reports/*`, `POST/GET /reports/exports*` | `report.attendance.read`, `report.academic.read`, `report.student_dossier.read`, `report.export` | `PRINCIPAL` (`Inst`), `HOD` (dept), `TEACHER` (assigned offerings); `STUDENT`/`PARENT` restricted strictly to `/reports/students/:studentId/performance` (own/verified child) |
| **29. Analytics** | `GET /analytics/*` | `analytics.institution.read`, `analytics.department.read`, `analytics.offering.read` | `PRINCIPAL` (`Inst`), `HOD` (dept), `TEACHER` (assigned); denied for Students/Parents |
| **30. AuditLogs** | `GET /audit-logs*` | `audit.institution.read`, `audit.department.read` | `PRINCIPAL` (all inst logs), `HOD` (dept entities only); immutable (no C/U/D API) |
| **31. Retention** | `GET/PUT /retention/policies*`, `GET/POST /retention/legal-holds*`, `POST /run-dry-check` | `retention.manage`, `legal_hold.manage` | `PRINCIPAL` (`Inst`, MFA step-up required for writes) |
| **32. PlatformAdmin** | `GET/POST/PATCH/DELETE /platform/*` | `platform.institutions.manage`, `platform.admins.manage`, `platform.health.read`, `platform.audit.read` | `PLATFORM_ADMIN` (`PlatformRoleAssignment`, MFA enforced); **explicitly barred from college student/academic/result/file endpoints** |

---

## 2. Complete Endpoint Specification by Module (Modules 1–32)

---

### Module 1: `AuthModule` (`/api/v1/auth`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query & Validation | Response Structure | Error Responses |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST /api/v1/auth/login` | Authenticate web or mobile user | Public (Rate limit: 5/min/IP+email) | `{ email: IsEmail, password: MinLength(8), platform: IsEnum(WEB\|ANDROID\|IOS), deviceIdentifier?: MaxLength(128), deviceName?: MaxLength(150), appVersion?: MaxLength(30), institutionId?: IsUUID }` | `200` `{ mfaRequired, mfaChallengeToken? }` OR `{ user, activeInstitutionId, memberships, roles, accessToken?, refreshToken? }` (+ Web HttpOnly cookies) | `400`, `401` (`INVALID_CREDENTIALS`), `403` (`ACCOUNT_LOCKED`, `EMAIL_UNVERIFIED`), `429` |
| `POST /api/v1/auth/refresh` | Rotate refresh token & issue new JWT | Public w/ valid Refresh Cookie or Body | Mobile: `{ refreshToken: IsString }`; Web: HttpOnly `scaams_rt` cookie | `200` `{ accessToken?, refreshToken?, expiresAt }` (+ rotated cookies) | `401` (`SESSION_REVOKED`, `TOKEN_REUSE_DETECTED`) |
| `POST /api/v1/auth/logout` | Revoke current session | Authenticated (Any) | None (CSRF required on Web) | `200` `{ loggedOut: true }` (+ cleared cookies) | `401`, `403` |
| `POST /api/v1/auth/logout-all` | Revoke all active sessions for user | Authenticated (Any) | `{ includeCurrent?: IsBoolean }` | `200` `{ revokedCount: number }` | `401` |
| `POST /api/v1/auth/switch-institution` | Switch active college context in session | Authenticated w/ Membership in target | `{ institutionId: IsUUID }` | `200` `{ activeInstitutionId, roles, accessToken? }` | `401`, `403` (`NO_ACTIVE_MEMBERSHIP`) |
| `POST /api/v1/auth/forgot-password` | Request password reset email | Public (Rate limit: 3/15m) | `{ email: IsEmail }` | `200` `{ message: "If account exists, reset email sent." }` | `400`, `429` |
| `POST /api/v1/auth/reset-password` | Reset password with hashed token | Public (Rate limit: 5/15m) | `{ token: MinLength(32), newPassword: StrongPassword }` | `200` `{ passwordReset: true }` | `400`, `422` (`TOKEN_INVALID_OR_EXPIRED`) |
| `POST /api/v1/auth/change-password` | Change password while logged in | Authenticated (Any) | `{ currentPassword: IsString, newPassword: StrongPassword }` | `200` `{ changed: true }` | `400`, `401` (`WRONG_CURRENT_PASSWORD`), `422` |
| `POST /api/v1/auth/verify-email` | Verify email address via token | Public | `{ token: MinLength(32) }` | `200` `{ emailVerified: true }` | `400`, `422` |
| `POST /api/v1/auth/resend-verification` | Resend email verification link | Public (Rate limit: 3/15m) | `{ email: IsEmail }` | `200` `{ sent: true }` | `400`, `429` |
| `POST /api/v1/auth/mfa/setup` | Generate TOTP secret & backup codes | Authenticated (Any) | `{}` | `200` `{ otpauthUri, maskedSecret, backupCodes: string[] }` | `401`, `409` (`MFA_ALREADY_ENABLED`) |
| `POST /api/v1/auth/mfa/verify-setup` | Enable MFA after verifying TOTP code | Authenticated (Any) | `{ code: Length(6,6) & IsNumberString }` | `200` `{ mfaEnabled: true }` | `400`, `422` (`INVALID_TOTP_CODE`) |
| `POST /api/v1/auth/mfa/challenge` | Complete login MFA or step-up challenge | Public w/ `mfaChallengeToken` OR Authenticated | `{ challengeToken?: IsString, code: IsString, isBackupCode?: IsBoolean }` | `200` Full session payload or `{ stepUpVerifiedUntil }` | `401`, `422`, `429` |
| `DELETE /api/v1/auth/mfa` | Disable MFA | Authenticated (Self + Password + TOTP) | `{ currentPassword: IsString, code: IsString }` | `200` `{ mfaEnabled: false }` | `401`, `403` (`MFA_REQUIRED_BY_POLICY`) |
| `GET /api/v1/auth/sessions` | List own active & recent sessions | Authenticated (Self) | Query: `activeOnly?: boolean` | `200` `[{ id, platform, ipAddress, userAgent, deviceName, lastUsedAt, expiresAt, isCurrent }]` | `401` |
| `DELETE /api/v1/auth/sessions/:sessionId` | Revoke a specific session remotely | Authenticated (Self: `session.userId === caller.id`) | Param: `sessionId: IsUUID` | `200` `{ revoked: true }` | `401`, `404` |

---

### Module 2: `UsersModule` (`/api/v1/users`, `/api/v1/devices`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/users/me` | Fetch own user identity, memberships & profile summary | Authenticated (Any) | None | `200` `{ id, email, phone, firstName, lastName, avatarUrl, mfaEnabled, memberships, platformRoles }` | `401` |
| `PATCH /api/v1/users/me` | Update own display name or avatar file ref | Authenticated (Self) | `{ firstName?: MaxLength(100), lastName?: MaxLength(100), avatarFileAssetId?: IsUUID }` | `200` Updated user summary | `400`, `401`, `422` |
| `GET /api/v1/devices` | List own registered devices | Authenticated (Self) | Query: `trustedOnly?: boolean` | `200` `UserDevice[]` | `401` |
| `POST /api/v1/devices/register` | Register/update device & Expo push token | Authenticated (Self) | `{ deviceIdentifier: MaxLength(128), platform: Enum, pushToken?: MaxLength(512), deviceName?: MaxLength(150), appVersion?: MaxLength(30) }` | `201` `UserDevice` | `400`, `401` |
| `PATCH /api/v1/devices/:deviceId` | Update push token or device name | Authenticated (Self: `device.userId === caller.id`) | `{ pushToken?: MaxLength(512), deviceName?: MaxLength(150), appVersion?: MaxLength(30) }` | `200` `UserDevice` | `400`, `404` |
| `DELETE /api/v1/devices/:deviceId` | Revoke lost/stolen device & revoke bound sessions | Authenticated (Self) | Param: `deviceId: IsUUID` | `200` `{ revoked: true }` | `404` |

---

### Module 3: `InstitutionsModule` (`/api/v1/institution`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/institution` | Get active institution summary | Auth + Active Membership (All roles) | None | `200` `{ id, code, name, domain, timezone, status }` | `401`, `403` |
| `PATCH /api/v1/institution` | Update institution name, domain, timezone | Auth + `PRINCIPAL` (`Inst`) | `{ name?: MaxLength(200), domain?: IsFQDN, timezone?: IsTimeZone }` | `200` Updated `Institution` | `400`, `403`, `409` |
| `GET /api/v1/institution/settings` | Read institutional operational policy settings | Auth + `PRINCIPAL` / `HOD` (`Inst`) | None | `200` Typed settings (`qrRotationSeconds`, `defaultAttendanceThresholdPct`, `allowParentSubmissionDownloads`, `requireMfaForRoles`, etc.) | `403` |
| `PATCH /api/v1/institution/settings` | Update operational policies (audited) | Auth + `PRINCIPAL` (`Inst`) | Typed `UpdateInstitutionSettingsDto` (validated bounds) | `200` Updated settings object | `400`, `403` |
| `GET /api/v1/institution/wifi-aps` | List authorized campus Wi-Fi BSSID HMAC records | Auth + `PRINCIPAL` / `HOD` (`Inst`) | Query: `departmentId?, buildingName?` | `200` `InstitutionWifiAp[]` (keyed HMAC digests + key version + labels, never raw BSSIDs) | `403` |
| `POST /api/v1/institution/wifi-aps` | Register campus Wi-Fi BSSID using keyed HMAC-SHA256 | Auth + `PRINCIPAL` (`Inst`) | `{ label: MaxLength(100), buildingName?: MaxLength(100), roomCode?: MaxLength(50), bssid: Matches(MAC_REGEX) }` (server normalizes & HMACs, discards raw BSSID) | `201` `InstitutionWifiAp` | `400`, `403`, `409` |
| `DELETE /api/v1/institution/wifi-aps/:id` | Remove campus Wi-Fi AP entry | Auth + `PRINCIPAL` (`Inst`) | Param: `id: IsUUID` | `200` `{ deleted: true }` | `403`, `404` |
| `GET /api/v1/institution/onboarding-status` | Check institution readiness checklist | Auth + `PRINCIPAL` (`Inst`) | None | `200` `{ hasDepartments, hasActiveYear, hasActiveTerm, hasGradingScheme, hasStaff, isReady }` | `403` |

---

### Module 4: `MembershipsModule` (`/api/v1/memberships`, `/api/v1/invitations`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/memberships` | List institution memberships | Auth + `PRINCIPAL` (`Inst`) or `HOD` (`Dept` members) | Query: `page, limit, search, status?, role?` | `200` Paginated `InstitutionMembership[]` w/ roles | `403` |
| `PATCH /api/v1/memberships/:membershipId/status` | Suspend, reactivate, or mark member `LEFT` | Auth + `PRINCIPAL` (`Inst`) | `{ status: Enum(ACTIVE\|SUSPENDED\|LEFT), reason: MinLength(5) }` | `200` Updated `InstitutionMembership` | `400`, `403`, `404`, `422` |
| `GET /api/v1/invitations` | List issued invitations | Auth + `PRINCIPAL` (`Inst`) or `HOD` (`Dept`) | Query: `page, limit, status?, intendedRole?, search?` | `200` Paginated `InstitutionInvitation[]` (never returns `tokenHash`) | `403` |
| `POST /api/v1/invitations` | Create invitation for Staff, HOD, Student, or Parent | Auth + `PRINCIPAL` (`Inst`) or `HOD` (`Dept` per policy) | `{ email?, phone?, intendedRole: Enum(STUDENT\|PARENT\|TEACHER\|HOD), departmentId?: IsUUID, studentProfileId?: IsUUID, relationshipType?: Enum }` (`email \|\| phone` required; `PARENT` requires `studentProfileId + relationshipType`) | `201` `{ id, status, expiresAt }` (Raw token sent via email/SMS, never returned in list) | `400`, `403`, `409`, `422` |
| `POST /api/v1/invitations/:id/resend` | Rotate token & resend pending invitation | Auth + `PRINCIPAL` / issuer | Param: `id: IsUUID` | `200` `{ resent: true, expiresAt }` | `403`, `404`, `422` |
| `DELETE /api/v1/invitations/:id` | Revoke pending invitation | Auth + `PRINCIPAL` / `HOD` (`Dept`) | Param: `id: IsUUID` | `200` `{ status: 'REVOKED' }` | `403`, `404`, `422` |
| `GET /api/v1/invitations/validate` | Preview invitation validity before acceptance | Public (Rate limited) | Query: `token: MinLength(32)` | `200` `{ valid: true, institutionName, intendedRole, maskedTargetEmail, requiresPasswordSetup }` | `400`, `422` |
| `POST /api/v1/invitations/accept` | Accept invitation & activate account/membership | Public (or Authenticated user joining college) | `{ token: MinLength(32), firstName?: MaxLength(100), lastName?: MaxLength(100), password?: StrongPassword, phone?: IsPhoneNumber }` | `200` `{ membershipId, institutionId, roles }` | `400`, `409`, `422` |

---

### Module 5: `RolesPermissionsModule` (`/api/v1/roles-permissions`, `/api/v1/memberships/:id/roles`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/roles-permissions/me` | Resolve caller's active roles, effective permissions & scope IDs | Authenticated (Active membership) | None | `200` `{ roles, permissions: string[], headedDepartmentIds, studentProfileId?, staffProfileId? }` | `401`, `403` |
| `GET /api/v1/roles-permissions/catalog` | List canonical permissions per role & policy toggles | Auth + `PRINCIPAL` (`Inst`) | None | `200` `{ roleMatrix, institutionPolicyOverrides }` | `403` |
| `GET /api/v1/memberships/:membershipId/roles` | List role assignment history for a membership | Auth + `PRINCIPAL` (`Inst`) | Param: `membershipId: IsUUID` | `200` `MembershipRole[]` | `403`, `404` |
| `POST /api/v1/memberships/:membershipId/roles` | Grant additional role (e.g. `HOD`, `TEACHER`, `PARENT`) | Auth + `PRINCIPAL` (`Inst`) | `{ role: Enum(InstitutionRole), reason?: MaxLength(300) }` | `201` `MembershipRole` | `400`, `403`, `409`, `422` (`STAFF_PROFILE_REQUIRED`) |
| `DELETE /api/v1/memberships/:membershipId/roles/:roleId` | Revoke role from membership (preserves history) | Auth + `PRINCIPAL` (`Inst`) | `{ reason: MinLength(5) }` | `200` `{ revokedAt }` | `403`, `404`, `422` (`CANNOT_REVOKE_LAST_PRINCIPAL`) |

---

### Module 6: `DepartmentsModule` (`/api/v1/departments`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/departments` | List institution departments | Auth + Active Membership (All roles) | Query: `page, limit, search, isActive?` | `200` Paginated `Department[]` w/ `hodStaff` summary | `401`, `403` |
| `GET /api/v1/departments/:id` | Get single department details | Auth + Active Membership | Param: `id: IsUUID` | `200` `Department` | `404` |
| `POST /api/v1/departments` | Create department | Auth + `PRINCIPAL` (`Inst`) | `{ code: Matches(/^[A-Z0-9_-]{2,30}$/), name: MaxLength(150), hodStaffId?: IsUUID }` | `201` `Department` | `400`, `403`, `409` |
| `PATCH /api/v1/departments/:id` | Update department metadata/active status | Auth + `PRINCIPAL` (`Inst`) | `{ code?, name?, isActive? }` | `200` `Department` | `400`, `403`, `404`, `409` |
| `PUT /api/v1/departments/:id/hod` | Assign or change department HOD (syncs `HOD` role) | Auth + `PRINCIPAL` (`Inst`) | `{ hodStaffId: IsUUID \| null, reason?: MaxLength(300) }` | `200` `Department` | `400`, `403`, `404`, `422` |
| `DELETE /api/v1/departments/:id` | Soft-delete department (fails if classes/students linked) | Auth + `PRINCIPAL` (`Inst`) | Param: `id: IsUUID` | `200` `{ deletedAt }` | `403`, `404`, `409` |

---

### Module 7: `AcademicYearsModule` (`/api/v1/academic-years`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/academic-years` | List academic years | Auth + Active Membership | Query: `page, limit, status?` | `200` Paginated `AcademicYear[]` | `401`, `403` |
| `GET /api/v1/academic-years/current` | Get current active academic year | Auth + Active Membership | None | `200` `AcademicYear` | `404` |
| `POST /api/v1/academic-years` | Create academic year | Auth + `PRINCIPAL` (`Inst`) | `{ name: MaxLength(50), startDate: IsDateString, endDate: IsDateString }` (`endDate > startDate`) | `201` `AcademicYear` | `400`, `403`, `409`, `422` |
| `PATCH /api/v1/academic-years/:id` | Update academic year dates/name | Auth + `PRINCIPAL` (`Inst`) | `{ name?, startDate?, endDate? }` | `200` `AcademicYear` | `400`, `403`, `404`, `422` |
| `POST /api/v1/academic-years/:id/activate` | Set academic year as `ACTIVE` & `isCurrent = true` | Auth + `PRINCIPAL` (`Inst`) | None | `200` `AcademicYear` | `403`, `404`, `422` |
| `POST /api/v1/academic-years/:id/close` | Close/archive academic year (requires closed terms) | Auth + `PRINCIPAL` (`Inst`) | `{ archive?: boolean }` | `200` `AcademicYear` | `403`, `404`, `409` |

---

### Module 8: `AcademicTermsModule` (`/api/v1/academic-terms`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/academic-terms` | List academic terms | Auth + Active Membership | Query: `page, limit, academicYearId?, status?, termType?` | `200` Paginated `AcademicTerm[]` | `401`, `403` |
| `GET /api/v1/academic-terms/current` | Get current active term | Auth + Active Membership | None | `200` `AcademicTerm` | `404` |
| `POST /api/v1/academic-terms` | Create term inside an academic year | Auth + `PRINCIPAL` (`Inst`) | `{ academicYearId: IsUUID, name: MaxLength(100), termType: Enum, termNumber: Int(1..4), startDate, endDate }` | `201` `AcademicTerm` | `400`, `403`, `409`, `422` |
| `PATCH /api/v1/academic-terms/:id` | Update term details | Auth + `PRINCIPAL` (`Inst`) | `{ name?, startDate?, endDate? }` | `200` `AcademicTerm` | `400`, `403`, `404`, `422` |
| `POST /api/v1/academic-terms/:id/activate` | Set term `ACTIVE` & `isCurrent = true` | Auth + `PRINCIPAL` (`Inst`) | None | `200` `AcademicTerm` | `403`, `404`, `422` |
| `POST /api/v1/academic-terms/:id/close` | Close term (checks open lectures/batches) | Auth + `PRINCIPAL` (`Inst`) | `{ forceCloseOpenSessions?: boolean }` | `200` `AcademicTerm` | `403`, `404`, `409` |

---

### Module 9: `ClassesModule` (`/api/v1/classes`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/classes` | List academic classes | Auth + Active Membership | Query: `page, limit, departmentId?, yearLevel?, isActive?, search?` | `200` Paginated `AcademicClass[]` | `401`, `403` |
| `GET /api/v1/classes/:id` | Get single class | Auth + Active Membership | Param: `id: IsUUID` | `200` `AcademicClass` | `404` |
| `POST /api/v1/classes` | Create class in department | Auth + `PRINCIPAL` (`Inst`) or `HOD` (`Dept`) | `{ departmentId: IsUUID, code: MaxLength(30), name: MaxLength(120), yearLevel: Int(1..10) }` | `201` `AcademicClass` | `400`, `403`, `409` |
| `PATCH /api/v1/classes/:id` | Update class | Auth + `PRINCIPAL` (`Inst`) or `HOD` (`Dept`) | `{ code?, name?, yearLevel?, isActive? }` | `200` `AcademicClass` | `400`, `403`, `404`, `409` |
| `DELETE /api/v1/classes/:id` | Soft-delete unused class | Auth + `PRINCIPAL` (`Inst`) or `HOD` (`Dept`) | Param: `id: IsUUID` | `200` `{ deletedAt }` | `403`, `404`, `409` |

---

### Module 10: `DivisionsModule` (`/api/v1/divisions`, `/api/v1/division-batches`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/divisions` | List divisions | Auth + Active Membership | Query: `page, limit, academicYearId?, classId?, departmentId?, isActive?` | `200` Paginated `Division[]` w/ batch count & classTeacher | `401`, `403` |
| `GET /api/v1/divisions/:id` | Get division & batches | Auth + Active Membership | Param: `id: IsUUID` | `200` `Division` + `DivisionBatch[]` | `404` |
| `POST /api/v1/divisions` | Create division for academic year & class | Auth + `PRINCIPAL` (`Inst`) or `HOD` (`Dept`) | `{ academicYearId: IsUUID, classId: IsUUID, name: MaxLength(30), maxCapacity?: Min(1), classTeacherStaffId?: IsUUID }` | `201` `Division` | `400`, `403`, `409` |
| `PATCH /api/v1/divisions/:id` | Update division details | Auth + `PRINCIPAL` or `HOD` (`Dept`) | `{ name?, maxCapacity?, isActive? }` | `200` `Division` | `400`, `403`, `404` |
| `PUT /api/v1/divisions/:id/class-teacher` | Assign/unassign class teacher mentor | Auth + `PRINCIPAL` or `HOD` (`Dept`) | `{ classTeacherStaffId: IsUUID \| null }` | `200` `Division` | `403`, `404` |
| `GET /api/v1/divisions/:id/batches` | List practical batches inside division | Auth + Active Membership | Param: `id: IsUUID` | `200` `DivisionBatch[]` | `404` |
| `POST /api/v1/divisions/:id/batches` | Create lab batch (`A1`, `A2`, etc.) | Auth + `PRINCIPAL` or `HOD` (`Dept`) | `{ code: MaxLength(20), name: MaxLength(60), maxCapacity?: Min(1) }` | `201` `DivisionBatch` | `400`, `403`, `409` |
| `PATCH /api/v1/division-batches/:batchId` | Update lab batch | Auth + `PRINCIPAL` or `HOD` (`Dept`) | `{ code?, name?, maxCapacity?, isActive? }` | `200` `DivisionBatch` | `400`, `403`, `404` |
| `DELETE /api/v1/division-batches/:batchId` | Deactivate/delete unused batch | Auth + `PRINCIPAL` or `HOD` (`Dept`) | Param: `batchId: IsUUID` | `200` `{ deleted: true }` | `403`, `404`, `409` |

---

### Module 11: `SubjectsModule` (`/api/v1/subjects`, `/api/v1/subject-offerings`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/subjects` | List subject catalog | Auth + Active Membership | Query: `page, limit, departmentId?, subjectType?, isElectiveCatalog?, search?` | `200` Paginated `Subject[]` | `401`, `403` |
| `POST /api/v1/subjects` | Create subject catalog entry | Auth + `PRINCIPAL` or `HOD` (`Dept`) | `{ departmentId, defaultCurriculumSemesterId?, code, name, shortName?, subjectType, isElectiveCatalog?, credits, defaultMaxMarks, defaultPassingMarks }` | `201` `Subject` | `400`, `403`, `409`, `422` |
| `PATCH /api/v1/subjects/:id` | Update subject catalog | Auth + `PRINCIPAL` or `HOD` (`Dept`) | Partial update fields | `200` `Subject` | `400`, `403`, `404` |
| `DELETE /api/v1/subjects/:id` | Soft-delete unused subject | Auth + `PRINCIPAL` or `HOD` (`Dept`) | Param: `id: IsUUID` | `200` `{ deletedAt }` | `403`, `404`, `409` |
| `GET /api/v1/subject-offerings` | List term offerings (scoped to caller role!) | Auth (Student sees enrolled; Teacher sees assigned; HOD sees dept; Principal all) | Query: `page, limit, academicTermId?, divisionId?, subjectId?, offeringScope?, teacherStaffId?` | `200` Paginated `SubjectOffering[]` w/ teachers | `403` |
| `GET /api/v1/subject-offerings/:id` | Get offering detail & assessment components | Auth + Offering Scope | Param: `id: IsUUID` | `200` `SubjectOffering` | `403`, `404` |
| `POST /api/v1/subject-offerings` | Create term offering (`DIVISION` / `DIVISION_BATCH` / `ELECTIVE`) | Auth + `PRINCIPAL` or `HOD` (`Dept`) | `{ academicYearId, academicTermId, curriculumSemesterId, academicClassId?, divisionId?, divisionBatchId?, subjectId, gradingSchemeId?, offeringScope, maxMarks, passingMarks }` | `201` `SubjectOffering` | `400`, `403`, `409`, `422` |
| `PATCH /api/v1/subject-offerings/:id` | Update offering marks/scheme/status | Auth + `PRINCIPAL` or `HOD` (`Dept`) | `{ gradingSchemeId?, maxMarks?, passingMarks?, isActive? }` | `200` `SubjectOffering` | `400`, `403`, `404`, `422` |
| `GET /api/v1/subject-offerings/:id/teachers` | List assigned teachers for offering | Auth + Offering Scope | Param: `id: IsUUID` | `200` `SubjectTeacher[]` | `403`, `404` |
| `POST /api/v1/subject-offerings/:id/teachers` | Assign primary or co-teacher to offering | Auth + `PRINCIPAL` or `HOD` (`Dept`) | `{ staffProfileId: IsUUID, isPrimary?: IsBoolean }` | `201` `SubjectTeacher` | `400`, `403`, `409` |
| `DELETE /api/v1/subject-offerings/:id/teachers/:teacherId` | Unassign teacher (`unassignedAt = now()`) | Auth + `PRINCIPAL` or `HOD` (`Dept`) | Params: `id`, `teacherId` | `200` `{ unassignedAt }` | `403`, `404` |

---

### Module 12: `EnrollmentsModule` (`/api/v1/enrollments`, `/api/v1/subject-enrollments`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/enrollments` | List term student enrollments | Auth (`PRINCIPAL` all, `HOD` dept, `TEACHER` assigned div, `STUDENT` self, `PARENT` linked) | Query: `page, limit, academicTermId?, divisionId?, divisionBatchId?, studentProfileId?, status?, search?` | `200` Paginated `StudentEnrollment[]` | `403` |
| `GET /api/v1/enrollments/:id` | Get enrollment details | Auth + Scoped access | Param: `id: IsUUID` | `200` `StudentEnrollment` | `403`, `404` |
| `POST /api/v1/enrollments` | Enroll student into term/division/batch/roll | Auth + `PRINCIPAL` or `HOD` (`Dept`) | `{ academicYearId, academicTermId, curriculumSemesterId, studentProfileId, divisionId, divisionBatchId?, rollNumber }` | `201` `StudentEnrollment` | `400`, `403`, `409` (`CAPACITY_EXCEEDED` / `DUPLICATE_ROLL`), `422` |
| `PATCH /api/v1/enrollments/:id` | Update batch or roll number | Auth + `PRINCIPAL` or `HOD` (`Dept`) | `{ divisionBatchId?, rollNumber? }` | `200` `StudentEnrollment` | `400`, `403`, `404`, `409` |
| `POST /api/v1/enrollments/promote` | Batch promote/detain students to next term/semester | Auth + `PRINCIPAL` or `HOD` (`Dept`) | `{ sourceTermId, targetTermId, targetCurriculumSemesterId, targetDivisionId, items: [{ studentProfileId, outcome: PROMOTED\|DETAINED, newRollNumber, divisionBatchId? }] }` | `200` `{ processedCount, enrollments }` | `400`, `403`, `409`, `422` |
| `POST /api/v1/enrollments/:id/transfer` | Transfer student division/batch mid-term (logs history) | Auth + `PRINCIPAL` or `HOD` (`Dept`) | `{ targetDivisionId, targetBatchId?, newRollNumber, reason: MinLength(5), migrateElectives?: boolean }` | `200` Updated `StudentEnrollment` + movement log | `400`, `403`, `404`, `409` |
| `GET /api/v1/subject-enrollments` | List elective student enrollments | Auth + Scoped access | Query: `page, limit, academicTermId?, subjectOfferingId?, studentProfileId?` | `200` Paginated `SubjectEnrollment[]` | `403` |
| `POST /api/v1/subject-enrollments` | Enroll student in `ELECTIVE` offering | Auth + `PRINCIPAL` or `HOD` (`Dept`) | `{ academicTermId, subjectOfferingId, studentProfileId, studentEnrollmentId }` | `201` `SubjectEnrollment` | `400`, `403`, `409`, `422` |
| `DELETE /api/v1/subject-enrollments/:id` | Drop student from elective (`status = DROPPED`) | Auth + `PRINCIPAL` or `HOD` (`Dept`) | Param: `id: IsUUID` | `200` `{ status: 'DROPPED', droppedAt }` | `403`, `404` |

---

### Module 13: `StudentsModule` (`/api/v1/students`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/students` | List students (strictly scoped!) | Auth (`PRINCIPAL` all, `HOD` dept, `TEACHER` assigned offerings only) | Query: `page, limit, departmentId?, academicStatus?, divisionId?, admissionYear?, search?` | `200` Paginated `StudentProfile[]` | `403` |
| `GET /api/v1/students/:id` | Get student profile & current enrollment | Auth (`PRINCIPAL`, `HOD` dept, `TEACHER` assigned, `STUDENT` self, `PARENT` verified link) | Param: `id: IsUUID` | `200` `StudentProfile` + current `StudentEnrollment` | `403`, `404` |
| `POST /api/v1/students` | Create student user + membership + profile (+ optional enrollment) | Auth + `PRINCIPAL` (`Inst`) or `HOD` (`Dept` policy) | `{ email, phone?, firstName, lastName, homeDepartmentId, admissionNumber, universityPrn?, admissionYear, dateOfBirth?, gender?, initialEnrollment? }` | `201` `StudentProfile` | `400`, `403`, `409` |
| `PATCH /api/v1/students/:id` | Update student profile fields | Auth + `PRINCIPAL` or `HOD` (`Dept`) | `{ homeDepartmentId?, universityPrn?, dateOfBirth?, gender? }` | `200` `StudentProfile` | `400`, `403`, `404`, `409` |
| `PATCH /api/v1/students/:id/status` | Update academic status (e.g. `DETAINED`, `GRADUATED`) | Auth + `PRINCIPAL` (`Inst`) | `{ academicStatus: Enum, graduatedAt?, reason: MinLength(5) }` | `200` `StudentProfile` | `400`, `403`, `404` |
| `POST /api/v1/students/import/validate` | Dry-run validate student CSV upload | Auth + `PRINCIPAL` or `HOD` (`Dept`) | Multipart CSV (`<= 10MB`) + `{ academicTermId?, sendInvitations?: boolean }` | `200` `{ jobId, totalRows, validRows, errorRows, previewErrors[] }` | `400`, `403`, `422` |
| `POST /api/v1/students/import/commit` | Commit validated student CSV via BullMQ | Auth + `PRINCIPAL` or `HOD` (`Dept`) | `{ validationJobId: IsUUID, sendWelcomeEmails?: boolean }` | `202` `{ asyncJobId, status: 'QUEUED' }` | `400`, `403`, `404`, `409` |
| `GET /api/v1/students/import/:jobId` | Poll bulk import progress & error CSV download link | Auth + Job owner or `PRINCIPAL` | Param: `jobId: IsUUID` | `200` `{ status, totalRows, successCount, errorCount, errorReportFileId? }` | `403`, `404` |

---

### Module 14: `StaffModule` (`/api/v1/staff`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/staff` | List staff profiles | Auth (`PRINCIPAL`, `HOD`, `TEACHER` directory summary) | Query: `page, limit, departmentId?, employmentStatus?, role?, search?` | `200` Paginated `StaffProfile[]` | `403` |
| `GET /api/v1/staff/:id` | Get staff profile & active roles | Auth (`PRINCIPAL`, `HOD` dept, `TEACHER` self) | Param: `id: IsUUID` | `200` `StaffProfile` | `403`, `404` |
| `POST /api/v1/staff` | Create staff profile + membership + role | Auth + `PRINCIPAL` (`Inst`) | `{ email, phone?, firstName, lastName, departmentId?, employeeCode, designation, qualification?, joiningDate?, initialRole: TEACHER\|HOD\|PRINCIPAL }` | `201` `StaffProfile` | `400`, `403`, `409` |
| `PATCH /api/v1/staff/:id` | Update staff details | Auth + `PRINCIPAL` (`Inst`) | `{ departmentId?, designation?, qualification?, joiningDate? }` | `200` `StaffProfile` | `400`, `403`, `404` |
| `PATCH /api/v1/staff/:id/status` | Change employment status (`ON_LEAVE`, `RESIGNED`, etc.) | Auth + `PRINCIPAL` (`Inst`) | `{ employmentStatus: Enum, reason: MinLength(5) }` | `200` `StaffProfile` (warns/blocks if active HOD) | `403`, `404`, `409` |
| `POST /api/v1/staff/import` | Bulk CSV staff import (via BullMQ) | Auth + `PRINCIPAL` (`Inst`) | Multipart CSV (`<= 5MB`) + `{ dryRun?: boolean }` | `200`/`202` Validation or `{ asyncJobId }` | `400`, `403`, `422` |

---

### Module 15: `ParentsModule` (`/api/v1/parents`, `/api/v1/parent-links`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/parents/children` | List verified linked children for logged-in parent | Auth + `PARENT` (`Linked` & `VERIFIED` only) | None | `200` `[{ linkId, studentProfile, enrollment, permissions: { canViewAttendance, canViewResults, canViewAssignments, canDownloadSubmissionFiles } }]` | `403` |
| `GET /api/v1/parent-links` | List parent-student links | Auth (`PRINCIPAL` all, `HOD` dept, `STUDENT` own links only) | Query: `page, limit, studentProfileId?, verificationStatus?, search?` | `200` Paginated `ParentStudentLink[]` | `403` |
| `POST /api/v1/parent-links` | Admin-import verified parent link directly | Auth + `PRINCIPAL` (`Inst`) | `{ parentMembershipId: IsUUID, studentProfileId: IsUUID, relationshipType: Enum, isPrimaryContact?, canViewAttendance?, canViewResults?, canViewAssignments? }` | `201` `ParentStudentLink` | `400`, `403`, `409`, `422` (`SELF_LINK_FORBIDDEN`) |
| `PATCH /api/v1/parent-links/:id/permissions` | Update parent visibility flags | Auth + `PRINCIPAL` (`Inst`) | `{ canViewAttendance?, canViewResults?, canViewAssignments?, canDownloadSubmissionFiles? }` | `200` `ParentStudentLink` | `403`, `404` |
| `POST /api/v1/parent-links/:id/verify` | Staff-verify pending link | Auth + `PRINCIPAL` or `HOD` (`Dept` policy) | `{ remarks?: MaxLength(300) }` | `200` `ParentStudentLink` | `403`, `404`, `422` |
| `POST /api/v1/parent-links/:id/revoke` | Revoke parent access to student | Auth + `PRINCIPAL` or `HOD` (`Dept` policy) | `{ reason: MinLength(5) }` | `200` `{ verificationStatus: 'REVOKED', revokedAt }` | `403`, `404` |

---

### Module 16: `TimetableModule` (`/api/v1/timetable`, `/api/v1/calendar-events`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/timetable` | View division, teacher, or room timetable | Auth + Scoped access | Query: `academicTermId, divisionId?, divisionBatchId?, staffProfileId?, roomCode?` | `200` `TimetableSlot[]` + exceptions in date range | `400`, `403` |
| `GET /api/v1/timetable/my-schedule` | Personal weekly schedule for caller (Student/Teacher/Parent) | Auth (`STUDENT`, `TEACHER`, `PARENT` w/ `studentId`) | Query: `academicTermId?, weekStartDate?, studentProfileId?` | `200` Weekly resolved schedule w/ exceptions | `403` |
| `POST /api/v1/timetable/slots` | Create weekly timetable slot (conflict-checked!) | Auth + `PRINCIPAL` or `HOD` (`Dept`) | `{ academicTermId, subjectOfferingId, staffProfileId, dayOfWeek: Int(1..7), startTime: HH:mm, endTime: HH:mm, roomCode: MaxLength(50), sessionType: Enum, effectiveFrom, effectiveTo }` | `201` `TimetableSlot` | `400`, `403`, `409` (`TEACHER_CONFLICT` \| `ROOM_CONFLICT` \| `DIVISION_CONFLICT`) |
| `PATCH /api/v1/timetable/slots/:id` | Modify slot time/room/teacher (conflict-checked) | Auth + `PRINCIPAL` or `HOD` (`Dept`) | Partial slot fields | `200` `TimetableSlot` | `400`, `403`, `404`, `409` |
| `DELETE /api/v1/timetable/slots/:id` | Deactivate/delete slot | Auth + `PRINCIPAL` or `HOD` (`Dept`) | Param: `id: IsUUID` | `200` `{ isActive: false }` | `403`, `404` |
| `POST /api/v1/timetable/exceptions` | Record holiday/cancel/substitute override for a date | Auth + `PRINCIPAL` or `HOD` (`Dept`) | `{ timetableSlotId, exceptionDate, exceptionType: CANCELLED\|SUBSTITUTED\|RESCHEDULED, substituteStaffId?, newRoomCode?, newStartTime?, newEndTime?, reason }` | `201` `TimetableException` | `400`, `403`, `409` |
| `POST /api/v1/timetable/generate-sessions` | Materialize `LectureSession`s for date window | Auth + `PRINCIPAL` or `HOD` (`Dept`) | `{ academicTermId, fromDate, toDate, divisionId? }` | `200` `{ createdCount, skippedHolidayCount }` | `400`, `403`, `422` |
| `GET /api/v1/calendar-events` | List academic holidays & special working days | Auth + Active Membership | Query: `academicYearId?, fromDate?, toDate?, eventType?` | `200` `AcademicCalendarEvent[]` | `403` |
| `POST /api/v1/calendar-events` | Create holiday / exam day / working override | Auth + `PRINCIPAL` (`Inst`) | `{ academicYearId, academicTermId?, departmentId?, title, eventDate, eventType: HOLIDAY\|EXAM_DAY\|EVENT\|WORKING_OVERRIDE, blocksRegularLectures: boolean }` | `201` `AcademicCalendarEvent` | `400`, `403`, `409` |
| `DELETE /api/v1/calendar-events/:id` | Delete calendar event | Auth + `PRINCIPAL` (`Inst`) | Param: `id: IsUUID` | `200` `{ deleted: true }` | `403`, `404` |

---

### Module 17: `AttendanceModule` (`/api/v1/attendance`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/attendance/sessions` | List lecture sessions | Auth (Scoped: Teacher own, Student enrolled, HOD dept, Principal all) | Query: `page, limit, subjectOfferingId?, status?, fromDate?, toDate?, staffProfileId?` | `200` Paginated `LectureSession[]` | `403` |
| `POST /api/v1/attendance/sessions` | Schedule/create ad-hoc or extra lecture session | Auth + `TEACHER` (`Assigned`) or `HOD` (`Dept`) | `{ subjectOfferingId, sessionDate, scheduledStartAt, scheduledEndAt, topic?, roomNumber?, sessionType, qrEnabled?, qrRotationSeconds?, requireGeofence?, geofenceLat?, geofenceLng?, geofenceRadiusM?, requireWifiSignal? }` | `201` `LectureSession` | `400`, `403`, `422` |
| `GET /api/v1/attendance/sessions/:id` | Get session + roster & marked statuses | Auth + Session Scope (`TEACHER`/`HOD`/`PRINCIPAL`, or `STUDENT` summary only) | Param: `id: IsUUID` | `200` `LectureSession` + attendance counts / roster | `403`, `404` |
| `POST /api/v1/attendance/sessions/:id/start` | Transition `SCHEDULED` -> `ACTIVE` & emit initial QR token | Auth + `TEACHER` (`Assigned`) or `HOD` (`Dept`) | `{ qrRotationSeconds?: Int(5..120), qrWindowMinutes?: Int(1..180) }` | `200` `{ session, qrToken?, sequenceNo, expiresAt }` | `403`, `404`, `409` (`INVALID_STATE_TRANSITION`) |
| `GET /api/v1/attendance/sessions/:id/qr/current` | Fetch active rotating QR challenge | Auth + `TEACHER` (`Assigned`) | Param: `id: IsUUID` | `200` `{ qrToken, sequenceNo, issuedAt, expiresAt }` | `403`, `404`, `422` (`SESSION_NOT_ACTIVE`) |
| `POST /api/v1/attendance/sessions/:id/qr/rotate` | Manually force-rotate QR token | Auth + `TEACHER` (`Assigned`) | Param: `id: IsUUID` | `200` `{ qrToken, sequenceNo, expiresAt }` | `403`, `404`, `422` |
| `POST /api/v1/attendance/scan` | Student scans QR on Web or Android | Auth + `STUDENT` (Rate limit: 10/min/user; Idempotency-Key) | `{ qrPayload: IsString, deviceIdentifier?: MaxLength(128), platform: WEB\|ANDROID\|IOS, clientScanAt?: IsDateString, scanLat?: Number, scanLng?: Number, wifiBssid?: Matches(MAC_REGEX) }` (server computes keyed HMAC, never logs/stores raw BSSID) | `201` `{ recordId, status: 'PRESENT', markedAt, riskWarnings[] }` | `400`, `403` (`NOT_ENROLLED`), `409` (`ALREADY_MARKED` \| `DEVICE_CONFLICT`), `422` (`QR_EXPIRED` \| `SESSION_LOCKED`), `429` |
| `POST /api/v1/attendance/sessions/:id/manual` | Pre-lock manual mark/override by teacher | Auth + `TEACHER` (`Assigned`) while `ACTIVE` | `{ entries: [{ studentProfileId: IsUUID, status: PRESENT\|ABSENT\|LATE\|EXCUSED, reason?: MaxLength(500) }] }` | `200` `{ updatedCount }` | `400`, `403`, `409` (`SESSION_LOCKED`) |
| `POST /api/v1/attendance/sessions/:id/device-exceptions` | Approve audited shared/replacement phone exception | Auth + `TEACHER` (pre-lock), `HOD` (`Dept`), `PRINCIPAL` | `{ studentProfileId: IsUUID, deviceId: IsUUID, status: PRESENT\|LATE, reason: MinLength(5) }` | `201` `AttendanceRecord` (`isDeviceException = true`) | `400`, `403`, `409` |
| `POST /api/v1/attendance/sessions/:id/lock` | Lock session & auto-mark unmarked students `ABSENT` | Auth + `TEACHER` (`Assigned`) or `HOD` (`Dept`) | `{ finalizeAbsent?: boolean }` (default `true`) | `200` `{ status: 'LOCKED', presentCount, absentCount }` | `403`, `404`, `409` |
| `POST /api/v1/attendance/sessions/:id/cancel` | Cancel lecture before lock | Auth + `TEACHER` (`Assigned`) or `HOD` (`Dept`) | `{ reason: MinLength(5) }` | `200` `{ status: 'CANCELLED' }` | `403`, `409` |
| `GET /api/v1/attendance/corrections` | List post-lock correction requests | Auth (`TEACHER` own requests, `HOD` dept queue, `PRINCIPAL` all/escalated) | Query: `page, limit, status?, lectureSessionId?, escalatedOnly?` | `200` Paginated `AttendanceCorrectionRequest[]` | `403` |
| `POST /api/v1/attendance/corrections` | Submit post-lock attendance correction request | Auth + `TEACHER` (`Assigned` to locked session) | `{ attendanceRecordId: IsUUID, requestedStatus: Enum, correctionCategory: Enum, reason: MinLength(5), supportingFileAssetId?: IsUUID }` | `201` `AttendanceCorrectionRequest` | `400`, `403`, `409`, `422` |
| `POST /api/v1/attendance/corrections/:id/review` | Approve or reject correction (HOD non-requester / Principal escalation) | Auth + `HOD` (`Dept`, `!= requester`) or `PRINCIPAL` | `{ decision: APPROVED\|REJECTED, reviewRemarks?: MaxLength(500) }` | `200` Updated `AttendanceCorrectionRequest` + `AttendanceRecord` | `400`, `403` (`SELF_APPROVAL_FORBIDDEN`), `404`, `409` |
| `GET /api/v1/attendance/students/:studentId/summary` | Subject-wise & overall attendance summary for student | Auth (`STUDENT` self, `PARENT` linked w/ `canViewAttendance`, `TEACHER` assigned, `HOD` dept, `PRINCIPAL`) | Query: `academicTermId?` | `200` `{ overallPercentage, subjects: [{ subjectOfferingId, attended, conducted, percentage, isBelowThreshold }] }` | `403`, `404` |
| `GET /api/v1/attendance/offerings/:offeringId/register` | Full attendance register matrix for offering | Auth + `TEACHER` (`Assigned`), `HOD` (`Dept`), `PRINCIPAL` | Query: `fromDate?, toDate?` | `200` `{ sessions[], students[] }` | `403`, `404` |

---

### Module 18: `AssignmentsModule` (`/api/v1/assignments`, `/api/v1/submissions`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/assignments` | List assignments scoped to caller | Auth (Enrolled Student, Linked Parent `canViewAssignments`, Assigned Teacher, HOD Dept, Principal) | Query: `page, limit, subjectOfferingId?, status?, assignmentType?, dueBefore?, search?` | `200` Paginated `Assignment[]` | `403` |
| `GET /api/v1/assignments/:id` | Get assignment detail & prompt `FileAsset` metadata | Auth + Assignment Scope | Param: `id: IsUUID` | `200` `Assignment` + attachments | `403`, `404` |
| `POST /api/v1/assignments` | Create draft assignment | Auth + `TEACHER` (`Assigned` offering) | `{ subjectOfferingId, title, description?, instructions?, assignmentType, maxMarks, passingMarks?, dueAt, allowLateSubmission, lateCutoffAt?, submissionMode, attachmentFileIds?: UUID[] }` | `201` `Assignment` | `400`, `403`, `422` |
| `PATCH /api/v1/assignments/:id` | Update assignment details/deadlines | Auth + `TEACHER` (`Assigned`) | Partial fields | `200` `Assignment` | `400`, `403`, `404`, `422` |
| `POST /api/v1/assignments/:id/publish` | Publish assignment & notify enrolled students | Auth + `TEACHER` (`Assigned`) | None | `200` `{ status: 'PUBLISHED', publishedAt }` | `403`, `404`, `409` |
| `POST /api/v1/assignments/:id/close` | Close assignment against further submissions | Auth + `TEACHER` (`Assigned`) | None | `200` `{ status: 'CLOSED' }` | `403`, `404` |
| `DELETE /api/v1/assignments/:id` | Soft-delete draft/unused assignment | Auth + `TEACHER` (`Assigned`) or `HOD` (`Dept`) | Param: `id: IsUUID` | `200` `{ deletedAt }` | `403`, `404`, `409` |
| `GET /api/v1/assignments/:id/submissions` | List student submissions for assignment | Auth + `TEACHER` (`Assigned`), `HOD` (`Dept`), `PRINCIPAL` | Query: `page, limit, status?, isLate?, search?` | `200` Paginated `AssignmentSubmission[]` | `403`, `404` |
| `GET /api/v1/assignments/:id/my-submission` | Get own (or linked child's) submission status & feedback | Auth + `STUDENT` (enrolled) or `PARENT` (`canViewAssignments` + `?studentProfileId`) | Query: `studentProfileId?` (for Parent) | `200` `AssignmentSubmission` + versions (files omitted/blocked for Parent unless policy permits) | `403`, `404` |
| `POST /api/v1/assignments/:id/submit` | Submit or resubmit assignment (creates new `AssignmentSubmissionVersion`) | Auth + `STUDENT` (enrolled) | `{ submissionText?, submissionUrl?, fileAssetIds?: UUID[], saveAsDraft?: boolean }` | `201` `AssignmentSubmission` + latest `AssignmentSubmissionVersion` | `400`, `403`, `422` (`DEADLINE_PASSED` \| `MODE_MISMATCH`) |
| `GET /api/v1/submissions/:submissionId/versions` | View full submission version history | Auth (`STUDENT` own, `TEACHER` assigned, `HOD` dept, `PRINCIPAL`; `PARENT` metadata only) | Param: `submissionId: IsUUID` | `200` `AssignmentSubmissionVersion[]` | `403`, `404` |
| `POST /api/v1/submissions/:submissionId/grade` | Grade submission or return for revision | Auth + `TEACHER` (`Assigned`) | `{ action: GRADED\|RETURNED_FOR_REVISION, marksObtained?: Min(0), feedback?: MaxLength(2000) }` | `200` Updated `AssignmentSubmission` | `400`, `403`, `404`, `422` (`MARKS_EXCEED_MAX`) |

---

### Module 19: `ResourcesModule` (`/api/v1/resources`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/resources` | List course resources scoped to offerings | Auth (Enrolled Student, Linked Parent, Assigned Teacher, HOD, Principal) | Query: `page, limit, subjectOfferingId?, resourceType?, isPublished?, search?` | `200` Paginated `CourseResource[]` | `403` |
| `GET /api/v1/resources/:id` | Get resource detail & attachment metadata | Auth + Offering Scope | Param: `id: IsUUID` | `200` `CourseResource` + `FileAsset[]` | `403`, `404` |
| `POST /api/v1/resources` | Create course resource | Auth + `TEACHER` (`Assigned`) | `{ subjectOfferingId, title, description?, resourceType, externalUrl?, isPublished?, attachmentFileIds?: UUID[] }` | `201` `CourseResource` | `400`, `403`, `422` |
| `PATCH /api/v1/resources/:id` | Update resource metadata/publish flag | Auth + `TEACHER` (`Assigned`) | Partial fields | `200` `CourseResource` | `400`, `403`, `404` |
| `POST /api/v1/resources/:id/archive` | Archive resource | Auth + `TEACHER` (`Assigned`) or `HOD` (`Dept`) | Param: `id: IsUUID` | `200` `{ archivedAt }` | `403`, `404` |
| `DELETE /api/v1/resources/:id` | Soft-delete resource | Auth + `TEACHER` (`Assigned`) or `HOD` (`Dept`) | Param: `id: IsUUID` | `200` `{ deletedAt }` | `403`, `404` |

---

### Module 20: `FilesModule` (`/api/v1/files`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST /api/v1/files/presign-upload` | Issue private S3/MinIO pre-signed PUT URL & create `FileAsset` (`INITIATED`) | Auth + Active Member (Rate limit: 30/min) | `{ fileCategory: Enum, originalFilename: SafeFilename, declaredMimeType: AllowlistedMime, sizeBytes: Int(1..26214400) }` | `201` `{ fileAssetId, uploadUrl, uploadHeaders, expiresInSeconds }` | `400`, `413` (`FILE_TOO_LARGE`), `422` (`UNSUPPORTED_MIME`), `429` |
| `POST /api/v1/files/:id/complete` | Confirm upload & trigger magic-byte + ClamAV scan | Auth + Uploader (`uploadedByUserId === caller.id`) | `{ clientChecksumSha256?: Length(64,64) }` | `202` `{ fileAssetId, uploadStatus: 'UPLOADED', scanStatus: 'PENDING' }` | `403`, `404`, `409` |
| `GET /api/v1/files/:id` | Inspect `FileAsset` scan status & metadata | Auth + Authorized Parent Entity Scope | Param: `id: IsUUID` | `200` `FileAsset` metadata (no bucket/internal key exposed if sensitive) | `403`, `404` |
| `GET /api/v1/files/:id/download-url` | Generate short-lived signed GET URL (`60–300s`) | Auth + Parent Entity Scope (**blocks Parent submission downloads by default**) + `scanStatus === CLEAN` | Param: `id: IsUUID` | `200` `{ downloadUrl, expiresAt, originalFilename }` | `403` (`PARENT_DOWNLOAD_RESTRICTED`), `404`, `422` (`FILE_SCAN_NOT_CLEAN`) |
| `DELETE /api/v1/files/:id` | Soft-delete unattached/own file asset | Auth + Uploader or `PRINCIPAL` | Param: `id: IsUUID` | `200` `{ deletedAt }` | `403`, `404`, `409` |

---

### Module 21: `ExaminationsModule` (`/api/v1/exam-cycles`, `/api/v1/assessment-components`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/exam-cycles` | List exam cycles for institution | Auth + Active Membership | Query: `page, limit, academicTermId?, examType?, status?` | `200` Paginated `ExamCycle[]` | `403` |
| `POST /api/v1/exam-cycles` | Create exam cycle | Auth + `PRINCIPAL` (`Inst`) | `{ academicTermId, defaultGradingSchemeId?, code, name, examType, submissionOpensAt?, submissionClosesAt? }` | `201` `ExamCycle` | `400`, `403`, `409`, `422` |
| `PATCH /api/v1/exam-cycles/:id` | Update exam cycle dates/scheme | Auth + `PRINCIPAL` (`Inst`) | Partial fields | `200` `ExamCycle` | `400`, `403`, `404` |
| `POST /api/v1/exam-cycles/:id/status` | Transition exam cycle (`OPEN_FOR_SUBMISSION`, `UNDER_REVIEW`, `PUBLISHED`, `ARCHIVED`) | Auth + `PRINCIPAL` (`Inst`) | `{ status: Enum(ExamCycleStatus) }` | `200` `ExamCycle` | `403`, `404`, `409` |
| `GET /api/v1/assessment-components` | List subject offering assessment components | Auth + Offering Scope | Query: `subjectOfferingId: IsUUID` | `200` `SubjectAssessmentComponent[]` | `403` |
| `POST /api/v1/assessment-components` | Add assessment component (`INTERNAL`, `EXTERNAL`, etc.) | Auth + `PRINCIPAL`, `HOD` (`Dept`), or `TEACHER` (policy) | `{ subjectOfferingId, componentType, code, name, maxMarks, minPassingMarks, weightPercentage, isMandatoryToPass, displayOrder }` | `201` `SubjectAssessmentComponent` | `400`, `403`, `409`, `422` (`WEIGHT_SUM_EXCEEDS_100`) |
| `PATCH /api/v1/assessment-components/:id` | Update component bounds/weight | Auth + Same | Partial fields | `200` `SubjectAssessmentComponent` | `400`, `403`, `404`, `409` |
| `DELETE /api/v1/assessment-components/:id` | Delete component (blocked if marks already recorded) | Auth + `PRINCIPAL` or `HOD` (`Dept`) | Param: `id: IsUUID` | `200` `{ deleted: true }` | `403`, `404`, `409` |

---

### Module 22: `ResultsModule` (`/api/v1/results`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/results/batches` | List result batches scoped to role | Auth (`TEACHER` assigned, `HOD` approving/subject dept, `PRINCIPAL` all) | Query: `page, limit, examCycleId?, academicTermId?, status?, departmentId?, escalatedOnly?` | `200` Paginated `ResultBatch[]` | `403` |
| `POST /api/v1/results/batches` | Initialize draft result batch for `(examCycleId, subjectOfferingId)` | Auth + `TEACHER` (`Assigned`) | `{ examCycleId, subjectOfferingId, gradingSchemeId?, requiresSubjectDeptReview? }` | `201` `ResultBatch` (auto-populates dept IDs) | `400`, `403`, `409` |
| `GET /api/v1/results/batches/:batchId` | Get result batch w/ component marks & student results | Auth + Batch Scope (`TEACHER`/`HOD`/`PRINCIPAL`) | Param: `batchId: IsUUID` | `200` `ResultBatch` + `StudentResult[]` + `StudentComponentMark[]` | `403`, `404` |
| `PUT /api/v1/results/batches/:batchId/marks` | Batch upsert component marks & recompute totals | Auth + `TEACHER` (`Assigned`, status `DRAFT` \| `REVISION_REQUESTED`) | `{ entries: [{ studentProfileId, componentMarks: [{ assessmentComponentId, marksObtained?, isAbsent, isExempted, remarks? }], remarks? }] }` | `200` `{ updatedStudentsCount, batchSummary }` | `400`, `403`, `409` (`BATCH_NOT_EDITABLE`), `422` (`MARKS_OUT_OF_BOUNDS`) |
| `POST /api/v1/results/batches/:batchId/submit` | Submit batch for approval (auto-flags Principal escalation if Teacher==HOD) | Auth + `TEACHER` (`Assigned`) | `{ remarks?: MaxLength(500) }` | `200` `{ status: 'SUBMITTED', escalatedToPrincipal }` | `403`, `409`, `422` (`MISSING_STUDENT_MARKS`) |
| `POST /api/v1/results/batches/:batchId/review-l1` | Class Dept HOD (or Principal if escalated) L1 review | Auth + `HOD` (`approvingDepartmentId`, `!= submitter`) or `PRINCIPAL` | `{ decision: APPROVE\|RETURN, remarks?: MinLength(5) on RETURN }` | `200` Updated `ResultBatch` (`APPROVED` / `PENDING_SECONDARY_REVIEW` / `REVISION_REQUESTED`) | `403` (`SELF_APPROVAL_FORBIDDEN`), `404`, `409` |
| `POST /api/v1/results/batches/:batchId/review-l2` | Subject Dept HOD optional L2 review | Auth + `HOD` (`subjectDepartmentId`, `!= submitter`) or `PRINCIPAL` | `{ decision: APPROVE\|RETURN, remarks?: MinLength(5) on RETURN }` | `200` Updated `ResultBatch` | `403`, `404`, `409` |
| `POST /api/v1/results/batches/:batchId/publish` | Publish approved batch (`PUBLISHED` or `scheduledPublishAt`) | Auth + `PRINCIPAL` (or `HOD` if policy enables) | `{ scheduledPublishAt?: IsDateString }` | `200` `ResultBatch` + triggers notifications | `403`, `409` (`NOT_APPROVED`) |
| `POST /api/v1/results/batches/:batchId/lock` | Permanently lock published batch (`LOCKED`) | Auth + `PRINCIPAL` (+ MFA step-up) | None | `200` `{ status: 'LOCKED' }` | `403`, `409` |
| `PATCH /api/v1/results/student-results/:id/withhold` | Place/release individual `isWithheld` hold | Auth + `PRINCIPAL` or `HOD` (`Dept`) | `{ isWithheld: boolean, reason: MinLength(5) }` | `200` `StudentResult` | `400`, `403`, `404` |
| `GET /api/v1/results/batches/:batchId/history` | View full submission, return & publication history | Auth + Batch Scope (`TEACHER`/`HOD`/`PRINCIPAL`) | Param: `batchId: IsUUID` | `200` `ResultPublicationHistory[]` | `403`, `404` |
| `POST /api/v1/results/corrections` | Request post-publication/post-lock mark correction | Auth + `TEACHER` (`Assigned`) or `HOD` (`Dept`) | `{ studentResultId, studentComponentMarkId?, correctionType, proposedValues, reason: MinLength(10) }` | `201` `ResultCorrectionRequest` | `400`, `403`, `422` |
| `GET /api/v1/results/corrections` | List result correction requests | Auth (`TEACHER` own, `HOD` dept, `PRINCIPAL` all) | Query: `page, limit, status?, resultBatchId?` | `200` Paginated `ResultCorrectionRequest[]` | `403` |
| `POST /api/v1/results/corrections/:id/review` | Approve/reject & atomically apply correction (`version++`) | Auth + `HOD` (`!= requester`) / `PRINCIPAL` | `{ decision: APPROVE\|REJECT, reviewRemarks: MinLength(5) }` | `200` Updated `ResultCorrectionRequest` + `ResultBatch` version | `403`, `404`, `409` |
| `GET /api/v1/results/students/:studentId` | Student/Parent result card (`PUBLISHED`/`LOCKED` & masks `isWithheld`) | Auth (`STUDENT` self, `PARENT` verified `canViewResults`, `TEACHER` assigned, `HOD` dept, `PRINCIPAL`) | Query: `academicTermId?, examCycleId?` | `200` Published subject results (withheld rows masked `{ isWithheld: true, resultStatus: 'WITHHELD', marks: null }`) | `403`, `404` |
| `GET /api/v1/results/term-summaries` | List/read term SGPA/CGPA summaries | Auth + Scoped access (`isPublished` required for Student/Parent) | Query: `academicTermId?, studentProfileId?` | `200` `StudentTermSummary[]` | `403` |
| `POST /api/v1/results/term-summaries/compute` | Calculate term SGPA/CGPA from validated grading rules | Auth + `PRINCIPAL` (`Inst`) | `{ academicTermId, gradingSchemeId, curriculumSemesterId? }` | `200` `{ computedCount, withheldCount }` | `403`, `422` (`GRADING_FORMULA_NOT_VALIDATED`) |
| `POST /api/v1/results/term-summaries/publish` | Publish term SGPA/CGPA summaries | Auth + `PRINCIPAL` (+ MFA step-up) | `{ academicTermId, curriculumSemesterId? }` | `200` `{ publishedCount }` | `403`, `409` |

---

### Module 23: `GradingModule` (`/api/v1/grading-schemes`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/grading-schemes` | List institution grading schemes & versions | Auth + Active Membership | Query: `isActive?, scaleType?` | `200` `GradingScheme[]` | `403` |
| `GET /api/v1/grading-schemes/:id` | Get single grading scheme & bands | Auth + Active Membership | Param: `id: IsUUID` | `200` `GradingScheme` | `404` |
| `POST /api/v1/grading-schemes` | Create new grading scheme (version 1) | Auth + `PRINCIPAL` (`Inst`) | `{ code, name, scaleType, maxGradePoints?, passingPercentage, gradeBands: GradeBandDto[], aggregationConfig, effectiveFrom, effectiveTo? }` | `201` `GradingScheme` | `400`, `403`, `409`, `422` (`OVERLAPPING_BANDS`) |
| `POST /api/v1/grading-schemes/:id/new-version` | Clone & increment immutable scheme version | Auth + `PRINCIPAL` (`Inst`) | Updated bands/config | `201` `GradingScheme` (`version + 1`) | `400`, `403`, `404` |
| `PATCH /api/v1/grading-schemes/:id/deactivate` | Deactivate unused/superseded scheme | Auth + `PRINCIPAL` (`Inst`) | None | `200` `{ isActive: false }` | `403`, `404` |
| `POST /api/v1/grading-schemes/:id/simulate` | Dry-run grade & pass/fail computation for preview | Auth + `PRINCIPAL` / `HOD` / `TEACHER` | `{ percentage: Number(0..100), componentStatuses: [...] }` | `200` `{ grade, gradePoints, resultStatus }` | `400`, `404` |
| `POST /api/v1/grading-schemes/:id/validate-formula` | Sign off validated institutional GPA/grade formula (`isFormulaValidated = true`) | Auth + `PRINCIPAL` (`Inst` + MFA step-up) | `{ validationNotes: MinLength(10) }` | `200` `{ isFormulaValidated: true, formulaValidatedAt }` | `400`, `403`, `404`, `409` |

---

### Module 24: `CurriculumModule` (`/api/v1/curriculum`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/curriculum/semesters` | List curriculum semesters (Sem 1–8/12) | Auth + Active Membership | Query: `isActive?` | `200` `CurriculumSemester[]` | `403` |
| `POST /api/v1/curriculum/semesters` | Create curriculum semester | Auth + `PRINCIPAL` (`Inst`) | `{ semesterNumber: Int(1..12), code, name, yearLevel: Int(1..6) }` | `201` `CurriculumSemester` | `400`, `403`, `409` |
| `PATCH /api/v1/curriculum/semesters/:id` | Update curriculum semester | Auth + `PRINCIPAL` (`Inst`) | `{ name?, isActive? }` | `200` `CurriculumSemester` | `403`, `404` |
| `GET /api/v1/curriculum/subjects/:subjectId/syllabus` | Get units & topics for a subject | Auth + Active Membership | Param: `subjectId: IsUUID` | `200` `CurriculumUnit[]` w/ `CurriculumTopic[]` | `404` |
| `POST /api/v1/curriculum/subjects/:subjectId/units` | Add syllabus unit to subject | Auth + `PRINCIPAL` or `HOD` (`Dept`) | `{ unitNumber: Int, title: MaxLength(200), description?, plannedHours: Decimal, weightagePct? }` | `201` `CurriculumUnit` | `400`, `403`, `409` |
| `PATCH /api/v1/curriculum/units/:unitId` | Update syllabus unit | Auth + `PRINCIPAL` or `HOD` (`Dept`) | Partial unit fields | `200` `CurriculumUnit` | `403`, `404` |
| `POST /api/v1/curriculum/units/:unitId/topics` | Add topic inside syllabus unit | Auth + `PRINCIPAL` or `HOD` (`Dept`) | `{ topicNumber, title, plannedHours, learningOutcome? }` | `201` `CurriculumTopic` | `400`, `403`, `409` |
| `GET /api/v1/curriculum/offerings/:offeringId/progress` | Get syllabus completion tracker for offering | Auth + Offering Scope | Param: `offeringId: IsUUID` | `200` `{ completionPercentage, units: [{ ..., topics: [{ ..., progress }] }] }` | `403`, `404` |
| `PATCH /api/v1/curriculum/offerings/:offeringId/topics/:topicId/progress` | Update topic completion status for offering | Auth + `TEACHER` (`Assigned`) or `HOD` (`Dept`) | `{ status: NOT_STARTED\|IN_PROGRESS\|COMPLETED\|SKIPPED, actualHours?, lectureSessionId?, remarks? }` | `200` `OfferingSyllabusProgress` | `400`, `403`, `404` |

---

### Module 25: `AnnouncementsModule` (`/api/v1/announcements`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/announcements` | Manage announcements authored/scoped | Auth (`PRINCIPAL` all, `HOD` dept, `TEACHER` own) | Query: `page, limit, status?, category?, search?` | `200` Paginated `Announcement[]` | `403` |
| `GET /api/v1/announcements/feed` | Personalized published announcement feed for caller | Auth + Active Membership | Query: `page, limit, category?, pinnedFirst?` | `200` Paginated `Announcement[]` (filtered strictly to caller's matching targets) | `403` |
| `GET /api/v1/announcements/:id` | Get announcement details & attachments | Auth + Target Audience Match | Param: `id: IsUUID` | `200` `Announcement` + targets + `FileAsset[]` | `403`, `404` |
| `POST /api/v1/announcements` | Create announcement w/ targets & optional poster/files | Auth + `PRINCIPAL` (`Inst`), `HOD` (`Dept`), `TEACHER` (`Assigned` offering) | `{ title, summary?, body, category, priority, audienceScope, targets: [{ departmentId?, academicClassId?, divisionId?, subjectOfferingId?, targetRole? }], isPinned?, scheduledPublishAt?, expiresAt?, attachmentFileIds?: UUID[] }` | `201` `Announcement` | `400`, `403` (`TARGET_EXCEEDS_AUTHORITY`), `422` |
| `PATCH /api/v1/announcements/:id` | Edit announcement | Auth + Author or `PRINCIPAL` | Partial fields | `200` `Announcement` | `403`, `404` |
| `POST /api/v1/announcements/:id/publish` | Publish announcement & fan-out notifications | Auth + Author or `PRINCIPAL` | None | `200` `{ status: 'PUBLISHED', publishedAt }` | `403`, `404`, `409` |
| `POST /api/v1/announcements/:id/archive` | Archive announcement | Auth + Author or `PRINCIPAL` | None | `200` `{ status: 'ARCHIVED' }` | `403`, `404` |
| `DELETE /api/v1/announcements/:id` | Soft-delete announcement | Auth + Author or `PRINCIPAL` | Param: `id: IsUUID` | `200` `{ deletedAt }` | `403`, `404` |

---

### Module 26: `ActivitiesModule` (`/api/v1/activities`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/activities` | List extracurricular activities & events | Auth + Active Membership | Query: `page, limit, departmentId?, activityCategory?, status?, upcomingOnly?, search?` | `200` Paginated `ExtracurricularActivity[]` | `403` |
| `GET /api/v1/activities/:id` | Get activity details, poster & caller's registration status | Auth + Active Membership | Param: `id: IsUUID` | `200` `ExtracurricularActivity` + `posterFileAsset` + `myRegistration?` | `404` |
| `POST /api/v1/activities` | Create extracurricular activity w/ event poster | Auth + `PRINCIPAL`, `HOD` (`Dept`), or designated coordinator `TEACHER` | `{ departmentId?, academicTermId?, coordinatorStaffId, title, description, activityCategory, venue, startAt, endAt, registrationOpensAt?, registrationClosesAt?, maxParticipants?, posterFileAssetId? }` | `201` `ExtracurricularActivity` | `400`, `403`, `422` |
| `PATCH /api/v1/activities/:id` | Update activity details | Auth + Coordinator / `HOD` / `PRINCIPAL` | Partial fields | `200` `ExtracurricularActivity` | `403`, `404` |
| `POST /api/v1/activities/:id/status` | Transition status (`REGISTRATION_OPEN`, `CLOSED`, `COMPLETED`, `CANCELLED`) | Auth + Coordinator / `HOD` / `PRINCIPAL` | `{ status: Enum }` | `200` `ExtracurricularActivity` | `403`, `404`, `409` |
| `POST /api/v1/activities/:id/register` | Student registers for event (atomic capacity/waitlist) | Auth + `STUDENT` | None | `201` `{ status: 'REGISTERED' \| 'WAITLISTED', registration }` | `403`, `409` (`ALREADY_REGISTERED`), `422` (`REGISTRATION_CLOSED`) |
| `DELETE /api/v1/activities/:id/register` | Cancel own registration (promotes next waitlisted student) | Auth + `STUDENT` | Param: `id: IsUUID` | `200` `{ status: 'CANCELLED' }` | `404`, `422` |
| `GET /api/v1/activities/:id/registrations` | List registered & waitlisted participants | Auth + Coordinator / `HOD` (`Dept`) / `PRINCIPAL` | Query: `page, limit, status?, attendanceStatus?` | `200` Paginated `ActivityRegistration[]` | `403`, `404` |
| `PATCH /api/v1/activities/:id/registrations/:regId/participation` | Mark attendance, participation role & achievement/certificate | Auth + Coordinator / `HOD` / `PRINCIPAL` | `{ attendanceStatus: ATTENDED\|ABSENT, participationRole?, achievementNote?, certificateNumber? }` | `200` `ActivityRegistration` | `400`, `403`, `404` |

---

### Module 27: `NotificationsModule` (`/api/v1/notifications`, `/api/v1/notification-preferences`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/notifications` | Cursor-paginated in-app notifications for caller | Auth (Self: `recipientUserId === caller.id`) | Query: `cursor?, limit?, unreadOnly?` | `200` `{ data: Notification[], meta: { nextCursor, hasMore } }` | `401` |
| `GET /api/v1/notifications/unread-count` | Fast unread badge count | Auth (Self) | None | `200` `{ unreadCount: number }` | `401` |
| `GET /api/v1/notifications/stream` | Real-time Server-Sent Events (SSE) stream | Auth (Self) | Header/Cookie auth | `200` `text/event-stream` | `401` |
| `PATCH /api/v1/notifications/:id/read` | Mark notification read | Auth (Self) | Param: `id: IsUUID` | `200` `{ readAt }` | `404` |
| `POST /api/v1/notifications/read-all` | Mark all unread notifications read | Auth (Self) | None | `200` `{ updatedCount }` | `401` |
| `GET /api/v1/notification-preferences` | Read user's channel preferences per event category | Auth (Self) | None | `200` `NotificationPreference[]` | `401` |
| `PUT /api/v1/notification-preferences` | Upsert notification channel preferences | Auth (Self) | `{ preferences: [{ eventCategory, inAppEnabled, emailEnabled, pushEnabled, smsEnabled, quietHoursStart?, quietHoursEnd? }] }` | `200` Updated preferences | `400`, `401` |

---

### Module 28: `ReportsModule` (`/api/v1/reports`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/reports/attendance/daily` | Daily lecture attendance report | Auth (`PRINCIPAL` inst, `HOD` dept, `TEACHER` assigned) | Query: `date, departmentId?, divisionId?, subjectOfferingId?, page, limit` | `200` Paginated daily report rows | `400`, `403` |
| `GET /api/v1/reports/attendance/monthly` | Monthly attendance matrix | Auth (`PRINCIPAL`, `HOD` dept, `TEACHER` assigned) | Query: `year, month(1..12), divisionId?, subjectOfferingId?, page, limit` | `200` Paginated monthly rows | `400`, `403` |
| `GET /api/v1/reports/attendance/semester` | Semester cumulative attendance report | Auth (`PRINCIPAL`, `HOD` dept, `TEACHER` assigned) | Query: `academicTermId, divisionId?, departmentId?, page, limit` | `200` Paginated semester summary | `400`, `403` |
| `GET /api/v1/reports/attendance/subject-wise` | Subject-wise attendance breakdown | Auth (`PRINCIPAL`, `HOD` dept, `TEACHER` assigned) | Query: `academicTermId, subjectOfferingId?, divisionId?, page, limit` | `200` Paginated subject report | `400`, `403` |
| `GET /api/v1/reports/attendance/defaulters` | Students below threshold % (default 75%) | Auth (`PRINCIPAL`, `HOD` dept, `TEACHER` assigned) | Query: `academicTermId, thresholdPct?(0..100), departmentId?, divisionId?, subjectOfferingId?, page, limit` | `200` Paginated defaulter list | `400`, `403` |
| `GET /api/v1/reports/assignments` | Assignment submission & grading completion report | Auth (`PRINCIPAL`, `HOD` dept, `TEACHER` assigned) | Query: `academicTermId, subjectOfferingId?, divisionId?, page, limit` | `200` Paginated assignment report | `400`, `403` |
| `GET /api/v1/reports/examinations` | Examination pass/fail & batch publication report | Auth (`PRINCIPAL`, `HOD` dept, `TEACHER` assigned) | Query: `examCycleId, departmentId?, subjectOfferingId?, page, limit` | `200` Paginated exam report | `400`, `403` |
| `GET /api/v1/reports/students/:studentId/performance` | Consolidated student academic dossier | Auth (`STUDENT` self, `PARENT` linked, `HOD` dept, `PRINCIPAL`) | Query: `academicTermId?` | `200` Attendance + assignment + published/non-withheld result dossier | `403`, `404` |
| `POST /api/v1/reports/exports` | Enqueue async CSV or PDF report export | Auth (Same scope as requested report) | `{ reportType: Enum, format: CSV\|PDF, filters: Record<string, unknown> }` | `202` `{ asyncJobId, status: 'QUEUED' }` | `400`, `403`, `422` |
| `GET /api/v1/reports/exports/:jobId` | Check export status & fetch download `FileAsset` ID | Auth + Job requester or `PRINCIPAL` | Param: `jobId: IsUUID` | `200` `{ status, fileAssetId?, errorMessage? }` | `403`, `404` |

---

### Module 29: `AnalyticsModule` (`/api/v1/analytics`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/analytics/institution/overview` | Institution-wide executive KPIs (cached in Redis) | Auth + `PRINCIPAL` (`Inst`) | Query: `academicTermId?` | `200` `{ totalStudents, totalStaff, avgAttendancePct, defaulterCount, activeAssignments, publishedBatchesPct }` | `403` |
| `GET /api/v1/analytics/departments/:departmentId/overview` | Department-level KPIs | Auth + `PRINCIPAL` or `HOD` (`departmentId`) | Query: `academicTermId?` | `200` Dept attendance, syllabus coverage, assignment & result metrics | `403`, `404` |
| `GET /api/v1/analytics/attendance/trends` | Time-series attendance trend points | Auth (`PRINCIPAL` inst, `HOD` dept, `TEACHER` offering) | Query: `academicTermId, departmentId?, divisionId?, subjectOfferingId?, granularity: DAY\|WEEK` | `200` `[{ period, presentRatePct, sessionsCount }]` | `400`, `403` |
| `GET /api/v1/analytics/results/distribution` | Grade & pass/fail distribution for exam cycle | Auth (`PRINCIPAL` inst, `HOD` dept, `TEACHER` offering) | Query: `examCycleId, departmentId?, subjectOfferingId?` | `200` `{ passRatePct, gradeCounts: {...}, avgScorePct }` | `400`, `403` |
| `GET /api/v1/analytics/assignments/engagement` | On-time vs late vs missing submission stats | Auth (`PRINCIPAL`, `HOD` dept, `TEACHER` offering) | Query: `academicTermId, departmentId?, subjectOfferingId?` | `200` `{ onTimePct, latePct, pendingGradingCount }` | `400`, `403` |
| `GET /api/v1/analytics/curriculum/progress` | Syllabus unit/topic completion across offerings | Auth (`PRINCIPAL`, `HOD` dept, `TEACHER` offering) | Query: `academicTermId, departmentId?, subjectOfferingId?` | `200` `[{ subjectOfferingId, subjectName, completionPct, plannedHours, actualHours }]` | `400`, `403` |

---

### Module 30: `AuditLogsModule` (`/api/v1/audit-logs`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/audit-logs` | Cursor-paginated immutable audit log search | Auth (`PRINCIPAL` all inst logs; `HOD` dept-scoped entities only) | Query: `cursor?, limit?, actorUserId?, action?, entityType?, fromAt?, toAt?` | `200` `{ data: AuditLog[], meta: { nextCursor, hasMore } }` | `403` |
| `GET /api/v1/audit-logs/:id` | Inspect single audit event | Auth + `PRINCIPAL` or `HOD` (if entity in dept) | Param: `id: IsUUID` | `200` `AuditLog` (sensitive fields redacted) | `403`, `404` |
| `GET /api/v1/audit-logs/entities/:entityType/:entityId` | Entity audit timeline | Auth + `PRINCIPAL` or `HOD` (dept entity) | Params: `entityType`, `entityId` | `200` `AuditLog[]` | `403`, `404` |

---

### Module 31: `RetentionModule` (`/api/v1/retention`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/retention/policies` | List institution retention policies | Auth + `PRINCIPAL` (`Inst`) | None | `200` `RetentionPolicy[]` | `403` |
| `PUT /api/v1/retention/policies/:category` | Update retention duration/action for category | Auth + `PRINCIPAL` (+ MFA step-up) | `{ retentionDays: Min(30), retentionAnchor: Enum, archivalAction: Enum, isActive: boolean }` | `200` `RetentionPolicy` | `400`, `403`, `422` |
| `GET /api/v1/retention/legal-holds` | List active & released legal holds | Auth + `PRINCIPAL` (`Inst`) | Query: `isActive?, scopeType?` | `200` `LegalHold[]` | `403` |
| `POST /api/v1/retention/legal-holds` | Place legal hold blocking archival/deletion | Auth + `PRINCIPAL` (+ MFA step-up) | `{ title, reason: MinLength(10), scopeType: Enum(LegalHoldScope), scopeEntityId?: IsUUID }` | `201` `LegalHold` | `400`, `403`, `422` |
| `POST /api/v1/retention/legal-holds/:id/release` | Release legal hold with mandatory reason | Auth + `PRINCIPAL` (+ MFA step-up) | `{ releaseReason: MinLength(10) }` | `200` `LegalHold` | `400`, `403`, `404`, `409` |
| `POST /api/v1/retention/run-dry-check` | Preview records eligible for archival/purge (respects holds) | Auth + `PRINCIPAL` (`Inst`) | None | `200` `{ summaryByCategory }` | `403` |

---

### Module 32: `PlatformAdminModule` (`/api/v1/platform`)

| Method & Path | Purpose | Auth & Role/Scope | Request DTO / Query | Response Structure | Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/platform/institutions` | List all institutions on platform | Auth + `PLATFORM_ADMIN` (MFA enforced) | Query: `page, limit, status?, search?` | `200` Paginated `Institution[]` (metadata only, NO student/academic records) | `403` |
| `POST /api/v1/platform/institutions` | Provision new college + Sem 1–8 + provisional retention + Principal invite | Auth + `PLATFORM_ADMIN` (+ MFA step-up) | `{ code, name, domain?, timezone?, principalEmail, principalPhone? }` | `201` `{ institution, principalInvitationId, expiresAt }` | `400`, `403`, `409` |
| `GET /api/v1/platform/institutions/:id` | Get institution tenant status & aggregate user count | Auth + `PLATFORM_ADMIN` | Param: `id: IsUUID` | `200` `{ institution, memberCount, activeTermStatus }` (zero academic PII) | `403`, `404` |
| `PATCH /api/v1/platform/institutions/:id/status` | Activate, suspend, or archive institution | Auth + `PLATFORM_ADMIN` (+ MFA step-up) | `{ status: ACTIVE\|SUSPENDED\|ARCHIVED, reason: MinLength(10) }` | `200` `Institution` | `400`, `403`, `404` |
| `POST /api/v1/platform/institutions/:id/principal-invite` | Re-issue initial/replacement Principal invitation | Auth + `PLATFORM_ADMIN` (+ MFA step-up) | `{ email, phone? }` | `201` `{ invitationId, expiresAt }` | `400`, `403`, `404` |
| `GET /api/v1/platform/admins` | List platform admin role assignments | Auth + `PLATFORM_ADMIN` | None | `200` `PlatformRoleAssignment[]` | `403` |
| `POST /api/v1/platform/admins` | Grant `PLATFORM_ADMIN` role to verified user | Auth + `PLATFORM_ADMIN` (+ MFA step-up) | `{ userId: IsUUID, reason: MinLength(10) }` | `201` `PlatformRoleAssignment` | `400`, `403`, `409` |
| `DELETE /api/v1/platform/admins/:assignmentId` | Revoke `PLATFORM_ADMIN` role (cannot revoke last active admin) | Auth + `PLATFORM_ADMIN` (+ MFA step-up) | `{ reason: MinLength(10) }` | `200` `{ revokedAt }` | `403`, `404`, `422` |
| `GET /api/v1/platform/health-metrics` | Inspect queue depths, DB/Redis/MinIO health | Auth + `PLATFORM_ADMIN` | None | `200` `{ queues, storageStatus, activeInstitutionsCount }` | `403` |
| `GET /api/v1/platform/audit-logs` | Read platform-scoped audit events (`institutionId IS NULL` or tenant lifecycle) | Auth + `PLATFORM_ADMIN` | Query: `cursor?, limit?, action?, fromAt?, toAt?` | `200` Cursor-paginated `AuditLog[]` | `403` |
