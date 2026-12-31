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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorCodes, PERMISSIONS, QUEUES } from '@scaams/constants';
import type { AuthenticatedActor } from '@scaams/shared-types';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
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
import { sha256Hex } from '../../../common/utils/crypto.util';
import { parseCsvBuffer } from '../../../common/utils/csv.util';
import { assertDepartmentScope } from '../../../common/utils/scope.util';
import { generateUuidV7 } from '../../../common/utils/uuid.util';
import { PrismaService } from '../../../infrastructure/database/prisma.module';
import { OutboxWriterService } from '../../../infrastructure/outbox/outbox.module';
import { StorageService } from '../../../infrastructure/storage/storage.module';
import {
  AuditLogsModule,
  AuditLogsService,
} from '../../governance/audit-logs/audit-logs.module';
import {
  BulkImportService,
  BulkImportsModule,
  type CsvImportRowError,
} from '../bulk-imports/bulk-imports.module';

export interface UploadedCsvFile {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}

export class ListStudentsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiPropertyOptional({
    enum: ['ACTIVE', 'ON_LEAVE', 'DETAINED', 'DROPPED', 'GRADUATED', 'SUSPENDED'],
  })
  @IsOptional()
  @IsEnum([
    'ACTIVE',
    'ON_LEAVE',
    'DETAINED',
    'DROPPED',
    'GRADUATED',
    'SUSPENDED',
  ])
  academicStatus?:
    | 'ACTIVE'
    | 'ON_LEAVE'
    | 'DETAINED'
    | 'DROPPED'
    | 'GRADUATED'
    | 'SUSPENDED';

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  divisionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1980)
  @Max(2100)
  admissionYear?: number;
}

