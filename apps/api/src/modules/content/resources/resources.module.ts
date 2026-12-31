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
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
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
import { assertOfferingStaffScope } from '../../../common/utils/scope.util';
import { generateUuidV7 } from '../../../common/utils/uuid.util';
import { PrismaService } from '../../../infrastructure/database/prisma.module';
import { SubjectsModule, SubjectsService } from '../../academic/subjects/subjects.module';
import {
  AuditLogsModule,
  AuditLogsService,
} from '../../governance/audit-logs/audit-logs.module';
import {
  FilesModule,
  FilesService,
  serializeFileAsset,
} from '../files/files.module';

function boolTransform({
  obj,
  key,
}: {
  obj: Record<string, unknown>;
  key: string;
}) {
  const raw = obj[key];
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (raw === true || raw === 'true' || raw === '1') return true;
  if (raw === false || raw === 'false' || raw === '0') return false;
  return raw;
}

export class ListResourcesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  subjectOfferingId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  subjectId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  academicClassId?: string;

  @ApiPropertyOptional({
    enum: [
      'LECTURE_NOTES',
      'SYLLABUS',
      'LAB_MANUAL',
      'SLIDES',
      'REFERENCE_LINK',
      'OTHER',
    ],
  })
  @IsOptional()
  @IsEnum([
    'LECTURE_NOTES',
    'SYLLABUS',
    'LAB_MANUAL',
    'SLIDES',
    'REFERENCE_LINK',
    'OTHER',
  ])
  resourceType?:
    | 'LECTURE_NOTES'
    | 'SYLLABUS'
    | 'LAB_MANUAL'
    | 'SLIDES'
    | 'REFERENCE_LINK'
    | 'OTHER';

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(boolTransform)
  @IsBoolean()
  isPublished?: boolean;
}

export class CreateCourseResourceDto {
  @ApiProperty()
  @IsUUID()
  subjectOfferingId!: string;

  @ApiProperty({ example: 'Unit 1: Asymptotic Complexity Slides' })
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

  @ApiProperty({
    enum: [
      'LECTURE_NOTES',
      'SYLLABUS',
      'LAB_MANUAL',
      'SLIDES',
      'REFERENCE_LINK',
      'OTHER',
    ],
  })
  @IsEnum([
    'LECTURE_NOTES',
    'SYLLABUS',
    'LAB_MANUAL',
    'SLIDES',
    'REFERENCE_LINK',
    'OTHER',
  ])
  resourceType!:
    | 'LECTURE_NOTES'
    | 'SYLLABUS'
    | 'LAB_MANUAL'
    | 'SLIDES'
    | 'REFERENCE_LINK'
    | 'OTHER';

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ require_protocol: true })
  @MaxLength(1000)
  externalUrl?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUUID('all', { each: true })
  attachmentFileIds?: string[];
}

export class UpdateCourseResourceDto {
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

  @ApiPropertyOptional({
    enum: [
      'LECTURE_NOTES',
      'SYLLABUS',
      'LAB_MANUAL',
      'SLIDES',
      'REFERENCE_LINK',
      'OTHER',
    ],
  })
  @IsOptional()
  @IsEnum([
    'LECTURE_NOTES',
    'SYLLABUS',
    'LAB_MANUAL',
    'SLIDES',
    'REFERENCE_LINK',
    'OTHER',
  ])
  resourceType?:
    | 'LECTURE_NOTES'
    | 'SYLLABUS'
    | 'LAB_MANUAL'
    | 'SLIDES'
    | 'REFERENCE_LINK'
    | 'OTHER';

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ require_protocol: true })
  @MaxLength(1000)
  externalUrl?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUUID('all', { each: true })
  attachmentFileIds?: string[];
}

const RESOURCE_SORT_FIELDS = [
  'createdAt',
  'publishedAt',
  'title',
  'resourceType',
] as const;

const RESOURCE_INCLUDE = {
  subjectOffering: {
    include: {
      subject: {
        select: {
          id: true,
          code: true,
          name: true,
          departmentId: true,
          department: { select: { id: true, code: true, name: true } },
        },
      },
      academicClass: { select: { id: true, code: true, name: true } },
      division: { select: { id: true, name: true } },
    },
  },
  uploadedByStaff: {
    select: {
      id: true,
      employeeCode: true,
      membership: {
        select: { user: { select: { firstName: true, lastName: true } } },
      },
    },
  },
  attachments: { where: { deletedAt: null } },
} as const;

