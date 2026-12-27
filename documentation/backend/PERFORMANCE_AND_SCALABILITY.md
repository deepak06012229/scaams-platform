# SCAAMS 2.0 — Performance & Scalability Engineering

> **Organization:** EditoLabs  
> **Initial Target:** 1,000+ registered users | **Load-Testing Target:** 500 concurrent users (to validate via k6)  
> **Approved Runtime Stack:** Node.js 22 LTS + NestJS API (`src/main.ts`) + Separate Worker (`src/worker.ts`) + PostgreSQL 16+ + Redis 7+ + BullMQ + MinIO/S3 + Docker Compose (No Kubernetes, microservices, or unnecessary distributed infrastructure at this stage)

---

## 1. Workload Characterization & Bottleneck Profile

At an engineering college of 1,000–3,000 students and 100+ staff, load is **spiky, not flat**:
1. **Morning Lecture Burst (09:00–09:05 IST):** 5–10 parallel classrooms scanning rotating QR codes simultaneously (`~80–150 scans/sec`, up to `500` concurrent active mobile/web clients opening sessions and polling).
2. **Result Publication Spike:** 1,000+ students & parents querying `GET /results/students/:id` and downloading grade reports simultaneously when `ResultBatch` publishes.
3. **Assignment Deadline Window (23:45–23:59):** Concurrent file uploads & submission writes.
4. **Heavy Aggregations:** Defaulter reports (`<75%`), semester attendance matrices, and PDF exports scanning tens of thousands of `attendance_records`.

---

## 2. Database Indexing & Query Optimization

### 2.1 Existing Indexes & Proposed Hot-Path Additions
`schema.prisma` already includes strong composite tenant indexes (`@@index([institutionId, ...])`). To sustain sub-50ms p95 queries under 500 concurrent users, add the following hot-path indexes (detailed in `DATABASE_GAP_ANALYSIS.md`):
- **`attendance_records`:** Covering/composite index `(institution_id, student_profile_id, lecture_session_id, status)` for fast semester attendance % aggregation without heap lookups.
- **`lecture_sessions`:** `(institution_id, status, scheduled_end_at)` for auto-lock sweeper and `(institution_id, subject_offering_id, status, session_date)` for denominator counting (`status = 'LOCKED'`).
- **`student_enrollments`:** `(institution_id, academic_term_id, enrollment_status, division_id)` for fast classroom roster resolution during lecture start/lock.
- **`timetable_slots`:** `(institution_id, academic_term_id, day_of_week, is_active)` + conflict-check index on `(institution_id, academic_term_id, day_of_week, staff_profile_id)`.
- **`notifications`:** Partial unread index `(institution_id, recipient_user_id, created_at DESC) WHERE read_at IS NULL` so `GET /notifications/unread-count` stays an index-only O(1) scan.
- **`audit_logs`:** Keyset pagination `(created_at DESC, id DESC)` and `(institution_id, created_at DESC, id DESC)`.
- **`outbox_events`:** Partial dispatcher polling index `(status, next_attempt_at, created_at) WHERE status IN ('PENDING', 'FAILED_RETRY')` so `SELECT ... FOR UPDATE SKIP LOCKED` scans only active pending rows.

### 2.2 Query Optimization Rules
- **Eliminate N+1 Queries:** Prohibit Prisma calls inside `for` loops. Use batched `WHERE id IN (...)`, Prisma `select` projections (never fetching unnecessary `Text`/`Json` columns in list views), and SQL `JOIN` / CTEs for attendance registers and student offering eligibility.
- **Set-Based Auto-Absent on Lock:** Locking a 70-student lecture executes **one** PostgreSQL `INSERT INTO attendance_records (...) SELECT ... LEFT JOIN` instead of 70 individual Prisma inserts.
- **Cursor Pagination on Growing Tables:** `audit_logs` and `notifications` exclusively use keyset/cursor pagination (`WHERE (created_at, id) < ($cursorAt, $cursorId)`), avoiding slow `OFFSET 50000` scans.
- **Single-Roundtrip Attendance Scan:** `POST /attendance/scan` resolves QR token, session state, and enrollment from Redis/indexed single-row queries, executing one transactional `INSERT INTO attendance_records` + `AttendanceScanAttempt`.

---

## 3. Database Connection Pooling (Initial Stage)

- **Prisma + `pg.Pool` Configuration (`@prisma/adapter-pg`):** At the initial stage (single API container + single Worker container in Docker Compose against PostgreSQL 16+), direct `pg.Pool` sizing (`max: 20` on API, `max: 10` on Worker against PostgreSQL `max_connections = 100`) keeps connection overhead minimal without introducing extra network hops or infrastructure complexity.
- **RLS Transaction Safety:** Whenever PostgreSQL Row-Level Security is active inside `$transaction`, always set `set_config('app.current_institution_id', $1, true)` (`is_local = true`) so pooled connections reset cleanly at transaction commit/rollback.
- **Future Scaling Trigger (Deferred):** Introducing PgBouncer or a PostgreSQL read replica is explicitly deferred until multi-replica API scaling or read-heavy reporting measurements prove `pg.Pool` contention.

