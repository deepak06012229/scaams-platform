import crypto from 'node:crypto';
import {
  CanActivate,
  ExecutionContext,
  Global,
  HttpStatus,
  Inject,
  Injectable,
  Module,
} from '@nestjs/common';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import {
  COOKIE_NAMES,
  ErrorCodes,
  HEADERS,
  type PermissionKey,
  type PlatformRoleName,
} from '@scaams/constants';
import type {
  AuthenticatedActor,
  ClientPlatformName,
} from '@scaams/shared-types';
import type { Request } from 'express';
import { AppConfigService } from '../config/app-config.module';
import { requestContextStorage } from '../context/request-context';
import {
  INSTITUTION_OPTIONAL_KEY,
  IS_PLATFORM_ROUTE_KEY,
  IS_PUBLIC_KEY,
  REQUIRE_MFA_STEP_UP_KEY,
  REQUIRED_PERMISSIONS_KEY,
  REQUIRED_PLATFORM_ROLES_KEY,
} from '../decorators';
import { DomainException } from '../exceptions/domain.exception';
import { PrismaService } from '../../infrastructure/database/prisma.module';
import { RedisService } from '../../infrastructure/redis/redis.module';
import {
  RolesPermissionsModule,
  RolesPermissionsService,
} from '../../modules/identity/roles-permissions/roles-permissions.module';
import { sha256Hex } from '../utils/crypto.util';

export interface AccessTokenPayload {
  sub: string;
  sid: string;
  fid: string;
  jti: string;
  instId: string | null;
  platform: ClientPlatformName;
  mfa: boolean;
  tv: number;
  iat?: number;
  exp?: number;
}

interface RequestWithActor extends Request {
  user?: AuthenticatedActor;
  authTransport?: 'bearer' | 'cookie';
  requestId?: string;
}

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function timingSafeStringEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, 'utf8');
  const bBuf = Buffer.from(b, 'utf8');
  if (aBuf.length !== bBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(aBuf, bBuf);
}

/**
 * Stage 1 Authentication & CSRF Guard:
 * Validates Bearer or HttpOnly cookie JWT, verifies Redis JTI revocation,
 * active User, passwordChangedAt invalidation, and non-revoked AuthSession.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(JwtService) private readonly jwtService: JwtService,
    @Inject(AppConfigService) private readonly config: AppConfigService,
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(RolesPermissionsService)
    private readonly rolesPermissions: RolesPermissionsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithActor>();
    const { token, transport } = this.extractToken(request);

    if (!token) {
      throw new DomainException(
        HttpStatus.UNAUTHORIZED,
        ErrorCodes.AUTH_REQUIRED,
        'Authentication is required',
      );
    }

    // Double-submit CSRF enforcement for browser cookie-authenticated mutations
    if (
      transport === 'cookie' &&
      STATE_CHANGING_METHODS.has(request.method.toUpperCase())
    ) {
      const csrfCookie = request.cookies?.[COOKIE_NAMES.CSRF_TOKEN] as
        | string
        | undefined;
      const csrfHeader = request.headers[HEADERS.CSRF_TOKEN] as
        | string
        | undefined;
      if (
        !csrfCookie ||
        !csrfHeader ||
        !timingSafeStringEqual(csrfCookie, csrfHeader)
      ) {
        throw new DomainException(
          HttpStatus.FORBIDDEN,
          ErrorCodes.FORBIDDEN_SCOPE,
          'Missing or invalid CSRF token',
        );
      }
    }

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<AccessTokenPayload>(token, {
        secret: this.config.jwt.accessSecret,
      });
    } catch (err) {
      const isExpired =
        err instanceof Error && err.name === 'TokenExpiredError';
      throw new DomainException(
        HttpStatus.UNAUTHORIZED,
        isExpired ? ErrorCodes.TOKEN_EXPIRED : ErrorCodes.AUTH_REQUIRED,
        isExpired ? 'Access token has expired' : 'Invalid access token',
      );
    }

    const jtiRevoked = await this.redis.client.get(
      `scaams:revoked_jti:${payload.jti}`,
    );
    if (jtiRevoked) {
      throw new DomainException(
        HttpStatus.UNAUTHORIZED,
        ErrorCodes.SESSION_REVOKED,
        'Session token has been revoked',
      );
    }

    const session = await this.prisma.authSession.findFirst({
      where: {
        id: payload.sid,
        userId: payload.sub,
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            status: true,
            deletedAt: true,
            passwordChangedAt: true,
          },
        },
      },
    });

    if (
      !session ||
      session.revokedAt !== null ||
      session.expiresAt <= new Date()
    ) {
      throw new DomainException(
        HttpStatus.UNAUTHORIZED,
        ErrorCodes.SESSION_REVOKED,
        'Authentication session has expired or been revoked',
      );
    }

    const user = session.user;
    if (!user || user.deletedAt !== null || user.status !== 'ACTIVE') {
      throw new DomainException(
        HttpStatus.UNAUTHORIZED,
        ErrorCodes.SESSION_REVOKED,
        'User account is not active',
      );
    }

    if (
      user.passwordChangedAt &&
      payload.iat &&
      payload.iat * 1000 + 1000 < user.passwordChangedAt.getTime()
    ) {
      throw new DomainException(
        HttpStatus.UNAUTHORIZED,
        ErrorCodes.SESSION_REVOKED,
        'Password changed after token issuance',
      );
    }

    const actor = await this.rolesPermissions.buildAuthenticatedActor({
      userId: user.id,
      email: user.email,
      sessionId: session.id,
      tokenFamilyId: session.tokenFamilyId,
      platform: session.platform as ClientPlatformName,
      activeInstitutionId: session.activeInstitutionId,
      mfaVerified: Boolean(session.mfaVerifiedAt) || payload.mfa,
      tokenVersion: payload.tv ?? 1,
    });

    request.user = actor;
    request.authTransport = transport;

    const currentStore = requestContextStorage.getStore();
    if (currentStore) {
      currentStore.userId = actor.userId;
      currentStore.activeInstitutionId = actor.activeInstitutionId;
      currentStore.membershipId = actor.membershipId;
    }

    return true;
  }

  private extractToken(request: RequestWithActor): {
    token: string | null;
    transport: 'bearer' | 'cookie';
  } {
    const authHeader = request.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      if (token.length > 0) {
        return { token, transport: 'bearer' };
      }
    }
    const cookieToken = request.cookies?.[COOKIE_NAMES.ACCESS_TOKEN] as
      | string
      | undefined;
    if (cookieToken && cookieToken.length > 0) {
      return { token: cookieToken, transport: 'cookie' };
    }
    return { token: null, transport: 'bearer' };
  }
}

/**
 * Stage 2 Multi-Tenant Boundary Guard:
 * Enforces activeInstitutionId match, active Institution status, and active
 * InstitutionMembership on all institutional endpoints (safe-by-default deny).
 */
