import { Global, Inject, Injectable, Logger, Module } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { QUEUES, type QueueName } from '@scaams/constants';
import type { OutboxDispatchPayload } from '@scaams/shared-types';
import { Queue } from 'bullmq';
import { AppConfigService } from '../../common/config/app-config.module';
import { generateUuidV7 } from '../../common/utils/uuid.util';
import type { Prisma } from '../../../../../prisma/generated/client';
import {
  PrismaService,
  type TransactionClient,
} from '../database/prisma.module';

export interface EnqueueOutboxInput {
  institutionId: string | null;
  aggregateType: string;
  aggregateId: string;
  eventType: string;
  queueName: QueueName;
  idempotencyKey: string;
  payload: Record<string, unknown>;
  maxAttempts?: number;
  nextAttemptAt?: Date;
}

interface LockedOutboxRow {
  id: string;
  institution_id: string | null;
  aggregate_type: string;
  aggregate_id: string;
  event_type: string;
  queue_name: string;
  idempotency_key: string;
  payload: Record<string, unknown>;
  attempt_count: number;
  max_attempts: number;
}

@Injectable()
export class OutboxWriterService {
  /**
   * Inserts an OutboxEvent row atomically inside the caller's PostgreSQL transaction.
   * Domain mutations and side-effect messages commit or roll back together.
   */
  async enqueue(tx: TransactionClient, input: EnqueueOutboxInput) {
    return tx.outboxEvent.create({
      data: {
        id: generateUuidV7(),
        institutionId: input.institutionId,
        aggregateType: input.aggregateType,
        aggregateId: input.aggregateId,
        eventType: input.eventType,
        queueName: input.queueName,
        idempotencyKey: input.idempotencyKey,
        payload: input.payload as Prisma.InputJsonValue,
        status: 'PENDING',
        maxAttempts: input.maxAttempts ?? 5,
        nextAttemptAt: input.nextAttemptAt ?? new Date(),
      },
    });
  }
}

@Injectable()
export class OutboxDispatcherService {
  private readonly logger = new Logger(OutboxDispatcherService.name);
  private readonly queues: Map<string, Queue>;
  private isDispatching = false;

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AppConfigService) private readonly config: AppConfigService,
    @InjectQueue(QUEUES.NOTIFICATIONS) notificationsQueue: Queue,
    @InjectQueue(QUEUES.FILES_SECURITY) filesSecurityQueue: Queue,
    @InjectQueue(QUEUES.ATTENDANCE_LIFECYCLE) attendanceQueue: Queue,
    @InjectQueue(QUEUES.REPORTS_EXPORT) reportsQueue: Queue,
    @InjectQueue(QUEUES.BULK_IMPORTS) importsQueue: Queue,
    @InjectQueue(QUEUES.TIMETABLE_SYNC) timetableQueue: Queue,
    @InjectQueue(QUEUES.REMINDERS_ALERTS) remindersQueue: Queue,
    @InjectQueue(QUEUES.RETENTION_ARCHIVAL) retentionQueue: Queue,
  ) {
    this.queues = new Map<string, Queue>([
      [QUEUES.NOTIFICATIONS, notificationsQueue],
      [QUEUES.FILES_SECURITY, filesSecurityQueue],
      [QUEUES.ATTENDANCE_LIFECYCLE, attendanceQueue],
      [QUEUES.REPORTS_EXPORT, reportsQueue],
      [QUEUES.BULK_IMPORTS, importsQueue],
      [QUEUES.TIMETABLE_SYNC, timetableQueue],
      [QUEUES.REMINDERS_ALERTS, remindersQueue],
      [QUEUES.RETENTION_ARCHIVAL, retentionQueue],
    ]);
  }

  /**
   * Relays due PENDING / FAILED_RETRY rows using SELECT ... FOR UPDATE SKIP LOCKED
   * so multiple worker replicas never double-dispatch the same outbox event.
   */
  async dispatchPendingBatch(
    batchSize = this.config.outbox.batchSize,
  ): Promise<{ published: number; retried: number; deadLettered: number }> {
    if (this.isDispatching) {
      return { published: 0, retried: 0, deadLettered: 0 };
    }

    this.isDispatching = true;
    const stats = { published: 0, retried: 0, deadLettered: 0 };

    try {
      const client = await this.prisma.pool.connect();
      try {
        await client.query('BEGIN');
        const { rows } = await client.query<LockedOutboxRow>(
          `SELECT id, institution_id, aggregate_type, aggregate_id, event_type,
                  queue_name, idempotency_key, payload, attempt_count, max_attempts
             FROM outbox_events
            WHERE status IN ('PENDING', 'FAILED_RETRY')
              AND next_attempt_at <= NOW()
            ORDER BY next_attempt_at ASC, created_at ASC
            LIMIT $1
            FOR UPDATE SKIP LOCKED`,
          [batchSize],
        );

        for (const row of rows) {
          const targetQueue = this.queues.get(row.queue_name);
          if (!targetQueue) {
            await client.query(
              `UPDATE outbox_events
                  SET status = 'DEAD_LETTER',
                      attempt_count = attempt_count + 1,
                      last_error = $2,
                      locked_at = NULL
                WHERE id = $1`,
              [row.id, `Unknown BullMQ queue: ${row.queue_name}`],
            );
            stats.deadLettered += 1;
            continue;
          }

          try {
            const jobData: OutboxDispatchPayload = {
              outboxEventId: row.id,
              institutionId: row.institution_id,
              aggregateType: row.aggregate_type,
              aggregateId: row.aggregate_id,
              eventType: row.event_type,
              idempotencyKey: row.idempotency_key,
              payload: row.payload ?? {},
            };

            await targetQueue.add(row.event_type, jobData, {
              jobId: row.idempotency_key.replace(/[^a-zA-Z0-9._-]/g, '_'),
              attempts: 3,
              backoff: { type: 'exponential', delay: 5000 },
            });

            await client.query(
              `UPDATE outbox_events
                  SET status = 'PUBLISHED',
                      published_at = NOW(),
                      locked_at = NULL,
                      last_error = NULL
                WHERE id = $1`,
              [row.id],
            );
            stats.published += 1;
          } catch (err) {
            const nextAttempts = row.attempt_count + 1;
            const isDead = nextAttempts >= row.max_attempts;
            const backoffSeconds = Math.min(600, Math.pow(2, nextAttempts) * 2);
            const message = err instanceof Error ? err.message : String(err);

            await client.query(
              `UPDATE outbox_events
                  SET status = $2::"OutboxEventStatus",
                      attempt_count = $3,
                      next_attempt_at = NOW() + make_interval(secs => $4),
                      locked_at = NULL,
                      last_error = $5
                WHERE id = $1`,
              [
                row.id,
                isDead ? 'DEAD_LETTER' : 'FAILED_RETRY',
                nextAttempts,
                backoffSeconds,
                message.slice(0, 1000),
              ],
            );

            if (isDead) {
              stats.deadLettered += 1;
              this.logger.error(
                `Outbox event ${row.id} (${row.event_type}) exhausted retries -> DEAD_LETTER: ${message}`,
              );
            } else {
              stats.retried += 1;
            }
          }
        }

        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    } finally {
      this.isDispatching = false;
    }

    return stats;
  }
}

@Global()
@Module({
  providers: [OutboxWriterService, OutboxDispatcherService],
  exports: [OutboxWriterService, OutboxDispatcherService],
})
export class OutboxModule {}