---

## 4. Redis Caching Strategy

Redis serves **ephemeral acceleration only** — PostgreSQL remains authoritative. Every cache key uses tenant prefix `scaams:v1:{institutionId}:...` and explicit invalidation + bounded TTLs:

| Cache Key Pattern | Cached Data | TTL | Invalidation Trigger |
| :--- | :--- | :---: | :--- |
| `inst:{instId}:settings` | `Institution.settings` & timezone | `15m` | `PATCH /institution/settings` |
| `auth:perm:{instId}:{userId}` | Active `MembershipRole[]` + `headedDepartmentIds` + `staffId`/`studentId` | `5m` | Role grant/revoke, HOD change, membership suspend |
| `auth:jwt_revoked:{jti}` | Logged-out / password-reset access JWT IDs | `<= 15m` (remaining JWT TTL) | Self-expires |
| `qr:active:{sessionId}` | Current & 5s-grace previous QR `tokenHash`, `seq`, `requireGeofence`, `requireWifi`, `offeringId` | `qrRotationSeconds + 15s` | Rotation / session lock / cancel |
| `qr:scan:{sessionId}:{studentId}` | Replay deduplication guard (`SET NX EX`) | `300s` | Self-expires (DB unique index is permanent backstop) |
| `notif:unread:{instId}:{userId}` | Unread notification counter | `60s` | Notification insert / mark read |
| `analytics:{instId}:{hash}` | Institution/Dept KPI aggregates | `120s–300s` | TTL expiry (acceptable eventual consistency for dashboards) |

**Strict Do-Not-Cache Rule:** Never cache unverified parent links, draft/withheld exam results, or signed download URLs in shared keys.

---

## 5. File Storage, Bulk Imports & Background Offloading

- **Zero-Proxy S3 Transfers:** Pre-signed PUT/GET URLs shift 100% of file byte transfer (PDFs, assignments, posters, large exports) directly between Web/Android clients and MinIO/S3, keeping NestJS RSS memory flat (`< 300 MB` per API container).
- **Streaming Imports & Exports:** CSV parsers (`csv-parse`) and writers (`csv-stringify`) process line-by-line streams; bulk student CSV inserts execute in 50-row chunks inside BullMQ `bulk-imports` workers with rate throttling so classroom traffic isn't starved.
- **Worker Concurrency Limits:** `reports-export` runs max 3 concurrent jobs per worker container so headless PDF rendering never OOM-kills the worker.

---

## 6. Monitoring, Observability & Load Testing

### 6.1 Telemetry Stack
- **Structured Logging:** `nestjs-pino` emitting JSON logs with `requestId`, `institutionId`, `userId` (never PII/tokens), `route`, `statusCode`, `durationMs`.
- **Metrics (`/metrics` internal port, protected from public internet):** Prometheus client exposing HTTP latency histograms (`http_request_duration_seconds`), Node event loop lag, Prisma query duration (`> 200ms` slow-query warning log), Redis hit/miss ratio, and BullMQ queue waiting/active/failed counts.
- **Error Tracking:** Sentry SDK capturing uncaught exceptions with scrubbed request bodies.
- **Health Probes:** `GET /api/v1/health/live` (process alive) and `GET /api/v1/health/ready` (Postgres `SELECT 1`, Redis `PING`, S3 bucket head check).

### 6.2 500-Concurrent-User Load Testing SLOs (k6)
Target metrics to **validate** in staging before launch (not assumed capacity guarantees):

| Scenario | Simulated Load | Target p95 Latency | Target p99 Latency | Max Error Rate |
| :--- | :--- | :---: | :---: | :---: |
| **Classroom QR Scan Burst** | 500 VUs, 150 `POST /attendance/scan` req/s burst | `< 120 ms` | `< 250 ms` | `< 0.1%` (excluding intentional conflict tests) |
| **Mixed Dashboard & Feeds** | 500 VUs browsing timetable, notifications, assignments, results | `< 150 ms` | `< 350 ms` | `< 0.1%` |
| **Presign + Upload Complete** | 100 concurrent assignment submission initiations | `< 180 ms` | `< 400 ms` | `< 0.1%` |
| **Analytics & Reports Preview** | 50 concurrent HOD/Principal queries | `< 400 ms` | `< 800 ms` | `< 0.5%` |

### 6.3 Controlled Growth Path (Without Premature Complexity)
1. **Stage 1 (Approved Initial Deployment — Docker Compose):** 1 NestJS API container (`src/main.ts`) + 1 NestJS Worker & Outbox container (`src/worker.ts`) + PostgreSQL 16 + Redis 7 + MinIO (or managed S3) + ClamAV. Zero Kubernetes, zero microservices, zero PgBouncer overhead.
2. **Stage 2 (Measured Scaling Triggers Only):** Scale stateless API or Worker containers vertically/horizontally when CPU/latency telemetry justifies it; introduce PgBouncer or a read replica only if connection count or heavy `ReportsModule` queries show measurable contention—retaining the clean Modular Monolith codebase.
