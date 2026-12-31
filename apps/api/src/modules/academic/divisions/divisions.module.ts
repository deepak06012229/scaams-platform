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
  IsInt,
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
import {
  PrismaService,
  type TransactionClient,
} from '../../../infrastructure/database/prisma.module';
import {
  AuditLogsModule,
  AuditLogsService,
} from '../../governance/audit-logs/audit-logs.module';

export class ListDivisionsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  classId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return value;
  })
  @IsBoolean()
  isActive?: boolean;
}

export class CreateDivisionDto {
  @ApiProperty()
  @IsUUID()
  academicYearId!: string;

  @ApiProperty()
  @IsUUID()
  classId!: string;

  @ApiProperty({ example: 'A' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(30)
  name!: string;

  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxCapacity?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  classTeacherStaffId?: string;
}

export class UpdateDivisionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(30)
  name?: string;

  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxCapacity?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class AssignClassTeacherDto {
  @ApiProperty({ nullable: true, type: String })
  @IsOptional()
  @IsUUID()
  classTeacherStaffId!: string | null;
}

export class CreateDivisionBatchDto {
  @ApiProperty({ example: 'A1' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(20)
  code!: string;

  @ApiProperty({ example: 'Batch A1' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  name!: string;

  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxCapacity?: number;
}

export class UpdateDivisionBatchDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(20)
  code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  name?: string;

  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxCapacity?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

const DIVISION_SORT_FIELDS = ['name', 'createdAt'] as const;

const DIVISION_INCLUDE = {
  academicClass: {
    select: {
      id: true,
      code: true,
      name: true,
      yearLevel: true,
      departmentId: true,
    },
  },
  academicYear: { select: { id: true, name: true, status: true } },
  classTeacherStaff: {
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
  _count: { select: { batches: true, enrollments: true } },
} satisfies Prisma.DivisionInclude;

@Injectable()
export class DivisionsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
  ) {}

  private assertDeptScope(
    actor: AuthenticatedActor,
    departmentId: string,
  ): void {
    if (actor.roles.includes('PRINCIPAL')) return;
    if (!actor.headedDepartmentIds.includes(departmentId)) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'HOD can only manage divisions inside headed department classes',
      );
    }
  }

  private async ensureActiveStaff(
    tx: TransactionClient,
    institutionId: string,
    staffProfileId: string,
  ) {
    const staff = await tx.staffProfile.findFirst({
      where: {
        id: staffProfileId,
        institutionId,
        deletedAt: null,
        employmentStatus: 'ACTIVE',
      },
    });
    if (!staff) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'Class teacher must be an active staff member of the institution',
      );
    }
  }

  async list(institutionId: string, query: ListDivisionsQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const sortBy = resolveSortField(
      query.sortBy,
      DIVISION_SORT_FIELDS,
      'name',
    );
    const where: Prisma.DivisionWhereInput = {
      institutionId,
      ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
      ...(query.classId ? { classId: query.classId } : {}),
      ...(query.departmentId
        ? { academicClass: { departmentId: query.departmentId } }
        : {}),
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(query.search
        ? { name: { contains: query.search, mode: 'insensitive' } }
        : {}),
    };

    const [items, totalItems] = await Promise.all([
      this.prisma.division.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { [sortBy]: query.sortOrder },
        include: DIVISION_INCLUDE,
      }),
      this.prisma.division.count({ where }),
    ]);

