import {
  Global,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  Module,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ErrorCodes } from '@scaams/constants';
import Redis from 'ioredis';
import { AppConfigService } from '../../common/config/app-config.module';
import { DomainException } from '../../common/exceptions/domain.exception';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  public readonly client: Redis;

  constructor(
    @Inject(AppConfigService) private readonly config: AppConfigService,
  ) {
    this.client = new Redis({
      host: config.redis.host,
      port: config.redis.port,
      password: config.redis.password || undefined,
      db: config.redis.db,
      lazyConnect: true,
      maxRetriesPerRequest: 3,
      enableReadyCheck: true,
    });
  }

  async onModuleInit(): Promise<void> {
    await this.client.connect();
    await this.ping();
    this.logger.log(
      `Connected to Redis at ${this.config.redis.host}:${this.config.redis.port}`,
    );
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.quit();
  }

  async ping(): Promise<{ latencyMs: number }> {
    const start = Date.now();
    const res = await this.client.ping();
    if (res !== 'PONG') {
      throw new Error(`Unexpected Redis PING response: ${res}`);
    }
    return { latencyMs: Date.now() - start };
  }
}

@Injectable()
export class CacheService {
  constructor(@Inject(RedisService) private readonly redis: RedisService) {}

  private formatKey(
    institutionId: string | null,
    namespace: string,
    key: string,
  ): string {
    const scope = institutionId ? `inst:${institutionId}` : 'platform';
    return `scaams:v1:${scope}:${namespace}:${key}`;
  }

  async getJson<T>(
    institutionId: string | null,
    namespace: string,
    key: string,
  ): Promise<T | null> {
    const raw = await this.redis.client.get(
      this.formatKey(institutionId, namespace, key),
    );
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as T;
  }

  async setJson(
    institutionId: string | null,
    namespace: string,
    key: string,
    value: unknown,
    ttlSeconds: number,
  ): Promise<void> {
    await this.redis.client.set(
      this.formatKey(institutionId, namespace, key),
      JSON.stringify(value),
      'EX',
      ttlSeconds,
    );
  }

  async delete(
    institutionId: string | null,
    namespace: string,
    key: string,
  ): Promise<void> {
    await this.redis.client.del(this.formatKey(institutionId, namespace, key));
  }
}

@Injectable()
export class RateLimitService {
  constructor(@Inject(RedisService) private readonly redis: RedisService) {}

  async assertWithinLimit(params: {
    bucketKey: string;
    limit: number;
    windowSeconds: number;
    message?: string;
  }): Promise<void> {
    const redisKey = `scaams:rl:${params.bucketKey}`;
    const count = await this.redis.client.incr(redisKey);
    if (count === 1) {
      await this.redis.client.expire(redisKey, params.windowSeconds);
    }
    if (count > params.limit) {
      throw new DomainException(
        HttpStatus.TOO_MANY_REQUESTS,
        ErrorCodes.RATE_LIMIT_EXCEEDED,
        params.message ?? 'Too many requests. Please try again later.',
      );
    }
  }
}

@Global()
@Module({
  providers: [RedisService, CacheService, RateLimitService],
  exports: [RedisService, CacheService, RateLimitService],
})
export class RedisModule {}