export class InitialStudentEnrollmentDto {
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

export class CreateStudentDto {
  @ApiProperty({ example: 'aarav.patil@college.edu' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  email!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(20)
  phone?: string;

  @ApiProperty({ example: 'Aarav' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  firstName!: string;

  @ApiProperty({ example: 'Patil' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  lastName!: string;

  @ApiProperty()
  @IsUUID()
  homeDepartmentId!: string;

  @ApiProperty({ example: 'ADM-2026-001' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  admissionNumber!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @MaxLength(60)
  universityPrn?: string;

  @ApiProperty({ example: 2026 })
  @Type(() => Number)
  @IsInt()
  @Min(1980)
  @Max(2100)
  admissionYear!: number;

  @ApiPropertyOptional({ example: '2007-05-14' })
  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;

  @ApiPropertyOptional({
    enum: ['MALE', 'FEMALE', 'NON_BINARY', 'PREFER_NOT_TO_SAY'],
  })
  @IsOptional()
  @IsEnum(['MALE', 'FEMALE', 'NON_BINARY', 'PREFER_NOT_TO_SAY'])
  gender?: 'MALE' | 'FEMALE' | 'NON_BINARY' | 'PREFER_NOT_TO_SAY';

  @ApiPropertyOptional({ type: InitialStudentEnrollmentDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => InitialStudentEnrollmentDto)
  initialEnrollment?: InitialStudentEnrollmentDto;
}

export class UpdateStudentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  homeDepartmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @MaxLength(60)
  universityPrn?: string | null;

  @ApiPropertyOptional({ example: '2007-05-14' })
  @IsOptional()
  @IsDateString()
  dateOfBirth?: string | null;

  @ApiPropertyOptional({
    enum: ['MALE', 'FEMALE', 'NON_BINARY', 'PREFER_NOT_TO_SAY'],
  })
  @IsOptional()
  @IsEnum(['MALE', 'FEMALE', 'NON_BINARY', 'PREFER_NOT_TO_SAY'])
  gender?: 'MALE' | 'FEMALE' | 'NON_BINARY' | 'PREFER_NOT_TO_SAY' | null;
}

export class UpdateStudentStatusDto {
  @ApiProperty({
    enum: ['ACTIVE', 'ON_LEAVE', 'DETAINED', 'DROPPED', 'GRADUATED', 'SUSPENDED'],
  })
  @IsEnum([
    'ACTIVE',
    'ON_LEAVE',
    'DETAINED',
    'DROPPED',
    'GRADUATED',
    'SUSPENDED',
  ])
  academicStatus!:
    | 'ACTIVE'
    | 'ON_LEAVE'
    | 'DETAINED'
    | 'DROPPED'
    | 'GRADUATED'
    | 'SUSPENDED';

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  graduatedAt?: string;

  @ApiProperty({ example: 'Promoted/graduated in Convocation 2026' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(5)
  @MaxLength(400)
  reason!: string;
}

export class ValidateStudentImportDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  academicTermId?: string;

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
  sendInvitations?: boolean;
}

export class CommitStudentImportDto {
  @ApiProperty()
  @IsUUID()
  validationJobId!: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  sendWelcomeEmails?: boolean;
}

const STUDENT_SORT_FIELDS = [
  'admissionNumber',
  'admissionYear',
  'academicStatus',
  'createdAt',
] as const;

const STUDENT_INCLUDE = {
  homeDepartment: { select: { id: true, code: true, name: true } },
  membership: {
    select: {
      id: true,
      status: true,
      user: {
        select: {
          id: true,
          email: true,
          phone: true,
          firstName: true,
          lastName: true,
          status: true,
        },
      },
    },
  },
  enrollments: {
    where: { enrollmentStatus: 'ACTIVE' as const },
    take: 1,
    orderBy: { createdAt: 'desc' as const },
    include: {
      academicTerm: { select: { id: true, name: true } },
      curriculumSemester: { select: { id: true, code: true, name: true } },
      division: { select: { id: true, name: true } },
      divisionBatch: { select: { id: true, code: true, name: true } },
    },
  },
} as const;

@Injectable()
export class StudentsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(StorageService) private readonly storage: StorageService,
    @Inject(OutboxWriterService) private readonly outbox: OutboxWriterService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
    @Inject(BulkImportService) private readonly bulkImports: BulkImportService,
  ) {}

  /**
   * Resolves strict tenant + role visibility filter for StudentProfiles:
   * - PRINCIPAL: all non-deleted students in institution
   * - HOD: home department OR actively enrolled in a division of headed department
   * - TEACHER: ONLY students enrolled in offerings taught by this teacher
   * - STUDENT: self only
   * - PARENT: verified linked children only
   */
  async buildStudentVisibilityWhere(
    actor: AuthenticatedActor,
  ): Promise<Prisma.StudentProfileWhereInput> {
    const institutionId = actor.activeInstitutionId!;
    if (actor.roles.includes('PRINCIPAL')) {
      return { institutionId, deletedAt: null };
    }

    const orScopes: Prisma.StudentProfileWhereInput[] = [];

    if (actor.roles.includes('HOD') && actor.headedDepartmentIds.length > 0) {
      orScopes.push({
        homeDepartmentId: { in: actor.headedDepartmentIds },
      });
      orScopes.push({
        enrollments: {
          some: {
            enrollmentStatus: 'ACTIVE',
            division: {
              academicClass: {
                departmentId: { in: actor.headedDepartmentIds },
              },
            },
          },
        },
      });
    }

    if (actor.roles.includes('TEACHER') && actor.staffProfileId) {
      const teachingAssignments = await this.prisma.subjectTeacher.findMany({
        where: {
          institutionId,
          staffProfileId: actor.staffProfileId,
          isActive: true,
          unassignedAt: null,
        },
        include: {
          subjectOffering: {
            select: {
              id: true,
              academicTermId: true,
              offeringScope: true,
              divisionId: true,
              divisionBatchId: true,
            },
          },
        },
      });

      const electiveOfferingIds: string[] = [];
      for (const ta of teachingAssignments) {
        const off = ta.subjectOffering;
        if (off.offeringScope === 'DIVISION' && off.divisionId) {
          orScopes.push({
            enrollments: {
              some: {
                enrollmentStatus: 'ACTIVE',
                academicTermId: off.academicTermId,
                divisionId: off.divisionId,
              },
            },
          });
        } else if (
          off.offeringScope === 'DIVISION_BATCH' &&
          off.divisionId &&
          off.divisionBatchId
        ) {
          orScopes.push({
            enrollments: {
              some: {
                enrollmentStatus: 'ACTIVE',
                academicTermId: off.academicTermId,
                divisionId: off.divisionId,
                divisionBatchId: off.divisionBatchId,
              },
            },
          });
        } else if (off.offeringScope === 'ELECTIVE') {
          electiveOfferingIds.push(off.id);
        }
      }

      if (electiveOfferingIds.length > 0) {
        orScopes.push({
          subjectEnrollments: {
            some: {
              status: 'ACTIVE',
              subjectOfferingId: { in: electiveOfferingIds },
            },
          },
        });
      }
    }

    if (actor.roles.includes('STUDENT') && actor.studentProfileId) {
      orScopes.push({ id: actor.studentProfileId });
    }

    if (actor.roles.includes('PARENT') && actor.membershipId) {
      orScopes.push({
        parentLinks: {
          some: {
            institutionId,
            parentMembershipId: actor.membershipId,
            verificationStatus: 'VERIFIED',
          },
        },
      });
    }

    if (orScopes.length === 0) {
      return {
        institutionId,
        deletedAt: null,
        id: '00000000-0000-0000-0000-000000000000',
      };
    }

    return { institutionId, deletedAt: null, OR: orScopes };
  }

  async list(actor: AuthenticatedActor, query: ListStudentsQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const sortBy = resolveSortField(
      query.sortBy,
      STUDENT_SORT_FIELDS,
      'admissionNumber',
    );
    const visibilityWhere = await this.buildStudentVisibilityWhere(actor);

    const filterWhere: Prisma.StudentProfileWhereInput = {
      ...(query.departmentId ? { homeDepartmentId: query.departmentId } : {}),
      ...(query.academicStatus
        ? { academicStatus: query.academicStatus }
        : {}),
      ...(query.admissionYear ? { admissionYear: query.admissionYear } : {}),
      ...(query.divisionId
        ? {
            enrollments: {
              some: {
                enrollmentStatus: 'ACTIVE',
                divisionId: query.divisionId,
              },
            },
          }
        : {}),
      ...(query.search
        ? {
            OR: [
              { admissionNumber: { contains: query.search, mode: 'insensitive' } },
              { universityPrn: { contains: query.search, mode: 'insensitive' } },
              {
                membership: {
                  user: {
                    OR: [
                      { firstName: { contains: query.search, mode: 'insensitive' } },
                      { lastName: { contains: query.search, mode: 'insensitive' } },
                      { email: { contains: query.search, mode: 'insensitive' } },
                    ],
                  },
                },
              },
            ],
          }
        : {}),
    };

    const where: Prisma.StudentProfileWhereInput = {
      AND: [visibilityWhere, filterWhere],
    };

    const [items, totalItems] = await Promise.all([
      this.prisma.studentProfile.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { [sortBy]: query.sortOrder },
        include: STUDENT_INCLUDE,
      }),
      this.prisma.studentProfile.count({ where }),
    ]);

    return {
      items,
      pagination: buildPaginationMeta(query.page, query.limit, totalItems),
    };
  }

  async getById(actor: AuthenticatedActor, studentId: string) {
    const institutionId = actor.activeInstitutionId!;
    const exists = await this.prisma.studentProfile.findFirst({
      where: { id: studentId, institutionId, deletedAt: null },
      select: { id: true },
    });
    if (!exists) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Student profile not found',
      );
    }

    const visibilityWhere = await this.buildStudentVisibilityWhere(actor);
    const visible = await this.prisma.studentProfile.findFirst({
      where: { AND: [{ id: studentId }, visibilityWhere] },
      include: STUDENT_INCLUDE,
    });
    if (!visible) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Student profile is outside your permitted visibility scope',
      );
    }
    return visible;
  }

  async create(actor: AuthenticatedActor, dto: CreateStudentDto) {
    const institutionId = actor.activeInstitutionId!;
    assertDepartmentScope(actor, [dto.homeDepartmentId]);

    return this.prisma.runInTransaction(
      async (tx) => {
        await this.bulkImports.assertSubscriptionQuota(
          tx,
          institutionId,
          'STUDENT',
          1,
        );

        const dept = await tx.department.findFirst({
          where: { id: dto.homeDepartmentId, institutionId, deletedAt: null },
        });
        if (!dept) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Home department not found',
          );
        }

        const dupAdm = await tx.studentProfile.findFirst({
          where: {
            institutionId,
            admissionNumber: dto.admissionNumber,
            deletedAt: null,
          },
        });
        if (dupAdm) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.DUPLICATE_IDENTIFIER,
            `Admission number "${dto.admissionNumber}" is already assigned`,
          );
        }

