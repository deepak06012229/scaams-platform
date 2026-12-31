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
  ParseEnumPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorCodes, PERMISSIONS } from '@scaams/constants';
import type { AuthenticatedActor } from '@scaams/shared-types';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { CurrentUser, RequirePermissions } from '../../../common/decorators';
import { DomainException } from '../../../common/exceptions/domain.exception';
import { generateUuidV7 } from '../../../common/utils/uuid.util';
import { PrismaService } from '../../../infrastructure/database/prisma.module';
import {
  AuditLogsModule,
  AuditLogsService,
} from '../audit-logs/audit-logs.module';

export enum RetentionDataCategoryParam {
  ACADEMIC_RECORDS = 'ACADEMIC_RECORDS',
  AUDIT_LOGS = 'AUDIT_LOGS',
  SECURITY_LOGIN_EVENTS = 'SECURITY_LOGIN_EVENTS',
  ATTENDANCE_QR_TOKENS = 'ATTENDANCE_QR_TOKENS',
  NOTIFICATIONS = 'NOTIFICATIONS',
  FILE_ASSETS = 'FILE_ASSETS',
  EXAM_RECORDS = 'EXAM_RECORDS',
}

export class UpsertRetentionPolicyDto {
  @ApiProperty({ minimum: 30, example: 365 })
  @Type(() => Number)
  @IsInt()
  @Min(30)
  retentionDays!: number;

  @ApiProperty({
    enum: ['EVENT_CREATED_AT', 'STUDENT_GRADUATION_AT', 'TERM_ENDED_AT'],
  })
  @IsEnum(['EVENT_CREATED_AT', 'STUDENT_GRADUATION_AT', 'TERM_ENDED_AT'])
  retentionAnchor!:
    | 'EVENT_CREATED_AT'
    | 'STUDENT_GRADUATION_AT'
    | 'TERM_ENDED_AT';

  @ApiProperty({
    enum: ['ARCHIVE_COLD_STORAGE', 'PURGE_AFTER_ARCHIVE', 'PURGE_DIRECT'],
  })
  @IsEnum(['ARCHIVE_COLD_STORAGE', 'PURGE_AFTER_ARCHIVE', 'PURGE_DIRECT'])
  archivalAction!:
    | 'ARCHIVE_COLD_STORAGE'
    | 'PURGE_AFTER_ARCHIVE'
    | 'PURGE_DIRECT';

  @ApiProperty({ default: true })
  @IsBoolean()
  isActive!: boolean;
}

export class ListLegalHoldsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({
    enum: [
      'INSTITUTION',
      'DEPARTMENT',
      'STUDENT_PROFILE',
      'ACADEMIC_TERM',
      'RESULT_BATCH',
    ],
  })
  @IsOptional()
  @IsEnum([
    'INSTITUTION',
    'DEPARTMENT',
    'STUDENT_PROFILE',
    'ACADEMIC_TERM',
    'RESULT_BATCH',
  ])
  scopeType?:
    | 'INSTITUTION'
    | 'DEPARTMENT'
    | 'STUDENT_PROFILE'
    | 'ACADEMIC_TERM'
    | 'RESULT_BATCH';
}

export class CreateLegalHoldDto {
  @ApiProperty({ example: 'AICTE Statutory Inspection Preservation Hold' })
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  title!: string;

  @ApiProperty()
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  reason!: string;

  @ApiProperty({
    enum: [
      'INSTITUTION',
      'DEPARTMENT',
      'STUDENT_PROFILE',
      'ACADEMIC_TERM',
      'RESULT_BATCH',
    ],
  })
  @IsEnum([
    'INSTITUTION',
    'DEPARTMENT',
    'STUDENT_PROFILE',
    'ACADEMIC_TERM',
    'RESULT_BATCH',
  ])
  scopeType!:
    | 'INSTITUTION'
    | 'DEPARTMENT'
    | 'STUDENT_PROFILE'
    | 'ACADEMIC_TERM'
    | 'RESULT_BATCH';

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  scopeEntityId?: string;
}

export class ReleaseLegalHoldDto {
  @ApiProperty()
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  releaseReason!: string;
}

