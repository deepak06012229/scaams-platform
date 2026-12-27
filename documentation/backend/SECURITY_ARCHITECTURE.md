# SCAAMS 2.0 — Security & Data Protection Architecture

> **Organization:** EditoLabs  
> **Scope:** Application, Infrastructure, Storage, Attendance Anti-Proxy, Audit & Indian DPDP Compliance  
> **Baseline:** [ROLE_PERMISSION_MATRIX.md](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/docs/architecture/ROLE_PERMISSION_MATRIX.md) | [DATABASE_DESIGN.md](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/docs/architecture/DATABASE_DESIGN.md)

---

## 1. Threat Model & Defense-in-Depth Summary (STRIDE)

| Threat Category | Primary Risk Vector in Academic Systems | SCAAMS 2.0 Mitigation Control |
| :--- | :--- | :--- |
| **Spoofing** | Stolen mobile refresh tokens, weak passwords, proxy QR scans, student faking parent link | Argon2id hashing, rotating refresh tokens w/ family reuse revocation, optional TOTP MFA, verified parent invitation tokens, 1-device-per-lecture lock |
| **Tampering** | Modifying locked attendance, self-approving exam marks, changing audit logs, CSV formula injection | Post-lock HOD approval workflow, DB maker-checker `CHECK` constraints, `audit_logs` immutability trigger + `REVOKE UPDATE, DELETE`, CSV neutralization |
| **Repudiation** | Disputed marks edits, unauthorized result withholding, attendance overrides | Immutable `AuditLog` capturing actor, role, `oldValues`/`newValues`, `reason`, `requestId`, `ipAddress`, and `ResultPublicationHistory` |
| **Information Disclosure** | Cross-institution ID guessing (IDOR), withheld exam marks leaked in GPA, parent downloading student files, public S3 URLs | Composite `(institutionId, id)` FKs, 6-stage guard, `isWithheld` response masking, private buckets + 60–300s signed URLs, parent download flag default `false` |
| **Denial of Service** | 9:00 AM QR scan bursts, login brute-force, huge PDF generation blocking Node event loop, giant file uploads | Redis token-bucket rate limiting, BullMQ dedicated worker process for PDF/imports/scans, S3 pre-signed direct uploads w/ size bounds |
| **Elevation of Privilege** | Student tampering `role` DTO, HOD approving own taught subject, Platform Admin browsing student marks | `forbidNonWhitelisted` DTO validation, DB/service conflict-of-interest escalation to Principal, strict `PlatformAdminGuard` boundary |

---

## 2. Cryptographic & Session Controls

1. **Password Security (`Argon2id`):**
   - `@node-rs/argon2`: `memoryCost = 65536` (64 MiB), `timeCost = 3`, `parallelism = 1`.
   - Password reset & verification tokens use 32 cryptographically random bytes (`crypto.randomBytes(32)`), transmitted once via email/URL and persisted strictly as `SHA-256` hashes (`tokenHash`) in `AuthSecurityToken` / `InstitutionInvitation`.
2. **JWT & Session Security:**
   - Access JWT signed with **EdDSA (Ed25519)** or **RS256** asymmetric keys (supporting key rotation via `kid` header), TTL **15 minutes**.
   - Refresh tokens: 256-bit opaque random secrets stored strictly as `SHA-256` hashes in `AuthSession`. Token rotation invalidates old sessions and assigns a shared `tokenFamilyId`; reuse of a rotated token revokes the entire session family immediately.
   - Web sessions stored in `HttpOnly; Secure; SameSite=Lax` (access) and `HttpOnly; Secure; SameSite=Strict` (refresh) cookies.
   - Mobile sessions stored in OS-backed secure enclaves (`Expo SecureStore` / Android Keystore / iOS Keychain), bound to `UserDevice.id`.
3. **CSRF & CORS Protection:**
   - Web clients receive a non-HttpOnly `scaams_csrf` token and must echo it in `X-CSRF-Token` on every state-changing request (`POST`, `PUT`, `PATCH`, `DELETE`), paired with `Origin` / `Referer` header verification against institution/app allowlist.
   - CORS configured strictly via `CORS_ALLOWED_ORIGINS` env var (`credentials: true`, no `*` wildcard with credentials).

---

## 3. Input Validation, API Hardening & SQL Injection Prevention

