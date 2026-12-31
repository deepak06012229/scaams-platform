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
import {
  ErrorCodes,
  OUTBOX_TOPICS,
  PERMISSIONS,
  QUEUES,
} from '@scaams/constants';
import type { AuthenticatedActor } from '@scaams/shared-types';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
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
import { generateUuidV7 } from '../../../common/utils/uuid.util';
import {
  PrismaService,
  type TransactionClient,
} from '../../../infrastructure/database/prisma.module';
import { OutboxWriterService } from '../../../infrastructure/outbox/outbox.module';
import { SubjectsModule, SubjectsService } from '../../academic/subjects/subjects.module';
import {
  FilesModule,
  FilesService,
  serializeFileAsset,
} from '../../content/files/files.module';
import {
  AuditLogsModule,
  AuditLogsService,
} from '../../governance/audit-logs/audit-logs.module';
import {
  EnrollmentsModule,
  EnrollmentsService,
} from '../../people/enrollments/enrollments.module';
import { ParentsModule, ParentsService } from '../../people/parents/parents.module';

export class ListAssignmentsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  subjectOfferingId?: string;

  @ApiPropertyOptional({ enum: ['DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED'] })
  @IsOptional()
  @IsEnum(['DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED'])
  status?: 'DRAFT' | 'PUBLISHED' | 'CLOSED' | 'ARCHIVED';

  @ApiPropertyOptional({
    enum: ['HOMEWORK', 'LAB_WORK', 'PROJECT', 'QUIZ', 'CASE_STUDY'],
  })
  @IsOptional()
  @IsEnum(['HOMEWORK', 'LAB_WORK', 'PROJECT', 'QUIZ', 'CASE_STUDY'])
  assignmentType?: 'HOMEWORK' | 'LAB_WORK' | 'PROJECT' | 'QUIZ' | 'CASE_STUDY';

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dueBefore?: string;
}

export class CreateAssignmentDto {
  @ApiProperty()
  @IsUUID()
  subjectOfferingId!: string;

  @ApiProperty({ example: 'Assignment 1: Linked Lists & Stacks' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(250)
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  instructions?: string;

  @ApiProperty({
    enum: ['HOMEWORK', 'LAB_WORK', 'PROJECT', 'QUIZ', 'CASE_STUDY'],
  })
  @IsEnum(['HOMEWORK', 'LAB_WORK', 'PROJECT', 'QUIZ', 'CASE_STUDY'])
  assignmentType!: 'HOMEWORK' | 'LAB_WORK' | 'PROJECT' | 'QUIZ' | 'CASE_STUDY';

  @ApiProperty({ example: 20 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  maxMarks!: number;

  @ApiPropertyOptional({ example: 8 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  passingMarks?: number;

  @ApiProperty()
  @IsDateString()
  dueAt!: string;

  @ApiProperty({ default: false })
  @IsBoolean()
  allowLateSubmission!: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  lateCutoffAt?: string;

  @ApiProperty({
    enum: ['FILE_UPLOAD', 'TEXT_ENTRY', 'LINK', 'HYBRID', 'OFFLINE'],
  })
  @IsEnum(['FILE_UPLOAD', 'TEXT_ENTRY', 'LINK', 'HYBRID', 'OFFLINE'])
  submissionMode!: 'FILE_UPLOAD' | 'TEXT_ENTRY' | 'LINK' | 'HYBRID' | 'OFFLINE';

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUUID('all', { each: true })
  attachmentFileIds?: string[];
}

export class UpdateAssignmentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(250)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  instructions?: string | null;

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
  passingMarks?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dueAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowLateSubmission?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  lateCutoffAt?: string | null;
}

export class ListSubmissionsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: [
      'DRAFT',
      'SUBMITTED',
      'LATE_SUBMITTED',
      'UNDER_REVIEW',
      'RETURNED_FOR_REVISION',
      'GRADED',
    ],
  })
  @IsOptional()
  @IsEnum([
    'DRAFT',
    'SUBMITTED',
    'LATE_SUBMITTED',
    'UNDER_REVIEW',
    'RETURNED_FOR_REVISION',
    'GRADED',
  ])
  status?:
    | 'DRAFT'
    | 'SUBMITTED'
    | 'LATE_SUBMITTED'
    | 'UNDER_REVIEW'
    | 'RETURNED_FOR_REVISION'
    | 'GRADED';

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ obj, key }: { obj: Record<string, unknown>; key: string }) => {
    const raw = obj[key];
    if (raw === undefined || raw === null || raw === '') return undefined;
    if (raw === true || raw === 'true' || raw === '1') return true;
    if (raw === false || raw === 'false' || raw === '0') return false;
    return raw;
  })
  @IsBoolean()
  isLate?: boolean;
}

export class MySubmissionQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  studentProfileId?: string;
}

export class SubmitAssignmentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20000)
  submissionText?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ require_protocol: true })
  @MaxLength(1000)
  submissionUrl?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUUID('all', { each: true })
  fileAssetIds?: string[];

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  saveAsDraft?: boolean;
}

export class GradeSubmissionDto {
  @ApiProperty({ enum: ['GRADED', 'RETURNED_FOR_REVISION'] })
  @IsEnum(['GRADED', 'RETURNED_FOR_REVISION'])
  action!: 'GRADED' | 'RETURNED_FOR_REVISION';

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  marksObtained?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(2000)
  feedback?: string;
}

