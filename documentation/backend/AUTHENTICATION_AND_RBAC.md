# SCAAMS 2.0 — Authentication & Scoped RBAC Architecture

> **Organization:** EditoLabs  
> **Reference Matrix:** [ROLE_PERMISSION_MATRIX.md](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/docs/architecture/ROLE_PERMISSION_MATRIX.md)  
> **Schema Reference:** [schema.prisma](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/prisma/schema.prisma) (`User`, `PlatformRoleAssignment`, `UserDevice`, `AuthSession`, `InstitutionMembership`, `MembershipRole`, `InstitutionInvitation`) + Proposed (`AuthSecurityToken`, `UserMfaFactor`)

---

## 1. Authentication Architecture

### 1.1 Credential Storage & Password Policy
- **Hashing Algorithm:** **Argon2id** via `@node-rs/argon2` (`memoryCost: 65536` [64 MiB], `timeCost: 3`, `parallelism: 1`, `hashLength: 32`, cryptographically random 16-byte salt). No plaintext or MD5/SHA/bcrypt legacy hashes stored; legacy SQLite migration accounts with non-Argon2id hashes or unset passwords must go through forced password reset (`mustChangePassword = true`) or invitation activation.
- **Password Strength Policy:** Minimum 10 characters (12+ recommended for `PRINCIPAL`, `HOD`, `PLATFORM_ADMIN`), max 128 characters, reject common weak passwords and passwords containing user's email local-part, admission number, or employee code.
- **Timing-Safe Verification:** Login executes dummy Argon2id verification on unknown email addresses to neutralize user-enumeration timing side channels and returns identical error message `"Invalid credentials"`.

### 1.2 Dual-Client Session Model (Web Cookies vs Mobile Rotating Tokens)

| Dimension | Web Client (`ClientPlatform.WEB`) | Mobile Client (`ANDROID` / `IOS`) |
| :--- | :--- | :--- |
| **Access Token Transport** | `HttpOnly; Secure; SameSite=Lax; Path=/api/v1` cookie (`scaams_at`) | `Authorization: Bearer <jwt>` header |
| **Refresh Token Transport** | `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth` cookie (`scaams_rt`) | Encrypted device keychain (`Expo SecureStore`), sent in `POST /auth/refresh` body |
| **Access Token TTL** | **15 minutes** (signed JWT w/ `jti`, `sub`, `sid`, `instId`, `iat`, `exp`, `mfa`) | **15 minutes** |
| **Refresh Token TTL** | **7 days** (sliding rotation, max absolute session lifetime 30 days) | **30 days** (sliding rotation, bound to `UserDevice.id`) |
| **CSRF Protection** | Double-submit non-HttpOnly `scaams_csrf` cookie matched against `X-CSRF-Token` header + strict `Origin`/`Referer` check on state-changing requests | Not vulnerable to browser CSRF (Bearer token explicitly attached) |
| **Session Persistence** | PostgreSQL `AuthSession` stores SHA-256 hash of refresh token (`refreshTokenHash`), `tokenFamilyId` (Proposed), `deviceId`, `ipAddress`, `userAgent`, `activeInstitutionId`, `revokedAt`, `expiresAt` | Same `AuthSession` table + mandatory `UserDevice` (`deviceIdentifier` bound at login/device register) |

### 1.3 Refresh Token Rotation & Theft (Replay) Detection
Every refresh token belongs to a `tokenFamilyId` (proposed addition to `AuthSession`):
1. Client sends `POST /api/v1/auth/refresh` with current `refreshToken`.
2. Backend computes `SHA-256(refreshToken)` and looks up `AuthSession`.
3. **Case A — Valid active session (`revokedAt IS NULL` and `expiresAt > now`):**
   - Atomically mark current `AuthSession` rotated (`revokedAt = now()`, `revocationReason = 'ROTATED'`), issue a new `AuthSession` row in the same `tokenFamilyId` with a new `refreshToken` and fresh 15m access JWT.
   - To protect legitimate mobile/web parallel requests on flaky networks, accept a narrow **5-second grace window** on the immediately preceding token hash ONLY if returning the already-minted successor or lock via Redis `SETNX refresh_lock:{sessionId}` (`5s`).
4. **Case B — Replayed revoked token (`revokedAt IS NOT NULL` outside 5s grace):**
   - **Compromise assumed!** Immediately revoke **ALL** `AuthSession` rows sharing `tokenFamilyId` (`revocationReason = 'TOKEN_REUSE_DETECTED'`), write `AuditLog` (`SECURITY_REFRESH_REUSE_DETECTED`), force re-login across devices, and notify the user via email.