    return {
      items,
      pagination: buildPaginationMeta(query.page, query.limit, totalItems),
    };
  }

  async getById(institutionId: string, id: string) {
    const div = await this.prisma.division.findFirst({
      where: { id, institutionId },
      include: {
        ...DIVISION_INCLUDE,
        batches: { orderBy: { code: 'asc' } },
      },
    });
    if (!div) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Division not found',
      );
    }
    return div;
  }

  async create(actor: AuthenticatedActor, dto: CreateDivisionDto) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const [year, cls] = await Promise.all([
          tx.academicYear.findFirst({
            where: { id: dto.academicYearId, institutionId },
          }),
          tx.academicClass.findFirst({
            where: { id: dto.classId, institutionId, deletedAt: null },
          }),
        ]);
        if (!year) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Academic year not found',
          );
        }
        if (year.status === 'ARCHIVED') {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.CONFLICT_STATE,
            'Cannot create divisions in an archived academic year',
          );
        }
        if (!cls) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Academic class not found',
          );
        }
        this.assertDeptScope(actor, cls.departmentId);

        if (dto.classTeacherStaffId) {
          await this.ensureActiveStaff(
            tx,
            institutionId,
            dto.classTeacherStaffId,
          );
        }

        const dup = await tx.division.findFirst({
          where: {
            institutionId,
            academicYearId: dto.academicYearId,
            classId: dto.classId,
            name: { equals: dto.name, mode: 'insensitive' },
          },
        });
        if (dup) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.DUPLICATE_IDENTIFIER,
            `Division "${dto.name}" already exists for this class and academic year`,
          );
        }

        const created = await tx.division.create({
          data: {
            id: generateUuidV7(),
            institutionId,
            academicYearId: dto.academicYearId,
            classId: dto.classId,
            name: dto.name,
            maxCapacity: dto.maxCapacity ?? null,
            classTeacherStaffId: dto.classTeacherStaffId ?? null,
          },
          include: DIVISION_INCLUDE,
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'DIVISION_CREATED',
            entityType: 'Division',
            entityId: created.id,
            newValues: {
              academicYearId: dto.academicYearId,
              classId: dto.classId,
              name: created.name,
              maxCapacity: created.maxCapacity,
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
    dto: UpdateDivisionDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.division.findFirst({
          where: { id, institutionId },
          include: { academicClass: { select: { departmentId: true } } },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Division not found',
          );
        }
        this.assertDeptScope(actor, existing.academicClass.departmentId);

        if (dto.maxCapacity !== undefined) {
          const enrolledCount = await tx.studentEnrollment.count({
            where: { institutionId, divisionId: id, enrollmentStatus: 'ACTIVE' },
          });
          if (enrolledCount > dto.maxCapacity) {
            throw new DomainException(
              HttpStatus.CONFLICT,
              ErrorCodes.CONFLICT_STATE,
              `Cannot reduce maxCapacity below current active enrollment count (${enrolledCount})`,
            );
          }
        }

        const updated = await tx.division.update({
          where: { id },
          data: {
            ...(dto.name !== undefined ? { name: dto.name } : {}),
            ...(dto.maxCapacity !== undefined
              ? { maxCapacity: dto.maxCapacity }
              : {}),
            ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          },
          include: DIVISION_INCLUDE,
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'DIVISION_UPDATED',
            entityType: 'Division',
            entityId: id,
            oldValues: {
              name: existing.name,
              maxCapacity: existing.maxCapacity,
              isActive: existing.isActive,
            },
            newValues: {
              name: updated.name,
              maxCapacity: updated.maxCapacity,
              isActive: updated.isActive,
            },
          },
          tx,
        );

        return updated;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async assignClassTeacher(
    actor: AuthenticatedActor,
    id: string,
    dto: AssignClassTeacherDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.division.findFirst({
          where: { id, institutionId },
          include: { academicClass: { select: { departmentId: true } } },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Division not found',
          );
        }
        this.assertDeptScope(actor, existing.academicClass.departmentId);

        const nextId = dto.classTeacherStaffId ?? null;
        if (nextId) {
          await this.ensureActiveStaff(tx, institutionId, nextId);
        }

        const updated = await tx.division.update({
          where: { id },
          data: { classTeacherStaffId: nextId },
          include: DIVISION_INCLUDE,
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'DIVISION_CLASS_TEACHER_UPDATED',
            entityType: 'Division',
            entityId: id,
            oldValues: { classTeacherStaffId: existing.classTeacherStaffId },
            newValues: { classTeacherStaffId: nextId },
          },
          tx,
        );

        return updated;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async listBatches(institutionId: string, divisionId: string) {
    const div = await this.prisma.division.findFirst({
      where: { id: divisionId, institutionId },
      select: { id: true },
    });
    if (!div) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Division not found',
      );
    }
    return this.prisma.divisionBatch.findMany({
      where: { institutionId, divisionId },
      orderBy: { code: 'asc' },
      include: { _count: { select: { studentEnrollments: true } } },
    });
  }

  async createBatch(
    actor: AuthenticatedActor,
    divisionId: string,
    dto: CreateDivisionBatchDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const div = await tx.division.findFirst({
          where: { id: divisionId, institutionId },
          include: { academicClass: { select: { departmentId: true } } },
        });
        if (!div) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Division not found',
          );
        }
        this.assertDeptScope(actor, div.academicClass.departmentId);

        if (
          div.maxCapacity !== null &&
          dto.maxCapacity !== undefined &&
          dto.maxCapacity > div.maxCapacity
        ) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            `Batch maxCapacity (${dto.maxCapacity}) cannot exceed division maxCapacity (${div.maxCapacity})`,
          );
        }

        const dup = await tx.divisionBatch.findFirst({
          where: {
            institutionId,
            divisionId,
            code: { equals: dto.code, mode: 'insensitive' },
          },
        });
        if (dup) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.DUPLICATE_IDENTIFIER,
            `Batch code "${dto.code}" already exists in this division`,
          );
        }

        const created = await tx.divisionBatch.create({
          data: {
            id: generateUuidV7(),
            institutionId,
            academicYearId: div.academicYearId,
            divisionId,
            code: dto.code,
            name: dto.name,
            maxCapacity: dto.maxCapacity ?? null,
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'DIVISION_BATCH_CREATED',
            entityType: 'DivisionBatch',
            entityId: created.id,
            newValues: {
              divisionId,
              code: created.code,
              maxCapacity: created.maxCapacity,
            },
          },
          tx,
        );

        return created;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async updateBatch(
    actor: AuthenticatedActor,
    batchId: string,
    dto: UpdateDivisionBatchDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const batch = await tx.divisionBatch.findFirst({
          where: { id: batchId, institutionId },
          include: {
            division: {
              include: { academicClass: { select: { departmentId: true } } },
            },
          },
        });
        if (!batch) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Division batch not found',
          );
        }
        this.assertDeptScope(
          actor,
          batch.division.academicClass.departmentId,
        );

        if (dto.maxCapacity !== undefined) {
          if (
            batch.division.maxCapacity !== null &&
            dto.maxCapacity > batch.division.maxCapacity
          ) {
            throw new DomainException(
              HttpStatus.UNPROCESSABLE_ENTITY,
              ErrorCodes.BUSINESS_RULE_VIOLATION,
              `Batch maxCapacity cannot exceed division maxCapacity (${batch.division.maxCapacity})`,
            );
          }
          const enrolledCount = await tx.studentEnrollment.count({
            where: {
              institutionId,
              divisionBatchId: batchId,
              enrollmentStatus: 'ACTIVE',
            },
          });
          if (enrolledCount > dto.maxCapacity) {
            throw new DomainException(
              HttpStatus.CONFLICT,
              ErrorCodes.CONFLICT_STATE,
              `Cannot reduce batch maxCapacity below active enrollment count (${enrolledCount})`,
            );
          }
        }

        const updated = await tx.divisionBatch.update({
          where: { id: batchId },
          data: {
            ...(dto.code !== undefined ? { code: dto.code } : {}),
            ...(dto.name !== undefined ? { name: dto.name } : {}),
            ...(dto.maxCapacity !== undefined
              ? { maxCapacity: dto.maxCapacity }
              : {}),
            ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'DIVISION_BATCH_UPDATED',
            entityType: 'DivisionBatch',
            entityId: batchId,
            newValues: dto as Record<string, unknown>,
          },
          tx,
        );

        return updated;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async deleteBatch(actor: AuthenticatedActor, batchId: string) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const batch = await tx.divisionBatch.findFirst({
          where: { id: batchId, institutionId },
          include: {
            division: {
              include: { academicClass: { select: { departmentId: true } } },
            },
          },
        });
        if (!batch) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Division batch not found',
          );
        }
        this.assertDeptScope(
          actor,
          batch.division.academicClass.departmentId,
        );

        const [enrollmentsCount, offeringsCount] = await Promise.all([
          tx.studentEnrollment.count({
            where: { institutionId, divisionBatchId: batchId },
          }),
          tx.subjectOffering.count({
            where: { institutionId, divisionBatchId: batchId },
          }),
        ]);
        if (enrollmentsCount + offeringsCount > 0) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.RESOURCE_IN_USE,
            'Cannot delete batch linked to student enrollments or subject offerings',
          );
        }

        await tx.divisionBatch.delete({ where: { id: batchId } });
        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'DIVISION_BATCH_DELETED',
            entityType: 'DivisionBatch',
            entityId: batchId,
            oldValues: { code: batch.code, divisionId: batch.divisionId },
          },
          tx,
        );

        return { deleted: true };
      },
      { institutionId, userId: actor.userId },
    );
  }
}

