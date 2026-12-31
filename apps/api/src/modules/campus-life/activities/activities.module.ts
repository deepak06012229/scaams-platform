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
import { ErrorCodes, PERMISSIONS, QUEUES } from '@scaams/constants';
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
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import type { Prisma } from '../../../../../../prisma/generated/client';
import { CurrentUser, RequirePermissions } from '../../../common/decorators';
import {
  PaginationQueryDto,
  buildPaginationMeta,
} from '../../../common/dto/pagination-query.dto';
import { DomainException } from '../../../common/exceptions/domain.exception';
import { assertDepartmentScope } from '../../../common/utils/scope.util';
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

export class ListActivitiesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiPropertyOptional({
    enum: [
      'TECHNICAL',
      'CULTURAL',
      'SPORTS',
      'NSS_NCC',
      'WORKSHOP',
      'SEMINAR',
      'CLUB',
      'OTHER',
    ],
  })
  @IsOptional()
  @IsEnum([
    'TECHNICAL',
    'CULTURAL',
    'SPORTS',
    'NSS_NCC',
    'WORKSHOP',
    'SEMINAR',
    'CLUB',
    'OTHER',
  ])
  activityCategory?:
    | 'TECHNICAL'
    | 'CULTURAL'
    | 'SPORTS'
    | 'NSS_NCC'
    | 'WORKSHOP'
    | 'SEMINAR'
    | 'CLUB'
    | 'OTHER';

  @ApiPropertyOptional({
    enum: [
      'DRAFT',
      'PUBLISHED',
      'REGISTRATION_OPEN',
      'REGISTRATION_CLOSED',
      'ONGOING',
      'COMPLETED',
      'CANCELLED',
    ],
  })
  @IsOptional()
  @IsEnum([
    'DRAFT',
    'PUBLISHED',
    'REGISTRATION_OPEN',
    'REGISTRATION_CLOSED',
    'ONGOING',
    'COMPLETED',
    'CANCELLED',
  ])
  status?:
    | 'DRAFT'
    | 'PUBLISHED'
    | 'REGISTRATION_OPEN'
    | 'REGISTRATION_CLOSED'
    | 'ONGOING'
    | 'COMPLETED'
    | 'CANCELLED';

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  upcomingOnly?: boolean;
}

export class CreateActivityDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  academicTermId?: string;

  @ApiProperty()
  @IsUUID()
  coordinatorStaffId!: string;

  @ApiProperty({ example: 'Annual Robotics & AI Hackathon 2026' })
  @IsString()
  @MinLength(3)
  @MaxLength(250)
  title!: string;

  @ApiProperty()
  @IsString()
  @MinLength(5)
  @MaxLength(15000)
  description!: string;

  @ApiProperty({
    enum: [
      'TECHNICAL',
      'CULTURAL',
      'SPORTS',
      'NSS_NCC',
      'WORKSHOP',
      'SEMINAR',
      'CLUB',
      'OTHER',
    ],
  })
  @IsEnum([
    'TECHNICAL',
    'CULTURAL',
    'SPORTS',
    'NSS_NCC',
    'WORKSHOP',
    'SEMINAR',
    'CLUB',
    'OTHER',
  ])
  activityCategory!:
    | 'TECHNICAL'
    | 'CULTURAL'
    | 'SPORTS'
    | 'NSS_NCC'
    | 'WORKSHOP'
    | 'SEMINAR'
    | 'CLUB'
    | 'OTHER';

  @ApiProperty({ example: 'Main Auditorium, Block A' })
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  venue!: string;

  @ApiProperty()
  @IsDateString()
  startAt!: string;

  @ApiProperty()
  @IsDateString()
  endAt!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  registrationOpensAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  registrationClosesAt?: string;

  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxParticipants?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  posterFileAssetId?: string;
}

export class UpdateActivityDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(250)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(15000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  venue?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  registrationOpensAt?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  registrationClosesAt?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxParticipants?: number | null;
}

