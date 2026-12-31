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
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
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

export class ListDepartmentsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Filter by active status' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return value;
  })
  @IsBoolean()
  isActive?: boolean;
}

export class CreateDepartmentDto {
  @ApiProperty({ example: 'CSE' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Matches(/^[A-Z0-9_-]{2,30}$/, {
    message: 'code must be 2-30 chars of A-Z, 0-9, _ or -',
  })
  code!: string;

  @ApiProperty({ example: 'Computer Science and Engineering' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @ApiPropertyOptional({ description: 'Optional initial HOD StaffProfile UUID' })
  @IsOptional()
  @IsUUID()
  hodStaffId?: string;
}

export class UpdateDepartmentDto {
  @ApiPropertyOptional({ example: 'CS-ENG' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Matches(/^[A-Z0-9_-]{2,30}$/, {
    message: 'code must be 2-30 chars of A-Z, 0-9, _ or -',
  })
  code?: string;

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
  @IsBoolean()
  isActive?: boolean;
}

export class AssignDepartmentHodDto {
  @ApiProperty({ nullable: true, type: String })
  @IsOptional()
  @IsUUID()
  hodStaffId!: string | null;

  @ApiPropertyOptional({ maxLength: 300 })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

const DEPARTMENT_SORT_FIELDS = ['createdAt', 'code', 'name'] as const;

const HOD_INCLUDE = {
  hodStaff: {
    select: {
      id: true,
      employeeCode: true,
      designation: true,
      membership: {
        select: {
          id: true,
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
} satisfies Prisma.DepartmentInclude;

@Injectable()
export class DepartmentsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
  ) {}

  async list(institutionId: string, query: ListDepartmentsQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const sortBy = resolveSortField(
      query.sortBy,
      DEPARTMENT_SORT_FIELDS,
      'code',
    );
    const where: Prisma.DepartmentWhereInput = {
      institutionId,
      deletedAt: null,
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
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
      this.prisma.department.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { [sortBy]: query.sortOrder },
        include: HOD_INCLUDE,
      }),
      this.prisma.department.count({ where }),
    ]);

    return {
      items,
      pagination: buildPaginationMeta(query.page, query.limit, totalItems),
    };
  }

  async getById(institutionId: string, id: string) {
    const dept = await this.prisma.department.findFirst({
      where: { id, institutionId, deletedAt: null },
      include: {
        ...HOD_INCLUDE,
        _count: {
          select: {
            classes: { where: { deletedAt: null } },
            subjects: { where: { deletedAt: null } },
            staffMembers: { where: { deletedAt: null } },
            homeStudents: { where: { deletedAt: null } },
          },
        },
      },
    });
    if (!dept) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Department not found',
      );
    }
    return dept;
  }

  async create(actor: AuthenticatedActor, dto: CreateDepartmentDto) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const dup = await tx.department.findFirst({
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
            `Department code "${dto.code}" already exists`,
          );
        }

        if (dto.hodStaffId) {
          await this.ensureEligibleHodStaff(tx, institutionId, dto.hodStaffId);
        }

        const created = await tx.department.create({
          data: {
            id: generateUuidV7(),
            institutionId,
            code: dto.code,
            name: dto.name,
            hodStaffId: dto.hodStaffId ?? null,
          },
          include: HOD_INCLUDE,
        });

        if (dto.hodStaffId) {
          await this.activateHodRoleForStaff(
            tx,
            institutionId,
            dto.hodStaffId,
            actor.userId,
          );
        }

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'DEPARTMENT_CREATED',
            entityType: 'Department',
            entityId: created.id,
            newValues: {
              code: created.code,
              name: created.name,
              hodStaffId: created.hodStaffId,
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
    dto: UpdateDepartmentDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.department.findFirst({
          where: { id, institutionId, deletedAt: null },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Department not found',
          );
        }

        if (dto.code && dto.code !== existing.code) {
          const dup = await tx.department.findFirst({
            where: {
              institutionId,
              id: { not: id },
              code: { equals: dto.code, mode: 'insensitive' },
              deletedAt: null,
            },
          });
          if (dup) {
            throw new DomainException(
              HttpStatus.CONFLICT,
              ErrorCodes.DUPLICATE_IDENTIFIER,
              `Department code "${dto.code}" already exists`,
            );
          }
        }

        const updated = await tx.department.update({
          where: { id },
          data: {
            ...(dto.code !== undefined ? { code: dto.code } : {}),
            ...(dto.name !== undefined ? { name: dto.name } : {}),
            ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          },
          include: HOD_INCLUDE,
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'DEPARTMENT_UPDATED',
            entityType: 'Department',
            entityId: id,
            oldValues: {
              code: existing.code,
              name: existing.name,
              isActive: existing.isActive,
            },
            newValues: {
              code: updated.code,
              name: updated.name,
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

  async assignHod(
    actor: AuthenticatedActor,
    id: string,
    dto: AssignDepartmentHodDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const dept = await tx.department.findFirst({
          where: { id, institutionId, deletedAt: null },
        });
        if (!dept) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Department not found',
          );
        }

        const nextHodStaffId = dto.hodStaffId ?? null;
        if (nextHodStaffId) {
          await this.ensureEligibleHodStaff(tx, institutionId, nextHodStaffId);
        }

        const updated = await tx.department.update({
          where: { id },
          data: { hodStaffId: nextHodStaffId },
          include: HOD_INCLUDE,
        });

        if (nextHodStaffId) {
          await this.activateHodRoleForStaff(
            tx,
            institutionId,
            nextHodStaffId,
            actor.userId,
          );
        }

        if (dept.hodStaffId && dept.hodStaffId !== nextHodStaffId) {
          await this.revokeHodRoleIfNoOtherHeadedDepts(
            tx,
            institutionId,
            dept.hodStaffId,
            id,
          );
        }

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'DEPARTMENT_HOD_ASSIGNED',
            entityType: 'Department',
            entityId: id,
            oldValues: { hodStaffId: dept.hodStaffId },
            newValues: { hodStaffId: nextHodStaffId },
            reason: dto.reason ?? null,
          },
          tx,
        );

        return updated;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async softDelete(actor: AuthenticatedActor, id: string) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const dept = await tx.department.findFirst({
          where: { id, institutionId, deletedAt: null },
        });
        if (!dept) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Department not found',
          );
        }

        const [classCount, subjectCount, studentCount, staffCount] =
          await Promise.all([
            tx.academicClass.count({
              where: { institutionId, departmentId: id, deletedAt: null },
            }),
            tx.subject.count({
              where: { institutionId, departmentId: id, deletedAt: null },
            }),
            tx.studentProfile.count({
              where: { institutionId, homeDepartmentId: id, deletedAt: null },
            }),
            tx.staffProfile.count({
              where: { institutionId, departmentId: id, deletedAt: null },
            }),
          ]);

        if (classCount + subjectCount + studentCount + staffCount > 0) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.RESOURCE_IN_USE,
            'Cannot delete department while classes, subjects, staff, or students remain assigned',
          );
        }

        const deletedAt = new Date();
        await tx.department.update({
          where: { id },
          data: { deletedAt, isActive: false, hodStaffId: null },
        });

        if (dept.hodStaffId) {
          await this.revokeHodRoleIfNoOtherHeadedDepts(
            tx,
            institutionId,
            dept.hodStaffId,
            id,
          );
        }

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'DEPARTMENT_DELETED',
            entityType: 'Department',
            entityId: id,
            oldValues: { code: dept.code, name: dept.name },
          },
          tx,
        );

        return { deletedAt: deletedAt.toISOString() };
      },
      { institutionId, userId: actor.userId },
    );
  }

  private async ensureEligibleHodStaff(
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
      include: {
        membership: { select: { id: true, status: true, deletedAt: true } },
      },
    });
    if (!staff || staff.membership.deletedAt || staff.membership.status !== 'ACTIVE') {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'Selected staff member must have an active institutional staff profile',
      );
    }
    return staff;
  }

  private async activateHodRoleForStaff(
    tx: TransactionClient,
    institutionId: string,
    staffProfileId: string,
    assignedByUserId: string,
  ) {
    const staff = await tx.staffProfile.findUniqueOrThrow({
      where: { id: staffProfileId },
      select: { membershipId: true },
    });

    const existing = await tx.membershipRole.findFirst({
      where: {
        institutionId,
        membershipId: staff.membershipId,
        role: 'HOD',
      },
    });

    if (!existing) {
      await tx.membershipRole.create({
        data: {
          id: generateUuidV7(),
          institutionId,
          membershipId: staff.membershipId,
          role: 'HOD',
          isActive: true,
          assignedByUserId,
        },
      });
    } else if (!existing.isActive || existing.revokedAt !== null) {
      await tx.membershipRole.update({
        where: { id: existing.id },
        data: {
          isActive: true,
          revokedAt: null,
          assignedByUserId,
          assignedAt: new Date(),
        },
      });
    }
  }

  private async revokeHodRoleIfNoOtherHeadedDepts(
    tx: TransactionClient,
    institutionId: string,
    staffProfileId: string,
    excludeDeptId: string,
  ) {
    const otherHeadedCount = await tx.department.count({
      where: {
        institutionId,
        id: { not: excludeDeptId },
        hodStaffId: staffProfileId,
        deletedAt: null,
      },
    });
    if (otherHeadedCount > 0) {
      return;
    }

    const staff = await tx.staffProfile.findUnique({
      where: { id: staffProfileId },
      select: { membershipId: true },
    });
    if (!staff) {
      return;
    }

    await tx.membershipRole.updateMany({
      where: {
        institutionId,
        membershipId: staff.membershipId,
        role: 'HOD',
        isActive: true,
        revokedAt: null,
      },
      data: {
        isActive: false,
        revokedAt: new Date(),
      },
    });
  }
}

