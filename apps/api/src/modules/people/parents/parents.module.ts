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
import {
  ErrorCodes,
  OUTBOX_TOPICS,
  PERMISSIONS,
  QUEUES,
} from '@scaams/constants';
import type { AuthenticatedActor } from '@scaams/shared-types';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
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
import { assertDepartmentScope } from '../../../common/utils/scope.util';
import { generateUuidV7 } from '../../../common/utils/uuid.util';
import { PrismaService } from '../../../infrastructure/database/prisma.module';
import { OutboxWriterService } from '../../../infrastructure/outbox/outbox.module';
import {
  AuditLogsModule,
  AuditLogsService,
} from '../../governance/audit-logs/audit-logs.module';

export type ParentVisibilityFlag =
  | 'canViewAttendance'
  | 'canViewResults'
  | 'canViewAssignments'
  | 'canDownloadSubmissionFiles';

export class ListParentLinksQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  studentProfileId?: string;

  @ApiPropertyOptional({ enum: ['PENDING', 'VERIFIED', 'REVOKED'] })
  @IsOptional()
  @IsEnum(['PENDING', 'VERIFIED', 'REVOKED'])
  verificationStatus?: 'PENDING' | 'VERIFIED' | 'REVOKED';
}

export class CreateParentLinkDto {
  @ApiProperty()
  @IsUUID()
  parentMembershipId!: string;

  @ApiProperty()
  @IsUUID()
  studentProfileId!: string;

  @ApiProperty({ enum: ['FATHER', 'MOTHER', 'LEGAL_GUARDIAN', 'OTHER'] })
  @IsEnum(['FATHER', 'MOTHER', 'LEGAL_GUARDIAN', 'OTHER'])
  relationshipType!: 'FATHER' | 'MOTHER' | 'LEGAL_GUARDIAN' | 'OTHER';

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isPrimaryContact?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  canViewAttendance?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  canViewResults?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  canViewAssignments?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  canDownloadSubmissionFiles?: boolean;
}

export class UpdateParentLinkPermissionsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPrimaryContact?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  canViewAttendance?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  canViewResults?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  canViewAssignments?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  canDownloadSubmissionFiles?: boolean;
}

export class VerifyParentLinkDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(300)
  remarks?: string;
}

export class RevokeParentLinkDto {
  @ApiProperty({ example: 'Guardian custody update requested by parent' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}

const PARENT_LINK_SORT_FIELDS = [
  'createdAt',
  'verificationStatus',
  'verifiedAt',
] as const;

const PARENT_LINK_INCLUDE = {
  parentMembership: {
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
        },
      },
    },
  },
  studentProfile: {
    select: {
      id: true,
      admissionNumber: true,
      homeDepartmentId: true,
      academicStatus: true,
      membership: {
        select: {
          user: {
            select: { firstName: true, lastName: true, email: true },
          },
        },
      },
      enrollments: {
        where: { enrollmentStatus: 'ACTIVE' as const },
        take: 1,
        orderBy: { createdAt: 'desc' as const },
        include: {
          academicTerm: { select: { id: true, name: true } },
          division: { select: { id: true, name: true } },
          divisionBatch: { select: { id: true, code: true, name: true } },
          curriculumSemester: { select: { id: true, code: true, name: true } },
        },
      },
    },
  },
} as const;

