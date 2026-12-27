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
  OUTBOX_TOPICS,
  PERMISSIONS,
  QUEUES,
} from '@scaams/constants';
import type { AuthenticatedActor } from '@scaams/shared-types';
import { STRONG_PASSWORD_REGEX } from '@scaams/validation';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { AppConfigService } from '../../../common/config/app-config.module';
import {
  CurrentUser,
  Public,
  RequirePermissions,
} from '../../../common/decorators';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import { DomainException } from '../../../common/exceptions/domain.exception';
import {
  hashPasswordArgon2id,
  randomTokenHex,
  sha256Hex,
} from '../../../common/utils/crypto.util';
import { generateUuidV7 } from '../../../common/utils/uuid.util';
import { PrismaService } from '../../../infrastructure/database/prisma.module';
import { OutboxWriterService } from '../../../infrastructure/outbox/outbox.module';
import {
  AuditLogsModule,
  AuditLogsService,
} from '../../governance/audit-logs/audit-logs.module';
import type { Prisma } from '../../../../../../prisma/generated/client';

export class CreateInvitationDto {
  @ApiProperty()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  email!: string;

  @ApiProperty({ enum: ['STUDENT', 'PARENT', 'TEACHER', 'HOD', 'PRINCIPAL'] })
  @IsEnum(['STUDENT', 'PARENT', 'TEACHER', 'HOD', 'PRINCIPAL'])
  intendedRole!: InstitutionRoleName;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  studentProfileId?: string;

  @ApiPropertyOptional({
    enum: ['FATHER', 'MOTHER', 'LEGAL_GUARDIAN', 'OTHER'],
  })
  @IsOptional()
  @IsEnum(['FATHER', 'MOTHER', 'LEGAL_GUARDIAN', 'OTHER'])
  relationshipType?: 'FATHER' | 'MOTHER' | 'LEGAL_GUARDIAN' | 'OTHER';
}