@ApiTags('Departments')
@ApiBearerAuth()
@Controller('departments')
export class DepartmentsController {
  constructor(
    @Inject(DepartmentsService) private readonly service: DepartmentsService,
  ) {}

  @Get()
  @RequirePermissions(PERMISSIONS.DEPARTMENT_READ)
  @ApiOperation({ summary: 'List active institution departments' })
  list(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListDepartmentsQueryDto,
  ) {
    return this.service.list(actor.activeInstitutionId!, query);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.DEPARTMENT_READ)
  @ApiOperation({ summary: 'Get single department details' })
  getById(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getById(actor.activeInstitutionId!, id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.DEPARTMENT_MANAGE)
  @ApiOperation({ summary: 'Create department (Principal)' })
  create(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateDepartmentDto,
  ) {
    return this.service.create(actor, dto);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.DEPARTMENT_MANAGE)
  @ApiOperation({ summary: 'Update department metadata/status (Principal)' })
  update(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDepartmentDto,
  ) {
    return this.service.update(actor, id, dto);
  }

  @Put(':id/hod')
  @RequirePermissions(PERMISSIONS.DEPARTMENT_ASSIGN_HOD)
  @ApiOperation({ summary: 'Assign or replace department HOD and sync HOD role (Principal)' })
  assignHod(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignDepartmentHodDto,
  ) {
    return this.service.assignHod(actor, id, dto);
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.DEPARTMENT_MANAGE)
  @ApiOperation({ summary: 'Soft-delete unused department (Principal)' })
  softDelete(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.softDelete(actor, id);
  }
}

@Module({
  imports: [AuditLogsModule],
  controllers: [DepartmentsController],
  providers: [DepartmentsService],
  exports: [DepartmentsService],
})
export class DepartmentsModule {}
