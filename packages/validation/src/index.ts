import { z } from 'zod';

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const SUBDOMAIN_REGEX = /^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])?$/;

/** Minimum 10 chars with lowercase, uppercase, digit, and symbol */
export const STRONG_PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{10,128}$/;

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

const booleanStringSchema = z
  .union([z.boolean(), z.string()])
  .transform((val) => {
    if (typeof val === 'boolean') return val;
    const lower = val.trim().toLowerCase();
    return lower === 'true' || lower === '1' || lower === 'yes';
  });

const keyRingJsonSchema = z.string().transform((raw, ctx) => {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      Array.isArray(parsed) ||
      Object.keys(parsed).length === 0
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Key ring JSON must be a non-empty key-value object',
      });
      return z.NEVER;
    }
    const result: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v !== 'string' || !/^[0-9a-fA-F]{64}$/.test(v)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Key "${k}" must be a 64-character hex string (256-bit key)`,
        });
        return z.NEVER;
      }
      result[k] = v;
    }
    return result;
  } catch {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Must be valid JSON key ring',
    });
    return z.NEVER;
  }
});

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  APP_NAME: z.string().min(1).default('SCAAMS 2.0'),
  API_PREFIX: z.string().min(1).default('api/v1'),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),

  DATABASE_URL: z.string().url(),
  DB_POOL_MAX: z.coerce.number().int().min(2).max(100).default(20),

  REDIS_HOST: z.string().min(1).default('localhost'),
  REDIS_PORT: z.coerce.number().int().min(1).max(65535).default(6379),
  REDIS_PASSWORD: z.string().optional(),
  REDIS_DB: z.coerce.number().int().min(0).max(15).default(0),

  STORAGE_ENDPOINT: z.string().url(),
  STORAGE_REGION: z.string().min(1).default('ap-south-1'),
  STORAGE_BUCKET: z.string().min(1).default('scaams-private'),
  STORAGE_ACCESS_KEY: z.string().min(1),
  STORAGE_SECRET_KEY: z.string().min(1),
  STORAGE_FORCE_PATH_STYLE: booleanStringSchema.default(true),

  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_ACCESS_TTL: z.string().min(2).default('15m'),
  JWT_REFRESH_TTL_WEB_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  JWT_REFRESH_TTL_MOBILE_DAYS: z.coerce.number().int().min(1).max(180).default(30),

  APP_MFA_ENCRYPTION_KEYS_JSON: keyRingJsonSchema,
  APP_MFA_ACTIVE_KEY_ID: z.string().min(1).default('1'),

  WIFI_BSSID_HMAC_KEYS_JSON: keyRingJsonSchema,
  WIFI_BSSID_ACTIVE_KEY_VERSION: z.coerce.number().int().min(1).default(1),

  QR_HMAC_SECRET: z.string().min(32),

  CORS_ALLOWED_ORIGINS: z
    .string()
    .default('http://localhost:3000')
    .transform((s) =>
      s
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean),
    ),
  COOKIE_SECURE: booleanStringSchema.default(false),

  SMTP_HOST: z.string().min(1).default('localhost'),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().min(3).default('no-reply@scaams.local'),

  CLAMAV_HOST: z.string().default('localhost'),
  CLAMAV_PORT: z.coerce.number().int().min(1).max(65535).default(3310),
  CLAMAV_ENABLED: booleanStringSchema.default(false),

  OUTBOX_POLL_INTERVAL_MS: z.coerce.number().int().min(100).max(60000).default(1000),
  OUTBOX_BATCH_SIZE: z.coerce.number().int().min(1).max(500).default(50),

  SEED_PLATFORM_ADMIN_EMAIL: z.string().email().optional(),
  SEED_PLATFORM_ADMIN_PASSWORD: z.string().min(10).optional(),
});

export type ParsedEnv = z.infer<typeof envSchema>;

export function validateEnv(rawEnv: Record<string, unknown>): ParsedEnv {
  const parsed = envSchema.safeParse(rawEnv);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new Error(`Environment configuration validation failed: ${formatted}`);
  }
  const env = parsed.data;
  if (!env.APP_MFA_ENCRYPTION_KEYS_JSON[env.APP_MFA_ACTIVE_KEY_ID]) {
    throw new Error(
      `APP_MFA_ACTIVE_KEY_ID ("${env.APP_MFA_ACTIVE_KEY_ID}") is missing from APP_MFA_ENCRYPTION_KEYS_JSON`,
    );
  }
  if (!env.WIFI_BSSID_HMAC_KEYS_JSON[String(env.WIFI_BSSID_ACTIVE_KEY_VERSION)]) {
    throw new Error(
      `WIFI_BSSID_ACTIVE_KEY_VERSION ("${env.WIFI_BSSID_ACTIVE_KEY_VERSION}") is missing from WIFI_BSSID_HMAC_KEYS_JSON`,
    );
  }
  return env;
}

export const loginFormSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid institutional email'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password must not exceed 128 characters'),
  institutionId: z.string().uuid('Select a valid institution').optional(),
});

export const forgotPasswordFormSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter your registered email address'),
});

export const resetPasswordFormSchema = z
  .object({
    token: z
      .string()
      .trim()
      .min(32, 'Reset token appears incomplete or invalid')
      .max(256, 'Reset token is too long'),
    newPassword: z
      .string()
      .regex(
        STRONG_PASSWORD_REGEX,
        'Use 10–128 characters with uppercase, lowercase, number, and symbol',
      ),
    confirmPassword: z.string().min(1, 'Confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export const mfaChallengeFormSchema = z.object({
  mfaChallengeToken: z.string().min(32),
  mode: z.enum(['totp', 'backup']),
  code: z.string().trim().min(6, 'Enter your verification code').max(32),
});

export const changePasswordFormSchema = z
  .object({
    currentPassword: z.string().min(8, 'Enter your current password').max(128),
    newPassword: z
      .string()
      .regex(
        STRONG_PASSWORD_REGEX,
        'Use 10–128 characters with uppercase, lowercase, number, and symbol',
      ),
    confirmPassword: z.string().min(1, 'Confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export type LoginFormInput = z.infer<typeof loginFormSchema>;
export type ForgotPasswordFormInput = z.infer<typeof forgotPasswordFormSchema>;
export type ResetPasswordFormInput = z.infer<typeof resetPasswordFormSchema>;
export type MfaChallengeFormInput = z.infer<typeof mfaChallengeFormSchema>;
export type ChangePasswordFormInput = z.infer<typeof changePasswordFormSchema>;