export class UpdateMembershipStatusDto {
  @ApiProperty({ enum: ['ACTIVE', 'SUSPENDED', 'LEFT'] })
  @IsEnum(['ACTIVE', 'SUSPENDED', 'LEFT'])
  status!: 'ACTIVE' | 'SUSPENDED' | 'LEFT';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class AcceptInvitationDto {
  @ApiProperty({ minLength: 32 })
  @IsString()
  @MinLength(32)
  @MaxLength(256)
  token!: string;

  @ApiPropertyOptional({
    description: 'Required when registering a brand-new user account',
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  firstName?: string;

  @ApiPropertyOptional({
    description: 'Required when registering a brand-new user account',
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  lastName?: string;

  @ApiPropertyOptional({
    description: 'Required when registering a brand-new user account',
  })
  @IsOptional()
  @IsString()
  @Matches(STRONG_PASSWORD_REGEX, {
    message:
      'password must be 10-128 chars and include uppercase, lowercase, digit, and symbol',
  })
  password?: string;

  @ApiPropertyOptional({ description: 'Optional employee code for staff accounts' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  employeeCode?: string;

  @ApiPropertyOptional({ description: 'Optional designation for staff accounts' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  designation?: string;

  @ApiPropertyOptional({ description: 'Optional admission number for student onboarding' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  admissionNumber?: string;

  @ApiPropertyOptional({ description: 'Optional home department for student onboarding' })
  @IsOptional()
  @IsUUID()
  homeDepartmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(2000)
  admissionYear?: number;
}

@Injectable()
export class MembershipsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AppConfigService) private readonly config: AppConfigService,
    @Inject(OutboxWriterService) private readonly outbox: OutboxWriterService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
  ) {}

  async listMemberships(actor: AuthenticatedActor, query: PaginationQueryDto) {
    const institutionId = actor.activeInstitutionId!;
    const skip = (query.page - 1) * query.limit;
    const isPrincipal = actor.roles.includes('PRINCIPAL');

    const where: Prisma.InstitutionMembershipWhereInput = {
      institutionId,
      deletedAt: null,
      ...(!isPrincipal
        ? {
            OR: [
              { staffProfile: { departmentId: { in: actor.headedDepartmentIds } } },
              {
                studentProfile: {
                  homeDepartmentId: { in: actor.headedDepartmentIds },
                },
              },
            ],
          }
        : {}),
      ...(query.search
        ? {
            user: {
              OR: [
                { email: { contains: query.search, mode: 'insensitive' } },
                { firstName: { contains: query.search, mode: 'insensitive' } },
                { lastName: { contains: query.search, mode: 'insensitive' } },
              ],
            },
          }
        : {}),
    };

    const [items, totalItems] = await Promise.all([
      this.prisma.institutionMembership.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { createdAt: query.sortOrder },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              status: true,
            },
          },
          roles: {
            where: { isActive: true, revokedAt: null },
            select: { role: true, assignedAt: true },
          },
          staffProfile: {
            select: {
              id: true,
              employeeCode: true,
              designation: true,
              departmentId: true,
            },
          },
          studentProfile: {
            select: {
              id: true,
              admissionNumber: true,
              homeDepartmentId: true,
            },
          },
        },
      }),
      this.prisma.institutionMembership.count({ where }),
    ]);

    const totalPages = Math.max(1, Math.ceil(totalItems / query.limit));
    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        totalItems,
        totalPages,
        hasNextPage: query.page < totalPages,
        hasPreviousPage: query.page > 1,
      },
    };
  }

  async updateMembershipStatus(
    actor: AuthenticatedActor,
    membershipId: string,
    dto: UpdateMembershipStatusDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    if (membershipId === actor.membershipId && dto.status !== 'ACTIVE') {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'You cannot suspend or deactivate your own membership',
      );
    }

    const membership = await this.prisma.institutionMembership.findFirst({
      where: { id: membershipId, institutionId, deletedAt: null },
    });
    if (!membership) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Membership not found',
      );
    }

    return this.prisma.runInTransaction(
      async (tx) => {
        const updated = await tx.institutionMembership.update({
          where: { id: membershipId },
          data: {
            status: dto.status,
            suspendedAt: dto.status === 'SUSPENDED' ? new Date() : null,
          },
        });

        if (dto.status !== 'ACTIVE') {
          await tx.authSession.updateMany({
            where: {
              userId: membership.userId,
              activeInstitutionId: institutionId,
              revokedAt: null,
            },
            data: { revokedAt: new Date(), revocationReason: 'ADMIN_SUSPENDED' },
          });
        }

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'MEMBERSHIP_STATUS_UPDATED',
            entityType: 'InstitutionMembership',
            entityId: membershipId,
            oldValues: { status: membership.status },
            newValues: { status: dto.status },
            reason: dto.reason ?? null,
          },
          tx,
        );

        return updated;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async createInvitation(
    actor: AuthenticatedActor,
    dto: CreateInvitationDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const isPrincipal = actor.roles.includes('PRINCIPAL');

    if (
      !isPrincipal &&
      (dto.intendedRole === 'PRINCIPAL' || dto.intendedRole === 'HOD')
    ) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_ROLE,
        'Only a Principal may invite a Principal or HOD',
      );
    }

    if (
      !isPrincipal &&
      dto.departmentId &&
      !actor.headedDepartmentIds.includes(dto.departmentId)
    ) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'HOD invitations are restricted to headed departments',
      );
    }

    if (
      dto.intendedRole === 'PARENT' &&
      ((dto.studentProfileId && !dto.relationshipType) ||
        (!dto.studentProfileId && dto.relationshipType))
    ) {
      throw new DomainException(
        HttpStatus.BAD_REQUEST,
        ErrorCodes.VALIDATION_ERROR,
        'studentProfileId and relationshipType must both be supplied together for parent invitations',
      );
    }

    if (dto.intendedRole !== 'PARENT' && (dto.studentProfileId || dto.relationshipType)) {
      throw new DomainException(
        HttpStatus.BAD_REQUEST,
        ErrorCodes.VALIDATION_ERROR,
        'studentProfileId and relationshipType are only valid for PARENT invitations',
      );
    }

    // Check active subscription quota for staff / students
    const subscription = await this.prisma.institutionSubscription.findFirst({
      where: {
        institutionId,
        status: { in: ['TRIAL', 'ACTIVE', 'PAST_DUE'] },
      },
      include: { plan: true },
    });
    if (subscription?.plan) {
      if (
        ['PRINCIPAL', 'HOD', 'TEACHER'].includes(dto.intendedRole) &&
        subscription.plan.maxStaff !== null
      ) {
        const staffCount = await this.prisma.staffProfile.count({
          where: { institutionId, deletedAt: null },
        });
        if (staffCount >= subscription.plan.maxStaff) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'Institution staff quota reached under active subscription plan',
          );
        }
      } else if (
        dto.intendedRole === 'STUDENT' &&
        subscription.plan.maxStudents !== null
      ) {
        const studentCount = await this.prisma.studentProfile.count({
          where: { institutionId, deletedAt: null },
        });
        if (studentCount >= subscription.plan.maxStudents) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'Institution student quota reached under active subscription plan',
          );
        }
      }
    }

    const rawToken = randomTokenHex(32);
    const tokenHash = sha256Hex(rawToken);
    const inviteId = generateUuidV7();
    const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);

    const invitation = await this.prisma.runInTransaction(
      async (tx) => {
        const created = await tx.institutionInvitation.create({
          data: {
            id: inviteId,
            institutionId,
            email: dto.email,
            intendedRole: dto.intendedRole,
            departmentId: dto.departmentId ?? null,
            studentProfileId: dto.studentProfileId ?? null,
            relationshipType: dto.relationshipType ?? null,
            tokenHash,
            status: 'PENDING',
            expiresAt,
            invitedByUserId: actor.userId,
          },
        });

        await this.outbox.enqueue(tx, {
          institutionId,
          aggregateType: 'InstitutionInvitation',
          aggregateId: inviteId,
          eventType: OUTBOX_TOPICS.INVITATION_DISPATCH,
          queueName: QUEUES.NOTIFICATIONS,
          idempotencyKey: `invite:${inviteId}`,
          payload: {
            toEmail: dto.email,
            subject: `You are invited to SCAAMS 2.0 as ${dto.intendedRole}`,
            text: `Accept invitation with token: ${rawToken}`,
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'INVITATION_CREATED',
            entityType: 'InstitutionInvitation',
            entityId: inviteId,
            newValues: {
              email: dto.email,
              intendedRole: dto.intendedRole,
              departmentId: dto.departmentId ?? null,
            },
          },
          tx,
        );

        return created;
      },
      { institutionId, userId: actor.userId },
    );

    return {
      ...invitation,
      ...(this.config.nodeEnv !== 'production' ? { tokenPreview: rawToken } : {}),
    };
  }

  async listInvitations(institutionId: string) {
    return this.prisma.institutionInvitation.findMany({
      where: { institutionId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        intendedRole: true,
        departmentId: true,
        status: true,
        expiresAt: true,
        acceptedAt: true,
        revokedAt: true,
        createdAt: true,
      },
    });
  }

  async revokeInvitation(actor: AuthenticatedActor, invitationId: string) {
    const institutionId = actor.activeInstitutionId!;
    const invite = await this.prisma.institutionInvitation.findFirst({
      where: { id: invitationId, institutionId },
    });
    if (!invite) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Invitation not found',
      );
    }
    if (invite.status !== 'PENDING') {
      throw new DomainException(
        HttpStatus.CONFLICT,
        ErrorCodes.CONFLICT_STATE,
        'Only PENDING invitations can be revoked',
      );
    }

    return this.prisma.institutionInvitation.update({
      where: { id: invitationId },
      data: { status: 'REVOKED', revokedAt: new Date() },
    });
  }

  async validateInvitationToken(rawToken: string) {
    const tokenHash = sha256Hex(rawToken);
    const invite = await this.prisma.institutionInvitation.findUnique({
      where: { tokenHash },
      include: {
        institution: {
          select: { id: true, code: true, name: true, status: true, deletedAt: true },
        },
      },
    });
    if (
      !invite ||
      invite.status !== 'PENDING' ||
      invite.expiresAt <= new Date() ||
      invite.institution.status !== 'ACTIVE' ||
      invite.institution.deletedAt !== null
    ) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.TOKEN_INVALID_OR_EXPIRED,
        'Invitation token is invalid or expired',
      );
    }

    const existingUser = invite.email
      ? await this.prisma.user.findFirst({
          where: {
            email: { equals: invite.email, mode: 'insensitive' },
            deletedAt: null,
          },
          select: { id: true },
        })
      : null;

    return {
      valid: true,
      institution: {
        id: invite.institution.id,
        code: invite.institution.code,
        name: invite.institution.name,
      },
      email: invite.email,
      intendedRole: invite.intendedRole,
      requiresNewAccountSetup: !existingUser,
      expiresAt: invite.expiresAt,
    };
  }

  async acceptInvitation(dto: AcceptInvitationDto) {
    const tokenHash = sha256Hex(dto.token);
    const invite = await this.prisma.institutionInvitation.findUnique({
      where: { tokenHash },
      include: { institution: true },
    });
    if (
      !invite ||
      invite.status !== 'PENDING' ||
      invite.expiresAt <= new Date() ||
      invite.institution.status !== 'ACTIVE' ||
      invite.institution.deletedAt !== null
    ) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.TOKEN_INVALID_OR_EXPIRED,
        'Invitation token is invalid or expired',
      );
    }

    const existingUser = invite.email
      ? await this.prisma.user.findFirst({
          where: {
            email: { equals: invite.email, mode: 'insensitive' },
            deletedAt: null,
          },
        })
      : null;

    if (!existingUser) {
      if (!dto.password || !dto.firstName || !dto.lastName) {
        throw new DomainException(
          HttpStatus.BAD_REQUEST,
          ErrorCodes.VALIDATION_ERROR,
          'firstName, lastName, and strong password are required for new accounts',
        );
      }
    }

    const passwordHash =
      !existingUser && dto.password
        ? await hashPasswordArgon2id(dto.password)
        : null;

    return this.prisma.runInTransaction(
      async (tx) => {
        let userId = existingUser?.id;
        if (!userId) {
          userId = generateUuidV7();
          await tx.user.create({
            data: {
              id: userId,
              email: invite.email,
              emailVerifiedAt: new Date(),
              passwordHash: passwordHash!,
              firstName: dto.firstName!.trim(),
              lastName: dto.lastName!.trim(),
              status: 'ACTIVE',
            },
          });
        } else if (existingUser && !existingUser.emailVerifiedAt && invite.email) {
          await tx.user.update({
            where: { id: userId },
            data: { emailVerifiedAt: new Date(), status: 'ACTIVE' },
          });
        }

        let membership = await tx.institutionMembership.findFirst({
          where: {
            institutionId: invite.institutionId,
            userId,
          },
        });
        if (!membership) {
          membership = await tx.institutionMembership.create({
            data: {
              id: generateUuidV7(),
              institutionId: invite.institutionId,
              userId,
              status: 'ACTIVE',
            },
          });
        } else if (membership.status !== 'ACTIVE' || membership.deletedAt) {
          membership = await tx.institutionMembership.update({
            where: { id: membership.id },
            data: { status: 'ACTIVE', deletedAt: null, suspendedAt: null },
          });
        }

        const existingRole = await tx.membershipRole.findFirst({
          where: {
            institutionId: invite.institutionId,
            membershipId: membership.id,
            role: invite.intendedRole,
          },
        });
        if (!existingRole) {
          await tx.membershipRole.create({
            data: {
              id: generateUuidV7(),
              institutionId: invite.institutionId,
              membershipId: membership.id,
              role: invite.intendedRole,
              isActive: true,
              assignedByUserId: invite.invitedByUserId,
            },
          });
        } else if (!existingRole.isActive || existingRole.revokedAt) {
          await tx.membershipRole.update({
            where: { id: existingRole.id },
            data: { isActive: true, revokedAt: null },
          });
        }

        if (['PRINCIPAL', 'HOD', 'TEACHER'].includes(invite.intendedRole)) {
          const existingStaff = await tx.staffProfile.findFirst({
            where: {
              institutionId: invite.institutionId,
              membershipId: membership.id,
              deletedAt: null,
            },
          });
          if (!existingStaff) {
            await tx.staffProfile.create({
              data: {
                id: generateUuidV7(),
                institutionId: invite.institutionId,
                membershipId: membership.id,
                departmentId: invite.departmentId ?? null,
                employeeCode:
                  dto.employeeCode?.trim() ||
                  `EMP-${userId.slice(0, 8).toUpperCase()}`,
                designation:
                  dto.designation?.trim() ||
                  (invite.intendedRole === 'PRINCIPAL'
                    ? 'Principal'
                    : invite.intendedRole === 'HOD'
                      ? 'Head of Department'
                      : 'Assistant Professor'),
              },
            });
          }
        } else if (
          invite.intendedRole === 'STUDENT' &&
          dto.admissionNumber &&
          (dto.homeDepartmentId ?? invite.departmentId)
        ) {
          const existingStudent = await tx.studentProfile.findFirst({
            where: {
              institutionId: invite.institutionId,
              membershipId: membership.id,
              deletedAt: null,
            },
          });
          if (!existingStudent) {
            await tx.studentProfile.create({
              data: {
                id: generateUuidV7(),
                institutionId: invite.institutionId,
                membershipId: membership.id,
                homeDepartmentId:
                  dto.homeDepartmentId ?? invite.departmentId!,
                admissionNumber: dto.admissionNumber.trim(),
                admissionYear:
                  dto.admissionYear ?? new Date().getUTCFullYear(),
              },
            });
          }
        } else if (
          invite.intendedRole === 'PARENT' &&
          invite.studentProfileId &&
          invite.relationshipType
        ) {
          const existingLink = await tx.parentStudentLink.findFirst({
            where: {
              institutionId: invite.institutionId,
              parentMembershipId: membership.id,
              studentProfileId: invite.studentProfileId,
            },
          });
          if (!existingLink) {
            await tx.parentStudentLink.create({
              data: {
                id: generateUuidV7(),
                institutionId: invite.institutionId,
                parentMembershipId: membership.id,
                studentProfileId: invite.studentProfileId,
                relationshipType: invite.relationshipType,
                verificationStatus: 'VERIFIED',
                verificationSource: 'INVITATION_CODE',
                invitationId: invite.id,
                createdByUserId: invite.invitedByUserId,
                verifiedByUserId: invite.invitedByUserId,
                verifiedAt: new Date(),
              },
            });
          }
        }

        await tx.institutionInvitation.update({
          where: { id: invite.id },
          data: {
            status: 'ACCEPTED',
            acceptedByUserId: userId,
            acceptedAt: new Date(),
          },
        });

        await this.auditLogs.record(
          {
            institutionId: invite.institutionId,
            actorUserId: userId,
            actorRole: invite.intendedRole as InstitutionRoleName,
            action: 'INVITATION_ACCEPTED',
            entityType: 'InstitutionInvitation',
            entityId: invite.id,
            newValues: {
              membershipId: membership.id,
              intendedRole: invite.intendedRole,
            },
          },
          tx,
        );

        return {
          accepted: true,
          institutionId: invite.institutionId,
          membershipId: membership.id,
          userId,
          role: invite.intendedRole,
        };
      },
      { institutionId: invite.institutionId },
    );
  }
}