const ASSIGNMENT_SORT_FIELDS = ['dueAt', 'createdAt', 'title', 'status'] as const;

@Injectable()
export class AssignmentsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(OutboxWriterService) private readonly outbox: OutboxWriterService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
    @Inject(SubjectsService) private readonly subjectsService: SubjectsService,
    @Inject(EnrollmentsService)
    private readonly enrollmentsService: EnrollmentsService,
    @Inject(ParentsService) private readonly parentsService: ParentsService,
    @Inject(FilesService) private readonly filesService: FilesService,
  ) {}

  private async assertCanManageOffering(
    tx: PrismaService | TransactionClient,
    actor: AuthenticatedActor,
    subjectOfferingId: string,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const offering = await tx.subjectOffering.findFirst({
      where: { id: subjectOfferingId, institutionId },
      include: {
        subject: { select: { id: true, code: true, name: true, departmentId: true } },
        academicClass: { select: { id: true, departmentId: true } },
      },
    });
    if (!offering) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Subject offering not found',
      );
    }

    if (actor.roles.includes('PRINCIPAL')) return offering;

    if (actor.roles.includes('HOD')) {
      const depts = [
        offering.subject.departmentId,
        offering.academicClass?.departmentId,
      ].filter((d): d is string => !!d);
      if (depts.some((d) => actor.headedDepartmentIds.includes(d))) {
        return offering;
      }
    }

    if (actor.roles.includes('TEACHER') && actor.staffProfileId) {
      const assigned = await tx.subjectTeacher.findFirst({
        where: {
          institutionId,
          subjectOfferingId: offering.id,
          staffProfileId: actor.staffProfileId,
          isActive: true,
          unassignedAt: null,
        },
      });
      if (assigned) return offering;
    }

    throw new DomainException(
      HttpStatus.FORBIDDEN,
      ErrorCodes.FORBIDDEN_SCOPE,
      'You are not assigned to manage assignments for this offering',
    );
  }

  private shapeAssignment<
    T extends {
      maxMarks: unknown;
      passingMarks: unknown;
      attachments?: Array<Parameters<typeof serializeFileAsset>[0]>;
    },
  >(row: T) {
    return {
      ...row,
      maxMarks: Number(row.maxMarks),
      passingMarks:
        row.passingMarks !== null && row.passingMarks !== undefined
          ? Number(row.passingMarks)
          : null,
      ...(row.attachments
        ? { attachments: row.attachments.map(serializeFileAsset) }
        : {}),
    };
  }

  async list(actor: AuthenticatedActor, query: ListAssignmentsQueryDto) {
    const institutionId = actor.activeInstitutionId!;
    const skip = (query.page - 1) * query.limit;
    const sortBy = resolveSortField(query.sortBy, ASSIGNMENT_SORT_FIELDS, 'dueAt');
    const visibilityWhere =
      await this.subjectsService.buildOfferingVisibilityWhere(actor);

    const isStaff =
      actor.roles.includes('PRINCIPAL') ||
      actor.roles.includes('HOD') ||
      actor.roles.includes('TEACHER');

    if (actor.roles.includes('PARENT') && !isStaff) {
      const permittedLinks = await this.prisma.parentStudentLink.findMany({
        where: {
          institutionId,
          parentMembershipId: actor.membershipId!,
          verificationStatus: 'VERIFIED',
          canViewAssignments: true,
        },
        select: { id: true },
      });
      if (permittedLinks.length === 0) {
        return {
          items: [],
          pagination: buildPaginationMeta(query.page, query.limit, 0),
        };
      }
    }

    const where: Prisma.AssignmentWhereInput = {
      institutionId,
      deletedAt: null,
      subjectOffering: visibilityWhere,
      ...(!isStaff ? { status: { in: ['PUBLISHED', 'CLOSED'] } } : {}),
      ...(query.subjectOfferingId
        ? { subjectOfferingId: query.subjectOfferingId }
        : {}),
      ...(query.status && isStaff ? { status: query.status } : {}),
      ...(query.assignmentType ? { assignmentType: query.assignmentType } : {}),
      ...(query.dueBefore ? { dueAt: { lte: new Date(query.dueBefore) } } : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' } },
              { description: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [rows, totalItems] = await Promise.all([
      this.prisma.assignment.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { [sortBy]: query.sortOrder },
        include: {
          subjectOffering: {
            include: {
              subject: { select: { id: true, code: true, name: true } },
              division: { select: { id: true, name: true } },
            },
          },
          attachments: { where: { deletedAt: null } },
          _count: { select: { submissions: true } },
        },
      }),
      this.prisma.assignment.count({ where }),
    ]);

    return {
      items: rows.map((r) => this.shapeAssignment(r)),
      pagination: buildPaginationMeta(query.page, query.limit, totalItems),
    };
  }

  async getById(actor: AuthenticatedActor, id: string) {
    const institutionId = actor.activeInstitutionId!;
    const raw = await this.prisma.assignment.findFirst({
      where: { id, institutionId, deletedAt: null },
      select: { id: true },
    });
    if (!raw) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Assignment not found',
      );
    }

    const visibilityWhere =
      await this.subjectsService.buildOfferingVisibilityWhere(actor);
    const asgn = await this.prisma.assignment.findFirst({
      where: {
        id,
        institutionId,
        deletedAt: null,
        subjectOffering: visibilityWhere,
      },
      include: {
        subjectOffering: {
          include: {
            subject: { select: { id: true, code: true, name: true } },
            division: { select: { id: true, name: true } },
          },
        },
        attachments: { where: { deletedAt: null } },
      },
    });
    if (!asgn) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Assignment is outside your offering visibility scope',
      );
    }

    const isStaff =
      actor.roles.includes('PRINCIPAL') ||
      actor.roles.includes('HOD') ||
      actor.roles.includes('TEACHER');
    if (!isStaff && (asgn.status === 'DRAFT' || asgn.status === 'ARCHIVED')) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Draft or archived assignments are restricted to teaching staff',
      );
    }

    return this.shapeAssignment(asgn);
  }

  async create(actor: AuthenticatedActor, dto: CreateAssignmentDto) {
    const institutionId = actor.activeInstitutionId!;
    if (!actor.staffProfileId) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'Active staff profile required to create assignments',
      );
    }

    if (
      dto.passingMarks !== undefined &&
      dto.passingMarks > dto.maxMarks
    ) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'passingMarks cannot exceed maxMarks',
      );
    }

    const dueAt = new Date(dto.dueAt);
    const lateCutoffAt = dto.lateCutoffAt ? new Date(dto.lateCutoffAt) : null;
    if (lateCutoffAt && lateCutoffAt < dueAt) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'lateCutoffAt must be on or after dueAt',
      );
    }

    return this.prisma.runInTransaction(
      async (tx) => {
        await this.assertCanManageOffering(tx, actor, dto.subjectOfferingId);

        const asgnId = generateUuidV7();
        await tx.assignment.create({
          data: {
            id: asgnId,
            institutionId,
            subjectOfferingId: dto.subjectOfferingId,
            createdByStaffId: actor.staffProfileId!,
            title: dto.title,
            description: dto.description?.trim() ?? null,
            instructions: dto.instructions?.trim() ?? null,
            assignmentType: dto.assignmentType,
            maxMarks: dto.maxMarks,
            passingMarks: dto.passingMarks ?? null,
            dueAt,
            allowLateSubmission: dto.allowLateSubmission,
            lateCutoffAt: dto.allowLateSubmission ? lateCutoffAt : null,
            submissionMode: dto.submissionMode,
            status: 'DRAFT',
          },
        });

        if (dto.attachmentFileIds?.length) {
          await this.filesService.attachCleanFilesToEntity(tx, {
            institutionId,
            actorUserId: actor.userId,
            isPrincipal: actor.roles.includes('PRINCIPAL'),
            fileAssetIds: dto.attachmentFileIds,
            targetField: 'assignmentId',
            targetId: asgnId,
          });
        }

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'TEACHER',
            action: 'ASSIGNMENT_CREATED',
            entityType: 'Assignment',
            entityId: asgnId,
            newValues: {
              subjectOfferingId: dto.subjectOfferingId,
              title: dto.title,
              maxMarks: dto.maxMarks,
              submissionMode: dto.submissionMode,
            },
          },
          tx,
        );

        const loaded = await tx.assignment.findUniqueOrThrow({
          where: { id: asgnId },
          include: { attachments: { where: { deletedAt: null } } },
        });
        return this.shapeAssignment(loaded);
      },
      { institutionId, userId: actor.userId },
    );
  }

  async update(
    actor: AuthenticatedActor,
    id: string,
    dto: UpdateAssignmentDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.assignment.findFirst({
          where: { id, institutionId, deletedAt: null },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Assignment not found',
          );
        }
        await this.assertCanManageOffering(tx, actor, existing.subjectOfferingId);

        if (existing.status === 'ARCHIVED') {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.CONFLICT_STATE,
            'Archived assignments cannot be modified',
          );
        }

        const nextMax = dto.maxMarks ?? Number(existing.maxMarks);
        const nextPass =
          dto.passingMarks !== undefined
            ? dto.passingMarks
            : existing.passingMarks !== null
              ? Number(existing.passingMarks)
              : null;

        if (nextPass !== null && nextPass > nextMax) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'passingMarks cannot exceed maxMarks',
          );
        }

        // G10 underflow protection: block lowering maxMarks below already awarded submission/version marks
        if (dto.maxMarks !== undefined && dto.maxMarks < Number(existing.maxMarks)) {
          const [maxSub, maxVer] = await Promise.all([
            tx.assignmentSubmission.findFirst({
              where: {
                institutionId,
                assignmentId: id,
                marksObtained: { gt: dto.maxMarks },
              },
              select: { id: true, marksObtained: true },
            }),
            tx.assignmentSubmissionVersion.findFirst({
              where: {
                institutionId,
                submission: { assignmentId: id },
                marksObtained: { gt: dto.maxMarks },
              },
              select: { id: true, marksObtained: true },
            }),
          ]);
          if (maxSub || maxVer) {
            throw new DomainException(
              HttpStatus.UNPROCESSABLE_ENTITY,
              ErrorCodes.BUSINESS_RULE_VIOLATION,
              `Cannot reduce maxMarks (${dto.maxMarks}) below already awarded submission marks`,
            );
          }
        }

        const nextDue = dto.dueAt ? new Date(dto.dueAt) : existing.dueAt;
        const nextCutoff =
          dto.lateCutoffAt !== undefined
            ? dto.lateCutoffAt === null
              ? null
              : new Date(dto.lateCutoffAt)
            : existing.lateCutoffAt;
        if (nextCutoff && nextCutoff < nextDue) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'lateCutoffAt must be on or after dueAt',
          );
        }

        const updated = await tx.assignment.update({
          where: { id },
          data: {
            ...(dto.title !== undefined ? { title: dto.title } : {}),
            ...(dto.description !== undefined
              ? { description: dto.description?.trim() ?? null }
              : {}),
            ...(dto.instructions !== undefined
              ? { instructions: dto.instructions?.trim() ?? null }
              : {}),
            ...(dto.maxMarks !== undefined ? { maxMarks: dto.maxMarks } : {}),
            ...(dto.passingMarks !== undefined
              ? { passingMarks: dto.passingMarks }
              : {}),
            dueAt: nextDue,
            ...(dto.allowLateSubmission !== undefined
              ? { allowLateSubmission: dto.allowLateSubmission }
              : {}),
            lateCutoffAt: nextCutoff,
          },
          include: { attachments: { where: { deletedAt: null } } },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'TEACHER',
            action: 'ASSIGNMENT_UPDATED',
            entityType: 'Assignment',
            entityId: id,
            oldValues: {
              title: existing.title,
              maxMarks: Number(existing.maxMarks),
            },
            newValues: {
              title: updated.title,
              maxMarks: Number(updated.maxMarks),
            },
          },
          tx,
        );

        return this.shapeAssignment(updated);
      },
      { institutionId, userId: actor.userId },
    );
  }

  async publish(actor: AuthenticatedActor, id: string) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.assignment.findFirst({
          where: { id, institutionId, deletedAt: null },
          include: {
            subjectOffering: {
              include: { subject: { select: { code: true, name: true } } },
            },
          },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Assignment not found',
          );
        }
        await this.assertCanManageOffering(tx, actor, existing.subjectOfferingId);

        if (existing.status !== 'DRAFT') {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.CONFLICT_STATE,
            `Only DRAFT assignments can be published (current=${existing.status})`,
          );
        }

        const publishedAt = new Date();
        await tx.assignment.update({
          where: { id },
          data: { status: 'PUBLISHED', publishedAt },
        });

        const roster = await this.enrollmentsService.getEnrolledRosterForOffering(
          institutionId,
          existing.subjectOfferingId,
          tx,
        );

        for (const student of roster) {
          if (student.email) {
            await this.outbox.enqueue(tx, {
              institutionId,
              aggregateType: 'Assignment',
              aggregateId: id,
              eventType: OUTBOX_TOPICS.AUTH_SECURITY_ALERT,
              queueName: QUEUES.NOTIFICATIONS,
              idempotencyKey: `assignment.published:${id}:${student.studentProfileId}`,
              payload: {
                toEmail: student.email,
                subject: `New Assignment Published: ${existing.subjectOffering.subject.code} — ${existing.title}`,
                text: `Hello ${student.firstName}, a new assignment "${existing.title}" has been published. Due: ${existing.dueAt.toISOString()}.`,
              },
            });
          }
        }

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'TEACHER',
            action: 'ASSIGNMENT_PUBLISHED',
            entityType: 'Assignment',
            entityId: id,
            newValues: { notifiedStudents: roster.length, publishedAt },
          },
          tx,
        );

        return { status: 'PUBLISHED' as const, publishedAt };
      },
      { institutionId, userId: actor.userId },
    );
  }

  async close(actor: AuthenticatedActor, id: string) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.assignment.findFirst({
          where: { id, institutionId, deletedAt: null },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Assignment not found',
          );
        }
        await this.assertCanManageOffering(tx, actor, existing.subjectOfferingId);

        if (existing.status !== 'PUBLISHED') {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.CONFLICT_STATE,
            `Only PUBLISHED assignments can be closed (current=${existing.status})`,
          );
        }

        await tx.assignment.update({
          where: { id },
          data: { status: 'CLOSED' },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'TEACHER',
            action: 'ASSIGNMENT_CLOSED',
            entityType: 'Assignment',
            entityId: id,
          },
          tx,
        );

        return { status: 'CLOSED' as const };
      },
      { institutionId, userId: actor.userId },
    );
  }

  async softDelete(actor: AuthenticatedActor, id: string) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.assignment.findFirst({
          where: { id, institutionId, deletedAt: null },
          include: { _count: { select: { submissions: true } } },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Assignment not found',
          );
        }
        await this.assertCanManageOffering(tx, actor, existing.subjectOfferingId);

        if (existing._count.submissions > 0) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.RESOURCE_IN_USE,
            'Cannot delete an assignment with existing student submissions; close it instead',
          );
        }

        const deletedAt = new Date();
        await tx.assignment.update({
          where: { id },
          data: { deletedAt, status: 'ARCHIVED' },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'TEACHER',
            action: 'ASSIGNMENT_DELETED',
            entityType: 'Assignment',
            entityId: id,
          },
          tx,
        );

        return { deletedAt };
      },
      { institutionId, userId: actor.userId },
    );
  }

  async listSubmissions(
    actor: AuthenticatedActor,
    assignmentId: string,
    query: ListSubmissionsQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const asgn = await this.prisma.assignment.findFirst({
      where: { id: assignmentId, institutionId, deletedAt: null },
    });
    if (!asgn) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Assignment not found',
      );
    }
    await this.assertCanManageOffering(this.prisma, actor, asgn.subjectOfferingId);

    const skip = (query.page - 1) * query.limit;
    const where: Prisma.AssignmentSubmissionWhereInput = {
      institutionId,
      assignmentId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.isLate !== undefined ? { isLate: query.isLate } : {}),
      ...(query.search
        ? {
            studentProfile: {
              OR: [
                { admissionNumber: { contains: query.search, mode: 'insensitive' } },
                {
                  membership: {
                    user: {
                      OR: [
                        { firstName: { contains: query.search, mode: 'insensitive' } },
                        { lastName: { contains: query.search, mode: 'insensitive' } },
                      ],
                    },
                  },
                },
              ],
            },
          }
        : {}),
    };

    const [items, totalItems] = await Promise.all([
      this.prisma.assignmentSubmission.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { submittedAt: 'desc' },
        include: {
          studentProfile: {
            select: {
              id: true,
              admissionNumber: true,
              membership: {
                select: {
                  user: { select: { firstName: true, lastName: true, email: true } },
                },
              },
            },
          },
          versions: {
            orderBy: { versionNumber: 'desc' },
            include: { attachments: { where: { deletedAt: null } } },
          },
        },
      }),
      this.prisma.assignmentSubmission.count({ where }),
    ]);

    return {
      items: items.map((s) => ({
        ...s,
        marksObtained:
          s.marksObtained !== null ? Number(s.marksObtained) : null,
        versions: s.versions.map((v) => ({
          ...v,
          marksObtained:
            v.marksObtained !== null ? Number(v.marksObtained) : null,
          attachments: v.attachments.map(serializeFileAsset),
        })),
      })),
      pagination: buildPaginationMeta(query.page, query.limit, totalItems),
    };
  }

  async getMySubmission(
    actor: AuthenticatedActor,
    assignmentId: string,
    query: MySubmissionQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const asgn = await this.prisma.assignment.findFirst({
      where: { id: assignmentId, institutionId, deletedAt: null },
    });
    if (!asgn) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Assignment not found',
      );
    }

    let targetStudentId: string;
    let includeFiles = true;

    if (actor.roles.includes('PARENT') && !actor.roles.includes('STUDENT')) {
      const links = await this.prisma.parentStudentLink.findMany({
        where: {
          institutionId,
          parentMembershipId: actor.membershipId!,
          verificationStatus: 'VERIFIED',
        },
      });
      const resolvedId =
        query.studentProfileId ?? (links.length === 1 ? links[0].studentProfileId : undefined);
      if (!resolvedId) {
        throw new DomainException(
          HttpStatus.FORBIDDEN,
          ErrorCodes.FORBIDDEN_SCOPE,
          'Specify studentProfileId for verified child',
        );
      }
      const link = await this.parentsService.assertParentChildAccess(
        institutionId,
        actor.membershipId!,
        resolvedId,
        'canViewAssignments',
      );
      targetStudentId = resolvedId;
      includeFiles = link.canDownloadSubmissionFiles;
    } else if (actor.roles.includes('STUDENT') && actor.studentProfileId) {
      targetStudentId = actor.studentProfileId;
    } else {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_ROLE,
        'Only enrolled students or verified parents may query my-submission',
      );
    }

    const isEnrolled =
      await this.enrollmentsService.isStudentEnrolledInOffering(
        institutionId,
        targetStudentId,
        asgn.subjectOfferingId,
      );
    if (!isEnrolled || asgn.status === 'DRAFT' || asgn.status === 'ARCHIVED') {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Assignment is not accessible for this student',
      );
    }

    const submission = await this.prisma.assignmentSubmission.findFirst({
      where: {
        institutionId,
        assignmentId: asgn.id,
        studentProfileId: targetStudentId,
      },
      include: {
        versions: {
          orderBy: { versionNumber: 'desc' },
          include: {
            ...(includeFiles
              ? { attachments: { where: { deletedAt: null } } }
              : {}),
          },
        },
      },
    });

    if (!submission) {
      return { submission: null };
    }

    return {
      submission: {
        ...submission,
        marksObtained:
          submission.marksObtained !== null
            ? Number(submission.marksObtained)
            : null,
        versions: submission.versions.map((v) => ({
          id: v.id,
          versionNumber: v.versionNumber,
          submissionText: v.submissionText,
          submissionUrl: v.submissionUrl,
          submittedAt: v.submittedAt,
          isLate: v.isLate,
          statusSnapshot: v.statusSnapshot,
          marksObtained:
            v.marksObtained !== null ? Number(v.marksObtained) : null,
          feedback: v.feedback,
          gradedAt: v.gradedAt,
          ...(includeFiles && 'attachments' in v && Array.isArray(v.attachments)
            ? {
                attachments: (
                  v.attachments as Array<Parameters<typeof serializeFileAsset>[0]>
                ).map(serializeFileAsset),
              }
            : { attachments: [] }),
        })),
      },
    };
  }

  async submitAssignment(
    actor: AuthenticatedActor,
    assignmentId: string,
    dto: SubmitAssignmentDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    if (!actor.roles.includes('STUDENT') || !actor.studentProfileId) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_ROLE,
        'Only enrolled students can submit assignments',
      );
    }

    const isDraft = dto.saveAsDraft === true;
    const hasText = !!dto.submissionText?.trim();
    const hasUrl = !!dto.submissionUrl?.trim();
    const hasFiles = (dto.fileAssetIds?.length ?? 0) > 0;

    return this.prisma.runInTransaction(
      async (tx) => {
        const asgn = await tx.assignment.findFirst({
          where: { id: assignmentId, institutionId, deletedAt: null },
        });
        if (!asgn) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Assignment not found',
          );
        }

        const isEnrolled =
          await this.enrollmentsService.isStudentEnrolledInOffering(
            institutionId,
            actor.studentProfileId!,
            asgn.subjectOfferingId,
          );
        if (!isEnrolled) {
          throw new DomainException(
            HttpStatus.FORBIDDEN,
            ErrorCodes.NOT_ENROLLED,
            'Student is not enrolled in the assignment subject offering',
          );
        }

        if (asgn.status !== 'PUBLISHED') {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.CONFLICT_STATE,
            `Assignment is ${asgn.status} and no longer accepts submissions`,
          );
        }

        if (!isDraft) {
          if (asgn.submissionMode === 'OFFLINE') {
            throw new DomainException(
              HttpStatus.UNPROCESSABLE_ENTITY,
              ErrorCodes.BUSINESS_RULE_VIOLATION,
              'Online submissions are disabled for OFFLINE assignments',
              [{ code: 'MODE_MISMATCH', message: 'Offline submission mode' }],
            );
          }
          if (asgn.submissionMode === 'FILE_UPLOAD' && !hasFiles) {
            throw new DomainException(
              HttpStatus.UNPROCESSABLE_ENTITY,
              ErrorCodes.BUSINESS_RULE_VIOLATION,
              'At least one clean uploaded FileAsset is required for FILE_UPLOAD assignments',
              [{ code: 'MODE_MISMATCH', message: 'File upload required' }],
            );
          }
          if (asgn.submissionMode === 'TEXT_ENTRY' && !hasText) {
            throw new DomainException(
              HttpStatus.UNPROCESSABLE_ENTITY,
              ErrorCodes.BUSINESS_RULE_VIOLATION,
              'submissionText is required for TEXT_ENTRY assignments',
              [{ code: 'MODE_MISMATCH', message: 'Text entry required' }],
            );
          }
          if (asgn.submissionMode === 'LINK' && !hasUrl) {
            throw new DomainException(
              HttpStatus.UNPROCESSABLE_ENTITY,
              ErrorCodes.BUSINESS_RULE_VIOLATION,
              'submissionUrl is required for LINK assignments',
              [{ code: 'MODE_MISMATCH', message: 'URL link required' }],
            );
          }
          if (
            asgn.submissionMode === 'HYBRID' &&
            !hasText &&
            !hasUrl &&
            !hasFiles
          ) {
            throw new DomainException(
              HttpStatus.UNPROCESSABLE_ENTITY,
              ErrorCodes.BUSINESS_RULE_VIOLATION,
              'Provide text, URL, or attached file to submit',
              [{ code: 'MODE_MISMATCH', message: 'Empty hybrid submission' }],
            );
          }
        }

        const now = new Date();
        let isLate = false;
        if (!isDraft && now > asgn.dueAt) {
          if (!asgn.allowLateSubmission) {
            throw new DomainException(
              HttpStatus.UNPROCESSABLE_ENTITY,
              ErrorCodes.DEADLINE_PASSED,
              'Submission deadline has passed and late submissions are not permitted',
            );
          }
          if (asgn.lateCutoffAt && now > asgn.lateCutoffAt) {
            throw new DomainException(
              HttpStatus.UNPROCESSABLE_ENTITY,
              ErrorCodes.DEADLINE_PASSED,
              'Late submission cutoff deadline has passed',
            );
          }
          isLate = true;
        }

        const existing = await tx.assignmentSubmission.findFirst({
          where: {
            institutionId,
            assignmentId: asgn.id,
            studentProfileId: actor.studentProfileId!,
          },
          include: {
            versions: {
              orderBy: { versionNumber: 'desc' },
              take: 1,
              select: { versionNumber: true },
            },
          },
        });

        if (existing?.status === 'GRADED') {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.CONFLICT_STATE,
            'Graded submissions cannot be modified unless returned for revision by the teacher',
          );
        }

        const targetStatus = isDraft
          ? 'DRAFT'
          : isLate
            ? 'LATE_SUBMITTED'
            : 'SUBMITTED';

        const nextAttempt = existing
          ? existing.status === 'DRAFT' && !isDraft
            ? existing.attemptCount
            : isDraft
              ? existing.attemptCount
              : existing.attemptCount + 1
          : 1;

        const submission = existing
          ? await tx.assignmentSubmission.update({
              where: { id: existing.id },
              data: {
                submissionText: dto.submissionText?.trim() ?? null,
                submissionUrl: dto.submissionUrl?.trim() ?? null,
                attemptCount: nextAttempt,
                ...(isDraft
                  ? {}
                  : { submittedAt: now, isLate }),
                status: targetStatus,
              },
            })
          : await tx.assignmentSubmission.create({
              data: {
                id: generateUuidV7(),
                institutionId,
                assignmentId: asgn.id,
                studentProfileId: actor.studentProfileId!,
                submissionText: dto.submissionText?.trim() ?? null,
                submissionUrl: dto.submissionUrl?.trim() ?? null,
                attemptCount: 1,
                submittedAt: isDraft ? null : now,
                isLate,
                status: targetStatus,
              },
            });

        let latestVersion = null;
        if (!isDraft) {
          const nextVerNum = (existing?.versions[0]?.versionNumber ?? 0) + 1;
          const versionId = generateUuidV7();
          latestVersion = await tx.assignmentSubmissionVersion.create({
            data: {
              id: versionId,
              institutionId,
              submissionId: submission.id,
              versionNumber: nextVerNum,
              submissionText: dto.submissionText?.trim() ?? null,
              submissionUrl: dto.submissionUrl?.trim() ?? null,
              submittedAt: now,
              isLate,
              statusSnapshot: targetStatus,
            },
          });

          if (dto.fileAssetIds?.length) {
            await this.filesService.attachCleanFilesToEntity(tx, {
              institutionId,
              actorUserId: actor.userId,
              isPrincipal: false,
              fileAssetIds: dto.fileAssetIds,
              targetField: 'submissionVersionId',
              targetId: versionId,
            });
          }

          latestVersion = await tx.assignmentSubmissionVersion.findUniqueOrThrow({
            where: { id: versionId },
            include: { attachments: { where: { deletedAt: null } } },
          });
        }

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: 'STUDENT',
            action: isDraft
              ? 'ASSIGNMENT_DRAFT_SAVED'
              : 'ASSIGNMENT_SUBMITTED',
            entityType: 'AssignmentSubmission',
            entityId: submission.id,
            newValues: {
              assignmentId: asgn.id,
              attemptCount: submission.attemptCount,
              versionNumber: latestVersion?.versionNumber ?? null,
              isLate,
              status: targetStatus,
            },
          },
          tx,
        );

        return {
          submission: {
            ...submission,
            marksObtained:
              submission.marksObtained !== null
                ? Number(submission.marksObtained)
                : null,
          },
          latestVersion: latestVersion
            ? {
                ...latestVersion,
                marksObtained:
                  latestVersion.marksObtained !== null
                    ? Number(latestVersion.marksObtained)
                    : null,
                attachments: latestVersion.attachments.map(serializeFileAsset),
              }
            : null,
        };
      },
      { institutionId, userId: actor.userId },
    );
  }

  async getSubmissionVersions(
    actor: AuthenticatedActor,
    submissionId: string,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const sub = await this.prisma.assignmentSubmission.findFirst({
      where: { id: submissionId, institutionId },
      include: { assignment: { select: { subjectOfferingId: true } } },
    });
    if (!sub) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Assignment submission not found',
      );
    }

    const isStaff =
      actor.roles.includes('PRINCIPAL') ||
      actor.roles.includes('HOD') ||
      actor.roles.includes('TEACHER');
    let includeAttachments = true;

    if (isStaff) {
      await this.assertCanManageOffering(
        this.prisma,
        actor,
        sub.assignment.subjectOfferingId,
      );
    } else if (
      actor.roles.includes('STUDENT') &&
      actor.studentProfileId === sub.studentProfileId
    ) {
      includeAttachments = true;
    } else if (actor.roles.includes('PARENT') && actor.membershipId) {
      const link = await this.parentsService.assertParentChildAccess(
        institutionId,
        actor.membershipId,
        sub.studentProfileId,
        'canViewAssignments',
      );
      includeAttachments = link.canDownloadSubmissionFiles;
    } else {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Submission version history is outside your visibility scope',
      );
    }

    const versions = await this.prisma.assignmentSubmissionVersion.findMany({
      where: { institutionId, submissionId: sub.id },
      orderBy: { versionNumber: 'asc' },
      include: includeAttachments
        ? { attachments: { where: { deletedAt: null } } }
        : undefined,
    });

    return versions.map((v) => ({
      ...v,
      marksObtained: v.marksObtained !== null ? Number(v.marksObtained) : null,
      attachments:
        includeAttachments && 'attachments' in v && Array.isArray(v.attachments)
          ? (
              v.attachments as Array<Parameters<typeof serializeFileAsset>[0]>
            ).map(serializeFileAsset)
          : [],
    }));
  }

  async gradeSubmission(
    actor: AuthenticatedActor,
    submissionId: string,
    dto: GradeSubmissionDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    if (!actor.staffProfileId) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_ROLE,
        'Active staff profile required to evaluate submissions',
      );
    }

    if (dto.action === 'GRADED' && dto.marksObtained === undefined) {
      throw new DomainException(
        HttpStatus.BAD_REQUEST,
        ErrorCodes.VALIDATION_ERROR,
        'marksObtained is required when action is GRADED',
      );
    }

    return this.prisma.runInTransaction(
      async (tx) => {
        const sub = await tx.assignmentSubmission.findFirst({
          where: { id: submissionId, institutionId },
          include: {
            assignment: true,
            versions: {
              orderBy: { versionNumber: 'desc' },
              take: 1,
            },
          },
        });
        if (!sub) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Assignment submission not found',
          );
        }
        await this.assertCanManageOffering(
          tx,
          actor,
          sub.assignment.subjectOfferingId,
        );

        if (sub.status === 'DRAFT') {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.CONFLICT_STATE,
            'Cannot grade or return a submission that is still in DRAFT',
          );
        }

        const maxMarks = Number(sub.assignment.maxMarks);
        if (
          dto.marksObtained !== undefined &&
          dto.marksObtained > maxMarks
        ) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.MARKS_EXCEED_MAX,
            `Awarded marks (${dto.marksObtained}) exceed assignment maxMarks (${maxMarks})`,
          );
        }

        const now = new Date();
        const updated = await tx.assignmentSubmission.update({
          where: { id: sub.id },
          data: {
            status: dto.action,
            marksObtained:
              dto.marksObtained !== undefined ? dto.marksObtained : null,
            feedback: dto.feedback ?? null,
            gradedByStaffId: actor.staffProfileId!,
            gradedAt: now,
          },
        });

        if (sub.versions[0]) {
          await tx.assignmentSubmissionVersion.update({
            where: { id: sub.versions[0].id },
            data: {
              statusSnapshot: dto.action,
              marksObtained:
                dto.marksObtained !== undefined ? dto.marksObtained : null,
              feedback: dto.feedback ?? null,
              gradedByStaffId: actor.staffProfileId!,
              gradedAt: now,
            },
          });
        }

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'TEACHER',
            action: `ASSIGNMENT_SUBMISSION_${dto.action}`,
            entityType: 'AssignmentSubmission',
            entityId: sub.id,
            newValues: {
              action: dto.action,
              marksObtained: dto.marksObtained ?? null,
              versionNumber: sub.versions[0]?.versionNumber ?? null,
            },
          },
          tx,
        );

        return {
          ...updated,
          marksObtained:
            updated.marksObtained !== null
              ? Number(updated.marksObtained)
              : null,
        };
      },
      { institutionId, userId: actor.userId },
    );
  }
}

