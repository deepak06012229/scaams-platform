import {
  Body,
  Controller,
  Delete,
  Get,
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
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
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
import { PrismaService } from '../../../infrastructure/database/prisma.module';
import {
  AuditLogsModule,
  AuditLogsService,
} from '../../governance/audit-logs/audit-logs.module';

export class ListSubjectsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiPropertyOptional({
    enum: ['THEORY', 'PRACTICAL', 'TUTORIAL', 'PROJECT', 'ELECTIVE'],
  })
  @IsOptional()
  @IsEnum(['THEORY', 'PRACTICAL', 'TUTORIAL', 'PROJECT', 'ELECTIVE'])
  subjectType?: 'THEORY' | 'PRACTICAL' | 'TUTORIAL' | 'PROJECT' | 'ELECTIVE';

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' || value === true
      ? true
      : value === 'false' || value === false
        ? false
        : value,
  )
  @IsBoolean()
  isElectiveCatalog?: boolean;
}

export class CreateSubjectDto {
  @ApiProperty()
  @IsUUID()
  departmentId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  defaultCurriculumSemesterId?: string;

  @ApiProperty({ example: 'CS201' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(30)
  code!: string;

  @ApiProperty({ example: 'Data Structures & Algorithms' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @ApiPropertyOptional({ example: 'DSA' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  shortName?: string;

  @ApiProperty({
    enum: ['THEORY', 'PRACTICAL', 'TUTORIAL', 'PROJECT', 'ELECTIVE'],
  })
  @IsEnum(['THEORY', 'PRACTICAL', 'TUTORIAL', 'PROJECT', 'ELECTIVE'])
  subjectType!: 'THEORY' | 'PRACTICAL' | 'TUTORIAL' | 'PROJECT' | 'ELECTIVE';

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isElectiveCatalog?: boolean;

  @ApiProperty({ default: 4 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  credits!: number;

  @ApiProperty({ default: 100 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  defaultMaxMarks!: number;

  @ApiProperty({ default: 40 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  defaultPassingMarks!: number;
}

export class UpdateSubjectDto {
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
  @IsString()
  @MaxLength(40)
  shortName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  credits?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  defaultMaxMarks?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  defaultPassingMarks?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ListSubjectOfferingsQueryDto extends PaginationQueryDto {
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
  subjectId?: string;

  @ApiPropertyOptional({ enum: ['DIVISION', 'DIVISION_BATCH', 'ELECTIVE'] })
  @IsOptional()
  @IsEnum(['DIVISION', 'DIVISION_BATCH', 'ELECTIVE'])
  offeringScope?: 'DIVISION' | 'DIVISION_BATCH' | 'ELECTIVE';

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  teacherStaffId?: string;
}

export class CreateSubjectOfferingDto {
  @ApiProperty()
  @IsUUID()
  academicYearId!: string;

  @ApiProperty()
  @IsUUID()
  academicTermId!: string;

  @ApiProperty()
  @IsUUID()
  curriculumSemesterId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  academicClassId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  divisionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  divisionBatchId?: string;

  @ApiProperty()
  @IsUUID()
  subjectId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  gradingSchemeId?: string;

  @ApiProperty({ enum: ['DIVISION', 'DIVISION_BATCH', 'ELECTIVE'] })
  @IsEnum(['DIVISION', 'DIVISION_BATCH', 'ELECTIVE'])
  offeringScope!: 'DIVISION' | 'DIVISION_BATCH' | 'ELECTIVE';

  @ApiProperty()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  maxMarks!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  passingMarks!: number;
}

export class UpdateSubjectOfferingDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  gradingSchemeId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  maxMarks?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  passingMarks?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class AssignSubjectTeacherDto {
  @ApiProperty()
  @IsUUID()
  staffProfileId!: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;
}

const SUBJECT_SORT_FIELDS = ['code', 'name', 'createdAt'] as const;
const OFFERING_SORT_FIELDS = ['createdAt', 'offeringScope'] as const;

const OFFERING_INCLUDE = {
  subject: { select: { id: true, code: true, name: true, subjectType: true, departmentId: true } },
  academicTerm: { select: { id: true, name: true, termType: true, status: true } },
  curriculumSemester: { select: { id: true, code: true, name: true, semesterNumber: true } },
  academicClass: { select: { id: true, code: true, name: true, departmentId: true } },
  division: { select: { id: true, name: true } },
  divisionBatch: { select: { id: true, code: true, name: true } },
  teachers: {
    where: { unassignedAt: null, isActive: true },
    include: {
      staffProfile: {
        select: {
          id: true,
          employeeCode: true,
          designation: true,
          membership: {
            select: {
              user: { select: { firstName: true, lastName: true, email: true } },
            },
          },
        },
      },
    },
    orderBy: [{ isPrimary: 'desc' }, { assignedAt: 'asc' }],
  },
} satisfies Prisma.SubjectOfferingInclude;

@Injectable()
export class SubjectsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
  ) {}

  private assertDeptScope(actor: AuthenticatedActor, departmentIds: string[]): void {
    if (actor.roles.includes('PRINCIPAL')) return;
    if (!actor.roles.includes('HOD')) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_ROLE,
        'Principal or department HOD authority required',
      );
    }
    const allowed = departmentIds.some((d) =>
      actor.headedDepartmentIds.includes(d),
    );
    if (!allowed) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Operation exceeds your headed department authority',
      );
    }
  }

  /**
   * Resolves a strict Prisma filter restricting visible SubjectOfferings to the
   * caller's role & institutional enrollment/teaching/department relationships.
   */
  async buildOfferingVisibilityWhere(
    actor: AuthenticatedActor,
  ): Promise<Prisma.SubjectOfferingWhereInput> {
    const institutionId = actor.activeInstitutionId!;
    if (actor.roles.includes('PRINCIPAL')) {
      return { institutionId };
    }

    const orScopes: Prisma.SubjectOfferingWhereInput[] = [];

    if (actor.roles.includes('HOD') && actor.headedDepartmentIds.length > 0) {
      orScopes.push({
        subject: { departmentId: { in: actor.headedDepartmentIds } },
      });
      orScopes.push({
        academicClass: { departmentId: { in: actor.headedDepartmentIds } },
      });
    }

    if (actor.roles.includes('TEACHER') && actor.staffProfileId) {
      orScopes.push({
        teachers: {
          some: {
            staffProfileId: actor.staffProfileId,
            isActive: true,
            unassignedAt: null,
          },
        },
      });
    }

    const studentIdsToScope: string[] = [];
    if (actor.roles.includes('STUDENT') && actor.studentProfileId) {
      studentIdsToScope.push(actor.studentProfileId);
    }
    if (actor.roles.includes('PARENT') && actor.membershipId) {
      const links = await this.prisma.parentStudentLink.findMany({
        where: {
          institutionId,
          parentMembershipId: actor.membershipId,
          verificationStatus: 'VERIFIED',
        },
        select: { studentProfileId: true },
      });
      for (const l of links) {
        studentIdsToScope.push(l.studentProfileId);
      }
    }

    if (studentIdsToScope.length > 0) {
      const enrollments = await this.prisma.studentEnrollment.findMany({
        where: {
          institutionId,
          studentProfileId: { in: studentIdsToScope },
          enrollmentStatus: 'ACTIVE',
        },
        select: {
          academicTermId: true,
          divisionId: true,
          divisionBatchId: true,
          curriculumSemesterId: true,
        },
      });
      for (const e of enrollments) {
        orScopes.push({
          academicTermId: e.academicTermId,
          offeringScope: 'DIVISION',
          divisionId: e.divisionId,
        });
        if (e.divisionBatchId) {
          orScopes.push({
            academicTermId: e.academicTermId,
            offeringScope: 'DIVISION_BATCH',
            divisionId: e.divisionId,
            divisionBatchId: e.divisionBatchId,
          });
        }
      }

      orScopes.push({
        offeringScope: 'ELECTIVE',
        subjectEnrollments: {
          some: {
            studentProfileId: { in: studentIdsToScope },
            status: 'ACTIVE',
          },
        },
      });
    }

    if (orScopes.length === 0) {
      return { institutionId, id: '00000000-0000-0000-0000-000000000000' };
    }
    return { institutionId, OR: orScopes };
  }

  async listSubjects(institutionId: string, query: ListSubjectsQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const sortBy = resolveSortField(
      query.sortBy,
      SUBJECT_SORT_FIELDS,
      'code',
    );
    const where: Prisma.SubjectWhereInput = {
      institutionId,
      deletedAt: null,
      ...(query.departmentId ? { departmentId: query.departmentId } : {}),
      ...(query.subjectType ? { subjectType: query.subjectType } : {}),
      ...(query.isElectiveCatalog !== undefined
        ? { isElectiveCatalog: query.isElectiveCatalog }
        : {}),
      ...(query.search
        ? {
            OR: [
              { code: { contains: query.search, mode: 'insensitive' } },
              { name: { contains: query.search, mode: 'insensitive' } },
              { shortName: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, totalItems] = await Promise.all([
      this.prisma.subject.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { [sortBy]: query.sortOrder },
        include: {
          department: { select: { id: true, code: true, name: true } },
          defaultCurriculumSemester: {
            select: { id: true, code: true, name: true },
          },
        },
      }),
      this.prisma.subject.count({ where }),
    ]);

    return {
      items,
      pagination: buildPaginationMeta(query.page, query.limit, totalItems),
    };
  }

  async createSubject(actor: AuthenticatedActor, dto: CreateSubjectDto) {
    const institutionId = actor.activeInstitutionId!;
    this.assertDeptScope(actor, [dto.departmentId]);

    if (dto.defaultPassingMarks > dto.defaultMaxMarks) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'defaultPassingMarks cannot exceed defaultMaxMarks',
      );
    }

    return this.prisma.runInTransaction(
      async (tx) => {
        const dept = await tx.department.findFirst({
          where: { id: dto.departmentId, institutionId, deletedAt: null },
        });
        if (!dept) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Department not found',
          );
        }

        if (dto.defaultCurriculumSemesterId) {
          const sem = await tx.curriculumSemester.findFirst({
            where: {
              id: dto.defaultCurriculumSemesterId,
              institutionId,
            },
          });
          if (!sem) {
            throw new DomainException(
              HttpStatus.NOT_FOUND,
              ErrorCodes.RESOURCE_NOT_FOUND,
              'Default curriculum semester not found',
            );
          }
        }

        const dup = await tx.subject.findFirst({
          where: {
            institutionId,
            code: { equals: dto.code, mode: 'insensitive' },
            deletedAt: null,
          },
        });
        if (dup) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.DUPLICATE_IDENTIFIER,
            `Subject code "${dto.code}" already exists`,
          );
        }

        const created = await tx.subject.create({
          data: {
            id: generateUuidV7(),
            institutionId,
            departmentId: dto.departmentId,
            defaultCurriculumSemesterId:
              dto.defaultCurriculumSemesterId ?? null,
            code: dto.code,
            name: dto.name,
            shortName: dto.shortName?.trim() ?? null,
            subjectType: dto.subjectType,
            isElectiveCatalog:
              dto.isElectiveCatalog ?? dto.subjectType === 'ELECTIVE',
            credits: dto.credits,
            defaultMaxMarks: dto.defaultMaxMarks,
            defaultPassingMarks: dto.defaultPassingMarks,
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'SUBJECT_CREATED',
            entityType: 'Subject',
            entityId: created.id,
            newValues: { code: created.code, name: created.name },
          },
          tx,
        );

        return created;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async updateSubject(
    actor: AuthenticatedActor,
    id: string,
    dto: UpdateSubjectDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.subject.findFirst({
          where: { id, institutionId, deletedAt: null },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Subject not found',
          );
        }
        this.assertDeptScope(actor, [existing.departmentId]);

        const nextMax = dto.defaultMaxMarks ?? Number(existing.defaultMaxMarks);
        const nextPass =
          dto.defaultPassingMarks ?? Number(existing.defaultPassingMarks);
        if (nextPass > nextMax) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'defaultPassingMarks cannot exceed defaultMaxMarks',
          );
        }

        const updated = await tx.subject.update({
          where: { id },
          data: {
            ...(dto.name !== undefined ? { name: dto.name } : {}),
            ...(dto.shortName !== undefined
              ? { shortName: dto.shortName }
              : {}),
            ...(dto.credits !== undefined ? { credits: dto.credits } : {}),
            ...(dto.defaultMaxMarks !== undefined
              ? { defaultMaxMarks: dto.defaultMaxMarks }
              : {}),
            ...(dto.defaultPassingMarks !== undefined
              ? { defaultPassingMarks: dto.defaultPassingMarks }
              : {}),
            ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'SUBJECT_UPDATED',
            entityType: 'Subject',
            entityId: id,
            newValues: dto as Record<string, unknown>,
          },
          tx,
        );

        return updated;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async deleteSubject(actor: AuthenticatedActor, id: string) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.subject.findFirst({
          where: { id, institutionId, deletedAt: null },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Subject not found',
          );
        }
        this.assertDeptScope(actor, [existing.departmentId]);

        const [offeringCount, unitCount] = await Promise.all([
          tx.subjectOffering.count({ where: { institutionId, subjectId: id } }),
          tx.curriculumUnit.count({ where: { institutionId, subjectId: id } }),
        ]);
        if (offeringCount + unitCount > 0) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.RESOURCE_IN_USE,
            'Cannot delete subject linked to subject offerings or curriculum units',
          );
        }

        const deletedAt = new Date();
        await tx.subject.update({
          where: { id },
          data: { deletedAt, isActive: false },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'SUBJECT_DELETED',
            entityType: 'Subject',
            entityId: id,
            oldValues: { code: existing.code, name: existing.name },
          },
          tx,
        );

        return { deletedAt: deletedAt.toISOString() };
      },
      { institutionId, userId: actor.userId },
    );
  }

  async listOfferings(
    actor: AuthenticatedActor,
    query: ListSubjectOfferingsQueryDto,
  ) {
    const skip = (query.page - 1) * query.limit;
    const sortBy = resolveSortField(
      query.sortBy,
      OFFERING_SORT_FIELDS,
      'createdAt',
    );
    const scopeWhere = await this.buildOfferingVisibilityWhere(actor);

    const filterWhere: Prisma.SubjectOfferingWhereInput = {
      ...(query.academicTermId ? { academicTermId: query.academicTermId } : {}),
      ...(query.divisionId ? { divisionId: query.divisionId } : {}),
      ...(query.subjectId ? { subjectId: query.subjectId } : {}),
      ...(query.offeringScope ? { offeringScope: query.offeringScope } : {}),
      ...(query.teacherStaffId
        ? {
            teachers: {
              some: {
                staffProfileId: query.teacherStaffId,
                isActive: true,
                unassignedAt: null,
              },
            },
          }
        : {}),
    };

    const where: Prisma.SubjectOfferingWhereInput = {
      AND: [scopeWhere, filterWhere],
    };

    const [items, totalItems] = await Promise.all([
      this.prisma.subjectOffering.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { [sortBy]: query.sortOrder },
        include: OFFERING_INCLUDE,
      }),
      this.prisma.subjectOffering.count({ where }),
    ]);

    return {
      items,
      pagination: buildPaginationMeta(query.page, query.limit, totalItems),
    };
  }