@ApiTags('Memberships & Invitations')
@Controller()
export class MembershipsController {
  constructor(
    @Inject(MembershipsService) private readonly service: MembershipsService,
  ) {}

  @Get('memberships')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.MEMBERSHIP_READ)
  @ApiOperation({ summary: 'List active and suspended institutional memberships' })
  listMemberships(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: PaginationQueryDto,
  ) {
    return this.service.listMemberships(actor, query);
  }

  @Patch('memberships/:id/status')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.MEMBERSHIP_SUSPEND)
  @ApiOperation({ summary: 'Suspend or reactivate an institutional membership' })
  updateStatus(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMembershipStatusDto,
  ) {
    return this.service.updateMembershipStatus(actor, id, dto);
  }

  @Get('invitations')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.INVITATION_MANAGE)
  @ApiOperation({ summary: 'List institution invitations' })
  listInvitations(@CurrentUser() actor: AuthenticatedActor) {
    return this.service.listInvitations(actor.activeInstitutionId!);
  }

  @Post('invitations')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.INVITATION_MANAGE)
  @ApiOperation({ summary: 'Create and dispatch an institutional onboarding invitation' })
  createInvitation(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateInvitationDto,
  ) {
    return this.service.createInvitation(actor, dto);
  }

  @Delete('invitations/:id')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.INVITATION_MANAGE)
  @ApiOperation({ summary: 'Revoke a pending invitation' })
  revokeInvitation(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.revokeInvitation(actor, id);
  }

  @Public()
  @Get('invitations/validate')
  @ApiOperation({ summary: 'Validate an onboarding invitation token before activation' })
  validateInvitation(@Query('token') token: string) {
    return this.service.validateInvitationToken(token ?? '');
  }

  @Public()
  @Post('invitations/accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Accept invitation, onboard user account, membership, and role profile' })
  acceptInvitation(@Body() dto: AcceptInvitationDto) {
    return this.service.acceptInvitation(dto);
  }
}

@Module({
  imports: [AuditLogsModule],
  controllers: [MembershipsController],
  providers: [MembershipsService],
  exports: [MembershipsService],
})
export class MembershipsModule {}
