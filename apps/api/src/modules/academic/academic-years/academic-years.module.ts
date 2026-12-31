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
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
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
import { PrismaService } from '../../../infrastructure/database/prisma.module';
import {
  AuditLogsModule,
  AuditLogsService,
} from '../../governance/audit-logs/audit-logs.module';

export class ListAcademicYearsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['UPCOMING', 'ACTIVE', 'CLOSED', 'ARCHIVED'] })
  @IsOptional()
  @IsEnum(['UPCOMING', 'ACTIVE', 'CLOSED', 'ARCHIVED'])
  status?: 'UPCOMING' | 'ACTIVE' | 'CLOSED' | 'ARCHIVED';
}

export class CreateAcademicYearDto {
  @ApiProperty({ example: '2026-27' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(4)
  @MaxLength(50)
  name!: string;

  @ApiProperty({ example: '2026-07-01' })
  @IsDateString()
  startDate!: string;

  @ApiProperty({ example: '2027-06-30' })
  @IsDateString()
  endDate!: string;
}

export class UpdateAcademicYearDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(4)
  @MaxLength(50)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endDate?: string;
}

export class CloseAcademicYearDto {
  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  archive?: boolean;
}

const YEAR_SORT_FIELDS = ['startDate', 'name', 'createdAt'] as const;

@Injectable()
export class AcademicYearsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
  ) {}

  async list(institutionId: string, query: ListAcademicYearsQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const sortBy = resolveSortField(
      query.sortBy,
      YEAR_SORT_FIELDS,
      'startDate',
    );
    const where: Prisma.AcademicYearWhereInput = {
      institutionId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.search
        ? { name: { contains: query.search, mode: 'insensitive' } }
        : {}),
    };

    const [items, totalItems] = await Promise.all([
      this.prisma.academicYear.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { [sortBy]: query.sortOrder },
        include: {
          academicTerms: { orderBy: { termNumber: 'asc' } },
        },
      }),
      this.prisma.academicYear.count({ where }),
    ]);

    return {
      items,
      pagination: buildPaginationMeta(query.page, query.limit, totalItems),
    };
  }

  async getCurrent(institutionId: string) {
    const current = await this.prisma.academicYear.findFirst({
      where: { institutionId, isCurrent: true },
      include: { academicTerms: { orderBy: { termNumber: 'asc' } } },
    });
    if (!current) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'No current active academic year configured',
      );
    }
    return current;
  }

  async create(actor: AuthenticatedActor, dto: CreateAcademicYearDto) {
    const institutionId = actor.activeInstitutionId!;
    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);
    if (endDate <= startDate) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'endDate must be strictly after startDate',
      );
    }

    return this.prisma.runInTransaction(
      async (tx) => {
        const dup = await tx.academicYear.findFirst({
          where: {
            institutionId,
            name: { equals: dto.name, mode: 'insensitive' },
          },
        });
        if (dup) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.DUPLICATE_IDENTIFIER,
            `Academic year "${dto.name}" already exists`,
          );
        }

        const created = await tx.academicYear.create({
          data: {
            id: generateUuidV7(),
            institutionId,
            name: dto.name,
            startDate,
            endDate,
            status: 'UPCOMING',
            isCurrent: false,
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'ACADEMIC_YEAR_CREATED',
            entityType: 'AcademicYear',
            entityId: created.id,
            newValues: {
              name: created.name,
              startDate: dto.startDate,
              endDate: dto.endDate,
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
    dto: UpdateAcademicYearDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.academicYear.findFirst({
          where: { id, institutionId },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Academic year not found',
          );
        }
        if (existing.status === 'ARCHIVED') {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.CONFLICT_STATE,
            'Archived academic years cannot be modified',
          );
        }

        const nextStart = dto.startDate
          ? new Date(dto.startDate)
          : existing.startDate;
        const nextEnd = dto.endDate ? new Date(dto.endDate) : existing.endDate;
        if (nextEnd <= nextStart) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'endDate must be strictly after startDate',
          );
        }

        const outOfBoundsTerm = await tx.academicTerm.findFirst({
          where: {
            institutionId,
            academicYearId: id,
            OR: [
              { startDate: { lt: nextStart } },
              { endDate: { gt: nextEnd } },
            ],
          },
        });
        if (outOfBoundsTerm) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            `Date window excludes existing academic term "${outOfBoundsTerm.name}"`,
          );
        }

        const updated = await tx.academicYear.update({
          where: { id },
          data: {
            ...(dto.name !== undefined ? { name: dto.name } : {}),
            ...(dto.startDate !== undefined ? { startDate: nextStart } : {}),
            ...(dto.endDate !== undefined ? { endDate: nextEnd } : {}),
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'ACADEMIC_YEAR_UPDATED',
            entityType: 'AcademicYear',
            entityId: id,
            oldValues: {
              name: existing.name,
              startDate: existing.startDate.toISOString(),
              endDate: existing.endDate.toISOString(),
            },
            newValues: {
              name: updated.name,
              startDate: updated.startDate.toISOString(),
              endDate: updated.endDate.toISOString(),
            },
          },
          tx,
        );

        return updated;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async activate(actor: AuthenticatedActor, id: string) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const target = await tx.academicYear.findFirst({
          where: { id, institutionId },
        });
        if (!target) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Academic year not found',
          );
        }
        if (target.status === 'ARCHIVED') {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'Archived academic years cannot be reactivated',
          );
        }

        await tx.academicYear.updateMany({
          where: { institutionId, isCurrent: true, id: { not: id } },
          data: { isCurrent: false },
        });

        const activated = await tx.academicYear.update({
          where: { id },
          data: { status: 'ACTIVE', isCurrent: true },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'ACADEMIC_YEAR_ACTIVATED',
            entityType: 'AcademicYear',
            entityId: id,
            oldValues: { status: target.status, isCurrent: target.isCurrent },
            newValues: { status: 'ACTIVE', isCurrent: true },
          },
          tx,
        );

        return activated;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async close(
    actor: AuthenticatedActor,
    id: string,
    dto: CloseAcademicYearDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const target = await tx.academicYear.findFirst({
          where: { id, institutionId },
        });
        if (!target) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Academic year not found',
          );
        }

        const openTermCount = await tx.academicTerm.count({
          where: {
            institutionId,
            academicYearId: id,
            status: { in: ['UPCOMING', 'ACTIVE'] },
          },
        });
        if (openTermCount > 0) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.CONFLICT_STATE,
            'Close all active and upcoming terms before closing this academic year',
          );
        }

        const nextStatus = dto.archive ? 'ARCHIVED' : 'CLOSED';
        const updated = await tx.academicYear.update({
          where: { id },
          data: {
            isCurrent: false,
            status: nextStatus,
            ...(dto.archive ? { archivedAt: new Date() } : {}),
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'ACADEMIC_YEAR_CLOSED',
            entityType: 'AcademicYear',
            entityId: id,
            oldValues: { status: target.status, isCurrent: target.isCurrent },
            newValues: { status: nextStatus, isCurrent: false },
          },
          tx,
        );

        return updated;
      },
      { institutionId, userId: actor.userId },
    );
  }
}

