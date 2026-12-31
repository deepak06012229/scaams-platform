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
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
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
import { assertDepartmentScope } from '../../../common/utils/scope.util';
import { generateUuidV7 } from '../../../common/utils/uuid.util';
import { PrismaService, type TransactionClient } from '../../../infrastructure/database/prisma.module';
import {
  AuditLogsModule,
  AuditLogsService,
} from '../../governance/audit-logs/audit-logs.module';
import { StudentsModule, StudentsService } from '../students/students.module';

export class ListEnrollmentsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  academicTermId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  divisionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  divisionBatchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  studentProfileId?: string;

  @ApiPropertyOptional({
    enum: ['ACTIVE', 'PROMOTED', 'DETAINED', 'TRANSFERRED', 'WITHDRAWN'],
  })
  @IsOptional()
  @IsEnum(['ACTIVE', 'PROMOTED', 'DETAINED', 'TRANSFERRED', 'WITHDRAWN'])
  status?: 'ACTIVE' | 'PROMOTED' | 'DETAINED' | 'TRANSFERRED' | 'WITHDRAWN';
}

export class CreateEnrollmentDto {
  @ApiProperty()
  @IsUUID()
  academicYearId!: string;

  @ApiProperty()
  @IsUUID()
  academicTermId!: string;

  @ApiProperty()
  @IsUUID()
  curriculumSemesterId!: string;

  @ApiProperty()
  @IsUUID()
  studentProfileId!: string;

  @ApiProperty()
  @IsUUID()
  divisionId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  divisionBatchId?: string;

