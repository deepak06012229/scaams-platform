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
  IsInt,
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
import { generateUuidV7 } from '../../../common/utils/uuid.util';
import { PrismaService } from '../../../infrastructure/database/prisma.module';
import {
  AuditLogsModule,
  AuditLogsService,
} from '../../governance/audit-logs/audit-logs.module';

export class ListClassesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  yearLevel?: number;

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

export class CreateClassDto {
  @ApiProperty()
  @IsUUID()
  departmentId!: string;

  @ApiProperty({ example: 'FE-CSE' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(30)
  code!: string;

  @ApiProperty({ example: 'First Year CSE' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ minimum: 1, maximum: 10 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  yearLevel!: number;
}

export class UpdateClassDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(30)
  code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  yearLevel?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

const CLASS_SORT_FIELDS = ['yearLevel', 'code', 'name', 'createdAt'] as const;

@Injectable()
export class ClassesService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
  ) {}

  private assertDepartmentManageScope(
    actor: AuthenticatedActor,
    departmentId: string,
  ): void {
    if (actor.roles.includes('PRINCIPAL')) {
      return;
    }
    if (!actor.headedDepartmentIds.includes(departmentId)) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'HOD can only manage classes inside their headed department(s)',
      );
    }
  }

  async list(institutionId: string, query: ListClassesQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const sortBy = resolveSortField(
      query.sortBy,
      CLASS_SORT_FIELDS,
      'yearLevel',
    );
    const where: Prisma.AcademicClassWhereInput = {
      institutionId,
      deletedAt: null,
      ...(query.departmentId ? { departmentId: query.departmentId } : {}),
      ...(query.yearLevel !== undefined ? { yearLevel: query.yearLevel } : {}),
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
      this.prisma.academicClass.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { [sortBy]: query.sortOrder },
        include: {
          department: { select: { id: true, code: true, name: true } },
          _count: { select: { divisions: true } },
        },
      }),
      this.prisma.academicClass.count({ where }),
    ]);

    return {
      items,
      pagination: buildPaginationMeta(query.page, query.limit, totalItems),
    };
  }

  async getById(institutionId: string, id: string) {
    const cls = await this.prisma.academicClass.findFirst({
      where: { id, institutionId, deletedAt: null },
      include: {
        department: { select: { id: true, code: true, name: true } },
        divisions: { orderBy: { name: 'asc' } },
      },
    });
    if (!cls) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Academic class not found',
      );
    }
    return cls;
  }

  async create(actor: AuthenticatedActor, dto: CreateClassDto) {
    const institutionId = actor.activeInstitutionId!;
    this.assertDepartmentManageScope(actor, dto.departmentId);

    return this.prisma.runInTransaction(
      async (tx) => {
        const dept = await tx.department.findFirst({
          where: { id: dto.departmentId, institutionId, deletedAt: null },
        });
        if (!dept) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Target department not found',
          );
        }

        const dup = await tx.academicClass.findFirst({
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
            `Class code "${dto.code}" already exists`,
          );
        }

        const created = await tx.academicClass.create({
          data: {
            id: generateUuidV7(),
            institutionId,
            departmentId: dto.departmentId,
            code: dto.code,
            name: dto.name,
            yearLevel: dto.yearLevel,
          },
          include: {
            department: { select: { id: true, code: true, name: true } },
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'CLASS_CREATED',
            entityType: 'AcademicClass',
            entityId: created.id,
            newValues: {
              departmentId: dto.departmentId,
              code: created.code,
              yearLevel: created.yearLevel,
            },
          },
          tx,
        );

        return created;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async update(actor: AuthenticatedActor, id: string, dto: UpdateClassDto) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.academicClass.findFirst({
          where: { id, institutionId, deletedAt: null },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Academic class not found',
          );
        }
        this.assertDepartmentManageScope(actor, existing.departmentId);

        if (dto.code && dto.code !== existing.code) {
          const dup = await tx.academicClass.findFirst({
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
              `Class code "${dto.code}" already exists`,
            );
          }
        }

        const updated = await tx.academicClass.update({
          where: { id },
          data: {
            ...(dto.code !== undefined ? { code: dto.code } : {}),
            ...(dto.name !== undefined ? { name: dto.name } : {}),
            ...(dto.yearLevel !== undefined
              ? { yearLevel: dto.yearLevel }
              : {}),
            ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          },
          include: {
            department: { select: { id: true, code: true, name: true } },
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'CLASS_UPDATED',
            entityType: 'AcademicClass',
            entityId: id,
            oldValues: {
              code: existing.code,
              name: existing.name,
              yearLevel: existing.yearLevel,
              isActive: existing.isActive,
            },
            newValues: {
              code: updated.code,
              name: updated.name,
              yearLevel: updated.yearLevel,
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

  async softDelete(actor: AuthenticatedActor, id: string) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.academicClass.findFirst({
          where: { id, institutionId, deletedAt: null },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Academic class not found',
          );
        }
        this.assertDepartmentManageScope(actor, existing.departmentId);

        const [divCount, offeringCount] = await Promise.all([
          tx.division.count({ where: { institutionId, classId: id } }),
          tx.subjectOffering.count({
            where: { institutionId, academicClassId: id },
          }),
        ]);
        if (divCount + offeringCount > 0) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.RESOURCE_IN_USE,
            'Cannot delete class with linked divisions or subject offerings',
          );
        }

        const deletedAt = new Date();
        await tx.academicClass.update({
          where: { id },
          data: { deletedAt, isActive: false },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'CLASS_DELETED',
            entityType: 'AcademicClass',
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
}

@ApiTags('Classes')
@ApiBearerAuth()
@Controller('classes')
export class ClassesController {
  constructor(
    @Inject(ClassesService) private readonly service: ClassesService,
  ) {}

  @Get()
  @RequirePermissions(PERMISSIONS.CLASS_READ)
  @ApiOperation({ summary: 'List institution academic classes' })
  list(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListClassesQueryDto,
  ) {
    return this.service.list(actor.activeInstitutionId!, query);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.CLASS_READ)
  @ApiOperation({ summary: 'Get single academic class details' })
  getById(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getById(actor.activeInstitutionId!, id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.CLASS_MANAGE)
  @ApiOperation({ summary: 'Create academic class in department (Principal or Dept HOD)' })
  create(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateClassDto,
  ) {
    return this.service.create(actor, dto);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.CLASS_MANAGE)
  @ApiOperation({ summary: 'Update academic class (Principal or Dept HOD)' })
  update(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateClassDto,
  ) {
    return this.service.update(actor, id, dto);
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.CLASS_MANAGE)
  @ApiOperation({ summary: 'Soft-delete unused class (Principal or Dept HOD)' })
  softDelete(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.softDelete(actor, id);
  }
}

@Module({
  imports: [AuditLogsModule],
  controllers: [ClassesController],
  providers: [ClassesService],
  exports: [ClassesService],
})
export class ClassesModule {}