export class TransitionActivityStatusDto {
  @ApiProperty({
    enum: [
      'PUBLISHED',
      'REGISTRATION_OPEN',
      'REGISTRATION_CLOSED',
      'ONGOING',
      'COMPLETED',
      'CANCELLED',
    ],
  })
  @IsEnum([
    'PUBLISHED',
    'REGISTRATION_OPEN',
    'REGISTRATION_CLOSED',
    'ONGOING',
    'COMPLETED',
    'CANCELLED',
  ])
  status!:
    | 'PUBLISHED'
    | 'REGISTRATION_OPEN'
    | 'REGISTRATION_CLOSED'
    | 'ONGOING'
    | 'COMPLETED'
    | 'CANCELLED';
}

export class ListActivityRegistrationsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: ['REGISTERED', 'WAITLISTED', 'CANCELLED', 'REJECTED'],
  })
  @IsOptional()
  @IsEnum(['REGISTERED', 'WAITLISTED', 'CANCELLED', 'REJECTED'])
  status?: 'REGISTERED' | 'WAITLISTED' | 'CANCELLED' | 'REJECTED';

  @ApiPropertyOptional({ enum: ['PENDING', 'ATTENDED', 'ABSENT'] })
  @IsOptional()
  @IsEnum(['PENDING', 'ATTENDED', 'ABSENT'])
  attendanceStatus?: 'PENDING' | 'ATTENDED' | 'ABSENT';
}

export class MarkActivityParticipationDto {
  @ApiProperty({ enum: ['ATTENDED', 'ABSENT'] })
  @IsEnum(['ATTENDED', 'ABSENT'])
  attendanceStatus!: 'ATTENDED' | 'ABSENT';

  @ApiPropertyOptional({
    enum: ['PARTICIPANT', 'VOLUNTEER', 'ORGANIZER', 'WINNER'],
  })
  @IsOptional()
  @IsEnum(['PARTICIPANT', 'VOLUNTEER', 'ORGANIZER', 'WINNER'])
  participationRole?: 'PARTICIPANT' | 'VOLUNTEER' | 'ORGANIZER' | 'WINNER';

  @ApiPropertyOptional({ maxLength: 300 })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  achievementNote?: string;

  @ApiPropertyOptional({ maxLength: 80 })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  certificateNumber?: string;
}

