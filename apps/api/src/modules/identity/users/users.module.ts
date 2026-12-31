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
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { ErrorCodes, PERMISSIONS } from '@scaams/constants';
import type { AuthenticatedActor, ClientPlatformName } from '@scaams/shared-types';
import {
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  CurrentUser,
  InstitutionOptional,
  RequirePermissions,
} from '../../../common/decorators';
import { DomainException } from '../../../common/exceptions/domain.exception';
import { generateUuidV7 } from '../../../common/utils/uuid.util';
import { PrismaService } from '../../../infrastructure/database/prisma.module';
import {
  AuditLogsModule,
  AuditLogsService,
} from '../../governance/audit-logs/audit-logs.module';

export class UpdateProfileDto {
  @ApiPropertyOptional({ maxLength: 80 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  firstName?: string;

  @ApiPropertyOptional({ maxLength: 80 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  lastName?: string;

  @ApiPropertyOptional({ maxLength: 20 })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  avatarUrl?: string;
}

export class RegisterDeviceDto {
  @ApiProperty({ maxLength: 128 })
  @IsString()
  @MinLength(4)
  @MaxLength(128)
  deviceIdentifier!: string;

  @ApiProperty({ enum: ['WEB', 'ANDROID', 'IOS'] })
  @IsEnum(['WEB', 'ANDROID', 'IOS'])
  platform!: ClientPlatformName;

  @ApiPropertyOptional({ maxLength: 150 })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  deviceName?: string;

  @ApiPropertyOptional({ maxLength: 30 })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  appVersion?: string;

  @ApiPropertyOptional({ maxLength: 255 })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  pushToken?: string;
}

@Injectable()
export class UsersService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
  ) {}

  async getMe(actor: AuthenticatedActor) {
    const user = await this.prisma.user.findUnique({
      where: { id: actor.userId },
      select: {
        id: true,
        email: true,
        phone: true,
        firstName: true,
        lastName: true,
        avatarUrl: true,
        status: true,
        emailVerifiedAt: true,
        mfaEnabled: true,
        mustChangePassword: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });
    if (!user) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'User not found',
      );
    }

    const memberships = await this.prisma.institutionMembership.findMany({
      where: {
        userId: actor.userId,
        deletedAt: null,
        institution: { deletedAt: null },
      },
      include: {
        institution: {
          select: { id: true, code: true, name: true, status: true, subdomain: true },
        },
        roles: {
          where: { isActive: true, revokedAt: null },
          select: { role: true },
        },
      },
    });

    return {
      ...user,
      activeInstitutionId: actor.activeInstitutionId,
      membershipId: actor.membershipId,
      staffProfileId: actor.staffProfileId,
      studentProfileId: actor.studentProfileId,
      headedDepartmentIds: actor.headedDepartmentIds,
      roles: actor.roles,
      platformRoles: actor.platformRoles,
      permissions: actor.permissions,
      memberships: memberships.map((m) => ({
        membershipId: m.id,
        status: m.status,
        institution: m.institution,
        roles: m.roles.map((r) => r.role),
      })),
    };
  }

  async updateMe(actor: AuthenticatedActor, dto: UpdateProfileDto) {
    const updated = await this.prisma.user.update({
      where: { id: actor.userId },
      data: {
        ...(dto.firstName !== undefined ? { firstName: dto.firstName.trim() } : {}),
        ...(dto.lastName !== undefined ? { lastName: dto.lastName.trim() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
        ...(dto.avatarUrl !== undefined ? { avatarUrl: dto.avatarUrl.trim() } : {}),
      },
      select: {
        id: true,
        email: true,
        phone: true,
        firstName: true,
        lastName: true,
        avatarUrl: true,
        updatedAt: true,
      },
    });

    await this.auditLogs.record({
      institutionId: actor.activeInstitutionId,
      actorUserId: actor.userId,
      actorRole: actor.roles[0] ?? null,
      actorPlatformRole: actor.platformRoles[0] ?? null,
      action: 'USER_PROFILE_UPDATED',
      entityType: 'User',
      entityId: actor.userId,
      newValues: dto as Record<string, unknown>,
    });

    return updated;
  }

  async listDevices(userId: string) {
    return this.prisma.userDevice.findMany({
      where: { userId },
      orderBy: { lastSeenAt: 'desc' },
    });
  }

  async registerDevice(userId: string, dto: RegisterDeviceDto) {
    return this.prisma.userDevice.upsert({
      where: {
        userId_deviceIdentifier: {
          userId,
          deviceIdentifier: dto.deviceIdentifier,
        },
      },
      update: {
        platform: dto.platform,
        deviceName: dto.deviceName,
        appVersion: dto.appVersion,
        pushToken: dto.pushToken,
        lastSeenAt: new Date(),
      },
      create: {
        id: generateUuidV7(),
        userId,
        deviceIdentifier: dto.deviceIdentifier,
        platform: dto.platform,
        deviceName: dto.deviceName ?? null,
        appVersion: dto.appVersion ?? null,
        pushToken: dto.pushToken ?? null,
        isTrusted: true,
      },
    });
  }

  async revokeDevice(actor: AuthenticatedActor, deviceId: string) {
    const device = await this.prisma.userDevice.findFirst({
      where: { id: deviceId, userId: actor.userId },
    });
    if (!device) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Device not found',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.authSession.updateMany({
        where: { userId: actor.userId, deviceId, revokedAt: null },
        data: { revokedAt: new Date(), revocationReason: 'DEVICE_REVOKED' },
      });
      await tx.userDevice.update({
        where: { id: deviceId },
        data: { isTrusted: false, pushToken: null },
      });
      await this.auditLogs.record(
        {
          institutionId: actor.activeInstitutionId,
          actorUserId: actor.userId,
          action: 'USER_DEVICE_REVOKED',
          entityType: 'UserDevice',
          entityId: deviceId,
        },
        tx,
      );
    });

