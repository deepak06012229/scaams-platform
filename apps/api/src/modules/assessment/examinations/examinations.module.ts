import {
  Body,
  Controller,
  Delete,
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
import { ErrorCodes, PERMISSIONS } from '@scaams/constants';
import type { AuthenticatedActor } from '@scaams/shared-types';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import type { Prisma } from '../../../../../../prisma/generated/client';
import { CurrentUser, RequirePermissions } from '../../../common/decorators';
import {
  PaginationQueryDto,
  buildPaginationMeta,
  resolveSortField,
} from '../../../common/dto/pagination-query.dto';
import { DomainException } from '../../../common/exceptions/domain.exception';
import {
  assertDepartmentScope,
  assertOfferingStaffScope,
} from '../../../common/utils/scope.util';
import { generateUuidV7 } from '../../../common/utils/uuid.util';
import { PrismaService } from '../../../infrastructure/database/prisma.module';
import { SubjectsModule, SubjectsService } from '../../academic/subjects/subjects.module';
import {
  AuditLogsModule,
  AuditLogsService,
} from '../../governance/audit-logs/audit-logs.module';
import {
  EnrollmentsModule,
  EnrollmentsService,
} from '../../people/enrollments/enrollments.module';

export class ListExamCyclesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  academicTermId?: string;

  @ApiPropertyOptional({
    enum: [
      'INTERNAL_ASSESSMENT',
      'MID_TERM',
      'PRACTICAL',
      'END_SEMESTER',
      'CONSOLIDATED',
    ],
  })
  @IsOptional()
  @IsEnum([
    'INTERNAL_ASSESSMENT',
    'MID_TERM',
    'PRACTICAL',
    'END_SEMESTER',
    'CONSOLIDATED',
  ])
  examType?:
    | 'INTERNAL_ASSESSMENT'
    | 'MID_TERM'
    | 'PRACTICAL'
    | 'END_SEMESTER'
    | 'CONSOLIDATED';

  @ApiPropertyOptional({
    enum: [
      'DRAFT',
      'OPEN_FOR_SUBMISSION',
      'UNDER_REVIEW',
      'PUBLISHED',
      'ARCHIVED',
    ],
  })
  @IsOptional()
  @IsEnum([
    'DRAFT',
    'OPEN_FOR_SUBMISSION',
    'UNDER_REVIEW',
    'PUBLISHED',
    'ARCHIVED',
  ])
  status?:
    | 'DRAFT'
    | 'OPEN_FOR_SUBMISSION'
    | 'UNDER_REVIEW'
    | 'PUBLISHED'
    | 'ARCHIVED';
}

export class CreateExamCycleDto {
  @ApiProperty()
  @IsUUID()
  academicTermId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  defaultGradingSchemeId?: string;