@ApiTags('Divisions & Batches')
@ApiBearerAuth()
@Controller()
export class DivisionsController {
  constructor(
    @Inject(DivisionsService) private readonly service: DivisionsService,
  ) {}

  @Get('divisions')
  @RequirePermissions(PERMISSIONS.DIVISION_READ)
  @ApiOperation({ summary: 'List institution divisions' })
  list(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListDivisionsQueryDto,
  ) {
    return this.service.list(actor.activeInstitutionId!, query);
  }

  @Get('divisions/:id')
  @RequirePermissions(PERMISSIONS.DIVISION_READ)
  @ApiOperation({ summary: 'Get division with batches' })
  getById(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getById(actor.activeInstitutionId!, id);
  }

  @Post('divisions')
  @RequirePermissions(PERMISSIONS.DIVISION_MANAGE)
  @ApiOperation({ summary: 'Create division for academic year and class (Principal or Dept HOD)' })
  create(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateDivisionDto,
  ) {
    return this.service.create(actor, dto);
  }

  @Patch('divisions/:id')
  @RequirePermissions(PERMISSIONS.DIVISION_MANAGE)
  @ApiOperation({ summary: 'Update division metadata/capacity (Principal or Dept HOD)' })
  update(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDivisionDto,
  ) {
    return this.service.update(actor, id, dto);
  }