  async getOfferingById(actor: AuthenticatedActor, id: string) {
    const scopeWhere = await this.buildOfferingVisibilityWhere(actor);
    const offering = await this.prisma.subjectOffering.findFirst({
      where: { AND: [scopeWhere, { id }] },
      include: {
        ...OFFERING_INCLUDE,
        assessmentComponents: { orderBy: { displayOrder: 'asc' } },
      },
    });
    if (!offering) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Subject offering not found or not accessible',
      );
    }
    return offering;
  }

  async createOffering(
    actor: AuthenticatedActor,
    dto: CreateSubjectOfferingDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    if (dto.passingMarks > dto.maxMarks) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'passingMarks cannot exceed maxMarks',
      );
    }

    if (
      dto.offeringScope === 'DIVISION' &&
      (!dto.academicClassId || !dto.divisionId || dto.divisionBatchId)
    ) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'DIVISION offering requires academicClassId & divisionId and forbids divisionBatchId',
      );
    }
    if (
      dto.offeringScope === 'DIVISION_BATCH' &&
      (!dto.academicClassId || !dto.divisionId || !dto.divisionBatchId)
    ) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'DIVISION_BATCH offering requires academicClassId, divisionId & divisionBatchId',
      );
    }
    if (dto.offeringScope === 'ELECTIVE' && dto.divisionBatchId) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'ELECTIVE offering cannot target a divisionBatchId',
      );
    }

    return this.prisma.runInTransaction(
      async (tx) => {
        const [term, sem, subject] = await Promise.all([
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
          tx.subject.findFirst({
            where: { id: dto.subjectId, institutionId, deletedAt: null },
          }),
        ]);
        if (!term || !sem || !subject) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Term, curriculum semester, or subject not found in institution',
          );
        }

        const authDepts = [subject.departmentId];
        if (dto.academicClassId) {
          const cls = await tx.academicClass.findFirst({
            where: {
              id: dto.academicClassId,
              institutionId,
              deletedAt: null,
            },
          });
          if (!cls) {
            throw new DomainException(
              HttpStatus.NOT_FOUND,
              ErrorCodes.RESOURCE_NOT_FOUND,
              'Academic class not found',
            );
          }
          authDepts.push(cls.departmentId);
        }
        this.assertDeptScope(actor, authDepts);

        if (dto.divisionId) {
          const div = await tx.division.findFirst({
            where: {
              id: dto.divisionId,
              institutionId,
              academicYearId: dto.academicYearId,
              ...(dto.academicClassId ? { classId: dto.academicClassId } : {}),
            },
          });
          if (!div) {
            throw new DomainException(
              HttpStatus.UNPROCESSABLE_ENTITY,
              ErrorCodes.BUSINESS_RULE_VIOLATION,
              'Division does not match the target academic year and class',
            );
          }
        }

        if (dto.divisionBatchId) {
          const batch = await tx.divisionBatch.findFirst({
            where: {
              id: dto.divisionBatchId,
              institutionId,
              divisionId: dto.divisionId!,
            },
          });
          if (!batch) {
            throw new DomainException(
              HttpStatus.UNPROCESSABLE_ENTITY,
              ErrorCodes.BUSINESS_RULE_VIOLATION,
              'Division batch does not belong to target division',
            );
          }
        }

        if (dto.gradingSchemeId) {
          const gs = await tx.gradingScheme.findFirst({
            where: { id: dto.gradingSchemeId, institutionId, isActive: true },
          });
          if (!gs) {
            throw new DomainException(
              HttpStatus.NOT_FOUND,
              ErrorCodes.RESOURCE_NOT_FOUND,
              'Active grading scheme not found',
            );
          }
        }

        const created = await tx.subjectOffering.create({
          data: {
            id: generateUuidV7(),
            institutionId,
            academicYearId: dto.academicYearId,
            academicTermId: dto.academicTermId,
            curriculumSemesterId: dto.curriculumSemesterId,
            academicClassId: dto.academicClassId ?? null,
            divisionId: dto.divisionId ?? null,
            divisionBatchId: dto.divisionBatchId ?? null,
            subjectId: dto.subjectId,
            gradingSchemeId: dto.gradingSchemeId ?? null,
            offeringScope: dto.offeringScope,
            maxMarks: dto.maxMarks,
            passingMarks: dto.passingMarks,
          },
          include: OFFERING_INCLUDE,
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'SUBJECT_OFFERING_CREATED',
            entityType: 'SubjectOffering',
            entityId: created.id,
            newValues: {
              offeringScope: created.offeringScope,
              subjectId: dto.subjectId,
              academicTermId: dto.academicTermId,
            },
          },
          tx,
        );

        return created;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async updateOffering(
    actor: AuthenticatedActor,
    id: string,
    dto: UpdateSubjectOfferingDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.subjectOffering.findFirst({
          where: { id, institutionId },
          include: {
            subject: { select: { departmentId: true } },
            academicClass: { select: { departmentId: true } },
          },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Subject offering not found',
          );
        }
        const deptIds = [existing.subject.departmentId];
        if (existing.academicClass) {
          deptIds.push(existing.academicClass.departmentId);
        }
        this.assertDeptScope(actor, deptIds);

        const nextMax = dto.maxMarks ?? Number(existing.maxMarks);
        const nextPass = dto.passingMarks ?? Number(existing.passingMarks);
        if (nextPass > nextMax) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'passingMarks cannot exceed maxMarks',
          );
        }

        const updated = await tx.subjectOffering.update({
          where: { id },
          data: {
            ...(dto.gradingSchemeId !== undefined
              ? { gradingSchemeId: dto.gradingSchemeId }
              : {}),
            ...(dto.maxMarks !== undefined ? { maxMarks: dto.maxMarks } : {}),
            ...(dto.passingMarks !== undefined
              ? { passingMarks: dto.passingMarks }
              : {}),
            ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          },
          include: OFFERING_INCLUDE,
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'SUBJECT_OFFERING_UPDATED',
            entityType: 'SubjectOffering',
            entityId: id,
            newValues: dto as Record<string, unknown>,
          },
          tx,
        );

        return updated;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async listTeachers(actor: AuthenticatedActor, offeringId: string) {
    const offering = await this.getOfferingById(actor, offeringId);
    return offering.teachers;
  }

  async assignTeacher(
    actor: AuthenticatedActor,
    offeringId: string,
    dto: AssignSubjectTeacherDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const offering = await tx.subjectOffering.findFirst({
          where: { id: offeringId, institutionId },
          include: {
            subject: { select: { departmentId: true } },
            academicClass: { select: { departmentId: true } },
          },
        });
        if (!offering) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Subject offering not found',
          );
        }
        const deptIds = [offering.subject.departmentId];
        if (offering.academicClass) {
          deptIds.push(offering.academicClass.departmentId);
        }
        this.assertDeptScope(actor, deptIds);

        const staff = await tx.staffProfile.findFirst({
          where: {
            id: dto.staffProfileId,
            institutionId,
            deletedAt: null,
            employmentStatus: 'ACTIVE',
          },
        });
        if (!staff) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'Assigned teacher must have an active staff profile in the institution',
          );
        }

        const isPrimary = dto.isPrimary === true;
        if (isPrimary) {
          await tx.subjectTeacher.updateMany({
            where: {
              institutionId,
              subjectOfferingId: offeringId,
              isPrimary: true,
              unassignedAt: null,
              staffProfileId: { not: dto.staffProfileId },
            },
            data: { isPrimary: false },
          });
        }

        const existingActive = await tx.subjectTeacher.findFirst({
          where: {
            institutionId,
            subjectOfferingId: offeringId,
            staffProfileId: dto.staffProfileId,
            unassignedAt: null,
          },
        });

        const assigned = existingActive
          ? await tx.subjectTeacher.update({
              where: { id: existingActive.id },
              data: { isPrimary, isActive: true },
            })
          : await tx.subjectTeacher.create({
              data: {
                id: generateUuidV7(),
                institutionId,
                subjectOfferingId: offeringId,
                staffProfileId: dto.staffProfileId,
                isPrimary,
                isActive: true,
              },
            });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'SUBJECT_TEACHER_ASSIGNED',
            entityType: 'SubjectTeacher',
            entityId: assigned.id,
            newValues: {
              subjectOfferingId: offeringId,
              staffProfileId: dto.staffProfileId,
              isPrimary,
            },
          },
          tx,
        );

        return assigned;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async unassignTeacher(
    actor: AuthenticatedActor,
    offeringId: string,
    teacherIdOrStaffId: string,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const offering = await tx.subjectOffering.findFirst({
          where: { id: offeringId, institutionId },
          include: {
            subject: { select: { departmentId: true } },
            academicClass: { select: { departmentId: true } },
          },
        });
        if (!offering) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Subject offering not found',
          );
        }
        const deptIds = [offering.subject.departmentId];
        if (offering.academicClass) {
          deptIds.push(offering.academicClass.departmentId);
        }
        this.assertDeptScope(actor, deptIds);

        const target = await tx.subjectTeacher.findFirst({
          where: {
            institutionId,
            subjectOfferingId: offeringId,
            unassignedAt: null,
            OR: [
              { id: teacherIdOrStaffId },
              { staffProfileId: teacherIdOrStaffId },
            ],
          },
        });
        if (!target) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Active teacher assignment not found for offering',
          );
        }

        const unassignedAt = new Date();
        await tx.subjectTeacher.update({
          where: { id: target.id },
          data: { isActive: false, isPrimary: false, unassignedAt },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'SUBJECT_TEACHER_UNASSIGNED',
            entityType: 'SubjectTeacher',
            entityId: target.id,
            oldValues: {
              subjectOfferingId: offeringId,
              staffProfileId: target.staffProfileId,
            },
          },
          tx,
        );

        return { unassignedAt: unassignedAt.toISOString() };
      },
      { institutionId, userId: actor.userId },
    );
  }
}