@Injectable()
export class RetentionService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
  ) {}

  private async assertOptionalMfaStepUp(actor: AuthenticatedActor) {
    const user = await this.prisma.user.findUnique({
      where: { id: actor.userId },
      select: { mfaEnabled: true },
    });
    if (user?.mfaEnabled) {
      const session = await this.prisma.authSession.findUnique({
        where: { id: actor.sessionId },
        select: { mfaVerifiedAt: true },
      });
      const verifiedRecently =
        session?.mfaVerifiedAt &&
        Date.now() - session.mfaVerifiedAt.getTime() <= 15 * 60 * 1000;
      if (!verifiedRecently) {
        throw new DomainException(
          HttpStatus.FORBIDDEN,
          ErrorCodes.MFA_STEP_UP_REQUIRED,
          'Recent MFA verification is required for retention and legal hold governance actions',
        );
      }
    }
  }

  async listPolicies(institutionId: string) {
    return this.prisma.retentionPolicy.findMany({
      where: { institutionId },
      orderBy: { dataCategory: 'asc' },
    });
  }

  async upsertPolicy(
    actor: AuthenticatedActor,
    category: RetentionDataCategoryParam,
    dto: UpsertRetentionPolicyDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    await this.assertOptionalMfaStepUp(actor);

    if (
      category === RetentionDataCategoryParam.AUDIT_LOGS &&
      dto.archivalAction !== 'ARCHIVE_COLD_STORAGE'
    ) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'AUDIT_LOGS are append-only and can only use ARCHIVE_COLD_STORAGE',
      );
    }

    const now = new Date();
    const policy = await this.prisma.$transaction(async (tx) => {
      const row = await tx.retentionPolicy.upsert({
        where: {
          institutionId_dataCategory: {
            institutionId,
            dataCategory: category,
          },
        },
        update: {
          retentionDays: dto.retentionDays,
          retentionAnchor: dto.retentionAnchor,
          archivalAction: dto.archivalAction,
          isActive: dto.isActive,
          approvedByUserId: actor.userId,
          approvedAt: now,
        },
        create: {
          id: generateUuidV7(),
          institutionId,
          dataCategory: category,
          retentionDays: dto.retentionDays,
          retentionAnchor: dto.retentionAnchor,
          archivalAction: dto.archivalAction,
          isActive: dto.isActive,
          approvedByUserId: actor.userId,
          approvedAt: now,
        },
      });

      await this.auditLogs.record(
        {
          institutionId,
          actorUserId: actor.userId,
          actorRole: actor.roles[0] ?? null,
          action: 'RETENTION_POLICY_UPDATED',
          entityType: 'RetentionPolicy',
          entityId: row.id,
          newValues: {
            dataCategory: category,
            retentionDays: dto.retentionDays,
            archivalAction: dto.archivalAction,
          },
        },
        tx,
      );

      return row;
    });

    return policy;
  }

  async listLegalHolds(institutionId: string, query: ListLegalHoldsQueryDto) {
    return this.prisma.legalHold.findMany({
      where: {
        institutionId,
        ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
        ...(query.scopeType ? { scopeType: query.scopeType } : {}),
      },
      orderBy: { placedAt: 'desc' },
    });
  }

  async createLegalHold(actor: AuthenticatedActor, dto: CreateLegalHoldDto) {
    const institutionId = actor.activeInstitutionId!;
    await this.assertOptionalMfaStepUp(actor);

    if (dto.scopeType !== 'INSTITUTION') {
      if (!dto.scopeEntityId) {
        throw new DomainException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCodes.VALIDATION_ERROR,
          `scopeEntityId is required for ${dto.scopeType} legal holds`,
        );
      }
      if (dto.scopeType === 'DEPARTMENT') {
        const dept = await this.prisma.department.findFirst({
          where: { id: dto.scopeEntityId, institutionId, deletedAt: null },
        });
        if (!dept) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Target department not found',
          );
        }
      } else if (dto.scopeType === 'STUDENT_PROFILE') {
        const stu = await this.prisma.studentProfile.findFirst({
          where: { id: dto.scopeEntityId, institutionId, deletedAt: null },
        });
        if (!stu) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Target student not found',
          );
        }
      } else if (dto.scopeType === 'ACADEMIC_TERM') {
        const term = await this.prisma.academicTerm.findFirst({
          where: { id: dto.scopeEntityId, institutionId },
        });
        if (!term) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Target academic term not found',
          );
        }
      } else if (dto.scopeType === 'RESULT_BATCH') {
        const rb = await this.prisma.resultBatch.findFirst({
          where: { id: dto.scopeEntityId, institutionId },
        });
        if (!rb) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Target result batch not found',
          );
        }
      }
    }

    const hold = await this.prisma.$transaction(async (tx) => {
      const row = await tx.legalHold.create({
        data: {
          id: generateUuidV7(),
          institutionId,
          title: dto.title.trim(),
          reason: dto.reason.trim(),
          scopeType: dto.scopeType,
          scopeEntityId: dto.scopeEntityId ?? null,
          isActive: true,
          placedByUserId: actor.userId,
        },
      });

      await this.auditLogs.record(
        {
          institutionId,
          actorUserId: actor.userId,
          actorRole: actor.roles[0] ?? null,
          action: 'LEGAL_HOLD_PLACED',
          entityType: 'LegalHold',
          entityId: row.id,
          newValues: {
            title: row.title,
            scopeType: row.scopeType,
            scopeEntityId: row.scopeEntityId,
          },
        },
        tx,
      );

      return row;
    });

    return hold;
  }

  async releaseLegalHold(
    actor: AuthenticatedActor,
    holdId: string,
    dto: ReleaseLegalHoldDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    await this.assertOptionalMfaStepUp(actor);

    const existing = await this.prisma.legalHold.findFirst({
      where: { id: holdId, institutionId },
    });
    if (!existing) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Legal hold not found',
      );
    }
    if (!existing.isActive) {
      throw new DomainException(
        HttpStatus.CONFLICT,
        ErrorCodes.CONFLICT_STATE,
        'Legal hold is already released',
      );
    }

    const released = await this.prisma.$transaction(async (tx) => {
      const row = await tx.legalHold.update({
        where: { id: existing.id },
        data: {
          isActive: false,
          releasedByUserId: actor.userId,
          releasedAt: new Date(),
          releaseReason: dto.releaseReason.trim(),
        },
      });

      await this.auditLogs.record(
        {
          institutionId,
          actorUserId: actor.userId,
          actorRole: actor.roles[0] ?? null,
          action: 'LEGAL_HOLD_RELEASED',
          entityType: 'LegalHold',
          entityId: row.id,
          reason: dto.releaseReason.trim(),
        },
        tx,
      );

      return row;
    });

    return released;
  }

  private async countCategoryRecordsBefore(
    institutionId: string,
    category: string,
    cutoff: Date,
  ): Promise<number> {
    switch (category) {
      case 'ACADEMIC_RECORDS':
        return this.prisma.studentEnrollment.count({
          where: { institutionId, createdAt: { lt: cutoff } },
        });
      case 'AUDIT_LOGS':
        return this.prisma.auditLog.count({
          where: { institutionId, createdAt: { lt: cutoff } },
        });
      case 'SECURITY_LOGIN_EVENTS':
        return this.prisma.authSession.count({
          where: { activeInstitutionId: institutionId, createdAt: { lt: cutoff } },
        });
      case 'ATTENDANCE_QR_TOKENS':
        return this.prisma.attendanceQrToken.count({
          where: { institutionId, issuedAt: { lt: cutoff } },
        });
      case 'NOTIFICATIONS':
        return this.prisma.notification.count({
          where: { institutionId, createdAt: { lt: cutoff } },
        });
      case 'FILE_ASSETS':
        return this.prisma.fileAsset.count({
          where: { institutionId, createdAt: { lt: cutoff } },
        });
      case 'EXAM_RECORDS':
        return this.prisma.resultBatch.count({
          where: { institutionId, createdAt: { lt: cutoff } },
        });
      default:
        return 0;
    }
  }

  async runDryCheck(
    institutionId: string,
    actor?: AuthenticatedActor,
  ) {
    const [policies, activeHolds] = await Promise.all([
      this.prisma.retentionPolicy.findMany({
        where: { institutionId, isActive: true },
        orderBy: { dataCategory: 'asc' },
      }),
      this.prisma.legalHold.findMany({
        where: { institutionId, isActive: true },
      }),
    ]);

    const hasInstitutionHold = activeHolds.some(
      (h) => h.scopeType === 'INSTITUTION',
    );
    const nowMs = Date.now();
    const summaryByCategory = [];

    for (const pol of policies) {
      const cutoff = new Date(nowMs - pol.retentionDays * 24 * 60 * 60 * 1000);
      const expiredCount = await this.countCategoryRecordsBefore(
        institutionId,
        pol.dataCategory,
        cutoff,
      );
      const scopedHoldBlocks =
        hasInstitutionHold ||
        (pol.dataCategory === 'ACADEMIC_RECORDS' &&
          activeHolds.some(
            (h) =>
              h.scopeType === 'STUDENT_PROFILE' ||
              h.scopeType === 'DEPARTMENT' ||
              h.scopeType === 'ACADEMIC_TERM',
          )) ||
        (pol.dataCategory === 'EXAM_RECORDS' &&
          activeHolds.some(
            (h) =>
              h.scopeType === 'RESULT_BATCH' || h.scopeType === 'ACADEMIC_TERM',
          ));

      summaryByCategory.push({
        category: pol.dataCategory,
        retentionDays: pol.retentionDays,
        archivalAction: pol.archivalAction,
        cutoffAt: cutoff.toISOString(),
        eligibleCount: scopedHoldBlocks ? 0 : expiredCount,
        blockedCount: scopedHoldBlocks ? expiredCount : 0,
        blockedByLegalHold: scopedHoldBlocks,
      });
    }

    if (actor) {
      await this.auditLogs.record({
        institutionId,
        actorUserId: actor.userId,
        actorRole: actor.roles[0] ?? null,
        action: 'RETENTION_DRY_CHECK_EXECUTED',
        entityType: 'Institution',
        entityId: institutionId,
        newValues: {
          hasInstitutionHold,
          policiesEvaluated: policies.length,
        },
      });
    }

    return {
      blockedByInstitutionHold: hasInstitutionHold,
      activeLegalHoldsCount: activeHolds.length,
      summaryByCategory,
    };
  }
}

