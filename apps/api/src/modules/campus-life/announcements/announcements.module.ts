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
  type InstitutionRoleName,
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
} from '../../../common/dto/pagination-query.dto';
import { DomainException } from '../../../common/exceptions/domain.exception';
import {
  assertDepartmentScope,
  assertOfferingStaffScope,
} from '../../../common/utils/scope.util';
import { generateUuidV7 } from '../../../common/utils/uuid.util';
import { PrismaService } from '../../../infrastructure/database/prisma.module';
import { OutboxModule, OutboxWriterService } from '../../../infrastructure/outbox/outbox.module';
import {
  FilesModule,
  FilesService,
  serializeFileAsset,
} from '../../content/files/files.module';
import {
  AuditLogsModule,
  AuditLogsService,
} from '../../governance/audit-logs/audit-logs.module';

export class AnnouncementTargetDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  departmentId?: string;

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
  subjectOfferingId?: string;

  @ApiPropertyOptional({
    enum: ['STUDENT', 'PARENT', 'TEACHER', 'HOD', 'PRINCIPAL'],
  })
  @IsOptional()
  @IsEnum(['STUDENT', 'PARENT', 'TEACHER', 'HOD', 'PRINCIPAL'])
  targetRole?: InstitutionRoleName;
}

export class CreateAnnouncementDto {
  @ApiProperty({ example: 'Mid-Semester Examination Schedule Released' })
  @IsString()
  @MinLength(3)
  @MaxLength(250)
  title!: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  summary?: string;

  @ApiProperty()
  @IsString()
  @MinLength(5)
  @MaxLength(20000)
  body!: string;

  @ApiProperty({
    enum: [
      'GENERAL',
      'ACADEMIC',
      'EXAMINATION',
      'EVENT',
      'URGENT',
      'PLACEMENT',
    ],
  })
  @IsEnum([
    'GENERAL',
    'ACADEMIC',
    'EXAMINATION',
    'EVENT',
    'URGENT',
    'PLACEMENT',
  ])
  category!:
    | 'GENERAL'
    | 'ACADEMIC'
    | 'EXAMINATION'
    | 'EVENT'
    | 'URGENT'
    | 'PLACEMENT';

  @ApiPropertyOptional({
    enum: ['LOW', 'NORMAL', 'HIGH', 'URGENT'],
    default: 'NORMAL',
  })
  @IsOptional()
  @IsEnum(['LOW', 'NORMAL', 'HIGH', 'URGENT'])
  priority?: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';

  @ApiProperty({
    enum: [
      'INSTITUTION',
      'DEPARTMENT',
      'ACADEMIC_CLASS',
      'DIVISION',
      'SUBJECT_OFFERING',
      'ROLE_SPECIFIC',
    ],
  })
  @IsEnum([
    'INSTITUTION',
    'DEPARTMENT',
    'ACADEMIC_CLASS',
    'DIVISION',
    'SUBJECT_OFFERING',
    'ROLE_SPECIFIC',
  ])
  audienceScope!:
    | 'INSTITUTION'
    | 'DEPARTMENT'
    | 'ACADEMIC_CLASS'
    | 'DIVISION'
    | 'SUBJECT_OFFERING'
    | 'ROLE_SPECIFIC';

