import { Global, Inject, Injectable, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { type ParsedEnv, validateEnv } from '@scaams/validation';

@Injectable()
export class AppConfigService {
  constructor(
    @Inject(ConfigService)
    private readonly configService: ConfigService<ParsedEnv, true>,
  ) {}

  get nodeEnv(): ParsedEnv['NODE_ENV'] {
    return this.configService.get('NODE_ENV', { infer: true });
  }

  get isProduction(): boolean {
    return this.nodeEnv === 'production';
  }

  get port(): number {
    return this.configService.get('APP_PORT', { infer: true });
  }

  get appName(): string {
    return this.configService.get('APP_NAME', { infer: true });
  }

  get apiPrefix(): string {
    return this.configService.get('API_PREFIX', { infer: true });
  }

  get logLevel(): ParsedEnv['LOG_LEVEL'] {
    return this.configService.get('LOG_LEVEL', { infer: true });
  }

  get databaseUrl(): string {
    return this.configService.get('DATABASE_URL', { infer: true });
  }

  get dbPoolMax(): number {
    return this.configService.get('DB_POOL_MAX', { infer: true });
  }

  get redis() {
    return {
      host: this.configService.get('REDIS_HOST', { infer: true }),
      port: this.configService.get('REDIS_PORT', { infer: true }),
      password: this.configService.get('REDIS_PASSWORD', { infer: true }),
      db: this.configService.get('REDIS_DB', { infer: true }),
    };
  }

  get storage() {
    return {
      endpoint: this.configService.get('STORAGE_ENDPOINT', { infer: true }),
      region: this.configService.get('STORAGE_REGION', { infer: true }),
      bucket: this.configService.get('STORAGE_BUCKET', { infer: true }),
      accessKey: this.configService.get('STORAGE_ACCESS_KEY', { infer: true }),
      secretKey: this.configService.get('STORAGE_SECRET_KEY', { infer: true }),
      forcePathStyle: this.configService.get('STORAGE_FORCE_PATH_STYLE', {
        infer: true,
      }),
    };
  }

  get jwt() {
    return {
      accessSecret: this.configService.get('JWT_ACCESS_SECRET', { infer: true }),
      accessTtl: this.configService.get('JWT_ACCESS_TTL', { infer: true }),
      refreshTtlWebDays: this.configService.get('JWT_REFRESH_TTL_WEB_DAYS', {
        infer: true,
      }),
      refreshTtlMobileDays: this.configService.get('JWT_REFRESH_TTL_MOBILE_DAYS', {
        infer: true,
      }),
    };
  }

  get cryptoKeys() {
    return {
      mfaKeys: this.configService.get('APP_MFA_ENCRYPTION_KEYS_JSON', {
        infer: true,
      }),
      mfaActiveKeyId: this.configService.get('APP_MFA_ACTIVE_KEY_ID', {
        infer: true,
      }),
      wifiHmacKeys: this.configService.get('WIFI_BSSID_HMAC_KEYS_JSON', {
        infer: true,
      }),
      wifiHmacActiveVersion: this.configService.get(
        'WIFI_BSSID_ACTIVE_KEY_VERSION',
        { infer: true },
      ),
      qrHmacSecret: this.configService.get('QR_HMAC_SECRET', { infer: true }),
    };
  }

  get corsAllowedOrigins(): string[] {
    return this.configService.get('CORS_ALLOWED_ORIGINS', { infer: true });
  }

  get cookieSecure(): boolean {
    return this.configService.get('COOKIE_SECURE', { infer: true });
  }

  get smtp() {
    return {
      host: this.configService.get('SMTP_HOST', { infer: true }),
      port: this.configService.get('SMTP_PORT', { infer: true }),
      user: this.configService.get('SMTP_USER', { infer: true }),
      pass: this.configService.get('SMTP_PASS', { infer: true }),
      from: this.configService.get('MAIL_FROM', { infer: true }),
    };
  }

  get outbox() {
    return {
      pollIntervalMs: this.configService.get('OUTBOX_POLL_INTERVAL_MS', {
        infer: true,
      }),
      batchSize: this.configService.get('OUTBOX_BATCH_SIZE', { infer: true }),
    };
  }

  get clamav() {
    return {
      host: this.configService.get('CLAMAV_HOST', { infer: true }),
      port: this.configService.get('CLAMAV_PORT', { infer: true }),
      enabled: this.configService.get('CLAMAV_ENABLED', { infer: true }),
    };
  }
}

@Global()
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
      validate: validateEnv,
    }),
  ],
  providers: [AppConfigService],
  exports: [AppConfigService],
})
export class AppConfigModule {}
