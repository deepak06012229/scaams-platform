import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { ClientPlatformName } from '@scaams/shared-types';
import { STRONG_PASSWORD_REGEX } from '@scaams/validation';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const trimEmail = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class LoginDto {
  @ApiProperty({ example: 'principal@college.edu' })
  @Transform(trimEmail)
  @IsEmail()
  email!: string;

  @ApiProperty({ minLength: 8, maxLength: 128 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @ApiProperty({ enum: ['WEB', 'ANDROID', 'IOS'], default: 'WEB' })
  @IsEnum(['WEB', 'ANDROID', 'IOS'])
  platform: ClientPlatformName = 'WEB';

  @ApiPropertyOptional({ maxLength: 128 })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  deviceIdentifier?: string;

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

  @ApiPropertyOptional({ description: 'Optional initial institution UUID' })
  @IsOptional()
  @IsUUID()
  institutionId?: string;
}

export class RefreshTokenDto {
  @ApiPropertyOptional({
    description: 'Required for mobile clients; web uses HttpOnly scaams_rt cookie',
  })
  @IsOptional()
  @IsString()
  @MinLength(32)
  @MaxLength(512)
  refreshToken?: string;
}

export class LogoutAllDto {
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  includeCurrent?: boolean;
}

export class SwitchInstitutionDto {
  @ApiProperty()
  @IsUUID()
  institutionId!: string;
}

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  currentPassword!: string;

  @ApiProperty({
    description:
      'Min 10 chars including uppercase, lowercase, digit, and symbol',
  })
  @IsString()
  @Matches(STRONG_PASSWORD_REGEX, {
    message:
      'newPassword must be 10-128 chars and include uppercase, lowercase, digit, and symbol',
  })
  newPassword!: string;
}

export class ForgotPasswordDto {
  @ApiProperty({ example: 'user@college.edu' })
  @Transform(trimEmail)
  @IsEmail()
  email!: string;
}

export class ResetPasswordDto {
  @ApiProperty({ minLength: 32 })
  @IsString()
  @MinLength(32)
  @MaxLength(256)
  token!: string;

  @ApiProperty()
  @IsString()
  @Matches(STRONG_PASSWORD_REGEX, {
    message:
      'newPassword must be 10-128 chars and include uppercase, lowercase, digit, and symbol',
  })
  newPassword!: string;
}

export class VerifyEmailDto {
  @ApiProperty({ minLength: 32 })
  @IsString()
  @MinLength(32)
  @MaxLength(256)
  token!: string;
}

export class ResendVerificationDto {
  @ApiProperty()
  @Transform(trimEmail)
  @IsEmail()
  email!: string;
}

export class VerifyMfaSetupDto {
  @ApiProperty({ example: '123456' })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'code must be a 6-digit TOTP code' })
  code!: string;
}

export class MfaChallengeDto {
  @ApiProperty()
  @IsString()
  @MinLength(32)
  @MaxLength(256)
  mfaChallengeToken!: string;

  @ApiPropertyOptional({ example: '123456' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/, { message: 'totpCode must be 6 digits' })
  totpCode?: string;

  @ApiPropertyOptional({ example: 'ABCD-1234' })
  @IsOptional()
  @IsString()
  @MinLength(6)
  @MaxLength(32)
  backupCode?: string;

  @ApiPropertyOptional({ enum: ['WEB', 'ANDROID', 'IOS'] })
  @IsOptional()
  @IsEnum(['WEB', 'ANDROID', 'IOS'])
  platform?: ClientPlatformName;

  @ApiPropertyOptional({ maxLength: 128 })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  deviceIdentifier?: string;

  @ApiPropertyOptional({ maxLength: 150 })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  deviceName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  institutionId?: string;
}

export class DisableMfaDto {
  @ApiProperty()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  currentPassword!: string;

  @ApiPropertyOptional({ example: '123456' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/)
  totpCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(6)
  @MaxLength(32)
  backupCode?: string;
}