  @ApiProperty({ example: 'CS26-01' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(30)
  rollNumber!: string;
}

export class UpdateEnrollmentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  divisionBatchId?: string | null;

  @ApiPropertyOptional({ example: 'CS26-02' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(30)
  rollNumber?: string;
}

export class PromoteEnrollmentItemDto {
  @ApiProperty()
  @IsUUID()
  studentProfileId!: string;

  @ApiProperty({ enum: ['PROMOTED', 'DETAINED'] })
  @IsEnum(['PROMOTED', 'DETAINED'])
  outcome!: 'PROMOTED' | 'DETAINED';

  @ApiPropertyOptional({ example: 'SE26-01' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(30)
  newRollNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  divisionBatchId?: string;
}

export class PromoteEnrollmentsDto {
  @ApiProperty()
  @IsUUID()
  sourceTermId!: string;

  @ApiProperty()
  @IsUUID()
  targetTermId!: string;

  @ApiProperty()
  @IsUUID()
  targetCurriculumSemesterId!: string;

  @ApiProperty()
  @IsUUID()
  targetDivisionId!: string;

  @ApiProperty({ type: [PromoteEnrollmentItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PromoteEnrollmentItemDto)
  items!: PromoteEnrollmentItemDto[];
}

export class TransferEnrollmentDto {
  @ApiProperty()
  @IsUUID()
  targetDivisionId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  targetBatchId?: string | null;

  @ApiProperty({ example: 'CS26B-05' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(30)
  newRollNumber!: string;

  @ApiProperty({ example: 'Approved division transfer due to elective clash' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  migrateElectives?: boolean;
}

export class ListSubjectEnrollmentsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  academicTermId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  subjectOfferingId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  studentProfileId?: string;

  @ApiPropertyOptional({ enum: ['ACTIVE', 'DROPPED', 'COMPLETED'] })
  @IsOptional()
  @IsEnum(['ACTIVE', 'DROPPED', 'COMPLETED'])
  status?: 'ACTIVE' | 'DROPPED' | 'COMPLETED';
}

export class CreateSubjectEnrollmentDto {
  @ApiProperty()
  @IsUUID()
  academicTermId!: string;

  @ApiProperty()
  @IsUUID()
  subjectOfferingId!: string;

  @ApiProperty()
  @IsUUID()
  studentProfileId!: string;

  @ApiProperty()
  @IsUUID()
  studentEnrollmentId!: string;
}

const ENROLLMENT_SORT_FIELDS = [
  'rollNumber',
  'enrolledAt',
  'enrollmentStatus',
  'createdAt',
] as const;

const ENROLLMENT_INCLUDE = {
  studentProfile: {
    select: {
      id: true,
      admissionNumber: true,
      universityPrn: true,
      homeDepartmentId: true,
      academicStatus: true,
      membership: {
        select: {
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
            },
          },
        },
      },
    },
  },
  academicTerm: {
    select: {
      id: true,
      name: true,
      termType: true,
      academicYear: { select: { id: true, name: true } },
    },
  },
  curriculumSemester: { select: { id: true, code: true, name: true } },
  division: {
    select: {
      id: true,
      name: true,
      academicClass: { select: { id: true, code: true, name: true, departmentId: true } },
    },
  },
  divisionBatch: { select: { id: true, code: true, name: true } },
} as const;

@Injectable()
export class EnrollmentsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
    @Inject(StudentsService) private readonly studentsService: StudentsService,
  ) {}

  /**
   * Authoritative subject-offering eligibility check shared across Attendance,
   * Assignments, and Examinations modules.
   */
  async isStudentEnrolledInOffering(
    institutionId: string,
    studentProfileId: string,
    subjectOfferingId: string,
  ): Promise<boolean> {
    const offering = await this.prisma.subjectOffering.findFirst({
      where: { id: subjectOfferingId, institutionId },
      select: {
        id: true,
        academicTermId: true,
        offeringScope: true,
        divisionId: true,
        divisionBatchId: true,
      },
    });
    if (!offering) return false;

    if (offering.offeringScope === 'ELECTIVE') {
      const sub = await this.prisma.subjectEnrollment.findFirst({
        where: {
          institutionId,
          subjectOfferingId: offering.id,
          studentProfileId,
          status: 'ACTIVE',
        },
      });
      return !!sub;
    }

    const enr = await this.prisma.studentEnrollment.findFirst({
      where: {
        institutionId,
        academicTermId: offering.academicTermId,
        studentProfileId,
        enrollmentStatus: 'ACTIVE',
        divisionId: offering.divisionId ?? undefined,
        ...(offering.offeringScope === 'DIVISION_BATCH'
          ? { divisionBatchId: offering.divisionBatchId ?? undefined }
          : {}),
      },
    });
    return !!enr;
  }

  /**
   * Resolves the authoritative ordered student roster enrolled in a SubjectOffering
   * across DIVISION, DIVISION_BATCH, or ELECTIVE scopes.
   */
  async getEnrolledRosterForOffering(
    institutionId: string,
    subjectOfferingId: string,
    tx?: TransactionClient,
  ) {
    const db = tx ?? this.prisma;
    const offering = await db.subjectOffering.findFirst({
      where: { id: subjectOfferingId, institutionId },
      select: {
        id: true,
        academicTermId: true,
        offeringScope: true,
        divisionId: true,
        divisionBatchId: true,
      },
    });
    if (!offering) {
      return [];
    }

    if (offering.offeringScope === 'ELECTIVE') {
      const subEnrollments = await db.subjectEnrollment.findMany({
        where: {
          institutionId,
          subjectOfferingId: offering.id,
          status: 'ACTIVE',
          studentProfile: { deletedAt: null },
        },
        include: {
          studentEnrollment: { select: { rollNumber: true } },
          studentProfile: {
            select: {
              id: true,
              admissionNumber: true,
              academicStatus: true,
              membership: {
                select: {
                  user: {
                    select: {
                      id: true,
                      firstName: true,
                      lastName: true,
                      email: true,
                    },
                  },
                },
              },
            },
          },
        },
      });
      return subEnrollments
        .map((s) => ({
          studentProfileId: s.studentProfile.id,
          rollNumber: s.studentEnrollment.rollNumber,
          admissionNumber: s.studentProfile.admissionNumber,
          academicStatus: s.studentProfile.academicStatus,
          userId: s.studentProfile.membership.user.id,
          firstName: s.studentProfile.membership.user.firstName,
          lastName: s.studentProfile.membership.user.lastName,
          email: s.studentProfile.membership.user.email,
        }))
        .sort((a, b) => a.rollNumber.localeCompare(b.rollNumber));
    }

    const enrollments = await db.studentEnrollment.findMany({
      where: {
        institutionId,
        academicTermId: offering.academicTermId,
        enrollmentStatus: 'ACTIVE',
        divisionId: offering.divisionId ?? undefined,
        ...(offering.offeringScope === 'DIVISION_BATCH'
          ? { divisionBatchId: offering.divisionBatchId ?? undefined }
          : {}),
        studentProfile: { deletedAt: null },
      },
      orderBy: { rollNumber: 'asc' },
      include: {
        studentProfile: {
          select: {
            id: true,
            admissionNumber: true,
            academicStatus: true,
            membership: {
              select: {
                user: {
                  select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    email: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    return enrollments.map((e) => ({
      studentProfileId: e.studentProfile.id,
      rollNumber: e.rollNumber,
      admissionNumber: e.studentProfile.admissionNumber,
      academicStatus: e.studentProfile.academicStatus,
      userId: e.studentProfile.membership.user.id,
      firstName: e.studentProfile.membership.user.firstName,
      lastName: e.studentProfile.membership.user.lastName,
      email: e.studentProfile.membership.user.email,
    }));
  }

  async list(actor: AuthenticatedActor, query: ListEnrollmentsQueryDto) {
    const institutionId = actor.activeInstitutionId!;
    const skip = (query.page - 1) * query.limit;
    const sortBy = resolveSortField(
      query.sortBy,
      ENROLLMENT_SORT_FIELDS,
      'rollNumber',
    );
    const studentVisibilityWhere =
      await this.studentsService.buildStudentVisibilityWhere(actor);

    const where: Prisma.StudentEnrollmentWhereInput = {
      institutionId,
      studentProfile: studentVisibilityWhere,
      ...(query.academicTermId ? { academicTermId: query.academicTermId } : {}),
      ...(query.divisionId ? { divisionId: query.divisionId } : {}),
      ...(query.divisionBatchId
        ? { divisionBatchId: query.divisionBatchId }
        : {}),
      ...(query.studentProfileId
        ? { studentProfileId: query.studentProfileId }
        : {}),
      ...(query.status ? { enrollmentStatus: query.status } : {}),
      ...(query.search
        ? {
            OR: [
              { rollNumber: { contains: query.search, mode: 'insensitive' } },
              {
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
              },
            ],
          }
        : {}),
    };

    const [items, totalItems] = await Promise.all([
      this.prisma.studentEnrollment.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { [sortBy]: query.sortOrder },
        include: ENROLLMENT_INCLUDE,
      }),
      this.prisma.studentEnrollment.count({ where }),
    ]);

    return {
      items,
      pagination: buildPaginationMeta(query.page, query.limit, totalItems),
    };
  }

  async getById(actor: AuthenticatedActor, id: string) {
    const institutionId = actor.activeInstitutionId!;
    const exists = await this.prisma.studentEnrollment.findFirst({
      where: { id, institutionId },
      select: { id: true },
    });
    if (!exists) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Student enrollment not found',
      );
    }

    const studentVisibilityWhere =
      await this.studentsService.buildStudentVisibilityWhere(actor);
    const visible = await this.prisma.studentEnrollment.findFirst({
      where: { id, institutionId, studentProfile: studentVisibilityWhere },
      include: {
        ...ENROLLMENT_INCLUDE,
        subjectEnrollments: {
          include: {
            subjectOffering: {
              include: {
                subject: { select: { id: true, code: true, name: true } },
              },
            },
          },
        },
        movementLogs: {
          orderBy: { movedAt: 'desc' },
          include: {
            fromDivision: { select: { id: true, name: true } },
            toDivision: { select: { id: true, name: true } },
            fromBatch: { select: { id: true, code: true, name: true } },
            toBatch: { select: { id: true, code: true, name: true } },
          },
        },
      },
    });
    if (!visible) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Enrollment is outside your visibility scope',
      );
    }
    return visible;
  }

  async create(actor: AuthenticatedActor, dto: CreateEnrollmentDto) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const [student, term, sem, div] = await Promise.all([
          tx.studentProfile.findFirst({
            where: { id: dto.studentProfileId, institutionId, deletedAt: null },
          }),
          tx.academicTerm.findFirst({
            where: {
              id: dto.academicTermId,
              institutionId,
              academicYearId: dto.academicYearId,
            },
          }),
          tx.curriculumSemester.findFirst({
            where: { id: dto.curriculumSemesterId, institutionId },
          }),
          tx.division.findFirst({
            where: {
              id: dto.divisionId,
              institutionId,
              academicYearId: dto.academicYearId,
              isActive: true,
            },
            include: { academicClass: { select: { departmentId: true } } },
          }),
        ]);

        if (!student || !term || !sem || !div) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Student, academic term, curriculum semester, or active division not found',
          );
        }

        assertDepartmentScope(actor, [
          div.academicClass.departmentId,
          student.homeDepartmentId,
        ]);

        if (
          student.academicStatus === 'DROPPED' ||
          student.academicStatus === 'GRADUATED'
        ) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            `Cannot enroll student with standing ${student.academicStatus}`,
          );
        }

        const dupTerm = await tx.studentEnrollment.findFirst({
          where: {
            institutionId,
            academicTermId: dto.academicTermId,
            studentProfileId: dto.studentProfileId,
          },
        });
        if (dupTerm) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.DUPLICATE_IDENTIFIER,
            'Student already has an enrollment in this academic term',
          );
        }

        const dupRoll = await tx.studentEnrollment.findFirst({
          where: {
            institutionId,
            academicTermId: dto.academicTermId,
            divisionId: dto.divisionId,
            rollNumber: dto.rollNumber,
          },
        });
        if (dupRoll) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.DUPLICATE_IDENTIFIER,
            `Roll number "${dto.rollNumber}" is already assigned in division "${div.name}"`,
          );
        }