  @ApiProperty({ example: 'END_SEM_ODD_2026' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code!: string;

  @ApiProperty({ example: 'End Semester Examination Odd 2026' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @ApiProperty({
    enum: [
      'INTERNAL_ASSESSMENT',
      'MID_TERM',
      'PRACTICAL',
      'END_SEMESTER',
      'CONSOLIDATED',
    ],
  })
  @IsEnum([
    'INTERNAL_ASSESSMENT',
    'MID_TERM',
    'PRACTICAL',
    'END_SEMESTER',
    'CONSOLIDATED',
  ])
  examType!:
    | 'INTERNAL_ASSESSMENT'
    | 'MID_TERM'
    | 'PRACTICAL'
    | 'END_SEMESTER'
    | 'CONSOLIDATED';

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  submissionOpensAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  submissionClosesAt?: string;
}

export class UpdateExamCycleDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  defaultGradingSchemeId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  submissionOpensAt?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  submissionClosesAt?: string | null;
}

export class TransitionExamCycleStatusDto {
  @ApiProperty({
    enum: [
      'DRAFT',
      'OPEN_FOR_SUBMISSION',
      'UNDER_REVIEW',
      'PUBLISHED',
      'ARCHIVED',
    ],
  })
  @IsEnum([
    'DRAFT',
    'OPEN_FOR_SUBMISSION',
    'UNDER_REVIEW',
    'PUBLISHED',
    'ARCHIVED',
  ])
  status!:
    | 'DRAFT'
    | 'OPEN_FOR_SUBMISSION'
    | 'UNDER_REVIEW'
    | 'PUBLISHED'
    | 'ARCHIVED';
}

export class ExamEligibilityQueryDto {
  @ApiProperty()
  @IsUUID()
  subjectOfferingId!: string;
}

export class ListAssessmentComponentsQueryDto {
  @ApiProperty()
  @IsUUID()
  subjectOfferingId!: string;
}

export class CreateAssessmentComponentDto {
  @ApiProperty()
  @IsUUID()
  subjectOfferingId!: string;

  @ApiProperty({
    enum: [
      'INTERNAL',
      'MID_TERM',
      'EXTERNAL',
      'PRACTICAL',
      'ASSIGNMENT',
      'VIVA',
      'PROJECT',
      'OTHER',
    ],
  })
  @IsEnum([
    'INTERNAL',
    'MID_TERM',
    'EXTERNAL',
    'PRACTICAL',
    'ASSIGNMENT',
    'VIVA',
    'PROJECT',
    'OTHER',
  ])
  componentType!:
    | 'INTERNAL'
    | 'MID_TERM'
    | 'EXTERNAL'
    | 'PRACTICAL'
    | 'ASSIGNMENT'
    | 'VIVA'
    | 'PROJECT'
    | 'OTHER';

  @ApiProperty({ example: 'TH_END' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(30)
  code!: string;

  @ApiProperty({ example: 'End Semester Theory' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiProperty({ example: 60 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  maxMarks!: number;

  @ApiProperty({ example: 24 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  minPassingMarks!: number;

  @ApiProperty({ example: 60 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100)
  weightPercentage!: number;

  @ApiProperty({ default: true })
  @IsBoolean()
  isMandatoryToPass!: boolean;

  @ApiProperty({ example: 2, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  displayOrder!: number;
}

export class UpdateAssessmentComponentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  maxMarks?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  minPassingMarks?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100)
  weightPercentage?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isMandatoryToPass?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  displayOrder?: number;
}

const EXAM_CYCLE_SORT_FIELDS = ['code', 'name', 'examType', 'status', 'createdAt'] as const;

const ALLOWED_CYCLE_TRANSITIONS: Record<string, Set<string>> = {
  DRAFT: new Set(['OPEN_FOR_SUBMISSION', 'ARCHIVED']),
  OPEN_FOR_SUBMISSION: new Set(['UNDER_REVIEW', 'PUBLISHED', 'ARCHIVED']),
  UNDER_REVIEW: new Set(['OPEN_FOR_SUBMISSION', 'PUBLISHED', 'ARCHIVED']),
  PUBLISHED: new Set(['UNDER_REVIEW', 'ARCHIVED']),
  ARCHIVED: new Set(),
};

@Injectable()
export class ExaminationsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
    @Inject(SubjectsService) private readonly subjectsService: SubjectsService,
    @Inject(EnrollmentsService)
    private readonly enrollmentsService: EnrollmentsService,
  ) {}

  async listCycles(institutionId: string, query: ListExamCyclesQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const sortBy = resolveSortField(query.sortBy, EXAM_CYCLE_SORT_FIELDS, 'createdAt');
    const where: Prisma.ExamCycleWhereInput = {
      institutionId,
      ...(query.academicTermId ? { academicTermId: query.academicTermId } : {}),
      ...(query.examType ? { examType: query.examType } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.search
        ? {
            OR: [
              { code: { contains: query.search, mode: 'insensitive' } },
              { name: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, totalItems] = await Promise.all([
      this.prisma.examCycle.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { [sortBy]: query.sortOrder },
        include: {
          academicTerm: { select: { id: true, name: true, termType: true } },
          defaultGradingScheme: {
            select: { id: true, code: true, name: true, version: true },
          },
          _count: { select: { resultBatches: true } },
        },
      }),
      this.prisma.examCycle.count({ where }),
    ]);

    return {
      items,
      pagination: buildPaginationMeta(query.page, query.limit, totalItems),
    };
  }

  async createCycle(actor: AuthenticatedActor, dto: CreateExamCycleDto) {
    if (!actor.roles.includes('PRINCIPAL')) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_ROLE,
        'Only Principal can create examination cycles',
      );
    }

    const opensAt = dto.submissionOpensAt
      ? new Date(dto.submissionOpensAt)
      : null;
    const closesAt = dto.submissionClosesAt
      ? new Date(dto.submissionClosesAt)
      : null;
    if (opensAt && closesAt && closesAt <= opensAt) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'submissionClosesAt must be strictly after submissionOpensAt',
      );
    }

    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const term = await tx.academicTerm.findFirst({
          where: { id: dto.academicTermId, institutionId },
        });
        if (!term) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Academic term not found',
          );
        }

        if (dto.defaultGradingSchemeId) {
          const scheme = await tx.gradingScheme.findFirst({
            where: {
              id: dto.defaultGradingSchemeId,
              institutionId,
              isActive: true,
            },
          });
          if (!scheme) {
            throw new DomainException(
              HttpStatus.NOT_FOUND,
              ErrorCodes.RESOURCE_NOT_FOUND,
              'Active grading scheme not found',
            );
          }
        }

        const dup = await tx.examCycle.findFirst({
          where: {
            institutionId,
            academicTermId: term.id,
            code: { equals: dto.code, mode: 'insensitive' },
          },
        });
        if (dup) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.DUPLICATE_IDENTIFIER,
            `Exam cycle code "${dto.code}" already exists in this term`,
          );
        }

        const created = await tx.examCycle.create({
          data: {
            id: generateUuidV7(),
            institutionId,
            academicTermId: term.id,
            defaultGradingSchemeId: dto.defaultGradingSchemeId ?? null,
            code: dto.code,
            name: dto.name,
            examType: dto.examType,
            submissionOpensAt: opensAt,
            submissionClosesAt: closesAt,
            status: 'DRAFT',
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: 'PRINCIPAL',
            action: 'EXAM_CYCLE_CREATED',
            entityType: 'ExamCycle',
            entityId: created.id,
            newValues: {
              code: created.code,
              name: created.name,
              examType: created.examType,
              academicTermId: term.id,
            },
          },
          tx,
        );

        return created;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async updateCycle(
    actor: AuthenticatedActor,
    cycleId: string,
    dto: UpdateExamCycleDto,
  ) {
    if (!actor.roles.includes('PRINCIPAL')) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_ROLE,
        'Only Principal can update examination cycles',
      );
    }

    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.examCycle.findFirst({
          where: { id: cycleId, institutionId },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Examination cycle not found',
          );
        }
        if (existing.status === 'ARCHIVED') {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.CONFLICT_STATE,
            'Archived examination cycles cannot be edited',
          );
        }

        if (dto.defaultGradingSchemeId) {
          const scheme = await tx.gradingScheme.findFirst({
            where: {
              id: dto.defaultGradingSchemeId,
              institutionId,
              isActive: true,
            },
          });
          if (!scheme) {
            throw new DomainException(
              HttpStatus.NOT_FOUND,
              ErrorCodes.RESOURCE_NOT_FOUND,
              'Active grading scheme not found',
            );
          }
        }

        const opensAt =
          dto.submissionOpensAt !== undefined
            ? dto.submissionOpensAt === null
              ? null
              : new Date(dto.submissionOpensAt)
            : existing.submissionOpensAt;
        const closesAt =
          dto.submissionClosesAt !== undefined
            ? dto.submissionClosesAt === null
              ? null
              : new Date(dto.submissionClosesAt)
            : existing.submissionClosesAt;
        if (opensAt && closesAt && closesAt <= opensAt) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'submissionClosesAt must be strictly after submissionOpensAt',
          );
        }

        const updated = await tx.examCycle.update({
          where: { id: cycleId },
          data: {
            ...(dto.defaultGradingSchemeId !== undefined
              ? { defaultGradingSchemeId: dto.defaultGradingSchemeId }
              : {}),
            ...(dto.name !== undefined ? { name: dto.name } : {}),
            submissionOpensAt: opensAt,
            submissionClosesAt: closesAt,
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: 'PRINCIPAL',
            action: 'EXAM_CYCLE_UPDATED',
            entityType: 'ExamCycle',
            entityId: cycleId,
            oldValues: { name: existing.name },
            newValues: { name: updated.name },
          },
          tx,
        );

        return updated;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async transitionStatus(
    actor: AuthenticatedActor,
    cycleId: string,
    dto: TransitionExamCycleStatusDto,
  ) {
    if (!actor.roles.includes('PRINCIPAL')) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_ROLE,
        'Only Principal can transition examination cycle states',
      );
    }

    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.examCycle.findFirst({
          where: { id: cycleId, institutionId },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Examination cycle not found',
          );
        }

        const allowed = ALLOWED_CYCLE_TRANSITIONS[existing.status];
        if (!allowed?.has(dto.status)) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.CONFLICT_STATE,
            `Invalid ExamCycle status transition from ${existing.status} to ${dto.status}`,
          );
        }