1. **Global `ValidationPipe`:** `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`, rejecting unknown payload keys (`400 Bad Request`) to eliminate mass-assignment attacks.
2. **HTTP Security Headers (`Helmet`):** Strict `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Strict-Transport-Security` (HSTS `max-age=31536000; includeSubDomains`), disabled `X-Powered-By`.
3. **Rate Limiting (Redis-backed `@nestjs/throttler`):**
   - Global default: `120 req/min` per user/IP.
   - Login / Forgot Password / Resend Verification: `5 req/min` per IP + normalized email key (exponential account lockout at `>= 5` bad passwords).
   - QR Scan (`POST /attendance/scan`): `10 req/min` per student + `60 req/min` per IP (NAT-friendly for shared college Wi-Fi!).
   - File Presign (`POST /files/presign-upload`): `30 req/min` per user.
4. **SQL Injection Prevention:**
   - All standard queries execute via Prisma's parameterized query builder.
   - `$queryRawUnsafe` and `$executeRawUnsafe` are **banned** via ESLint custom rule and CI static check.
   - Complex analytics/reporting queries use Prisma tagged template ``prisma.$queryRaw`...` `` with strongly typed bound parameters only.

---

## 4. Private Object Storage, File Upload Validation & Malware Scanning

1. **Zero Public Buckets & Direct-to-Object-Store Flow:**
   - MinIO (dev) and AWS S3 / Cloudflare R2 (prod) buckets are strictly **private** (`BlockPublicAccess = true`).
   - Backend never buffers uploaded binaries in Node.js heap; clients upload directly via short-lived (`120s`) pre-signed `PUT` URLs constrained by exact `Content-Length` and `Content-Type` headers.
2. **Multi-Stage File Verification Pipeline:**
   - **Stage 1 (Pre-Sign Policy Check):** Enforce `fileCategory`-specific extension & MIME allowlist (e.g., PDF, PNG, JPEG, DOCX, XLSX, ZIP for code assignments; **block** `.exe`, `.bat`, `.sh`, `.js`, `.svg` XSS scripts, `.html`) and max size (`25 MB` default, configurable in `Institution.settings`).
   - **Stage 2 (Post-Upload Content Inspection — BullMQ `files-security`):** Worker streams the uploaded object from S3/MinIO, verifies **magic bytes** (`file-type` library) match `declaredMimeType` (rejects `.exe` renamed to `.pdf`), computes canonical `SHA-256` checksum, and streams bytes into **ClamAV (`clamd`)** via `INSTREAM`.
   - **Stage 3 (Quarantine & Release):**
     - `CLEAN`: sets `scanStatus = 'CLEAN'`, `scannedAt = now()`.
     - `INFECTED`: sets `scanStatus = 'INFECTED'`, deletes or moves object to isolated quarantine prefix, logs security `AuditLog`, and notifies uploader.
3. **Signed Download Authorization:**
   - `GET /api/v1/files/:id/download-url` refuses `scanStatus !== 'CLEAN'`, enforces resource-level ownership/enrollment/parent rules (explicitly blocking `PARENT` download of `SUBMISSION_DOCUMENT` unless `canDownloadSubmissionFiles = true` AND policy allows), and returns a **60–300 second** pre-signed `GET` URL with `ResponseContentDisposition: attachment; filename="..."` (sanitized filename) and `X-Content-Type-Options: nosniff`.

---

## 5. Attendance Risk Signals vs Proof Posture

- **Core Principle:** **GPS coordinates and Wi-Fi BSSID signals are strictly risk signals, never conclusive proof of attendance.**
  - *Why:* Android mock-location apps, browser geolocation overrides, indoor GPS drift (15–50m), randomized MACs, and students sitting just outside a thin classroom wall make location/Wi-Fi unreliable as sole binary truth.
  - *How SCAAMS handles them:*
    1. `LectureSession.requireGeofence` and `requireWifiSignal` default to `false`.
    2. When enabled by institutional policy, the backend computes Haversine `distanceMeters` and computes keyed HMAC-SHA256 (`wifiBssidHmac`, `wifiHmacKeyVersion` via `WIFI_BSSID_HMAC_KEYS`) in memory, discarding the raw MAC without persisting or logging it, matching against `InstitutionWifiAp` and logging the signal outcome in `AttendanceRecord.verificationSignals` and `AttendanceScanAttempt`.
    3. Dynamic short-lived rotating HMAC QR (`5–15s`) + `1-device-per-lecture` partial unique index + student enrollment check provide primary cryptographic & device-uniqueness guarantees, while out-of-range geo/Wi-Fi anomalies raise **soft warning flags** (or configurable policy gates with instant teacher manual override before lock).