        if (div.maxCapacity !== null) {
          const divCount = await tx.studentEnrollment.count({
            where: {
              institutionId,
              academicTermId: dto.academicTermId,
              divisionId: div.id,
              enrollmentStatus: 'ACTIVE',
            },
          });
          if (divCount >= div.maxCapacity) {
            throw new DomainException(
              HttpStatus.CONFLICT,
              ErrorCodes.CAPACITY_EXCEEDED,
              `Division "${div.name}" capacity (${div.maxCapacity}) exceeded`,
            );
          }
        }

        if (dto.divisionBatchId) {
          const batch = await tx.divisionBatch.findFirst({
            where: {
              id: dto.divisionBatchId,
              institutionId,
              academicYearId: dto.academicYearId,
              divisionId: div.id,
              isActive: true,
            },
          });
          if (!batch) {
            throw new DomainException(
              HttpStatus.UNPROCESSABLE_ENTITY,
              ErrorCodes.BUSINESS_RULE_VIOLATION,
              'Division batch does not belong to the target division',
            );
          }
          if (batch.maxCapacity !== null) {
            const batchCount = await tx.studentEnrollment.count({
              where: {
                institutionId,
                academicTermId: dto.academicTermId,
                divisionBatchId: batch.id,
                enrollmentStatus: 'ACTIVE',
              },
            });
            if (batchCount >= batch.maxCapacity) {
              throw new DomainException(
                HttpStatus.CONFLICT,
                ErrorCodes.CAPACITY_EXCEEDED,
                `Batch "${batch.code}" capacity (${batch.maxCapacity}) exceeded`,
              );
            }
          }
        }

