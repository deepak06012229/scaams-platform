import net from 'node:net';
import path from 'node:path';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  Module,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import {
  ErrorCodes,
  OUTBOX_TOPICS,
  PERMISSIONS,
  QUEUES,
} from '@scaams/constants';
import type { AuthenticatedActor } from '@scaams/shared-types';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import type { FileAsset } from '../../../../../../prisma/generated/client';
import { AppConfigService } from '../../../common/config/app-config.module';
import { CurrentUser, RequirePermissions } from '../../../common/decorators';
import { DomainException } from '../../../common/exceptions/domain.exception';
import { sha256Hex } from '../../../common/utils/crypto.util';
import { generateUuidV7 } from '../../../common/utils/uuid.util';
import {
  PrismaService,
  type TransactionClient,
} from '../../../infrastructure/database/prisma.module';
import { OutboxWriterService } from '../../../infrastructure/outbox/outbox.module';
import { RateLimitService } from '../../../infrastructure/redis/redis.module';
import { StorageService } from '../../../infrastructure/storage/storage.module';
import { SubjectsModule, SubjectsService } from '../../academic/subjects/subjects.module';
import {
  AuditLogsModule,
  AuditLogsService,
} from '../../governance/audit-logs/audit-logs.module';
import { ParentsModule, ParentsService } from '../../people/parents/parents.module';

export const MAX_UPLOAD_BYTES = 26_214_400; // 25 MiB
const DOWNLOAD_URL_TTL_SECONDS = 120;
const EICAR_SIGNATURE =
  'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

const BLOCKED_EXTENSIONS = new Set([
  '.exe',
  '.dll',
  '.bat',
  '.cmd',
  '.sh',
  '.ps1',
  '.msi',
  '.js',
  '.mjs',
  '.cjs',
  '.html',
  '.htm',
  '.svg',
  '.php',
  '.jsp',
  '.vbs',
  '.jar',
  '.apk',
]);

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
  'text/csv',
  'application/csv',
  'application/zip',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);

const EXTENSION_MIME_COMPATIBILITY: Record<string, string[]> = {
  '.pdf': ['application/pdf'],
  '.png': ['image/png'],
  '.jpg': ['image/jpeg'],
  '.jpeg': ['image/jpeg'],
  '.webp': ['image/webp'],
  '.txt': ['text/plain'],
  '.csv': ['text/csv', 'application/csv', 'text/plain'],
  '.zip': ['application/zip'],
  '.doc': ['application/msword'],
  '.docx': [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/zip',
  ],
  '.xlsx': [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/zip',
  ],
  '.pptx': [
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/zip',
  ],
};

export type AttachmentTargetField =
  | 'assignmentId'
  | 'submissionId'
  | 'submissionVersionId'
  | 'courseResourceId'
  | 'attendanceCorrectionId'
  | 'announcementId'
  | 'activityId';

function sanitizeFilename(raw: string): string {
  const base = path.basename(raw.trim()).replace(/[\r\n\t\0/\\]+/g, '_');
  const cleaned = base.replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 255);
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    throw new DomainException(
      HttpStatus.BAD_REQUEST,
      ErrorCodes.VALIDATION_ERROR,
      'Invalid originalFilename supplied',
    );
  }
  return cleaned;
}