---

## 6. Tenant Isolation, Immutable Audits, Encryption & Secrets

1. **Multi-Layer Tenant Isolation:**
   - Composite `(institutionId, id)` unique keys + composite FKs in PostgreSQL prevent cross-tenant child linkage even if application code has a bug.
   - `AsyncLocalStorage` + Prisma Client Extension automatically injects `institutionId` filters on institution-scoped models.
   - Optional PostgreSQL Row-Level Security (`set_config('app.current_institution_id', $1, true)` inside `$transaction`) protects connection pools under PgBouncer.
2. **Audit Logging & Log Redaction:**
   - `audit_logs` is protected by PostgreSQL `BEFORE UPDATE OR DELETE` trigger (`prevent_audit_log_mutation()`) + least-privilege app role lacking `UPDATE`/`DELETE` grants.
   - `AuditSanitizerService` strips `password`, `passwordHash`, `refreshToken`, `tokenHash`, `totpSecret`, `otp`, and raw QR payloads before writing `AuditLog` JSON diffs.
   - Pino HTTP logger configures `redact: ['req.headers.authorization', 'req.headers.cookie', 'req.body.password', 'req.body.refreshToken', 'req.body.token', 'res.headers["set-cookie"]']`.
3. **Encryption & Secret Management:**
   - **In Transit:** TLS 1.3 everywhere (Nginx/Cloudflare -> API; TLS between API/Worker and managed Postgres/Redis/S3).
   - **At Rest:** Database volume + S3/R2 server-side encryption (SSE-S3/KMS); application-level **AES-256-GCM** envelope encryption for `UserMfaFactor.encryptedTotpSecret` and sensitive integration keys using `APP_ENCRYPTION_KEY` rotated via key IDs.
   - **Secrets:** Zero secrets committed to Git; `.env` validated on startup by Zod (`env.schema.ts`); production secrets injected via AWS Secrets Manager / Vault / Doppler / Docker Secrets.
4. **Backup & Disaster Recovery:**
   - PostgreSQL continuous WAL archiving (`pgBackRest` / managed PITR) with encrypted daily snapshots shipped to an isolated S3 backup bucket (target **RPO <= 15 minutes**, **RTO <= 2 hours**); quarterly automated restore verification into staging.

---

## 7. Data Retention, Legal Holds & Indian DPDP Act (2023) Alignment

SCAAMS 2.0 operates for Indian educational institutions and aligns technical controls with India's **Digital Personal Data Protection Act, 2023 (DPDPA)** alongside statutory UGC/AICTE/university record obligations:

1. **Purpose Limitation & Data Minimization:**
   - Attendance GPS coordinates/Wi-Fi BSSID keyed HMACs (`wifiBssidHmac`, `scanLat`, `scanLng` — raw BSSIDs are never persisted or logged) are collected only when session policy requires them, bounded, and governed by short retention or scrubbing rules once the term closes (separable from core attendance presence state).
2. **Notice & Verifiable Parental / Guardian Involvement:**
   - Parent accounts are onboarded only via verified admissions imports or single-use institutional invitation codes (`ParentStudentLink.verificationStatus = VERIFIED`), with granular visibility toggles (`canViewAttendance`, `canViewResults`, `canViewAssignments`, `canDownloadSubmissionFiles`).
3. **Data Principal Rights (Access, Correction & Erasure vs Statutory Retention):**
   - **Access:** Students/Parents retrieve personal dossiers and attendance/result records via scoped `/me` and `/reports/students/:id/performance` APIs.
   - **Correction:** Formal audited workflows exist for attendance (`AttendanceCorrectionRequest`), results (`ResultCorrectionRequest`), and profile updates.
   - **Erasure & Retention Balance:** Under DPDPA, statutory academic transcripts, degrees, and audit trails are retained strictly according to each institution's legally reviewed, institution-configured `RetentionPolicy` (`approvedByUserId`, `approvedAt`) and protected from premature deletion by `LegalHold`s. Any starter/provisional defaults in seed templates are operational placeholders only and must **never** be treated as legally approved retention mandates. When eligible records expire without an active `LegalHold`, `RetentionModule` archives immutable academic records or performs cryptographic PII scrubbing (`email = NULL`, `phone = NULL`, anonymized name tombstones) while preserving referential integrity and `AuditLog` accountability.