### 1.4 Complete Authentication & Account Lifecycle Flows
1. **Login (`POST /auth/login`):**
   - Rate limited (Redis: max 5 attempts/min per IP + email key).
   - Rejects `UserAccountStatus === LOCKED` (if `lockedUntil > now()`) or `DEACTIVATED` or `PENDING_VERIFICATION`.
   - On failure: increments `failedLoginAttempts`; at `>= 5` failures, sets `lockedUntil = now + 15 minutes` (escalating to `60 minutes` on repeat cycles), writes `AuditLog`, alerts user.
   - On success: resets `failedLoginAttempts = 0`, `lockedUntil = NULL`, updates `lastLoginAt`.
   - Evaluates MFA requirement: if user has active `UserMfaFactor` OR institution/platform policy mandates MFA for caller's role (`PLATFORM_ADMIN`, `PRINCIPAL`, `HOD`), returns `{ mfaRequired: true, mfaChallengeToken }` (short-lived 5-min pending token, NOT a full access JWT).
   - Evaluates `activeInstitutionId`: defaults to user's single active `InstitutionMembership`, or `null` if user has 0 memberships (e.g., `PLATFORM_ADMIN` only) or multiple colleges (allowing `POST /auth/switch-institution`).
2. **Logout & Session Revocation:**
   - `POST /auth/logout`: revokes current `AuthSession` (`revocationReason = 'USER_LOGOUT'`), clears web cookies, blacklists access JWT `jti` in Redis for remaining `< 15m` TTL.
   - `POST /auth/logout-all`: revokes all active `AuthSession` rows for `userId` (`revocationReason = 'USER_LOGOUT_ALL'`).
   - `DELETE /auth/sessions/:sessionId`: revokes a specific remote session/device (verifying `session.userId === currentUser.id`).
3. **Password Change (`POST /auth/change-password`):**
   - Verifies current password via Argon2id, enforces password history/strength, updates `passwordHash` and `passwordChangedAt = now()`, revokes all **other** `AuthSession`s, audits `AUTH_PASSWORD_CHANGED`.
4. **Forgot & Reset Password (`POST /auth/forgot-password`, `POST /auth/reset-password`):**
   - Always returns HTTP `200` generic confirmation (`"If an account exists, reset instructions have been sent"`).
   - Creates single-use `AuthSecurityToken` (`type = PASSWORD_RESET`, SHA-256 hashed 256-bit random token, TTL 30 minutes), dispatches high-priority email.
   - Reset validates token hash + expiry + `consumedAt IS NULL`, updates `passwordHash` + `passwordChangedAt`, consumes token, revokes **all** `AuthSession`s, clears `lockedUntil`, audits `AUTH_PASSWORD_RESET`.
5. **Email Verification & Account Activation:**
   - Self-service/invited registration sends single-use `EMAIL_VERIFICATION` token (24h TTL) -> sets `emailVerifiedAt = now()`, transitions `User.status` from `PENDING_VERIFICATION` to `ACTIVE`.
   - Invited users (`InstitutionInvitation` for `PRINCIPAL`, `HOD`, `TEACHER`, `PARENT`) activate via single-use expiring `tokenHash` -> sets password if new user, verifies email/phone channel used by invitation, creates `InstitutionMembership` + `MembershipRole` + profile/parent link atomically.
6. **Account Suspension & Unlock:**
   - **Platform suspension (`Institution.status = SUSPENDED`):** Blocks all institutional API calls immediately in Stage 2 guard.
   - **Membership suspension (`InstitutionMembership.status = SUSPENDED`):** Principal suspends member in a college -> revokes active sessions for that `activeInstitutionId`, preserves global `User` for other colleges if applicable.
   - **Global User lock/deactivation (`User.status = LOCKED | DEACTIVATED`):** Immediately invalidates all active sessions via Redis revocation check & Stage 1 guard.

### 1.5 Optional MFA & Step-Up Authentication
- **Target Roles:** Optional for all users; institution policy (`Institution.settings.security.requireMfaForRoles`) or platform policy can mandate MFA for `PLATFORM_ADMIN`, `PRINCIPAL`, and `HOD`.
- **Enrollment:** `POST /auth/mfa/setup` generates TOTP secret (encrypted via AES-256-GCM in `UserMfaFactor`), returns `otpauth://` URI + 8 single-use backup codes (shown once, stored Argon2id/SHA-256 hashed). `POST /auth/mfa/verify-setup` confirms first 6-digit code before setting `isEnabled = true`.
- **Login Challenge:** `POST /auth/mfa/challenge` validates `mfaChallengeToken` + 6-digit TOTP (with `±1` 30s drift window + Redis anti-replay for used code in current window) or backup code, then issues full session.
- **Step-Up MFA (`@RequireMfaStepUp()`):** Sensitive operations (`POST /platform/admins`, `PATCH /platform/institutions/:id/status`, `POST /retention/legal-holds`, `POST /results/batches/:id/lock`, `POST /results/batches/:id/publish` when enabled by policy) require `mfaVerifiedAt` within last 15 minutes or a fresh TOTP re-verification header (`X-MFA-Code`).

