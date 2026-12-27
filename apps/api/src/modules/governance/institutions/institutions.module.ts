import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Inject,
  Injectable,
  Module,
  Patch,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorCodes, PERMISSIONS } from '@scaams/constants';
import type { AuthenticatedActor } from '@scaams/shared-types';
import { IsObject, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { CurrentUser, RequirePermissions } from '../../../common/decorators';
import { DomainException } from '../../../common/exceptions/domain.exception';
import { PrismaService } from '../../../infrastructure/database/prisma.module';
import { AuditLogsModule, AuditLogsService } from '../audit-logs/audit-logs.module';
import type { Prisma } from '../../../../../../prisma/generated/client';

export class UpdateInstitutionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  branding?: Record<string, unknown>;
}

export class UpdateInstitutionSettingsDto {
  @ApiPropertyOptional()
  @IsObject()
  settings!: Record<string, unknown>;
}

@Injectable()
export class InstitutionsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
  ) {}

  async getCurrentInstitution(institutionId: string) {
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
    return inst;
  }

  async updateInstitution(
    actor: AuthenticatedActor,
    dto: UpdateInstitutionDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const current = await this.getCurrentInstitution(institutionId);
    const updated = await this.prisma.institution.update({
      where: { id: institutionId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.timezone !== undefined ? { timezone: dto.timezone.trim() } : {}),
        ...(dto.branding !== undefined
          ? {
              branding: {
                ...(current.branding as Record<string, unknown>),
                ...dto.branding,
              } as Prisma.InputJsonValue,
            }
          : {}),
      },
    });

    await this.auditLogs.record({
      institutionId,
      actorUserId: actor.userId,
      actorRole: actor.roles[0] ?? 'PRINCIPAL',
      action: 'INSTITUTION_UPDATED',
      entityType: 'Institution',
      entityId: institutionId,
      oldValues: { name: current.name, timezone: current.timezone },
      newValues: { name: updated.name, timezone: updated.timezone },
    });

    return updated;
  }

  async updateSettings(
    actor: AuthenticatedActor,
    dto: UpdateInstitutionSettingsDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const current = await this.getCurrentInstitution(institutionId);
    const merged = {
      ...(current.settings as Record<string, unknown>),
      ...dto.settings,
    };

    const updated = await this.prisma.institution.update({
      where: { id: institutionId },
      data: { settings: merged as Prisma.InputJsonValue },
    });

    await this.auditLogs.record({
      institutionId,
      actorUserId: actor.userId,
      actorRole: actor.roles[0] ?? 'PRINCIPAL',
      action: 'INSTITUTION_SETTINGS_UPDATED',
      entityType: 'Institution',
      entityId: institutionId,
      oldValues: current.settings as Record<string, unknown>,
      newValues: merged,
    });

    return updated;
  }

  async getOnboardingStatus(institutionId: string) {
    const [
      inst,
      departments,
      academicYears,
      academicTerms,
      staffCount,
      studentCount,
      gradingSchemes,
    ] = await Promise.all([
      this.getCurrentInstitution(institutionId),
      this.prisma.department.count({ where: { institutionId, deletedAt: null } }),
      this.prisma.academicYear.count({ where: { institutionId } }),
      this.prisma.academicTerm.count({ where: { institutionId } }),
      this.prisma.staffProfile.count({ where: { institutionId, deletedAt: null } }),
      this.prisma.studentProfile.count({ where: { institutionId, deletedAt: null } }),
      this.prisma.gradingScheme.count({ where: { institutionId, isActive: true } }),
    ]);

    return {
      institutionId,
      onboardingCompletedAt: inst.onboardingCompletedAt,
      steps: {
        hasDepartments: departments > 0,
        hasAcademicYear: academicYears > 0,
        hasAcademicTerms: academicTerms > 0,
        hasStaff: staffCount > 0,
        hasStudents: studentCount > 0,
        hasGradingScheme: gradingSchemes > 0,
      },
      counts: {
        departments,
        academicYears,
        academicTerms,
        staffCount,
        studentCount,
        gradingSchemes,
      },
    };
  }
}

@ApiTags('Institution')
@ApiBearerAuth()
@Controller('institution')
export class InstitutionsController {
  constructor(
    @Inject(InstitutionsService)
    private readonly service: InstitutionsService,
  ) {}

  @Get()
  @RequirePermissions(PERMISSIONS.INSTITUTION_READ)
  @ApiOperation({ summary: 'Get active institution summary, branding, and plan entitlements' })
  getCurrent(@CurrentUser() actor: AuthenticatedActor) {
    return this.service.getCurrentInstitution(actor.activeInstitutionId!);
  }

  @Patch()
  @RequirePermissions(PERMISSIONS.INSTITUTION_MANAGE)
  @ApiOperation({ summary: 'Update institution metadata and branding (Principal)' })
  update(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: UpdateInstitutionDto,
  ) {
    return this.service.updateInstitution(actor, dto);
  }

  @Patch('settings')
  @RequirePermissions(PERMISSIONS.INSTITUTION_SETTINGS_MANAGE)
  @ApiOperation({ summary: 'Update institution policies and settings (Principal)' })
  updateSettings(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: UpdateInstitutionSettingsDto,
  ) {
    return this.service.updateSettings(actor, dto);
  }

  @Get('onboarding-status')
  @RequirePermissions(PERMISSIONS.INSTITUTION_MANAGE)
  @ApiOperation({ summary: 'Check campus onboarding readiness metrics' })
  onboardingStatus(@CurrentUser() actor: AuthenticatedActor) {
    return this.service.getOnboardingStatus(actor.activeInstitutionId!);
  }
}

@Module({
  imports: [AuditLogsModule],
  controllers: [InstitutionsController],
  providers: [InstitutionsService],
  exports: [InstitutionsService],
})
export class InstitutionsModule {}