const VALID_ACTIVITY_TRANSITIONS: Record<string, readonly string[]> = {
  DRAFT: ['PUBLISHED', 'REGISTRATION_OPEN', 'CANCELLED'],
  PUBLISHED: ['REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'ONGOING', 'CANCELLED'],
  REGISTRATION_OPEN: ['REGISTRATION_CLOSED', 'ONGOING', 'COMPLETED', 'CANCELLED'],
  REGISTRATION_CLOSED: ['REGISTRATION_OPEN', 'ONGOING', 'COMPLETED', 'CANCELLED'],
  ONGOING: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

const ACTIVITY_INCLUDE = {
  department: { select: { id: true, code: true, name: true } },
  academicTerm: { select: { id: true, name: true } },
  coordinatorStaff: {
    select: {
      id: true,
      employeeCode: true,
      membership: {
        select: { user: { select: { firstName: true, lastName: true } } },
      },
    },
  },
  posterFiles: { where: { deletedAt: null } },
} as const;

function serializeActivity(row: any, myRegistration: any = undefined) {
  return {
    id: row.id,
    institutionId: row.institutionId,
    departmentId: row.departmentId,
    department: row.department ?? null,
    academicTermId: row.academicTermId,
    academicTerm: row.academicTerm ?? null,
    coordinatorStaffId: row.coordinatorStaffId,
    coordinatorStaff: row.coordinatorStaff ?? null,
    title: row.title,
    description: row.description,
    activityCategory: row.activityCategory,
    venue: row.venue,
    startAt: row.startAt,
    endAt: row.endAt,
    registrationOpensAt: row.registrationOpensAt,
    registrationClosesAt: row.registrationClosesAt,
    maxParticipants: row.maxParticipants,
    status: row.status,
    posterFiles: Array.isArray(row.posterFiles)
      ? row.posterFiles.map(serializeFileAsset)
      : [],
    myRegistration,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

@Injectable()
export class ActivitiesService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
    @Inject(OutboxWriterService) private readonly outbox: OutboxWriterService,
    @Inject(FilesService) private readonly filesService: FilesService,
  ) {}

  private assertCanManageActivity(
    actor: AuthenticatedActor,
    activity: { coordinatorStaffId: string; departmentId: string | null },
  ) {
    if (actor.roles.includes('PRINCIPAL')) return;
    if (
      actor.staffProfileId &&
      activity.coordinatorStaffId === actor.staffProfileId
    ) {
      return;
    }
    if (activity.departmentId) {
      assertDepartmentScope(actor, [activity.departmentId]);
      return;
    }
    throw new DomainException(
      HttpStatus.FORBIDDEN,
      ErrorCodes.FORBIDDEN_SCOPE,
      'Only activity coordinator, department HOD, or Principal can manage this activity',
    );
  }

  async list(actor: AuthenticatedActor, query: ListActivitiesQueryDto) {
    const institutionId = actor.activeInstitutionId!;
    const isStaffManager = actor.roles.some((r) =>
      ['TEACHER', 'HOD', 'PRINCIPAL'].includes(r),
    );

    const where: Prisma.ExtracurricularActivityWhereInput = {
      institutionId,
      deletedAt: null,
      ...(query.departmentId ? { departmentId: query.departmentId } : {}),
      ...(query.activityCategory
        ? { activityCategory: query.activityCategory }
        : {}),
      ...(query.status
        ? !isStaffManager && query.status === 'DRAFT'
          ? { status: 'REGISTRATION_OPEN' }
          : { status: query.status }
        : !isStaffManager
          ? { status: { not: 'DRAFT' } }
          : {}),
      ...(query.upcomingOnly ? { startAt: { gte: new Date() } } : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' } },
              { venue: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.extracurricularActivity.findMany({
        where,
        include: ACTIVITY_INCLUDE,
        orderBy: { startAt: 'asc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.extracurricularActivity.count({ where }),
    ]);

    return {
      items: items.map((a) => serializeActivity(a)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getById(actor: AuthenticatedActor, id: string) {
    const institutionId = actor.activeInstitutionId!;
    const act = await this.prisma.extracurricularActivity.findFirst({
      where: { id, institutionId, deletedAt: null },
      include: ACTIVITY_INCLUDE,
    });
    if (!act) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Activity not found',
      );
    }

    const isStaffManager = actor.roles.some((r) =>
      ['TEACHER', 'HOD', 'PRINCIPAL'].includes(r),
    );
    if (!isStaffManager && act.status === 'DRAFT') {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Draft activities are not visible to students or parents',
      );
    }

    let myRegistration: any = null;
    if (actor.studentProfileId) {
      myRegistration = await this.prisma.activityRegistration.findFirst({
        where: {
          institutionId,
          activityId: act.id,
          studentProfileId: actor.studentProfileId,
        },
      });
    }

    const [registeredCount, waitlistedCount] = await Promise.all([
      this.prisma.activityRegistration.count({
        where: { institutionId, activityId: act.id, status: 'REGISTERED' },
      }),
      this.prisma.activityRegistration.count({
        where: { institutionId, activityId: act.id, status: 'WAITLISTED' },
      }),
    ]);

    return {
      ...serializeActivity(act, myRegistration),
      registeredCount,
      waitlistedCount,
    };
  }

  async create(actor: AuthenticatedActor, dto: CreateActivityDto) {
    const institutionId = actor.activeInstitutionId!;
    const startAt = new Date(dto.startAt);
    const endAt = new Date(dto.endAt);
    if (endAt <= startAt) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'endAt must be after startAt',
      );
    }

    const registrationOpensAt = dto.registrationOpensAt
      ? new Date(dto.registrationOpensAt)
      : null;
    const registrationClosesAt = dto.registrationClosesAt
      ? new Date(dto.registrationClosesAt)
      : null;
    if (
      registrationOpensAt &&
      registrationClosesAt &&
      registrationClosesAt <= registrationOpensAt
    ) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'registrationClosesAt must be after registrationOpensAt',
      );
    }

    if (dto.departmentId) {
      if (actor.roles.includes('HOD') || actor.roles.includes('PRINCIPAL')) {
        assertDepartmentScope(actor, [dto.departmentId]);
      } else if (actor.staffProfileId !== dto.coordinatorStaffId) {
        throw new DomainException(
          HttpStatus.FORBIDDEN,
          ErrorCodes.FORBIDDEN_SCOPE,
          'Teachers can only create department activities where they are the designated coordinator',
        );
      }
    }

    const coordinator = await this.prisma.staffProfile.findFirst({
      where: { id: dto.coordinatorStaffId, institutionId, deletedAt: null },
    });
    if (!coordinator) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Coordinator staff profile not found',
      );
    }

    const activityId = generateUuidV7();
    await this.prisma.$transaction(async (tx) => {
      await tx.extracurricularActivity.create({
        data: {
          id: activityId,
          institutionId,
          departmentId: dto.departmentId ?? null,
          academicTermId: dto.academicTermId ?? null,
          coordinatorStaffId: coordinator.id,
          title: dto.title.trim(),
          description: dto.description.trim(),
          activityCategory: dto.activityCategory,
          venue: dto.venue.trim(),
          startAt,
          endAt,
          registrationOpensAt,
          registrationClosesAt,
          maxParticipants: dto.maxParticipants ?? null,
          status: 'DRAFT',
          createdByUserId: actor.userId,
        },
      });

      if (dto.posterFileAssetId) {
        await this.filesService.attachCleanFilesToEntity(tx, {
          institutionId,
          actorUserId: actor.userId,
          isPrincipal: actor.roles.includes('PRINCIPAL'),
          fileAssetIds: [dto.posterFileAssetId],
          targetField: 'activityId',
          targetId: activityId,
        });
      }

      await this.auditLogs.record(
        {
          institutionId,
          actorUserId: actor.userId,
          actorRole: actor.roles[0] ?? null,
          action: 'ACTIVITY_CREATED',
          entityType: 'ExtracurricularActivity',
          entityId: activityId,
          newValues: { title: dto.title.trim(), category: dto.activityCategory },
        },
        tx,
      );
    });

    return this.getById(actor, activityId);
  }

  async update(
    actor: AuthenticatedActor,
    id: string,
    dto: UpdateActivityDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const existing = await this.prisma.extracurricularActivity.findFirst({
      where: { id, institutionId, deletedAt: null },
    });
    if (!existing) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Activity not found',
      );
    }
    this.assertCanManageActivity(actor, existing);

    const nextStart = dto.startAt ? new Date(dto.startAt) : existing.startAt;
    const nextEnd = dto.endAt ? new Date(dto.endAt) : existing.endAt;
    if (nextEnd <= nextStart) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'endAt must be after startAt',
      );
    }

    await this.prisma.extracurricularActivity.update({
      where: { id: existing.id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description.trim() }
          : {}),
        ...(dto.venue !== undefined ? { venue: dto.venue.trim() } : {}),
        startAt: nextStart,
        endAt: nextEnd,
        ...(dto.registrationOpensAt !== undefined
          ? {
              registrationOpensAt: dto.registrationOpensAt
                ? new Date(dto.registrationOpensAt)
                : null,
            }
          : {}),
        ...(dto.registrationClosesAt !== undefined
          ? {
              registrationClosesAt: dto.registrationClosesAt
                ? new Date(dto.registrationClosesAt)
                : null,
            }
          : {}),
        ...(dto.maxParticipants !== undefined
          ? { maxParticipants: dto.maxParticipants }
          : {}),
      },
    });

    return this.getById(actor, existing.id);
  }

  async transitionStatus(
    actor: AuthenticatedActor,
    id: string,
    dto: TransitionActivityStatusDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const existing = await this.prisma.extracurricularActivity.findFirst({
      where: { id, institutionId, deletedAt: null },
    });
    if (!existing) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Activity not found',
      );
    }
    this.assertCanManageActivity(actor, existing);

    const allowed = VALID_ACTIVITY_TRANSITIONS[existing.status] ?? [];
    if (!allowed.includes(dto.status)) {
      throw new DomainException(
        HttpStatus.CONFLICT,
        ErrorCodes.CONFLICT_STATE,
        `Cannot transition activity from ${existing.status} to ${dto.status}`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.extracurricularActivity.update({
        where: { id: existing.id },
        data: { status: dto.status },
      });

      await this.auditLogs.record(
        {
          institutionId,
          actorUserId: actor.userId,
          actorRole: actor.roles[0] ?? null,
          action: 'ACTIVITY_STATUS_CHANGED',
          entityType: 'ExtracurricularActivity',
          entityId: existing.id,
          oldValues: { status: existing.status },
          newValues: { status: dto.status },
        },
        tx,
      );
    });

    return this.getById(actor, existing.id);
  }

  async register(actor: AuthenticatedActor, activityId: string) {
    const institutionId = actor.activeInstitutionId!;
    if (!actor.studentProfileId) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Active student profile required to register for activities',
      );
    }
    const studentProfileId = actor.studentProfileId;
    const now = new Date();

    const registration = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM extracurricular_activities
        WHERE id = ${activityId}::uuid AND institution_id = ${institutionId}::uuid
        FOR UPDATE
      `;

      const act = await tx.extracurricularActivity.findFirst({
        where: { id: activityId, institutionId, deletedAt: null },
      });
      if (!act) {
        throw new DomainException(
          HttpStatus.NOT_FOUND,
          ErrorCodes.RESOURCE_NOT_FOUND,
          'Activity not found',
        );
      }

      if (act.status !== 'REGISTRATION_OPEN') {
        throw new DomainException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCodes.BUSINESS_RULE_VIOLATION,
          `Registration is not open (current status: ${act.status})`,
          [
            {
              field: 'status',
              code: 'REGISTRATION_CLOSED',
              message: 'REGISTRATION_CLOSED',
            },
          ],
        );
      }
      if (act.registrationOpensAt && now < act.registrationOpensAt) {
        throw new DomainException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCodes.BUSINESS_RULE_VIOLATION,
          'Registration window has not opened yet',
          [
            {
              field: 'registrationOpensAt',
              code: 'REGISTRATION_CLOSED',
              message: 'REGISTRATION_CLOSED',
            },
          ],
        );
      }
      if (act.registrationClosesAt && now > act.registrationClosesAt) {
        throw new DomainException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCodes.BUSINESS_RULE_VIOLATION,
          'Registration deadline has passed',
          [
            {
              field: 'registrationClosesAt',
              code: 'REGISTRATION_CLOSED',
              message: 'REGISTRATION_CLOSED',
            },
          ],
        );
      }

      const existingReg = await tx.activityRegistration.findFirst({
        where: { institutionId, activityId: act.id, studentProfileId },
      });
      if (existingReg && existingReg.status !== 'CANCELLED') {
        throw new DomainException(
          HttpStatus.CONFLICT,
          ErrorCodes.DUPLICATE_IDENTIFIER,
          'You are already registered or waitlisted for this activity',
        );
      }

      const activeRegisteredCount = await tx.activityRegistration.count({
        where: {
          institutionId,
          activityId: act.id,
          status: 'REGISTERED',
        },
      });
      const assignedStatus: 'REGISTERED' | 'WAITLISTED' =
        act.maxParticipants !== null &&
        activeRegisteredCount >= act.maxParticipants
          ? 'WAITLISTED'
          : 'REGISTERED';

      const saved = existingReg
        ? await tx.activityRegistration.update({
            where: { id: existingReg.id },
            data: {
              status: assignedStatus,
              registeredAt: now,
              attendanceStatus: 'PENDING',
            },
          })
        : await tx.activityRegistration.create({
            data: {
              id: generateUuidV7(),
              institutionId,
              activityId: act.id,
              studentProfileId,
              registeredAt: now,
              status: assignedStatus,
            },
          });

      await this.auditLogs.record(
        {
          institutionId,
          actorUserId: actor.userId,
          actorRole: 'STUDENT',
          action: 'ACTIVITY_STUDENT_REGISTERED',
          entityType: 'ActivityRegistration',
          entityId: saved.id,
          newValues: { activityId: act.id, status: assignedStatus },
        },
        tx,
      );

      return saved;
    });

    return {
      status: registration.status,
      registration,
    };
  }

  async cancelRegistration(actor: AuthenticatedActor, activityId: string) {
    const institutionId = actor.activeInstitutionId!;
    if (!actor.studentProfileId) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Student profile required to cancel registration',
      );
    }
    const studentProfileId = actor.studentProfileId;

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM extracurricular_activities
        WHERE id = ${activityId}::uuid AND institution_id = ${institutionId}::uuid
        FOR UPDATE
      `;

      const act = await tx.extracurricularActivity.findFirst({
        where: { id: activityId, institutionId, deletedAt: null },
      });
      if (!act) {
        throw new DomainException(
          HttpStatus.NOT_FOUND,
          ErrorCodes.RESOURCE_NOT_FOUND,
          'Activity not found',
        );
      }

      const existing = await tx.activityRegistration.findFirst({
        where: { institutionId, activityId: act.id, studentProfileId },
      });
      if (!existing || existing.status === 'CANCELLED') {
        throw new DomainException(
          HttpStatus.NOT_FOUND,
          ErrorCodes.RESOURCE_NOT_FOUND,
          'No active registration found to cancel',
        );
      }

      const wasRegistered = existing.status === 'REGISTERED';
      await tx.activityRegistration.update({
        where: { id: existing.id },
        data: { status: 'CANCELLED' },
      });

      let promotedRegistrationId: string | null = null;
      if (wasRegistered) {
        const nextWaitlisted = await tx.activityRegistration.findFirst({
          where: {
            institutionId,
            activityId: act.id,
            status: 'WAITLISTED',
          },
          orderBy: { registeredAt: 'asc' },
          include: {
            studentProfile: {
              include: { membership: { select: { userId: true } } },
            },
          },
        });
        if (nextWaitlisted) {
          await tx.activityRegistration.update({
            where: { id: nextWaitlisted.id },
            data: { status: 'REGISTERED' },
          });
          promotedRegistrationId = nextWaitlisted.id;

          await tx.notification.create({
            data: {
              id: generateUuidV7(),
              institutionId,
              recipientUserId: nextWaitlisted.studentProfile.membership.userId,
              eventType: 'ACTIVITY_WAITLIST_PROMOTED',
              title: `Seat confirmed: ${act.title}`,
              body: `You have been promoted from the waitlist to REGISTERED for ${act.title}.`,
              priority: 'HIGH',
              payload: { activityId: act.id, registrationId: nextWaitlisted.id },
            },
          });

          await this.outbox.enqueue(tx, {
            institutionId,
            aggregateType: 'ActivityRegistration',
            aggregateId: nextWaitlisted.id,
            eventType: 'activities.waitlist_promoted',
            queueName: QUEUES.NOTIFICATIONS,
            idempotencyKey: `activity-promote:${nextWaitlisted.id}`,
            payload: {
              activityId: act.id,
              registrationId: nextWaitlisted.id,
              recipientUserId: nextWaitlisted.studentProfile.membership.userId,
            },
          });
        }
      }

      await this.auditLogs.record(
        {
          institutionId,
          actorUserId: actor.userId,
          actorRole: 'STUDENT',
          action: 'ACTIVITY_REGISTRATION_CANCELLED',
          entityType: 'ActivityRegistration',
          entityId: existing.id,
          newValues: { promotedRegistrationId },
        },
        tx,
      );

      return { status: 'CANCELLED', promotedRegistrationId };
    });
  }

  async listRegistrations(
    actor: AuthenticatedActor,
    activityId: string,
    query: ListActivityRegistrationsQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const act = await this.prisma.extracurricularActivity.findFirst({
      where: { id: activityId, institutionId, deletedAt: null },
    });
    if (!act) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Activity not found',
      );
    }
    this.assertCanManageActivity(actor, act);

    const where: Prisma.ActivityRegistrationWhereInput = {
      institutionId,
      activityId: act.id,
      ...(query.status ? { status: query.status } : {}),
      ...(query.attendanceStatus
        ? { attendanceStatus: query.attendanceStatus }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.activityRegistration.findMany({
        where,
        include: {
          studentProfile: {
            select: {
              id: true,
              admissionNumber: true,
              membership: {
                select: { user: { select: { firstName: true, lastName: true, email: true } } },
              },
            },
          },
        },
        orderBy: { registeredAt: 'asc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.activityRegistration.count({ where }),
    ]);

    return { items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async markParticipation(
    actor: AuthenticatedActor,
    activityId: string,
    regId: string,
    dto: MarkActivityParticipationDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const act = await this.prisma.extracurricularActivity.findFirst({
      where: { id: activityId, institutionId, deletedAt: null },
    });
    if (!act) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Activity not found',
      );
    }
    this.assertCanManageActivity(actor, act);

    const reg = await this.prisma.activityRegistration.findFirst({
      where: { id: regId, institutionId, activityId: act.id },
    });
    if (!reg) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Activity registration not found',
      );
    }
    if (reg.status !== 'REGISTERED') {
      throw new DomainException(
        HttpStatus.CONFLICT,
        ErrorCodes.CONFLICT_STATE,
        'Participation can only be marked for REGISTERED participants',
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.activityRegistration.update({
        where: { id: reg.id },
        data: {
          attendanceStatus: dto.attendanceStatus,
          ...(dto.participationRole
            ? { participationRole: dto.participationRole }
            : {}),
          ...(dto.achievementNote !== undefined
            ? { achievementNote: dto.achievementNote?.trim() ?? null }
            : {}),
          ...(dto.certificateNumber !== undefined
            ? { certificateNumber: dto.certificateNumber?.trim() ?? null }
            : {}),
          verifiedByStaffId: actor.staffProfileId,
          verifiedAt: new Date(),
        },
      });

      await this.auditLogs.record(
        {
          institutionId,
          actorUserId: actor.userId,
          actorRole: actor.roles[0] ?? null,
          action: 'ACTIVITY_PARTICIPATION_MARKED',
          entityType: 'ActivityRegistration',
          entityId: row.id,
          newValues: {
            attendanceStatus: row.attendanceStatus,
            participationRole: row.participationRole,
            certificateNumber: row.certificateNumber,
          },
        },
        tx,
      );
      return row;
    });

    return updated;
  }
}

