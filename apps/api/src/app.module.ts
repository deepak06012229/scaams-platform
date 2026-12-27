import { Module } from '@nestjs/common';
import { AppConfigModule } from './common/config/app-config.module';
import { AppLoggerModule } from './common/logging/app-logger.module';
import { PrismaModule } from './infrastructure/database/prisma.module';
import { HealthModule } from './infrastructure/health/health.module';
import { MailModule } from './infrastructure/mail/mail.module';
import { OutboxModule } from './infrastructure/outbox/outbox.module';
import { QueueModule } from './infrastructure/queue/queue.module';
import { RedisModule } from './infrastructure/redis/redis.module';
import { StorageModule } from './infrastructure/storage/storage.module';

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
    HealthModule,
  ],
})
export class AppModule {}