function inspectMagicBytes(
  buf: Buffer,
  declaredMime: string,
): { safe: boolean; detectedMime: string | null; reason?: string } {
  if (buf.length === 0) {
    return { safe: false, detectedMime: null, reason: 'Empty file buffer' };
  }

  // Block PE/ELF/Mach-O executables & active script/HTML payloads disguised as docs
  if (
    (buf.length >= 2 && buf[0] === 0x4d && buf[1] === 0x5a) || // PE/MZ .exe/.dll
    (buf.length >= 4 &&
      buf[0] === 0x7f &&
      buf[1] === 0x45 &&
      buf[2] === 0x4c &&
      buf[3] === 0x46) // ELF binary
  ) {
    return {
      safe: false,
      detectedMime: 'application/x-executable',
      reason: 'Executable binary signature rejected',
    };
  }

  const headText = buf.subarray(0, Math.min(buf.length, 512)).toString('utf8');
  if (
    /<\s*script\b|<\s*!doctype\s+html|<\s*html\b|<\s*svg\b/i.test(headText)
  ) {
    return {
      safe: false,
      detectedMime: 'text/html',
      reason: 'Active markup/script payload rejected',
    };
  }

  if (buf.toString('latin1').includes(EICAR_SIGNATURE)) {
    return {
      safe: false,
      detectedMime: declaredMime,
      reason: 'EICAR test malware signature detected',
    };
  }

  // Magic-byte signature detection
  if (buf.subarray(0, 5).toString('ascii') === '%PDF-') {
    if (declaredMime !== 'application/pdf') {
      return { safe: false, detectedMime: 'application/pdf', reason: 'MIME mismatch against PDF magic header' };
    }
    return { safe: true, detectedMime: 'application/pdf' };
  }

  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    if (declaredMime !== 'image/png') {
      return { safe: false, detectedMime: 'image/png', reason: 'MIME mismatch against PNG magic header' };
    }
    return { safe: true, detectedMime: 'image/png' };
  }

  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    if (declaredMime !== 'image/jpeg') {
      return { safe: false, detectedMime: 'image/jpeg', reason: 'MIME mismatch against JPEG magic header' };
    }
    return { safe: true, detectedMime: 'image/jpeg' };
  }

  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    if (declaredMime !== 'image/webp') {
      return { safe: false, detectedMime: 'image/webp', reason: 'MIME mismatch against WEBP magic header' };
    }
    return { safe: true, detectedMime: 'image/webp' };
  }

  if (
    buf.length >= 4 &&
    buf[0] === 0x50 &&
    buf[1] === 0x4b &&
    (buf[2] === 0x03 || buf[2] === 0x05) &&
    (buf[3] === 0x04 || buf[3] === 0x06)
  ) {
    const zipCompatible = new Set([
      'application/zip',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ]);
    if (!zipCompatible.has(declaredMime)) {
      return { safe: false, detectedMime: 'application/zip', reason: 'MIME mismatch against OOXML/ZIP header' };
    }
    return { safe: true, detectedMime: declaredMime };
  }

  if (
    buf.length >= 4 &&
    buf[0] === 0xd0 &&
    buf[1] === 0xcf &&
    buf[2] === 0x11 &&
    buf[3] === 0xe0
  ) {
    if (declaredMime !== 'application/msword') {
      return { safe: false, detectedMime: 'application/msword', reason: 'MIME mismatch against OLE2 DOC header' };
    }
    return { safe: true, detectedMime: 'application/msword' };
  }

  if (
    declaredMime === 'text/plain' ||
    declaredMime === 'text/csv' ||
    declaredMime === 'application/csv'
  ) {
    if (buf.includes(0x00)) {
      return { safe: false, detectedMime: 'application/octet-stream', reason: 'Binary NUL bytes in text/CSV file' };
    }
    return {
      safe: true,
      detectedMime: declaredMime === 'application/csv' ? 'text/csv' : declaredMime,
    };
  }

  return {
    safe: false,
    detectedMime: null,
    reason: `Uploaded content does not match declared MIME type "${declaredMime}"`,
  };
}

async function scanWithClamAv(
  host: string,
  port: number,
  buffer: Buffer,
): Promise<{ clean: boolean; signature?: string }> {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    const chunks: Buffer[] = [];
    socket.setTimeout(15000);

    socket.on('connect', () => {
      socket.write(Buffer.from('zINSTREAM\0', 'ascii'));
      const chunkSize = 64 * 1024;
      for (let offset = 0; offset < buffer.length; offset += chunkSize) {
        const slice = buffer.subarray(offset, offset + chunkSize);
        const lenBuf = Buffer.alloc(4);
        lenBuf.writeUInt32BE(slice.length, 0);
        socket.write(lenBuf);
        socket.write(slice);
      }
      socket.write(Buffer.alloc(4, 0));
    });

    socket.on('data', (chunk) => chunks.push(chunk));
    socket.on('error', (err) => reject(err));
    socket.on('timeout', () => {
      socket.destroy();
      reject(new Error('ClamAV scan socket timed out'));
    });
    socket.on('end', () => {
      const response = Buffer.concat(chunks).toString('utf8').replace(/\0/g, '').trim();
      if (response.endsWith('OK')) {
        resolve({ clean: true });
      } else {
        resolve({ clean: false, signature: response });
      }
    });
  });
}

