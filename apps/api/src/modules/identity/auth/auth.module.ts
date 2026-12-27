import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Module,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  Body,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { COOKIE_NAMES } from '@scaams/constants';
import type { AuthenticatedActor } from '@scaams/shared-types';
import type { Request, Response } from 'express';
import { AppConfigService } from '../../../common/config/app-config.module';
import {
  CurrentUser,
  InstitutionOptional,
  Public,
} from '../../../common/decorators';
import { AuditLogsModule } from '../../governance/audit-logs/audit-logs.module';
import { RolesPermissionsModule } from '../roles-permissions/roles-permissions.module';
import {
  ChangePasswordDto,
  DisableMfaDto,
  ForgotPasswordDto,
  LoginDto,
  LogoutAllDto,
  MfaChallengeDto,
  RefreshTokenDto,
  ResendVerificationDto,
  ResetPasswordDto,
  SwitchInstitutionDto,
  VerifyEmailDto,
  VerifyMfaSetupDto,
} from './auth.dto';
import {
  AuthService,
  type MfaPendingResult,
  type SessionIssueResult,
} from './auth.service';
import { MfaService } from './mfa.service';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(MfaService) private readonly mfaService: MfaService,
    @Inject(AppConfigService) private readonly config: AppConfigService,
  ) {}

  private setWebSessionCookies(
    res: Response,
    tokens: { accessToken: string; refreshToken: string; csrfToken: string },
    refreshExpiresAt: string,
  ): void {
    const secure = this.config.cookieSecure;
    res.cookie(COOKIE_NAMES.ACCESS_TOKEN, tokens.accessToken, {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: `/${this.config.apiPrefix}`,
      maxAge: 15 * 60 * 1000,
    });
    res.cookie(COOKIE_NAMES.REFRESH_TOKEN, tokens.refreshToken, {
      httpOnly: true,
      secure,
      sameSite: 'strict',
      path: `/${this.config.apiPrefix}/auth`,
      expires: new Date(refreshExpiresAt),
    });
    res.cookie(COOKIE_NAMES.CSRF_TOKEN, tokens.csrfToken, {
      httpOnly: false,
      secure,
      sameSite: 'lax',
      path: '/',
      expires: new Date(refreshExpiresAt),
    });
  }

  private clearWebSessionCookies(res: Response): void {
    res.clearCookie(COOKIE_NAMES.ACCESS_TOKEN, {
      path: `/${this.config.apiPrefix}`,
    });
    res.clearCookie(COOKIE_NAMES.REFRESH_TOKEN, {
      path: `/${this.config.apiPrefix}/auth`,
    });
    res.clearCookie(COOKIE_NAMES.CSRF_TOKEN, { path: '/' });
  }

  private formatSessionResponse(
    result: SessionIssueResult,
    res: Response,
  ) {
    if (result.platform === 'WEB') {
      this.setWebSessionCookies(
        res,
        {
          accessToken: result.accessToken,
          refreshToken: result.refreshToken,
          csrfToken: result.csrfToken,
        },
        result.expiresAt,
      );
      return {
        mfaRequired: false,
        user: result.user,
        activeInstitutionId: result.activeInstitutionId,
        memberships: result.memberships,
        roles: result.roles,
        platformRoles: result.platformRoles,
        permissions: result.permissions,
        csrfToken: result.csrfToken,
        sessionId: result.sessionId,
        expiresAt: result.expiresAt,
      };
    }

    return {
      mfaRequired: false,
      user: result.user,
      activeInstitutionId: result.activeInstitutionId,
      memberships: result.memberships,
      roles: result.roles,
      platformRoles: result.platformRoles,
      permissions: result.permissions,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      sessionId: result.sessionId,
      expiresAt: result.expiresAt,
    };
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Authenticate user for WEB (cookies) or MOBILE (Bearer + refresh)' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result: SessionIssueResult | MfaPendingResult =
      await this.authService.login(dto, {
        ipAddress: req.ip ?? null,
        userAgent:
          typeof req.headers['user-agent'] === 'string'
            ? req.headers['user-agent']
            : null,
      });

    if (result.mfaRequired) {
      return result;
    }
    return this.formatSessionResponse(result, res);
  }

  @Public()
  @Post('mfa/challenge')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Complete pending MFA challenge with TOTP or single-use backup code' })
  async mfaChallenge(
    @Body() dto: MfaChallengeDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.completeMfaChallenge(dto, {
      ipAddress: req.ip ?? null,
      userAgent:
        typeof req.headers['user-agent'] === 'string'
          ? req.headers['user-agent']
          : null,
    });
    return this.formatSessionResponse(result, res);
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate refresh token and detect token replay across families' })
  async refresh(
    @Body() dto: RefreshTokenDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const cookieRt = req.cookies?.[COOKIE_NAMES.REFRESH_TOKEN] as
      | string
      | undefined;
    const result = await this.authService.refresh(
      dto.refreshToken ?? cookieRt,
      {
        ipAddress: req.ip ?? null,
        userAgent:
          typeof req.headers['user-agent'] === 'string'
            ? req.headers['user-agent']
            : null,
      },
    );

    if (result.platform === 'WEB') {
      this.setWebSessionCookies(res, result, result.expiresAt);
      return {
        refreshed: true,
        csrfToken: result.csrfToken,
        expiresAt: result.expiresAt,
      };
    }

    return {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      expiresAt: result.expiresAt,
    };
  }

  @InstitutionOptional()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke current session and blacklist active access JWT' })
  async logout(
    @CurrentUser() actor: AuthenticatedActor,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const bearer = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7).trim()
      : null;
    const rawJwt =
      bearer ??
      (req.cookies?.[COOKIE_NAMES.ACCESS_TOKEN] as string | undefined) ??
      null;
    const result = await this.authService.logout(actor, rawJwt);
    this.clearWebSessionCookies(res);
    return result;
  }

  @InstitutionOptional()
  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke all active sessions for current user' })
  async logoutAll(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: LogoutAllDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const includeCurrent = dto.includeCurrent ?? true;
    const result = await this.authService.logoutAll(actor, includeCurrent);
    if (includeCurrent) {
      this.clearWebSessionCookies(res);
    }
    return result;
  }

  @InstitutionOptional()
  @Get('sessions')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List active sessions and bound devices for current user' })
  listSessions(@CurrentUser() actor: AuthenticatedActor) {
    return this.authService.listSessions(actor);
  }

  @InstitutionOptional()
  @Delete('sessions/:sessionId')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke a specific remote session' })
  revokeSession(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
  ) {
    return this.authService.revokeSession(actor, sessionId);
  }

  @InstitutionOptional()
  @Post('switch-institution')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Switch active institution tenant in current session' })
  async switchInstitution(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: SwitchInstitutionDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.switchInstitution(
      actor,
      dto.institutionId,
    );
    if (result.platform === 'WEB') {
      res.cookie(COOKIE_NAMES.ACCESS_TOKEN, result.accessToken, {
        httpOnly: true,
        secure: this.config.cookieSecure,
        sameSite: 'lax',
        path: `/${this.config.apiPrefix}`,
        maxAge: 15 * 60 * 1000,
      });
      return {
        activeInstitutionId: result.activeInstitutionId,
        roles: result.roles,
        permissions: result.permissions,
      };
    }
    return {
      activeInstitutionId: result.activeInstitutionId,
      roles: result.roles,
      permissions: result.permissions,
      accessToken: result.accessToken,
    };
  }

  @InstitutionOptional()
  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Change current password and invalidate other sessions' })
  changePassword(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(actor, dto);
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request password reset link via transactional outbox email' })
  forgotPassword(@Body() dto: ForgotPasswordDto, @Req() req: Request) {
    return this.authService.forgotPassword(dto.email, {
      ipAddress: req.ip ?? null,
      userAgent:
        typeof req.headers['user-agent'] === 'string'
          ? req.headers['user-agent']
          : null,
    });
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Complete password reset using single-use token' })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Public()
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify email address using single-use token' })
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.authService.verifyEmail(dto.token);
  }

  @Public()
  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resend email verification token cleanly' })
  resendVerification(
    @Body() dto: ResendVerificationDto,
    @Req() req: Request,
  ) {
    return this.authService.resendVerification(dto.email, {
      ipAddress: req.ip ?? null,
      userAgent: null,
    });
  }

  @InstitutionOptional()
  @Post('mfa/setup')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Initiate TOTP MFA enrollment and generate backup codes' })
  mfaSetup(@CurrentUser() actor: AuthenticatedActor) {
    return this.mfaService.initiateSetup(actor);
  }

  @InstitutionOptional()
  @Post('mfa/verify-setup')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Confirm first TOTP code to activate MFA' })
  mfaVerifySetup(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: VerifyMfaSetupDto,
  ) {
    return this.mfaService.verifySetup(actor, dto.code);
  }

  @InstitutionOptional()
  @Post('mfa/backup-codes/regenerate')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Regenerate single-use MFA backup codes' })
  regenerateBackupCodes(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: VerifyMfaSetupDto,
  ) {
    return this.mfaService.regenerateBackupCodes(actor, dto.code);
  }

  @InstitutionOptional()
  @Post('mfa/disable')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Disable TOTP MFA with password and MFA verification' })
  disableMfa(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: DisableMfaDto,
  ) {
    return this.mfaService.disableMfa(actor, dto);
  }
}

@Module({
  imports: [AuditLogsModule, RolesPermissionsModule],
  controllers: [AuthController],
  providers: [AuthService, MfaService],
  exports: [AuthService, MfaService],
})
export class AuthModule {}