        const updated = await tx.examCycle.update({
          where: { id: cycleId },
          data: { status: dto.status },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: 'PRINCIPAL',
            action: 'EXAM_CYCLE_STATUS_CHANGED',
            entityType: 'ExamCycle',
            entityId: cycleId,
            oldValues: { status: existing.status },
            newValues: { status: updated.status },
          },
          tx,
        );

        return updated;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async getExamEligibility(
    actor: AuthenticatedActor,
    cycleId: string,
    query: ExamEligibilityQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const [cycle, offering] = await Promise.all([
      this.prisma.examCycle.findFirst({
        where: { id: cycleId, institutionId },
      }),
      this.prisma.subjectOffering.findFirst({
        where: { id: query.subjectOfferingId, institutionId },
        include: { subject: { select: { id: true, code: true, name: true } } },
      }),
    ]);
    if (!cycle || !offering) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Exam cycle or subject offering not found',
      );
    }
    if (cycle.academicTermId !== offering.academicTermId) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'Subject offering belongs to a different academic term than the exam cycle',
      );
    }

    await assertOfferingStaffScope(this.prisma, actor, offering.id);

    const roster = await this.enrollmentsService.getEnrolledRosterForOffering(
      institutionId,
      offering.id,
    );

    return {
      examCycleId: cycle.id,
      subjectOfferingId: offering.id,
      subject: offering.subject,
      candidates: roster.map((r) => {
        const eligible = r.academicStatus === 'ACTIVE';
        return {
          ...r,
          eligible,
          ineligibleReason: eligible
            ? null
            : `Student academicStatus is ${r.academicStatus}`,
        };
      }),
    };
  }

  async listComponents(
    actor: AuthenticatedActor,
    query: ListAssessmentComponentsQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const rawOff = await this.prisma.subjectOffering.findFirst({
      where: { id: query.subjectOfferingId, institutionId },
      select: { id: true },
    });
    if (!rawOff) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Subject offering not found',
      );
    }

    const visibilityWhere =
      await this.subjectsService.buildOfferingVisibilityWhere(actor);
    const visible = await this.prisma.subjectOffering.findFirst({
      where: { AND: [{ id: query.subjectOfferingId }, visibilityWhere] },
      select: { id: true },
    });
    if (!visible) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Subject offering is outside your visibility scope',
      );
    }

    const rows = await this.prisma.subjectAssessmentComponent.findMany({
      where: { institutionId, subjectOfferingId: query.subjectOfferingId },
      orderBy: [{ displayOrder: 'asc' }, { code: 'asc' }],
    });
    return rows.map((c) => ({
      ...c,
      maxMarks: Number(c.maxMarks),
      minPassingMarks: Number(c.minPassingMarks),
      weightPercentage: Number(c.weightPercentage),
    }));
  }

  async createComponent(
    actor: AuthenticatedActor,
    dto: CreateAssessmentComponentDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    if (dto.minPassingMarks > dto.maxMarks) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'minPassingMarks cannot exceed maxMarks',
      );
    }

    return this.prisma.runInTransaction(
      async (tx) => {
        await assertOfferingStaffScope(tx, actor, dto.subjectOfferingId);

        const existingComponents = await tx.subjectAssessmentComponent.findMany({
          where: { institutionId, subjectOfferingId: dto.subjectOfferingId },
        });
        if (
          existingComponents.some(
            (c) => c.code.toUpperCase() === dto.code.toUpperCase(),
          )
        ) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.DUPLICATE_IDENTIFIER,
            `Assessment component code "${dto.code}" already exists on this offering`,
          );
        }

        const totalWeight = existingComponents.reduce(
          (sum, c) => sum + Number(c.weightPercentage),
          0,
        );
        if (totalWeight + dto.weightPercentage > 100.0001) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.WEIGHT_SUM_EXCEEDS_100,
            `Total component weightPercentage cannot exceed 100% (current=${totalWeight}%, adding=${dto.weightPercentage}%)`,
          );
        }

        const created = await tx.subjectAssessmentComponent.create({
          data: {
            id: generateUuidV7(),
            institutionId,
            subjectOfferingId: dto.subjectOfferingId,
            componentType: dto.componentType,
            code: dto.code,
            name: dto.name,
            maxMarks: dto.maxMarks,
            minPassingMarks: dto.minPassingMarks,
            weightPercentage: dto.weightPercentage,
            isMandatoryToPass: dto.isMandatoryToPass,
            displayOrder: dto.displayOrder,
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'HOD',
            action: 'ASSESSMENT_COMPONENT_CREATED',
            entityType: 'SubjectAssessmentComponent',
            entityId: created.id,
            newValues: {
              subjectOfferingId: dto.subjectOfferingId,
              code: created.code,
              maxMarks: dto.maxMarks,
              weightPercentage: dto.weightPercentage,
            },
          },
          tx,
        );

        return {
          ...created,
          maxMarks: Number(created.maxMarks),
          minPassingMarks: Number(created.minPassingMarks),
          weightPercentage: Number(created.weightPercentage),
        };
      },
      { institutionId, userId: actor.userId },
    );
  }

  async updateComponent(
    actor: AuthenticatedActor,
    componentId: string,
    dto: UpdateAssessmentComponentDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.subjectAssessmentComponent.findFirst({
          where: { id: componentId, institutionId },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Assessment component not found',
          );
        }
        await assertOfferingStaffScope(tx, actor, existing.subjectOfferingId);

        const nextMax = dto.maxMarks ?? Number(existing.maxMarks);
        const nextMinPass =
          dto.minPassingMarks ?? Number(existing.minPassingMarks);
        if (nextMinPass > nextMax) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'minPassingMarks cannot exceed maxMarks',
          );
        }

        if (dto.maxMarks !== undefined && dto.maxMarks < Number(existing.maxMarks)) {
          const higherMark = await tx.studentComponentMark.findFirst({
            where: {
              institutionId,
              assessmentComponentId: componentId,
              marksObtained: { gt: dto.maxMarks },
            },
          });
          if (higherMark) {
            throw new DomainException(
              HttpStatus.CONFLICT,
              ErrorCodes.CONFLICT_STATE,
              `Cannot lower component maxMarks (${dto.maxMarks}) below existing awarded student marks`,
            );
          }
        }

        if (dto.weightPercentage !== undefined) {
          const peers = await tx.subjectAssessmentComponent.findMany({
            where: {
              institutionId,
              subjectOfferingId: existing.subjectOfferingId,
              id: { not: componentId },
            },
          });
          const otherWeight = peers.reduce(
            (sum, c) => sum + Number(c.weightPercentage),
            0,
          );
          if (otherWeight + dto.weightPercentage > 100.0001) {
            throw new DomainException(
              HttpStatus.UNPROCESSABLE_ENTITY,
              ErrorCodes.WEIGHT_SUM_EXCEEDS_100,
              `Total component weightPercentage cannot exceed 100%`,
            );
          }
        }

        const updated = await tx.subjectAssessmentComponent.update({
          where: { id: componentId },
          data: {
            ...(dto.name !== undefined ? { name: dto.name } : {}),
            ...(dto.maxMarks !== undefined ? { maxMarks: dto.maxMarks } : {}),
            ...(dto.minPassingMarks !== undefined
              ? { minPassingMarks: dto.minPassingMarks }
              : {}),
            ...(dto.weightPercentage !== undefined
              ? { weightPercentage: dto.weightPercentage }
              : {}),
            ...(dto.isMandatoryToPass !== undefined
              ? { isMandatoryToPass: dto.isMandatoryToPass }
              : {}),
            ...(dto.displayOrder !== undefined
              ? { displayOrder: dto.displayOrder }
              : {}),
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'HOD',
            action: 'ASSESSMENT_COMPONENT_UPDATED',
            entityType: 'SubjectAssessmentComponent',
            entityId: componentId,
            newValues: {
              maxMarks: Number(updated.maxMarks),
              weightPercentage: Number(updated.weightPercentage),
            },
          },
          tx,
        );

        return {
          ...updated,
          maxMarks: Number(updated.maxMarks),
          minPassingMarks: Number(updated.minPassingMarks),
          weightPercentage: Number(updated.weightPercentage),
        };
      },
      { institutionId, userId: actor.userId },
    );
  }

  async deleteComponent(actor: AuthenticatedActor, componentId: string) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.subjectAssessmentComponent.findFirst({
          where: { id: componentId, institutionId },
          include: {
            subjectOffering: {
              include: {
                subject: { select: { departmentId: true } },
                academicClass: { select: { departmentId: true } },
              },
            },
            _count: { select: { componentMarks: true } },
          },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Assessment component not found',
          );
        }

        assertDepartmentScope(actor, [
          existing.subjectOffering.subject.departmentId,
          existing.subjectOffering.academicClass?.departmentId,
        ]);

        if (existing._count.componentMarks > 0) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.RESOURCE_IN_USE,
            'Cannot delete assessment component with recorded student marks',
          );
        }

        await tx.subjectAssessmentComponent.delete({
          where: { id: componentId },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'HOD',
            action: 'ASSESSMENT_COMPONENT_DELETED',
            entityType: 'SubjectAssessmentComponent',
            entityId: componentId,
            oldValues: { code: existing.code, name: existing.name },
          },
          tx,
        );

        return { deleted: true };
      },
      { institutionId, userId: actor.userId },
    );
  }
}

