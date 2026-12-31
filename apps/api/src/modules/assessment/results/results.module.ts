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
import { ErrorCodes, PERMISSIONS, QUEUES } from '@scaams/constants';
import type { AuthenticatedActor } from '@scaams/shared-types';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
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
import {
  PrismaService,
  type TransactionClient,
} from '../../../infrastructure/database/prisma.module';
import { OutboxModule, OutboxWriterService } from '../../../infrastructure/outbox/outbox.module';
import { SubjectsModule, SubjectsService } from '../../academic/subjects/subjects.module';
import {
  AuditLogsModule,
  AuditLogsService,
} from '../../governance/audit-logs/audit-logs.module';
import {
  EnrollmentsModule,
  EnrollmentsService,
} from '../../people/enrollments/enrollments.module';
import {
  ParentsModule,
  ParentsService,
} from '../../people/parents/parents.module';
import { GradingModule, GradingService } from '../grading/grading.module';

export class ListResultBatchesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  academicTermId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  examCycleId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  subjectOfferingId?: string;

  @ApiPropertyOptional({
    enum: [
      'DRAFT',
      'SUBMITTED',
      'REVISION_REQUESTED',
      'PENDING_SECONDARY_REVIEW',
      'APPROVED',
      'PUBLISHED',
      'LOCKED',
    ],
  })
  @IsOptional()
  @IsEnum([
    'DRAFT',
    'SUBMITTED',
    'REVISION_REQUESTED',
    'PENDING_SECONDARY_REVIEW',
    'APPROVED',
    'PUBLISHED',
    'LOCKED',
  ])
  status?:
    | 'DRAFT'
    | 'SUBMITTED'
    | 'REVISION_REQUESTED'
    | 'PENDING_SECONDARY_REVIEW'
    | 'APPROVED'
    | 'PUBLISHED'
    | 'LOCKED';
}

export class CreateResultBatchDto {
  @ApiProperty()
  @IsUUID()
  examCycleId!: string;

  @ApiProperty()
  @IsUUID()
  subjectOfferingId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  gradingSchemeId?: string;