@ApiTags('Retention & Legal Holds')
@ApiBearerAuth()
@Controller('retention')
export class RetentionController {
  constructor(
    @Inject(RetentionService)
    private readonly retentionService: RetentionService,
  ) {}

  @Get('policies')
  @RequirePermissions(PERMISSIONS.RETENTION_MANAGE)
  @ApiOperation({ summary: 'List institution data retention policies' })
  listPolicies(@CurrentUser() actor: AuthenticatedActor) {
    return this.retentionService.listPolicies(actor.activeInstitutionId!);
  }

  @Put('policies/:category')
  @RequirePermissions(PERMISSIONS.RETENTION_MANAGE)
  @ApiOperation({ summary: 'Configure retention policy for data category' })
  upsertPolicy(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('category', new ParseEnumPipe(RetentionDataCategoryParam))
    category: RetentionDataCategoryParam,
    @Body() dto: UpsertRetentionPolicyDto,
  ) {
    return this.retentionService.upsertPolicy(actor, category, dto);
  }

  @Get('legal-holds')
  @RequirePermissions(PERMISSIONS.LEGAL_HOLD_MANAGE)
  @ApiOperation({ summary: 'List legal holds blocking data archival or deletion' })
  listLegalHolds(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListLegalHoldsQueryDto,
  ) {
    return this.retentionService.listLegalHolds(
      actor.activeInstitutionId!,
      query,
    );
  }

  @Post('legal-holds')
  @RequirePermissions(PERMISSIONS.LEGAL_HOLD_MANAGE)
  @ApiOperation({ summary: 'Place institutional or scoped legal hold' })
  createLegalHold(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateLegalHoldDto,
  ) {
    return this.retentionService.createLegalHold(actor, dto);
  }

  @Post('legal-holds/:id/release')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.LEGAL_HOLD_MANAGE)
  @ApiOperation({ summary: 'Release legal hold with mandatory audit reason' })
  releaseLegalHold(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id') id: string,
    @Body() dto: ReleaseLegalHoldDto,
  ) {
    return this.retentionService.releaseLegalHold(actor, id, dto);
  }

  @Post('run-dry-check')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.RETENTION_MANAGE)
  @ApiOperation({ summary: 'Dry-run evaluate retention policies against active legal holds' })
  runDryCheck(@CurrentUser() actor: AuthenticatedActor) {
    return this.retentionService.runDryCheck(actor.activeInstitutionId!, actor);
  }
}

@Module({
  imports: [AuditLogsModule],
  controllers: [RetentionController],
  providers: [RetentionService],
  exports: [RetentionService],
})
export class RetentionModule {}