  @ApiPropertyOptional({ type: () => [AnnouncementTargetDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(25)
  @ValidateNested({ each: true })
  @Type(() => AnnouncementTargetDto)
  targets?: AnnouncementTargetDto[];

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isPinned?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  scheduledPublishAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @ApiPropertyOptional({ type: () => [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUUID('all', { each: true })
  attachmentFileIds?: string[];
}

export class UpdateAnnouncementDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(250)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  summary?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(20000)
  body?: string;

  @ApiPropertyOptional({
    enum: [
      'GENERAL',
      'ACADEMIC',
      'EXAMINATION',
      'EVENT',
      'URGENT',
      'PLACEMENT',
    ],
  })
  @IsOptional()
  @IsEnum([
    'GENERAL',
    'ACADEMIC',
    'EXAMINATION',
    'EVENT',
    'URGENT',
    'PLACEMENT',
  ])
  category?:
    | 'GENERAL'
    | 'ACADEMIC'
    | 'EXAMINATION'
    | 'EVENT'
    | 'URGENT'
    | 'PLACEMENT';

  @ApiPropertyOptional({ enum: ['LOW', 'NORMAL', 'HIGH', 'URGENT'] })
  @IsOptional()
  @IsEnum(['LOW', 'NORMAL', 'HIGH', 'URGENT'])
  priority?: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPinned?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  expiresAt?: string | null;

  @ApiPropertyOptional({ type: () => [AnnouncementTargetDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(25)
  @ValidateNested({ each: true })
  @Type(() => AnnouncementTargetDto)
  targets?: AnnouncementTargetDto[];
}

export class ListManageAnnouncementsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: ['DRAFT', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED'],
  })
  @IsOptional()
  @IsEnum(['DRAFT', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED'])
  status?: 'DRAFT' | 'SCHEDULED' | 'PUBLISHED' | 'ARCHIVED';

  @ApiPropertyOptional({
    enum: [
      'GENERAL',
      'ACADEMIC',
      'EXAMINATION',
      'EVENT',
      'URGENT',
      'PLACEMENT',
    ],
  })
  @IsOptional()
  @IsEnum([
    'GENERAL',
    'ACADEMIC',
    'EXAMINATION',
    'EVENT',
    'URGENT',
    'PLACEMENT',
  ])
  category?:
    | 'GENERAL'
    | 'ACADEMIC'
    | 'EXAMINATION'
    | 'EVENT'
    | 'URGENT'
    | 'PLACEMENT';
}

export class AnnouncementFeedQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: [
      'GENERAL',
      'ACADEMIC',
      'EXAMINATION',
      'EVENT',
      'URGENT',
      'PLACEMENT',
    ],
  })
  @IsOptional()
  @IsEnum([
    'GENERAL',
    'ACADEMIC',
    'EXAMINATION',
    'EVENT',
    'URGENT',
    'PLACEMENT',
  ])
  category?:
    | 'GENERAL'
    | 'ACADEMIC'
    | 'EXAMINATION'
    | 'EVENT'
    | 'URGENT'
    | 'PLACEMENT';

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @Transform(({ value }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  pinnedFirst?: boolean;
}

const ANNOUNCEMENT_INCLUDE = {
  createdByUser: {
    select: { id: true, firstName: true, lastName: true, email: true },
  },
  targets: {
    include: {
      department: { select: { id: true, code: true, name: true } },
      academicClass: { select: { id: true, code: true, name: true } },
      division: { select: { id: true, name: true } },
      subjectOffering: {
        select: {
          id: true,
          subject: { select: { id: true, code: true, name: true } },
        },
      },
    },
  },
  attachments: {
    where: { deletedAt: null },
  },
} as const;

function serializeAnnouncement(row: any) {
  return {
    id: row.id,
    institutionId: row.institutionId,
    createdByUserId: row.createdByUserId,
    createdByUser: row.createdByUser ?? null,
    title: row.title,
    summary: row.summary,
    body: row.body,
    category: row.category,
    priority: row.priority,
    audienceScope: row.audienceScope,
    status: row.status,
    isPinned: row.isPinned,
    scheduledPublishAt: row.scheduledPublishAt,
    publishedAt: row.publishedAt,
    expiresAt: row.expiresAt,
    targets: row.targets ?? [],
    attachments: Array.isArray(row.attachments)
      ? row.attachments.map(serializeFileAsset)
      : [],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

interface CallerAudienceContext {
  departmentIds: string[];
  classIds: string[];
  divisionIds: string[];
  offeringIds: string[];
  roles: InstitutionRoleName[];
}

@Injectable()
export class AnnouncementsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
    @Inject(OutboxWriterService) private readonly outbox: OutboxWriterService,
    @Inject(FilesService) private readonly filesService: FilesService,
  ) {}

  private async resolveCallerAudience(
    actor: AuthenticatedActor,
  ): Promise<CallerAudienceContext> {
    const institutionId = actor.activeInstitutionId!;
    const deptSet = new Set<string>(actor.headedDepartmentIds);
    const classSet = new Set<string>();
    const divSet = new Set<string>();
    const offSet = new Set<string>();

    const studentIdsToInspect: string[] = [];
    if (actor.studentProfileId) {
      studentIdsToInspect.push(actor.studentProfileId);
    }

    if (actor.roles.includes('PARENT') && actor.membershipId) {
      const childLinks = await this.prisma.parentStudentLink.findMany({
        where: {
          institutionId,
          parentMembershipId: actor.membershipId,
          verificationStatus: 'VERIFIED',
          studentProfile: { deletedAt: null },
        },
        select: { studentProfileId: true },
      });
      for (const link of childLinks) {
        studentIdsToInspect.push(link.studentProfileId);
      }
    }

    if (studentIdsToInspect.length > 0) {
      const [profiles, enrollments, electives] = await Promise.all([
        this.prisma.studentProfile.findMany({
          where: { institutionId, id: { in: studentIdsToInspect } },
          select: { homeDepartmentId: true },
        }),
        this.prisma.studentEnrollment.findMany({
          where: {
            institutionId,
            studentProfileId: { in: studentIdsToInspect },
            enrollmentStatus: 'ACTIVE',
          },
          select: {
            academicTermId: true,
            divisionId: true,
            divisionBatchId: true,
            division: { select: { classId: true } },
          },
        }),
        this.prisma.subjectEnrollment.findMany({
          where: {
            institutionId,
            studentProfileId: { in: studentIdsToInspect },
            status: 'ACTIVE',
          },
          select: { subjectOfferingId: true },
        }),
      ]);

      for (const p of profiles) deptSet.add(p.homeDepartmentId);
      for (const e of electives) offSet.add(e.subjectOfferingId);

      for (const enr of enrollments) {
        if (enr.divisionId) divSet.add(enr.divisionId);
        if (enr.division?.classId) classSet.add(enr.division.classId);

        const autoOfferings = await this.prisma.subjectOffering.findMany({
          where: {
            institutionId,
            academicTermId: enr.academicTermId,
            isActive: true,
            OR: [
              { offeringScope: 'DIVISION', divisionId: enr.divisionId },
              ...(enr.divisionBatchId
                ? [
                    {
                      offeringScope: 'DIVISION_BATCH' as const,
                      divisionBatchId: enr.divisionBatchId,
                    },
                  ]
                : []),
            ],
          },
          select: { id: true },
        });
        for (const o of autoOfferings) offSet.add(o.id);
      }
    }

    if (actor.staffProfileId) {
      const [staff, teaching] = await Promise.all([
        this.prisma.staffProfile.findFirst({
          where: { id: actor.staffProfileId, institutionId },
          select: { departmentId: true },
        }),
        this.prisma.subjectTeacher.findMany({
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
                divisionId: true,
                academicClassId: true,
                subject: { select: { departmentId: true } },
              },
            },
          },
        }),
      ]);
      if (staff?.departmentId) deptSet.add(staff.departmentId);
      for (const st of teaching) {
        offSet.add(st.subjectOffering.id);
        if (st.subjectOffering.divisionId) divSet.add(st.subjectOffering.divisionId);
        if (st.subjectOffering.academicClassId) {
          classSet.add(st.subjectOffering.academicClassId);
        }
        deptSet.add(st.subjectOffering.subject.departmentId);
      }
    }

    return {
      departmentIds: Array.from(deptSet),
      classIds: Array.from(classSet),
      divisionIds: Array.from(divSet),
      offeringIds: Array.from(offSet),
      roles: actor.roles,
    };
  }

  private async validateTargetsAuthority(
    actor: AuthenticatedActor,
    audienceScope: string,
    targets: AnnouncementTargetDto[],
  ): Promise<void> {
    const institutionId = actor.activeInstitutionId!;
    const isPrincipal = actor.roles.includes('PRINCIPAL');

    if (audienceScope === 'INSTITUTION') {
      if (!isPrincipal) {
        throw new DomainException(
          HttpStatus.FORBIDDEN,
          ErrorCodes.FORBIDDEN_SCOPE,
          'Only Principal can publish institution-wide announcements',
          [
            {
              field: 'audienceScope',
              code: 'TARGET_EXCEEDS_AUTHORITY',
              message: 'TARGET_EXCEEDS_AUTHORITY',
            },
          ],
        );
      }
      return;
    }

    if (targets.length === 0) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        `At least one target entry is required when audienceScope is ${audienceScope}`,
      );
    }

    for (const target of targets) {
      if (audienceScope === 'ROLE_SPECIFIC') {
        if (!target.targetRole) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'targetRole is required for ROLE_SPECIFIC scope',
          );
        }
        if (!isPrincipal) {
          if (!target.departmentId) {
            throw new DomainException(
              HttpStatus.FORBIDDEN,
              ErrorCodes.FORBIDDEN_SCOPE,
              'Non-Principal authors must scope ROLE_SPECIFIC announcements to their department',
              [
                {
                  field: 'targets',
                  code: 'TARGET_EXCEEDS_AUTHORITY',
                  message: 'TARGET_EXCEEDS_AUTHORITY',
                },
              ],
            );
          }
          assertDepartmentScope(actor, [target.departmentId]);
        }
      }

      if (audienceScope === 'DEPARTMENT') {
        if (!target.departmentId) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'departmentId is required for DEPARTMENT scope',
          );
        }
        assertDepartmentScope(
          actor,
          [target.departmentId],
          'Target department exceeds your authority',
        );
      }

