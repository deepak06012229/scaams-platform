import crypto from 'node:crypto';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ErrorCodes } from '@scaams/constants';
import type { AuthenticatedActor } from '@scaams/shared-types';
import { authenticator } from 'otplib';
import { AppConfigService } from '../../../common/config/app-config.module';
import { DomainException } from '../../../common/exceptions/domain.exception';
import {
  decryptAes256Gcm,
  encryptAes256Gcm,
  sha256Hex,
  verifyPasswordArgon2id,
} from '../../../common/utils/crypto.util';
import { generateUuidV7 } from '../../../common/utils/uuid.util';
import { PrismaService } from '../../../infrastructure/database/prisma.module';
import { RedisService } from '../../../infrastructure/redis/redis.module';
import { AuditLogsService } from '../../governance/audit-logs/audit-logs.module';

authenticator.options = { window: 1 };

function generateBackupCodes(count = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const raw = crypto.randomBytes(4).toString('hex').toUpperCase();
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
  }
  return codes;
}

@Injectable()
export class MfaService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(AppConfigService) private readonly config: AppConfigService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
  ) {}

  private decryptFactorSecret(
    encryptedSecret: string,
    keyId: string,
  ): string {
    const keyHex = this.config.cryptoKeys.mfaKeys[keyId];
    if (!keyHex) {
      throw new DomainException(
        HttpStatus.INTERNAL_SERVER_ERROR,
        ErrorCodes.INTERNAL_SERVER_ERROR,
        `Missing MFA encryption key ID "${keyId}"`,
      );
    }
    return decryptAes256Gcm(encryptedSecret, keyHex);
  }

  async initiateSetup(actor: AuthenticatedActor) {
    const user = await this.prisma.user.findUnique({
      where: { id: actor.userId },
      select: { email: true, phone: true },
    });
    const label = user?.email ?? user?.phone ?? actor.userId;

    const secret = authenticator.generateSecret(20);
    const activeKeyId = this.config.cryptoKeys.mfaActiveKeyId;
    const keyHex = this.config.cryptoKeys.mfaKeys[activeKeyId];
    const encryptedSecret = encryptAes256Gcm(secret, keyHex);

    const backupCodes = generateBackupCodes(8);
    const backupCodeHashes = backupCodes.map((c) => sha256Hex(c.toUpperCase()));

    const existing = await this.prisma.userMfaFactor.findFirst({
      where: { userId: actor.userId, factorType: 'TOTP' },
    });

    if (existing) {
      await this.prisma.userMfaFactor.update({
        where: { id: existing.id },
        data: {
          encryptedSecret,
          encryptionKeyId: activeKeyId,
          backupCodeHashes,
          isEnabled: false,
          verifiedAt: null,
          lastUsedStep: null,
        },
      });
    } else {
      await this.prisma.userMfaFactor.create({
        data: {
          id: generateUuidV7(),
          userId: actor.userId,
          factorType: 'TOTP',
          encryptedSecret,
          encryptionKeyId: activeKeyId,
          backupCodeHashes,
          isEnabled: false,
        },
      });
    }

    const otpauthUrl = authenticator.keyuri(
      label,
      this.config.appName,
      secret,
    );

    await this.auditLogs.record({
      institutionId: actor.activeInstitutionId,
      actorUserId: actor.userId,
      actorRole: actor.roles[0] ?? null,
      actorPlatformRole: actor.platformRoles[0] ?? null,
      action: 'AUTH_MFA_SETUP_INITIATED',
      entityType: 'UserMfaFactor',
      entityId: actor.userId,
    });

    return {
      otpauthUrl,
      manualEntrySecret: secret,
      backupCodes,
    };
  }

  async verifySetup(actor: AuthenticatedActor, code: string) {
    const factor = await this.prisma.userMfaFactor.findFirst({
      where: { userId: actor.userId, factorType: 'TOTP' },
    });
    if (!factor) {
      throw new DomainException(
        HttpStatus.BAD_REQUEST,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'MFA setup has not been initiated',
      );
    }

    const secret = this.decryptFactorSecret(
      factor.encryptedSecret,
      factor.encryptionKeyId,
    );
    if (!authenticator.check(code, secret)) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.INVALID_MFA_CODE,
        'Invalid TOTP verification code',
      );
    }

    const currentStep = BigInt(Math.floor(Date.now() / 30000));
    await this.prisma.$transaction(async (tx) => {
      await tx.userMfaFactor.update({
        where: { id: factor.id },
        data: {
          isEnabled: true,
          verifiedAt: new Date(),
          lastUsedStep: currentStep,
        },
      });
      await tx.user.update({
        where: { id: actor.userId },
        data: { mfaEnabled: true },
      });
      await tx.authSession.update({
        where: { id: actor.sessionId },
        data: { mfaVerifiedAt: new Date() },
      });
      await this.auditLogs.record(
        {
          institutionId: actor.activeInstitutionId,
          actorUserId: actor.userId,
          actorRole: actor.roles[0] ?? null,
          actorPlatformRole: actor.platformRoles[0] ?? null,
          action: 'AUTH_MFA_ENABLED',
          entityType: 'UserMfaFactor',
          entityId: factor.id,
        },
        tx,
      );
    });

    return { mfaEnabled: true };
  }

  async verifyChallengeFactor(params: {
    userId: string;
    totpCode?: string;
    backupCode?: string;
  }): Promise<void> {
    const factor = await this.prisma.userMfaFactor.findFirst({
      where: {
        userId: params.userId,
        factorType: 'TOTP',
        isEnabled: true,
      },
    });
    if (!factor) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.INVALID_MFA_CODE,
        'No active MFA factor enrolled',
      );
    }

    if (params.totpCode) {
      const secret = this.decryptFactorSecret(
        factor.encryptedSecret,
        factor.encryptionKeyId,
      );
      if (!authenticator.check(params.totpCode, secret)) {
        throw new DomainException(
          HttpStatus.UNAUTHORIZED,
          ErrorCodes.INVALID_MFA_CODE,
          'Invalid TOTP code',
        );
      }

      const step = BigInt(Math.floor(Date.now() / 30000));
      const replayKey = `scaams:mfa_step:${params.userId}:${step.toString()}`;
      const claimed = await this.redis.client.set(
        replayKey,
        '1',
        'EX',
        90,
        'NX',
      );
      if (
        claimed !== 'OK' ||
        (factor.lastUsedStep !== null && factor.lastUsedStep >= step)
      ) {
        throw new DomainException(
          HttpStatus.UNAUTHORIZED,
          ErrorCodes.INVALID_MFA_CODE,
          'TOTP code has already been used in this window',
        );
      }

      await this.prisma.userMfaFactor.update({
        where: { id: factor.id },
        data: { lastUsedStep: step },
      });
      return;
    }

    if (params.backupCode) {
      const candidateHash = sha256Hex(params.backupCode.trim().toUpperCase());
      const hashes = Array.isArray(factor.backupCodeHashes)
        ? (factor.backupCodeHashes as string[])
        : [];
      const matchIdx = hashes.findIndex((h) => h === candidateHash);
      if (matchIdx === -1) {
        throw new DomainException(
          HttpStatus.UNAUTHORIZED,
          ErrorCodes.INVALID_MFA_CODE,
          'Invalid or already consumed backup code',
        );
      }
      const remaining = [...hashes.slice(0, matchIdx), ...hashes.slice(matchIdx + 1)];
      await this.prisma.userMfaFactor.update({
        where: { id: factor.id },
        data: { backupCodeHashes: remaining },
      });
      return;
    }

    throw new DomainException(
      HttpStatus.BAD_REQUEST,
      ErrorCodes.VALIDATION_ERROR,
      'Provide either totpCode or backupCode',
    );
  }

  async regenerateBackupCodes(actor: AuthenticatedActor, totpCode: string) {
    await this.verifyChallengeFactor({ userId: actor.userId, totpCode });
    const backupCodes = generateBackupCodes(8);
    const backupCodeHashes = backupCodes.map((c) => sha256Hex(c.toUpperCase()));

    await this.prisma.userMfaFactor.updateMany({
      where: { userId: actor.userId, factorType: 'TOTP', isEnabled: true },
      data: { backupCodeHashes },
    });

    await this.auditLogs.record({
      institutionId: actor.activeInstitutionId,
      actorUserId: actor.userId,
      actorRole: actor.roles[0] ?? null,
      actorPlatformRole: actor.platformRoles[0] ?? null,
      action: 'AUTH_MFA_BACKUP_CODES_REGENERATED',
      entityType: 'UserMfaFactor',
      entityId: actor.userId,
    });

    return { backupCodes };
  }

  async disableMfa(
    actor: AuthenticatedActor,
    params: { currentPassword: string; totpCode?: string; backupCode?: string },
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: actor.userId },
      select: { passwordHash: true },
    });
    if (
      !user ||
      !(await verifyPasswordArgon2id(user.passwordHash, params.currentPassword))
    ) {
      throw new DomainException(
        HttpStatus.UNAUTHORIZED,
        ErrorCodes.INVALID_CREDENTIALS,
        'Current password is incorrect',
      );
    }

    await this.verifyChallengeFactor({
      userId: actor.userId,
      totpCode: params.totpCode,
      backupCode: params.backupCode,
    });

    await this.prisma.$transaction(async (tx) => {
      await tx.userMfaFactor.updateMany({
        where: { userId: actor.userId, factorType: 'TOTP' },
        data: { isEnabled: false, verifiedAt: null },
      });
      await tx.user.update({
        where: { id: actor.userId },
        data: { mfaEnabled: false },
      });
      await this.auditLogs.record(
        {
          institutionId: actor.activeInstitutionId,
          actorUserId: actor.userId,
          actorRole: actor.roles[0] ?? null,
          actorPlatformRole: actor.platformRoles[0] ?? null,
          action: 'AUTH_MFA_DISABLED',
          entityType: 'UserMfaFactor',
          entityId: actor.userId,
        },
        tx,
      );
    });

    return { mfaEnabled: false };
  }
}