@ApiTags('Subjects & Subject Offerings')
@ApiBearerAuth()
@Controller()
export class SubjectsController {
  constructor(
    @Inject(SubjectsService) private readonly service: SubjectsService,
  ) {}

  @Get('subjects')
  @RequirePermissions(PERMISSIONS.SUBJECT_READ)
  @ApiOperation({ summary: 'List subject catalog entries' })
  listSubjects(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListSubjectsQueryDto,
  ) {
    return this.service.listSubjects(actor.activeInstitutionId!, query);
  }

  @Post('subjects')
  @RequirePermissions(PERMISSIONS.SUBJECT_MANAGE)
  @ApiOperation({ summary: 'Create subject catalog entry (Principal or Dept HOD)' })
  createSubject(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateSubjectDto,
  ) {
    return this.service.createSubject(actor, dto);
  }

  @Patch('subjects/:id')
  @RequirePermissions(PERMISSIONS.SUBJECT_MANAGE)
  @ApiOperation({ summary: 'Update subject catalog entry' })
  updateSubject(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSubjectDto,
  ) {
    return this.service.updateSubject(actor, id, dto);
  }

  @Delete('subjects/:id')
  @RequirePermissions(PERMISSIONS.SUBJECT_MANAGE)
  @ApiOperation({ summary: 'Soft-delete unused subject' })
  deleteSubject(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.deleteSubject(actor, id);
  }