@ApiTags('Academic Years')
@ApiBearerAuth()
@Controller('academic-years')
export class AcademicYearsController {
  constructor(
    @Inject(AcademicYearsService)
    private readonly service: AcademicYearsService,
  ) {}

  @Get()
  @RequirePermissions(PERMISSIONS.ACADEMIC_YEAR_READ)
  @ApiOperation({ summary: 'List institution academic years' })
  list(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListAcademicYearsQueryDto,
  ) {
    return this.service.list(actor.activeInstitutionId!, query);
  }

  @Get('current')
  @RequirePermissions(PERMISSIONS.ACADEMIC_YEAR_READ)
  @ApiOperation({ summary: 'Get current active academic year' })
  getCurrent(@CurrentUser() actor: AuthenticatedActor) {
    return this.service.getCurrent(actor.activeInstitutionId!);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.ACADEMIC_YEAR_MANAGE)
  @ApiOperation({ summary: 'Create academic year (Principal)' })
  create(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateAcademicYearDto,
  ) {
    return this.service.create(actor, dto);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.ACADEMIC_YEAR_MANAGE)
  @ApiOperation({ summary: 'Update academic year details (Principal)' })
  update(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAcademicYearDto,
  ) {
    return this.service.update(actor, id, dto);
  }

  @Post(':id/activate')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.ACADEMIC_YEAR_MANAGE)
  @ApiOperation({ summary: 'Set academic year as current ACTIVE (Principal)' })
  activate(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.activate(actor, id);
  }

  @Post(':id/close')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.ACADEMIC_YEAR_MANAGE)
  @ApiOperation({ summary: 'Close or archive academic year after terms close (Principal)' })
  close(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseAcademicYearDto,
  ) {
    return this.service.close(actor, id, dto);
  }
}

@Module({
  imports: [AuditLogsModule],
  controllers: [AcademicYearsController],
  providers: [AcademicYearsService],
  exports: [AcademicYearsService],
})
export class AcademicYearsModule {}
