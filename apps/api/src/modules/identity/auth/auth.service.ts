import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ErrorCodes,
  OUTBOX_TOPICS,
  QUEUES,
} from '@scaams/constants';
import type {
  AuthenticatedActor,
  ClientPlatformName,
} from '@scaams/shared-types';
import { AppConfigService } from '../../../common/config/app-config.module';
import { DomainException } from '../../../common/exceptions/domain.exception';
import type { AccessTokenPayload } from '../../../common/guards/guards.module';
import {
  hashPasswordArgon2id,
  randomTokenHex,
  sha256Hex,
  verifyPasswordArgon2id,
} from '../../../common/utils/crypto.util';
import { generateUuidV7 } from '../../../common/utils/uuid.util';
import { PrismaService } from '../../../infrastructure/database/prisma.module';
import { OutboxWriterService } from '../../../infrastructure/outbox/outbox.module';
import {
  RateLimitService,
  RedisService,
} from '../../../infrastructure/redis/redis.module';
import { AuditLogsService } from '../../governance/audit-logs/audit-logs.module';
import { RolesPermissionsService } from '../roles-permissions/roles-permissions.module';
import type {
  ChangePasswordDto,
  LoginDto,
  MfaChallengeDto,
  ResetPasswordDto,
} from './auth.dto';
import { MfaService } from './mfa.service';

// Precomputed valid Argon2id digest used to equalize timing when login email does not exist
const DUMMY_ARGON2_HASH =
  '$argon2id$v=19$m=65536,t=3,p=1$aaaaaaaaaaaaaaaaaaaaaa$bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';

const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;
const ACCESS_TOKEN_TTL_SECONDS = 900;

export interface RequestMetaInfo {
  ipAddress: string | null;
  userAgent: string | null;
}

export interface SessionIssueResult {
  mfaRequired: false;
  user: {
    id: string;
    email: string | null;
    firstName: string;
    lastName: string;
    mustChangePassword: boolean;
    mfaEnabled: boolean;
  };
  activeInstitutionId: string | null;
  memberships: Array<{
    membershipId: string;
    institutionId: string;
    institutionCode: string;
    institutionName: string;
    roles: string[];
  }>;
  roles: string[];
  platformRoles: string[];
  permissions: string[];
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
  sessionId: string;
  expiresAt: string;
  platform: ClientPlatformName;
}

export interface MfaPendingResult {
  mfaRequired: true;
  mfaChallengeToken: string;
  expiresAt: string;
}

