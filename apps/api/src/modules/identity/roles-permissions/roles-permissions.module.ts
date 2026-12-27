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
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import {
  type InstitutionRoleName,
  PERMISSIONS,
  PLATFORM_ADMIN_PERMISSIONS,
  type PlatformRoleName,
  ROLE_DEFAULT_PERMISSIONS,
  resolveEffectivePermissions,
} from '@scaams/constants';
import type { AuthenticatedActor, ClientPlatformName } from '@scaams/shared-types';
import { IsEnum } from 'class-validator';
import {
  CurrentUser,
  InstitutionOptional,
  RequirePermissions,
} from '../../../common/decorators';
import { DomainException } from '../../../common/exceptions/domain.exception';
import { generateUuidV7 } from '../../../common/utils/uuid.util';
import { ErrorCodes } from '@scaams/constants';
import { PrismaService } from '../../../infrastructure/database/prisma.module';
import {
  AuditLogsModule,
  AuditLogsService,
} from '../../governance/audit-logs/audit-logs.module';

export const STAFF_REQUIRED_ROLES: InstitutionRoleName[] = [
  'TEACHER',
  'HOD',
  'PRINCIPAL',
];

export class AssignMembershipRoleDto {
  @ApiProperty({ enum: ['STUDENT', 'PARENT', 'TEACHER', 'HOD', 'PRINCIPAL'] })
  @IsEnum(['STUDENT', 'PARENT', 'TEACHER', 'HOD', 'PRINCIPAL'])
  role!: InstitutionRoleName;
}

@Injectable()
export class RolesPermissionsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
  ) {}

  async buildAuthenticatedActor(params: {
    userId: string;
    email: string | null;
    sessionId: string;
    tokenFamilyId: string;
    platform: ClientPlatformName;
    activeInstitutionId: string | null;
    mfaVerified: boolean;
    tokenVersion: number;
  }): Promise<AuthenticatedActor> {
    const platformAssignments = await this.prisma.platformRoleAssignment.findMany({
      where: {
        userId: params.userId,
        isActive: true,
        revokedAt: null,
      },
      select: { role: true },
    });
    const platformRoles = platformAssignments.map(
      (p) => p.role as PlatformRoleName,
    );

    let membershipId: string | null = null;
    let roles: InstitutionRoleName[] = [];
    let headedDepartmentIds: string[] = [];
    let staffProfileId: string | null = null;
    let studentProfileId: string | null = null;

    if (params.activeInstitutionId) {
      const membership = await this.prisma.institutionMembership.findFirst({
        where: {
          institutionId: params.activeInstitutionId,
          userId: params.userId,
          status: 'ACTIVE',
          deletedAt: null,
          institution: {
            status: 'ACTIVE',
            deletedAt: null,
          },
        },
        include: {
          roles: {
            where: { isActive: true, revokedAt: null },
            select: { role: true },
          },
          staffProfile: {
            select: { id: true, deletedAt: true },
          },
          studentProfile: {
            select: { id: true, deletedAt: true },
          },
        },
      });

      if (membership) {
        membershipId = membership.id;
        roles = membership.roles.map((r) => r.role as InstitutionRoleName);
        if (membership.staffProfile && !membership.staffProfile.deletedAt) {
          staffProfileId = membership.staffProfile.id;
          const depts = await this.prisma.department.findMany({
            where: {
              institutionId: params.activeInstitutionId,
              hodStaffId: staffProfileId,
              deletedAt: null,
            },
            select: { id: true },
          });
          headedDepartmentIds = depts.map((d) => d.id);
        }
        if (membership.studentProfile && !membership.studentProfile.deletedAt) {
          studentProfileId = membership.studentProfile.id;
        }
      }
    }

    const permissions = resolveEffectivePermissions(roles, platformRoles);

    return {
      userId: params.userId,
      email: params.email,
      sessionId: params.sessionId,
      tokenFamilyId: params.tokenFamilyId,
      platform: params.platform,
      activeInstitutionId: params.activeInstitutionId,
      membershipId,
      roles,
      platformRoles,
      permissions,
      headedDepartmentIds,
      staffProfileId,
      studentProfileId,
      mfaVerified: params.mfaVerified,
      tokenVersion: params.tokenVersion,
    };
  }

  getCatalog() {
    return {
      institutionRoles: ROLE_DEFAULT_PERMISSIONS,
      platformRoles: {
        PLATFORM_ADMIN: PLATFORM_ADMIN_PERMISSIONS,
      },
    };
  }

  async listMembershipRoles(institutionId: string, membershipId: string) {
    const membership = await this.prisma.institutionMembership.findFirst({
      where: { id: membershipId, institutionId, deletedAt: null },
      include: {
        roles: { orderBy: { assignedAt: 'desc' } },
      },
    });
    if (!membership) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Institution membership not found',
      );
    }
    return membership.roles;
  }

  async assignRole(
    actor: AuthenticatedActor,
    membershipId: string,
    role: InstitutionRoleName,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const membership = await tx.institutionMembership.findFirst({
          where: { id: membershipId, institutionId, deletedAt: null },
          include: {
            staffProfile: { select: { id: true, deletedAt: true } },
            roles: { where: { role } },
          },
        });
        if (!membership) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Institution membership not found',
          );
        }

        if (
          STAFF_REQUIRED_ROLES.includes(role) &&
          (!membership.staffProfile || membership.staffProfile.deletedAt)
        ) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            `Role ${role} requires an active StaffProfile for this membership`,
          );
        }

        const existing = membership.roles[0];
        if (existing && existing.isActive && !existing.revokedAt) {
          return existing;
        }

        const saved = existing
          ? await tx.membershipRole.update({
              where: { id: existing.id },
              data: {
                isActive: true,
                revokedAt: null,
                assignedByUserId: actor.userId,
                assignedAt: new Date(),
              },
            })
          : await tx.membershipRole.create({
              data: {
                id: generateUuidV7(),
                institutionId,
                membershipId,
                role,
                isActive: true,
                assignedByUserId: actor.userId,
              },
            });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'MEMBERSHIP_ROLE_ASSIGNED',
            entityType: 'MembershipRole',
            entityId: saved.id,
            newValues: { membershipId, role },
          },
          tx,
        );

        return saved;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async revokeRole(
    actor: AuthenticatedActor,
    membershipId: string,
    role: InstitutionRoleName,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const record = await tx.membershipRole.findFirst({
          where: {
            institutionId,
            membershipId,
            role,
            isActive: true,
            revokedAt: null,
          },
        });
        if (!record) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            `Active role ${role} was not found on this membership`,
          );
        }

        if (
          membershipId === actor.membershipId &&
          role === 'PRINCIPAL'
        ) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'A Principal cannot revoke their own PRINCIPAL role',
          );
        }

        const updated = await tx.membershipRole.update({
          where: { id: record.id },
          data: {
            isActive: false,
            revokedAt: new Date(),
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'MEMBERSHIP_ROLE_REVOKED',
            entityType: 'MembershipRole',
            entityId: updated.id,
            oldValues: { membershipId, role, isActive: true },
            newValues: { membershipId, role, isActive: false },
          },
          tx,
        );

        return updated;
      },
      { institutionId, userId: actor.userId },
    );
  }
}

