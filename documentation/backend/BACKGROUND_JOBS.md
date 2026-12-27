# SCAAMS 2.0 — Background Jobs, Queues & Event Processing

> **Organization:** EditoLabs  
> **Runtime:** Dedicated NestJS Worker Process (`src/worker.ts` / `WorkerModule`)  
> **Broker:** Redis 7+ + BullMQ (`@nestjs/bullmq`) | **Permanent State:** PostgreSQL (`AsyncJobRecord`, `NotificationDelivery`, `FileAsset`, `AuditLog`)

---

## 1. Architectural Principles & Transactional Outbox

1. **PostgreSQL Is the Single Source of Truth (Transactional Outbox):** Business transactions never publish critical domain events solely after commit in memory or directly to Redis/BullMQ. Instead, every domain mutation writes its state change, `AuditLog`, and `OutboxEvent` row **atomically inside the same PostgreSQL `$transaction`**.
2. **Reliable Outbox Dispatcher (`OutboxDispatcherService`):** Runs inside `src/worker.ts`, polling `outbox_events` (`WHERE status IN ('PENDING', 'FAILED_RETRY') AND next_attempt_at <= now()`) using `SELECT ... FOR UPDATE SKIP LOCKED` in batches of 100, publishing each event to BullMQ using `jobId = outboxEvent.idempotencyKey`, marking `status = 'PUBLISHED'` (`publishedAt = now()`), retrying transient failures with exponential backoff, and quarantining exhausted rows (`attemptCount >= maxAttempts`) as `DEAD_LETTER` with ops alerting.
3. **Redis Is Ephemeral:** If Redis is flushed or restarted, committed `OutboxEvent`s and `AsyncJobRecord`s in PostgreSQL replay cleanly without lost notifications, missed file scans, or dropped attendance locks.
4. **Isolated Worker Process:** Heavy CPU/IO jobs execute in a separate Docker container (`node dist/worker.js`) sharing the same backend codebase as the API (`src/main.ts`), keeping HTTP latency flat.
5. **Strict Idempotency:** Every job carries a deterministic BullMQ `jobId` (`outbox.idempotencyKey`) and checks PostgreSQL target state before executing.
6. **Institution-Configurable Retention:** Retention sweep timelines are read solely from each institution's configured `RetentionPolicy` rows—provisional defaults are never treated as legally approved requirements.

---

## 2. BullMQ Queue Topology

| Queue Name | Purpose | Concurrency (per Worker) | Default Retries & Backoff |
| :--- | :--- | :---: | :--- |
| `notifications` | Email, Expo Push, SMS delivery + bulk fan-out | `20` | `5` attempts, exponential (`5s`, `25s`, `125s`, `10m`, `30m` + jitter) |
| `files-security` | Magic-byte check, SHA-256 verification, ClamAV scan, orphan cleanup | `8` | `3` attempts, exponential (`10s`, `60s`, `5m`) |
| `attendance-lifecycle` | Auto-lock expired live lectures (`SYSTEM_FINALIZE`), QR token purge | `5` | `4` attempts, exponential (`15s`, `60s`, `5m`, `15m`) |
| `reports-export` | Heavy PDF & CSV generation uploaded to S3/MinIO | `3` (CPU/mem bounded) | `3` attempts, exponential (`30s`, `2m`, `10m`) |
| `bulk-imports` | Validated student/staff CSV ingestion in 50-row transactions | `2` | `1` automatic retry (`30s`), row-level idempotency |
| `timetable-sync` | Materialize `LectureSession` rows from weekly `TimetableSlot`s | `2` | `3` attempts, exponential (`1m`, `5m`, `15m`) |
| `reminders-alerts` | Assignment deadline reminders, low attendance (`<75%`) alerts, scheduled announcements/results | `5` | `3` attempts, exponential (`1m`, `5m`, `15m`) |
| `retention-archival` | Nightly retention sweep, legal hold evaluation, cold archival / purge | `1` (strictly serialized) | `2` attempts, fixed `15m`, alerts Principal/Ops on failure |

---

## 3. Complete Job Specification Catalog

### 3.1 `notifications` Queue