@ApiTags('Extracurricular Activities')
@ApiBearerAuth()
@Controller('activities')
export class ActivitiesController {
  constructor(
    @Inject(ActivitiesService)
    private readonly activitiesService: ActivitiesService,
  ) {}

  @Get()
  @RequirePermissions(PERMISSIONS.ACTIVITY_READ)
  @ApiOperation({ summary: 'List extracurricular activities and events' })
  list(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListActivitiesQueryDto,
  ) {
    return this.activitiesService.list(actor, query);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.ACTIVITY_READ)
  @ApiOperation({ summary: 'Get activity details, poster, and registration status' })
  getById(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.activitiesService.getById(actor, id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.ACTIVITY_MANAGE)
  @ApiOperation({ summary: 'Create extracurricular activity with optional poster' })
  create(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateActivityDto,
  ) {
    return this.activitiesService.create(actor, dto);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.ACTIVITY_MANAGE)
  @ApiOperation({ summary: 'Update activity metadata' })
  update(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateActivityDto,
  ) {
    return this.activitiesService.update(actor, id, dto);
  }

  @Post(':id/status')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.ACTIVITY_MANAGE)
  @ApiOperation({ summary: 'Transition activity lifecycle status' })
  transitionStatus(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: TransitionActivityStatusDto,
  ) {
    return this.activitiesService.transitionStatus(actor, id, dto);
  }