export function serializeFileAsset(asset: FileAsset) {
  return {
    id: asset.id,
    institutionId: asset.institutionId,
    uploadedByUserId: asset.uploadedByUserId,
    assignmentId: asset.assignmentId,
    submissionId: asset.submissionId,
    submissionVersionId: asset.submissionVersionId,
    courseResourceId: asset.courseResourceId,
    attendanceCorrectionId: asset.attendanceCorrectionId,
    announcementId: asset.announcementId,
    activityId: asset.activityId,
    fileCategory: asset.fileCategory,
    uploadStatus: asset.uploadStatus,
    originalFilename: asset.originalFilename,
    declaredMimeType: asset.declaredMimeType,
    detectedMimeType: asset.detectedMimeType,
    sizeBytes: Number(asset.sizeBytes),
    checksumSha256: asset.checksumSha256,
    scanStatus: asset.scanStatus,
    uploadedAt: asset.uploadedAt,
    scannedAt: asset.scannedAt,
    createdAt: asset.createdAt,
  };
}

export class PresignUploadDto {
  @ApiProperty({
    enum: [
      'ASSIGNMENT_MATERIAL',
      'SUBMISSION_DOCUMENT',
      'COURSE_RESOURCE',
      'EVENT_POSTER',
      'ANNOUNCEMENT_ATTACHMENT',
      'ACTIVITY_CERTIFICATE',
      'REPORT_EXPORT',
      'BULK_IMPORT',
      'PROFILE_AVATAR',
      'ATTENDANCE_EVIDENCE',
      'OTHER',
    ],
  })
  @IsEnum([
    'ASSIGNMENT_MATERIAL',
    'SUBMISSION_DOCUMENT',
    'COURSE_RESOURCE',
    'EVENT_POSTER',
    'ANNOUNCEMENT_ATTACHMENT',
    'ACTIVITY_CERTIFICATE',
    'REPORT_EXPORT',
    'BULK_IMPORT',
    'PROFILE_AVATAR',
    'ATTENDANCE_EVIDENCE',
    'OTHER',
  ])
  fileCategory!:
    | 'ASSIGNMENT_MATERIAL'
    | 'SUBMISSION_DOCUMENT'
    | 'COURSE_RESOURCE'
    | 'EVENT_POSTER'
    | 'ANNOUNCEMENT_ATTACHMENT'
    | 'ACTIVITY_CERTIFICATE'
    | 'REPORT_EXPORT'
    | 'BULK_IMPORT'
    | 'PROFILE_AVATAR'
    | 'ATTENDANCE_EVIDENCE'
    | 'OTHER';