#### Job: `notifications.dispatch_email`
- **Trigger:** Auth tokens (`forgot-password`, `verify-email`, `invitation`), security alerts (`TOKEN_REUSE_DETECTED`, lockout), `NotificationDispatcherService` fan-out.
- **Payload:** `{ institutionId?: UUID, notificationDeliveryId?: UUID, toEmail: string, templateKey: string, variables: Record<string, string | number>, priority: 'HIGH' | 'NORMAL' }`
- **Retry Policy:** 5 attempts, exponential (`5s * 5^(n-1)` + jitter); immediate fail without retry on permanent 550 bounce (`UnrecoverableError`).
- **Idempotency:** If `notificationDeliveryId` provided, checks `NotificationDelivery.status !== 'SENT' && !== 'DELIVERED'` inside conditional update before SMTP call; uses `jobId: email:${notificationDeliveryId}` (or hash of security event).
- **Failure Handling:** Marks `NotificationDelivery.status = 'FAILED'` (or `'BOUNCED'`), saves sanitized `lastError`, increments `attemptCount`.
- **Logging:** Structured JSON `{ jobId, queue, deliveryId, templateKey, providerMessageId, durationMs }` (never logs reset tokens or user email body).

#### Job: `notifications.dispatch_push`
- **Trigger:** `NotificationDispatcherService` when recipient has active trusted `UserDevice.pushToken` and `NotificationPreference.pushEnabled = true`.
- **Payload:** `{ institutionId: UUID, deliveryIds: UUID[], messages: [{ to: string, title: string, body: string, data: { notificationId, eventType, deepLink } }] }` (batched up to 100 per Expo API limit).
- **Retry Policy:** 5 attempts, exponential (`5s`), respects Expo `429 Retry-After`.
- **Idempotency:** `jobId: push:${batchDigest}`; checks `NotificationDelivery.status === 'QUEUED'`.
- **Failure Handling:** Marks invalid `DeviceNotRegistered` tokens as `pushToken = NULL` on `UserDevice` to stop dead retries; logs delivery errors.
- **Logging:** Logs batch size, Expo ticket IDs, invalid token count.

#### Job: `notifications.announcement_fanout` / `notifications.result_published`
- **Trigger:** `Announcement` published (`POST /announcements/:id/publish` or scheduled publish) OR `ResultBatch` published.
- **Payload:** `{ institutionId: UUID, sourceType: 'ANNOUNCEMENT' | 'RESULT_BATCH', sourceId: UUID, batchOffset?: number }`
- **Retry Policy:** 3 attempts, exponential (`10s`).
- **Idempotency:** Queries target recipients in chunks of 200; checks existing `Notification` (`payload->>'sourceId' = sourceId AND recipientUserId = ...`) before inserting so re-runs never spam duplicates.
- **Failure Handling:** Continues partial chunks safely; failed chunk re-enqueued cleanly.
- **Logging:** Logs resolved recipient count, suppressed-by-preference count, chunk progress.

---

### 3.2 `files-security` Queue

#### Job: `files.scan_malware`
- **Trigger:** `POST /api/v1/files/:id/complete`.
- **Payload:** `{ institutionId: UUID, fileAssetId: UUID }`
- **Retry Policy:** 3 attempts (`10s`, `60s`, `5m`); if `clamd` unreachable, retries; if object missing in S3, fails cleanly (`scanStatus = 'FAILED'`).
- **Idempotency:** `jobId: file_scan:${fileAssetId}`; skips if `FileAsset.scanStatus !== 'PENDING'`.
- **Failure Handling:** Sets `FileAsset.scanStatus = 'FAILED'`; if ClamAV detects signature, sets `scanStatus = 'INFECTED'`, deletes/quarantines object from active bucket, writes `AuditLog(FILE_MALWARE_DETECTED)`, notifies uploader.
- **Logging:** Logs `fileAssetId`, `declaredMimeType`, `detectedMimeType`, `sizeBytes`, `scanStatus`, `scanDurationMs`.