@ApiTags('Roles & Permissions')
@ApiBearerAuth()
@Controller()
export class RolesPermissionsController {
  constructor(
    @Inject(RolesPermissionsService)
    private readonly service: RolesPermissionsService,
  ) {}

  @Get('roles-permissions/me')
  @InstitutionOptional()
  @RequirePermissions(PERMISSIONS.PERMISSIONS_SELF_READ, PERMISSIONS.AUTH_SESSION_SELF)
  @ApiOperation({
    summary: 'Return current user roles, permissions, and headed departments',
  })
  getMyPermissions(@CurrentUser() actor: AuthenticatedActor) {
    return {
      userId: actor.userId,
      activeInstitutionId: actor.activeInstitutionId,
      membershipId: actor.membershipId,
      roles: actor.roles,
      platformRoles: actor.platformRoles,
      permissions: actor.permissions,
      headedDepartmentIds: actor.headedDepartmentIds,
      staffProfileId: actor.staffProfileId,
      studentProfileId: actor.studentProfileId,
    };
  }

  @Get('roles-permissions/catalog')
  @RequirePermissions(PERMISSIONS.ROLE_ASSIGN)
  @ApiOperation({ summary: 'Return canonical permission catalog by role' })
  getCatalog() {
    return this.service.getCatalog();
  }

  @Get('memberships/:membershipId/roles')
  @RequirePermissions(PERMISSIONS.ROLE_ASSIGN)
  @ApiOperation({ summary: 'List assigned roles for a membership' })
  listRoles(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
  ) {
    return this.service.listMembershipRoles(
      actor.activeInstitutionId!,
      membershipId,
    );
  }

  @Post('memberships/:membershipId/roles')
  @RequirePermissions(PERMISSIONS.ROLE_ASSIGN)
  @ApiOperation({ summary: 'Assign an institutional role to a membership' })
  assignRole(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
    @Body() dto: AssignMembershipRoleDto,
  ) {
    return this.service.assignRole(actor, membershipId, dto.role);
  }

  @Delete('memberships/:membershipId/roles/:role')
  @RequirePermissions(PERMISSIONS.ROLE_REVOKE)
  @ApiOperation({ summary: 'Revoke an institutional role from a membership' })
  revokeRole(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
    @Param('role') role: InstitutionRoleName,
  ) {
    if (!['STUDENT', 'PARENT', 'TEACHER', 'HOD', 'PRINCIPAL'].includes(role)) {
      throw new DomainException(
        HttpStatus.BAD_REQUEST,
        ErrorCodes.VALIDATION_ERROR,
        `Invalid institutional role: ${role}`,
      );
    }
    return this.service.revokeRole(actor, membershipId, role);
  }
}

@Module({
  imports: [AuditLogsModule],
  controllers: [RolesPermissionsController],
  providers: [RolesPermissionsService],
  exports: [RolesPermissionsService],
})
export class RolesPermissionsModule {}