        const created = await tx.studentEnrollment.create({
          data: {
            id: generateUuidV7(),
            institutionId,
            academicYearId: dto.academicYearId,
            academicTermId: dto.academicTermId,
            curriculumSemesterId: dto.curriculumSemesterId,
            studentProfileId: dto.studentProfileId,
            divisionId: dto.divisionId,
            divisionBatchId: dto.divisionBatchId ?? null,
            rollNumber: dto.rollNumber,
            enrollmentStatus: 'ACTIVE',
          },
          include: ENROLLMENT_INCLUDE,
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'STUDENT_ENROLLED',
            entityType: 'StudentEnrollment',
            entityId: created.id,
            newValues: {
              studentProfileId: dto.studentProfileId,
              academicTermId: dto.academicTermId,
              divisionId: dto.divisionId,
              rollNumber: dto.rollNumber,
            },
          },
          tx,
        );

        return created;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async update(
    actor: AuthenticatedActor,
    id: string,
    dto: UpdateEnrollmentDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.studentEnrollment.findFirst({
          where: { id, institutionId },
          include: {
            division: {
              include: { academicClass: { select: { departmentId: true } } },
            },
          },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Enrollment not found',
          );
        }
        assertDepartmentScope(actor, [existing.division.academicClass.departmentId]);

        if (dto.rollNumber !== undefined && dto.rollNumber !== existing.rollNumber) {
          const dupRoll = await tx.studentEnrollment.findFirst({
            where: {
              institutionId,
              academicTermId: existing.academicTermId,
              divisionId: existing.divisionId,
              rollNumber: dto.rollNumber,
              id: { not: id },
            },
          });
          if (dupRoll) {
            throw new DomainException(
              HttpStatus.CONFLICT,
              ErrorCodes.DUPLICATE_IDENTIFIER,
              `Roll number "${dto.rollNumber}" is already assigned in this division`,
            );
          }
        }

        if (
          dto.divisionBatchId !== undefined &&
          dto.divisionBatchId !== null &&
          dto.divisionBatchId !== existing.divisionBatchId
        ) {
          const batch = await tx.divisionBatch.findFirst({
            where: {
              id: dto.divisionBatchId,
              institutionId,
              academicYearId: existing.academicYearId,
              divisionId: existing.divisionId,
              isActive: true,
            },
          });
          if (!batch) {
            throw new DomainException(
              HttpStatus.UNPROCESSABLE_ENTITY,
              ErrorCodes.BUSINESS_RULE_VIOLATION,
              'Division batch does not belong to current division',
            );
          }
          if (batch.maxCapacity !== null) {
            const count = await tx.studentEnrollment.count({
              where: {
                institutionId,
                academicTermId: existing.academicTermId,
                divisionBatchId: batch.id,
                enrollmentStatus: 'ACTIVE',
                id: { not: id },
              },
            });
            if (count >= batch.maxCapacity) {
              throw new DomainException(
                HttpStatus.CONFLICT,
                ErrorCodes.CAPACITY_EXCEEDED,
                `Batch "${batch.code}" capacity exceeded`,
              );
            }
          }
        }

        const updated = await tx.studentEnrollment.update({
          where: { id },
          data: {
            ...(dto.divisionBatchId !== undefined
              ? { divisionBatchId: dto.divisionBatchId }
              : {}),
            ...(dto.rollNumber !== undefined
              ? { rollNumber: dto.rollNumber }
              : {}),
          },
          include: ENROLLMENT_INCLUDE,
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'STUDENT_ENROLLMENT_UPDATED',
            entityType: 'StudentEnrollment',
            entityId: id,
            oldValues: {
              divisionBatchId: existing.divisionBatchId,
              rollNumber: existing.rollNumber,
            },
            newValues: {
              divisionBatchId: updated.divisionBatchId,
              rollNumber: updated.rollNumber,
            },
          },
          tx,
        );

        return updated;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async promoteBatch(
    actor: AuthenticatedActor,
    dto: PromoteEnrollmentsDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    if (dto.sourceTermId === dto.targetTermId) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'sourceTermId and targetTermId must be distinct',
      );
    }