@Injectable()
export class ResourcesService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
    @Inject(SubjectsService) private readonly subjectsService: SubjectsService,
    @Inject(FilesService) private readonly filesService: FilesService,
  ) {}

  private shapeResource<
    T extends { attachments: Array<Parameters<typeof serializeFileAsset>[0]> },
  >(row: T) {
    return {
      ...row,
      attachments: row.attachments.map(serializeFileAsset),
    };
  }

  async list(actor: AuthenticatedActor, query: ListResourcesQueryDto) {
    const institutionId = actor.activeInstitutionId!;
    const skip = (query.page - 1) * query.limit;
    const sortBy = resolveSortField(
      query.sortBy,
      RESOURCE_SORT_FIELDS,
      'createdAt',
    );
    const visibilityWhere =
      await this.subjectsService.buildOfferingVisibilityWhere(actor);

    const isStaff =
      actor.roles.includes('PRINCIPAL') ||
      actor.roles.includes('HOD') ||
      actor.roles.includes('TEACHER');

    const offeringFilters: Prisma.SubjectOfferingWhereInput = {
      ...(query.subjectId ? { subjectId: query.subjectId } : {}),
      ...(query.academicClassId
        ? { academicClassId: query.academicClassId }
        : {}),
      ...(query.departmentId
        ? {
            OR: [
              { subject: { departmentId: query.departmentId } },
              { academicClass: { departmentId: query.departmentId } },
            ],
          }
        : {}),
    };

    const where: Prisma.CourseResourceWhereInput = {
      institutionId,
      deletedAt: null,
      ...(!isStaff ? { isPublished: true, archivedAt: null } : {}),
      ...(isStaff && query.isPublished !== undefined
        ? { isPublished: query.isPublished }
        : {}),
      ...(query.subjectOfferingId
        ? { subjectOfferingId: query.subjectOfferingId }
        : {}),
      ...(query.resourceType ? { resourceType: query.resourceType } : {}),
      subjectOffering: {
        AND: [visibilityWhere, offeringFilters],
      },
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' } },
              { description: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, totalItems] = await Promise.all([
      this.prisma.courseResource.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { [sortBy]: query.sortOrder },
        include: RESOURCE_INCLUDE,
      }),
      this.prisma.courseResource.count({ where }),
    ]);

    return {
      items: items.map((r) => this.shapeResource(r)),
      pagination: buildPaginationMeta(query.page, query.limit, totalItems),
    };
  }

  async getById(actor: AuthenticatedActor, id: string) {
    const institutionId = actor.activeInstitutionId!;
    const exists = await this.prisma.courseResource.findFirst({
      where: { id, institutionId, deletedAt: null },
      select: { id: true },
    });
    if (!exists) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Course resource not found',
      );
    }

    const visibilityWhere =
      await this.subjectsService.buildOfferingVisibilityWhere(actor);
    const resource = await this.prisma.courseResource.findFirst({
      where: {
        id,
        institutionId,
        deletedAt: null,
        subjectOffering: visibilityWhere,
      },
      include: RESOURCE_INCLUDE,
    });
    if (!resource) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Course resource is outside your visibility scope',
      );
    }

    const isStaff =
      actor.roles.includes('PRINCIPAL') ||
      actor.roles.includes('HOD') ||
      actor.roles.includes('TEACHER');
    if (!isStaff && (!resource.isPublished || resource.archivedAt !== null)) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Unpublished or archived resources are restricted to teaching staff',
      );
    }

    return this.shapeResource(resource);
  }

  async create(actor: AuthenticatedActor, dto: CreateCourseResourceDto) {
    const institutionId = actor.activeInstitutionId!;
    if (!actor.staffProfileId) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'Active staff profile required to upload course resources',
      );
    }
    if (dto.resourceType === 'REFERENCE_LINK' && !dto.externalUrl) {
      throw new DomainException(
        HttpStatus.BAD_REQUEST,
        ErrorCodes.VALIDATION_ERROR,
        'externalUrl is required when resourceType is REFERENCE_LINK',
      );
    }

    return this.prisma.runInTransaction(
      async (tx) => {
        await assertOfferingStaffScope(tx, actor, dto.subjectOfferingId);

        const isPublished = dto.isPublished ?? true;
        const resourceId = generateUuidV7();
        await tx.courseResource.create({
          data: {
            id: resourceId,
            institutionId,
            subjectOfferingId: dto.subjectOfferingId,
            uploadedByStaffId: actor.staffProfileId!,
            title: dto.title,
            description: dto.description?.trim() ?? null,
            resourceType: dto.resourceType,
            externalUrl: dto.externalUrl?.trim() ?? null,
            isPublished,
            publishedAt: isPublished ? new Date() : null,
          },
        });

        if (dto.attachmentFileIds?.length) {
          await this.filesService.attachCleanFilesToEntity(tx, {
            institutionId,
            actorUserId: actor.userId,
            isPrincipal: actor.roles.includes('PRINCIPAL'),
            fileAssetIds: dto.attachmentFileIds,
            targetField: 'courseResourceId',
            targetId: resourceId,
          });
        }

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'TEACHER',
            action: 'COURSE_RESOURCE_CREATED',
            entityType: 'CourseResource',
            entityId: resourceId,
            newValues: {
              subjectOfferingId: dto.subjectOfferingId,
              title: dto.title,
              resourceType: dto.resourceType,
              isPublished,
            },
          },
          tx,
        );

        const loaded = await tx.courseResource.findUniqueOrThrow({
          where: { id: resourceId },
          include: RESOURCE_INCLUDE,
        });
        return this.shapeResource(loaded);
      },
      { institutionId, userId: actor.userId },
    );
  }

  async update(
    actor: AuthenticatedActor,
    id: string,
    dto: UpdateCourseResourceDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.courseResource.findFirst({
          where: { id, institutionId, deletedAt: null },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Course resource not found',
          );
        }
        await assertOfferingStaffScope(tx, actor, existing.subjectOfferingId);

        const publishedAt =
          dto.isPublished === true && !existing.publishedAt
            ? new Date()
            : existing.publishedAt;

        await tx.courseResource.update({
          where: { id },
          data: {
            ...(dto.title !== undefined ? { title: dto.title } : {}),
            ...(dto.description !== undefined
              ? { description: dto.description?.trim() ?? null }
              : {}),
            ...(dto.resourceType !== undefined
              ? { resourceType: dto.resourceType }
              : {}),
            ...(dto.externalUrl !== undefined
              ? { externalUrl: dto.externalUrl?.trim() ?? null }
              : {}),
            ...(dto.isPublished !== undefined
              ? { isPublished: dto.isPublished, publishedAt }
              : {}),
          },
        });

        if (dto.attachmentFileIds?.length) {
          await this.filesService.attachCleanFilesToEntity(tx, {
            institutionId,
            actorUserId: actor.userId,
            isPrincipal: actor.roles.includes('PRINCIPAL'),
            fileAssetIds: dto.attachmentFileIds,
            targetField: 'courseResourceId',
            targetId: id,
          });
        }

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'TEACHER',
            action: 'COURSE_RESOURCE_UPDATED',
            entityType: 'CourseResource',
            entityId: id,
            newValues: { title: dto.title ?? existing.title },
          },
          tx,
        );

        const loaded = await tx.courseResource.findUniqueOrThrow({
          where: { id },
          include: RESOURCE_INCLUDE,
        });
        return this.shapeResource(loaded);
      },
      { institutionId, userId: actor.userId },
    );
  }

  async archive(actor: AuthenticatedActor, id: string) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.courseResource.findFirst({
          where: { id, institutionId, deletedAt: null },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Course resource not found',
          );
        }
        await assertOfferingStaffScope(tx, actor, existing.subjectOfferingId);

        const archivedAt = new Date();
        await tx.courseResource.update({
          where: { id },
          data: { archivedAt, isPublished: false },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'TEACHER',
            action: 'COURSE_RESOURCE_ARCHIVED',
            entityType: 'CourseResource',
            entityId: id,
          },
          tx,
        );

        return { archivedAt };
      },
      { institutionId, userId: actor.userId },
    );
  }

  async softDelete(actor: AuthenticatedActor, id: string) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.courseResource.findFirst({
          where: { id, institutionId, deletedAt: null },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Course resource not found',
          );
        }
        await assertOfferingStaffScope(tx, actor, existing.subjectOfferingId);

        const deletedAt = new Date();
        await tx.courseResource.update({
          where: { id },
          data: { deletedAt, isPublished: false },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'TEACHER',
            action: 'COURSE_RESOURCE_DELETED',
            entityType: 'CourseResource',
            entityId: id,
          },
          tx,
        );

        return { deletedAt };
      },
      { institutionId, userId: actor.userId },
    );
  }
}