        if (dto.universityPrn) {
          const dupPrn = await tx.studentProfile.findFirst({
            where: {
              institutionId,
              universityPrn: dto.universityPrn,
              deletedAt: null,
            },
          });
          if (dupPrn) {
            throw new DomainException(
              HttpStatus.CONFLICT,
              ErrorCodes.DUPLICATE_IDENTIFIER,
              `University PRN "${dto.universityPrn}" is already assigned`,
            );
          }
        }

        const membership = await this.bulkImports.ensureProvisionedMembership(
          tx,
          {
            institutionId,
            email: dto.email,
            phone: dto.phone ?? null,
            firstName: dto.firstName,
            lastName: dto.lastName,
            role: 'STUDENT',
            profileType: 'STUDENT',
          },
        );

        const created = await tx.studentProfile.create({
          data: {
            id: generateUuidV7(),
            institutionId,
            membershipId: membership.id,
            homeDepartmentId: dto.homeDepartmentId,
            admissionNumber: dto.admissionNumber,
            universityPrn: dto.universityPrn ?? null,
            admissionYear: dto.admissionYear,
            dateOfBirth: dto.dateOfBirth
              ? new Date(`${dto.dateOfBirth.slice(0, 10)}T00:00:00.000Z`)
              : null,
            gender: dto.gender ?? null,
            academicStatus: 'ACTIVE',
          },
        });