---

## 2. Authentication Flow Diagram

```mermaid
sequenceDiagram
    autonumber
    participant C as Web / Android Client
    participant API as NestJS AuthController
    participant REDIS as Redis (RateLimit & Replay)
    participant DB as PostgreSQL (User / AuthSession / MFA)
    participant Q as BullMQ (Email Queue)

    C->>API: POST /api/v1/auth/login (email, password, deviceInfo)
    API->>REDIS: Check IP+email rate limit (5/min)
    API->>DB: Fetch User + PlatformRole + Active Memberships
    API->>API: Argon2id.verify(passwordHash, password)
    alt Invalid Credentials
        API->>DB: Increment failedLoginAttempts (lock at >=5) + AuditLog
        API-->>C: 401 Unauthorized (Generic Invalid Credentials)
    else Valid Password & MFA Required
        API->>DB: Create AuthSecurityToken (MFA_CHALLENGE, 5m)
        API-->>C: 200 { mfaRequired: true, mfaChallengeToken }
        C->>API: POST /api/v1/auth/mfa/challenge (mfaChallengeToken, totpCode)
        API->>REDIS: Check TOTP anti-replay window
        API->>DB: Decrypt & verify TOTP secret, consume challenge
    end
    API->>DB: Insert/Update UserDevice + Insert AuthSession (refreshTokenHash, tokenFamilyId)
    API->>DB: Append AuditLog (AUTH_LOGIN_SUCCESS)
    alt Web Client
        API-->>C: 200 Set-Cookie HttpOnly scaams_at (15m) + scaams_rt (7d) + scaams_csrf
    else Android/iOS Client
        API-->>C: 200 { accessToken (15m), refreshToken (30d), activeInstitutionId, roles }
    end

    Note over C,DB: Later: Access Token Expired -> Refresh Rotation
    C->>API: POST /api/v1/auth/refresh (Cookie or Bearer Refresh)
    API->>DB: Lookup AuthSession by SHA-256(refreshToken)
    alt Session already revoked (Replay!)
        API->>DB: Revoke ALL sessions in tokenFamilyId + AuditLog (SECURITY_REUSE)
        API->>Q: Enqueue security alert email
        API-->>C: 401 Session Compromised - Re-login required
    else Valid Active Session
        API->>DB: Tx: Revoke old AuthSession (ROTATED), Insert new AuthSession (same family)
        API-->>C: 200 New Access JWT + New Refresh Token
    end
```

---

## 3. Authorization & Scoped RBAC Model

SCAAMS 2.0 never relies on frontend UI role hiding. Every endpoint enforces **6 sequential server-side verification stages**:

### 3.1 The 6-Stage Request Verification Pipeline

| Stage | Component | Exact Verification Performed | Failure Response |
| :-: | :--- | :--- | :--- |
| **1. Authentication** | `JwtAuthGuard` | Validates JWT signature, `exp`, `jti` not in Redis blocklist, `User.deletedAt IS NULL`, `User.status === 'ACTIVE'`, `jwt.iat >= user.passwordChangedAt`, and linked `AuthSession` has `revokedAt IS NULL` and `expiresAt > now()`. | `401 Unauthorized` |
| **2. Institution Membership** | `TenantMembershipGuard` | Skipped ONLY for `@Public()` and `@PlatformRoute()`. Resolves `activeInstitutionId` (must match JWT `instId` and if `X-Institution-Id` header is sent, must equal it). Verifies `Institution.status === 'ACTIVE'` & `deletedAt IS NULL`, AND `InstitutionMembership.status === 'ACTIVE'` & `deletedAt IS NULL`. Binds `AsyncLocalStorage` tenant context. | `403 Forbidden` |
| **3. Role Assignment** | `RolesPermissionsGuard` | Queries active `MembershipRole` rows (`institutionId`, `membershipId`, `isActive = true`, `revokedAt IS NULL`). For Platform Admin routes, `PlatformAdminGuard` checks `PlatformRoleAssignment` (`role = 'PLATFORM_ADMIN'`, `isActive = true`, `revokedAt IS NULL`). Supports multi-role union within the same institution (`HOD + TEACHER`, `TEACHER + PARENT`, etc.). | `403 Forbidden` |
| **4. Permission Check** | `RolesPermissionsGuard` + `RolesPermissionsService` | Maps active roles + institution policy flags (`institutions.settings`) to canonical permission keys (e.g., `attendance.correction.review`) and ensures at least one required permission from `@RequirePermissions(...)` is held. | `403 Forbidden` |
| **5. Resource Ownership & Scope** | `<Domain>Policy` + Service Queries | Verifies caller actually owns or is scoped to the target resource ID (see §3.2 predicates below). Never trusts client-supplied `departmentId`, `staffProfileId`, or `studentProfileId` without binding against authenticated caller's profiles/links. | `403 Forbidden` or `404 Not Found` |
| **6. Record Status & State Machine** | Domain Service + PostgreSQL Constraints | Verifies record lifecycle state permits the action (e.g. `LectureSession.status === 'ACTIVE'` for QR scan / pre-lock edits; `ResultBatch.status === 'SUBMITTED'` for L1 review; `submittedByStaffId !== reviewerStaffId`; `FileAsset.scanStatus === 'CLEAN'`; `AssignmentSubmission` before `lateCutoffAt`). | `409 Conflict` / `422 Unprocessable` |

