import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Injectable,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import {
  ErrorCodes,
  OUTBOX_TOPICS,
  PERMISSIONS,
  QUEUES,
} from '@scaams/constants';
import type { AuthenticatedActor } from '@scaams/shared-types';
import { SUBDOMAIN_REGEX } from '@scaams/validation';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { AppConfigService } from '../../../common/config/app-config.module';
import {
  CurrentUser,
  PlatformRoute,
  RequirePlatformRole,
} from '../../../common/decorators';
import {
  CursorQueryDto,
  PaginationQueryDto,
} from '../../../common/dto/pagination-query.dto';
import { DomainException } from '../../../common/exceptions/domain.exception';
import { randomTokenHex, sha256Hex } from '../../../common/utils/crypto.util';
import { generateUuidV7 } from '../../../common/utils/uuid.util';
import { PrismaService } from '../../../infrastructure/database/prisma.module';
import { OutboxWriterService } from '../../../infrastructure/outbox/outbox.module';
import {
  AuditLogsModule,
  AuditLogsService,
} from '../audit-logs/audit-logs.module';
import type { Prisma } from '../../../../../../prisma/generated/client';

export class CreateInstitutionDto {
  @ApiProperty({ example: 'MIT-PUNE' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(30)
  code!: string;

  @ApiProperty({ example: 'MIT Engineering College' })
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  name!: string;

  @ApiPropertyOptional({ example: 'mit.edu.in' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @MaxLength(150)
  domain?: string;

  @ApiPropertyOptional({ example: 'mit-pune' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @Matches(SUBDOMAIN_REGEX, {
    message: 'subdomain must contain lowercase letters, digits, or hyphens',
  })
  subdomain?: string;

  @ApiPropertyOptional({ default: 'Asia/Kolkata' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;

  @ApiPropertyOptional({ default: 'FREE_TRIAL' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  planCode?: string;

  @ApiPropertyOptional({ example: 'principal@mit.edu.in' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  principalEmail?: string;

  @ApiPropertyOptional({ description: 'Tenant-specific branding config' })
  @IsOptional()
  @IsObject()
  branding?: Record<string, unknown>;
}

export class UpdateInstitutionStatusDto {
  @ApiProperty({ enum: ['ACTIVE', 'SUSPENDED', 'ARCHIVED'] })
  @IsEnum(['ACTIVE', 'SUSPENDED', 'ARCHIVED'])
  status!: 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class InvitePrincipalDto {
  @ApiProperty()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  email!: string;
}

@Injectable()
export class PlatformAdminService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AppConfigService) private readonly config: AppConfigService,
    @Inject(OutboxWriterService) private readonly outbox: OutboxWriterService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
  ) {}

  async listPlans() {
    return this.prisma.subscriptionPlan.findMany({
      where: { isActive: true },
      orderBy: { maxStudents: 'asc' },
    });
  }

  async createInstitution(
    actor: AuthenticatedActor,
    dto: CreateInstitutionDto,
  ) {
    const planCode = dto.planCode ?? 'FREE_TRIAL';
    const plan = await this.prisma.subscriptionPlan.findUnique({
      where: { code: planCode },
    });
    if (!plan || !plan.isActive) {
      throw new DomainException(
        HttpStatus.BAD_REQUEST,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        `Active subscription plan "${planCode}" was not found`,
      );
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const institutionId = generateUuidV7();
      const institution = await tx.institution.create({
        data: {
          id: institutionId,
          code: dto.code,
          name: dto.name.trim(),
          domain: dto.domain ?? null,
          subdomain: dto.subdomain ?? null,
          timezone: dto.timezone ?? 'Asia/Kolkata',
          status: 'ACTIVE',
          branding: (dto.branding ?? {}) as Prisma.InputJsonValue,
        },
      });

      const trialEndsAt =
        plan.tier === 'FREE_TRIAL'
          ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
          : null;

      const subscription = await tx.institutionSubscription.create({
        data: {
          id: generateUuidV7(),
          institutionId,
          planId: plan.id,
          status: plan.tier === 'FREE_TRIAL' ? 'TRIAL' : 'ACTIVE',
          trialEndsAt,
        },
        include: { plan: true },
      });

      let principalInvite: {
        id: string;
        email: string | null;
        expiresAt: Date;
        tokenPreview?: string;
      } | null = null;

      if (dto.principalEmail) {
        const rawToken = randomTokenHex(32);
        const tokenHash = sha256Hex(rawToken);
        const inviteId = generateUuidV7();
        const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);

        await tx.institutionInvitation.create({
          data: {
            id: inviteId,
            institutionId,
            email: dto.principalEmail,
            intendedRole: 'PRINCIPAL',
            tokenHash,
            status: 'PENDING',
            expiresAt,
            invitedByUserId: actor.userId,
          },
        });

        await this.outbox.enqueue(tx, {
          institutionId,
          aggregateType: 'InstitutionInvitation',
          aggregateId: inviteId,
          eventType: OUTBOX_TOPICS.INVITATION_DISPATCH,
          queueName: QUEUES.NOTIFICATIONS,
          idempotencyKey: `invite:${inviteId}`,
          payload: {
            toEmail: dto.principalEmail,
            subject: `Welcome to ${institution.name} on SCAAMS 2.0 — Activate Principal Account`,
            text: `You have been invited as Principal of ${institution.name}. Accept token: ${rawToken}`,
          },
        });

        principalInvite = {
          id: inviteId,
          email: dto.principalEmail,
          expiresAt,
          ...(this.config.nodeEnv !== 'production'
            ? { tokenPreview: rawToken }
            : {}),
        };
      }

      await this.auditLogs.record(
        {
          institutionId,
          actorUserId: actor.userId,
          actorPlatformRole: 'PLATFORM_ADMIN',
          action: 'PLATFORM_INSTITUTION_CREATED',
          entityType: 'Institution',
          entityId: institutionId,
          newValues: {
            code: institution.code,
            name: institution.name,
            subdomain: institution.subdomain,
            planCode,
            principalEmail: dto.principalEmail ?? null,
          },
        },
        tx,
      );

      return { institution, subscription, principalInvite };
    });

    return result;
  }

  async listInstitutions(query: PaginationQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const where: Prisma.InstitutionWhereInput = {
      deletedAt: null,
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { code: { contains: query.search, mode: 'insensitive' } },
              { subdomain: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, totalItems] = await Promise.all([
      this.prisma.institution.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { createdAt: query.sortOrder },
        include: {
          subscriptions: {
            where: { status: { in: ['TRIAL', 'ACTIVE', 'PAST_DUE'] } },
            take: 1,
            include: { plan: true },
          },
        },
      }),
      this.prisma.institution.count({ where }),
    ]);

    const totalPages = Math.max(1, Math.ceil(totalItems / query.limit));
    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        totalItems,
        totalPages,
        hasNextPage: query.page < totalPages,
        hasPreviousPage: query.page > 1,
      },
    };
  }

  async getInstitutionSummary(institutionId: string) {
    const inst = await this.prisma.institution.findFirst({
      where: { id: institutionId, deletedAt: null },
      include: {
        subscriptions: {
          where: { status: { in: ['TRIAL', 'ACTIVE', 'PAST_DUE'] } },
          take: 1,
          include: { plan: true },
        },
      },
    });
    if (!inst) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Institution not found',
      );
    }

    const [memberCount, deptCount] = await Promise.all([
      this.prisma.institutionMembership.count({
        where: { institutionId, deletedAt: null, status: 'ACTIVE' },
      }),
      this.prisma.department.count({
        where: { institutionId, deletedAt: null },
      }),
    ]);

    return {
      ...inst,
      usageCounts: { activeMembers: memberCount, departments: deptCount },
    };
  }

  async updateInstitutionStatus(
    actor: AuthenticatedActor,
    institutionId: string,
    dto: UpdateInstitutionStatusDto,
  ) {
    const existing = await this.prisma.institution.findFirst({
      where: { id: institutionId, deletedAt: null },
    });
    if (!existing) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Institution not found',
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.institution.update({
        where: { id: institutionId },
        data: { status: dto.status },
      });

      if (dto.status !== 'ACTIVE') {
        await tx.authSession.updateMany({
          where: { activeInstitutionId: institutionId, revokedAt: null },
          data: { revokedAt: new Date(), revocationReason: 'ADMIN_SUSPENDED' },
        });
      }

      await this.auditLogs.record(
        {
          institutionId,
          actorUserId: actor.userId,
          actorPlatformRole: 'PLATFORM_ADMIN',
          action: 'PLATFORM_INSTITUTION_STATUS_UPDATED',
          entityType: 'Institution',
          entityId: institutionId,
          oldValues: { status: existing.status },
          newValues: { status: dto.status },
          reason: dto.reason ?? null,
        },
        tx,
      );

      return next;
    });

    return updated;
  }

  async invitePrincipal(
    actor: AuthenticatedActor,
    institutionId: string,
    dto: InvitePrincipalDto,
  ) {
    const inst = await this.prisma.institution.findFirst({
      where: { id: institutionId, deletedAt: null, status: 'ACTIVE' },
    });
    if (!inst) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Active institution not found',
      );
    }

