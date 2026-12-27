import {
  Controller,
  Get,
  Inject,
  Injectable,
  Module,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type InstitutionRoleName,
  PERMISSIONS,
  type PlatformRoleName,
} from '@scaams/constants';
import type { AuthenticatedActor } from '@scaams/shared-types';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import type { Prisma } from '../../../../../../prisma/generated/client';
import { getRequestContext } from '../../../common/context/request-context';
import { CurrentUser, RequirePermissions } from '../../../common/decorators';
import { CursorQueryDto } from '../../../common/dto/pagination-query.dto';
import { generateUuidV7 } from '../../../common/utils/uuid.util';
import {
  PrismaService,
  type TransactionClient,
} from '../../../infrastructure/database/prisma.module';

const SENSITIVE_KEY_PATTERN =
  /password|refresh_?token|token_?hash|totp_?secret|encrypted_?secret|backup_?code|secret|raw_?bssid|otp/i;

export function sanitizeAuditJson(
  value: unknown,
  depth = 0,
): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (depth > 5) {
    return '[TRUNCATED]';
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeAuditJson(item, depth + 1) ?? null);
  }
  if (typeof value === 'object') {
    const out: Record<string, Prisma.InputJsonValue | null> = {};
    for (const [key, val] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = '[REDACTED]';
      } else {
        const sanitized = sanitizeAuditJson(val, depth + 1);
        if (sanitized !== undefined) {
          out[key] = sanitized;
        }
      }
    }
    return out;
  }
  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return value;
  }
  return String(value);
}

export interface RecordAuditInput {
  institutionId?: string | null;
  actorUserId?: string | null;
  actorRole?: InstitutionRoleName | null;
  actorPlatformRole?: PlatformRoleName | null;
  actorType?: 'USER' | 'SYSTEM_JOB' | 'API_KEY';
  action: string;
  entityType: string;
  entityId: string;
  oldValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
  reason?: string | null;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export class AuditLogFilterDto extends CursorQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  action?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  entityType?: string;
}

@Injectable()
export class AuditLogsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
  ) {}

  async record(
    input: RecordAuditInput,
    tx?: TransactionClient,
  ): Promise<void> {
    const db = tx ?? this.prisma;
    const reqCtx = getRequestContext();

    // Enforce chk_audit_role_exclusivity in application layer too
    const actorPlatformRole = input.actorRole
      ? null
      : (input.actorPlatformRole ?? null);

    await db.auditLog.create({
      data: {
        id: generateUuidV7(),
        institutionId: input.institutionId ?? null,
        actorUserId: input.actorUserId ?? reqCtx?.userId ?? null,
        actorRole: input.actorRole ?? null,
        actorPlatformRole,
        actorType: input.actorType ?? 'USER',
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        oldValues: sanitizeAuditJson(input.oldValues),
        newValues: sanitizeAuditJson(input.newValues),
        reason: input.reason ?? null,
        requestId: input.requestId ?? reqCtx?.requestId ?? null,
        ipAddress: input.ipAddress ?? reqCtx?.ipAddress ?? null,
        userAgent: input.userAgent ?? reqCtx?.userAgent ?? null,
      },
    });
  }

  async listInstitutionLogs(
    actor: AuthenticatedActor,
    query: AuditLogFilterDto,
  ) {
    if (!actor.activeInstitutionId) {
      return { items: [], nextCursor: null };
    }

    const isPrincipal = actor.roles.includes('PRINCIPAL');
    const take = query.limit;

    const where: Prisma.AuditLogWhereInput = {
      institutionId: actor.activeInstitutionId,
      ...(query.action ? { action: query.action } : {}),
      ...(query.entityType ? { entityType: query.entityType } : {}),
    };

    if (!isPrincipal) {
      // HODs only inspect non-governance department entity types in their active institution
      where.entityType = query.entityType ?? {
        in: [
          'Department',
          'AcademicClass',
          'Division',
          'Subject',
          'SubjectOffering',
          'StudentProfile',
          'StudentEnrollment',
          'LectureSession',
          'AttendanceCorrectionRequest',
          'ResultBatch',
        ],
      };
    }

    let cursorDate: Date | null = null;
    if (query.cursor) {
      const decoded = Buffer.from(query.cursor, 'base64url').toString('utf8');
      const parsed = new Date(decoded);
      if (!Number.isNaN(parsed.getTime())) {
        cursorDate = parsed;
      }
    }

    if (cursorDate) {
      where.createdAt = { lt: cursorDate };
    }

    const rows = await this.prisma.auditLog.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: take + 1,
      select: {
        id: true,
        institutionId: true,
        actorUserId: true,
        actorRole: true,
        actorPlatformRole: true,
        actorType: true,
        action: true,
        entityType: true,
        entityId: true,
        oldValues: true,
        newValues: true,
        reason: true,
        requestId: true,
        createdAt: true,
      },
    });

    const hasMore = rows.length > take;
    const items = hasMore ? rows.slice(0, take) : rows;
    const last = items[items.length - 1];
    const nextCursor =
      hasMore && last
        ? Buffer.from(last.createdAt.toISOString(), 'utf8').toString('base64url')
        : null;

    return { items, nextCursor };
  }
}

@ApiTags('Audit Logs')
@ApiBearerAuth()
@Controller('audit-logs')
export class AuditLogsController {
  constructor(
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
  ) {}

  @Get()
  @RequirePermissions(
    PERMISSIONS.AUDIT_INSTITUTION_READ,
    PERMISSIONS.AUDIT_DEPARTMENT_READ,
  )
  @ApiOperation({
    summary: 'List immutable institution audit logs (cursor paginated)',
  })
  list(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: AuditLogFilterDto,
  ) {
    return this.auditLogs.listInstitutionLogs(actor, query);
  }
}

@Module({
  controllers: [AuditLogsController],
  providers: [AuditLogsService],
  exports: [AuditLogsService],
})
export class AuditLogsModule {}