### 3.2 Mandatory Role-Scope Predicates & Data Boundaries

1. **Student (`STUDENT`):**
   - Profile bound via `(institutionId, membershipId) -> StudentProfile.id`.
   - **Attendance / Assignments / Resources:** Permitted **only** for `SubjectOffering`s satisfying the canonical enrollment predicate (`DIVISION` OR `DIVISION_BATCH` OR `ELECTIVE` via `StudentEnrollment` / `SubjectEnrollment`).
   - **Results:** Permitted **only** where `studentProfileId === caller.studentProfileId` AND `resultBatch.status IN ('PUBLISHED', 'LOCKED')` AND `studentResult.isWithheld === FALSE` (and `studentTermSummary.isPublished === TRUE`).
   - **Parents:** Cannot create/verify `ParentStudentLink`s; can view own linked parents read-only.

2. **Parent (`PARENT`):**
   - Bound via `ParentStudentLink` where `parentMembershipId === caller.membershipId` AND `verificationStatus === 'VERIFIED'`.
   - Granular flags enforced on every endpoint:
     - `canViewAttendance = true` -> child attendance summary & session records.
     - `canViewResults = true` -> child `PUBLISHED` & `isWithheld = false` results.
     - `canViewAssignments = true` -> assignment title, due date, submission status, marks, and teacher feedback.
     - `canDownloadSubmissionFiles = true` AND `institution.settings.allowParentSubmissionDownloads === true` -> raw submission `FileAsset` download (defaults to **DENIED**).

3. **Teacher (`TEACHER`):**
   - Profile bound via `(institutionId, membershipId) -> StaffProfile.id`.
   - Scoped strictly to `SubjectOffering`s with active `SubjectTeacher` assignment (`isActive = true AND unassignedAt IS NULL`), OR their coordinated `Division` (`divisions.classTeacherStaffId = caller.staffId` for read-only mentoring summaries if enabled).
   - Cannot approve own `ResultBatch` or own `AttendanceCorrectionRequest`.
   - Cannot view students outside their assigned offerings/divisions.

4. **Head of Department (`HOD`):**
   - Holds `MembershipRole.HOD` AND is `Department.hodStaffId` (one or more headed departments).
   - **Department Scope:** Full academic/operational oversight across `Classes`, `Divisions`, `Subjects`, `SubjectOfferings`, `Students` (`homeDepartmentId` or class dept), `Staff` (`departmentId`), `Timetable`, `Attendance`, `Corrections`, `Results` where `departmentId IN caller.headedDepartmentIds`.
   - **Maker-Checker Escalation:** If an `HOD` also holds `TEACHER` and is the `submittedByStaffId` of a `ResultBatch` or `requestedByStaffId` of an `AttendanceCorrectionRequest`, they **cannot** approve it—workflow escalates automatically to `PRINCIPAL` (`escalatedToPrincipal = true`).

5. **Principal (`PRINCIPAL`):**
   - Holds `MembershipRole.PRINCIPAL` + required `StaffProfile`.
   - Institution-wide scope (`institutionId === caller.activeInstitutionId`) across all departments, analytics, reports, exceptional approvals, escalated result batches, result locking/withholding, retention policies, legal holds, and institution settings.
   - **Isolation:** Zero visibility into other `Institution` tenants.

6. **Platform Super Admin (`PLATFORM_ADMIN`):**
   - Holds active `PlatformRoleAssignment` (`revokedAt IS NULL`).
   - Operates exclusively under `/api/v1/platform/*`.
   - **Confidentiality Boundary:** `PlatformAdminGuard` explicitly **rejects** access to standard institutional routes (`/api/v1/students`, `/attendance`, `/results`, `/assignments`, `/files`). A Platform Admin can provision institutions, invite initial Principals, suspend tenants, and inspect platform aggregate health/platform audit logs—never raw student grades or files unless separately invited as an audited institutional member or via break-glass emergency protocol (not automatic).