@ApiTags('Examinations & Assessment Components')
@ApiBearerAuth()
@Controller()
export class ExaminationsController {
  constructor(
    @Inject(ExaminationsService) private readonly service: ExaminationsService,
  ) {}

  @Get('exam-cycles')
  @RequirePermissions(PERMISSIONS.EXAM_CYCLE_READ)
  @ApiOperation({ summary: 'List institution examination cycles' })
  listCycles(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListExamCyclesQueryDto,
  ) {
    return this.service.listCycles(actor.activeInstitutionId!, query);
  }

  @Post('exam-cycles')
  @RequirePermissions(PERMISSIONS.EXAM_CYCLE_MANAGE)
  @ApiOperation({ summary: 'Create examination cycle (Principal only)' })
  createCycle(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateExamCycleDto,
  ) {
    return this.service.createCycle(actor, dto);
  }

  @Patch('exam-cycles/:id')
  @RequirePermissions(PERMISSIONS.EXAM_CYCLE_MANAGE)
  @ApiOperation({ summary: 'Update examination cycle dates or scheme' })
  updateCycle(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateExamCycleDto,
  ) {
    return this.service.updateCycle(actor, id, dto);
  }

  @Post('exam-cycles/:id/status')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.EXAM_CYCLE_MANAGE)
  @ApiOperation({ summary: 'Transition exam cycle state' })
  transitionStatus(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: TransitionExamCycleStatusDto,
  ) {
    return this.service.transitionStatus(actor, id, dto);
  }

  @Get('exam-cycles/:id/eligibility')
  @RequirePermissions(PERMISSIONS.EXAM_CYCLE_READ)
  @ApiOperation({
    summary:
      'Resolve student examination eligibility roster for an offering within an exam cycle',
  })
  getEligibility(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: ExamEligibilityQueryDto,
  ) {
    return this.service.getExamEligibility(actor, id, query);
  }

  @Get('assessment-components')
  @RequirePermissions(PERMISSIONS.EXAM_CYCLE_READ)
  @ApiOperation({ summary: 'List assessment components for a subject offering' })
  listComponents(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListAssessmentComponentsQueryDto,
  ) {
    return this.service.listComponents(actor, query);
  }

  @Post('assessment-components')
  @RequirePermissions(PERMISSIONS.ASSESSMENT_COMPONENT_MANAGE)
  @ApiOperation({
    summary: 'Add assessment component while enforcing weightPercentage sum <= 100%',
  })
  createComponent(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateAssessmentComponentDto,
  ) {
    return this.service.createComponent(actor, dto);
  }

  @Patch('assessment-components/:id')
  @RequirePermissions(PERMISSIONS.ASSESSMENT_COMPONENT_MANAGE)
  @ApiOperation({ summary: 'Update assessment component bounds or weightage' })
  updateComponent(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateAssessmentComponentDto,
  ) {
    return this.service.updateComponent(actor, id, dto);
  }

  @Delete('assessment-components/:id')
  @RequirePermissions(PERMISSIONS.ASSESSMENT_COMPONENT_MANAGE)
  @ApiOperation({
    summary: 'Delete assessment component (blocked if student marks already recorded)',
  })
  deleteComponent(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.deleteComponent(actor, id);
  }
}

@Module({
  imports: [AuditLogsModule, SubjectsModule, EnrollmentsModule],
  controllers: [ExaminationsController],
  providers: [ExaminationsService],
  exports: [ExaminationsService],
})
export class ExaminationsModule {}