  @ApiProperty({ example: 'lecture_notes_unit1.pdf' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  originalFilename!: string;

  @ApiProperty({ example: 'application/pdf' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  declaredMimeType!: string;

  @ApiProperty({ example: 102400, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  sizeBytes!: number;
}

export class CompleteUploadDto {
  @ApiPropertyOptional({
    description: 'Optional 64-char hex SHA-256 checksum for integrity cross-check',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @Length(64, 64)
  clientChecksumSha256?: string;
}

@Injectable()
export class FilesService {
  private readonly logger = new Logger(FilesService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(StorageService) private readonly storage: StorageService,
    @Inject(OutboxWriterService) private readonly outbox: OutboxWriterService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
    @Inject(RateLimitService) private readonly rateLimit: RateLimitService,
    @Inject(AppConfigService) private readonly config: AppConfigService,
    @Inject(SubjectsService) private readonly subjectsService: SubjectsService,
    @Inject(ParentsService) private readonly parentsService: ParentsService,
  ) {}

  /**
   * Reusable helper to bind clean, unattached FileAssets exclusively to one domain entity.
   */
  async attachCleanFilesToEntity(
    tx: TransactionClient,
    params: {
      institutionId: string;
      actorUserId: string;
      isPrincipal: boolean;
      fileAssetIds: string[];
      targetField: AttachmentTargetField;
      targetId: string;
    },
  ): Promise<void> {
    const uniqueIds = Array.from(new Set(params.fileAssetIds));
    if (uniqueIds.length === 0) return;

    const assets = await tx.fileAsset.findMany({
      where: {
        id: { in: uniqueIds },
        institutionId: params.institutionId,
        deletedAt: null,
      },
    });

    if (assets.length !== uniqueIds.length) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'One or more attachment FileAssets were not found in this institution',
      );
    }

    for (const a of assets) {
      if (!params.isPrincipal && a.uploadedByUserId !== params.actorUserId) {
        throw new DomainException(
          HttpStatus.FORBIDDEN,
          ErrorCodes.FORBIDDEN_SCOPE,
          `Cannot attach file "${a.originalFilename}" uploaded by another user`,
        );
      }
      if (a.uploadStatus !== 'UPLOADED' || a.scanStatus !== 'CLEAN') {
        throw new DomainException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCodes.FILE_SCAN_NOT_CLEAN,
          `File "${a.originalFilename}" must complete upload and pass malware scanning before attachment (upload=${a.uploadStatus}, scan=${a.scanStatus})`,
        );
      }

      const currentLink =
        a.assignmentId ??
        a.submissionId ??
        a.submissionVersionId ??
        a.courseResourceId ??
        a.attendanceCorrectionId ??
        a.announcementId ??
        a.activityId;
      if (currentLink !== null && currentLink !== params.targetId) {
        throw new DomainException(
          HttpStatus.CONFLICT,
          ErrorCodes.CONFLICT_STATE,
          `File "${a.originalFilename}" is already attached to another record`,
        );
      }
    }

    await tx.fileAsset.updateMany({
      where: { id: { in: uniqueIds }, institutionId: params.institutionId },
      data: { [params.targetField]: params.targetId },
    });
  }

  async presignUpload(actor: AuthenticatedActor, dto: PresignUploadDto) {
    const institutionId = actor.activeInstitutionId!;

    await this.rateLimit.assertWithinLimit({
      bucketKey: `files:presign:${institutionId}:${actor.userId}`,
      limit: 30,
      windowSeconds: 60,
      message: 'File upload initiation rate limit exceeded (max 30/min)',
    });

    if (dto.sizeBytes > MAX_UPLOAD_BYTES) {
      throw new DomainException(
        HttpStatus.PAYLOAD_TOO_LARGE,
        ErrorCodes.FILE_TOO_LARGE,
        `File exceeds maximum allowed size of ${MAX_UPLOAD_BYTES} bytes (25 MB)`,
      );
    }

    const safeFilename = sanitizeFilename(dto.originalFilename);
    const ext = path.extname(safeFilename).toLowerCase();
    if (BLOCKED_EXTENSIONS.has(ext)) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.UNSUPPORTED_MIME,
        `File extension "${ext}" is blocked for security reasons`,
      );
    }

    if (!ALLOWED_MIME_TYPES.has(dto.declaredMimeType)) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.UNSUPPORTED_MIME,
        `Unsupported MIME type "${dto.declaredMimeType}"`,
      );
    }

    const compat = EXTENSION_MIME_COMPATIBILITY[ext];
    if (compat && !compat.includes(dto.declaredMimeType)) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.UNSUPPORTED_MIME,
        `File extension "${ext}" does not match declared MIME "${dto.declaredMimeType}"`,
      );
    }

    const fileAssetId = generateUuidV7();
    const storageKey = `institutions/${institutionId}/uploads/${fileAssetId}/${safeFilename}`;
    const expiresInSeconds = 120;

    await this.prisma.runInTransaction(
      async (tx) => {
        await tx.fileAsset.create({
          data: {
            id: fileAssetId,
            institutionId,
            uploadedByUserId: actor.userId,
            fileCategory: dto.fileCategory,
            uploadStatus: 'INITIATED',
            storageBucket: this.storage.bucket,
            storageKey,
            originalFilename: safeFilename,
            declaredMimeType: dto.declaredMimeType,
            sizeBytes: BigInt(dto.sizeBytes),
            scanStatus: 'PENDING',
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'STUDENT',
            action: 'FILE_UPLOAD_INITIATED',
            entityType: 'FileAsset',
            entityId: fileAssetId,
            newValues: {
              fileCategory: dto.fileCategory,
              originalFilename: safeFilename,
              declaredMimeType: dto.declaredMimeType,
              sizeBytes: dto.sizeBytes,
            },
          },
          tx,
        );
      },
      { institutionId, userId: actor.userId },
    );

    const uploadUrl = await this.storage.createPresignedUploadUrl({
      key: storageKey,
      contentType: dto.declaredMimeType,
      sizeBytes: dto.sizeBytes,
      expiresInSeconds,
    });

    return {
      fileAssetId,
      uploadUrl,
      uploadHeaders: { 'Content-Type': dto.declaredMimeType },
      expiresInSeconds,
    };
  }