  @Get('subject-offerings')
  @RequirePermissions(PERMISSIONS.SUBJECT_READ)
  @ApiOperation({ summary: 'List role-scoped term subject offerings' })
  listOfferings(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListSubjectOfferingsQueryDto,
  ) {
    return this.service.listOfferings(actor, query);
  }

  @Get('subject-offerings/:id')
  @RequirePermissions(PERMISSIONS.SUBJECT_READ)
  @ApiOperation({ summary: 'Get subject offering detail within caller scope' })
  getOffering(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getOfferingById(actor, id);
  }

  @Post('subject-offerings')
  @RequirePermissions(PERMISSIONS.SUBJECT_OFFERING_MANAGE)
  @ApiOperation({ summary: 'Create term subject offering (DIVISION, DIVISION_BATCH, ELECTIVE)' })
  createOffering(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateSubjectOfferingDto,
  ) {
    return this.service.createOffering(actor, dto);
  }

  @Patch('subject-offerings/:id')
  @RequirePermissions(PERMISSIONS.SUBJECT_OFFERING_MANAGE)
  @ApiOperation({ summary: 'Update subject offering configuration' })
  updateOffering(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSubjectOfferingDto,
  ) {
    return this.service.updateOffering(actor, id, dto);
  }

  @Get('subject-offerings/:id/teachers')
  @RequirePermissions(PERMISSIONS.SUBJECT_READ)
  @ApiOperation({ summary: 'List teachers assigned to subject offering' })
  listTeachers(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.listTeachers(actor, id);
  }

  @Post('subject-offerings/:id/teachers')
  @RequirePermissions(PERMISSIONS.SUBJECT_TEACHER_ASSIGN)
  @ApiOperation({ summary: 'Assign primary or co-teacher to offering' })
  assignTeacher(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignSubjectTeacherDto,
  ) {
    return this.service.assignTeacher(actor, id, dto);
  }

  @Delete('subject-offerings/:id/teachers/:teacherId')
  @RequirePermissions(PERMISSIONS.SUBJECT_TEACHER_ASSIGN)
  @ApiOperation({ summary: 'Unassign teacher from subject offering' })
  unassignTeacher(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('teacherId', ParseUUIDPipe) teacherId: string,
  ) {
    return this.service.unassignTeacher(actor, id, teacherId);
  }
}

@Module({
  imports: [AuditLogsModule],
  controllers: [SubjectsController],
  providers: [SubjectsService],
  exports: [SubjectsService],
})
export class SubjectsModule {}
