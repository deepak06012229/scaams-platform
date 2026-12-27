import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  Global,
  Inject,
  Injectable,
  Logger,
  Module,
  OnModuleInit,
} from '@nestjs/common';
import { AppConfigService } from '../../common/config/app-config.module';

@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  public readonly client: S3Client;
  public readonly bucket: string;

  constructor(
    @Inject(AppConfigService) private readonly config: AppConfigService,
  ) {
    this.bucket = config.storage.bucket;
    this.client = new S3Client({
      endpoint: config.storage.endpoint,
      region: config.storage.region,
      forcePathStyle: config.storage.forcePathStyle,
      credentials: {
        accessKeyId: config.storage.accessKey,
        secretAccessKey: config.storage.secretKey,
      },
    });
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.ensureBucketExists();
      this.logger.log(
        `Verified private S3/MinIO bucket "${this.bucket}" at ${this.config.storage.endpoint}`,
      );
    } catch (err) {
      this.logger.warn(
        `Object storage startup probe failed (${err instanceof Error ? err.message : String(err)}); health readiness will report down`,
      );
    }
  }

  async ping(): Promise<{ latencyMs: number }> {
    const start = Date.now();
    await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    return { latencyMs: Date.now() - start };
  }

  async ensureBucketExists(): Promise<void> {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch {
      await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
    }
  }

  async createPresignedUploadUrl(params: {
    key: string;
    contentType: string;
    sizeBytes: number;
    expiresInSeconds?: number;
  }): Promise<string> {
    const cmd = new PutObjectCommand({
      Bucket: this.bucket,
      Key: params.key,
      ContentType: params.contentType,
      ContentLength: params.sizeBytes,
    });
    return getSignedUrl(this.client, cmd, {
      expiresIn: params.expiresInSeconds ?? 120,
    });
  }

  async createPresignedDownloadUrl(params: {
    key: string;
    filename: string;
    expiresInSeconds?: number;
  }): Promise<string> {
    const safeName = params.filename.replace(/["\\\r\n]/g, '_');
    const cmd = new GetObjectCommand({
      Bucket: this.bucket,
      Key: params.key,
      ResponseContentDisposition: `attachment; filename="${safeName}"`,
    });
    return getSignedUrl(this.client, cmd, {
      expiresIn: params.expiresInSeconds ?? 180,
    });
  }

  async putObjectBuffer(
    key: string,
    body: Buffer,
    contentType = 'application/octet-stream',
  ): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
  }

  async getObjectBuffer(key: string): Promise<Buffer> {
    const res = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
    const bytes = await res.Body?.transformToByteArray();
    if (!bytes) {
      throw new Error(`Empty object body for key ${key}`);
    }
    return Buffer.from(bytes);
  }

  async headObject(key: string) {
    return this.client.send(
      new HeadObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
  }

  async deleteObject(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
  }
}

@Global()
@Module({
  providers: [StorageService],
  exports: [StorageService],
})
export class StorageModule {}