        if (dto.initialEnrollment) {
          const enr = dto.initialEnrollment;
          const [div, term, sem] = await Promise.all([
            tx.division.findFirst({
              where: {
                id: enr.divisionId,
                institutionId,
                academicYearId: enr.academicYearId,
                isActive: true,
              },
              include: { academicClass: { select: { departmentId: true } } },
            }),
            tx.academicTerm.findFirst({
              where: {
                id: enr.academicTermId,
                institutionId,
                academicYearId: enr.academicYearId,
              },
            }),
            tx.curriculumSemester.findFirst({
              where: { id: enr.curriculumSemesterId, institutionId },
            }),
          ]);
          if (!div || !term || !sem) {
            throw new DomainException(
              HttpStatus.NOT_FOUND,
              ErrorCodes.RESOURCE_NOT_FOUND,
              'Initial enrollment division, term, or curriculum semester not found',
            );
          }

          if (div.maxCapacity !== null) {
            const count = await tx.studentEnrollment.count({
              where: {
                institutionId,
                academicTermId: enr.academicTermId,
                divisionId: div.id,
                enrollmentStatus: 'ACTIVE',
              },
            });
            if (count >= div.maxCapacity) {
              throw new DomainException(
                HttpStatus.CONFLICT,
                ErrorCodes.CAPACITY_EXCEEDED,
                `Division "${div.name}" has reached max capacity (${div.maxCapacity})`,
              );
            }
          }

          if (enr.divisionBatchId) {
            const batch = await tx.divisionBatch.findFirst({
              where: {
                id: enr.divisionBatchId,
                institutionId,
                divisionId: div.id,
              },
            });
            if (!batch) {
              throw new DomainException(
                HttpStatus.UNPROCESSABLE_ENTITY,
                ErrorCodes.BUSINESS_RULE_VIOLATION,
                'Division batch does not belong to selected division',
              );
            }
          }

          const dupRoll = await tx.studentEnrollment.findFirst({
            where: {
              institutionId,
              academicTermId: enr.academicTermId,
              divisionId: div.id,
              rollNumber: enr.rollNumber,
              enrollmentStatus: 'ACTIVE',
            },
          });
          if (dupRoll) {
            throw new DomainException(
              HttpStatus.CONFLICT,
              ErrorCodes.DUPLICATE_IDENTIFIER,
              `Roll number "${enr.rollNumber}" is already assigned in division "${div.name}"`,
            );
          }

          await tx.studentEnrollment.create({
            data: {
              id: generateUuidV7(),
              institutionId,
              academicYearId: enr.academicYearId,
              academicTermId: enr.academicTermId,
              curriculumSemesterId: enr.curriculumSemesterId,
              studentProfileId: created.id,
              divisionId: div.id,
              divisionBatchId: enr.divisionBatchId ?? null,
              rollNumber: enr.rollNumber,
              enrollmentStatus: 'ACTIVE',
            },
          });
        }

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'STUDENT_CREATED',
            entityType: 'StudentProfile',
            entityId: created.id,
            newValues: {
              admissionNumber: created.admissionNumber,
              homeDepartmentId: created.homeDepartmentId,
              email: dto.email,
            },
          },
          tx,
        );

        return tx.studentProfile.findUniqueOrThrow({
          where: { id: created.id },
          include: STUDENT_INCLUDE,
        });
      },
      { institutionId, userId: actor.userId },
    );
  }

  async update(
    actor: AuthenticatedActor,
    studentId: string,
    dto: UpdateStudentDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.studentProfile.findFirst({
          where: { id: studentId, institutionId, deletedAt: null },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Student profile not found',
          );
        }
        assertDepartmentScope(actor, [
          existing.homeDepartmentId,
          dto.homeDepartmentId,
        ]);

        if (dto.homeDepartmentId) {
          const dept = await tx.department.findFirst({
            where: { id: dto.homeDepartmentId, institutionId, deletedAt: null },
          });
          if (!dept) {
            throw new DomainException(
              HttpStatus.NOT_FOUND,
              ErrorCodes.RESOURCE_NOT_FOUND,
              'Target home department not found',
            );
          }
        }

        if (
          dto.universityPrn !== undefined &&
          dto.universityPrn !== null &&
          dto.universityPrn !== existing.universityPrn
        ) {
          const dupPrn = await tx.studentProfile.findFirst({
            where: {
              institutionId,
              universityPrn: dto.universityPrn,
              deletedAt: null,
              id: { not: studentId },
            },
          });
          if (dupPrn) {
            throw new DomainException(
              HttpStatus.CONFLICT,
              ErrorCodes.DUPLICATE_IDENTIFIER,
              `University PRN "${dto.universityPrn}" already exists`,
            );
          }
        }

        const updated = await tx.studentProfile.update({
          where: { id: studentId },
          data: {
            ...(dto.homeDepartmentId !== undefined
              ? { homeDepartmentId: dto.homeDepartmentId }
              : {}),
            ...(dto.universityPrn !== undefined
              ? { universityPrn: dto.universityPrn }
              : {}),
            ...(dto.dateOfBirth !== undefined
              ? {
                  dateOfBirth:
                    dto.dateOfBirth === null
                      ? null
                      : new Date(`${dto.dateOfBirth.slice(0, 10)}T00:00:00.000Z`),
                }
              : {}),
            ...(dto.gender !== undefined ? { gender: dto.gender } : {}),
          },
          include: STUDENT_INCLUDE,
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'STUDENT_UPDATED',
            entityType: 'StudentProfile',
            entityId: studentId,
            oldValues: {
              homeDepartmentId: existing.homeDepartmentId,
              universityPrn: existing.universityPrn,
            },
            newValues: {
              homeDepartmentId: updated.homeDepartmentId,
              universityPrn: updated.universityPrn,
            },
          },
          tx,
        );

        return updated;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async updateStatus(
    actor: AuthenticatedActor,
    studentId: string,
    dto: UpdateStudentStatusDto,
  ) {
    if (!actor.roles.includes('PRINCIPAL')) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_ROLE,
        'Only Principal can change student academic standing',
      );
    }
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.studentProfile.findFirst({
          where: { id: studentId, institutionId, deletedAt: null },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Student profile not found',
          );
        }

        const graduatedAt =
          dto.academicStatus === 'GRADUATED'
            ? dto.graduatedAt
              ? new Date(dto.graduatedAt)
              : new Date()
            : null;

        const updated = await tx.studentProfile.update({
          where: { id: studentId },
          data: {
            academicStatus: dto.academicStatus,
            graduatedAt,
          },
          include: STUDENT_INCLUDE,
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: 'PRINCIPAL',
            action: 'STUDENT_STATUS_CHANGED',
            entityType: 'StudentProfile',
            entityId: studentId,
            oldValues: { academicStatus: existing.academicStatus },
            newValues: {
              academicStatus: dto.academicStatus,
              reason: dto.reason,
            },
          },
          tx,
        );

        return updated;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async validateImportCsv(
    actor: AuthenticatedActor,
    file: UploadedCsvFile | undefined,
    dto: ValidateStudentImportDto,
  ) {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new DomainException(
        HttpStatus.BAD_REQUEST,
        ErrorCodes.VALIDATION_ERROR,
        'Non-empty CSV file upload is required',
      );
    }

    const { headers, rows } = parseCsvBuffer(file.buffer);
    const requiredCols = ['email', 'first_name', 'last_name', 'admission_number', 'department_code', 'admission_year'];
    const altNormalized = new Set(headers);
    if (
      rows.length === 0 ||
      !requiredCols.every((c) => altNormalized.has(c) || altNormalized.has(c.replace(/_/g, '')))
    ) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'CSV must contain non-empty rows and columns: email, first_name, last_name, admission_number, department_code, admission_year',
      );
    }

    const institutionId = actor.activeInstitutionId!;
    const [departments, existingStudents] = await Promise.all([
      this.prisma.department.findMany({
        where: { institutionId, deletedAt: null },
        select: { id: true, code: true },
      }),
      this.prisma.studentProfile.findMany({
        where: { institutionId, deletedAt: null },
        select: {
          admissionNumber: true,
          universityPrn: true,
          membership: { select: { user: { select: { email: true } } } },
        },
      }),
    ]);

    const deptMap = new Map(
      departments.map((d) => [d.code.toUpperCase(), d.id]),
    );
    const existingAdm = new Set(
      existingStudents.map((s) => s.admissionNumber.toUpperCase()),
    );
    const existingEmails = new Set(
      existingStudents
        .map((s) => s.membership.user.email?.toLowerCase())
        .filter((e): e is string => !!e),
    );

    const seenAdm = new Set<string>();
    const seenEmail = new Set<string>();
    const previewErrors: CsvImportRowError[] = [];
    let validRows = 0;

    const isPrincipal = actor.roles.includes('PRINCIPAL');
    const allowedDepts = isPrincipal ? null : new Set(actor.headedDepartmentIds);

    for (const row of rows) {
      const v = row.values;
      const email = (v.email ?? '').toLowerCase().trim();
      const firstName = (v.first_name ?? v.firstname ?? '').trim();
      const lastName = (v.last_name ?? v.lastname ?? '').trim();
      const admissionNumber = (v.admission_number ?? v.admissionnumber ?? '')
        .trim()
        .toUpperCase();
      const deptCode = (v.department_code ?? v.departmentcode ?? '')
        .trim()
        .toUpperCase();
      const admYear = Number(v.admission_year ?? v.admissionyear ?? '');

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        previewErrors.push({ rowNumber: row.rowNumber, field: 'email', error: 'Invalid email' });
        continue;
      }
      if (!firstName || !lastName) {
        previewErrors.push({ rowNumber: row.rowNumber, field: 'first_name', error: 'Missing name' });
        continue;
      }
      if (!admissionNumber) {
        previewErrors.push({ rowNumber: row.rowNumber, field: 'admission_number', error: 'Missing admission number' });
        continue;
      }
      if (!Number.isInteger(admYear) || admYear < 1980 || admYear > 2100) {
        previewErrors.push({ rowNumber: row.rowNumber, field: 'admission_year', error: 'Invalid admission year' });
        continue;
      }

      const deptId = deptMap.get(deptCode);
      if (!deptId) {
        previewErrors.push({ rowNumber: row.rowNumber, field: 'department_code', error: `Unknown department "${deptCode}"` });
        continue;
      }
      if (allowedDepts && !allowedDepts.has(deptId)) {
        previewErrors.push({ rowNumber: row.rowNumber, field: 'department_code', error: `Department "${deptCode}" exceeds HOD scope` });
        continue;
      }

      if (existingAdm.has(admissionNumber) || seenAdm.has(admissionNumber)) {
        previewErrors.push({ rowNumber: row.rowNumber, field: 'admission_number', error: `Duplicate admission number "${admissionNumber}"` });
        continue;
      }
      if (existingEmails.has(email) || seenEmail.has(email)) {
        previewErrors.push({ rowNumber: row.rowNumber, field: 'email', error: `Duplicate student email "${email}"` });
        continue;
      }

      seenAdm.add(admissionNumber);
      seenEmail.add(email);
      validRows += 1;
    }

    // Also verify subscription cap if committing validRows
    await this.bulkImports.assertSubscriptionQuota(
      this.prisma,
      institutionId,
      'STUDENT',
      validRows,
    );

    const jobId = generateUuidV7();
    const assetId = generateUuidV7();
    const storageKey = `institutions/${institutionId}/imports/${jobId}/${file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    await this.storage.putObjectBuffer(storageKey, file.buffer, 'text/csv');

    const now = new Date();
    const errorRows = rows.length - validRows;
    const checksumSha256 = sha256Hex(file.buffer.toString('utf8'));

    await this.prisma.runInTransaction(
      async (tx) => {
        await tx.fileAsset.create({
          data: {
            id: assetId,
            institutionId,
            uploadedByUserId: actor.userId,
            fileCategory: 'BULK_IMPORT',
            uploadStatus: 'UPLOADED',
            storageBucket: this.storage.bucket,
            storageKey,
            originalFilename: file.originalname,
            declaredMimeType: file.mimetype || 'text/csv',
            detectedMimeType: 'text/csv',
            sizeBytes: BigInt(file.buffer.length),
            checksumSha256,
            scanStatus: 'CLEAN',
            uploadedAt: now,
            scannedAt: now,
          },
        });

        await tx.asyncJobRecord.create({
          data: {
            id: jobId,
            institutionId,
            requestedByUserId: actor.userId,
            jobType: 'STUDENT_CSV_IMPORT',
            status: 'QUEUED',
            totalItems: rows.length,
            processedItems: 0,
            errorCount: errorRows,
            inputFileAssetId: assetId,
            errorSummary: {
              stage: 'VALIDATED',
              academicTermId: dto.academicTermId ?? null,
              sendInvitations: dto.sendInvitations ?? false,
              allowedDepartmentIds: isPrincipal
                ? null
                : actor.headedDepartmentIds,
              validRows,
              errorRows,
              previewErrors: previewErrors.slice(0, 50),
            } as unknown as Prisma.InputJsonValue,
          },
        });
      },
      { institutionId, userId: actor.userId },
    );

    return {
      jobId,
      validationJobId: jobId,
      totalRows: rows.length,
      validRows,
      errorRows,
      previewErrors: previewErrors.slice(0, 50),
    };
  }

  async commitImportCsv(
    actor: AuthenticatedActor,
    dto: CommitStudentImportDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const job = await tx.asyncJobRecord.findFirst({
          where: {
            id: dto.validationJobId,
            institutionId,
            jobType: 'STUDENT_CSV_IMPORT',
          },
        });
        if (!job) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Validated student import job not found',
          );
        }

        const meta = (job.errorSummary ?? {}) as {
          stage?: string;
          validRows?: number;
        };
        if (meta.stage !== 'VALIDATED') {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.CONFLICT_STATE,
            'Import job has already been committed or executed',
          );
        }
        if ((meta.validRows ?? 0) === 0) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'Cannot commit import with zero valid student rows',
          );
        }

        await tx.asyncJobRecord.update({
          where: { id: job.id },
          data: {
            errorSummary: {
              ...meta,
              stage: 'COMMITTED',
              sendWelcomeEmails: dto.sendWelcomeEmails ?? false,
            } as unknown as Prisma.InputJsonValue,
          },
        });

        await this.outbox.enqueue(tx, {
          institutionId,
          aggregateType: 'AsyncJobRecord',
          aggregateId: job.id,
          eventType: 'bulk_import.students',
          queueName: QUEUES.BULK_IMPORTS,
          idempotencyKey: `bulk_import.students:${job.id}`,
          payload: {
            asyncJobId: job.id,
            institutionId,
            sendWelcomeEmails: dto.sendWelcomeEmails ?? false,
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'STUDENT_IMPORT_COMMITTED',
            entityType: 'AsyncJobRecord',
            entityId: job.id,
            newValues: { totalRows: job.totalItems, validRows: meta.validRows },
          },
          tx,
        );

        return {
          asyncJobId: job.id,
          status: 'QUEUED' as const,
        };
      },
      { institutionId, userId: actor.userId },
    );
  }

  async getImportJobStatus(actor: AuthenticatedActor, jobId: string) {
    const institutionId = actor.activeInstitutionId!;
    const job = await this.prisma.asyncJobRecord.findFirst({
      where: { id: jobId, institutionId },
      include: { outputFile: true },
    });
    if (!job) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Bulk import job not found',
      );
    }

    if (
      job.requestedByUserId !== actor.userId &&
      !actor.roles.includes('PRINCIPAL')
    ) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Only the job requester or Principal may view import job status',
      );
    }

    const meta = (job.errorSummary ?? {}) as {
      successCount?: number;
      previewErrors?: CsvImportRowError[];
      stage?: string;
    };

    const errorReportDownloadUrl = job.outputFile
      ? await this.storage.createPresignedDownloadUrl({
          key: job.outputFile.storageKey,
          filename: job.outputFile.originalFilename,
        })
      : null;

    return {
      jobId: job.id,
      status: job.status,
      stage: meta.stage ?? null,
      totalRows: job.totalItems,
      processedItems: job.processedItems,
      successCount:
        meta.successCount ?? Math.max(0, job.processedItems - job.errorCount),
      errorCount: job.errorCount,
      errorReportFileId: job.outputFileAssetId,
      errorReportDownloadUrl,
      previewErrors: meta.previewErrors ?? [],
      startedAt: job.startedAt,
      completedAt: job.completedAt,
    };
  }
}

@ApiTags('Students')
@ApiBearerAuth()
@Controller('students')
export class StudentsController {
  constructor(
    @Inject(StudentsService) private readonly service: StudentsService,
  ) {}

  @Get()
  @RequirePermissions(PERMISSIONS.STUDENT_READ)
  @ApiOperation({
    summary:
      'List students (strictly scoped: Principal all, HOD dept, Teacher assigned offerings only)',
  })
  list(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListStudentsQueryDto,
  ) {
    return this.service.list(actor, query);
  }

  @Post('import/validate')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.STUDENT_IMPORT)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Dry-run validate student CSV upload (<= 10MB)' })
  validateImport(
    @CurrentUser() actor: AuthenticatedActor,
    @UploadedFile() file: UploadedCsvFile | undefined,
    @Body() dto: ValidateStudentImportDto,
  ) {
    return this.service.validateImportCsv(actor, file, dto);
  }

  @Post('import/commit')
  @HttpCode(HttpStatus.ACCEPTED)
  @RequirePermissions(PERMISSIONS.STUDENT_IMPORT)
  @ApiOperation({ summary: 'Commit validated student CSV import via BullMQ' })
  commitImport(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CommitStudentImportDto,
  ) {
    return this.service.commitImportCsv(actor, dto);
  }

  @Get('import/:jobId')
  @RequirePermissions(PERMISSIONS.STUDENT_READ)
  @ApiOperation({ summary: 'Poll bulk import progress and error report link' })
  getImportJobStatus(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('jobId', new ParseUUIDPipe()) jobId: string,
  ) {
    return this.service.getImportJobStatus(actor, jobId);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.STUDENT_READ)
  @ApiOperation({ summary: 'Get student profile & active enrollment' })
  getById(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.getById(actor, id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.STUDENT_MANAGE)
  @ApiOperation({
    summary: 'Create student user, membership, profile, and optional enrollment',
  })
  create(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateStudentDto,
  ) {
    return this.service.create(actor, dto);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.STUDENT_MANAGE)
  @ApiOperation({ summary: 'Update student profile fields' })
  update(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateStudentDto,
  ) {
    return this.service.update(actor, id, dto);
  }

  @Patch(':id/status')
  @RequirePermissions(PERMISSIONS.STUDENT_MANAGE)
  @ApiOperation({
    summary: 'Update student academic status (Principal only)',
  })
  updateStatus(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateStudentStatusDto,
  ) {
    return this.service.updateStatus(actor, id, dto);
  }
}

@Module({
  imports: [AuditLogsModule, BulkImportsModule],
  controllers: [StudentsController],
  providers: [StudentsService],
  exports: [StudentsService],
})
export class StudentsModule {}
