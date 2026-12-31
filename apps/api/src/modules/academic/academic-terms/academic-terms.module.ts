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
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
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

export class ListAcademicTermsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional({ enum: ['UPCOMING', 'ACTIVE', 'CLOSED', 'ARCHIVED'] })
  @IsOptional()
  @IsEnum(['UPCOMING', 'ACTIVE', 'CLOSED', 'ARCHIVED'])
  status?: 'UPCOMING' | 'ACTIVE' | 'CLOSED' | 'ARCHIVED';

  @ApiPropertyOptional({ enum: ['ODD', 'EVEN', 'SUMMER', 'FULL_YEAR'] })
  @IsOptional()
  @IsEnum(['ODD', 'EVEN', 'SUMMER', 'FULL_YEAR'])
  termType?: 'ODD' | 'EVEN' | 'SUMMER' | 'FULL_YEAR';
}

export class CreateAcademicTermDto {
  @ApiProperty()
  @IsUUID()
  academicYearId!: string;

  @ApiProperty({ example: 'Odd Term 2026' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiProperty({ enum: ['ODD', 'EVEN', 'SUMMER', 'FULL_YEAR'] })
  @IsEnum(['ODD', 'EVEN', 'SUMMER', 'FULL_YEAR'])
  termType!: 'ODD' | 'EVEN' | 'SUMMER' | 'FULL_YEAR';

  @ApiProperty({ minimum: 1, maximum: 4 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(4)
  termNumber!: number;

  @ApiProperty({ example: '2026-07-01' })
  @IsDateString()
  startDate!: string;

  @ApiProperty({ example: '2026-12-15' })
  @IsDateString()
  endDate!: string;
}

export class UpdateAcademicTermDto {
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
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endDate?: string;
}

export class CloseAcademicTermDto {
  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  forceCloseOpenSessions?: boolean;
}

const TERM_SORT_FIELDS = ['termNumber', 'startDate', 'name', 'createdAt'] as const;

@Injectable()
export class AcademicTermsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
  ) {}

  async list(institutionId: string, query: ListAcademicTermsQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const sortBy = resolveSortField(
      query.sortBy,
      TERM_SORT_FIELDS,
      'startDate',
    );
    const where: Prisma.AcademicTermWhereInput = {
      institutionId,
      ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.termType ? { termType: query.termType } : {}),
      ...(query.search
        ? { name: { contains: query.search, mode: 'insensitive' } }
        : {}),
    };

    const [items, totalItems] = await Promise.all([
      this.prisma.academicTerm.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { [sortBy]: query.sortOrder },
        include: {
          academicYear: { select: { id: true, name: true, status: true } },
        },
      }),
      this.prisma.academicTerm.count({ where }),
    ]);