@Injectable()
export class TenantMembershipGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithActor>();
    const actor = request.user;
    if (!actor) {
      return false;
    }

    const headerInstId = request.headers[HEADERS.INSTITUTION_ID];
    const requestedInstHeader =
      typeof headerInstId === 'string' && headerInstId.trim().length > 0
        ? headerInstId.trim()
        : null;

    if (
      requestedInstHeader &&
      requestedInstHeader !== actor.activeInstitutionId
    ) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.TENANT_MISMATCH,
        'Header X-Institution-Id does not match the active authenticated session tenant',
      );
    }

    const isPlatformRoute = this.reflector.getAllAndOverride<boolean>(
      IS_PLATFORM_ROUTE_KEY,
      [context.getHandler(), context.getClass()],
    );
    const isInstitutionOptional = this.reflector.getAllAndOverride<boolean>(
      INSTITUTION_OPTIONAL_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (isPlatformRoute || isInstitutionOptional) {
      return true;
    }

    if (!actor.activeInstitutionId || !actor.membershipId) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.NO_ACTIVE_MEMBERSHIP,
        'An active institution membership is required for this endpoint',
      );
    }

    return true;
  }
}

/**
 * Stage 3 & 4 Role, Permission, Platform-Isolation & Step-Up MFA Guard.
 */
@Injectable()
export class RolesPermissionsGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(PrismaService) private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithActor>();
    const actor = request.user;
    if (!actor) {
      return false;
    }

    const isPlatformRoute = this.reflector.getAllAndOverride<boolean>(
      IS_PLATFORM_ROUTE_KEY,
      [context.getHandler(), context.getClass()],
    );
    const requiredPlatformRoles =
      this.reflector.getAllAndOverride<PlatformRoleName[]>(
        REQUIRED_PLATFORM_ROLES_KEY,
        [context.getHandler(), context.getClass()],
      ) ?? [];

    if (isPlatformRoute || requiredPlatformRoles.length > 0) {
      const rolesNeeded: PlatformRoleName[] =
        requiredPlatformRoles.length > 0
          ? requiredPlatformRoles
          : ['PLATFORM_ADMIN'];
      const hasPlatformRole = rolesNeeded.some((r) =>
        actor.platformRoles.includes(r),
      );
      if (!hasPlatformRole) {
        throw new DomainException(
          HttpStatus.FORBIDDEN,
          ErrorCodes.FORBIDDEN_ROLE,
          'Platform administrator role required',
        );
      }
    } else {
      // Strictly separate institutional permission checks from platform role
      const requiredPermissions =
        this.reflector.getAllAndOverride<PermissionKey[]>(
          REQUIRED_PERMISSIONS_KEY,
          [context.getHandler(), context.getClass()],
        ) ?? [];

      if (requiredPermissions.length > 0) {
        const hasPermission = requiredPermissions.some((perm) =>
          actor.permissions.includes(perm),
        );
        if (!hasPermission) {
          throw new DomainException(
            HttpStatus.FORBIDDEN,
            ErrorCodes.FORBIDDEN_ROLE,
            'Insufficient role or permissions for the requested action',
          );
        }
      }
    }

    const requireStepUp = this.reflector.getAllAndOverride<boolean>(
      REQUIRE_MFA_STEP_UP_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (requireStepUp) {
      const session = await this.prisma.authSession.findUnique({
        where: { id: actor.sessionId },
        select: { mfaVerifiedAt: true },
      });
      const recentWindowMs = 15 * 60 * 1000;
      const verifiedRecently =
        session?.mfaVerifiedAt &&
        Date.now() - session.mfaVerifiedAt.getTime() <= recentWindowMs;
      if (!verifiedRecently) {
        throw new DomainException(
          HttpStatus.FORBIDDEN,
          ErrorCodes.MFA_STEP_UP_REQUIRED,
          'Recent MFA verification is required for this privileged operation',
        );
      }
    }

    return true;
  }
}

export { sha256Hex };

@Global()
@Module({
  imports: [
    RolesPermissionsModule,
    JwtModule.registerAsync({
      global: true,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        secret: config.jwt.accessSecret,
        signOptions: { expiresIn: config.jwt.accessTtl as any },
      }),
    }),
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: TenantMembershipGuard },
    { provide: APP_GUARD, useClass: RolesPermissionsGuard },
  ],
  exports: [JwtModule],
})
export class GuardsModule {}
