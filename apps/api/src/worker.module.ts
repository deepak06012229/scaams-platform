import {
  Inject,
  Injectable,
  Logger,
  Module,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { QUEUES, OUTBOX_TOPICS } from '@scaams/constants';
import type { OutboxDispatchPayload } from '@scaams/shared-types';
import type { Job } from 'bullmq';
import { AppConfigModule, AppConfigService } from './common/config/app-config.module';
import { AppLoggerModule } from './common/logging/app-logger.module';
import { PrismaModule } from './infrastructure/database/prisma.module';
import { MailModule, MailService } from './infrastructure/mail/mail.module';
import {
  OutboxDispatcherService,
  OutboxModule,
} from './infrastructure/outbox/outbox.module';
import { QueueModule } from './infrastructure/queue/queue.module';
import { RedisModule, RedisService } from './infrastructure/redis/redis.module';
import { StorageModule } from './infrastructure/storage/storage.module';
import {
  AttendanceModule,
  AttendanceService,
} from './modules/classroom/attendance/attendance.module';
import {
  FilesModule,
  FilesService,
} from './modules/content/files/files.module';
import {
  BulkImportService,
  BulkImportsModule,
} from './modules/people/bulk-imports/bulk-imports.module';

@Processor(QUEUES.NOTIFICATIONS, { concurrency: 10 })
export class NotificationsWorkerProcessor extends WorkerHost {
  private readonly logger = new Logger(NotificationsWorkerProcessor.name);

  constructor(
    @Inject(MailService) private readonly mail: MailService,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {
    super();
  }

  async process(job: Job<OutboxDispatchPayload<Record<string, unknown>>>): Promise<unknown> {
    if (job.name === 'infra.smoke_ping') {
      const markerKey = String(job.data.payload?.markerKey ?? '');
      if (markerKey) {
        await this.redis.client.set(markerKey, 'processed', 'EX', 120);
      }
      return { ok: true, outboxEventId: job.data.outboxEventId };
    }

    if (job.name === 'notifications.dispatch_email') {
      const p = job.data.payload as {
        toEmail?: string;
        subject?: string;
        text?: string;
        html?: string;
      };
      if (!p.toEmail || !p.subject || !p.text) {
        throw new Error(`Invalid dispatch_email payload for job ${job.id}`);
      }
      const res = await this.mail.sendMail({
        to: p.toEmail,
        subject: p.subject,
        text: p.text,
        html: p.html,
      });
      this.logger.log(`Dispatched email job ${job.id} (${res.messageId})`);
      return res;
    }

    this.logger.debug(`Unhandled notification job type "${job.name}" (jobId=${job.id})`);
    return { skipped: true };
  }
}

@Processor(QUEUES.BULK_IMPORTS, { concurrency: 3 })
export class BulkImportsWorkerProcessor extends WorkerHost {
  private readonly logger = new Logger(BulkImportsWorkerProcessor.name);

  constructor(
    @Inject(BulkImportService) private readonly bulkImports: BulkImportService,
  ) {
    super();
  }

  async process(
    job: Job<OutboxDispatchPayload<Record<string, unknown>>>,
  ): Promise<unknown> {
    const asyncJobId = String(job.data.payload?.asyncJobId ?? '');
    if (!asyncJobId) {
      throw new Error(`Missing asyncJobId for bulk import job ${job.id}`);
    }

    if (job.name === 'bulk_import.students') {
      await this.bulkImports.executeStudentImportJob(asyncJobId);
      this.logger.log(`Completed student CSV import job ${asyncJobId}`);
      return { ok: true, asyncJobId };
    }

    if (job.name === 'bulk_import.staff') {
      await this.bulkImports.executeStaffImportJob(asyncJobId);
      this.logger.log(`Completed staff CSV import job ${asyncJobId}`);
      return { ok: true, asyncJobId };
    }

    this.logger.debug(`Unhandled bulk import job type "${job.name}" (jobId=${job.id})`);
    return { skipped: true };
  }
}

@Processor(QUEUES.FILES_SECURITY, { concurrency: 5 })
export class FilesSecurityWorkerProcessor extends WorkerHost {
  private readonly logger = new Logger(FilesSecurityWorkerProcessor.name);

  constructor(@Inject(FilesService) private readonly files: FilesService) {
    super();
  }

  async process(
    job: Job<OutboxDispatchPayload<Record<string, unknown>>>,
  ): Promise<unknown> {
    if (job.name === OUTBOX_TOPICS.FILE_SCAN_MALWARE) {
      const fileAssetId = String(job.data.payload?.fileAssetId ?? '');
      if (!fileAssetId) {
        throw new Error(`Missing fileAssetId for scan job ${job.id}`);
      }
      const res = await this.files.scanFileAsset(fileAssetId);
      this.logger.log(
        `Scanned FileAsset ${fileAssetId} -> ${res?.scanStatus ?? 'MISSING'}`,
      );
      return { ok: true, fileAssetId, scanStatus: res?.scanStatus };
    }
    this.logger.debug(`Unhandled files-security job "${job.name}" (${job.id})`);
    return { skipped: true };
  }
}

@Processor(QUEUES.ATTENDANCE_LIFECYCLE, { concurrency: 5 })
export class AttendanceLifecycleWorkerProcessor extends WorkerHost {
  private readonly logger = new Logger(
    AttendanceLifecycleWorkerProcessor.name,
  );

  constructor(
    @Inject(AttendanceService) private readonly attendance: AttendanceService,
  ) {
    super();
  }

  async process(
    job: Job<OutboxDispatchPayload<Record<string, unknown>>>,
  ): Promise<unknown> {
    if (job.name === OUTBOX_TOPICS.LECTURE_AUTO_LOCK) {
      const institutionId = String(job.data.payload?.institutionId ?? '');
      const lectureSessionId = String(job.data.payload?.lectureSessionId ?? '');
      if (!institutionId || !lectureSessionId) {
        throw new Error(`Invalid auto-lock payload for job ${job.id}`);
      }
      const res = await this.attendance.finalizeAndLockSessionInternal({
        institutionId,
        sessionId: lectureSessionId,
        actorUserId: null,
        actorRole: null,
        finalizeAbsent: true,
      });
      this.logger.log(`Auto-locked lecture session ${lectureSessionId}`);
      return res;
    }
    this.logger.debug(`Unhandled attendance lifecycle job "${job.name}" (${job.id})`);
    return { skipped: true };
  }
}

@Injectable()
export class OutboxPollerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboxPollerService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    @Inject(AppConfigService) private readonly config: AppConfigService,
    @Inject(OutboxDispatcherService)
    private readonly dispatcher: OutboxDispatcherService,
  ) {}

  onModuleInit(): void {
    const interval = this.config.outbox.pollIntervalMs;
    this.timer = setInterval(() => {
      this.dispatcher.dispatchPendingBatch().catch((err: unknown) => {
        this.logger.error(
          `Outbox polling error: ${err instanceof Error ? err.message : String(err)}`,
        );
      });
    }, interval);
    this.logger.log(`Outbox dispatcher polling every ${interval}ms`);
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}

@Module({
  imports: [
    AppConfigModule,
    AppLoggerModule,
    PrismaModule,
    RedisModule,
    QueueModule,
    OutboxModule,
    StorageModule,
    MailModule,
    BulkImportsModule,
    FilesModule,
    AttendanceModule,
  ],
  providers: [
    NotificationsWorkerProcessor,
    BulkImportsWorkerProcessor,
    FilesSecurityWorkerProcessor,
    AttendanceLifecycleWorkerProcessor,
    OutboxPollerService,
  ],
})
export class WorkerModule {}