  async completeUpload(
    actor: AuthenticatedActor,
    fileAssetId: string,
    dto: CompleteUploadDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const asset = await this.prisma.fileAsset.findFirst({
      where: { id: fileAssetId, institutionId, deletedAt: null },
    });
    if (!asset) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'File asset not found',
      );
    }
    if (asset.uploadedByUserId !== actor.userId) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Only the original uploader may complete this file upload',
      );
    }
    if (asset.uploadStatus !== 'INITIATED') {
      throw new DomainException(
        HttpStatus.CONFLICT,
        ErrorCodes.CONFLICT_STATE,
        `Cannot complete upload from state "${asset.uploadStatus}"`,
      );
    }

    let head;
    try {
      head = await this.storage.headObject(asset.storageKey);
    } catch {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'Uploaded object was not found in private storage; upload via presigned URL first',
      );
    }

    const actualLength = head.ContentLength ?? 0;
    if (actualLength <= 0 || actualLength > MAX_UPLOAD_BYTES) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.FILE_TOO_LARGE,
        'Uploaded object size is empty or exceeds maximum allowed size',
      );
    }

    const objectBuffer = await this.storage.getObjectBuffer(asset.storageKey);
    const serverChecksum = sha256Hex(objectBuffer);
    if (
      dto.clientChecksumSha256 &&
      dto.clientChecksumSha256 !== serverChecksum
    ) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'Uploaded object SHA-256 checksum mismatch',
      );
    }

    const now = new Date();
    const updated = await this.prisma.runInTransaction(
      async (tx) => {
        const saved = await tx.fileAsset.update({
          where: { id: asset.id },
          data: {
            uploadStatus: 'UPLOADED',
            scanStatus: 'PENDING',
            uploadedAt: now,
            sizeBytes: BigInt(objectBuffer.length),
            checksumSha256: serverChecksum,
          },
        });

        await this.outbox.enqueue(tx, {
          institutionId,
          aggregateType: 'FileAsset',
          aggregateId: asset.id,
          eventType: OUTBOX_TOPICS.FILE_SCAN_MALWARE,
          queueName: QUEUES.FILES_SECURITY,
          idempotencyKey: `files.scan_malware:${asset.id}`,
          payload: {
            fileAssetId: asset.id,
            institutionId,
            storageKey: asset.storageKey,
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'STUDENT',
            action: 'FILE_UPLOAD_COMPLETED',
            entityType: 'FileAsset',
            entityId: asset.id,
            newValues: {
              sizeBytes: objectBuffer.length,
              checksumSha256: serverChecksum,
            },
          },
          tx,
        );

        return saved;
      },
      { institutionId, userId: actor.userId },
    );

    return {
      fileAssetId: updated.id,
      uploadStatus: updated.uploadStatus,
      scanStatus: updated.scanStatus,
      checksumSha256: updated.checksumSha256,
    };
  }

  /**
   * Executes magic-byte validation, EICAR check, and optional ClamAV INSTREAM scan.
   * Marks CLEAN (satisfying chk_file_clean_verified) or INFECTED/FAILED.
   */
  async scanFileAsset(fileAssetId: string): Promise<FileAsset | null> {
    const asset = await this.prisma.fileAsset.findUnique({
      where: { id: fileAssetId },
    });
    if (!asset || asset.deletedAt !== null) {
      return null;
    }
    if (asset.uploadStatus !== 'UPLOADED') {
      return asset;
    }
    if (asset.scanStatus === 'CLEAN' || asset.scanStatus === 'INFECTED') {
      return asset;
    }

    let buffer: Buffer;
    try {
      buffer = await this.storage.getObjectBuffer(asset.storageKey);
    } catch (err) {
      this.logger.error(
        `Failed to fetch storage object for scan (${fileAssetId}): ${err instanceof Error ? err.message : String(err)}`,
      );
      return this.prisma.fileAsset.update({
        where: { id: asset.id },
        data: { scanStatus: 'FAILED', scannedAt: new Date() },
      });
    }

    const magicCheck = inspectMagicBytes(buffer, asset.declaredMimeType);
    const serverChecksum = asset.checksumSha256 ?? sha256Hex(buffer);
    let finalScanStatus: 'CLEAN' | 'INFECTED' | 'FAILED' = 'CLEAN';
    let scanReason: string | null = null;

    if (!magicCheck.safe || !magicCheck.detectedMime) {
      finalScanStatus = 'INFECTED';
      scanReason = magicCheck.reason ?? 'Failed magic-byte inspection';
    } else if (this.config.clamav.enabled) {
      try {
        const av = await scanWithClamAv(
          this.config.clamav.host,
          this.config.clamav.port,
          buffer,
        );
        if (!av.clean) {
          finalScanStatus = 'INFECTED';
          scanReason = av.signature ?? 'ClamAV malware match';
        }
      } catch (err) {
        this.logger.error(
          `ClamAV daemon error for ${fileAssetId}: ${err instanceof Error ? err.message : String(err)}`,
        );
        finalScanStatus = 'FAILED';
        scanReason = 'Antivirus engine unavailable';
      }
    }

    if (finalScanStatus === 'INFECTED') {
      // Quarantine by removing raw infected object bytes from bucket
      await this.storage.deleteObject(asset.storageKey).catch(() => undefined);
    }

    const updated = await this.prisma.runInTransaction(
      async (tx) => {
        const saved = await tx.fileAsset.update({
          where: { id: asset.id },
          data: {
            scanStatus: finalScanStatus,
            detectedMimeType: magicCheck.detectedMime ?? asset.declaredMimeType,
            checksumSha256: serverChecksum,
            scannedAt: new Date(),
          },
        });

        await this.auditLogs.record(
          {
            institutionId: asset.institutionId,
            actorUserId: asset.uploadedByUserId,
            actorType: 'SYSTEM_JOB',
            actorRole: null,
            action: 'FILE_SCAN_COMPLETED',
            entityType: 'FileAsset',
            entityId: asset.id,
            newValues: {
              scanStatus: finalScanStatus,
              detectedMimeType: saved.detectedMimeType,
              reason: scanReason,
            },
          },
          tx,
        );

        return saved;
      },
      { institutionId: asset.institutionId, userId: asset.uploadedByUserId },
    );

    return updated;
  }

  private async assertActorCanAccessFile(
    actor: AuthenticatedActor,
    asset: FileAsset,
    forDownload: boolean,
  ): Promise<void> {
    if (asset.uploadedByUserId === actor.userId) {
      return;
    }
    if (actor.roles.includes('PRINCIPAL')) {
      return;
    }

    const institutionId = actor.activeInstitutionId!;
    const visibilityWhere =
      await this.subjectsService.buildOfferingVisibilityWhere(actor);

    if (asset.assignmentId) {
      const asgn = await this.prisma.assignment.findFirst({
        where: {
          id: asset.assignmentId,
          institutionId,
          deletedAt: null,
          subjectOffering: visibilityWhere,
        },
        select: { status: true },
      });
      if (!asgn) {
        throw new DomainException(
          HttpStatus.FORBIDDEN,
          ErrorCodes.FORBIDDEN_SCOPE,
          'Assignment attachment is outside your visibility scope',
        );
      }
      if (
        (actor.roles.includes('STUDENT') || actor.roles.includes('PARENT')) &&
        !actor.roles.includes('TEACHER') &&
        !actor.roles.includes('HOD') &&
        asgn.status === 'DRAFT'
      ) {
        throw new DomainException(
          HttpStatus.FORBIDDEN,
          ErrorCodes.FORBIDDEN_SCOPE,
          'Draft assignment attachments are not accessible yet',
        );
      }
      return;
    }

    if (asset.courseResourceId) {
      const res = await this.prisma.courseResource.findFirst({
        where: {
          id: asset.courseResourceId,
          institutionId,
          deletedAt: null,
          subjectOffering: visibilityWhere,
        },
        select: { isPublished: true },
      });
      if (!res) {
        throw new DomainException(
          HttpStatus.FORBIDDEN,
          ErrorCodes.FORBIDDEN_SCOPE,
          'Course resource file is outside your visibility scope',
        );
      }
      if (
        (actor.roles.includes('STUDENT') || actor.roles.includes('PARENT')) &&
        !actor.roles.includes('TEACHER') &&
        !actor.roles.includes('HOD') &&
        !res.isPublished
      ) {
        throw new DomainException(
          HttpStatus.FORBIDDEN,
          ErrorCodes.FORBIDDEN_SCOPE,
          'Unpublished course resource files are restricted',
        );
      }
      return;
    }

    if (asset.submissionId || asset.submissionVersionId) {
      const submission = asset.submissionId
        ? await this.prisma.assignmentSubmission.findFirst({
            where: { id: asset.submissionId, institutionId },
            include: { assignment: { select: { subjectOfferingId: true } } },
          })
        : (
            await this.prisma.assignmentSubmissionVersion.findFirst({
              where: { id: asset.submissionVersionId!, institutionId },
              include: {
                submission: {
                  include: { assignment: { select: { subjectOfferingId: true } } },
                },
              },
            })
          )?.submission;

      if (!submission) {
        throw new DomainException(
          HttpStatus.FORBIDDEN,
          ErrorCodes.FORBIDDEN_SCOPE,
          'Submission file reference not found',
        );
      }

      if (
        actor.roles.includes('STUDENT') &&
        actor.studentProfileId === submission.studentProfileId
      ) {
        return;
      }

      if (actor.roles.includes('HOD') || actor.roles.includes('TEACHER')) {
        const off = await this.prisma.subjectOffering.findFirst({
          where: {
            AND: [
              { id: submission.assignment.subjectOfferingId },
              visibilityWhere,
            ],
          },
          select: { id: true },
        });
        if (off) return;
      }

      if (actor.roles.includes('PARENT') && actor.membershipId) {
        const link = await this.parentsService.assertParentChildAccess(
          institutionId,
          actor.membershipId,
          submission.studentProfileId,
          forDownload ? 'canDownloadSubmissionFiles' : 'canViewAssignments',
        ).catch(() => null);
        if (link) {
          return;
        }
        throw new DomainException(
          HttpStatus.FORBIDDEN,
          forDownload
            ? ErrorCodes.PARENT_DOWNLOAD_RESTRICTED
            : ErrorCodes.FORBIDDEN_SCOPE,
          forDownload
            ? 'Parents cannot download student submission files unless explicitly permitted'
            : 'Parent cannot access submission files for this student',
        );
      }

      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Submission file is outside your scope',
      );
    }

    if (asset.attendanceCorrectionId) {
      if (actor.roles.includes('HOD')) {
        const reqRow = await this.prisma.attendanceCorrectionRequest.findFirst({
          where: {
            id: asset.attendanceCorrectionId,
            institutionId,
            lectureSession: {
              subjectOffering: {
                OR: [
                  { subject: { departmentId: { in: actor.headedDepartmentIds } } },
                  { academicClass: { departmentId: { in: actor.headedDepartmentIds } } },
                ],
              },
            },
          },
        });
        if (reqRow) return;
      }
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Attendance correction evidence is outside your authority',
      );
    }

    if (asset.announcementId || asset.activityId) {
      return;
    }

    throw new DomainException(
      HttpStatus.FORBIDDEN,
      ErrorCodes.FORBIDDEN_SCOPE,
      'Private unattached files may only be accessed by the uploader or Principal',
    );
  }

  async getMetadata(actor: AuthenticatedActor, id: string) {
    const institutionId = actor.activeInstitutionId!;
    const asset = await this.prisma.fileAsset.findFirst({
      where: { id, institutionId, deletedAt: null },
    });
    if (!asset) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'File asset not found',
      );
    }

    await this.assertActorCanAccessFile(actor, asset, false);
    return serializeFileAsset(asset);
  }

  async getDownloadUrl(actor: AuthenticatedActor, id: string) {
    const institutionId = actor.activeInstitutionId!;
    const asset = await this.prisma.fileAsset.findFirst({
      where: { id, institutionId, deletedAt: null },
    });
    if (!asset) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'File asset not found',
      );
    }

    await this.assertActorCanAccessFile(actor, asset, true);

    if (asset.uploadStatus !== 'UPLOADED' || asset.scanStatus !== 'CLEAN') {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.FILE_SCAN_NOT_CLEAN,
        `File cannot be downloaded until upload completes and scan status is CLEAN (current uploadStatus=${asset.uploadStatus}, scanStatus=${asset.scanStatus})`,
      );
    }

    const downloadUrl = await this.storage.createPresignedDownloadUrl({
      key: asset.storageKey,
      filename: asset.originalFilename,
      expiresInSeconds: DOWNLOAD_URL_TTL_SECONDS,
    });
    const expiresAt = new Date(
      Date.now() + DOWNLOAD_URL_TTL_SECONDS * 1000,
    ).toISOString();

    await this.auditLogs.record({
      institutionId,
      actorUserId: actor.userId,
      actorRole: actor.roles[0] ?? 'STUDENT',
      action: 'FILE_DOWNLOAD_SIGNED',
      entityType: 'FileAsset',
      entityId: asset.id,
      newValues: { originalFilename: asset.originalFilename },
    });

    return {
      downloadUrl,
      expiresAt,
      expiresInSeconds: DOWNLOAD_URL_TTL_SECONDS,
      originalFilename: asset.originalFilename,
      detectedMimeType: asset.detectedMimeType,
      checksumSha256: asset.checksumSha256,
    };
  }

  async deleteFile(actor: AuthenticatedActor, id: string) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const asset = await tx.fileAsset.findFirst({
          where: { id, institutionId, deletedAt: null },
        });
        if (!asset) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'File asset not found',
          );
        }

        const isPrincipal = actor.roles.includes('PRINCIPAL');
        if (!isPrincipal && asset.uploadedByUserId !== actor.userId) {
          throw new DomainException(
            HttpStatus.FORBIDDEN,
            ErrorCodes.FORBIDDEN_SCOPE,
            'Only the uploader or Principal can delete this file',
          );
        }

        const isAttached =
          asset.assignmentId ||
          asset.submissionId ||
          asset.submissionVersionId ||
          asset.courseResourceId ||
          asset.attendanceCorrectionId ||
          asset.announcementId ||
          asset.activityId;
        if (isAttached) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.RESOURCE_IN_USE,
            'Attached files cannot be deleted directly',
          );
        }

        const deletedAt = new Date();
        await tx.fileAsset.update({
          where: { id: asset.id },
          data: { deletedAt },
        });

        await this.storage.deleteObject(asset.storageKey).catch(() => undefined);

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'STUDENT',
            action: 'FILE_DELETED',
            entityType: 'FileAsset',
            entityId: asset.id,
          },
          tx,
        );

        return { deletedAt };
      },
      { institutionId, userId: actor.userId },
    );
  }
}