    return this.prisma.runInTransaction(
      async (tx) => {
        const [sourceTerm, targetTerm, targetSem, targetDiv] = await Promise.all([
          tx.academicTerm.findFirst({
            where: { id: dto.sourceTermId, institutionId },
          }),
          tx.academicTerm.findFirst({
            where: { id: dto.targetTermId, institutionId },
          }),
          tx.curriculumSemester.findFirst({
            where: { id: dto.targetCurriculumSemesterId, institutionId },
          }),
          tx.division.findFirst({
            where: { id: dto.targetDivisionId, institutionId, isActive: true },
            include: { academicClass: { select: { departmentId: true } } },
          }),
        ]);
        if (!sourceTerm || !targetTerm || !targetSem || !targetDiv) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Source term, target term, curriculum semester, or target division not found',
          );
        }
        if (targetDiv.academicYearId !== targetTerm.academicYearId) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'Target division does not belong to target term academic year',
          );
        }

        assertDepartmentScope(actor, [targetDiv.academicClass.departmentId]);

        const promotedItems = dto.items.filter((i) => i.outcome === 'PROMOTED');
        for (const item of promotedItems) {
          if (!item.newRollNumber) {
            throw new DomainException(
              HttpStatus.BAD_REQUEST,
              ErrorCodes.VALIDATION_ERROR,
              `newRollNumber is required for promoted student ${item.studentProfileId}`,
            );
          }
        }

        const rollSet = new Set<string>();
        for (const item of promotedItems) {
          if (rollSet.has(item.newRollNumber!)) {
            throw new DomainException(
              HttpStatus.CONFLICT,
              ErrorCodes.DUPLICATE_IDENTIFIER,
              `Duplicate rollNumber "${item.newRollNumber}" within promotion batch`,
            );
          }
          rollSet.add(item.newRollNumber!);
        }

        if (targetDiv.maxCapacity !== null && promotedItems.length > 0) {
          const existingCount = await tx.studentEnrollment.count({
            where: {
              institutionId,
              academicTermId: targetTerm.id,
              divisionId: targetDiv.id,
              enrollmentStatus: 'ACTIVE',
            },
          });
          if (existingCount + promotedItems.length > targetDiv.maxCapacity) {
            throw new DomainException(
              HttpStatus.CONFLICT,
              ErrorCodes.CAPACITY_EXCEEDED,
              `Promoting ${promotedItems.length} students would exceed target division capacity (${targetDiv.maxCapacity})`,
            );
          }
        }

        const enrollments = [];
        let promotedCount = 0;
        let detainedCount = 0;

        for (const item of dto.items) {
          const sourceEnrollment = await tx.studentEnrollment.findFirst({
            where: {
              institutionId,
              academicTermId: dto.sourceTermId,
              studentProfileId: item.studentProfileId,
              enrollmentStatus: 'ACTIVE',
            },
          });
          if (!sourceEnrollment) {
            throw new DomainException(
              HttpStatus.UNPROCESSABLE_ENTITY,
              ErrorCodes.BUSINESS_RULE_VIOLATION,
              `Student ${item.studentProfileId} has no ACTIVE enrollment in source term`,
            );
          }

          if (item.outcome === 'DETAINED') {
            const detained = await tx.studentEnrollment.update({
              where: { id: sourceEnrollment.id },
              data: { enrollmentStatus: 'DETAINED' },
            });
            detainedCount += 1;
            enrollments.push(detained);
            continue;
          }

          const existingTarget = await tx.studentEnrollment.findFirst({
            where: {
              institutionId,
              academicTermId: dto.targetTermId,
              studentProfileId: item.studentProfileId,
            },
          });
          if (existingTarget) {
            throw new DomainException(
              HttpStatus.CONFLICT,
              ErrorCodes.DUPLICATE_IDENTIFIER,
              `Student ${item.studentProfileId} is already enrolled in target term`,
            );
          }

          const rollTaken = await tx.studentEnrollment.findFirst({
            where: {
              institutionId,
              academicTermId: dto.targetTermId,
              divisionId: targetDiv.id,
              rollNumber: item.newRollNumber!,
            },
          });
          if (rollTaken) {
            throw new DomainException(
              HttpStatus.CONFLICT,
              ErrorCodes.DUPLICATE_IDENTIFIER,
              `Roll number "${item.newRollNumber}" is already assigned in target division`,
            );
          }

          if (item.divisionBatchId) {
            const batch = await tx.divisionBatch.findFirst({
              where: {
                id: item.divisionBatchId,
                institutionId,
                academicYearId: targetTerm.academicYearId,
                divisionId: targetDiv.id,
                isActive: true,
              },
            });
            if (!batch) {
              throw new DomainException(
                HttpStatus.UNPROCESSABLE_ENTITY,
                ErrorCodes.BUSINESS_RULE_VIOLATION,
                `Invalid divisionBatchId ${item.divisionBatchId} for target division`,
              );
            }
          }

          await tx.studentEnrollment.update({
            where: { id: sourceEnrollment.id },
            data: { enrollmentStatus: 'PROMOTED' },
          });

          const created = await tx.studentEnrollment.create({
            data: {
              id: generateUuidV7(),
              institutionId,
              academicYearId: targetTerm.academicYearId,
              academicTermId: targetTerm.id,
              curriculumSemesterId: targetSem.id,
              studentProfileId: item.studentProfileId,
              divisionId: targetDiv.id,
              divisionBatchId: item.divisionBatchId ?? null,
              rollNumber: item.newRollNumber!,
              enrollmentStatus: 'ACTIVE',
            },
            include: ENROLLMENT_INCLUDE,
          });
          promotedCount += 1;
          enrollments.push(created);
        }

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'ENROLLMENTS_BATCH_PROMOTED',
            entityType: 'AcademicTerm',
            entityId: targetTerm.id,
            newValues: {
              sourceTermId: dto.sourceTermId,
              targetTermId: dto.targetTermId,
              targetDivisionId: dto.targetDivisionId,
              promotedCount,
              detainedCount,
            },
          },
          tx,
        );

        return {
          processedCount: dto.items.length,
          promotedCount,
          detainedCount,
          enrollments,
        };
      },
      { institutionId, userId: actor.userId },
    );
  }

  async transfer(
    actor: AuthenticatedActor,
    enrollmentId: string,
    dto: TransferEnrollmentDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.studentEnrollment.findFirst({
          where: { id: enrollmentId, institutionId, enrollmentStatus: 'ACTIVE' },
          include: {
            division: {
              include: { academicClass: { select: { id: true, departmentId: true } } },
            },
            subjectEnrollments: {
              where: { status: 'ACTIVE' },
              include: { subjectOffering: true },
            },
          },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Active student enrollment not found',
          );
        }

        const targetDivision = await tx.division.findFirst({
          where: {
            id: dto.targetDivisionId,
            institutionId,
            academicYearId: existing.academicYearId,
            isActive: true,
          },
          include: { academicClass: { select: { id: true, departmentId: true } } },
        });
        if (!targetDivision) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Target division not found in enrollment academic year',
          );
        }

        assertDepartmentScope(actor, [
          existing.division.academicClass.departmentId,
          targetDivision.academicClass.departmentId,
        ]);

        const nextBatchId =
          dto.targetBatchId !== undefined ? dto.targetBatchId : null;
        if (
          targetDivision.id === existing.divisionId &&
          nextBatchId === existing.divisionBatchId &&
          dto.newRollNumber === existing.rollNumber
        ) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'Transfer must change division, batch, or roll number',
          );
        }

        if (targetDivision.id !== existing.divisionId && targetDivision.maxCapacity !== null) {
          const count = await tx.studentEnrollment.count({
            where: {
              institutionId,
              academicTermId: existing.academicTermId,
              divisionId: targetDivision.id,
              enrollmentStatus: 'ACTIVE',
            },
          });
          if (count >= targetDivision.maxCapacity) {
            throw new DomainException(
              HttpStatus.CONFLICT,
              ErrorCodes.CAPACITY_EXCEEDED,
              `Target division "${targetDivision.name}" has reached max capacity (${targetDivision.maxCapacity})`,
            );
          }
        }

        if (nextBatchId) {
          const targetBatch = await tx.divisionBatch.findFirst({
            where: {
              id: nextBatchId,
              institutionId,
              academicYearId: existing.academicYearId,
              divisionId: targetDivision.id,
              isActive: true,
            },
          });
          if (!targetBatch) {
            throw new DomainException(
              HttpStatus.UNPROCESSABLE_ENTITY,
              ErrorCodes.BUSINESS_RULE_VIOLATION,
              'Target batch does not belong to target division',
            );
          }
          if (
            nextBatchId !== existing.divisionBatchId &&
            targetBatch.maxCapacity !== null
          ) {
            const batchCount = await tx.studentEnrollment.count({
              where: {
                institutionId,
                academicTermId: existing.academicTermId,
                divisionBatchId: nextBatchId,
                enrollmentStatus: 'ACTIVE',
              },
            });
            if (batchCount >= targetBatch.maxCapacity) {
              throw new DomainException(
                HttpStatus.CONFLICT,
                ErrorCodes.CAPACITY_EXCEEDED,
                `Target batch "${targetBatch.code}" capacity exceeded`,
              );
            }
          }
        }

        const dupRoll = await tx.studentEnrollment.findFirst({
          where: {
            institutionId,
            academicTermId: existing.academicTermId,
            divisionId: targetDivision.id,
            rollNumber: dto.newRollNumber,
            id: { not: existing.id },
          },
        });
        if (dupRoll) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.DUPLICATE_IDENTIFIER,
            `Roll number "${dto.newRollNumber}" is already assigned in target division`,
          );
        }

        const movementLog = await tx.enrollmentMovementLog.create({
          data: {
            id: generateUuidV7(),
            institutionId,
            academicYearId: existing.academicYearId,
            studentEnrollmentId: existing.id,
            fromDivisionId: existing.divisionId,
            toDivisionId: targetDivision.id,
            fromBatchId: existing.divisionBatchId,
            toBatchId: nextBatchId,
            fromRollNumber: existing.rollNumber,
            toRollNumber: dto.newRollNumber,
            reason: dto.reason,
            movedByUserId: actor.userId,
          },
        });

        const updated = await tx.studentEnrollment.update({
          where: { id: existing.id },
          data: {
            divisionId: targetDivision.id,
            divisionBatchId: nextBatchId,
            rollNumber: dto.newRollNumber,
          },
          include: ENROLLMENT_INCLUDE,
        });

        // Optionally migrate class-bound ELECTIVE offerings to the target class equivalent while keeping unmatched SubjectEnrollments intact
        if (
          dto.migrateElectives &&
          targetDivision.academicClass.id !== existing.division.academicClass.id
        ) {
          for (const subEnr of existing.subjectEnrollments) {
            if (
              subEnr.subjectOffering.offeringScope === 'ELECTIVE' &&
              subEnr.subjectOffering.academicClassId ===
                existing.division.academicClass.id
            ) {
              const targetOffering = await tx.subjectOffering.findFirst({
                where: {
                  institutionId,
                  academicTermId: existing.academicTermId,
                  offeringScope: 'ELECTIVE',
                  subjectId: subEnr.subjectOffering.subjectId,
                  academicClassId: targetDivision.academicClass.id,
                },
              });
              if (targetOffering && targetOffering.id !== subEnr.subjectOfferingId) {
                await tx.subjectEnrollment.update({
                  where: { id: subEnr.id },
                  data: { subjectOfferingId: targetOffering.id },
                });
              }
            }
          }
        }

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'STUDENT_ENROLLMENT_TRANSFERRED',
            entityType: 'StudentEnrollment',
            entityId: existing.id,
            oldValues: {
              divisionId: existing.divisionId,
              divisionBatchId: existing.divisionBatchId,
              rollNumber: existing.rollNumber,
            },
            newValues: {
              divisionId: targetDivision.id,
              divisionBatchId: nextBatchId,
              rollNumber: dto.newRollNumber,
              movementLogId: movementLog.id,
              reason: dto.reason,
            },
          },
          tx,
        );

        return {
          enrollment: updated,
          movementLog,
        };
      },
      { institutionId, userId: actor.userId },
    );
  }

  async listSubjectEnrollments(
    actor: AuthenticatedActor,
    query: ListSubjectEnrollmentsQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const skip = (query.page - 1) * query.limit;
    const studentVisibilityWhere =
      await this.studentsService.buildStudentVisibilityWhere(actor);

    const where: Prisma.SubjectEnrollmentWhereInput = {
      institutionId,
      studentProfile: studentVisibilityWhere,
      ...(query.academicTermId ? { academicTermId: query.academicTermId } : {}),
      ...(query.subjectOfferingId
        ? { subjectOfferingId: query.subjectOfferingId }
        : {}),
      ...(query.studentProfileId
        ? { studentProfileId: query.studentProfileId }
        : {}),
      ...(query.status ? { status: query.status } : {}),
    };

    const [items, totalItems] = await Promise.all([
      this.prisma.subjectEnrollment.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { enrolledAt: 'desc' },
        include: {
          subjectOffering: {
            include: {
              subject: { select: { id: true, code: true, name: true } },
            },
          },
          studentProfile: {
            select: {
              id: true,
              admissionNumber: true,
              membership: {
                select: {
                  user: { select: { firstName: true, lastName: true } },
                },
              },
            },
          },
        },
      }),
      this.prisma.subjectEnrollment.count({ where }),
    ]);

    return {
      items,
      pagination: buildPaginationMeta(query.page, query.limit, totalItems),
    };
  }

  async enrollInElective(
    actor: AuthenticatedActor,
    dto: CreateSubjectEnrollmentDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const [offering, studentEnrollment] = await Promise.all([
          tx.subjectOffering.findFirst({
            where: { id: dto.subjectOfferingId, institutionId },
            include: {
              subject: { select: { departmentId: true } },
              academicClass: { select: { departmentId: true } },
            },
          }),
          tx.studentEnrollment.findFirst({
            where: {
              id: dto.studentEnrollmentId,
              institutionId,
              academicTermId: dto.academicTermId,
              studentProfileId: dto.studentProfileId,
              enrollmentStatus: 'ACTIVE',
            },
          }),
        ]);

        if (!offering) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Subject offering not found',
          );
        }
        if (offering.academicTermId !== dto.academicTermId) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'Subject offering belongs to a different academic term',
          );
        }
        if (offering.offeringScope !== 'ELECTIVE') {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'Direct SubjectEnrollment is only permitted for ELECTIVE offerings',
          );
        }
        if (!studentEnrollment) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'Student has no matching ACTIVE term enrollment',
          );
        }

        assertDepartmentScope(actor, [
          offering.subject.departmentId,
          offering.academicClass?.departmentId,
        ]);

        const existing = await tx.subjectEnrollment.findFirst({
          where: {
            institutionId,
            subjectOfferingId: offering.id,
            studentProfileId: dto.studentProfileId,
          },
        });
        if (existing && existing.status === 'ACTIVE') {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.DUPLICATE_IDENTIFIER,
            'Student is already actively enrolled in this elective offering',
          );
        }

        const saved = existing
          ? await tx.subjectEnrollment.update({
              where: { id: existing.id },
              data: {
                status: 'ACTIVE',
                droppedAt: null,
                enrolledAt: new Date(),
                studentEnrollmentId: studentEnrollment.id,
              },
            })
          : await tx.subjectEnrollment.create({
              data: {
                id: generateUuidV7(),
                institutionId,
                academicTermId: dto.academicTermId,
                subjectOfferingId: offering.id,
                studentProfileId: dto.studentProfileId,
                studentEnrollmentId: studentEnrollment.id,
                status: 'ACTIVE',
              },
            });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'ELECTIVE_ENROLLED',
            entityType: 'SubjectEnrollment',
            entityId: saved.id,
            newValues: {
              subjectOfferingId: offering.id,
              studentProfileId: dto.studentProfileId,
            },
          },
          tx,
        );

        return saved;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async dropElective(actor: AuthenticatedActor, id: string) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.subjectEnrollment.findFirst({
          where: { id, institutionId },
          include: {
            subjectOffering: {
              include: {
                subject: { select: { departmentId: true } },
                academicClass: { select: { departmentId: true } },
              },
            },
          },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Subject enrollment not found',
          );
        }

        assertDepartmentScope(actor, [
          existing.subjectOffering.subject.departmentId,
          existing.subjectOffering.academicClass?.departmentId,
        ]);

        const droppedAt = new Date();
        const updated = await tx.subjectEnrollment.update({
          where: { id },
          data: { status: 'DROPPED', droppedAt },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'ELECTIVE_DROPPED',
            entityType: 'SubjectEnrollment',
            entityId: id,
          },
          tx,
        );

        return { status: updated.status, droppedAt: updated.droppedAt };
      },
      { institutionId, userId: actor.userId },
    );
  }
}