@ApiTags('Assignments & Submissions')
@ApiBearerAuth()
@Controller()
export class AssignmentsController {
  constructor(
    @Inject(AssignmentsService) private readonly service: AssignmentsService,
  ) {}

  @Get('assignments')
  @RequirePermissions(PERMISSIONS.ASSIGNMENT_READ)
  @ApiOperation({ summary: 'List scoped assignments' })
  list(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListAssignmentsQueryDto,
  ) {
    return this.service.list(actor, query);
  }

  @Get('assignments/:id')
  @RequirePermissions(PERMISSIONS.ASSIGNMENT_READ)
  @ApiOperation({ summary: 'Get assignment detail & attachment metadata' })
  getById(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.getById(actor, id);
  }

  @Post('assignments')
  @RequirePermissions(PERMISSIONS.ASSIGNMENT_MANAGE)
  @ApiOperation({ summary: 'Create draft assignment for assigned offering' })
  create(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateAssignmentDto,
  ) {
    return this.service.create(actor, dto);
  }

  @Patch('assignments/:id')
  @RequirePermissions(PERMISSIONS.ASSIGNMENT_MANAGE)
  @ApiOperation({
    summary: 'Update assignment details/maxMarks (enforces underflow safety)',
  })
  update(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateAssignmentDto,
  ) {
    return this.service.update(actor, id, dto);
  }