@Injectable()
export class ParentsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
    @Inject(OutboxWriterService) private readonly outbox: OutboxWriterService,
  ) {}

  /**
   * Reusable helper for Phase 3 modules to confirm a logged-in parent has a
   * VERIFIED link to `studentProfileId` plus optional granular permission flag.
   */
  async assertParentChildAccess(
    institutionId: string,
    parentMembershipId: string,
    studentProfileId: string,
    requiredPermission?: ParentVisibilityFlag,
  ) {
    const link = await this.prisma.parentStudentLink.findFirst({
      where: {
        institutionId,
        parentMembershipId,
        studentProfileId,
        verificationStatus: 'VERIFIED',
      },
    });
    if (!link) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'No verified parent-student relationship exists for this student',
      );
    }
    if (requiredPermission && !link[requiredPermission]) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        `Parent visibility permission "${requiredPermission}" is disabled for this link`,
      );
    }
    return link;
  }

  async listMyChildren(actor: AuthenticatedActor) {
    if (!actor.roles.includes('PARENT') || !actor.membershipId) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_ROLE,
        'Only active Parent accounts can list linked children',
      );
    }
    const institutionId = actor.activeInstitutionId!;
    const links = await this.prisma.parentStudentLink.findMany({
      where: {
        institutionId,
        parentMembershipId: actor.membershipId,
        verificationStatus: 'VERIFIED',
        studentProfile: { deletedAt: null },
      },
      orderBy: [{ isPrimaryContact: 'desc' }, { verifiedAt: 'desc' }],
      include: PARENT_LINK_INCLUDE,
    });

    return links.map((l) => ({
      linkId: l.id,
      relationshipType: l.relationshipType,
      isPrimaryContact: l.isPrimaryContact,
      verifiedAt: l.verifiedAt,
      studentProfile: l.studentProfile,
      enrollment: l.studentProfile.enrollments[0] ?? null,
      permissions: {
        canViewAttendance: l.canViewAttendance,
        canViewResults: l.canViewResults,
        canViewAssignments: l.canViewAssignments,
        canDownloadSubmissionFiles: l.canDownloadSubmissionFiles,
      },
    }));
  }

  async listLinks(
    actor: AuthenticatedActor,
    query: ListParentLinksQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const isPrincipal = actor.roles.includes('PRINCIPAL');
    const isHod = actor.roles.includes('HOD');
    const isStudent = actor.roles.includes('STUDENT');

    if (!isPrincipal && !isHod && !isStudent) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_ROLE,
        'Parent links registry is restricted to Principal, Department HOD, or linked Student',
      );
    }

    const scopeWhere: Prisma.ParentStudentLinkWhereInput = isPrincipal
      ? {}
      : isHod
        ? {
            studentProfile: {
              homeDepartmentId: { in: actor.headedDepartmentIds },
            },
          }
        : {
            studentProfileId:
              actor.studentProfileId ?? '00000000-0000-0000-0000-000000000000',
          };

    const skip = (query.page - 1) * query.limit;
    const sortBy = resolveSortField(
      query.sortBy,
      PARENT_LINK_SORT_FIELDS,
      'createdAt',
    );

    const where: Prisma.ParentStudentLinkWhereInput = {
      institutionId,
      ...scopeWhere,
      ...(query.studentProfileId
        ? { studentProfileId: query.studentProfileId }
        : {}),
      ...(query.verificationStatus
        ? { verificationStatus: query.verificationStatus }
        : {}),
      ...(query.search
        ? {
            OR: [
              {
                studentProfile: {
                  admissionNumber: { contains: query.search, mode: 'insensitive' },
                },
              },
              {
                parentMembership: {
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

    const [items, totalItems] = await Promise.all([
      this.prisma.parentStudentLink.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { [sortBy]: query.sortOrder },
        include: PARENT_LINK_INCLUDE,
      }),
      this.prisma.parentStudentLink.count({ where }),
    ]);

    return {
      items,
      pagination: buildPaginationMeta(query.page, query.limit, totalItems),
    };
  }

  async createAdminLink(
    actor: AuthenticatedActor,
    dto: CreateParentLinkDto,
  ) {
    if (!actor.roles.includes('PRINCIPAL')) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_ROLE,
        'Only Principal can directly create pre-verified parent links',
      );
    }

    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const [parentMembership, student] = await Promise.all([
          tx.institutionMembership.findFirst({
            where: {
              id: dto.parentMembershipId,
              institutionId,
              status: 'ACTIVE',
            },
          }),
          tx.studentProfile.findFirst({
            where: {
              id: dto.studentProfileId,
              institutionId,
              deletedAt: null,
            },
          }),
        ]);

        if (!parentMembership || !student) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Active parent membership or student profile not found in this institution',
          );
        }

        if (student.membershipId === parentMembership.id) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.SELF_LINK_FORBIDDEN,
            'A student membership cannot be linked as their own parent',
          );
        }

        const existing = await tx.parentStudentLink.findFirst({
          where: {
            institutionId,
            parentMembershipId: parentMembership.id,
            studentProfileId: student.id,
          },
        });
        if (existing) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.DUPLICATE_IDENTIFIER,
            `Parent-student link already exists (status=${existing.verificationStatus})`,
          );
        }

        // Ensure membership carries active PARENT role
        const parentRole = await tx.membershipRole.findFirst({
          where: {
            institutionId,
            membershipId: parentMembership.id,
            role: 'PARENT',
          },
        });
        if (!parentRole) {
          await tx.membershipRole.create({
            data: {
              id: generateUuidV7(),
              institutionId,
              membershipId: parentMembership.id,
              role: 'PARENT',
              isActive: true,
            },
          });
        } else if (!parentRole.isActive) {
          await tx.membershipRole.update({
            where: { id: parentRole.id },
            data: { isActive: true, revokedAt: null },
          });
        }

        try {
          const created = await tx.parentStudentLink.create({
            data: {
              id: generateUuidV7(),
              institutionId,
              parentMembershipId: parentMembership.id,
              studentProfileId: student.id,
              relationshipType: dto.relationshipType,
              isPrimaryContact: dto.isPrimaryContact ?? false,
              canViewAttendance: dto.canViewAttendance ?? true,
              canViewResults: dto.canViewResults ?? true,
              canViewAssignments: dto.canViewAssignments ?? true,
              canDownloadSubmissionFiles:
                dto.canDownloadSubmissionFiles ?? false,
              verificationStatus: 'VERIFIED',
              verificationSource: 'ADMIN_IMPORT',
              createdByUserId: actor.userId,
              verifiedByUserId: actor.userId,
              verifiedAt: new Date(),
            },
            include: PARENT_LINK_INCLUDE,
          });

          await this.auditLogs.record(
            {
              institutionId,
              actorUserId: actor.userId,
              actorRole: 'PRINCIPAL',
              action: 'PARENT_LINK_CREATED',
              entityType: 'ParentStudentLink',
              entityId: created.id,
              newValues: {
                parentMembershipId: parentMembership.id,
                studentProfileId: student.id,
                relationshipType: dto.relationshipType,
                verificationStatus: 'VERIFIED',
              },
            },
            tx,
          );

          return created;
        } catch (err) {
          if (
            err instanceof Error &&
            err.message.includes('cannot be linked as their own parent')
          ) {
            throw new DomainException(
              HttpStatus.UNPROCESSABLE_ENTITY,
              ErrorCodes.SELF_LINK_FORBIDDEN,
              'A student membership cannot be linked as their own parent',
            );
          }
          throw err;
        }
      },
      { institutionId, userId: actor.userId },
    );
  }

  async updatePermissions(
    actor: AuthenticatedActor,
    linkId: string,
    dto: UpdateParentLinkPermissionsDto,
  ) {
    if (!actor.roles.includes('PRINCIPAL')) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_ROLE,
        'Only Principal can modify parent visibility permissions',
      );
    }

    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.parentStudentLink.findFirst({
          where: { id: linkId, institutionId },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Parent-student link not found',
          );
        }
        if (existing.verificationStatus === 'REVOKED') {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.CONFLICT_STATE,
            'Cannot update permissions on a revoked parent link',
          );
        }

        const updated = await tx.parentStudentLink.update({
          where: { id: linkId },
          data: {
            ...(dto.isPrimaryContact !== undefined
              ? { isPrimaryContact: dto.isPrimaryContact }
              : {}),
            ...(dto.canViewAttendance !== undefined
              ? { canViewAttendance: dto.canViewAttendance }
              : {}),
            ...(dto.canViewResults !== undefined
              ? { canViewResults: dto.canViewResults }
              : {}),
            ...(dto.canViewAssignments !== undefined
              ? { canViewAssignments: dto.canViewAssignments }
              : {}),
            ...(dto.canDownloadSubmissionFiles !== undefined
              ? { canDownloadSubmissionFiles: dto.canDownloadSubmissionFiles }
              : {}),
          },
          include: PARENT_LINK_INCLUDE,
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: 'PRINCIPAL',
            action: 'PARENT_LINK_PERMISSIONS_UPDATED',
            entityType: 'ParentStudentLink',
            entityId: linkId,
            oldValues: {
              canViewAttendance: existing.canViewAttendance,
              canViewResults: existing.canViewResults,
              canViewAssignments: existing.canViewAssignments,
              canDownloadSubmissionFiles: existing.canDownloadSubmissionFiles,
            },
            newValues: {
              canViewAttendance: updated.canViewAttendance,
              canViewResults: updated.canViewResults,
              canViewAssignments: updated.canViewAssignments,
              canDownloadSubmissionFiles: updated.canDownloadSubmissionFiles,
            },
          },
          tx,
        );

        return updated;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async verifyLink(
    actor: AuthenticatedActor,
    linkId: string,
    dto: VerifyParentLinkDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.parentStudentLink.findFirst({
          where: { id: linkId, institutionId },
          include: {
            studentProfile: { select: { homeDepartmentId: true } },
          },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Parent-student link not found',
          );
        }

        assertDepartmentScope(actor, [existing.studentProfile.homeDepartmentId]);

        if (existing.verificationStatus === 'REVOKED') {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'Revoked parent links cannot be re-verified directly',
          );
        }
        if (existing.verificationStatus === 'VERIFIED') {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.CONFLICT_STATE,
            'Parent-student link is already verified',
          );
        }

        const verified = await tx.parentStudentLink.update({
          where: { id: linkId },
          data: {
            verificationStatus: 'VERIFIED',
            verificationSource: 'STAFF_VERIFIED',
            verifiedByUserId: actor.userId,
            verifiedAt: new Date(),
          },
          include: PARENT_LINK_INCLUDE,
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'PARENT_LINK_VERIFIED',
            entityType: 'ParentStudentLink',
            entityId: linkId,
            oldValues: { verificationStatus: existing.verificationStatus },
            newValues: {
              verificationStatus: 'VERIFIED',
              remarks: dto.remarks ?? null,
            },
          },
          tx,
        );

        return verified;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async revokeLink(
    actor: AuthenticatedActor,
    linkId: string,
    dto: RevokeParentLinkDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const [existing, actorUser] = await Promise.all([
          tx.parentStudentLink.findFirst({
            where: { id: linkId, institutionId },
            include: {
              studentProfile: {
                select: { homeDepartmentId: true, admissionNumber: true },
              },
              parentMembership: {
                include: {
                  user: { select: { email: true, firstName: true } },
                },
              },
            },
          }),
          tx.user.findUnique({
            where: { id: actor.userId },
            select: { firstName: true, lastName: true, email: true },
          }),
        ]);

        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Parent-student link not found',
          );
        }

        assertDepartmentScope(actor, [existing.studentProfile.homeDepartmentId]);

        if (existing.verificationStatus === 'REVOKED') {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.CONFLICT_STATE,
            'Parent-student link is already revoked',
          );
        }

        const actorRole = actor.roles.includes('PRINCIPAL')
          ? 'PRINCIPAL'
          : (actor.roles[0] ?? 'HOD');
        const snapshot = actorUser
          ? `${actorUser.firstName} ${actorUser.lastName} (${actorUser.email ?? actor.userId}) [${actorRole}]`.slice(
              0,
              200,
            )
          : `${actor.userId} [${actorRole}]`;

        const revokedAt = new Date();
        await tx.parentStudentLink.update({
          where: { id: linkId },
          data: {
            verificationStatus: 'REVOKED',
            revokedByUserId: actor.userId,
            revokedBySnapshot: snapshot,
            revokedAt,
            revocationReason: dto.reason,
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole,
            action: 'PARENT_LINK_REVOKED',
            entityType: 'ParentStudentLink',
            entityId: linkId,
            oldValues: { verificationStatus: existing.verificationStatus },
            newValues: {
              verificationStatus: 'REVOKED',
              revokedBySnapshot: snapshot,
              revocationReason: dto.reason,
            },
          },
          tx,
        );

        const parentEmail = existing.parentMembership.user.email;
        if (parentEmail) {
          await this.outbox.enqueue(tx, {
            institutionId,
            aggregateType: 'ParentStudentLink',
            aggregateId: linkId,
            eventType: OUTBOX_TOPICS.AUTH_SECURITY_ALERT,
            queueName: QUEUES.NOTIFICATIONS,
            idempotencyKey: `parent_link.revoked:${linkId}`,
            payload: {
              toEmail: parentEmail,
              subject: 'SCAAMS Parent Access Revoked',
              text: `Hello ${existing.parentMembership.user.firstName}, your parent link for student ${existing.studentProfile.admissionNumber} has been revoked (${dto.reason}).`,
            },
          });
        }

        return {
          verificationStatus: 'REVOKED' as const,
          revokedAt,
          revokedBySnapshot: snapshot,
        };
      },
      { institutionId, userId: actor.userId },
    );
  }
}