  @Put('divisions/:id/class-teacher')
  @RequirePermissions(PERMISSIONS.DIVISION_MANAGE)
  @ApiOperation({ summary: 'Assign or unassign division class teacher' })
  assignClassTeacher(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignClassTeacherDto,
  ) {
    return this.service.assignClassTeacher(actor, id, dto);
  }

  @Get('divisions/:id/batches')
  @RequirePermissions(PERMISSIONS.DIVISION_READ)
  @ApiOperation({ summary: 'List practical batches inside a division' })
  listBatches(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.listBatches(actor.activeInstitutionId!, id);
  }

  @Post('divisions/:id/batches')
  @RequirePermissions(PERMISSIONS.DIVISION_MANAGE)
  @ApiOperation({ summary: 'Create practical batch inside a division (Principal or Dept HOD)' })
  createBatch(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateDivisionBatchDto,
  ) {
    return this.service.createBatch(actor, id, dto);
  }

  @Patch('division-batches/:batchId')
  @RequirePermissions(PERMISSIONS.DIVISION_MANAGE)
  @ApiOperation({ summary: 'Update division practical batch' })
  updateBatch(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('batchId', ParseUUIDPipe) batchId: string,
    @Body() dto: UpdateDivisionBatchDto,
  ) {
    return this.service.updateBatch(actor, batchId, dto);
  }

  @Delete('division-batches/:batchId')
  @RequirePermissions(PERMISSIONS.DIVISION_MANAGE)
  @ApiOperation({ summary: 'Delete unused division batch' })
  deleteBatch(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('batchId', ParseUUIDPipe) batchId: string,
  ) {
    return this.service.deleteBatch(actor, batchId);
  }
}

@Module({
  imports: [AuditLogsModule],
  controllers: [DivisionsController],
  providers: [DivisionsService],
  exports: [DivisionsService],
})
export class DivisionsModule {}