  @Post('assignments/:id/publish')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.ASSIGNMENT_MANAGE)
  @ApiOperation({ summary: 'Publish draft assignment and notify enrolled students' })
  publish(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.publish(actor, id);
  }

  @Post('assignments/:id/close')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.ASSIGNMENT_MANAGE)
  @ApiOperation({ summary: 'Close published assignment to stop submissions' })
  close(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.close(actor, id);
  }

  @Delete('assignments/:id')
  @RequirePermissions(PERMISSIONS.ASSIGNMENT_MANAGE)
  @ApiOperation({ summary: 'Soft-delete draft/unused assignment' })
  softDelete(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.softDelete(actor, id);
  }

  @Get('assignments/:id/submissions')
  @RequirePermissions(PERMISSIONS.ASSIGNMENT_MANAGE)
  @ApiOperation({ summary: 'List student submissions for assignment' })
  listSubmissions(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: ListSubmissionsQueryDto,
  ) {
    return this.service.listSubmissions(actor, id, query);
  }

  @Get('assignments/:id/my-submission')
  @RequirePermissions(PERMISSIONS.ASSIGNMENT_READ)
  @ApiOperation({
    summary: 'View own (Student) or verified child (Parent) submission & feedback',
  })
  getMySubmission(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: MySubmissionQueryDto,
  ) {
    return this.service.getMySubmission(actor, id, query);
  }

  @Post('assignments/:id/submit')
  @RequirePermissions(PERMISSIONS.SUBMISSION_SUBMIT)
  @ApiOperation({
    summary:
      'Submit or resubmit assignment (creates immutable AssignmentSubmissionVersion & validates deadlines)',
  })
  submitAssignment(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: SubmitAssignmentDto,
  ) {
    return this.service.submitAssignment(actor, id, dto);
  }

  @Get('submissions/:submissionId/versions')
  @RequirePermissions(PERMISSIONS.ASSIGNMENT_READ)
  @ApiOperation({ summary: 'Inspect full immutable submission version history' })
  getVersions(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('submissionId', new ParseUUIDPipe()) submissionId: string,
  ) {
    return this.service.getSubmissionVersions(actor, submissionId);
  }

  @Post('submissions/:submissionId/grade')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.SUBMISSION_GRADE)
  @ApiOperation({
    summary: 'Grade submission or return for student revision (G10 bounds enforced)',
  })
  gradeSubmission(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('submissionId', new ParseUUIDPipe()) submissionId: string,
    @Body() dto: GradeSubmissionDto,
  ) {
    return this.service.gradeSubmission(actor, submissionId, dto);
  }
}

@Module({
  imports: [
    AuditLogsModule,
    SubjectsModule,
    EnrollmentsModule,
    ParentsModule,
    FilesModule,
  ],
  controllers: [AssignmentsController],
  providers: [AssignmentsService],
  exports: [AssignmentsService],
})
export class AssignmentsModule {}