@ApiTags('Course Resources')
@ApiBearerAuth()
@Controller('resources')
export class ResourcesController {
  constructor(
    @Inject(ResourcesService) private readonly service: ResourcesService,
  ) {}

  @Get()
  @RequirePermissions(PERMISSIONS.RESOURCE_READ)
  @ApiOperation({
    summary:
      'List course resources (scoped by role & filterable by department, class, subject, or offering)',
  })
  list(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListResourcesQueryDto,
  ) {
    return this.service.list(actor, query);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.RESOURCE_READ)
  @ApiOperation({ summary: 'Get course resource detail and attached files' })
  getById(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.getById(actor, id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.RESOURCE_MANAGE)
  @ApiOperation({ summary: 'Create course resource w/ clean attached FileAssets' })
  create(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateCourseResourceDto,
  ) {
    return this.service.create(actor, dto);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.RESOURCE_MANAGE)
  @ApiOperation({ summary: 'Update course resource metadata or publish flag' })
  update(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateCourseResourceDto,
  ) {
    return this.service.update(actor, id, dto);
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.RESOURCE_MANAGE)
  @ApiOperation({ summary: 'Archive course resource' })
  archive(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.archive(actor, id);
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.RESOURCE_MANAGE)
  @ApiOperation({ summary: 'Soft-delete course resource' })
  softDelete(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.softDelete(actor, id);
  }
}

@Module({
  imports: [AuditLogsModule, SubjectsModule, FilesModule],
  controllers: [ResourcesController],
  providers: [ResourcesService],
  exports: [ResourcesService],
})
export class ResourcesModule {}