@ApiTags('Parents & Guardian Links')
@ApiBearerAuth()
@Controller()
export class ParentsController {
  constructor(
    @Inject(ParentsService) private readonly service: ParentsService,
  ) {}

  @Get('parents/children')
  @RequirePermissions(PERMISSIONS.PARENT_CHILDREN_READ)
  @ApiOperation({
    summary:
      'List VERIFIED linked children and visibility permissions for logged-in Parent',
  })
  listMyChildren(@CurrentUser() actor: AuthenticatedActor) {
    return this.service.listMyChildren(actor);
  }

  @Get('parent-links')
  @RequirePermissions(PERMISSIONS.STUDENT_READ)
  @ApiOperation({
    summary: 'List parent-student links (Principal all, HOD dept, Student self)',
  })
  listLinks(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListParentLinksQueryDto,
  ) {
    return this.service.listLinks(actor, query);
  }

  @Post('parent-links')
  @RequirePermissions(PERMISSIONS.PARENT_LINK_MANAGE)
  @ApiOperation({
    summary: 'Admin-import pre-verified parent-student link (Principal only)',
  })
  createAdminLink(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateParentLinkDto,
  ) {
    return this.service.createAdminLink(actor, dto);
  }

  @Patch('parent-links/:id/permissions')
  @RequirePermissions(PERMISSIONS.PARENT_LINK_MANAGE)
  @ApiOperation({ summary: 'Update parent visibility permission toggles' })
  updatePermissions(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateParentLinkPermissionsDto,
  ) {
    return this.service.updatePermissions(actor, id, dto);
  }

  @Post('parent-links/:id/verify')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.PARENT_LINK_MANAGE)
  @ApiOperation({ summary: 'Staff-verify pending parent-student link' })
  verifyLink(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: VerifyParentLinkDto,
  ) {
    return this.service.verifyLink(actor, id, dto);
  }

  @Post('parent-links/:id/revoke')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.PARENT_LINK_MANAGE)
  @ApiOperation({
    summary: 'Revoke parent access while persisting immutable revocation snapshot & reason',
  })
  revokeLink(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: RevokeParentLinkDto,
  ) {
    return this.service.revokeLink(actor, id, dto);
  }
}

@Module({
  imports: [AuditLogsModule],
  controllers: [ParentsController],
  providers: [ParentsService],
  exports: [ParentsService],
})
export class ParentsModule {}