    return {
      items,
      pagination: buildPaginationMeta(query.page, query.limit, totalItems),
    };
  }

  async getCurrent(institutionId: string) {
    const current = await this.prisma.academicTerm.findFirst({
      where: { institutionId, isCurrent: true },
      include: {
        academicYear: { select: { id: true, name: true, status: true } },
      },
    });
    if (!current) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'No current active academic term configured',
      );
    }
    return current;
  }

  async create(actor: AuthenticatedActor, dto: CreateAcademicTermDto) {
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
        const year = await tx.academicYear.findFirst({
          where: { id: dto.academicYearId, institutionId },
        });
        if (!year) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Academic year not found',
          );
        }
        if (year.status === 'CLOSED' || year.status === 'ARCHIVED') {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.CONFLICT_STATE,
            'Cannot create a term inside a closed or archived academic year',
          );
        }
        if (startDate < year.startDate || endDate > year.endDate) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'Term dates must fall within parent academic year bounds',
          );
        }

        const dup = await tx.academicTerm.findFirst({
          where: {
            institutionId,
            academicYearId: dto.academicYearId,
            termNumber: dto.termNumber,
          },
        });
        if (dup) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.DUPLICATE_IDENTIFIER,
            `Term number ${dto.termNumber} already exists for this academic year`,
          );
        }

        const created = await tx.academicTerm.create({
          data: {
            id: generateUuidV7(),
            institutionId,
            academicYearId: dto.academicYearId,
            name: dto.name,
            termType: dto.termType,
            termNumber: dto.termNumber,
            startDate,
            endDate,
            status: 'UPCOMING',
            isCurrent: false,
          },
          include: {
            academicYear: { select: { id: true, name: true, status: true } },
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'ACADEMIC_TERM_CREATED',
            entityType: 'AcademicTerm',
            entityId: created.id,
            newValues: {
              academicYearId: dto.academicYearId,
              name: created.name,
              termType: created.termType,
              termNumber: created.termNumber,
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
    dto: UpdateAcademicTermDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.academicTerm.findFirst({
          where: { id, institutionId },
          include: { academicYear: true },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Academic term not found',
          );
        }
        if (existing.status === 'CLOSED' || existing.status === 'ARCHIVED') {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.CONFLICT_STATE,
            'Closed or archived academic terms cannot be edited',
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
        if (
          nextStart < existing.academicYear.startDate ||
          nextEnd > existing.academicYear.endDate
        ) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'Term dates must fall within parent academic year bounds',
          );
        }

        const updated = await tx.academicTerm.update({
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
            action: 'ACADEMIC_TERM_UPDATED',
            entityType: 'AcademicTerm',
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
        const target = await tx.academicTerm.findFirst({
          where: { id, institutionId },
          include: { academicYear: true },
        });
        if (!target) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Academic term not found',
          );
        }
        if (target.academicYear.status !== 'ACTIVE') {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'Parent academic year must be ACTIVE before activating its term',
          );
        }
        if (target.status === 'ARCHIVED') {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.CONFLICT_STATE,
            'Archived terms cannot be reactivated',
          );
        }

        await tx.academicTerm.updateMany({
          where: { institutionId, isCurrent: true, id: { not: id } },
          data: { isCurrent: false },
        });

        const activated = await tx.academicTerm.update({
          where: { id },
          data: { status: 'ACTIVE', isCurrent: true },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'ACADEMIC_TERM_ACTIVATED',
            entityType: 'AcademicTerm',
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
    dto: CloseAcademicTermDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const target = await tx.academicTerm.findFirst({
          where: { id, institutionId },
        });
        if (!target) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Academic term not found',
          );
        }

        const [openLectures, pendingBatches] = await Promise.all([
          tx.lectureSession.count({
            where: {
              institutionId,
              status: 'ACTIVE',
              subjectOffering: { academicTermId: id },
            },
          }),
          tx.resultBatch.count({
            where: {
              institutionId,
              academicTermId: id,
              status: { in: ['SUBMITTED', 'PENDING_SECONDARY_REVIEW'] },
            },
          }),
        ]);

        if (
          (openLectures > 0 && !dto.forceCloseOpenSessions) ||
          pendingBatches > 0
        ) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.CONFLICT_STATE,
            `Cannot close term with ${openLectures} active lecture(s) or ${pendingBatches} pending result batch(es)`,
          );
        }

        if (openLectures > 0 && dto.forceCloseOpenSessions) {
          await tx.lectureSession.updateMany({
            where: {
              institutionId,
              status: 'ACTIVE',
              subjectOffering: { academicTermId: id },
            },
            data: { status: 'LOCKED', lockedAt: new Date() },
          });
        }

        const closed = await tx.academicTerm.update({
          where: { id },
          data: { status: 'CLOSED', isCurrent: false },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'ACADEMIC_TERM_CLOSED',
            entityType: 'AcademicTerm',
            entityId: id,
            oldValues: { status: target.status, isCurrent: target.isCurrent },
            newValues: {
              status: 'CLOSED',
              isCurrent: false,
              forceCloseOpenSessions: Boolean(dto.forceCloseOpenSessions),
            },
          },
          tx,
        );

        return closed;
      },
      { institutionId, userId: actor.userId },
    );
  }
}

@ApiTags('Academic Terms')
@ApiBearerAuth()
@Controller('academic-terms')
export class AcademicTermsController {
  constructor(
    @Inject(AcademicTermsService)
    private readonly service: AcademicTermsService,
  ) {}

  @Get()
  @RequirePermissions(PERMISSIONS.ACADEMIC_TERM_READ)
  @ApiOperation({ summary: 'List institution academic terms' })
  list(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListAcademicTermsQueryDto,
  ) {
    return this.service.list(actor.activeInstitutionId!, query);
  }

  @Get('current')
  @RequirePermissions(PERMISSIONS.ACADEMIC_TERM_READ)
  @ApiOperation({ summary: 'Get current active academic term' })
  getCurrent(@CurrentUser() actor: AuthenticatedActor) {
    return this.service.getCurrent(actor.activeInstitutionId!);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.ACADEMIC_TERM_MANAGE)
  @ApiOperation({ summary: 'Create academic term inside academic year (Principal)' })
  create(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateAcademicTermDto,
  ) {
    return this.service.create(actor, dto);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.ACADEMIC_TERM_MANAGE)
  @ApiOperation({ summary: 'Update academic term metadata or dates (Principal)' })
  update(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAcademicTermDto,
  ) {
    return this.service.update(actor, id, dto);
  }

  @Post(':id/activate')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.ACADEMIC_TERM_MANAGE)
  @ApiOperation({ summary: 'Set academic term as current ACTIVE (Principal)' })
  activate(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.activate(actor, id);
  }

  @Post(':id/close')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.ACADEMIC_TERM_MANAGE)
  @ApiOperation({ summary: 'Close academic term cleanly after validations (Principal)' })
  close(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseAcademicTermDto,
  ) {
    return this.service.close(actor, id, dto);
  }
}

@Module({
  imports: [AuditLogsModule],
  controllers: [AcademicTermsController],
  providers: [AcademicTermsService],
  exports: [AcademicTermsService],
})
export class AcademicTermsModule {}