    const rawToken = randomTokenHex(32);
    const tokenHash = sha256Hex(rawToken);
    const inviteId = generateUuidV7();
    const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);

    await this.prisma.$transaction(async (tx) => {
      await tx.institutionInvitation.create({
        data: {
          id: inviteId,
          institutionId,
          email: dto.email,
          intendedRole: 'PRINCIPAL',
          tokenHash,
          status: 'PENDING',
          expiresAt,
          invitedByUserId: actor.userId,
        },
      });
      await this.outbox.enqueue(tx, {
        institutionId,
        aggregateType: 'InstitutionInvitation',
        aggregateId: inviteId,
        eventType: OUTBOX_TOPICS.INVITATION_DISPATCH,
        queueName: QUEUES.NOTIFICATIONS,
        idempotencyKey: `invite:${inviteId}`,
        payload: {
          toEmail: dto.email,
          subject: `Invitation as Principal — ${inst.name}`,
          text: `Accept token: ${rawToken}`,
        },
      });
      await this.auditLogs.record(
        {
          institutionId,
          actorUserId: actor.userId,
          actorPlatformRole: 'PLATFORM_ADMIN',
          action: 'PLATFORM_PRINCIPAL_INVITED',
          entityType: 'InstitutionInvitation',
          entityId: inviteId,
          newValues: { email: dto.email, intendedRole: 'PRINCIPAL' },
        },
        tx,
      );
    });

    return {
      id: inviteId,
      institutionId,
      email: dto.email,
      intendedRole: 'PRINCIPAL',
      expiresAt,
      ...(this.config.nodeEnv !== 'production' ? { tokenPreview: rawToken } : {}),
    };
  }

  async listPlatformAuditLogs(query: CursorQueryDto) {
    let cursorDate: Date | null = null;
    if (query.cursor) {
      const parsed = new Date(
        Buffer.from(query.cursor, 'base64url').toString('utf8'),
      );
      if (!Number.isNaN(parsed.getTime())) {
        cursorDate = parsed;
      }
    }

    const rows = await this.prisma.auditLog.findMany({
      where: {
        OR: [
          { institutionId: null },
          { actorPlatformRole: 'PLATFORM_ADMIN' },
        ],
        ...(cursorDate ? { createdAt: { lt: cursorDate } } : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
    });

    const hasMore = rows.length > query.limit;
    const items = hasMore ? rows.slice(0, query.limit) : rows;
    const last = items[items.length - 1];
    return {
      items,
      nextCursor:
        hasMore && last
          ? Buffer.from(last.createdAt.toISOString(), 'utf8').toString('base64url')
          : null,
    };
  }
}

@ApiTags('Platform Admin')
@ApiBearerAuth()
@PlatformRoute()
@RequirePlatformRole('PLATFORM_ADMIN')
@Controller('platform')
export class PlatformAdminController {
  constructor(
    @Inject(PlatformAdminService)
    private readonly service: PlatformAdminService,
  ) {}

  @Get('plans')
  @ApiOperation({ summary: 'List active SaaS subscription plans' })
  listPlans() {
    return this.service.listPlans();
  }

  @Post('institutions')
  @ApiOperation({ summary: 'Provision a new tenant institution, subscription, and optional Principal invite' })
  createInstitution(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateInstitutionDto,
  ) {
    return this.service.createInstitution(actor, dto);
  }

  @Get('institutions')
  @ApiOperation({ summary: 'List provisioned tenant institutions (paginated)' })
  listInstitutions(@Query() query: PaginationQueryDto) {
    return this.service.listInstitutions(query);
  }

  @Get('institutions/:id')
  @ApiOperation({ summary: 'Get institution tenancy summary without academic data' })
  getInstitution(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.getInstitutionSummary(id);
  }

  @Patch('institutions/:id/status')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Activate, suspend, or archive an institution tenant' })
  updateStatus(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateInstitutionStatusDto,
  ) {
    return this.service.updateInstitutionStatus(actor, id, dto);
  }

  @Post('institutions/:id/invite-principal')
  @ApiOperation({ summary: 'Invite an initial or replacement Principal for an institution' })
  invitePrincipal(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InvitePrincipalDto,
  ) {
    return this.service.invitePrincipal(actor, id, dto);
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'List platform-governance audit logs' })
  listAuditLogs(@Query() query: CursorQueryDto) {
    return this.service.listPlatformAuditLogs(query);
  }
}

@Module({
  imports: [AuditLogsModule],
  controllers: [PlatformAdminController],
  providers: [PlatformAdminService],
  exports: [PlatformAdminService],
})
export class PlatformAdminModule {}
