import {
  Controller,
  Get,
  HttpStatus,
  Inject,
  Injectable,
  Module,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ErrorCodes } from '@scaams/constants';
import type {
  HealthDependencyStatus,
  HealthReadinessPayload,
} from '@scaams/shared-types';
import { AppConfigService } from '../../common/config/app-config.module';
import { Public } from '../../common/decorators';
import { DomainException } from '../../common/exceptions/domain.exception';
import { PrismaService } from '../database/prisma.module';
import { RedisService } from '../redis/redis.module';
import { StorageService } from '../storage/storage.module';

@Injectable()
export class HealthService {
  constructor(
    @Inject(AppConfigService) private readonly config: AppConfigService,
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(StorageService) private readonly storage: StorageService,
  ) {}

  live(): { status: 'ok'; service: string; timestamp: string } {
    return {
      status: 'ok',
      service: this.config.appName,
      timestamp: new Date().toISOString(),
    };
  }

  async ready(): Promise<HealthReadinessPayload> {
    const [postgres, redis, storage] = await Promise.all([
      this.probe(() => this.prisma.ping()),
      this.probe(() => this.redis.ping()),
      this.probe(() => this.storage.ping()),
    ]);

    const healthy =
      postgres.status === 'up' &&
      redis.status === 'up' &&
      storage.status === 'up';

    const payload: HealthReadinessPayload = {
      status: healthy ? 'ok' : 'degraded',
      service: this.config.appName,
      environment: this.config.nodeEnv,
      timestamp: new Date().toISOString(),
      dependencies: {
        postgres,
        redis,
        storage,
      },
    };

    if (!healthy) {
      throw new DomainException(
        HttpStatus.SERVICE_UNAVAILABLE,
        ErrorCodes.SERVICE_UNAVAILABLE,
        'One or more critical infrastructure dependencies are unavailable',
        Object.entries(payload.dependencies)
          .filter(([, dep]) => dep.status === 'down')
          .map(([name, dep]) => ({
            field: name,
            message: dep.detail ?? `${name} is unreachable`,
          })),
      );
    }

    return payload;
  }

  private async probe(
    fn: () => Promise<{ latencyMs: number }>,
  ): Promise<HealthDependencyStatus> {
    try {
      const { latencyMs } = await fn();
      return { status: 'up', latencyMs };
    } catch (err) {
      return {
        status: 'down',
        detail: err instanceof Error ? err.message : String(err),
      };
    }
  }
}

@ApiTags('Health')
@Public()
@Controller('health')
export class HealthController {
  constructor(
    @Inject(HealthService) private readonly healthService: HealthService,
  ) {}

  @Get('live')
  @ApiOperation({ summary: 'Liveness probe for HTTP process' })
  live() {
    return this.healthService.live();
  }

  @Get('ready')
  @ApiOperation({
    summary: 'Readiness probe checking PostgreSQL, Redis, and MinIO/S3',
  })
  ready() {
    return this.healthService.ready();
  }
}

@Module({
  controllers: [HealthController],
  providers: [HealthService],
  exports: [HealthService],
})
export class HealthModule {}