@ApiTags('Files & Secure Storage')
@ApiBearerAuth()
@Controller('files')
export class FilesController {
  constructor(
    @Inject(FilesService) private readonly service: FilesService,
  ) {}

  @Post('presign-upload')
  @RequirePermissions(PERMISSIONS.FILE_UPLOAD)
  @ApiOperation({
    summary:
      'Initiate private S3/MinIO upload via short-lived presigned PUT URL (max 25 MB, allowlisted MIME)',
  })
  presignUpload(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: PresignUploadDto,
  ) {
    return this.service.presignUpload(actor, dto);
  }

  @Post(':id/complete')
  @HttpCode(HttpStatus.ACCEPTED)
  @RequirePermissions(PERMISSIONS.FILE_UPLOAD)
  @ApiOperation({
    summary:
      'Verify object upload, compute authoritative SHA-256, and enqueue magic-byte + ClamAV scan',
  })
  completeUpload(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CompleteUploadDto,
  ) {
    return this.service.completeUpload(actor, id, dto);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.FILE_DOWNLOAD)
  @ApiOperation({ summary: 'Inspect FileAsset scan status & sanitized metadata' })
  getMetadata(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.getMetadata(actor, id);
  }

  @Get(':id/download-url')
  @RequirePermissions(PERMISSIONS.FILE_DOWNLOAD)
  @ApiOperation({
    summary:
      'Issue short-lived signed download URL ONLY after clean scan verification and parent-permission checks',
  })
  getDownloadUrl(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.getDownloadUrl(actor, id);
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.FILE_UPLOAD)
  @ApiOperation({ summary: 'Soft-delete unattached uploaded file asset' })
  deleteFile(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.deleteFile(actor, id);
  }
}

@Module({
  imports: [AuditLogsModule, SubjectsModule, ParentsModule],
  controllers: [FilesController],
  providers: [FilesService],
  exports: [FilesService],
})
export class FilesModule {}