function normalizeIp(ip: string | null | undefined): string | null {
  if (!ip) return null;
  const trimmed = ip.trim();
  if (!trimmed) return null;
  return trimmed.startsWith('::ffff:') ? trimmed.slice(7) : trimmed;
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(RateLimitService) private readonly rateLimit: RateLimitService,
    @Inject(JwtService) private readonly jwtService: JwtService,
    @Inject(AppConfigService) private readonly config: AppConfigService,
    @Inject(OutboxWriterService) private readonly outbox: OutboxWriterService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
    @Inject(RolesPermissionsService)
    private readonly rolesPermissions: RolesPermissionsService,
    @Inject(MfaService) private readonly mfaService: MfaService,
  ) {}

  private computeRefreshExpiry(platform: ClientPlatformName): Date {
    const days =
      platform === 'WEB'
        ? this.config.jwt.refreshTtlWebDays
        : this.config.jwt.refreshTtlMobileDays;
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }

  private async signAccessJwt(params: {
    userId: string;
    sessionId: string;
    tokenFamilyId: string;
    activeInstitutionId: string | null;
    platform: ClientPlatformName;
    mfaVerified: boolean;
  }): Promise<string> {
    const payload: AccessTokenPayload = {
      sub: params.userId,
      sid: params.sessionId,
      fid: params.tokenFamilyId,
      jti: generateUuidV7(),
      instId: params.activeInstitutionId,
      platform: params.platform,
      mfa: params.mfaVerified,
      tv: 1,
    };
    return this.jwtService.signAsync(payload, {
      secret: this.config.jwt.accessSecret,
      expiresIn: this.config.jwt.accessTtl as any,
    });
  }

  private async resolveActiveMemberships(userId: string) {
    return this.prisma.institutionMembership.findMany({
      where: {
        userId,
        status: 'ACTIVE',
        deletedAt: null,
        institution: {
          status: 'ACTIVE',
          deletedAt: null,
        },
      },
      include: {
        institution: {
          select: { id: true, code: true, name: true, status: true },
        },
        roles: {
          where: { isActive: true, revokedAt: null },
          select: { role: true },
        },
      },
      orderBy: { joinedAt: 'asc' },
    });
  }

  private pickInitialInstitutionId(
    requestedId: string | undefined,
    memberships: Awaited<ReturnType<AuthService['resolveActiveMemberships']>>,
  ): string | null {
    if (requestedId) {
      const match = memberships.find((m) => m.institutionId === requestedId);
      if (!match) {
        throw new DomainException(
          HttpStatus.FORBIDDEN,
          ErrorCodes.NO_ACTIVE_MEMBERSHIP,
          'You do not have an active membership in the requested institution',
        );
      }
      return match.institutionId;
    }
    if (memberships.length >= 1) {
      return memberships[0].institutionId;
    }
    return null;
  }

  private async createSessionForUser(params: {
    user: {
      id: string;
      email: string | null;
      firstName: string;
      lastName: string;
      mustChangePassword: boolean;
      mfaEnabled: boolean;
    };
    platform: ClientPlatformName;
    deviceIdentifier?: string;
    deviceName?: string;
    appVersion?: string;
    requestedInstitutionId?: string;
    mfaVerified: boolean;
    meta: RequestMetaInfo;
  }): Promise<SessionIssueResult> {
    const memberships = await this.resolveActiveMemberships(params.user.id);
    const activeInstitutionId = this.pickInitialInstitutionId(
      params.requestedInstitutionId,
      memberships,
    );

    const rawRefreshToken = randomTokenHex(48);
    const refreshTokenHash = sha256Hex(rawRefreshToken);
    const csrfToken = randomTokenHex(24);
    const sessionId = generateUuidV7();
    const tokenFamilyId = generateUuidV7();
    const expiresAt = this.computeRefreshExpiry(params.platform);

    await this.prisma.$transaction(async (tx) => {
      let deviceId: string | null = null;
      if (params.deviceIdentifier) {
        const device = await tx.userDevice.upsert({
          where: {
            userId_deviceIdentifier: {
              userId: params.user.id,
              deviceIdentifier: params.deviceIdentifier,
            },
          },
          update: {
            platform: params.platform,
            deviceName: params.deviceName ?? undefined,
            appVersion: params.appVersion ?? undefined,
            lastSeenAt: new Date(),
          },
          create: {
            id: generateUuidV7(),
            userId: params.user.id,
            deviceIdentifier: params.deviceIdentifier,
            platform: params.platform,
            deviceName: params.deviceName ?? null,
            appVersion: params.appVersion ?? null,
            isTrusted: true,
          },
        });
        deviceId = device.id;
      }

      await tx.authSession.create({
        data: {
          id: sessionId,
          userId: params.user.id,
          activeInstitutionId,
          deviceId,
          tokenFamilyId,
          refreshTokenHash,
          platform: params.platform,
          userAgent: params.meta.userAgent,
          ipAddress: normalizeIp(params.meta.ipAddress),
          mfaVerifiedAt: params.mfaVerified ? new Date() : null,
          expiresAt,
          lastUsedAt: new Date(),
        },
      });

      await this.auditLogs.record(
        {
          institutionId: activeInstitutionId,
          actorUserId: params.user.id,
          action: 'AUTH_LOGIN_SUCCESS',
          entityType: 'AuthSession',
          entityId: sessionId,
          newValues: {
            platform: params.platform,
            activeInstitutionId,
            mfaVerified: params.mfaVerified,
          },
          ipAddress: normalizeIp(params.meta.ipAddress),
          userAgent: params.meta.userAgent,
        },
        tx,
      );
    });

    const actor = await this.rolesPermissions.buildAuthenticatedActor({
      userId: params.user.id,
      email: params.user.email,
      sessionId,
      tokenFamilyId,
      platform: params.platform,
      activeInstitutionId,
      mfaVerified: params.mfaVerified,
      tokenVersion: 1,
    });

    const accessToken = await this.signAccessJwt({
      userId: params.user.id,
      sessionId,
      tokenFamilyId,
      activeInstitutionId,
      platform: params.platform,
      mfaVerified: params.mfaVerified,
    });

    return {
      mfaRequired: false,
      user: {
        id: params.user.id,
        email: params.user.email,
        firstName: params.user.firstName,
        lastName: params.user.lastName,
        mustChangePassword: params.user.mustChangePassword,
        mfaEnabled: params.user.mfaEnabled,
      },
      activeInstitutionId,
      memberships: memberships.map((m) => ({
        membershipId: m.id,
        institutionId: m.institution.id,
        institutionCode: m.institution.code,
        institutionName: m.institution.name,
        roles: m.roles.map((r) => r.role),
      })),
      roles: actor.roles,
      platformRoles: actor.platformRoles,
      permissions: actor.permissions,
      accessToken,
      refreshToken: rawRefreshToken,
      csrfToken,
      sessionId,
      expiresAt: expiresAt.toISOString(),
      platform: params.platform,
    };
  }

  async login(
    dto: LoginDto,
    meta: RequestMetaInfo,
  ): Promise<SessionIssueResult | MfaPendingResult> {
    const email = dto.email.trim().toLowerCase();
    const ipKey = normalizeIp(meta.ipAddress) ?? 'unknown';

    await this.rateLimit.assertWithinLimit({
      bucketKey: `login:${ipKey}:${sha256Hex(email).slice(0, 16)}`,
      limit: 10,
      windowSeconds: 60,
      message: 'Too many login attempts. Please wait a minute and retry.',
    });

    const user = await this.prisma.user.findFirst({
      where: {
        email: { equals: email, mode: 'insensitive' },
        deletedAt: null,
      },
    });

    if (!user) {
      await verifyPasswordArgon2id(DUMMY_ARGON2_HASH, dto.password);
      throw new DomainException(
        HttpStatus.UNAUTHORIZED,
        ErrorCodes.INVALID_CREDENTIALS,
        'Invalid email or password',
      );
    }

    if (user.status === 'PENDING_VERIFICATION') {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.EMAIL_UNVERIFIED,
        'Please verify your email address before signing in',
      );
    }

    if (user.status === 'DEACTIVATED') {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.ACCOUNT_LOCKED,
        'Account has been deactivated',
      );
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.ACCOUNT_LOCKED,
        'Account temporarily locked due to repeated failed login attempts',
      );
    }

    const passwordMatches = await verifyPasswordArgon2id(
      user.passwordHash,
      dto.password,
    );
    if (!passwordMatches) {
      const nextAttempts = user.failedLoginAttempts + 1;
      const shouldLock = nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS;
      const lockedUntil = shouldLock
        ? new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000)
        : null;

      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: nextAttempts,
          ...(shouldLock ? { status: 'LOCKED', lockedUntil } : {}),
        },
      });

      await this.auditLogs.record({
        actorUserId: user.id,
        action: shouldLock ? 'AUTH_ACCOUNT_LOCKED' : 'AUTH_LOGIN_FAILED',
        entityType: 'User',
        entityId: user.id,
        newValues: { failedLoginAttempts: nextAttempts },
        ipAddress: ipKey,
        userAgent: meta.userAgent,
      });

      throw new DomainException(
        HttpStatus.UNAUTHORIZED,
        ErrorCodes.INVALID_CREDENTIALS,
        'Invalid email or password',
      );
    }

    // Unlock cleanly if prior lock expired
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        status: 'ACTIVE',
        lastLoginAt: new Date(),
      },
    });

    if (user.mfaEnabled) {
      const rawChallenge = randomTokenHex(32);
      const challengeHash = sha256Hex(rawChallenge);
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
      await this.prisma.authSecurityToken.create({
        data: {
          id: generateUuidV7(),
          userId: user.id,
          tokenType: 'MFA_CHALLENGE',
          tokenHash: challengeHash,
          targetIdentifier: dto.platform,
          expiresAt,
          requestedIp: ipKey === 'unknown' ? null : ipKey,
        },
      });
      return {
        mfaRequired: true,
        mfaChallengeToken: rawChallenge,
        expiresAt: expiresAt.toISOString(),
      };
    }

    return this.createSessionForUser({
      user,
      platform: dto.platform,
      deviceIdentifier: dto.deviceIdentifier,
      deviceName: dto.deviceName,
      appVersion: dto.appVersion,
      requestedInstitutionId: dto.institutionId,
      mfaVerified: false,
      meta,
    });
  }

  async completeMfaChallenge(
    dto: MfaChallengeDto,
    meta: RequestMetaInfo,
  ): Promise<SessionIssueResult> {
    const tokenHash = sha256Hex(dto.mfaChallengeToken);
    const challenge = await this.prisma.authSecurityToken.findFirst({
      where: {
        tokenHash,
        tokenType: 'MFA_CHALLENGE',
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      include: { user: true },
    });

    if (!challenge || !challenge.user || challenge.user.deletedAt) {
      throw new DomainException(
        HttpStatus.UNAUTHORIZED,
        ErrorCodes.TOKEN_INVALID_OR_EXPIRED,
        'MFA challenge token is invalid or expired',
      );
    }

    await this.mfaService.verifyChallengeFactor({
      userId: challenge.userId,
      totpCode: dto.totpCode,
      backupCode: dto.backupCode,
    });

    await this.prisma.authSecurityToken.update({
      where: { id: challenge.id },
      data: { consumedAt: new Date() },
    });

    const platform =
      dto.platform ??
      ((challenge.targetIdentifier as ClientPlatformName | null) ?? 'WEB');

    return this.createSessionForUser({
      user: challenge.user,
      platform,
      deviceIdentifier: dto.deviceIdentifier,
      deviceName: dto.deviceName,
      requestedInstitutionId: dto.institutionId,
      mfaVerified: true,
      meta,
    });
  }

  async refresh(
    rawRefreshToken: string | undefined,
    meta: RequestMetaInfo,
  ): Promise<{
    accessToken: string;
    refreshToken: string;
    csrfToken: string;
    platform: ClientPlatformName;
    expiresAt: string;
  }> {
    if (!rawRefreshToken) {
      throw new DomainException(
        HttpStatus.UNAUTHORIZED,
        ErrorCodes.AUTH_REQUIRED,
        'Refresh token is required',
      );
    }

    const tokenHash = sha256Hex(rawRefreshToken);
    const existing = await this.prisma.authSession.findUnique({
      where: { refreshTokenHash: tokenHash },
      include: { user: true },
    });

    if (!existing) {
      throw new DomainException(
        HttpStatus.UNAUTHORIZED,
        ErrorCodes.SESSION_REVOKED,
        'Invalid refresh token',
      );
    }

    // Reuse detection: replay of an already ROTATED token compromises the entire family
    if (existing.revokedAt !== null) {
      if (existing.revocationReason !== 'ROTATED') {
        throw new DomainException(
          HttpStatus.UNAUTHORIZED,
          ErrorCodes.SESSION_REVOKED,
          'Refresh session has already been revoked',
        );
      }

      await this.prisma.$transaction(async (tx) => {
        await tx.authSession.updateMany({
          where: {
            tokenFamilyId: existing.tokenFamilyId,
            revokedAt: null,
          },
          data: {
            revokedAt: new Date(),
            revocationReason: 'TOKEN_REUSE_DETECTED',
          },
        });
        await this.auditLogs.record(
          {
            institutionId: existing.activeInstitutionId,
            actorUserId: existing.userId,
            action: 'SECURITY_REFRESH_REUSE_DETECTED',
            entityType: 'AuthSession',
            entityId: existing.id,
            newValues: { tokenFamilyId: existing.tokenFamilyId },
            ipAddress: normalizeIp(meta.ipAddress),
            userAgent: meta.userAgent,
          },
          tx,
        );
        if (existing.user?.email) {
          await this.outbox.enqueue(tx, {
            institutionId: existing.activeInstitutionId,
            aggregateType: 'AuthSession',
            aggregateId: existing.id,
            eventType: OUTBOX_TOPICS.AUTH_SECURITY_ALERT,
            queueName: QUEUES.NOTIFICATIONS,
            idempotencyKey: `reuse-alert:${existing.id}`,
            payload: {
              toEmail: existing.user.email,
              subject: 'SCAAMS Security Alert: Suspicious session activity',
              text: 'A previously rotated session token was replayed. All sessions in that family were revoked.',
            },
          });
        }
      });

      throw new DomainException(
        HttpStatus.UNAUTHORIZED,
        ErrorCodes.TOKEN_REUSE_DETECTED,
        'Refresh token reuse detected. Session family revoked.',
      );
    }

    if (
      existing.expiresAt <= new Date() ||
      !existing.user ||
      existing.user.deletedAt !== null ||
      existing.user.status !== 'ACTIVE'
    ) {
      await this.prisma.authSession.update({
        where: { id: existing.id },
        data: { revokedAt: new Date(), revocationReason: 'EXPIRED' },
      });
      throw new DomainException(
        HttpStatus.UNAUTHORIZED,
        ErrorCodes.TOKEN_EXPIRED,
        'Refresh token has expired or account is inactive',
      );
    }

    const platform = existing.platform as ClientPlatformName;
    const nextRefresh = randomTokenHex(48);
    const nextRefreshHash = sha256Hex(nextRefresh);
    const nextSessionId = generateUuidV7();
    const nextExpiry = this.computeRefreshExpiry(platform);
    const csrfToken = randomTokenHex(24);

    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.authSession.updateMany({
        where: { id: existing.id, revokedAt: null },
        data: { revokedAt: new Date(), revocationReason: 'ROTATED' },
      });
      if (updated.count === 0) {
        throw new DomainException(
          HttpStatus.UNAUTHORIZED,
          ErrorCodes.TOKEN_REUSE_DETECTED,
          'Concurrent refresh collision detected',
        );
      }

      await tx.authSession.create({
        data: {
          id: nextSessionId,
          userId: existing.userId,
          activeInstitutionId: existing.activeInstitutionId,
          deviceId: existing.deviceId,
          tokenFamilyId: existing.tokenFamilyId,
          parentSessionId: existing.id,
          refreshTokenHash: nextRefreshHash,
          platform: existing.platform,
          userAgent: meta.userAgent ?? existing.userAgent,
          ipAddress: normalizeIp(meta.ipAddress) ?? existing.ipAddress,
          mfaVerifiedAt: existing.mfaVerifiedAt,
          expiresAt: nextExpiry,
          lastUsedAt: new Date(),
        },
      });
    });

    const accessToken = await this.signAccessJwt({
      userId: existing.userId,
      sessionId: nextSessionId,
      tokenFamilyId: existing.tokenFamilyId,
      activeInstitutionId: existing.activeInstitutionId,
      platform,
      mfaVerified: Boolean(existing.mfaVerifiedAt),
    });

    return {
      accessToken,
      refreshToken: nextRefresh,
      csrfToken,
      platform,
      expiresAt: nextExpiry.toISOString(),
    };
  }

  async logout(actor: AuthenticatedActor, rawJwt: string | null): Promise<{ loggedOut: true }> {
    await this.prisma.authSession.updateMany({
      where: { id: actor.sessionId, userId: actor.userId, revokedAt: null },
      data: { revokedAt: new Date(), revocationReason: 'USER_LOGOUT' },
    });

    if (rawJwt) {
      try {
        const decoded = this.jwtService.decode(rawJwt) as AccessTokenPayload | null;
        if (decoded?.jti) {
          await this.redis.client.set(
            `scaams:revoked_jti:${decoded.jti}`,
            '1',
            'EX',
            ACCESS_TOKEN_TTL_SECONDS,
          );
        }
      } catch {
        // Ignore malformed optional token during cleanup
      }
    }

    await this.auditLogs.record({
      institutionId: actor.activeInstitutionId,
      actorUserId: actor.userId,
      action: 'AUTH_LOGOUT',
      entityType: 'AuthSession',
      entityId: actor.sessionId,
    });

    return { loggedOut: true };
  }

  async logoutAll(actor: AuthenticatedActor, includeCurrent = true) {
    const result = await this.prisma.authSession.updateMany({
      where: {
        userId: actor.userId,
        revokedAt: null,
        ...(includeCurrent ? {} : { id: { not: actor.sessionId } }),
      },
      data: { revokedAt: new Date(), revocationReason: 'USER_LOGOUT_ALL' },
    });

    await this.auditLogs.record({
      institutionId: actor.activeInstitutionId,
      actorUserId: actor.userId,
      action: 'AUTH_LOGOUT_ALL',
      entityType: 'User',
      entityId: actor.userId,
      newValues: { revokedCount: result.count, includeCurrent },
    });

    return { revokedCount: result.count };
  }

  async listSessions(actor: AuthenticatedActor) {
    const sessions = await this.prisma.authSession.findMany({
      where: {
        userId: actor.userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        activeInstitutionId: true,
        platform: true,
        ipAddress: true,
        userAgent: true,
        mfaVerifiedAt: true,
        lastUsedAt: true,
        expiresAt: true,
        createdAt: true,
        device: {
          select: { id: true, deviceName: true, appVersion: true, platform: true },
        },
      },
    });
    return sessions.map((s) => ({
      ...s,
      isCurrent: s.id === actor.sessionId,
    }));
  }

  async revokeSession(actor: AuthenticatedActor, sessionId: string) {
    const session = await this.prisma.authSession.findFirst({
      where: { id: sessionId, userId: actor.userId },
    });
    if (!session) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Session not found',
      );
    }
    if (!session.revokedAt) {
      await this.prisma.authSession.update({
        where: { id: session.id },
        data: { revokedAt: new Date(), revocationReason: 'USER_LOGOUT' },
      });
    }
    return { revoked: true, sessionId };
  }

  async switchInstitution(actor: AuthenticatedActor, institutionId: string) {
    const membership = await this.prisma.institutionMembership.findFirst({
      where: {
        userId: actor.userId,
        institutionId,
        status: 'ACTIVE',
        deletedAt: null,
        institution: { status: 'ACTIVE', deletedAt: null },
      },
      include: {
        roles: {
          where: { isActive: true, revokedAt: null },
          select: { role: true },
        },
      },
    });
    if (!membership) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.NO_ACTIVE_MEMBERSHIP,
        'Target institution is inactive or membership was not found',
      );
    }

    await this.prisma.authSession.update({
      where: { id: actor.sessionId },
      data: { activeInstitutionId: institutionId },
    });

    const updatedActor = await this.rolesPermissions.buildAuthenticatedActor({
      userId: actor.userId,
      email: actor.email,
      sessionId: actor.sessionId,
      tokenFamilyId: actor.tokenFamilyId,
      platform: actor.platform,
      activeInstitutionId: institutionId,
      mfaVerified: actor.mfaVerified,
      tokenVersion: actor.tokenVersion,
    });

    const accessToken = await this.signAccessJwt({
      userId: actor.userId,
      sessionId: actor.sessionId,
      tokenFamilyId: actor.tokenFamilyId,
      activeInstitutionId: institutionId,
      platform: actor.platform,
      mfaVerified: actor.mfaVerified,
    });

    await this.auditLogs.record({
      institutionId,
      actorUserId: actor.userId,
      actorRole: updatedActor.roles[0] ?? null,
      action: 'AUTH_SWITCH_INSTITUTION',
      entityType: 'AuthSession',
      entityId: actor.sessionId,
      oldValues: { activeInstitutionId: actor.activeInstitutionId },
      newValues: { activeInstitutionId: institutionId },
    });

    return {
      activeInstitutionId: institutionId,
      roles: updatedActor.roles,
      permissions: updatedActor.permissions,
      accessToken,
      platform: actor.platform,
    };
  }

  async changePassword(actor: AuthenticatedActor, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: actor.userId },
      select: { id: true, email: true, passwordHash: true },
    });
    if (
      !user ||
      !(await verifyPasswordArgon2id(user.passwordHash, dto.currentPassword))
    ) {
      throw new DomainException(
        HttpStatus.UNAUTHORIZED,
        ErrorCodes.INVALID_CREDENTIALS,
        'Current password is incorrect',
      );
    }
    this.assertPasswordNotContainingIdentifier(dto.newPassword, user.email);

    const nextHash = await hashPasswordArgon2id(dto.newPassword);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          passwordHash: nextHash,
          mustChangePassword: false,
          passwordChangedAt: new Date(),
        },
      });
      await tx.authSession.updateMany({
        where: {
          userId: user.id,
          id: { not: actor.sessionId },
          revokedAt: null,
        },
        data: {
          revokedAt: new Date(),
          revocationReason: 'PASSWORD_CHANGED',
        },
      });
      await this.auditLogs.record(
        {
          institutionId: actor.activeInstitutionId,
          actorUserId: user.id,
          actorRole: actor.roles[0] ?? null,
          actorPlatformRole: actor.platformRoles[0] ?? null,
          action: 'AUTH_PASSWORD_CHANGED',
          entityType: 'User',
          entityId: user.id,
        },
        tx,
      );
    });

    return { changed: true };
  }

  async forgotPassword(emailRaw: string, meta: RequestMetaInfo) {
    const email = emailRaw.trim().toLowerCase();
    const ipKey = normalizeIp(meta.ipAddress) ?? 'unknown';
    await this.rateLimit.assertWithinLimit({
      bucketKey: `forgot:${ipKey}:${sha256Hex(email).slice(0, 16)}`,
      limit: 5,
      windowSeconds: 900,
    });

    const user = await this.prisma.user.findFirst({
      where: {
        email: { equals: email, mode: 'insensitive' },
        deletedAt: null,
      },
      select: { id: true, email: true },
    });

    if (user?.email) {
      const rawToken = randomTokenHex(32);
      const tokenHash = sha256Hex(rawToken);
      await this.prisma.$transaction(async (tx) => {
        await tx.authSecurityToken.create({
          data: {
            id: generateUuidV7(),
            userId: user.id,
            tokenType: 'PASSWORD_RESET',
            tokenHash,
            targetIdentifier: user.email,
            expiresAt: new Date(Date.now() + 30 * 60 * 1000),
            requestedIp: ipKey === 'unknown' ? null : ipKey,
          },
        });
        await this.outbox.enqueue(tx, {
          institutionId: null,
          aggregateType: 'AuthSecurityToken',
          aggregateId: user.id,
          eventType: OUTBOX_TOPICS.AUTH_PASSWORD_RESET,
          queueName: QUEUES.NOTIFICATIONS,
          idempotencyKey: `pw-reset:${tokenHash}`,
          payload: {
            toEmail: user.email,
            subject: 'SCAAMS Password Reset Request',
            text: `Use this single-use reset token within 30 minutes: ${rawToken}`,
            resetTokenPreview:
              this.config.nodeEnv !== 'production' ? rawToken : undefined,
          },
        });
      });
    }

    return {
      message: 'If the email is registered, password reset instructions have been dispatched.',
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = sha256Hex(dto.token);
    const record = await this.prisma.authSecurityToken.findFirst({
      where: {
        tokenHash,
        tokenType: 'PASSWORD_RESET',
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      include: { user: true },
    });
    if (!record || !record.user || record.user.deletedAt) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.TOKEN_INVALID_OR_EXPIRED,
        'Password reset token is invalid or expired',
      );
    }

    this.assertPasswordNotContainingIdentifier(
      dto.newPassword,
      record.user.email,
    );
    const nextHash = await hashPasswordArgon2id(dto.newPassword);

    await this.prisma.$transaction(async (tx) => {
      await tx.authSecurityToken.update({
        where: { id: record.id },
        data: { consumedAt: new Date() },
      });
      await tx.user.update({
        where: { id: record.userId },
        data: {
          passwordHash: nextHash,
          mustChangePassword: false,
          failedLoginAttempts: 0,
          lockedUntil: null,
          status:
            record.user.status === 'PENDING_VERIFICATION'
              ? 'PENDING_VERIFICATION'
              : 'ACTIVE',
          passwordChangedAt: new Date(),
        },
      });
      await tx.authSession.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date(), revocationReason: 'PASSWORD_CHANGED' },
      });
      await this.auditLogs.record(
        {
          actorUserId: record.userId,
          action: 'AUTH_PASSWORD_RESET',
          entityType: 'User',
          entityId: record.userId,
        },
        tx,
      );
    });

    return { passwordReset: true };
  }

  async issueEmailVerificationToken(
    userId: string,
    email: string,
    ipAddress: string | null = null,
  ): Promise<string> {
    const rawToken = randomTokenHex(32);
    const tokenHash = sha256Hex(rawToken);
    await this.prisma.$transaction(async (tx) => {
      await tx.authSecurityToken.create({
        data: {
          id: generateUuidV7(),
          userId,
          tokenType: 'EMAIL_VERIFICATION',
          tokenHash,
          targetIdentifier: email.toLowerCase(),
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          requestedIp: normalizeIp(ipAddress),
        },
      });
      await this.outbox.enqueue(tx, {
        institutionId: null,
        aggregateType: 'User',
        aggregateId: userId,
        eventType: OUTBOX_TOPICS.AUTH_EMAIL_VERIFICATION,
        queueName: QUEUES.NOTIFICATIONS,
        idempotencyKey: `verify-email:${tokenHash}`,
        payload: {
          toEmail: email,
          subject: 'Verify your SCAAMS email address',
          text: `Use this verification token within 24 hours: ${rawToken}`,
        },
      });
    });
    return rawToken;
  }

  async resendVerification(emailRaw: string, meta: RequestMetaInfo) {
    const email = emailRaw.trim().toLowerCase();
    const ipKey = normalizeIp(meta.ipAddress) ?? 'unknown';
    await this.rateLimit.assertWithinLimit({
      bucketKey: `verify-resend:${ipKey}:${sha256Hex(email).slice(0, 16)}`,
      limit: 5,
      windowSeconds: 900,
    });

    const user = await this.prisma.user.findFirst({
      where: {
        email: { equals: email, mode: 'insensitive' },
        deletedAt: null,
      },
      select: { id: true, email: true, emailVerifiedAt: true },
    });

    if (user?.email && !user.emailVerifiedAt) {
      await this.issueEmailVerificationToken(user.id, user.email, ipKey);
    }
    return {
      message: 'If verification is pending, a new verification email was queued.',
    };
  }

  async verifyEmail(rawToken: string) {
    const tokenHash = sha256Hex(rawToken);
    const token = await this.prisma.authSecurityToken.findFirst({
      where: {
        tokenHash,
        tokenType: 'EMAIL_VERIFICATION',
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
    });
    if (!token) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.TOKEN_INVALID_OR_EXPIRED,
        'Email verification token is invalid or expired',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.authSecurityToken.update({
        where: { id: token.id },
        data: { consumedAt: new Date() },
      });
      await tx.user.update({
        where: { id: token.userId },
        data: {
          emailVerifiedAt: new Date(),
          status: 'ACTIVE',
        },
      });
      await this.auditLogs.record(
        {
          actorUserId: token.userId,
          action: 'AUTH_EMAIL_VERIFIED',
          entityType: 'User',
          entityId: token.userId,
        },
        tx,
      );
    });

    return { emailVerified: true };
  }

  private assertPasswordNotContainingIdentifier(
    password: string,
    email: string | null,
  ): void {
    if (!email) return;
    const localPart = email.split('@')[0]?.trim().toLowerCase();
    if (localPart && localPart.length >= 4 && password.toLowerCase().includes(localPart)) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'Password must not contain your email username',
      );
    }
  }
}