      if (audienceScope === 'ACADEMIC_CLASS') {
        if (!target.academicClassId) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'academicClassId is required for ACADEMIC_CLASS scope',
          );
        }
        const cls = await this.prisma.academicClass.findFirst({
          where: { id: target.academicClassId, institutionId, deletedAt: null },
        });
        if (!cls) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Target academic class not found',
          );
        }
        assertDepartmentScope(actor, [cls.departmentId]);
      }

      if (audienceScope === 'DIVISION') {
        if (!target.divisionId) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'divisionId is required for DIVISION scope',
          );
        }
        const div = await this.prisma.division.findFirst({
          where: { id: target.divisionId, institutionId },
          include: { academicClass: { select: { departmentId: true } } },
        });
        if (!div) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Target division not found',
          );
        }
        assertDepartmentScope(actor, [div.academicClass.departmentId]);
      }

      if (audienceScope === 'SUBJECT_OFFERING') {
        if (!target.subjectOfferingId) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'subjectOfferingId is required for SUBJECT_OFFERING scope',
          );
        }
        await assertOfferingStaffScope(
          this.prisma,
          actor,
          target.subjectOfferingId,
        );
      }
    }
  }

  async listManage(
    actor: AuthenticatedActor,
    query: ListManageAnnouncementsQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const isPrincipal = actor.roles.includes('PRINCIPAL');
    const isHod = actor.roles.includes('HOD');

    const where: Prisma.AnnouncementWhereInput = {
      institutionId,
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' } },
              { summary: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(!isPrincipal
        ? isHod
          ? {
              OR: [
                { createdByUserId: actor.userId },
                {
                  targets: {
                    some: { departmentId: { in: actor.headedDepartmentIds } },
                  },
                },
              ],
            }
          : { createdByUserId: actor.userId }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.announcement.findMany({
        where,
        include: ANNOUNCEMENT_INCLUDE,
        orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.announcement.count({ where }),
    ]);

    return {
      items: items.map(serializeAnnouncement),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getFeed(actor: AuthenticatedActor, query: AnnouncementFeedQueryDto) {
    const institutionId = actor.activeInstitutionId!;
    const now = new Date();
    const isPrincipal = actor.roles.includes('PRINCIPAL');
    const ctx = await this.resolveCallerAudience(actor);

    const targetClauses: Prisma.AnnouncementTargetWhereInput[] = [];
    if (ctx.departmentIds.length > 0) {
      targetClauses.push({ departmentId: { in: ctx.departmentIds } });
    }
    if (ctx.classIds.length > 0) {
      targetClauses.push({ academicClassId: { in: ctx.classIds } });
    }
    if (ctx.divisionIds.length > 0) {
      targetClauses.push({ divisionId: { in: ctx.divisionIds } });
    }
    if (ctx.offeringIds.length > 0) {
      targetClauses.push({ subjectOfferingId: { in: ctx.offeringIds } });
    }
    if (ctx.roles.length > 0) {
      targetClauses.push({
        targetRole: { in: ctx.roles },
        OR: [
          { departmentId: null },
          ...(ctx.departmentIds.length > 0
            ? [{ departmentId: { in: ctx.departmentIds } }]
            : []),
        ],
      });
    }

    const where: Prisma.AnnouncementWhereInput = {
      institutionId,
      deletedAt: null,
      status: 'PUBLISHED',
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      ...(query.category ? { category: query.category } : {}),
      ...(!isPrincipal
        ? {
            AND: [
              {
                OR: [
                  { audienceScope: 'INSTITUTION' },
                  ...(targetClauses.length > 0
                    ? [{ targets: { some: { OR: targetClauses } } }]
                    : []),
                ],
              },
            ],
          }
        : {}),
    };

    const pinnedFirst = query.pinnedFirst ?? true;
    const orderBy: Prisma.AnnouncementOrderByWithRelationInput[] = pinnedFirst
      ? [{ isPinned: 'desc' }, { publishedAt: 'desc' }, { createdAt: 'desc' }]
      : [{ publishedAt: 'desc' }, { createdAt: 'desc' }];

    const [items, total] = await Promise.all([
      this.prisma.announcement.findMany({
        where,
        include: ANNOUNCEMENT_INCLUDE,
        orderBy,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.announcement.count({ where }),
    ]);

    return {
      items: items.map(serializeAnnouncement),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getById(actor: AuthenticatedActor, id: string) {
    const institutionId = actor.activeInstitutionId!;
    const item = await this.prisma.announcement.findFirst({
      where: { id, institutionId, deletedAt: null },
      include: ANNOUNCEMENT_INCLUDE,
    });
    if (!item) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Announcement not found',
      );
    }

    const isPrincipal = actor.roles.includes('PRINCIPAL');
    const isAuthor = item.createdByUserId === actor.userId;
    if (!isPrincipal && !isAuthor) {
      if (item.status !== 'PUBLISHED') {
        throw new DomainException(
          HttpStatus.FORBIDDEN,
          ErrorCodes.FORBIDDEN_SCOPE,
          'Draft or archived announcements are not visible',
        );
      }
      if (item.audienceScope !== 'INSTITUTION') {
        const ctx = await this.resolveCallerAudience(actor);
        const matches = item.targets.some((t) => {
          if (t.departmentId && ctx.departmentIds.includes(t.departmentId)) {
            return true;
          }
          if (t.academicClassId && ctx.classIds.includes(t.academicClassId)) {
            return true;
          }
          if (t.divisionId && ctx.divisionIds.includes(t.divisionId)) {
            return true;
          }
          if (
            t.subjectOfferingId &&
            ctx.offeringIds.includes(t.subjectOfferingId)
          ) {
            return true;
          }
          if (t.targetRole && ctx.roles.includes(t.targetRole)) {
            return !t.departmentId || ctx.departmentIds.includes(t.departmentId);
          }
          return false;
        });
        if (!matches) {
          throw new DomainException(
            HttpStatus.FORBIDDEN,
            ErrorCodes.FORBIDDEN_SCOPE,
            'This announcement is outside your target audience scope',
          );
        }
      }
    }

    return serializeAnnouncement(item);
  }

  async create(actor: AuthenticatedActor, dto: CreateAnnouncementDto) {
    const institutionId = actor.activeInstitutionId!;
    const targets = dto.targets ?? [];
    await this.validateTargetsAuthority(actor, dto.audienceScope, targets);

    const scheduledPublishAt = dto.scheduledPublishAt
      ? new Date(dto.scheduledPublishAt)
      : null;
    const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
    if (scheduledPublishAt && expiresAt && expiresAt <= scheduledPublishAt) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'expiresAt must be after scheduledPublishAt',
      );
    }

    const announcementId = generateUuidV7();
    const initialStatus = scheduledPublishAt ? 'SCHEDULED' : 'DRAFT';

    await this.prisma.$transaction(async (tx) => {
      await tx.announcement.create({
        data: {
          id: announcementId,
          institutionId,
          createdByUserId: actor.userId,
          title: dto.title.trim(),
          summary: dto.summary?.trim() ?? null,
          body: dto.body.trim(),
          category: dto.category,
          priority: dto.priority ?? 'NORMAL',
          audienceScope: dto.audienceScope,
          status: initialStatus,
          isPinned: dto.isPinned ?? false,
          scheduledPublishAt,
          expiresAt,
        },
      });

      if (targets.length > 0) {
        await tx.announcementTarget.createMany({
          data: targets.map((t) => ({
            id: generateUuidV7(),
            institutionId,
            announcementId,
            departmentId: t.departmentId ?? null,
            academicClassId: t.academicClassId ?? null,
            divisionId: t.divisionId ?? null,
            subjectOfferingId: t.subjectOfferingId ?? null,
            targetRole: t.targetRole ?? null,
          })),
        });
      }

      if (dto.attachmentFileIds && dto.attachmentFileIds.length > 0) {
        await this.filesService.attachCleanFilesToEntity(tx, {
          institutionId,
          actorUserId: actor.userId,
          isPrincipal: actor.roles.includes('PRINCIPAL'),
          fileAssetIds: dto.attachmentFileIds,
          targetField: 'announcementId',
          targetId: announcementId,
        });
      }

      await this.auditLogs.record(
        {
          institutionId,
          actorUserId: actor.userId,
          actorRole: actor.roles[0] ?? null,
          action: 'ANNOUNCEMENT_CREATED',
          entityType: 'Announcement',
          entityId: announcementId,
          newValues: {
            title: dto.title.trim(),
            audienceScope: dto.audienceScope,
            targetsCount: targets.length,
          },
        },
        tx,
      );
    });

    return this.getById(actor, announcementId);
  }

  private assertCanModify(
    actor: AuthenticatedActor,
    item: { createdByUserId: string },
  ) {
    if (
      !actor.roles.includes('PRINCIPAL') &&
      item.createdByUserId !== actor.userId
    ) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Only the author or Principal can modify this announcement',
      );
    }
  }

  async update(
    actor: AuthenticatedActor,
    id: string,
    dto: UpdateAnnouncementDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const existing = await this.prisma.announcement.findFirst({
      where: { id, institutionId, deletedAt: null },
    });
    if (!existing) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Announcement not found',
      );
    }
    this.assertCanModify(actor, existing);

    if (dto.targets) {
      await this.validateTargetsAuthority(
        actor,
        existing.audienceScope,
        dto.targets,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.announcement.update({
        where: { id: existing.id },
        data: {
          ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
          ...(dto.summary !== undefined
            ? { summary: dto.summary?.trim() ?? null }
            : {}),
          ...(dto.body !== undefined ? { body: dto.body.trim() } : {}),
          ...(dto.category !== undefined ? { category: dto.category } : {}),
          ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
          ...(dto.isPinned !== undefined ? { isPinned: dto.isPinned } : {}),
          ...(dto.expiresAt !== undefined
            ? { expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null }
            : {}),
        },
      });

      if (dto.targets) {
        await tx.announcementTarget.deleteMany({
          where: { institutionId, announcementId: existing.id },
        });
        if (dto.targets.length > 0) {
          await tx.announcementTarget.createMany({
            data: dto.targets.map((t) => ({
              id: generateUuidV7(),
              institutionId,
              announcementId: existing.id,
              departmentId: t.departmentId ?? null,
              academicClassId: t.academicClassId ?? null,
              divisionId: t.divisionId ?? null,
              subjectOfferingId: t.subjectOfferingId ?? null,
              targetRole: t.targetRole ?? null,
            })),
          });
        }
      }

      await this.auditLogs.record(
        {
          institutionId,
          actorUserId: actor.userId,
          actorRole: actor.roles[0] ?? null,
          action: 'ANNOUNCEMENT_UPDATED',
          entityType: 'Announcement',
          entityId: existing.id,
        },
        tx,
      );
    });

    return this.getById(actor, existing.id);
  }

  private async resolveRecipientUserIds(
    institutionId: string,
    announcement: {
      audienceScope: string;
      targets: Array<{
        departmentId: string | null;
        academicClassId: string | null;
        divisionId: string | null;
        subjectOfferingId: string | null;
        targetRole: InstitutionRoleName | null;
      }>;
    },
  ): Promise<string[]> {
    if (announcement.audienceScope === 'INSTITUTION') {
      const members = await this.prisma.institutionMembership.findMany({
        where: { institutionId, status: 'ACTIVE', deletedAt: null },
        select: { userId: true },
      });
      return Array.from(new Set(members.map((m) => m.userId)));
    }

    const userIds = new Set<string>();
    for (const t of announcement.targets) {
      if (t.departmentId) {
        const [stus, stf] = await Promise.all([
          this.prisma.studentProfile.findMany({
            where: { institutionId, homeDepartmentId: t.departmentId, deletedAt: null },
            include: { membership: { select: { userId: true } } },
          }),
          this.prisma.staffProfile.findMany({
            where: { institutionId, departmentId: t.departmentId, deletedAt: null },
            include: { membership: { select: { userId: true } } },
          }),
        ]);
        for (const s of stus) userIds.add(s.membership.userId);
        for (const f of stf) userIds.add(f.membership.userId);
      }

      if (t.divisionId) {
        const enrs = await this.prisma.studentEnrollment.findMany({
          where: {
            institutionId,
            divisionId: t.divisionId,
            enrollmentStatus: 'ACTIVE',
          },
          include: {
            studentProfile: {
              include: { membership: { select: { userId: true } } },
            },
          },
        });
        for (const e of enrs) userIds.add(e.studentProfile.membership.userId);
      }

      if (t.subjectOfferingId) {
        const off = await this.prisma.subjectOffering.findFirst({
          where: { id: t.subjectOfferingId, institutionId },
          select: { divisionId: true, divisionBatchId: true, academicTermId: true },
        });
        if (off?.divisionId) {
          const enrs = await this.prisma.studentEnrollment.findMany({
            where: {
              institutionId,
              academicTermId: off.academicTermId,
              divisionId: off.divisionId,
              enrollmentStatus: 'ACTIVE',
              ...(off.divisionBatchId
                ? { divisionBatchId: off.divisionBatchId }
                : {}),
            },
            include: {
              studentProfile: {
                include: { membership: { select: { userId: true } } },
              },
            },
          });
          for (const e of enrs) userIds.add(e.studentProfile.membership.userId);
        }
      }

      if (t.targetRole) {
        const roleRows = await this.prisma.membershipRole.findMany({
          where: {
            institutionId,
            role: t.targetRole,
            isActive: true,
            revokedAt: null,
          },
          include: { membership: { select: { userId: true } } },
        });
        for (const r of roleRows) userIds.add(r.membership.userId);
      }
    }

    return Array.from(userIds);
  }

  async publish(actor: AuthenticatedActor, id: string) {
    const institutionId = actor.activeInstitutionId!;
    const existing = await this.prisma.announcement.findFirst({
      where: { id, institutionId, deletedAt: null },
      include: { targets: true },
    });
    if (!existing) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Announcement not found',
      );
    }
    this.assertCanModify(actor, existing);

    if (existing.status === 'PUBLISHED' || existing.status === 'ARCHIVED') {
      throw new DomainException(
        HttpStatus.CONFLICT,
        ErrorCodes.CONFLICT_STATE,
        `Announcement is already ${existing.status}`,
      );
    }

    const recipients = await this.resolveRecipientUserIds(
      institutionId,
      existing,
    );
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.announcement.update({
        where: { id: existing.id },
        data: { status: 'PUBLISHED', publishedAt: now },
      });

      if (recipients.length > 0) {
        await tx.notification.createMany({
          data: recipients.map((userId) => ({
            id: generateUuidV7(),
            institutionId,
            recipientUserId: userId,
            eventType: 'ANNOUNCEMENT_PUBLISHED',
            title: existing.title,
            body: existing.summary ?? existing.body.slice(0, 240),
            priority: existing.priority,
            payload: {
              announcementId: existing.id,
              category: existing.category,
            } as Prisma.InputJsonValue,
          })),
        });
      }

      await this.outbox.enqueue(tx, {
        institutionId,
        aggregateType: 'Announcement',
        aggregateId: existing.id,
        eventType: 'announcements.published',
        queueName: QUEUES.NOTIFICATIONS,
        idempotencyKey: `announcement-publish:${existing.id}:${now.getTime()}`,
        payload: {
          announcementId: existing.id,
          recipientUserIds: recipients,
          title: existing.title,
          priority: existing.priority,
        },
      });

      await this.auditLogs.record(
        {
          institutionId,
          actorUserId: actor.userId,
          actorRole: actor.roles[0] ?? null,
          action: 'ANNOUNCEMENT_PUBLISHED',
          entityType: 'Announcement',
          entityId: existing.id,
          newValues: { recipientsCount: recipients.length },
        },
        tx,
      );
    });

    return {
      id: existing.id,
      status: 'PUBLISHED',
      publishedAt: now,
      notifiedRecipientsCount: recipients.length,
    };
  }

  async archive(actor: AuthenticatedActor, id: string) {
    const institutionId = actor.activeInstitutionId!;
    const existing = await this.prisma.announcement.findFirst({
      where: { id, institutionId, deletedAt: null },
    });
    if (!existing) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Announcement not found',
      );
    }
    this.assertCanModify(actor, existing);

    await this.prisma.$transaction(async (tx) => {
      await tx.announcement.update({
        where: { id: existing.id },
        data: { status: 'ARCHIVED' },
      });
      await this.auditLogs.record(
        {
          institutionId,
          actorUserId: actor.userId,
          actorRole: actor.roles[0] ?? null,
          action: 'ANNOUNCEMENT_ARCHIVED',
          entityType: 'Announcement',
          entityId: existing.id,
        },
        tx,
      );
    });

    return { id: existing.id, status: 'ARCHIVED' };
  }

  async softDelete(actor: AuthenticatedActor, id: string) {
    const institutionId = actor.activeInstitutionId!;
    const existing = await this.prisma.announcement.findFirst({
      where: { id, institutionId, deletedAt: null },
    });
    if (!existing) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Announcement not found',
      );
    }
    this.assertCanModify(actor, existing);

    const deletedAt = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.announcement.update({
        where: { id: existing.id },
        data: { deletedAt },
      });
      await this.auditLogs.record(
        {
          institutionId,
          actorUserId: actor.userId,
          actorRole: actor.roles[0] ?? null,
          action: 'ANNOUNCEMENT_DELETED',
          entityType: 'Announcement',
          entityId: existing.id,
        },
        tx,
      );
    });

    return { deletedAt };
  }
}

