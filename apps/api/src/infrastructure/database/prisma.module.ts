import {
  Global,
  Inject,
  Injectable,
  Logger,
  Module,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '../../../../../prisma/generated/client';
import { AppConfigService } from '../../common/config/app-config.module';
import { TenantContextService } from '../../common/context/request-context';

export type TransactionClient = Prisma.TransactionClient;

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);
  public readonly pool: Pool;

  constructor(
    @Inject(AppConfigService) private readonly config: AppConfigService,
    @Inject(TenantContextService)
    private readonly tenantContext: TenantContextService,
  ) {
    const pool = new Pool({
      connectionString: config.databaseUrl,
      max: config.dbPoolMax,
    });
    const adapter = new PrismaPg(pool);
    super({ adapter });
    this.pool = pool;
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
    await this.ping();
    this.logger.log('Connected to PostgreSQL via PrismaPg adapter');
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
    await this.pool.end();
  }

  async ping(): Promise<{ latencyMs: number }> {
    const start = Date.now();
    await this.pool.query('SELECT 1');
    return { latencyMs: Date.now() - start };
  }

  /**
   * Executes a database transaction and optionally sets transaction-local
   * PostgreSQL session variables (`app.current_institution_id` and
   * `app.current_user_id`) for defense-in-depth RLS & audit attribution.
   */
  async runInTransaction<T>(
    fn: (tx: TransactionClient) => Promise<T>,
    options?: {
      institutionId?: string | null;
      userId?: string | null;
      isolationLevel?: Prisma.TransactionIsolationLevel;
      maxWait?: number;
      timeout?: number;
    },
  ): Promise<T> {
    const store = this.tenantContext.getStore();
    const institutionId =
      options?.institutionId !== undefined
        ? options.institutionId
        : (store?.activeInstitutionId ?? null);
    const userId =
      options?.userId !== undefined ? options.userId : (store?.userId ?? null);

    return this.$transaction(
      async (tx) => {
        if (institutionId) {
          await tx.$executeRaw`SELECT set_config('app.current_institution_id', ${institutionId}, true)`;
        }
        if (userId) {
          await tx.$executeRaw`SELECT set_config('app.current_user_id', ${userId}, true)`;
        }
        return fn(tx);
      },
      {
        isolationLevel: options?.isolationLevel,
        maxWait: options?.maxWait ?? 5000,
        timeout: options?.timeout ?? 10000,
      },
    );
  }
}

@Global()
@Module({
  providers: [TenantContextService, PrismaService],
  exports: [TenantContextService, PrismaService],
})
export class PrismaModule {}