    return { revoked: true, deviceId };
  }
}

@ApiTags('Users & Devices')
@ApiBearerAuth()
@InstitutionOptional()
@Controller()
export class UsersController {
  constructor(
    @Inject(UsersService) private readonly usersService: UsersService,
  ) {}

  @Get('users/me')
  @RequirePermissions(PERMISSIONS.USER_SELF_MANAGE)
  @ApiOperation({ summary: 'Get authenticated user profile and memberships' })
  getMe(@CurrentUser() actor: AuthenticatedActor) {
    return this.usersService.getMe(actor);
  }

  @Patch('users/me')
  @RequirePermissions(PERMISSIONS.USER_SELF_MANAGE)
  @ApiOperation({ summary: 'Update authenticated user profile fields' })
  updateMe(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.usersService.updateMe(actor, dto);
  }

  @Get('devices')
  @RequirePermissions(PERMISSIONS.DEVICE_SELF_MANAGE)
  @ApiOperation({ summary: 'List registered devices for authenticated user' })
  listDevices(@CurrentUser() actor: AuthenticatedActor) {
    return this.usersService.listDevices(actor.userId);
  }

  @Post('devices')
  @RequirePermissions(PERMISSIONS.DEVICE_SELF_MANAGE)
  @ApiOperation({ summary: 'Register or update device metadata and push token' })
  registerDevice(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: RegisterDeviceDto,
  ) {
    return this.usersService.registerDevice(actor.userId, dto);
  }

  @Delete('devices/:deviceId')
  @RequirePermissions(PERMISSIONS.DEVICE_SELF_MANAGE)
  @ApiOperation({ summary: 'Untrust device and revoke its active sessions' })
  revokeDevice(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('deviceId', ParseUUIDPipe) deviceId: string,
  ) {
    return this.usersService.revokeDevice(actor, deviceId);
  }
}

@Module({
  imports: [AuditLogsModule],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