  @ApiPropertyOptional({ example: 100 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  maxMarks?: number;

  @ApiPropertyOptional({ example: 40 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  passingMarks?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requiresSubjectDeptReview?: boolean;
}

export class ComponentMarkEntryDto {
  @ApiProperty()
  @IsUUID()
  assessmentComponentId!: string;

  @ApiPropertyOptional({ example: 45 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  marksObtained?: number | null;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isAbsent?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isExempted?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  remarks?: string;
}

export class StudentMarkEntryDto {
  @ApiProperty()
  @IsUUID()
  studentProfileId!: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isAbsent?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isExempted?: boolean;

  @ApiPropertyOptional({ example: 78 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  directTotalMarksObtained?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  remarks?: string;

  @ApiPropertyOptional({ type: () => [ComponentMarkEntryDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ComponentMarkEntryDto)
  componentMarks?: ComponentMarkEntryDto[];
}

export class UpsertBatchMarksDto {
  @ApiProperty({ type: () => [StudentMarkEntryDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => StudentMarkEntryDto)
  entries!: StudentMarkEntryDto[];
}

export class SubmitResultBatchDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  gradingSchemeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requiresSubjectDeptReview?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  remarks?: string;
}

export class ReviewResultBatchDto {
  @ApiProperty({ enum: ['APPROVE', 'RETURN_FOR_REVISION'] })
  @IsEnum(['APPROVE', 'RETURN_FOR_REVISION'])
  decision!: 'APPROVE' | 'RETURN_FOR_REVISION';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  remarks?: string;
}

export class WithholdStudentResultDto {
  @ApiProperty()
  @IsBoolean()
  isWithheld!: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(400)
  reason?: string;
}

export class ProposedCorrectionValuesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  marksObtained?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isAbsent?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isExempted?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isWithheld?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(400)
  withheldReason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  remarks?: string;
}

export class CreateResultCorrectionDto {
  @ApiProperty()
  @IsUUID()
  resultBatchId!: string;

  @ApiProperty()
  @IsUUID()
  studentResultId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  studentComponentMarkId?: string;

  @ApiProperty({
    enum: [
      'MARKS_REVISION',
      'ABSENT_CORRECTION',
      'WITHHOLD_TOGGLE',
      'GRACE_MARKS',
      'REVALUATION',
    ],
  })
  @IsEnum([
    'MARKS_REVISION',
    'ABSENT_CORRECTION',
    'WITHHOLD_TOGGLE',
    'GRACE_MARKS',
    'REVALUATION',
  ])
  correctionType!:
    | 'MARKS_REVISION'
    | 'ABSENT_CORRECTION'
    | 'WITHHOLD_TOGGLE'
    | 'GRACE_MARKS'
    | 'REVALUATION';

  @ApiProperty({ type: () => ProposedCorrectionValuesDto })
  @ValidateNested()
  @Type(() => ProposedCorrectionValuesDto)
  proposedValues!: ProposedCorrectionValuesDto;

  @ApiProperty()
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}

export class ListResultCorrectionsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  resultBatchId?: string;

  @ApiPropertyOptional({
    enum: ['PENDING', 'APPROVED_L1', 'APPROVED', 'REJECTED', 'APPLIED'],
  })
  @IsOptional()
  @IsEnum(['PENDING', 'APPROVED_L1', 'APPROVED', 'REJECTED', 'APPLIED'])
  status?: 'PENDING' | 'APPROVED_L1' | 'APPROVED' | 'REJECTED' | 'APPLIED';
}

export class ReviewResultCorrectionDto {
  @ApiProperty({ enum: ['APPROVE', 'REJECT'] })
  @IsEnum(['APPROVE', 'REJECT'])
  decision!: 'APPROVE' | 'REJECT';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  remarks?: string;
}

export class StudentResultsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  academicTermId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  examCycleId?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @Transform(({ value }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  includeUnpublished?: boolean;
}

export class ListTermSummariesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  academicTermId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  studentProfileId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  curriculumSemesterId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  isPublished?: boolean;
}

export class ComputeTermSummariesDto {
  @ApiProperty()
  @IsUUID()
  academicTermId!: string;

  @ApiProperty()
  @IsUUID()
  gradingSchemeId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  curriculumSemesterId?: string;

  @ApiPropertyOptional({ type: () => [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  studentProfileIds?: string[];
}

export class PublishTermSummariesDto {
  @ApiProperty()
  @IsUUID()
  academicTermId!: string;

  @ApiPropertyOptional({ type: () => [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  studentProfileIds?: string[];
}

const CYCLE_WEIGHT: Record<string, number> = {
  CONSOLIDATED: 5,
  END_SEMESTER: 4,
  PRACTICAL: 3,
  MID_TERM: 2,
  INTERNAL_ASSESSMENT: 1,
};

function serializeBatchSummary(b: any) {
  return {
    id: b.id,
    institutionId: b.institutionId,
    academicTermId: b.academicTermId,
    examCycleId: b.examCycleId,
    subjectOfferingId: b.subjectOfferingId,
    approvingDepartmentId: b.approvingDepartmentId,
    subjectDepartmentId: b.subjectDepartmentId,
    gradingSchemeId: b.gradingSchemeId,
    requiresSubjectDeptReview: b.requiresSubjectDeptReview,
    escalatedToPrincipal: b.escalatedToPrincipal,
    maxMarks: Number(b.maxMarks),
    passingMarks: Number(b.passingMarks),
    status: b.status,
    version: b.version,
    submittedByStaffId: b.submittedByStaffId,
    submittedAt: b.submittedAt,
    reviewedByStaffId: b.reviewedByStaffId,
    reviewedAt: b.reviewedAt,
    reviewRemarks: b.reviewRemarks,
    secondaryReviewedByStaffId: b.secondaryReviewedByStaffId,
    secondaryReviewedAt: b.secondaryReviewedAt,
    secondaryReviewRemarks: b.secondaryReviewRemarks,
    publishedByUserId: b.publishedByUserId,
    publishedAt: b.publishedAt,
    examCycle: b.examCycle ?? null,
    subjectOffering: b.subjectOffering ?? null,
    gradingScheme: b.gradingScheme
      ? {
          id: b.gradingScheme.id,
          code: b.gradingScheme.code,
          name: b.gradingScheme.name,
          version: b.gradingScheme.version,
          isFormulaValidated: b.gradingScheme.isFormulaValidated,
        }
      : null,
    _count: b._count ?? undefined,
    createdAt: b.createdAt,
    updatedAt: b.updatedAt,
  };
}

function serializeStudentResultRow(r: any, maskWithheld = false) {
  if (maskWithheld && r.isWithheld) {
    return {
      id: r.id,
      resultBatchId: r.resultBatchId,
      studentProfileId: r.studentProfileId,
      isWithheld: true,
      withheldReason: null,
      resultStatus: 'WITHHELD',
      isAbsent: false,
      isExempted: false,
      totalMarksObtained: null,
      totalMaxMarks: null,
      percentage: null,
      grade: null,
      gradePoints: null,
      creditsEarned: 0,
      remarks: null,
      componentMarks: [],
      resultBatch: r.resultBatch ?? undefined,
    };
  }

  return {
    id: r.id,
    resultBatchId: r.resultBatchId,
    studentProfileId: r.studentProfileId,
    isWithheld: r.isWithheld,
    withheldReason: r.withheldReason,
    resultStatus: r.resultStatus,
    isAbsent: r.isAbsent,
    isExempted: r.isExempted,
    totalMarksObtained:
      r.totalMarksObtained !== null ? Number(r.totalMarksObtained) : null,
    totalMaxMarks: r.totalMaxMarks !== null ? Number(r.totalMaxMarks) : null,
    percentage: r.percentage !== null ? Number(r.percentage) : null,
    grade: r.grade,
    gradePoints: r.gradePoints !== null ? Number(r.gradePoints) : null,
    creditsEarned: Number(r.creditsEarned),
    remarks: r.remarks,
    enteredByStaffId: r.enteredByStaffId,
    componentMarks: Array.isArray(r.componentMarks)
      ? r.componentMarks.map((cm: any) => ({
          id: cm.id,
          assessmentComponentId: cm.assessmentComponentId,
          marksObtained:
            cm.marksObtained !== null ? Number(cm.marksObtained) : null,
          maxMarksSnapshot: Number(cm.maxMarksSnapshot),
          isAbsent: cm.isAbsent,
          isExempted: cm.isExempted,
          remarks: cm.remarks,
          assessmentComponent: cm.assessmentComponent ?? undefined,
        }))
      : [],
    studentProfile: r.studentProfile ?? undefined,
    resultBatch: r.resultBatch ?? undefined,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

@Injectable()
export class ResultsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
    @Inject(OutboxWriterService) private readonly outbox: OutboxWriterService,
    @Inject(GradingService) private readonly gradingService: GradingService,
    @Inject(EnrollmentsService)
    private readonly enrollmentsService: EnrollmentsService,
    @Inject(ParentsService) private readonly parentsService: ParentsService,
    @Inject(SubjectsService) private readonly subjectsService: SubjectsService,
  ) {}

  private async evaluateForBatch(
    batch: {
      gradingSchemeId: string | null;
      maxMarks: unknown;
      passingMarks: unknown;
    },
    scheme: {
      scaleType: string;
      passingPercentage: unknown;
      gradeBands: unknown;
      aggregationConfig: unknown;
    } | null,
    params: {
      isAbsent?: boolean;
      isExempted?: boolean;
      directMarks?: number | null;
      componentRows?: Array<{
        maxMarks: number;
        minPassingMarks: number;
        weightPercentage: number;
        isMandatoryToPass: boolean;
        marksObtained: number | null;
        isAbsent: boolean;
      }>;
    },
  ) {
    if (params.isExempted) {
      return {
        isAbsent: false,
        isExempted: true,
        resultStatus: 'EXEMPTED' as const,
        totalMarksObtained: null,
        totalMaxMarks: Number(batch.maxMarks),
        percentage: null,
        grade: 'EX',
        gradePoints: 0,
        isPassing: true,
      };
    }

    if (scheme) {
      const evaluated = this.gradingService.evaluateSubjectPerformance(scheme, {
        isAbsent: params.isAbsent,
        marksObtained: params.directMarks ?? undefined,
        maxMarks: Number(batch.maxMarks),
        componentStatuses:
          params.componentRows && params.componentRows.length > 0
            ? params.componentRows
            : undefined,
      });
      return {
        isAbsent: evaluated.isAbsent,
        isExempted: false,
        resultStatus: evaluated.resultStatus,
        totalMarksObtained: evaluated.totalMarksObtained,
        totalMaxMarks: evaluated.totalMaxMarks ?? Number(batch.maxMarks),
        percentage: evaluated.roundedPercentage,
        grade: evaluated.grade,
        gradePoints: evaluated.gradePoints,
        isPassing: evaluated.isPassing,
      };
    }

    // Fallback evaluation when GradingScheme is assigned later before submit
    if (params.isAbsent) {
      return {
        isAbsent: true,
        isExempted: false,
        resultStatus: 'ABSENT' as const,
        totalMarksObtained: null,
        totalMaxMarks: Number(batch.maxMarks),
        percentage: null,
        grade: 'AB',
        gradePoints: 0,
        isPassing: false,
      };
    }

    const totalMax =
      params.componentRows && params.componentRows.length > 0
        ? params.componentRows.reduce((acc, c) => acc + c.maxMarks, 0)
        : Number(batch.maxMarks);
    if (
      params.componentRows &&
      params.componentRows.length > 0 &&
      params.componentRows.every((c) => c.isAbsent)
    ) {
      return {
        isAbsent: true,
        isExempted: false,
        resultStatus: 'ABSENT' as const,
        totalMarksObtained: null,
        totalMaxMarks: totalMax,
        percentage: null,
        grade: 'AB',
        gradePoints: 0,
        isPassing: false,
      };
    }

    const obtained =
      params.componentRows && params.componentRows.length > 0
        ? params.componentRows.reduce(
            (acc, c) => acc + (c.isAbsent ? 0 : (c.marksObtained ?? 0)),
            0,
          )
        : (params.directMarks ?? 0);

    if (obtained > totalMax) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.MARKS_EXCEED_MAX,
        `Total marks (${obtained}) exceeds maxMarks (${totalMax})`,
      );
    }

    const mandatoryFailed =
      params.componentRows?.some(
        (c) =>
          c.isMandatoryToPass &&
          (c.isAbsent || (c.marksObtained ?? 0) < c.minPassingMarks),
      ) ?? false;

    const pct = totalMax > 0 ? Number(((obtained / totalMax) * 100).toFixed(2)) : 0;
    const passingRatio =
      Number(batch.maxMarks) > 0
        ? (Number(batch.passingMarks) / Number(batch.maxMarks)) * 100
        : 40;
    const isPassing = pct >= passingRatio && !mandatoryFailed;

    return {
      isAbsent: false,
      isExempted: false,
      resultStatus: (isPassing ? 'PASS' : 'FAIL') as 'PASS' | 'FAIL',
      totalMarksObtained: Number(obtained.toFixed(2)),
      totalMaxMarks: Number(totalMax.toFixed(2)),
      percentage: pct,
      grade: isPassing ? 'P' : 'F',
      gradePoints: 0,
      isPassing,
    };
  }

  private async assertBatchReadable(
    actor: AuthenticatedActor,
    batch: {
      subjectOfferingId: string;
      approvingDepartmentId: string;
      subjectDepartmentId: string;
    },
  ) {
    if (actor.roles.includes('PRINCIPAL')) {
      return;
    }
    if (actor.roles.includes('HOD')) {
      const hasDept = [
        batch.approvingDepartmentId,
        batch.subjectDepartmentId,
      ].some((d) => actor.headedDepartmentIds.includes(d));
      if (hasDept) {
        return;
      }
    }
    await assertOfferingStaffScope(
      this.prisma,
      actor,
      batch.subjectOfferingId,
      'Result batch is outside your assigned teaching or department scope',
    );
  }

  async listBatches(
    actor: AuthenticatedActor,
    query: ListResultBatchesQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const visibilityWhere = await this.subjectsService.buildOfferingVisibilityWhere(
      actor,
    );

    const where: Prisma.ResultBatchWhereInput = {
      institutionId,
      ...(query.academicTermId ? { academicTermId: query.academicTermId } : {}),
      ...(query.examCycleId ? { examCycleId: query.examCycleId } : {}),
      ...(query.subjectOfferingId
        ? { subjectOfferingId: query.subjectOfferingId }
        : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(!actor.roles.includes('PRINCIPAL')
        ? actor.roles.includes('HOD')
          ? {
              OR: [
                { approvingDepartmentId: { in: actor.headedDepartmentIds } },
                { subjectDepartmentId: { in: actor.headedDepartmentIds } },
                { subjectOffering: visibilityWhere },
              ],
            }
          : { subjectOffering: visibilityWhere }
        : {}),
    };

    const sortBy = resolveSortField(
      query.sortBy,
      ['createdAt', 'status', 'submittedAt', 'publishedAt', 'version'],
      'createdAt',
    );
    const sortOrder = query.sortOrder ?? 'desc';

    const [items, total] = await Promise.all([
      this.prisma.resultBatch.findMany({
        where,
        include: {
          examCycle: { select: { id: true, code: true, name: true, examType: true } },
          subjectOffering: {
            select: {
              id: true,
              subject: { select: { id: true, code: true, name: true, credits: true } },
              division: { select: { id: true, name: true } },
            },
          },
          gradingScheme: {
            select: {
              id: true,
              code: true,
              name: true,
              version: true,
              isFormulaValidated: true,
            },
          },
          _count: { select: { studentResults: true } },
        },
        orderBy: { [sortBy]: sortOrder },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.resultBatch.count({ where }),
    ]);

    return {
      items: items.map(serializeBatchSummary),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async createBatch(actor: AuthenticatedActor, dto: CreateResultBatchDto) {
    const institutionId = actor.activeInstitutionId!;
    const offering = await assertOfferingStaffScope(
      this.prisma,
      actor,
      dto.subjectOfferingId,
    );

    const examCycle = await this.prisma.examCycle.findFirst({
      where: { id: dto.examCycleId, institutionId },
    });
    if (!examCycle) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Exam cycle not found',
      );
    }
    if (examCycle.academicTermId !== offering.academicTermId) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'Exam cycle and subject offering belong to different academic terms',
      );
    }
    if (
      examCycle.status === 'PUBLISHED' ||
      examCycle.status === 'ARCHIVED'
    ) {
      throw new DomainException(
        HttpStatus.CONFLICT,
        ErrorCodes.CONFLICT_STATE,
        `Cannot create a result batch in a ${examCycle.status} exam cycle`,
      );
    }

    const existing = await this.prisma.resultBatch.findFirst({
      where: {
        institutionId,
        examCycleId: dto.examCycleId,
        subjectOfferingId: dto.subjectOfferingId,
      },
    });
    if (existing) {
      throw new DomainException(
        HttpStatus.CONFLICT,
        ErrorCodes.DUPLICATE_IDENTIFIER,
        'A result batch already exists for this exam cycle and subject offering',
      );
    }

    const gradingSchemeId =
      dto.gradingSchemeId ??
      offering.gradingSchemeId ??
      examCycle.defaultGradingSchemeId ??
      null;
    let resolvedScheme: any = null;
    if (gradingSchemeId) {
      resolvedScheme = await this.prisma.gradingScheme.findFirst({
        where: { id: gradingSchemeId, institutionId, isActive: true },
      });
      if (!resolvedScheme) {
        throw new DomainException(
          HttpStatus.NOT_FOUND,
          ErrorCodes.RESOURCE_NOT_FOUND,
          'Active grading scheme not found',
        );
      }
    }

    const components = await this.prisma.subjectAssessmentComponent.findMany({
      where: { institutionId, subjectOfferingId: offering.id },
      orderBy: { displayOrder: 'asc' },
    });
    const compMaxSum = components.reduce((acc, c) => acc + Number(c.maxMarks), 0);
    const maxMarks = dto.maxMarks ?? (compMaxSum > 0 ? compMaxSum : 100);
    const passPct = resolvedScheme ? Number(resolvedScheme.passingPercentage) : 40;
    const passingMarks =
      dto.passingMarks ?? Number(((maxMarks * passPct) / 100).toFixed(2));
    if (passingMarks > maxMarks) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'passingMarks cannot exceed maxMarks',
      );
    }

    const subjectDepartmentId = offering.subject.departmentId;
    const approvingDepartmentId =
      offering.academicClass?.departmentId ?? subjectDepartmentId;
    const requiresSubjectDeptReview =
      dto.requiresSubjectDeptReview ??
      approvingDepartmentId !== subjectDepartmentId;

    const batch = await this.prisma.$transaction(async (tx) => {
      const created = await tx.resultBatch.create({
        data: {
          id: generateUuidV7(),
          institutionId,
          academicTermId: offering.academicTermId,
          examCycleId: examCycle.id,
          subjectOfferingId: offering.id,
          approvingDepartmentId,
          subjectDepartmentId,
          gradingSchemeId,
          requiresSubjectDeptReview,
          escalatedToPrincipal: false,
          maxMarks,
          passingMarks,
          status: 'DRAFT',
          version: 1,
        },
      });

      await tx.resultPublicationHistory.create({
        data: {
          id: generateUuidV7(),
          institutionId,
          resultBatchId: created.id,
          batchVersion: 1,
          action: 'CREATED',
          fromStatus: null,
          toStatus: 'DRAFT',
          actorUserId: actor.userId,
          actorStaffId: actor.staffProfileId,
          remarks: 'Result batch initialized',
        },
      });

      await this.auditLogs.record(
        {
          actorUserId: actor.userId,
          institutionId,
          actorRole: actor.roles[0] ?? null,
          action: 'RESULT_BATCH_CREATED',
          entityType: 'ResultBatch',
          entityId: created.id,
          newValues: {
            examCycleId: examCycle.id,
            subjectOfferingId: offering.id,
            approvingDepartmentId,
            subjectDepartmentId,
            requiresSubjectDeptReview,
          },
        },
        tx,
      );

      return created;
    });

    return this.getBatchById(actor, batch.id);
  }

  async getBatchById(actor: AuthenticatedActor, batchId: string) {
    const institutionId = actor.activeInstitutionId!;
    const batch = await this.prisma.resultBatch.findFirst({
      where: { id: batchId, institutionId },
      include: {
        examCycle: { select: { id: true, code: true, name: true, examType: true } },
        subjectOffering: {
          include: {
            subject: { select: { id: true, code: true, name: true, credits: true, departmentId: true } },
            division: { select: { id: true, name: true } },
            assessmentComponents: { orderBy: { displayOrder: 'asc' } },
          },
        },
        gradingScheme: true,
        studentResults: {
          orderBy: { createdAt: 'asc' },
          include: {
            studentProfile: {
              select: {
                id: true,
                admissionNumber: true,
                academicStatus: true,
                membership: {
                  select: {
                    user: { select: { firstName: true, lastName: true } },
                  },
                },
              },
            },
            componentMarks: {
              include: {
                assessmentComponent: {
                  select: { id: true, code: true, name: true, maxMarks: true, minPassingMarks: true },
                },
              },
            },
          },
        },
      },
    });
    if (!batch) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Result batch not found',
      );
    }

    await this.assertBatchReadable(actor, batch);

    return {
      ...serializeBatchSummary(batch),
      studentResults: batch.studentResults.map((r) =>
        serializeStudentResultRow(r, false),
      ),
    };
  }

  async upsertBatchMarks(
    actor: AuthenticatedActor,
    batchId: string,
    dto: UpsertBatchMarksDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    if (!actor.staffProfileId) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Active staff profile required to enter marks',
      );
    }
    const staffProfileId = actor.staffProfileId;

    const batch = await this.prisma.resultBatch.findFirst({
      where: { id: batchId, institutionId },
      include: {
        gradingScheme: true,
        subjectOffering: {
          include: {
            subject: { select: { credits: true } },
          },
        },
      },
    });
    if (!batch) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Result batch not found',
      );
    }

    await assertOfferingStaffScope(this.prisma, actor, batch.subjectOfferingId);

    if (batch.status !== 'DRAFT' && batch.status !== 'REVISION_REQUESTED') {
      throw new DomainException(
        HttpStatus.CONFLICT,
        ErrorCodes.CONFLICT_STATE,
        `Marks can only be edited when batch status is DRAFT or REVISION_REQUESTED (current: ${batch.status})`,
      );
    }

    const components = await this.prisma.subjectAssessmentComponent.findMany({
      where: { institutionId, subjectOfferingId: batch.subjectOfferingId },
      orderBy: { displayOrder: 'asc' },
    });
    const compMap = new Map(components.map((c) => [c.id, c]));

    const roster = await this.enrollmentsService.getEnrolledRosterForOffering(
      institutionId,
      batch.subjectOfferingId,
    );
    const eligibleIds = new Set(roster.map((r: any) => r.studentProfileId));

    const credits = Number(batch.subjectOffering.subject.credits);

    await this.prisma.$transaction(async (tx) => {
      for (const entry of dto.entries) {
        if (!eligibleIds.has(entry.studentProfileId)) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.NOT_ENROLLED,
            `Student ${entry.studentProfileId} is not enrolled in this subject offering`,
          );
        }

        let studentResult = await tx.studentResult.findFirst({
          where: {
            institutionId,
            resultBatchId: batch.id,
            studentProfileId: entry.studentProfileId,
          },
        });

        if (!studentResult) {
          studentResult = await tx.studentResult.create({
            data: {
              id: generateUuidV7(),
              institutionId,
              resultBatchId: batch.id,
              studentProfileId: entry.studentProfileId,
              isAbsent: false,
              isExempted: false,
              isWithheld: false,
              totalMaxMarks: batch.maxMarks,
              resultStatus: 'FAIL',
              creditsEarned: 0,
              enteredByStaffId: staffProfileId,
              updatedByUserId: actor.userId,
            },
          });
        }

        if (entry.componentMarks && entry.componentMarks.length > 0) {
          for (const cm of entry.componentMarks) {
            const comp = compMap.get(cm.assessmentComponentId);
            if (!comp) {
              throw new DomainException(
                HttpStatus.UNPROCESSABLE_ENTITY,
                ErrorCodes.BUSINESS_RULE_VIOLATION,
                `Assessment component ${cm.assessmentComponentId} does not belong to this subject offering`,
              );
            }
            const compAbsent = Boolean(entry.isAbsent || cm.isAbsent);
            const compExempt = Boolean(entry.isExempted || cm.isExempted);
            const compMax = Number(comp.maxMarks);
            const compMarks = compAbsent || compExempt ? null : (cm.marksObtained ?? 0);
            if (compMarks !== null && compMarks > compMax) {
              throw new DomainException(
                HttpStatus.UNPROCESSABLE_ENTITY,
                ErrorCodes.MARKS_EXCEED_MAX,
                `Component ${comp.code} marks (${compMarks}) exceed maxMarks (${compMax})`,
              );
            }

            const existingCm = await tx.studentComponentMark.findFirst({
              where: {
                institutionId,
                studentResultId: studentResult.id,
                assessmentComponentId: comp.id,
              },
            });
            if (existingCm) {
              await tx.studentComponentMark.update({
                where: { id: existingCm.id },
                data: {
                  marksObtained: compMarks,
                  maxMarksSnapshot: comp.maxMarks,
                  isAbsent: compAbsent,
                  isExempted: compExempt,
                  remarks: cm.remarks ?? null,
                  updatedByUserId: actor.userId,
                },
              });
            } else {
              await tx.studentComponentMark.create({
                data: {
                  id: generateUuidV7(),
                  institutionId,
                  studentResultId: studentResult.id,
                  assessmentComponentId: comp.id,
                  marksObtained: compMarks,
                  maxMarksSnapshot: comp.maxMarks,
                  isAbsent: compAbsent,
                  isExempted: compExempt,
                  remarks: cm.remarks ?? null,
                  enteredByStaffId: staffProfileId,
                  updatedByUserId: actor.userId,
                },
              });
            }
          }
        }

        const storedCompMarks = await tx.studentComponentMark.findMany({
          where: { institutionId, studentResultId: studentResult.id },
          include: { assessmentComponent: true },
        });

        const componentRows = storedCompMarks.map((scm) => ({
          maxMarks: Number(scm.assessmentComponent.maxMarks),
          minPassingMarks: Number(scm.assessmentComponent.minPassingMarks),
          weightPercentage: Number(scm.assessmentComponent.weightPercentage),
          isMandatoryToPass: scm.assessmentComponent.isMandatoryToPass,
          marksObtained: scm.marksObtained !== null ? Number(scm.marksObtained) : null,
          isAbsent: scm.isAbsent,
        }));

        const evaluated = await this.evaluateForBatch(batch, batch.gradingScheme, {
          isAbsent: entry.isAbsent,
          isExempted: entry.isExempted,
          directMarks: entry.directTotalMarksObtained,
          componentRows,
        });

        await tx.studentResult.update({
          where: { id: studentResult.id },
          data: {
            isAbsent: evaluated.isAbsent,
            isExempted: evaluated.isExempted,
            totalMarksObtained: evaluated.totalMarksObtained,
            totalMaxMarks: evaluated.totalMaxMarks,
            percentage: evaluated.percentage,
            grade: evaluated.grade,
            gradePoints: evaluated.gradePoints,
            resultStatus: evaluated.resultStatus,
            creditsEarned: evaluated.resultStatus === 'PASS' ? credits : 0,
            remarks: entry.remarks ?? studentResult.remarks,
            updatedByUserId: actor.userId,
          },
        });
      }

      await this.auditLogs.record(
        {
          actorUserId: actor.userId,
          institutionId,
          actorRole: actor.roles[0] ?? null,
          action: 'RESULT_MARKS_UPSERTED',
          entityType: 'ResultBatch',
          entityId: batch.id,
          newValues: { entriesCount: dto.entries.length },
        },
        tx,
      );
    });

    return this.getBatchById(actor, batch.id);
  }

  async submitBatch(
    actor: AuthenticatedActor,
    batchId: string,
    dto: SubmitResultBatchDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    if (!actor.staffProfileId) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Active staff profile required to submit a result batch',
      );
    }

    const batch = await this.prisma.resultBatch.findFirst({
      where: { id: batchId, institutionId },
      include: {
        subjectOffering: {
          include: { subject: { select: { code: true, name: true, credits: true } } },
        },
        studentResults: {
          include: {
            componentMarks: { include: { assessmentComponent: true } },
          },
        },
      },
    });
    if (!batch) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Result batch not found',
      );
    }

    await assertOfferingStaffScope(this.prisma, actor, batch.subjectOfferingId);

    if (batch.status !== 'DRAFT' && batch.status !== 'REVISION_REQUESTED') {
      throw new DomainException(
        HttpStatus.CONFLICT,
        ErrorCodes.CONFLICT_STATE,
        `Cannot submit batch from status ${batch.status}`,
      );
    }

    const gradingSchemeId = dto.gradingSchemeId ?? batch.gradingSchemeId;
    if (!gradingSchemeId) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'ResultBatch must have a gradingSchemeId before submission',
      );
    }

    const scheme = await this.prisma.gradingScheme.findFirst({
      where: { id: gradingSchemeId, institutionId, isActive: true },
    });
    if (!scheme) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Assigned grading scheme not found or inactive',
      );
    }

    const roster = await this.enrollmentsService.getEnrolledRosterForOffering(
      institutionId,
      batch.subjectOfferingId,
    );
    const activeRoster = roster.filter(
      (r: any) =>
        !r.studentProfile || r.studentProfile.academicStatus === 'ACTIVE',
    );
    const enteredIds = new Set(
      batch.studentResults.map((sr) => sr.studentProfileId),
    );
    const missingStudents = activeRoster.filter(
      (r: any) => !enteredIds.has(r.studentProfileId),
    );
    if (missingStudents.length > 0) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        `Cannot submit incomplete result batch: ${missingStudents.length} active enrolled student(s) missing marks`,
      );
    }

    const approvingDept = await this.prisma.department.findFirst({
      where: { id: batch.approvingDepartmentId, institutionId },
      select: { id: true, hodStaffId: true },
    });
    const escalatedToPrincipal =
      !approvingDept?.hodStaffId ||
      approvingDept.hodStaffId === actor.staffProfileId;
    const requiresSubjectDeptReview =
      dto.requiresSubjectDeptReview ?? batch.requiresSubjectDeptReview;

    const credits = Number(batch.subjectOffering.subject.credits);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      // Re-evaluate all entered student results against the final gradingSchemeId
      for (const sr of batch.studentResults) {
        if (sr.isWithheld) {
          continue;
        }
        const evaluated = await this.evaluateForBatch(
          { ...batch, gradingSchemeId: scheme.id },
          scheme,
          {
            isAbsent: sr.isAbsent,
            isExempted: sr.isExempted,
            directMarks:
              sr.totalMarksObtained !== null
                ? Number(sr.totalMarksObtained)
                : null,
            componentRows: sr.componentMarks.map((scm) => ({
              maxMarks: Number(scm.assessmentComponent.maxMarks),
              minPassingMarks: Number(scm.assessmentComponent.minPassingMarks),
              weightPercentage: Number(scm.assessmentComponent.weightPercentage),
              isMandatoryToPass: scm.assessmentComponent.isMandatoryToPass,
              marksObtained:
                scm.marksObtained !== null ? Number(scm.marksObtained) : null,
              isAbsent: scm.isAbsent,
            })),
          },
        );
        await tx.studentResult.update({
          where: { id: sr.id },
          data: {
            percentage: evaluated.percentage,
            grade: evaluated.grade,
            gradePoints: evaluated.gradePoints,
            resultStatus: evaluated.resultStatus,
            creditsEarned: evaluated.resultStatus === 'PASS' ? credits : 0,
            updatedByUserId: actor.userId,
          },
        });
      }

      await tx.resultBatch.update({
        where: { id: batch.id },
        data: {
          gradingSchemeId: scheme.id,
          requiresSubjectDeptReview,
          escalatedToPrincipal,
          status: 'SUBMITTED',
          submittedByStaffId: actor.staffProfileId,
          submittedAt: now,
          reviewedByStaffId: null,
          reviewedAt: null,
          reviewRemarks: null,
          secondaryReviewedByStaffId: null,
          secondaryReviewedAt: null,
          secondaryReviewRemarks: null,
        },
      });

      await tx.resultPublicationHistory.create({
        data: {
          id: generateUuidV7(),
          institutionId,
          resultBatchId: batch.id,
          batchVersion: batch.version,
          action: 'SUBMITTED',
          fromStatus: batch.status,
          toStatus: 'SUBMITTED',
          actorUserId: actor.userId,
          actorStaffId: actor.staffProfileId,
          remarks: dto.remarks ?? null,
          snapshotSummary: {
            escalatedToPrincipal,
            requiresSubjectDeptReview,
            studentsCount: batch.studentResults.length,
          } as Prisma.InputJsonValue,
        },
      });

      await this.outbox.enqueue(tx, {
        institutionId,
        aggregateType: 'ResultBatch',
        aggregateId: batch.id,
        eventType: 'results.batch_submitted',
        queueName: QUEUES.NOTIFICATIONS,
        idempotencyKey: `result-batch-submit:${batch.id}:${batch.version}:${now.getTime()}`,
        payload: {
          resultBatchId: batch.id,
          subjectCode: batch.subjectOffering.subject.code,
          escalatedToPrincipal,
          approvingDepartmentId: batch.approvingDepartmentId,
        },
      });

      await this.auditLogs.record(
        {
          actorUserId: actor.userId,
          institutionId,
          actorRole: actor.roles[0] ?? null,
          action: 'RESULT_BATCH_SUBMITTED',
          entityType: 'ResultBatch',
          entityId: batch.id,
          oldValues: { status: batch.status },
          newValues: { status: 'SUBMITTED', escalatedToPrincipal },
        },
        tx,
      );
    });

    return this.getBatchById(actor, batch.id);
  }

  async reviewL1(
    actor: AuthenticatedActor,
    batchId: string,
    dto: ReviewResultBatchDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    if (!actor.staffProfileId) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Active staff profile required to review a result batch',
      );
    }

    const batch = await this.prisma.resultBatch.findFirst({
      where: { id: batchId, institutionId },
    });
    if (!batch) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Result batch not found',
      );
    }
    if (batch.status !== 'SUBMITTED') {
      throw new DomainException(
        HttpStatus.CONFLICT,
        ErrorCodes.CONFLICT_STATE,
        `L1 review requires SUBMITTED status (current: ${batch.status})`,
      );
    }

    if (batch.submittedByStaffId === actor.staffProfileId) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.SELF_APPROVAL_FORBIDDEN,
        'Submitter cannot approve or return their own result batch',
      );
    }

    const approvingDept = await this.prisma.department.findFirst({
      where: { id: batch.approvingDepartmentId, institutionId },
      select: { hodStaffId: true },
    });

    if (batch.escalatedToPrincipal) {
      if (
        !actor.roles.includes('PRINCIPAL') ||
        approvingDept?.hodStaffId === actor.staffProfileId
      ) {
        throw new DomainException(
          HttpStatus.FORBIDDEN,
          ErrorCodes.FORBIDDEN_ROLE,
          'Escalated result batches must be reviewed by an independent Principal',
        );
      }
    } else {
      assertDepartmentScope(
        actor,
        [batch.approvingDepartmentId],
        'Result batch belongs to another approving department',
      );
    }

    if (dto.decision === 'RETURN_FOR_REVISION' && !dto.remarks?.trim()) {
      throw new DomainException(
        HttpStatus.BAD_REQUEST,
        ErrorCodes.VALIDATION_ERROR,
        'remarks are mandatory when returning a result batch for revision',
      );
    }

    const toStatus =
      dto.decision === 'RETURN_FOR_REVISION'
        ? 'REVISION_REQUESTED'
        : batch.requiresSubjectDeptReview
          ? 'PENDING_SECONDARY_REVIEW'
          : 'APPROVED';
    const historyAction =
      dto.decision === 'RETURN_FOR_REVISION'
        ? 'RETURNED_FOR_REVISION'
        : 'PRIMARY_APPROVED';
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.resultBatch.update({
        where: { id: batch.id },
        data: {
          status: toStatus,
          reviewedByStaffId: actor.staffProfileId,
          reviewedAt: now,
          reviewRemarks: dto.remarks?.trim() ?? null,
        },
      });

      await tx.resultPublicationHistory.create({
        data: {
          id: generateUuidV7(),
          institutionId,
          resultBatchId: batch.id,
          batchVersion: batch.version,
          action: historyAction,
          fromStatus: batch.status,
          toStatus,
          actorUserId: actor.userId,
          actorStaffId: actor.staffProfileId,
          remarks: dto.remarks?.trim() ?? null,
        },
      });

      await this.auditLogs.record(
        {
          actorUserId: actor.userId,
          institutionId,
          actorRole: actor.roles[0] ?? null,
          action: `RESULT_BATCH_L1_${dto.decision}`,
          entityType: 'ResultBatch',
          entityId: batch.id,
          oldValues: { status: batch.status },
          newValues: { status: toStatus },
        },
        tx,
      );
    });

    return this.getBatchById(actor, batch.id);
  }

  async reviewL2(
    actor: AuthenticatedActor,
    batchId: string,
    dto: ReviewResultBatchDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    if (!actor.staffProfileId) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Active staff profile required for secondary review',
      );
    }

    const batch = await this.prisma.resultBatch.findFirst({
      where: { id: batchId, institutionId },
    });
    if (!batch) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Result batch not found',
      );
    }
    if (batch.status !== 'PENDING_SECONDARY_REVIEW') {
      throw new DomainException(
        HttpStatus.CONFLICT,
        ErrorCodes.CONFLICT_STATE,
        `Secondary review requires PENDING_SECONDARY_REVIEW status (current: ${batch.status})`,
      );
    }

    if (batch.submittedByStaffId === actor.staffProfileId) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.SELF_APPROVAL_FORBIDDEN,
        'Submitter cannot perform secondary approval on their own batch',
      );
    }

    assertDepartmentScope(
      actor,
      [batch.subjectDepartmentId],
      'Secondary review requires authority over the subject department',
    );

    if (dto.decision === 'RETURN_FOR_REVISION' && !dto.remarks?.trim()) {
      throw new DomainException(
        HttpStatus.BAD_REQUEST,
        ErrorCodes.VALIDATION_ERROR,
        'remarks are mandatory when returning a result batch for revision',
      );
    }

    const toStatus =
      dto.decision === 'RETURN_FOR_REVISION'
        ? 'REVISION_REQUESTED'
        : 'APPROVED';
    const historyAction =
      dto.decision === 'RETURN_FOR_REVISION'
        ? 'RETURNED_FOR_REVISION'
        : 'SECONDARY_APPROVED';
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.resultBatch.update({
        where: { id: batch.id },
        data: {
          status: toStatus,
          secondaryReviewedByStaffId: actor.staffProfileId,
          secondaryReviewedAt: now,
          secondaryReviewRemarks: dto.remarks?.trim() ?? null,
        },
      });

      await tx.resultPublicationHistory.create({
        data: {
          id: generateUuidV7(),
          institutionId,
          resultBatchId: batch.id,
          batchVersion: batch.version,
          action: historyAction,
          fromStatus: batch.status,
          toStatus,
          actorUserId: actor.userId,
          actorStaffId: actor.staffProfileId,
          remarks: dto.remarks?.trim() ?? null,
        },
      });

      await this.auditLogs.record(
        {
          actorUserId: actor.userId,
          institutionId,
          actorRole: actor.roles[0] ?? null,
          action: `RESULT_BATCH_L2_${dto.decision}`,
          entityType: 'ResultBatch',
          entityId: batch.id,
          oldValues: { status: batch.status },
          newValues: { status: toStatus },
        },
        tx,
      );
    });

    return this.getBatchById(actor, batch.id);
  }

  async publishBatch(actor: AuthenticatedActor, batchId: string) {
    const institutionId = actor.activeInstitutionId!;
    const batch = await this.prisma.resultBatch.findFirst({
      where: { id: batchId, institutionId },
      include: {
        studentResults: { select: { studentProfileId: true } },
      },
    });
    if (!batch) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Result batch not found',
      );
    }
    if (batch.status !== 'APPROVED') {
      throw new DomainException(
        HttpStatus.CONFLICT,
        ErrorCodes.CONFLICT_STATE,
        `Only APPROVED result batches can be published (current: ${batch.status})`,
      );
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.resultBatch.update({
        where: { id: batch.id },
        data: {
          status: 'PUBLISHED',
          publishedByUserId: actor.userId,
          publishedAt: now,
        },
      });

      await tx.resultPublicationHistory.create({
        data: {
          id: generateUuidV7(),
          institutionId,
          resultBatchId: batch.id,
          batchVersion: batch.version,
          action: 'PUBLISHED',
          fromStatus: batch.status,
          toStatus: 'PUBLISHED',
          actorUserId: actor.userId,
          actorStaffId: actor.staffProfileId,
          remarks: 'Results published to students and verified parents',
          snapshotSummary: {
            publishedResultsCount: batch.studentResults.length,
          } as Prisma.InputJsonValue,
        },
      });

      await this.outbox.enqueue(tx, {
        institutionId,
        aggregateType: 'ResultBatch',
        aggregateId: batch.id,
        eventType: 'results.batch_published',
        queueName: QUEUES.NOTIFICATIONS,
        idempotencyKey: `result-batch-publish:${batch.id}:${batch.version}`,
        payload: {
          resultBatchId: batch.id,
          subjectOfferingId: batch.subjectOfferingId,
          examCycleId: batch.examCycleId,
          studentProfileIds: batch.studentResults.map((r) => r.studentProfileId),
        },
      });

      await this.auditLogs.record(
        {
          actorUserId: actor.userId,
          institutionId,
          actorRole: actor.roles[0] ?? null,
          action: 'RESULT_BATCH_PUBLISHED',
          entityType: 'ResultBatch',
          entityId: batch.id,
          oldValues: { status: batch.status },
          newValues: { status: 'PUBLISHED' },
        },
        tx,
      );
    });

    return this.getBatchById(actor, batch.id);
  }

  async lockBatch(actor: AuthenticatedActor, batchId: string) {
    const institutionId = actor.activeInstitutionId!;
    const batch = await this.prisma.resultBatch.findFirst({
      where: { id: batchId, institutionId },
    });
    if (!batch) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Result batch not found',
      );
    }
    if (batch.status !== 'PUBLISHED') {
      throw new DomainException(
        HttpStatus.CONFLICT,
        ErrorCodes.CONFLICT_STATE,
        `Only PUBLISHED batches can be locked (current: ${batch.status})`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.resultBatch.update({
        where: { id: batch.id },
        data: { status: 'LOCKED' },
      });

      await tx.resultPublicationHistory.create({
        data: {
          id: generateUuidV7(),
          institutionId,
          resultBatchId: batch.id,
          batchVersion: batch.version,
          action: 'LOCKED',
          fromStatus: batch.status,
          toStatus: 'LOCKED',
          actorUserId: actor.userId,
          actorStaffId: actor.staffProfileId,
          remarks: 'Result batch locked; edits require formal correction request',
        },
      });

      await this.auditLogs.record(
        {
          actorUserId: actor.userId,
          institutionId,
          actorRole: actor.roles[0] ?? null,
          action: 'RESULT_BATCH_LOCKED',
          entityType: 'ResultBatch',
          entityId: batch.id,
          oldValues: { status: batch.status },
          newValues: { status: 'LOCKED' },
        },
        tx,
      );
    });

    return this.getBatchById(actor, batch.id);
  }

  async getBatchHistory(actor: AuthenticatedActor, batchId: string) {
    const institutionId = actor.activeInstitutionId!;
    const batch = await this.prisma.resultBatch.findFirst({
      where: { id: batchId, institutionId },
      select: {
        id: true,
        subjectOfferingId: true,
        approvingDepartmentId: true,
        subjectDepartmentId: true,
      },
    });
    if (!batch) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Result batch not found',
      );
    }
    await this.assertBatchReadable(actor, batch);

    const history = await this.prisma.resultPublicationHistory.findMany({
      where: { institutionId, resultBatchId: batchId },
      orderBy: { createdAt: 'asc' },
    });

    return { items: history };
  }

  async withholdStudentResult(
    actor: AuthenticatedActor,
    studentResultId: string,
    dto: WithholdStudentResultDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const existing = await this.prisma.studentResult.findFirst({
      where: { id: studentResultId, institutionId },
    });
    if (!existing) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Student result not found',
      );
    }
    if (dto.isWithheld && !dto.reason?.trim()) {
      throw new DomainException(
        HttpStatus.BAD_REQUEST,
        ErrorCodes.VALIDATION_ERROR,
        'withhold reason is required when withholding a student result',
      );
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.studentResult.update({
        where: { id: existing.id },
        data: dto.isWithheld
          ? {
              isWithheld: true,
              withheldReason: dto.reason!.trim(),
              withheldByUserId: actor.userId,
              withheldAt: now,
              updatedByUserId: actor.userId,
            }
          : {
              isWithheld: false,
              withheldReason: null,
              withheldByUserId: null,
              withheldAt: null,
              updatedByUserId: actor.userId,
            },
      });

      await this.auditLogs.record(
        {
          actorUserId: actor.userId,
          institutionId,
          actorRole: actor.roles[0] ?? null,
          action: dto.isWithheld
            ? 'STUDENT_RESULT_WITHHELD'
            : 'STUDENT_RESULT_RELEASED',
          entityType: 'StudentResult',
          entityId: row.id,
          oldValues: { isWithheld: existing.isWithheld },
          newValues: {
            isWithheld: dto.isWithheld,
            withheldReason: row.withheldReason,
          },
        },
        tx,
      );

      return row;
    });

    return serializeStudentResultRow(updated, false);
  }

  async createCorrection(
    actor: AuthenticatedActor,
    dto: CreateResultCorrectionDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    if (!actor.staffProfileId) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Active staff profile required to file a result correction',
      );
    }

    const batch = await this.prisma.resultBatch.findFirst({
      where: { id: dto.resultBatchId, institutionId },
    });
    if (!batch) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Result batch not found',
      );
    }

    await assertOfferingStaffScope(this.prisma, actor, batch.subjectOfferingId);

    if (batch.status !== 'PUBLISHED' && batch.status !== 'LOCKED') {
      throw new DomainException(
        HttpStatus.CONFLICT,
        ErrorCodes.CONFLICT_STATE,
        'Post-publication corrections apply only to PUBLISHED or LOCKED batches',
      );
    }

    const sr = await this.prisma.studentResult.findFirst({
      where: {
        id: dto.studentResultId,
        institutionId,
        resultBatchId: batch.id,
      },
    });
    if (!sr) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Student result not found in this batch',
      );
    }

    let compMark: any = null;
    if (dto.studentComponentMarkId) {
      compMark = await this.prisma.studentComponentMark.findFirst({
        where: {
          id: dto.studentComponentMarkId,
          institutionId,
          studentResultId: sr.id,
        },
        include: { assessmentComponent: true },
      });
      if (!compMark) {
        throw new DomainException(
          HttpStatus.NOT_FOUND,
          ErrorCodes.RESOURCE_NOT_FOUND,
          'Student component mark not found',
        );
      }
    }

    if (
      dto.proposedValues.marksObtained !== undefined &&
      dto.proposedValues.marksObtained !== null
    ) {
      const cap = compMark
        ? Number(compMark.assessmentComponent.maxMarks)
        : Number(batch.maxMarks);
      if (dto.proposedValues.marksObtained > cap) {
        throw new DomainException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCodes.MARKS_EXCEED_MAX,
          `Proposed marks (${dto.proposedValues.marksObtained}) exceed maximum allowed (${cap})`,
        );
      }
    }

    const approvingDept = await this.prisma.department.findFirst({
      where: { id: batch.approvingDepartmentId, institutionId },
      select: { hodStaffId: true },
    });
    const escalatedToPrincipal =
      !approvingDept?.hodStaffId ||
      approvingDept.hodStaffId === actor.staffProfileId;

    const previousValues = compMark
      ? {
          marksObtained:
            compMark.marksObtained !== null
              ? Number(compMark.marksObtained)
              : null,
          isAbsent: compMark.isAbsent,
          isExempted: compMark.isExempted,
        }
      : {
          totalMarksObtained:
            sr.totalMarksObtained !== null
              ? Number(sr.totalMarksObtained)
              : null,
          isAbsent: sr.isAbsent,
          isExempted: sr.isExempted,
          isWithheld: sr.isWithheld,
        };

    const created = await this.prisma.$transaction(async (tx) => {
      const req = await tx.resultCorrectionRequest.create({
        data: {
          id: generateUuidV7(),
          institutionId,
          resultBatchId: batch.id,
          studentResultId: sr.id,
          studentComponentMarkId: dto.studentComponentMarkId ?? null,
          requestedByStaffId: actor.staffProfileId!,
          correctionType: dto.correctionType,
          previousValues: previousValues as Prisma.InputJsonValue,
          proposedValues: dto.proposedValues as unknown as Prisma.InputJsonValue,
          reason: dto.reason.trim(),
          status: 'PENDING',
          escalatedToPrincipal,
        },
      });

      await this.auditLogs.record(
        {
          actorUserId: actor.userId,
          institutionId,
          actorRole: actor.roles[0] ?? null,
          action: 'RESULT_CORRECTION_REQUESTED',
          entityType: 'ResultCorrectionRequest',
          entityId: req.id,
          newValues: {
            resultBatchId: batch.id,
            correctionType: dto.correctionType,
            escalatedToPrincipal,
          },
        },
        tx,
      );

      return req;
    });

    return created;
  }

  async listCorrections(
    actor: AuthenticatedActor,
    query: ListResultCorrectionsQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const visibilityWhere = await this.subjectsService.buildOfferingVisibilityWhere(
      actor,
    );

    const where: Prisma.ResultCorrectionRequestWhereInput = {
      institutionId,
      ...(query.resultBatchId ? { resultBatchId: query.resultBatchId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(!actor.roles.includes('PRINCIPAL')
        ? actor.roles.includes('HOD')
          ? {
              resultBatch: {
                OR: [
                  { approvingDepartmentId: { in: actor.headedDepartmentIds } },
                  { subjectDepartmentId: { in: actor.headedDepartmentIds } },
                  { subjectOffering: visibilityWhere },
                ],
              },
            }
          : {
              requestedByStaffId: actor.staffProfileId ?? undefined,
            }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.resultCorrectionRequest.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.resultCorrectionRequest.count({ where }),
    ]);

    return {
      items,
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async reviewCorrection(
    actor: AuthenticatedActor,
    correctionId: string,
    dto: ReviewResultCorrectionDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    if (!actor.staffProfileId) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Active staff profile required to review correction requests',
      );
    }

    const req = await this.prisma.resultCorrectionRequest.findFirst({
      where: { id: correctionId, institutionId },
      include: {
        resultBatch: {
          include: {
            gradingScheme: true,
            subjectOffering: { include: { subject: { select: { credits: true } } } },
          },
        },
        studentResult: true,
      },
    });
    if (!req) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Result correction request not found',
      );
    }
    if (req.status !== 'PENDING') {
      throw new DomainException(
        HttpStatus.CONFLICT,
        ErrorCodes.CONFLICT_STATE,
        `Correction request already resolved (${req.status})`,
      );
    }

    if (req.requestedByStaffId === actor.staffProfileId) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.SELF_APPROVAL_FORBIDDEN,
        'Requester cannot approve or reject their own result correction request',
      );
    }

    const batch = req.resultBatch;
    if (req.escalatedToPrincipal) {
      const approvingDept = await this.prisma.department.findFirst({
        where: { id: batch.approvingDepartmentId, institutionId },
        select: { hodStaffId: true },
      });
      if (
        !actor.roles.includes('PRINCIPAL') ||
        approvingDept?.hodStaffId === actor.staffProfileId
      ) {
        throw new DomainException(
          HttpStatus.FORBIDDEN,
          ErrorCodes.FORBIDDEN_ROLE,
          'Escalated result corrections require independent Principal review',
        );
      }
    } else {
      assertDepartmentScope(
        actor,
        [batch.approvingDepartmentId, batch.subjectDepartmentId],
        'Result correction is outside your department approval authority',
      );
    }

    const now = new Date();
    if (dto.decision === 'REJECT') {
      const rejected = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.resultCorrectionRequest.update({
          where: { id: req.id },
          data: {
            status: 'REJECTED',
            reviewedByStaffId: actor.staffProfileId,
            reviewedAt: now,
            reviewRemarks: dto.remarks?.trim() ?? null,
          },
        });
        await this.auditLogs.record(
          {
            actorUserId: actor.userId,
            institutionId,
            actorRole: actor.roles[0] ?? null,
            action: 'RESULT_CORRECTION_REJECTED',
            entityType: 'ResultCorrectionRequest',
            entityId: req.id,
            newValues: { status: 'REJECTED' },
          },
          tx,
        );
        return updated;
      });
      return rejected;
    }

    const proposed = (req.proposedValues ?? {}) as ProposedCorrectionValuesDto;
    const credits = Number(batch.subjectOffering.subject.credits);

    const applied = await this.prisma.$transaction(async (tx) => {
      if (req.correctionType === 'WITHHOLD_TOGGLE') {
        const withhold = Boolean(proposed.isWithheld);
        if (withhold && !proposed.withheldReason?.trim()) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.VALIDATION_ERROR,
            'withheldReason is required when toggling withhold ON',
          );
        }
        await tx.studentResult.update({
          where: { id: req.studentResultId },
          data: withhold
            ? {
                isWithheld: true,
                withheldReason: proposed.withheldReason!.trim(),
                withheldByUserId: actor.userId,
                withheldAt: now,
                updatedByUserId: actor.userId,
              }
            : {
                isWithheld: false,
                withheldReason: null,
                withheldByUserId: null,
                withheldAt: null,
                updatedByUserId: actor.userId,
              },
        });
      } else {
        if (req.studentComponentMarkId) {
          const cm = await tx.studentComponentMark.findFirstOrThrow({
            where: { id: req.studentComponentMarkId, institutionId },
            include: { assessmentComponent: true },
          });
          const nextAbsent = proposed.isAbsent ?? cm.isAbsent;
          const nextExempt = proposed.isExempted ?? cm.isExempted;
          const nextMarks =
            nextAbsent || nextExempt
              ? null
              : (proposed.marksObtained ??
                (cm.marksObtained !== null ? Number(cm.marksObtained) : 0));
          if (
            nextMarks !== null &&
            nextMarks > Number(cm.assessmentComponent.maxMarks)
          ) {
            throw new DomainException(
              HttpStatus.UNPROCESSABLE_ENTITY,
              ErrorCodes.MARKS_EXCEED_MAX,
              `Proposed marks (${nextMarks}) exceed component maximum (${Number(cm.assessmentComponent.maxMarks)})`,
            );
          }

          await tx.studentComponentMark.update({
            where: { id: cm.id },
            data: {
              marksObtained: nextMarks,
              isAbsent: nextAbsent,
              isExempted: nextExempt,
              remarks: proposed.remarks ?? cm.remarks,
              updatedByUserId: actor.userId,
            },
          });
        }

        const storedCompMarks = await tx.studentComponentMark.findMany({
          where: { institutionId, studentResultId: req.studentResultId },
          include: { assessmentComponent: true },
        });
        const componentRows = storedCompMarks.map((scm) => ({
          maxMarks: Number(scm.assessmentComponent.maxMarks),
          minPassingMarks: Number(scm.assessmentComponent.minPassingMarks),
          weightPercentage: Number(scm.assessmentComponent.weightPercentage),
          isMandatoryToPass: scm.assessmentComponent.isMandatoryToPass,
          marksObtained:
            scm.marksObtained !== null ? Number(scm.marksObtained) : null,
          isAbsent: scm.isAbsent,
        }));

        const evaluated = await this.evaluateForBatch(batch, batch.gradingScheme, {
          isAbsent: proposed.isAbsent ?? req.studentResult.isAbsent,
          isExempted: proposed.isExempted ?? req.studentResult.isExempted,
          directMarks:
            componentRows.length > 0
              ? undefined
              : (proposed.marksObtained ??
                (req.studentResult.totalMarksObtained !== null
                  ? Number(req.studentResult.totalMarksObtained)
                  : null)),
          componentRows,
        });

        await tx.studentResult.update({
          where: { id: req.studentResultId },
          data: {
            isAbsent: evaluated.isAbsent,
            isExempted: evaluated.isExempted,
            totalMarksObtained: evaluated.totalMarksObtained,
            totalMaxMarks: evaluated.totalMaxMarks,
            percentage: evaluated.percentage,
            grade: evaluated.grade,
            gradePoints: evaluated.gradePoints,
            resultStatus: evaluated.resultStatus,
            creditsEarned: evaluated.resultStatus === 'PASS' ? credits : 0,
            updatedByUserId: actor.userId,
          },
        });
      }

      const bumpedBatch = await tx.resultBatch.update({
        where: { id: batch.id },
        data: { version: { increment: 1 } },
      });

      const updatedCorrection = await tx.resultCorrectionRequest.update({
        where: { id: req.id },
        data: {
          status: 'APPLIED',
          reviewedByStaffId: actor.staffProfileId,
          reviewedAt: now,
          reviewRemarks: dto.remarks?.trim() ?? null,
          appliedByUserId: actor.userId,
          appliedAt: now,
          resultingBatchVersion: bumpedBatch.version,
        },
      });

      await tx.resultPublicationHistory.create({
        data: {
          id: generateUuidV7(),
          institutionId,
          resultBatchId: batch.id,
          batchVersion: bumpedBatch.version,
          action: 'REPUBLISHED',
          fromStatus: batch.status,
          toStatus: batch.status,
          actorUserId: actor.userId,
          actorStaffId: actor.staffProfileId,
          remarks: `Correction ${req.id} applied (${req.correctionType}): ${dto.remarks ?? req.reason}`,
          snapshotSummary: {
            correctionRequestId: req.id,
            studentResultId: req.studentResultId,
            previousVersion: batch.version,
            resultingBatchVersion: bumpedBatch.version,
          } as Prisma.InputJsonValue,
        },
      });

      await this.outbox.enqueue(tx, {
        institutionId,
        aggregateType: 'ResultCorrectionRequest',
        aggregateId: req.id,
        eventType: 'results.correction_applied',
        queueName: QUEUES.NOTIFICATIONS,
        idempotencyKey: `result-correction-applied:${req.id}:${bumpedBatch.version}`,
        payload: {
          resultBatchId: batch.id,
          studentResultId: req.studentResultId,
          studentProfileId: req.studentResult.studentProfileId,
          resultingBatchVersion: bumpedBatch.version,
        },
      });

      await this.auditLogs.record(
        {
          actorUserId: actor.userId,
          institutionId,
          actorRole: actor.roles[0] ?? null,
          action: 'RESULT_CORRECTION_APPLIED',
          entityType: 'ResultCorrectionRequest',
          entityId: req.id,
          oldValues: { batchVersion: batch.version },
          newValues: {
            status: 'APPLIED',
            resultingBatchVersion: bumpedBatch.version,
          },
        },
        tx,
      );

      return updatedCorrection;
    });

    return applied;
  }

  async getStudentResults(
    actor: AuthenticatedActor,
    studentId: string,
    query: StudentResultsQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const student = await this.prisma.studentProfile.findFirst({
      where: { id: studentId, institutionId, deletedAt: null },
    });
    if (!student) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Student not found',
      );
    }

    const isStudentRoleOnly =
      actor.roles.length === 1 && actor.roles.includes('STUDENT');
    const isParentRoleOnly =
      actor.roles.length === 1 && actor.roles.includes('PARENT');

    if (actor.roles.includes('STUDENT') && !actor.roles.some((r) => ['TEACHER', 'HOD', 'PRINCIPAL'].includes(r))) {
      if (actor.studentProfileId !== studentId) {
        throw new DomainException(
          HttpStatus.FORBIDDEN,
          ErrorCodes.FORBIDDEN_SCOPE,
          'Students can only view their own published results',
        );
      }
    } else if (
      actor.roles.includes('PARENT') &&
      !actor.roles.some((r) => ['TEACHER', 'HOD', 'PRINCIPAL'].includes(r))
    ) {
      if (!actor.membershipId) {
        throw new DomainException(
          HttpStatus.FORBIDDEN,
          ErrorCodes.NO_ACTIVE_MEMBERSHIP,
          'Active membership required',
        );
      }
      await this.parentsService.assertParentChildAccess(
        institutionId,
        actor.membershipId,
        studentId,
        'canViewResults',
      );
    } else if (actor.roles.includes('HOD') && !actor.roles.includes('PRINCIPAL')) {
      assertDepartmentScope(actor, [student.homeDepartmentId]);
    }

    const allowUnpublished =
      Boolean(query.includeUnpublished) &&
      actor.roles.some((r) => ['TEACHER', 'HOD', 'PRINCIPAL'].includes(r));
    const maskWithheld =
      !actor.roles.some((r) => ['TEACHER', 'HOD', 'PRINCIPAL'].includes(r)) ||
      isStudentRoleOnly ||
      isParentRoleOnly;

    const results = await this.prisma.studentResult.findMany({
      where: {
        institutionId,
        studentProfileId: studentId,
        resultBatch: {
          ...(query.academicTermId ? { academicTermId: query.academicTermId } : {}),
          ...(query.examCycleId ? { examCycleId: query.examCycleId } : {}),
          ...(allowUnpublished
            ? {}
            : { status: { in: ['PUBLISHED', 'LOCKED'] } }),
        },
      },
      include: {
        resultBatch: {
          select: {
            id: true,
            status: true,
            version: true,
            publishedAt: true,
            academicTermId: true,
            examCycle: { select: { id: true, code: true, name: true, examType: true } },
            subjectOffering: {
              select: {
                id: true,
                subject: { select: { id: true, code: true, name: true, credits: true } },
              },
            },
          },
        },
        componentMarks: {
          include: {
            assessmentComponent: {
              select: { id: true, code: true, name: true, maxMarks: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return {
      studentProfileId: studentId,
      items: results.map((r) => serializeStudentResultRow(r, maskWithheld)),
    };
  }

  async listTermSummaries(
    actor: AuthenticatedActor,
    query: ListTermSummariesQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const isStaff = actor.roles.some((r) =>
      ['TEACHER', 'HOD', 'PRINCIPAL'].includes(r),
    );

    let scopedStudentId = query.studentProfileId;
    if (!isStaff) {
      if (actor.roles.includes('STUDENT')) {
        if (scopedStudentId && scopedStudentId !== actor.studentProfileId) {
          throw new DomainException(
            HttpStatus.FORBIDDEN,
            ErrorCodes.FORBIDDEN_SCOPE,
            'Students can only inspect their own term summaries',
          );
        }
        scopedStudentId = actor.studentProfileId ?? undefined;
      } else if (actor.roles.includes('PARENT')) {
        if (!scopedStudentId) {
          throw new DomainException(
            HttpStatus.BAD_REQUEST,
            ErrorCodes.VALIDATION_ERROR,
            'studentProfileId is required when querying parent term summaries',
          );
        }
        await this.parentsService.assertParentChildAccess(
          institutionId,
          actor.membershipId!,
          scopedStudentId,
          'canViewResults',
        );
      }
    }

    const where: Prisma.StudentTermSummaryWhereInput = {
      institutionId,
      ...(query.academicTermId ? { academicTermId: query.academicTermId } : {}),
      ...(scopedStudentId ? { studentProfileId: scopedStudentId } : {}),
      ...(query.curriculumSemesterId
        ? { curriculumSemesterId: query.curriculumSemesterId }
        : {}),
      ...(!isStaff
        ? { isPublished: true }
        : query.isPublished !== undefined
          ? { isPublished: query.isPublished }
          : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.studentTermSummary.findMany({
        where,
        include: {
          academicTerm: { select: { id: true, name: true, termType: true } },
          curriculumSemester: { select: { id: true, code: true, name: true } },
          studentProfile: { select: { id: true, admissionNumber: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.studentTermSummary.count({ where }),
    ]);

    return {
      items: items.map((item) => ({
        ...item,
        totalCreditsAttempted: Number(item.totalCreditsAttempted),
        totalCreditsEarned: Number(item.totalCreditsEarned),
        sgpa: item.sgpa !== null ? Number(item.sgpa) : null,
        cgpa: item.cgpa !== null ? Number(item.cgpa) : null,
      })),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  private pickAuthoritativeResults(
    rows: Array<{
      id: string;
      resultBatchId: string;
      isWithheld: boolean;
      resultStatus: 'PASS' | 'FAIL' | 'ABSENT' | 'WITHHELD' | 'EXEMPTED';
      gradePoints: unknown;
      resultBatch: {
        subjectOfferingId: string;
        academicTermId: string;
        examCycle: { examType: string };
        subjectOffering: { subject: { credits: unknown } };
      };
    }>,
  ) {
    const chosen = new Map<string, (typeof rows)[number]>();
    for (const row of rows) {
      const key = `${row.resultBatch.academicTermId}:${row.resultBatch.subjectOfferingId}`;
      const existing = chosen.get(key);
      if (!existing) {
        chosen.set(key, row);
        continue;
      }
      const wNew = CYCLE_WEIGHT[row.resultBatch.examCycle.examType] ?? 0;
      const wOld = CYCLE_WEIGHT[existing.resultBatch.examCycle.examType] ?? 0;
      if (wNew >= wOld) {
        chosen.set(key, row);
      }
    }
    return Array.from(chosen.values());
  }

  async computeTermSummaries(
    actor: AuthenticatedActor,
    dto: ComputeTermSummariesDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const term = await this.prisma.academicTerm.findFirst({
      where: { id: dto.academicTermId, institutionId },
    });
    if (!term) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Academic term not found',
      );
    }

    const scheme = await this.prisma.gradingScheme.findFirst({
      where: { id: dto.gradingSchemeId, institutionId, isActive: true },
    });
    if (!scheme) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Active grading scheme not found',
      );
    }
    if (!scheme.isFormulaValidated) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.GRADING_FORMULA_NOT_VALIDATED,
        'Term SGPA/CGPA cannot be computed until Principal validates the grading scheme formula',
      );
    }

    const enrollments = await this.prisma.studentEnrollment.findMany({
      where: {
        institutionId,
        academicTermId: term.id,
        enrollmentStatus: { in: ['ACTIVE', 'PROMOTED'] },
        ...(dto.curriculumSemesterId
          ? { curriculumSemesterId: dto.curriculumSemesterId }
          : {}),
        ...(dto.studentProfileIds && dto.studentProfileIds.length > 0
          ? { studentProfileId: { in: dto.studentProfileIds } }
          : {}),
      },
      orderBy: { createdAt: 'asc' },
    });

    const uniqueStudents = new Map<string, string>();
    for (const enr of enrollments) {
      if (!uniqueStudents.has(enr.studentProfileId)) {
        uniqueStudents.set(enr.studentProfileId, enr.curriculumSemesterId);
      }
    }

    const priorAndCurrentTerms = await this.prisma.academicTerm.findMany({
      where: {
        institutionId,
        startDate: { lte: term.startDate },
      },
      select: { id: true },
    });
    const eligibleTermIds = priorAndCurrentTerms.map((t) => t.id);

    const results: any[] = [];
    await this.prisma.$transaction(async (tx) => {
      for (const [studentProfileId, curriculumSemesterId] of uniqueStudents.entries()) {
        const studentRows = await tx.studentResult.findMany({
          where: {
            institutionId,
            studentProfileId,
            resultBatch: {
              academicTermId: { in: eligibleTermIds },
              status: { in: ['PUBLISHED', 'LOCKED'] },
            },
          },
          include: {
            resultBatch: {
              select: {
                subjectOfferingId: true,
                academicTermId: true,
                examCycle: { select: { examType: true } },
                subjectOffering: {
                  select: { subject: { select: { credits: true } } },
                },
              },
            },
          },
        });

        const authoritativeAll = this.pickAuthoritativeResults(
          studentRows.map((sr) => ({
            ...sr,
            resultStatus: sr.isWithheld ? 'WITHHELD' : sr.resultStatus,
          })),
        );
        const authoritativeTerm = authoritativeAll.filter(
          (r) => r.resultBatch.academicTermId === term.id,
        );

        const termOutcome = this.gradingService.computeTermGpa(
          scheme,
          authoritativeTerm.map((r) => ({
            credits: Number(r.resultBatch.subjectOffering.subject.credits),
            gradePoints: r.gradePoints !== null ? Number(r.gradePoints) : null,
            resultStatus: r.isWithheld ? 'WITHHELD' : r.resultStatus,
          })),
        );

        const cumOutcome = this.gradingService.computeTermGpa(
          scheme,
          authoritativeAll.map((r) => ({
            credits: Number(r.resultBatch.subjectOffering.subject.credits),
            gradePoints: r.gradePoints !== null ? Number(r.gradePoints) : null,
            resultStatus: r.isWithheld ? 'WITHHELD' : r.resultStatus,
          })),
        );

        const existingSummary = await tx.studentTermSummary.findFirst({
          where: { institutionId, studentProfileId, academicTermId: term.id },
        });

        const dataPayload = {
          curriculumSemesterId,
          gradingSchemeId: scheme.id,
          totalCreditsAttempted: termOutcome.totalCreditsAttempted,
          totalCreditsEarned: termOutcome.totalCreditsEarned,
          sgpa: termOutcome.sgpa,
          cgpa: termOutcome.termResultStatus === 'WITHHELD' ? null : cumOutcome.sgpa,
          overallStatus: termOutcome.termResultStatus,
        };

        const row = existingSummary
          ? await tx.studentTermSummary.update({
              where: { id: existingSummary.id },
              data: dataPayload,
            })
          : await tx.studentTermSummary.create({
              data: {
                id: generateUuidV7(),
                institutionId,
                studentProfileId,
                academicTermId: term.id,
                isPublished: false,
                ...dataPayload,
              },
            });

        results.push({
          ...row,
          totalCreditsAttempted: Number(row.totalCreditsAttempted),
          totalCreditsEarned: Number(row.totalCreditsEarned),
          sgpa: row.sgpa !== null ? Number(row.sgpa) : null,
          cgpa: row.cgpa !== null ? Number(row.cgpa) : null,
        });
      }

      await this.auditLogs.record(
        {
          actorUserId: actor.userId,
          institutionId,
          actorRole: actor.roles[0] ?? null,
          action: 'TERM_SUMMARIES_COMPUTED',
          entityType: 'AcademicTerm',
          entityId: term.id,
          newValues: {
            gradingSchemeId: scheme.id,
            computedCount: results.length,
          },
        },
        tx,
      );
    });

    return { items: results, computedCount: results.length };
  }

  async publishTermSummaries(
    actor: AuthenticatedActor,
    dto: PublishTermSummariesDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const summaries = await this.prisma.studentTermSummary.findMany({
      where: {
        institutionId,
        academicTermId: dto.academicTermId,
        ...(dto.studentProfileIds && dto.studentProfileIds.length > 0
          ? { studentProfileId: { in: dto.studentProfileIds } }
          : {}),
      },
      include: { gradingScheme: true },
    });

    if (summaries.length === 0) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'No computed term summaries found for publication',
      );
    }

    const unvalidated = summaries.find((s) => !s.gradingScheme.isFormulaValidated);
    if (unvalidated) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.GRADING_FORMULA_NOT_VALIDATED,
        'Cannot publish term summaries associated with an unvalidated grading scheme',
      );
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.studentTermSummary.updateMany({
        where: {
          institutionId,
          id: { in: summaries.map((s) => s.id) },
        },
        data: {
          isPublished: true,
          publishedAt: now,
          publishedByUserId: actor.userId,
        },
      });

      await this.outbox.enqueue(tx, {
        institutionId,
        aggregateType: 'AcademicTerm',
        aggregateId: dto.academicTermId,
        eventType: 'results.term_summaries_published',
        queueName: QUEUES.NOTIFICATIONS,
        idempotencyKey: `term-summaries-publish:${dto.academicTermId}:${now.getTime()}`,
        payload: {
          academicTermId: dto.academicTermId,
          publishedCount: summaries.length,
        },
      });

      await this.auditLogs.record(
        {
          actorUserId: actor.userId,
          institutionId,
          actorRole: actor.roles[0] ?? null,
          action: 'TERM_SUMMARIES_PUBLISHED',
          entityType: 'AcademicTerm',
          entityId: dto.academicTermId,
          newValues: { publishedCount: summaries.length },
        },
        tx,
      );
    });

    return {
      academicTermId: dto.academicTermId,
      publishedCount: summaries.length,
      publishedAt: now,
    };
  }
}

@ApiTags('Results & Term Summaries')
@ApiBearerAuth()
@Controller('results')
export class ResultsController {
  constructor(
    @Inject(ResultsService) private readonly resultsService: ResultsService,
  ) {}

  @Get('batches')
  @RequirePermissions(
    PERMISSIONS.RESULT_DRAFT_MANAGE,
    PERMISSIONS.RESULT_APPROVE_L1,
    PERMISSIONS.RESULT_APPROVE_L2,
    PERMISSIONS.RESULT_PUBLISH,
  )
  @ApiOperation({ summary: 'List result batches within authorized scope' })
  listBatches(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListResultBatchesQueryDto,
  ) {
    return this.resultsService.listBatches(actor, query);
  }

  @Post('batches')
  @RequirePermissions(PERMISSIONS.RESULT_DRAFT_MANAGE)
  @ApiOperation({ summary: 'Initialize result batch for offering & exam cycle' })
  createBatch(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateResultBatchDto,
  ) {
    return this.resultsService.createBatch(actor, dto);
  }

  @Get('batches/:batchId')
  @RequirePermissions(
    PERMISSIONS.RESULT_DRAFT_MANAGE,
    PERMISSIONS.RESULT_APPROVE_L1,
    PERMISSIONS.RESULT_APPROVE_L2,
    PERMISSIONS.RESULT_PUBLISH,
  )
  @ApiOperation({ summary: 'Get detailed result batch and marks entries' })
  getBatchById(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('batchId', new ParseUUIDPipe()) batchId: string,
  ) {
    return this.resultsService.getBatchById(actor, batchId);
  }

  @Put('batches/:batchId/marks')
  @RequirePermissions(PERMISSIONS.RESULT_DRAFT_MANAGE)
  @ApiOperation({
    summary: 'Bulk upsert student component marks and recompute result grades',
  })
  upsertMarks(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('batchId', new ParseUUIDPipe()) batchId: string,
    @Body() dto: UpsertBatchMarksDto,
  ) {
    return this.resultsService.upsertBatchMarks(actor, batchId, dto);
  }

  @Post('batches/:batchId/submit')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.RESULT_SUBMIT)
  @ApiOperation({
    summary: 'Submit result batch for review (auto-escalating HOD conflicts)',
  })
  submitBatch(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('batchId', new ParseUUIDPipe()) batchId: string,
    @Body() dto: SubmitResultBatchDto,
  ) {
    return this.resultsService.submitBatch(actor, batchId, dto);
  }

  @Post('batches/:batchId/review-l1')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.RESULT_APPROVE_L1)
  @ApiOperation({
    summary: 'L1 maker-checker review (HOD or escalated independent Principal)',
  })
  reviewL1(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('batchId', new ParseUUIDPipe()) batchId: string,
    @Body() dto: ReviewResultBatchDto,
  ) {
    return this.resultsService.reviewL1(actor, batchId, dto);
  }

  @Post('batches/:batchId/review-l2')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.RESULT_APPROVE_L2)
  @ApiOperation({ summary: 'Secondary subject department HOD/Principal review' })
  reviewL2(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('batchId', new ParseUUIDPipe()) batchId: string,
    @Body() dto: ReviewResultBatchDto,
  ) {
    return this.resultsService.reviewL2(actor, batchId, dto);
  }

  @Post('batches/:batchId/publish')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.RESULT_PUBLISH)
  @ApiOperation({ summary: 'Publish approved result batch' })
  publishBatch(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('batchId', new ParseUUIDPipe()) batchId: string,
  ) {
    return this.resultsService.publishBatch(actor, batchId);
  }

  @Post('batches/:batchId/lock')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.RESULT_LOCK)
  @ApiOperation({ summary: 'Lock published result batch' })
  lockBatch(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('batchId', new ParseUUIDPipe()) batchId: string,
  ) {
    return this.resultsService.lockBatch(actor, batchId);
  }

  @Get('batches/:batchId/history')
  @RequirePermissions(
    PERMISSIONS.RESULT_DRAFT_MANAGE,
    PERMISSIONS.RESULT_APPROVE_L1,
    PERMISSIONS.RESULT_APPROVE_L2,
    PERMISSIONS.RESULT_PUBLISH,
    PERMISSIONS.RESULT_CORRECTION_REVIEW,
  )
  @ApiOperation({ summary: 'View append-only result publication history' })
  getBatchHistory(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('batchId', new ParseUUIDPipe()) batchId: string,
  ) {
    return this.resultsService.getBatchHistory(actor, batchId);
  }

  @Patch('student-results/:id/withhold')
  @RequirePermissions(PERMISSIONS.RESULT_WITHHOLD)
  @ApiOperation({ summary: 'Withhold or release an individual student result' })
  withholdStudentResult(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: WithholdStudentResultDto,
  ) {
    return this.resultsService.withholdStudentResult(actor, id, dto);
  }

  @Post('corrections')
  @RequirePermissions(PERMISSIONS.RESULT_CORRECTION_REQUEST)
  @ApiOperation({ summary: 'Request post-publication or post-lock correction' })
  createCorrection(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateResultCorrectionDto,
  ) {
    return this.resultsService.createCorrection(actor, dto);
  }

  @Get('corrections')
  @RequirePermissions(
    PERMISSIONS.RESULT_CORRECTION_REQUEST,
    PERMISSIONS.RESULT_CORRECTION_REVIEW,
    PERMISSIONS.RESULT_PUBLISH,
  )
  @ApiOperation({ summary: 'List result correction requests' })
  listCorrections(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListResultCorrectionsQueryDto,
  ) {
    return this.resultsService.listCorrections(actor, query);
  }

  @Post('corrections/:id/review')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.RESULT_CORRECTION_REVIEW)
  @ApiOperation({
    summary:
      'Approve or reject post-publication correction with maker-checker & version bump',
  })
  reviewCorrection(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReviewResultCorrectionDto,
  ) {
    return this.resultsService.reviewCorrection(actor, id, dto);
  }

  @Get('students/:studentId')
  @RequirePermissions(PERMISSIONS.RESULT_READ_PUBLISHED)
  @ApiOperation({
    summary: 'View student published results (withhold-masked for student/parent)',
  })
  getStudentResults(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('studentId', new ParseUUIDPipe()) studentId: string,
    @Query() query: StudentResultsQueryDto,
  ) {
    return this.resultsService.getStudentResults(actor, studentId, query);
  }

  @Get('term-summaries')
  @RequirePermissions(
    PERMISSIONS.RESULT_READ_PUBLISHED,
    PERMISSIONS.RESULT_PUBLISH,
    PERMISSIONS.RESULT_APPROVE_L1,
    PERMISSIONS.RESULT_DRAFT_MANAGE,
  )
  @ApiOperation({ summary: 'List student SGPA/CGPA term summaries' })
  listTermSummaries(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListTermSummariesQueryDto,
  ) {
    return this.resultsService.listTermSummaries(actor, query);
  }

  @Post('term-summaries/compute')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.RESULT_PUBLISH)
  @ApiOperation({
    summary: 'Compute SGPA/CGPA summaries (requires Principal-validated grading formula)',
  })
  computeTermSummaries(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: ComputeTermSummariesDto,
  ) {
    return this.resultsService.computeTermSummaries(actor, dto);
  }

  @Post('term-summaries/publish')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.RESULT_PUBLISH)
  @ApiOperation({ summary: 'Publish validated term SGPA/CGPA summaries' })
  publishTermSummaries(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: PublishTermSummariesDto,
  ) {
    return this.resultsService.publishTermSummaries(actor, dto);
  }
}

@Module({
  imports: [
    AuditLogsModule,
    OutboxModule,
    GradingModule,
    EnrollmentsModule,
    ParentsModule,
    SubjectsModule,
  ],
  controllers: [ResultsController],
  providers: [ResultsService],
  exports: [ResultsService],
})
export class ResultsModule {}