  @Post(':id/register')
  @RequirePermissions(PERMISSIONS.ACTIVITY_REGISTER)
  @ApiOperation({ summary: 'Student registers for activity (atomic capacity/waitlist)' })
  register(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.activitiesService.register(actor, id);
  }

  @Delete(':id/register')
  @RequirePermissions(PERMISSIONS.ACTIVITY_REGISTER)
  @ApiOperation({ summary: 'Cancel registration and atomically promote next waitlisted student' })
  cancelRegistration(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.activitiesService.cancelRegistration(actor, id);
  }

  @Get(':id/registrations')
  @RequirePermissions(PERMISSIONS.ACTIVITY_MANAGE)
  @ApiOperation({ summary: 'List registered and waitlisted students for activity' })
  listRegistrations(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: ListActivityRegistrationsQueryDto,
  ) {
    return this.activitiesService.listRegistrations(actor, id, query);
  }

  @Patch(':id/registrations/:regId/participation')
  @RequirePermissions(PERMISSIONS.ACTIVITY_ATTENDANCE_MARK)
  @ApiOperation({ summary: 'Mark attendance, role, achievement, and certificate number' })
  markParticipation(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('regId', new ParseUUIDPipe()) regId: string,
    @Body() dto: MarkActivityParticipationDto,
  ) {
    return this.activitiesService.markParticipation(actor, id, regId, dto);
  }
}

@Module({
  imports: [AuditLogsModule, OutboxModule, FilesModule],
  controllers: [ActivitiesController],
  providers: [ActivitiesService],
  exports: [ActivitiesService],
})
export class ActivitiesModule {}