#### Job: `files.cleanup_abandoned_uploads`
- **Trigger:** Cron (`0 * * * *` — hourly).
- **Payload:** `{ olderThanMinutes: 60 }`
- **Retry Policy:** 2 attempts (`5m`).
- **Idempotency:** Queries `FileAsset` where `uploadStatus = 'INITIATED'` and `createdAt < now - 60m`; deletes orphan S3 object if present and sets `uploadStatus = 'EXPIRED'`, `deletedAt = now()`.
- **Failure Handling:** Logs orphan keys failing deletion for next hourly pass.
- **Logging:** Summary count of expired upload placeholders.

---

### 3.3 `attendance-lifecycle` Queue

#### Job: `attendance.auto_lock_expired_sessions`
- **Trigger:** Delayed job scheduled when `LectureSession` starts (`delay = (scheduledEndAt + graceMinutes) - now`) + safety-net cron every 10 minutes (`*/10 * * * *`).
- **Payload:** `{ institutionId: UUID, lectureSessionId: UUID }`
- **Retry Policy:** 4 attempts (`15s`).
- **Idempotency:** `jobId: lock_lecture:${lectureSessionId}`; inside transaction checks `SELECT status FROM lecture_sessions WHERE id = ... FOR UPDATE`. If already `LOCKED` or `CANCELLED`, exits immediately as no-op.
- **Failure Handling:** Updates session `ACTIVE -> LOCKED`, executes set-based `INSERT ... ON CONFLICT DO NOTHING` marking unmarked enrolled students `ABSENT` (`SYSTEM_FINALIZE`), writes `AuditLog`.
- **Logging:** Logs `lectureSessionId`, `autoMarkedAbsentCount`.

#### Job: `attendance.cleanup_expired_qr_tokens`
- **Trigger:** Cron (`0 2 * * *` — daily 02:00 UTC) when institution retention for `ATTENDANCE_QR_TOKENS` is active.
- **Payload:** `{ batchSize: 5000 }`
- **Retry Policy:** 2 attempts (`10m`).
- **Idempotency:** Deletes expired tokens older than `retentionDays` (after setting `AttendanceRecord.qrTokenId = NULL` if decoupled per proposed schema fix, respecting `LegalHold`).
- **Failure Handling:** Logs rows deleted per institution in `AuditLog`.
- **Logging:** `{ institutionsProcessed, purgedTokensCount }`.

---

### 3.4 `reports-export` Queue

#### Job: `reports.generate_export`
- **Trigger:** `POST /api/v1/reports/exports` (attendance daily/monthly/semester/defaulters, assignment summary, exam results, student performance dossier).
- **Payload:** `{ institutionId: UUID, asyncJobId: UUID, requestedByUserId: UUID, reportType: string, format: 'CSV' | 'PDF', filters: Record<string, unknown> }`
- **Retry Policy:** 3 attempts (`30s`, `2m`, `10m`).
- **Idempotency:** `jobId: export:${asyncJobId}`; skips if `AsyncJobRecord.status === 'COMPLETED'`.
- **Failure Handling:** Sets `AsyncJobRecord.status = 'FAILED'`, records user-safe error summary, notifies requester.
- **Execution Details:** Re-validates caller's role & department/offering scope at job execution time; streams CSV (with Excel formula injection sanitization) or renders PDF to `/tmp` stream -> uploads directly to private S3 bucket as `FileAsset` (`REPORT_EXPORT`, `scanStatus = 'CLEAN'` internally generated) -> links `fileAssetId` onto `AsyncJobRecord` -> triggers in-app/email notification.
- **Logging:** `{ asyncJobId, reportType, format, rowCount, durationMs }`.

---

### 3.5 `bulk-imports` Queue

#### Job: `imports.process_csv` (`students.csv_import` / `staff.csv_import`)
- **Trigger:** `POST /api/v1/students/import/commit` or `POST /api/v1/staff/import`.
- **Payload:** `{ institutionId: UUID, asyncJobId: UUID, importType: 'STUDENTS' | 'STAFF', stagingFileAssetId: UUID, initiatedByUserId: UUID, sendInvitations: boolean }`
- **Retry Policy:** 1 retry (`30s`), chunked in 50-row transactions so partial progress is deterministic.
- **Idempotency:** `jobId: import:${asyncJobId}`; each row checks natural keys (`admissionNumber`, `employeeCode`, `LOWER(email)`) to skip or upsert deterministically without duplicating users/profiles.
- **Failure Handling:** Captures row-level validation/DB constraint errors into an error report CSV uploaded as a private `FileAsset`, sets `AsyncJobRecord.status = 'PARTIAL_SUCCESS' | 'COMPLETED' | 'FAILED'`, writes summary `AuditLog`.
- **Logging:** `{ asyncJobId, totalRows, successCount, errorCount }`.