@ApiTags('Enrollments & Electives')
@ApiBearerAuth()
@Controller()
export class EnrollmentsController {
  constructor(
    @Inject(EnrollmentsService) private readonly service: EnrollmentsService,
  ) {}

  @Get('enrollments')
  @RequirePermissions(PERMISSIONS.ENROLLMENT_READ)
  @ApiOperation({ summary: 'List scoped term student enrollments' })
  list(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListEnrollmentsQueryDto,
  ) {
    return this.service.list(actor, query);
  }

  @Post('enrollments/promote')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.ENROLLMENT_PROMOTE)
  @ApiOperation({
    summary: 'Batch promote or detain students into target term/semester',
  })
  promoteBatch(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: PromoteEnrollmentsDto,
  ) {
    return this.service.promoteBatch(actor, dto);
  }

  @Get('enrollments/:id')
  @RequirePermissions(PERMISSIONS.ENROLLMENT_READ)
  @ApiOperation({
    summary: 'Get student enrollment detail + elective enrollments + movement history',
  })
  getById(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.getById(actor, id);
  }

  @Post('enrollments')
  @RequirePermissions(PERMISSIONS.ENROLLMENT_MANAGE)
  @ApiOperation({ summary: 'Enroll student into term division, batch, and roll number' })
  create(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateEnrollmentDto,
  ) {
    return this.service.create(actor, dto);
  }

  @Patch('enrollments/:id')
  @RequirePermissions(PERMISSIONS.ENROLLMENT_MANAGE)
  @ApiOperation({ summary: 'Update batch or roll number on enrollment' })
  update(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateEnrollmentDto,
  ) {
    return this.service.update(actor, id, dto);
  }

  @Post('enrollments/:id/transfer')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.ENROLLMENT_MANAGE)
  @ApiOperation({
    summary:
      'Transfer student mid-term across divisions/batches while appending immutable EnrollmentMovementLog',
  })
  transfer(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: TransferEnrollmentDto,
  ) {
    return this.service.transfer(actor, id, dto);
  }

  @Get('subject-enrollments')
  @RequirePermissions(PERMISSIONS.ENROLLMENT_READ)
  @ApiOperation({ summary: 'List scoped elective subject enrollments' })
  listSubjectEnrollments(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListSubjectEnrollmentsQueryDto,
  ) {
    return this.service.listSubjectEnrollments(actor, query);
  }

  @Post('subject-enrollments')
  @RequirePermissions(PERMISSIONS.ENROLLMENT_MANAGE)
  @ApiOperation({ summary: 'Enroll student into ELECTIVE offering' })
  enrollElective(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateSubjectEnrollmentDto,
  ) {
    return this.service.enrollInElective(actor, dto);
  }

  @Delete('subject-enrollments/:id')
  @RequirePermissions(PERMISSIONS.ENROLLMENT_MANAGE)
  @ApiOperation({ summary: 'Drop student from elective offering (status=DROPPED)' })
  dropElective(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.dropElective(actor, id);
  }
}

@Module({
  imports: [AuditLogsModule, StudentsModule],
  controllers: [EnrollmentsController],
  providers: [EnrollmentsService],
  exports: [EnrollmentsService],
})
export class EnrollmentsModule {}
