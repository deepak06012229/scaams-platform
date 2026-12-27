import { Global, Inject, Injectable, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { QUEUES, type QueueName } from '@scaams/constants';
import { AppConfigService } from '../../common/config/app-config.module';
import { generateUuidV7 } from '../../common/utils/uuid.util';
import type { AsyncJobType } from '../../../../../prisma/generated/enums';
import { PrismaService } from '../database/prisma.module';

export const ALL_QUEUE_NAMES: QueueName[] = Object.values(QUEUES);

@Injectable()
export class AsyncJobService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async createQueuedJob(params: {
    institutionId: string;
    requestedByUserId: string;
    jobType: AsyncJobType;
    bullJobId?: string;
    inputFileAssetId?: string;
    totalItems?: number;
  }) {
    return this.prisma.asyncJobRecord.create({
      data: {
        id: generateUuidV7(),
        institutionId: params.institutionId,
        requestedByUserId: params.requestedByUserId,
        jobType: params.jobType,
        bullJobId: params.bullJobId,
        status: 'QUEUED',
        inputFileAssetId: params.inputFileAssetId,
        totalItems: params.totalItems ?? 0,
      },
    });
  }
}

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        connection: {
          host: config.redis.host,
          port: config.redis.port,
          password: config.redis.password || undefined,
          db: config.redis.db,
        },
        defaultJobOptions: {
          removeOnComplete: { age: 3600, count: 1000 },
          removeOnFail: { age: 7 * 24 * 3600, count: 5000 },
        },
      }),
    }),
    BullModule.registerQueue(
      ...ALL_QUEUE_NAMES.map((name) => ({ name })),
    ),
  ],
  providers: [AsyncJobService],
  exports: [BullModule, AsyncJobService],
})
export class QueueModule {}