---

### 3.6 `timetable-sync` & `reminders-alerts` Queues

#### Job: `timetable.generate_weekly_sessions`
- **Trigger:** Cron (`0 18 * * 0` — Sunday evening) or manual `POST /timetable/generate-sessions`.
- **Payload:** `{ institutionId: UUID, academicTermId: UUID, fromDate: string, toDate: string, divisionId?: UUID }`
- **Retry Policy:** 3 attempts (`1m`).
- **Idempotency:** Checks existing `LectureSession` by `(timetableSlotId, sessionDate)` before creating; skips dates matching `AcademicCalendarEvent` (`blocksRegularLectures = true`) or `TimetableException` (`CANCELLED`).
- **Failure Handling:** Logs skipped/conflicted slots; writes summary `AuditLog`.

#### Job: `assignments.deadline_reminders`
- **Trigger:** Cron (`0 * * * *` — hourly).
- **Payload:** `{ windowHours: 24 }`
- **Retry Policy:** 3 attempts (`1m`).
- **Idempotency:** Targets `PUBLISHED` assignments due within `24h` where reminder not yet dispatched (tracked via `Assignment` flag or Redis/Notification check), notifying only enrolled students without `SUBMITTED`/`GRADED` submissions.

#### Job: `attendance.low_attendance_alerts`
- **Trigger:** Cron (`0 19 * * 5` — Friday evening) or post-session threshold hook.
- **Payload:** `{ institutionId?: UUID, thresholdPct?: number }`
- **Retry Policy:** 3 attempts (`1m`).
- **Idempotency:** Computes term attendance % per enrolled student; sends weekly alert (at most once per 7 days per `(studentProfileId, subjectOfferingId)` checked via Redis/Notification history) to student and `VERIFIED` parents (`canViewAttendance = true`).

#### Job: `results.scheduled_publish` & `announcements.scheduled_publish`
- **Trigger:** Delayed BullMQ job scheduled at `scheduledPublishAt`.
- **Payload:** `{ institutionId: UUID, entityId: UUID, entityType: 'RESULT_BATCH' | 'ANNOUNCEMENT' }`
- **Retry Policy:** 3 attempts (`15s`).
- **Idempotency:** Verifies entity status is still eligible (`APPROVED` for ResultBatch; `SCHEDULED` for Announcement) inside `SELECT ... FOR UPDATE` before publishing and dispatching fan-out.

---

### 3.7 `retention-archival` Queue

#### Job: `retention.daily_sweep`
- **Trigger:** Cron (`0 1 * * *` — daily 01:00 UTC).
- **Payload:** `{ dryRun?: boolean }`
- **Retry Policy:** 2 attempts (`15m`), strictly serialized (`concurrency: 1`).
- **Idempotency:** Evaluates each institution's configured & institution-approved `RetentionPolicy`s (`isActive = true`; timelines remain institution-configurable and provisional defaults are never treated as legally approved requirements). Before touching any record, queries `LegalHold` (`isActive = true`) across `INSTITUTION`, `DEPARTMENT`, `ACADEMIC_TERM`, `RESULT_BATCH`, and `STUDENT_PROFILE` scopes—**any matching active LegalHold skips archival/purge completely**.
- **Execution:**
  - `ARCHIVE_COLD_STORAGE`: Exports expired `ACADEMIC_RECORDS` / `EXAM_RECORDS` JSON/CSV manifest to S3 cold/Glacier-class prefix (`archivedAt = now()`).
  - `PURGE_DIRECT` / `PURGE_AFTER_ARCHIVE`: Purges ephemeral categories (`NOTIFICATIONS`, `ATTENDANCE_QR_TOKENS`, `SECURITY_LOGIN_EVENTS`) or triggers DPDP PII scrubbing on eligible expired accounts, logging exact counts & legal-hold skips into immutable `AuditLog`.