@ApiTags('Announcements')
@ApiBearerAuth()
@Controller('announcements')
export class AnnouncementsController {
  constructor(
    @Inject(AnnouncementsService)
    private readonly announcementsService: AnnouncementsService,
  ) {}

  @Get()
  @RequirePermissions(PERMISSIONS.ANNOUNCEMENT_PUBLISH)
  @ApiOperation({ summary: 'List announcements authored/scoped for management' })
  listManage(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListManageAnnouncementsQueryDto,
  ) {
    return this.announcementsService.listManage(actor, query);
  }

  @Get('feed')
  @RequirePermissions(PERMISSIONS.ANNOUNCEMENT_READ)
  @ApiOperation({ summary: 'Personalized published announcement feed for caller' })
  getFeed(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: AnnouncementFeedQueryDto,
  ) {
    return this.announcementsService.getFeed(actor, query);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.ANNOUNCEMENT_READ)
  @ApiOperation({ summary: 'Get announcement details & attachments' })
  getById(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.announcementsService.getById(actor, id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.ANNOUNCEMENT_PUBLISH)
  @ApiOperation({ summary: 'Create targeted announcement (draft or scheduled)' })
  create(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateAnnouncementDto,
  ) {
    return this.announcementsService.create(actor, dto);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.ANNOUNCEMENT_PUBLISH)
  @ApiOperation({ summary: 'Update announcement and targets' })
  update(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateAnnouncementDto,
  ) {
    return this.announcementsService.update(actor, id, dto);
  }

  @Post(':id/publish')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.ANNOUNCEMENT_PUBLISH)
  @ApiOperation({ summary: 'Publish announcement and dispatch fan-out notifications' })
  publish(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.announcementsService.publish(actor, id);
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.ANNOUNCEMENT_PUBLISH)
  @ApiOperation({ summary: 'Archive published announcement' })
  archive(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.announcementsService.archive(actor, id);
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.ANNOUNCEMENT_PUBLISH)
  @ApiOperation({ summary: 'Soft-delete announcement' })
  remove(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.announcementsService.softDelete(actor, id);
  }
}

@Module({
  imports: [AuditLogsModule, OutboxModule, FilesModule],
  controllers: [AnnouncementsController],
  providers: [AnnouncementsService],
  exports: [AnnouncementsService],
})
export class AnnouncementsModule {}
