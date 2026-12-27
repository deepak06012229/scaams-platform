# SCAAMS 2.0 — Complete Backend Architecture Blueprint

> **Organization:** EditoLabs  
> **System:** SCAAMS 2.0 (Smart Curriculum Activity & Attendance Management System)  
> **Status:** Architecture Blueprint for Human Review (No production code or migrations generated)  
> **Baseline Schema:** [schema.prisma](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/prisma/schema.prisma) | [DATABASE_DESIGN.md](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/docs/architecture/DATABASE_DESIGN.md) | [DATABASE_DECISIONS.md](file:///c:/Users/Deepak/OneDrive/Desktop/scaams-platform/docs/architecture/DATABASE_DECISIONS.md)

---

## 1. Executive Architectural Overview

SCAAMS 2.0 is a multi-institution-ready, centralized academic governance and operations platform built initially for a single engineering college (design target: **1,000+ registered users**, **500 concurrent users** load-testing validation target).

The backend adopts a **Modular Monolith** built on **NestJS + TypeScript + Node.js**, backed by **PostgreSQL 16+** (via **Prisma ORM**) as the sole permanent source of truth, **Redis 7+ + BullMQ** for ephemeral coordination, caching, rate limiting, and asynchronous background jobs, and **S3-compatible private object storage** (**MinIO** in local development; AWS S3 / Cloudflare R2 / compatible provider in production).

### Core Architectural Invariants

1. **PostgreSQL Is the Single Source of Truth:** Zero permanent academic, attendance, assignment, or examination records live exclusively in Redis, memory, or local disk.
2. **PostgreSQL-Backed Transactional Outbox:** Business transactions write domain changes, `AuditLog` entries, and `OutboxEvent` rows **atomically inside the same PostgreSQL transaction**. A dedicated dispatcher in the worker process relays pending `OutboxEvent` rows to BullMQ with retries, `idempotencyKey` deduplication, and dead-letter handling. Never rely solely on post-commit in-memory publishing.
3. **Strict Multi-Institution Isolation:** Every institution-owned entity carries `institution_id`, composite `UNIQUE (institution_id, id)`, composite foreign keys `(institution_id, <parent_id>)`, an `AsyncLocalStorage`-backed Prisma tenant extension, and optional transaction-scoped PostgreSQL Row-Level Security (RLS).
4. **Zero Unverified Formula or Policy Hardcoding:** Grading scales, SGPA/CGPA aggregation rules, geofence/Wi-Fi flags, parent file-download permissions, and retention timelines remain strictly institution-configurable. Provisional retention defaults must never be treated as legally approved requirements.
5. **Separation of Platform vs Institutional Scope:** `PLATFORM_ADMIN` governs platform tenancy (`institutions`, initial `PRINCIPAL` invitations) and receives **zero automatic access** to confidential student/academic data inside an institution unless explicitly granted an institutional membership or audited break-glass authorization.
6. **Logical Modular Monolith Without Premature Distribution:** All 32 domain modules are grouped into 7 cohesive domain clusters inside one NestJS API runtime (`src/main.ts`) plus one separate NestJS BullMQ & Outbox worker runtime (`src/worker.ts`) sharing the same codebase. Kubernetes, microservices, and unnecessary distributed infrastructure are explicitly excluded at this stage.
7. **Immutable Auditability:** Sensitive state transitions, post-lock attendance overrides, result publications/corrections, role grants/revocations, and retention executions append immutable entries to `audit_logs` protected by database triggers and role privileges.

---

## 2. Technology Stack & Justification

| Layer | Approved Technology | Justification & Operational Role |
| :--- | :--- | :--- |
| **Runtime & Language** | Node.js 22 LTS + TypeScript 5.x (`strict: true`) | Shared type safety across DTOs, Prisma client, BullMQ payloads, and OpenAPI schemas. |
| **Backend Framework** | NestJS 10/11 (Express or Fastify adapter; Express default for broad middleware/Multer/Swagger compatibility, Fastify optional if benchmarks dictate) | Enforces clear module boundaries, DI container, Guards, Pipes, Interceptors, Exception Filters, and BullMQ integration. |
| **Primary Database** | PostgreSQL 16+ | Relational integrity, composite FKs, partial unique indexes, `CHECK` constraints, PL/pgSQL triggers, `TIMESTAMPTZ`, `NUMERIC(p,s)`, and RLS. |
| **ORM** | Prisma 7+ (`prisma-client` + `@prisma/adapter-pg` + `prisma.config.ts`) | Type-safe schema modeling (43 existing models + proposed extensions), transactional API, SQL migration control with custom DDL support. |
| **Cache & Ephemeral Store** | Redis 7+ | Rotating QR validation cache, O(1) scan replay guard (`SET NX`), distributed rate limiting, read-through analytics cache, SSE pub/sub. |
| **Background Queues** | BullMQ (`@nestjs/bullmq`) | Durable job queues with backoff retries, scheduled/cron jobs, priorities, concurrency limits, and Dead-Letter Queue visibility. |
| **Object Storage** | S3-compatible API (`@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`), MinIO in dev | Private buckets for assignments, submissions, course materials, event posters, and report exports; short-lived signed URLs bypass Node buffers. |
| **Validation & Docs** | `class-validator` + `class-transformer` + `@nestjs/swagger` (OpenAPI 3.1) | Declarative DTO validation (`whitelist: true`, `forbidNonWhitelisted: true`) generating `/api/v1` Swagger specs directly from DTOs. |
| **Auth & Security** | `@node-rs/argon2` (Argon2id), JWT (`@nestjs/jwt`), HMAC-SHA256, `otplib` (TOTP MFA), `file-type` (magic bytes), ClamAV daemon (`clamd`) | Memory-hard password hashing, short-lived access + rotating refresh tokens, HttpOnly cookies (web), MFA for privileged roles, malware-scanned uploads. |
| **Reporting & Exports** | `pdfkit` / Puppeteer-headless (worker-only) + `csv-stringify` / `csv-parse` | Streaming CSV imports/exports; isolated worker-process PDF generation for transcripts, defaulters, and attendance sheets. |
| **Testing** | Jest, Supertest, Playwright, k6 | Unit, DB integration, tenant isolation, concurrency/QR replay, end-to-end flows, and 500-VU load validation. |
| **Infrastructure** | Docker, Docker Compose, GitHub Actions CI/CD | Reproducible local Postgres 16 + Redis 7 + MinIO + ClamAV + Mailpit stack and straightforward container deployments for API + Worker processes (no Kubernetes or microservices). |

---

## 3. Complete Backend Folder Structure

The codebase sits inside the existing repository root alongside `prisma/` and `docs/` / `documentation/`:

```text
scaams-platform/
├── .github/
│   └── workflows/
│       ├── ci-backend.yml                  # Lint, typecheck, unit, DB integration, E2E
│       ├── security-scan.yml               # Dependency audit, Trivy container scan
│       └── cd-deploy.yml                   # Staging & tagged production release
├── docker/
│   ├── Dockerfile                          # Multi-stage Node 22 build (API + Worker targets)
│   ├── docker-compose.yml                  # Postgres 16, Redis 7, MinIO, ClamAV, Mailpit
│   └── postgres/
│       └── init-roles.sql                  # Least-privilege app DB role + audit protections
├── docs/
│   └── architecture/                       # Existing DB design, ER, RBAC, decisions
├── documentation/
│   └── backend/                            # 10 Backend Architecture Blueprint documents
├── prisma/
│   ├── schema.prisma                       # Prisma schema (unchanged until review approval)
│   ├── prisma.config.ts                    # Prisma 7+ datasource & migration config
│   ├── migrations/                         # Future incremental migrations + companion SQL
│   ├── seed.ts                             # Secure CLI/seed bootstrap (no weak defaults)
│   └── generated/                          # Prisma generated client
├── src/
│   ├── main.ts                             # NestJS HTTP API bootstrap (/api/v1, Swagger, Helmet)
│   ├── worker.ts                           # Dedicated BullMQ Worker bootstrap (no HTTP listener)
│   ├── cli.ts                              # NestJS Commander/CLI (platform bootstrap, ETL, checks)
│   ├── app.module.ts                       # Root API module wiring infrastructure + 32 domain modules
│   ├── worker.module.ts                    # Root Worker module registering BullMQ processors
│   │
│   ├── common/                             # Shared cross-cutting primitives (no domain state)
│   │   ├── config/
│   │   │   ├── env.schema.ts               # Zod environment validation
│   │   │   └── app-config.service.ts
│   │   ├── constants/
│   │   │   ├── error-codes.ts              # Canonical API error codes
│   │   │   ├── permissions.ts              # Canonical permission keys & role mappings
│   │   │   └── queues.ts                   # BullMQ queue names & job identifiers
│   │   ├── context/
│   │   │   ├── request-context.ts          # AsyncLocalStorage (requestId, userId, institutionId, ip)
│   │   │   └── tenant-context.service.ts
│   │   ├── decorators/
│   │   │   ├── current-user.decorator.ts
│   │   │   ├── active-institution.decorator.ts
│   │   │   ├── require-permissions.decorator.ts
│   │   │   ├── require-platform-role.decorator.ts
│   │   │   ├── public.decorator.ts
│   │   │   └── audit-action.decorator.ts
│   │   ├── dto/
│   │   │   ├── pagination-query.dto.ts     # page, limit, sortBy, sortOrder, search
│   │   │   ├── cursor-query.dto.ts         # cursor, limit (for audit logs / notifications)
│   │   │   └── api-response.dto.ts         # Standard envelope & Swagger generics
│   │   ├── exceptions/
│   │   │   ├── domain.exception.ts
│   │   │   └── global-exception.filter.ts  # Maps Prisma P2002/P2003/P2025 & domain errors
│   │   ├── guards/
│   │   │   ├── jwt-auth.guard.ts           # Stage 1: AuthN (Cookie or Bearer JWT)
│   │   │   ├── mfa-step-up.guard.ts        # Optional step-up MFA enforcement
│   │   │   ├── tenant-membership.guard.ts  # Stage 2: Institution & Membership status check
│   │   │   ├── roles-permissions.guard.ts  # Stage 3 & 4: Role + Permission + Policy check
│   │   │   └── platform-admin.guard.ts     # Strict PlatformRoleAssignment check
│   │   ├── interceptors/
│   │   │   ├── request-id.interceptor.ts
│   │   │   ├── response-transform.interceptor.ts
│   │   │   └── logging.interceptor.ts      # Pino structured logs w/ PII/secret redaction
│   │   ├── pipes/
│   │   │   └── global-validation.pipe.ts   # whitelist + forbidNonWhitelisted + transform
│   │   └── utils/
│   │       ├── uuid.util.ts                # UUIDv7 generator
│   │       ├── crypto.util.ts              # SHA-256, HMAC, AES-256-GCM, timingSafeEqual
│   │       ├── date-timezone.util.ts       # UTC <-> institution.timezone helpers
│   │       └── csv.util.ts                 # Formula-injection-safe CSV sanitize & stream
│   │
│   ├── infrastructure/                     # Global technical adapters
│   │   ├── database/
│   │   │   ├── prisma.module.ts
│   │   │   ├── prisma.service.ts           # @prisma/adapter-pg + tenant isolation extension + RLS helper
│   │   │   └── transaction.helper.ts       # Serializable / ReadCommitted retry helpers
│   │   ├── redis/
│   │   │   ├── redis.module.ts
│   │   │   ├── redis.service.ts
│   │   │   └── cache.service.ts            # Namespaced tenant-scoped cache helpers
│   │   ├── queue/
│   │   │   ├── queue.module.ts             # BullMQ connection & queue registrations
│   │   │   └── async-job.service.ts        # Tracks AsyncJobRecord in PostgreSQL
│   │   ├── outbox/
│   │   │   ├── outbox.module.ts            # Transactional Outbox writer + dispatcher
│   │   │   ├── outbox-writer.service.ts    # Atomic tx.outboxEvent.create helper
│   │   │   └── outbox-dispatcher.service.ts# FOR UPDATE SKIP LOCKED -> BullMQ publisher
│   │   ├── storage/
│   │   │   ├── storage.module.ts
│   │   │   ├── storage.service.ts          # S3/MinIO presigned PUT/GET, HeadObject, stream read
│   │   │   └── malware-scanner.service.ts  # Magic-byte validator + ClamAV stream client
│   │   ├── mail/
│   │   │   ├── mail.module.ts
│   │   │   └── mail.service.ts             # SMTP / SES / Resend adapter + Handlebars templates
│   │   ├── push/
│   │   │   ├── push.module.ts
│   │   │   └── expo-push.service.ts        # Expo Push API batching & receipt handler
│   │   └── health/
│   │       ├── health.module.ts
│   │       └── health.controller.ts        # /api/v1/health/live & /api/v1/health/ready
│   │
│   └── modules/                            # 32 Domain Modules grouped into 7 Logical Clusters
│       ├── governance/                     # Cluster 1: Platform, Governance & Audit
│       │   ├── platform-admin/             # 32. PlatformAdminModule
│       │   ├── institutions/               # 3. InstitutionsModule
│       │   ├── audit-logs/                 # 30. AuditLogsModule
│       │   └── retention/                  # 31. RetentionModule
│       ├── identity/                       # Cluster 2: Identity, Memberships & Scoped RBAC
│       │   ├── auth/                       # 1. AuthModule
│       │   ├── users/                      # 2. UsersModule
│       │   ├── memberships/                # 4. MembershipsModule
│       │   └── roles-permissions/          # 5. RolesPermissionsModule
│       ├── academic/                       # Cluster 3: Academic Structure, Curriculum & Scheduling
│       │   ├── departments/                # 6. DepartmentsModule
│       │   ├── academic-years/             # 7. AcademicYearsModule
│       │   ├── academic-terms/             # 8. AcademicTermsModule
│       │   ├── classes/                    # 9. ClassesModule
│       │   ├── divisions/                  # 10. DivisionsModule
│       │   ├── subjects/                   # 11. SubjectsModule
│       │   ├── curriculum/                 # 24. CurriculumModule
│       │   └── timetable/                  # 16. TimetableModule
│       ├── people/                         # Cluster 4: People, Enrollments & Parent Links
│       │   ├── students/                   # 13. StudentsModule
│       │   ├── staff/                      # 14. StaffModule
│       │   ├── enrollments/                # 12. EnrollmentsModule
│       │   └── parents/                    # 15. ParentsModule
│       ├── classroom/                      # Cluster 5: Attendance, Assignments, Resources & Files
│       │   ├── attendance/                 # 17. AttendanceModule
│       │   ├── assignments/                # 18. AssignmentsModule
│       │   ├── resources/                  # 19. ResourcesModule
│       │   └── files/                      # 20. FilesModule
│       ├── assessment/                     # Cluster 6: Grading, Examinations & Results Approval
│       │   ├── grading/                    # 23. GradingModule
│       │   ├── examinations/               # 21. ExaminationsModule
│       │   └── results/                    # 22. ResultsModule
│       └── engagement/                     # Cluster 7: Comms, Activities, Reports & Analytics
│           ├── announcements/              # 25. AnnouncementsModule
│           ├── activities/                 # 26. ActivitiesModule
│           ├── notifications/              # 27. NotificationsModule
│           ├── reports/                    # 28. ReportsModule
│           └── analytics/                  # 29. AnalyticsModule
│
├── test/
│   ├── unit/                               # Pure service & domain rule tests
│   ├── integration/                        # Real Postgres + Redis + MinIO (Testcontainers)
│   ├── e2e/                                # Supertest API & Playwright full-flow suites
│   ├── security/                           # Tenant isolation, RBAC, CSRF, QR replay, SQLi
│   └── load/                               # k6 scripts (500 concurrent users)
├── package.json
├── tsconfig.json
└── nest-cli.json
```

### Standard Internal Layout of Each Domain Module

```text
src/modules/<module-name>/
├── <module-name>.module.ts
├── <module-name>.controller.ts             # Thin HTTP adapter, Swagger decorators, DTOs
├── <module-name>.service.ts                # Business rules, transactions, orchestration
├── <module-name>.policy.ts                 # Resource-level ownership/scope checks (where applicable)
├── dto/
│   ├── create-<entity>.dto.ts
│   ├── update-<entity>.dto.ts
│   ├── query-<entity>.dto.ts
│   └── <entity>-response.dto.ts
├── events/                                 # Typed domain event classes (e.g., ResultPublishedEvent)
├── jobs/                                   # BullMQ processor classes (loaded in worker.module.ts)
└── __tests__/
```

---

## 4. Request Lifecycle & Multi-Tenant Enforcement Pipeline

Every HTTP request under `/api/v1` traverses a deterministic defense-in-depth pipeline:

```text
Client Request (Web Cookie / Mobile Bearer)
  │
  ▼
1. Security Middleware (Helmet headers, Request-ID assignment, CORS, Cookie Parser)
  │
  ▼
2. Global Rate Limiter (ThrottlerGuard backed by Redis; strict tier for /auth & /attendance/scan)
  │
  ▼
3. JwtAuthGuard (Stage 1: AuthN)
   ├─ Extracts JWT from HttpOnly cookie (web) OR Authorization: Bearer (mobile)
   ├─ Verifies signature, expiry, token type, user.status === ACTIVE, session not revoked
   └─ Rejects tokens issued prior to user.passwordChangedAt
  │
  ▼
4. TenantMembershipGuard (Stage 2: Tenant & Membership) — skipped on @Public() & PlatformAdmin routes
   ├─ Resolves activeInstitutionId from AuthSession / X-Institution-Id (must match session/membership)
   ├─ Verifies Institution.status === ACTIVE and InstitutionMembership.status === ACTIVE
   └─ Populates AsyncLocalStorage tenant context (for Prisma tenant extension & AuditLog)
  │
  ▼
5. RolesPermissionsGuard (Stage 3 & 4: Role & Permission)
   ├─ Loads active MembershipRoles (revokedAt IS NULL) — or PlatformRoleAssignment for Platform routes
   └─ Checks @RequirePermissions(...) against canonical RolesPermissionsService + Institution policy
  │
  ▼
6. Global ValidationPipe (whitelist: true, forbidNonWhitelisted: true, transform: true)
  │
  ▼
7. Controller ──▶ Service + Resource Scope Policy (Stage 5 & 6: Ownership + Status Transitions)
   ├─ Verifies record ownership/scope (Dept HOD, SubjectTeacher, Enrolled Student, Verified Parent)
   ├─ Verifies state machine precondition & maker-checker constraints
   ├─ Executes Prisma transaction (optionally setting app.current_institution_id for RLS)
   ├─ Writes AuditLog AND OutboxEvent atomically inside the same transaction
   └─ Worker OutboxDispatcher relays pending OutboxEvent rows to BullMQ (never post-commit memory only)
  │
  ▼
8. ResponseTransformInterceptor (Uniform { success, data, meta, requestId } envelope)
   OR GlobalExceptionFilter (Uniform error payload, zero stack traces in prod, sanitized Prisma errors)
```

---

## 5. Standardized API Conventions

### 5.1 Versioning & Content Type
- **Base Prefix:** `/api/v1` (URI versioning enabled in NestJS via `app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' })`).
- **JSON Encoding:** UTF-8 JSON with ISO-8601 UTC timestamps (`2026-08-15T09:30:00.000Z`).
- **Decimal Serialization:** Marks, credits, SGPA, and CGPA returned as numeric strings or rounded fixed-precision numbers consistently per DTO specification to avoid IEEE-754 precision drift.

### 5.2 Standard Response Envelope
**Single Resource / Mutation:**
```json
{
  "success": true,
  "data": { "id": "0195a3f0-..." },
  "requestId": "req_0195a3f0..."
}
```
**Paginated Collection:**
```json
{
  "success": true,
  "data": [ ... ],
  "meta": {
    "page": 1,
    "limit": 20,
    "totalItems": 142,
    "totalPages": 8,
    "hasNextPage": true,
    "hasPreviousPage": false
  },
  "requestId": "req_0195a3f0..."
}
```
**Error Envelope:**
```json
{
  "success": false,
  "error": {
    "code": "ATTENDANCE_DEVICE_CONFLICT",
    "message": "This device has already been used to mark attendance for this lecture session.",
    "details": null
  },
  "requestId": "req_0195a3f0...",
  "timestamp": "2026-08-15T09:31:12.400Z",
  "path": "/api/v1/attendance/scan"
}
```

---

## 6. Deployment Architecture Diagram

```mermaid
flowchart TB
    subgraph Clients["Client Applications"]
        WEB["Web App (Next.js / Browser)\nHttpOnly Cookies + CSRF"]
        MOB["Android / iOS App (Expo/RN)\nBearer JWT + Rotating Refresh"]
    end

    subgraph Edge["Edge & Ingress"]
        CDN["TLS 1.3 Termination / Reverse Proxy\n(Nginx / Cloudflare / Caddy)\nRate Limit + Body Size Guard"]
    end

    subgraph AppTier["Stateless Application Tier (Docker Containers — Same Codebase)"]
        API["NestJS HTTP API Process\n(src/main.ts — /api/v1 + SSE Streams)"]
        WRK["NestJS Worker & Outbox Dispatcher\n(src/worker.ts — Outbox Relay + BullMQ Processors)"]
    end

    subgraph DataTier["Persistent & Ephemeral Data Tier (Docker Compose / Managed)"]
        PG["PostgreSQL 16+\n(Single Source of Truth + Outbox + Audit Triggers)"]
        RED["Redis 7+\n(BullMQ + QR Cache + Replay Lock + Throttling)"]
        OBJ["S3-Compatible Private Storage\n(MinIO Local / AWS S3 or R2 Prod)"]
        AV["ClamAV Scanner Daemon\n(clamd Socket)"]
    end

    subgraph External["External Gateways & Observability"]
        SMTP["SMTP / Transactional Email"]
        EXPO["Expo Push Notification Service"]
        OBS["Structured Pino Logs + Health Probes + Metrics"]
    end

    WEB --> CDN
    MOB --> CDN
    CDN --> API

    API --> PG
    WRK -- "FOR UPDATE SKIP LOCKED\nOutbox Poll & Job State" --> PG

    API --> RED
    WRK --> RED

    API -.Pre-signed PUT/GET.-> OBJ
    WEB -.Direct Upload/Download.-> OBJ
    MOB -.Direct Upload/Download.-> OBJ
    WRK --> OBJ
    WRK --> AV

    WRK --> SMTP
    WRK --> EXPO
    API --> OBS
    WRK --> OBS
```

---

## 7. Implementation Phases & Dependencies

Do **not** begin coding or generating migrations until this blueprint is reviewed and approved. Once approved, implementation follows a strict dependency order:

| Phase | Scope | Key Modules & Deliverables | Exit Gate / Verification |
| :--- | :--- | :--- | :--- |
| **Phase 0** | Schema Finalization & Infra | Apply approved schema additions to `schema.prisma`, generate initial migration + companion PostgreSQL SQL (`CHECK`s, partial indexes, triggers), Docker Compose (PG16, Redis, MinIO, ClamAV, Mailpit), `PrismaModule`, `RedisModule`, `CommonModule`. | Migration applies cleanly; DB trigger & FK isolation tests pass. |
| **Phase 1** | Identity, Tenancy & RBAC | `AuthModule`, `UsersModule`, `InstitutionsModule`, `MembershipsModule`, `RolesPermissionsModule`, `PlatformAdminModule`, `AuditLogsModule`. | Web cookie + Mobile refresh rotation, MFA step-up, invitation bootstrap, tenant isolation tests pass. |
| **Phase 2** | Academic Master & People | `DepartmentsModule`, `AcademicYearsModule`, `AcademicTermsModule`, `ClassesModule`, `DivisionsModule`, `SubjectsModule`, `CurriculumModule`, `StaffModule`, `StudentsModule`, `EnrollmentsModule`, `ParentsModule`. | Institution onboarding E2E + CSV bulk import + parent verification + offering eligibility tests pass. |
| **Phase 3** | Timetable & Attendance | `TimetableModule`, `AttendanceModule` (Dynamic QR engine, Redis replay protection, risk signals, device exception, pre-lock edits, post-lock HOD/Principal correction workflow). | 500-VU QR concurrency burst, replay rejection, device lock, and post-lock approval tests pass. |
| **Phase 4** | Storage, Resources & Assignments | `FilesModule` (S3/MinIO + magic bytes + ClamAV worker), `ResourcesModule`, `AssignmentsModule` (`AssignmentSubmissionVersion`, grading, parent view limits). | Malware rejection, signed URL expiry, submission versioning, parent file block tests pass. |
| **Phase 5** | Grading, Exams & Results | `GradingModule`, `ExaminationsModule`, `ResultsModule` (component marks, Class/Subject HOD review, Principal conflict escalation, publication history, correction requests, validated SGPA/CGPA). | Maker-checker, Principal escalation, withheld masking, and publication history tests pass. |
| **Phase 6** | Communications & Engagement | `AnnouncementsModule`, `ActivitiesModule`, `NotificationsModule` (In-app SSE, Email, Expo Push, `NotificationPreference` filtering). | Audience targeting, registration waitlists, preference suppression, retry/DLQ tests pass. |
| **Phase 7** | Reporting, Analytics & Governance | `ReportsModule` (CSV/PDF async exports), `AnalyticsModule` (Redis-cached KPIs), `RetentionModule` (`RetentionPolicy`, `LegalHold`, archival jobs). | Legal hold blocking purge, defaulter calculation accuracy, full Playwright E2E + k6 500-VU load sign-off. |
| **Phase 8** | Legacy ETL & Production Cutover | Legacy Flask/SQLite profiling, idempotent ETL script using `legacy_reference`, staging reconciliation report, production hardening. | 100% count & checksum reconciliation sign-off before college go-live. |
