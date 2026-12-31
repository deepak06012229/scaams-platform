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
  Query,
  Req,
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
import type { AuthenticatedActor, ClientPlatformName } from '@scaams/shared-types';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import type { Request } from 'express';
import type {
  LectureSession,
  Prisma,
} from '../../../../../../prisma/generated/client';
import { AppConfigService } from '../../../common/config/app-config.module';
import { CurrentUser, RequirePermissions } from '../../../common/decorators';
import {
  PaginationQueryDto,
  buildPaginationMeta,
  resolveSortField,
} from '../../../common/dto/pagination-query.dto';
import { DomainException } from '../../../common/exceptions/domain.exception';
import {
  computeWifiBssidHmac,
  hmacSha256Hex,
  randomTokenHex,
  sha256Hex,
  timingSafeEqualHex,
} from '../../../common/utils/crypto.util';
import { assertDepartmentScope } from '../../../common/utils/scope.util';
import { generateUuidV7 } from '../../../common/utils/uuid.util';
import {
  PrismaService,
  type TransactionClient,
} from '../../../infrastructure/database/prisma.module';
import { OutboxWriterService } from '../../../infrastructure/outbox/outbox.module';
import {
  CacheService,
  RateLimitService,
} from '../../../infrastructure/redis/redis.module';
import { SubjectsModule, SubjectsService } from '../../academic/subjects/subjects.module';
import { FilesModule, FilesService } from '../../content/files/files.module';
import {
  AuditLogsModule,
  AuditLogsService,
} from '../../governance/audit-logs/audit-logs.module';
import {
  EnrollmentsModule,
  EnrollmentsService,
} from '../../people/enrollments/enrollments.module';
import { ParentsModule, ParentsService } from '../../people/parents/parents.module';
import { StudentsModule, StudentsService } from '../../people/students/students.module';

const MAC_REGEX = /^([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$/;
const DEFAULT_ATTENDANCE_THRESHOLD_PCT = 75;

interface QrClaims {
  v: 1;
  tid: string;
  sid: string;
  iid: string;
  seq: number;
  exp: number;
  nonce: string;
}

interface CachedQrState {
  qrPayload: string;
  tokenId: string;
  sequenceNo: number;
  issuedAt: string;
  expiresAt: string;
}

function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function boolTransform({
  obj,
  key,
}: {
  obj: Record<string, unknown>;
  key: string;
}) {
  const raw = obj[key];
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (raw === true || raw === 'true' || raw === '1') return true;
  if (raw === false || raw === 'false' || raw === '0') return false;
  return raw;
}

export class ListSessionsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  subjectOfferingId?: string;

  @ApiPropertyOptional({ enum: ['SCHEDULED', 'ACTIVE', 'LOCKED', 'CANCELLED'] })
  @IsOptional()
  @IsEnum(['SCHEDULED', 'ACTIVE', 'LOCKED', 'CANCELLED'])
  status?: 'SCHEDULED' | 'ACTIVE' | 'LOCKED' | 'CANCELLED';

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  toDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  staffProfileId?: string;
}

export class CreateLectureSessionDto {
  @ApiProperty()
  @IsUUID()
  subjectOfferingId!: string;

  @ApiProperty({ example: '2026-08-10' })
  @IsDateString()
  sessionDate!: string;

  @ApiProperty({ example: '2026-08-10T04:30:00.000Z' })
  @IsDateString()
  scheduledStartAt!: string;

  @ApiProperty({ example: '2026-08-10T05:30:00.000Z' })
  @IsDateString()
  scheduledEndAt!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  topic?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  roomNumber?: string;

  @ApiPropertyOptional({
    enum: ['REGULAR', 'EXTRA', 'PRACTICAL', 'TUTORIAL', 'REMEDIAL'],
    default: 'REGULAR',
  })
  @IsOptional()
  @IsEnum(['REGULAR', 'EXTRA', 'PRACTICAL', 'TUTORIAL', 'REMEDIAL'])
  sessionType?: 'REGULAR' | 'EXTRA' | 'PRACTICAL' | 'TUTORIAL' | 'REMEDIAL';

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  qrEnabled?: boolean;

  @ApiPropertyOptional({ minimum: 5, maximum: 120, default: 15 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(120)
  qrRotationSeconds?: number;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  requireGeofence?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  geofenceLat?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  geofenceLng?: number;

  @ApiPropertyOptional({ minimum: 10, maximum: 5000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(10)
  @Max(5000)
  geofenceRadiusM?: number;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  requireWifiSignal?: boolean;
}

export class StartLectureSessionDto {
  @ApiPropertyOptional({ minimum: 5, maximum: 120 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(120)
  qrRotationSeconds?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 180, default: 60 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(180)
  qrWindowMinutes?: number;
}

export class ScanAttendanceDto {
  @ApiProperty()
  @IsString()
  @MinLength(20)
  @MaxLength(2048)
  qrPayload!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(128)
  deviceIdentifier?: string;

  @ApiProperty({ enum: ['WEB', 'ANDROID', 'IOS'] })
  @IsEnum(['WEB', 'ANDROID', 'IOS'])
  platform!: ClientPlatformName;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  clientScanAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  scanLat?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  scanLng?: number;

  @ApiPropertyOptional({ example: 'AA:BB:CC:11:22:33' })
  @IsOptional()
  @Matches(MAC_REGEX, { message: 'wifiBssid must be a valid MAC address' })
  wifiBssid?: string;
}

export class ManualAttendanceEntryDto {
  @ApiProperty()
  @IsUUID()
  studentProfileId!: string;

  @ApiProperty({ enum: ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'] })
  @IsEnum(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'])
  status!: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class ManualMarkAttendanceDto {
  @ApiProperty({ type: [ManualAttendanceEntryDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ManualAttendanceEntryDto)
  entries!: ManualAttendanceEntryDto[];
}

export class ApproveDeviceExceptionDto {
  @ApiProperty()
  @IsUUID()
  studentProfileId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  deviceId?: string;

  @ApiProperty({ enum: ['PRESENT', 'LATE'] })
  @IsEnum(['PRESENT', 'LATE'])
  status!: 'PRESENT' | 'LATE';

  @ApiProperty({ example: 'Student phone battery drained; verified in person' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(5)
  @MaxLength(300)
  reason!: string;
}

export class LockLectureSessionDto {
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  finalizeAbsent?: boolean;
}

export class CancelLectureSessionDto {
  @ApiProperty()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(5)
  @MaxLength(400)
  reason!: string;
}

export class ListCorrectionsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['PENDING', 'APPROVED', 'REJECTED'] })
  @IsOptional()
  @IsEnum(['PENDING', 'APPROVED', 'REJECTED'])
  status?: 'PENDING' | 'APPROVED' | 'REJECTED';

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  lectureSessionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(boolTransform)
  @IsBoolean()
  escalatedOnly?: boolean;
}

export class CreateCorrectionRequestDto {
  @ApiProperty()
  @IsUUID()
  attendanceRecordId!: string;

  @ApiProperty({ enum: ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'] })
  @IsEnum(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'])
  requestedStatus!: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';

  @ApiProperty({
    enum: [
      'TEACHER_ERROR',
      'MEDICAL_LEAVE',
      'ON_DUTY_EVENT',
      'TECHNICAL_SCAN_ISSUE',
      'OTHER',
    ],
  })
  @IsEnum([
    'TEACHER_ERROR',
    'MEDICAL_LEAVE',
    'ON_DUTY_EVENT',
    'TECHNICAL_SCAN_ISSUE',
    'OTHER',
  ])
  correctionCategory!:
    | 'TEACHER_ERROR'
    | 'MEDICAL_LEAVE'
    | 'ON_DUTY_EVENT'
    | 'TECHNICAL_SCAN_ISSUE'
    | 'OTHER';

  @ApiProperty({ example: 'Student presented valid hackathon OD slip' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  supportingFileAssetId?: string;
}

export class ReviewCorrectionRequestDto {
  @ApiProperty({ enum: ['APPROVED', 'REJECTED'] })
  @IsEnum(['APPROVED', 'REJECTED'])
  decision!: 'APPROVED' | 'REJECTED';

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(500)
  reviewRemarks?: string;
}

export class RegisterWifiApDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiPropertyOptional({ example: 'Academic Block A' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  buildingName?: string;

  @ApiPropertyOptional({ example: 'CR-101' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  roomCode?: string;

  @ApiProperty({ example: 'CSE Floor 2 AP-01' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  label!: string;

  @ApiProperty({ example: 'AA:BB:CC:11:22:33' })
  @Matches(MAC_REGEX, { message: 'bssid must be a valid MAC address' })
  bssid!: string;
}

export class StudentSummaryQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  academicTermId?: string;
}

export class OfferingRegisterQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  toDate?: string;
}

const SESSION_SORT_FIELDS = [
  'sessionDate',
  'scheduledStartAt',
  'status',
  'createdAt',
] as const;

@Injectable()
export class AttendanceService {
  private readonly logger = new Logger(AttendanceService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AppConfigService) private readonly config: AppConfigService,
    @Inject(CacheService) private readonly cache: CacheService,
    @Inject(RateLimitService) private readonly rateLimit: RateLimitService,
    @Inject(OutboxWriterService) private readonly outbox: OutboxWriterService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
    @Inject(SubjectsService) private readonly subjectsService: SubjectsService,
    @Inject(EnrollmentsService)
    private readonly enrollmentsService: EnrollmentsService,
    @Inject(StudentsService) private readonly studentsService: StudentsService,
    @Inject(ParentsService) private readonly parentsService: ParentsService,
    @Inject(FilesService) private readonly filesService: FilesService,
  ) {}

  private signQrClaims(claims: QrClaims): string {
    const encoded = Buffer.from(JSON.stringify(claims), 'utf8').toString(
      'base64url',
    );
    const sig = hmacSha256Hex(this.config.cryptoKeys.qrHmacSecret, encoded);
    return `${encoded}.${sig}`;
  }

  private verifyQrPayload(qrPayload: string): QrClaims | null {
    const parts = qrPayload.trim().split('.');
    if (parts.length !== 2) {
      return null;
    }
    const [encoded, sig] = parts;
    if (!encoded || !sig || sig.length !== 64) {
      return null;
    }
    const expectedSig = hmacSha256Hex(
      this.config.cryptoKeys.qrHmacSecret,
      encoded,
    );
    if (!timingSafeEqualHex(sig.toLowerCase(), expectedSig)) {
      return null;
    }
    try {
      const decoded = JSON.parse(
        Buffer.from(encoded, 'base64url').toString('utf8'),
      ) as QrClaims;
      if (
        decoded.v !== 1 ||
        !decoded.tid ||
        !decoded.sid ||
        !decoded.iid ||
        typeof decoded.seq !== 'number' ||
        typeof decoded.exp !== 'number'
      ) {
        return null;
      }
      return decoded;
    } catch {
      return null;
    }
  }

  private async issueNewQrToken(
    tx: TransactionClient,
    params: {
      institutionId: string;
      lectureSessionId: string;
      rotationSeconds: number;
      revokeExisting: boolean;
    },
  ): Promise<CachedQrState> {
    if (params.revokeExisting) {
      await tx.attendanceQrToken.updateMany({
        where: {
          institutionId: params.institutionId,
          lectureSessionId: params.lectureSessionId,
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });
    }

    const last = await tx.attendanceQrToken.findFirst({
      where: {
        institutionId: params.institutionId,
        lectureSessionId: params.lectureSessionId,
      },
      orderBy: { sequenceNo: 'desc' },
      select: { sequenceNo: true },
    });

    const sequenceNo = (last?.sequenceNo ?? 0) + 1;
    const tokenId = generateUuidV7();
    const issuedAt = new Date();
    const expiresAt = new Date(
      issuedAt.getTime() + params.rotationSeconds * 1000,
    );

    const claims: QrClaims = {
      v: 1,
      tid: tokenId,
      sid: params.lectureSessionId,
      iid: params.institutionId,
      seq: sequenceNo,
      exp: Math.floor(expiresAt.getTime() / 1000),
      nonce: randomTokenHex(8),
    };
    const qrPayload = this.signQrClaims(claims);
    const tokenHash = sha256Hex(qrPayload);

    await tx.attendanceQrToken.create({
      data: {
        id: tokenId,
        institutionId: params.institutionId,
        lectureSessionId: params.lectureSessionId,
        tokenHash,
        sequenceNo,
        issuedAt,
        expiresAt,
      },
    });

    const state: CachedQrState = {
      qrPayload,
      tokenId,
      sequenceNo,
      issuedAt: issuedAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
    };
    await this.cache.setJson(
      params.institutionId,
      'qr-current',
      params.lectureSessionId,
      state,
      Math.max(5, params.rotationSeconds),
    );
    return state;
  }

  private async assertCanManageOffering(
    tx: PrismaService | TransactionClient,
    actor: AuthenticatedActor,
    offeringId: string,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const offering = await tx.subjectOffering.findFirst({
      where: { id: offeringId, institutionId },
      include: {
        subject: { select: { id: true, code: true, name: true, departmentId: true } },
        academicClass: { select: { id: true, departmentId: true } },
      },
    });
    if (!offering) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Subject offering not found',
      );
    }

    if (actor.roles.includes('PRINCIPAL')) {
      return offering;
    }

    if (actor.roles.includes('HOD')) {
      const depts = [
        offering.subject.departmentId,
        offering.academicClass?.departmentId,
      ].filter((d): d is string => !!d);
      if (depts.some((d) => actor.headedDepartmentIds.includes(d))) {
        return offering;
      }
    }

    if (actor.roles.includes('TEACHER') && actor.staffProfileId) {
      const assigned = await tx.subjectTeacher.findFirst({
        where: {
          institutionId,
          subjectOfferingId: offering.id,
          staffProfileId: actor.staffProfileId,
          isActive: true,
          unassignedAt: null,
        },
      });
      if (assigned) {
        return offering;
      }
    }

    throw new DomainException(
      HttpStatus.FORBIDDEN,
      ErrorCodes.FORBIDDEN_SCOPE,
      'You are not assigned to manage lectures for this subject offering',
    );
  }

  private async assertCanManageSession(
    tx: PrismaService | TransactionClient,
    actor: AuthenticatedActor,
    sessionId: string,
  ): Promise<
    LectureSession & {
      subjectOffering: {
        id: string;
        subject: { id: string; departmentId: string; code: string; name: string };
        academicClass: { id: string; departmentId: string } | null;
      };
    }
  > {
    const institutionId = actor.activeInstitutionId!;
    const session = await tx.lectureSession.findFirst({
      where: { id: sessionId, institutionId },
      include: {
        subjectOffering: {
          select: {
            id: true,
            subject: {
              select: { id: true, departmentId: true, code: true, name: true },
            },
            academicClass: { select: { id: true, departmentId: true } },
          },
        },
      },
    });
    if (!session) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Lecture session not found',
      );
    }

    if (actor.roles.includes('PRINCIPAL')) {
      return session;
    }

    if (actor.roles.includes('HOD')) {
      const depts = [
        session.subjectOffering.subject.departmentId,
        session.subjectOffering.academicClass?.departmentId,
      ].filter((d): d is string => !!d);
      if (depts.some((d) => actor.headedDepartmentIds.includes(d))) {
        return session;
      }
    }

    if (actor.roles.includes('TEACHER') && actor.staffProfileId) {
      if (session.conductedByStaffId === actor.staffProfileId) {
        return session;
      }
      const assigned = await tx.subjectTeacher.findFirst({
        where: {
          institutionId,
          subjectOfferingId: session.subjectOfferingId,
          staffProfileId: actor.staffProfileId,
          isActive: true,
          unassignedAt: null,
        },
      });
      if (assigned) {
        return session;
      }
    }

    throw new DomainException(
      HttpStatus.FORBIDDEN,
      ErrorCodes.FORBIDDEN_SCOPE,
      'Lecture session is outside your teaching/department authority',
    );
  }

  async listSessions(actor: AuthenticatedActor, query: ListSessionsQueryDto) {
    const institutionId = actor.activeInstitutionId!;
    const skip = (query.page - 1) * query.limit;
    const sortBy = resolveSortField(
      query.sortBy,
      SESSION_SORT_FIELDS,
      'scheduledStartAt',
    );
    const visibilityWhere =
      await this.subjectsService.buildOfferingVisibilityWhere(actor);

    const where: Prisma.LectureSessionWhereInput = {
      institutionId,
      subjectOffering: visibilityWhere,
      ...(query.subjectOfferingId
        ? { subjectOfferingId: query.subjectOfferingId }
        : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.staffProfileId
        ? { conductedByStaffId: query.staffProfileId }
        : {}),
      ...(query.fromDate || query.toDate
        ? {
            sessionDate: {
              ...(query.fromDate
                ? { gte: new Date(`${query.fromDate.slice(0, 10)}T00:00:00.000Z`) }
                : {}),
              ...(query.toDate
                ? { lte: new Date(`${query.toDate.slice(0, 10)}T00:00:00.000Z`) }
                : {}),
            },
          }
        : {}),
    };

    const [items, totalItems] = await Promise.all([
      this.prisma.lectureSession.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { [sortBy]: query.sortOrder },
        include: {
          subjectOffering: {
            include: {
              subject: { select: { id: true, code: true, name: true } },
              division: { select: { id: true, name: true } },
              divisionBatch: { select: { id: true, code: true, name: true } },
            },
          },
          conductedByStaff: {
            select: {
              id: true,
              employeeCode: true,
              membership: {
                select: { user: { select: { firstName: true, lastName: true } } },
              },
            },
          },
          _count: { select: { attendanceRecords: true } },
        },
      }),
      this.prisma.lectureSession.count({ where }),
    ]);

    return {
      items,
      pagination: buildPaginationMeta(query.page, query.limit, totalItems),
    };
  }

  async createSession(
    actor: AuthenticatedActor,
    dto: CreateLectureSessionDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    if (!actor.staffProfileId) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'Active staff profile required to schedule a lecture session',
      );
    }

    const startAt = new Date(dto.scheduledStartAt);
    const endAt = new Date(dto.scheduledEndAt);
    if (endAt <= startAt) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'scheduledEndAt must be strictly after scheduledStartAt',
      );
    }

    if (
      dto.requireGeofence &&
      (dto.geofenceLat === undefined || dto.geofenceLng === undefined)
    ) {
      throw new DomainException(
        HttpStatus.BAD_REQUEST,
        ErrorCodes.VALIDATION_ERROR,
        'geofenceLat and geofenceLng are required when requireGeofence is true',
      );
    }

    return this.prisma.runInTransaction(
      async (tx) => {
        await this.assertCanManageOffering(tx, actor, dto.subjectOfferingId);

        const created = await tx.lectureSession.create({
          data: {
            id: generateUuidV7(),
            institutionId,
            subjectOfferingId: dto.subjectOfferingId,
            conductedByStaffId: actor.staffProfileId!,
            sessionDate: new Date(`${dto.sessionDate.slice(0, 10)}T00:00:00.000Z`),
            scheduledStartAt: startAt,
            scheduledEndAt: endAt,
            topic: dto.topic?.trim() ?? null,
            roomNumber: dto.roomNumber?.trim() ?? null,
            sessionType: dto.sessionType ?? 'REGULAR',
            status: 'SCHEDULED',
            qrEnabled: dto.qrEnabled ?? true,
            qrRotationSeconds: dto.qrRotationSeconds ?? 15,
            requireGeofence: dto.requireGeofence ?? false,
            geofenceLat: dto.geofenceLat ?? null,
            geofenceLng: dto.geofenceLng ?? null,
            geofenceRadiusM: dto.geofenceRadiusM ?? (dto.requireGeofence ? 100 : null),
            requireWifiSignal: dto.requireWifiSignal ?? false,
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'TEACHER',
            action: 'LECTURE_SESSION_CREATED',
            entityType: 'LectureSession',
            entityId: created.id,
            newValues: {
              subjectOfferingId: dto.subjectOfferingId,
              sessionDate: dto.sessionDate,
              qrEnabled: created.qrEnabled,
            },
          },
          tx,
        );

        return created;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async getSessionDetail(actor: AuthenticatedActor, sessionId: string) {
    const institutionId = actor.activeInstitutionId!;
    const raw = await this.prisma.lectureSession.findFirst({
      where: { id: sessionId, institutionId },
      select: { id: true, subjectOfferingId: true },
    });
    if (!raw) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Lecture session not found',
      );
    }

    const visibilityWhere =
      await this.subjectsService.buildOfferingVisibilityWhere(actor);
    const session = await this.prisma.lectureSession.findFirst({
      where: {
        id: sessionId,
        institutionId,
        subjectOffering: visibilityWhere,
      },
      include: {
        subjectOffering: {
          include: {
            subject: { select: { id: true, code: true, name: true } },
            division: { select: { id: true, name: true } },
            divisionBatch: { select: { id: true, code: true, name: true } },
          },
        },
        conductedByStaff: {
          select: {
            id: true,
            employeeCode: true,
            membership: {
              select: { user: { select: { firstName: true, lastName: true } } },
            },
          },
        },
      },
    });
    if (!session) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Lecture session is outside your visibility scope',
      );
    }

    // Student gets own status summary rather than classmate roster
    if (
      actor.roles.includes('STUDENT') &&
      !actor.roles.includes('TEACHER') &&
      !actor.roles.includes('HOD') &&
      !actor.roles.includes('PRINCIPAL')
    ) {
      const ownRecord = actor.studentProfileId
        ? await this.prisma.attendanceRecord.findFirst({
            where: {
              institutionId,
              lectureSessionId: session.id,
              studentProfileId: actor.studentProfileId,
            },
          })
        : null;
      return {
        session,
        myRecord: ownRecord,
      };
    }

    const [roster, records] = await Promise.all([
      this.enrollmentsService.getEnrolledRosterForOffering(
        institutionId,
        session.subjectOfferingId,
      ),
      this.prisma.attendanceRecord.findMany({
        where: { institutionId, lectureSessionId: session.id },
      }),
    ]);

    const recordMap = new Map(records.map((r) => [r.studentProfileId, r]));
    const rosterWithStatus = roster.map((student) => ({
      ...student,
      attendance: recordMap.get(student.studentProfileId) ?? null,
    }));

    const counts = {
      totalEnrolled: roster.length,
      present: records.filter((r) => r.status === 'PRESENT').length,
      late: records.filter((r) => r.status === 'LATE').length,
      absent: records.filter((r) => r.status === 'ABSENT').length,
      excused: records.filter((r) => r.status === 'EXCUSED').length,
      unmarked: Math.max(0, roster.length - records.length),
    };

    return {
      session,
      counts,
      roster: rosterWithStatus,
    };
  }

  async startSession(
    actor: AuthenticatedActor,
    sessionId: string,
    dto: StartLectureSessionDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const session = await this.assertCanManageSession(tx, actor, sessionId);
        if (session.status !== 'SCHEDULED') {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.CONFLICT_STATE,
            `Cannot start lecture session from state "${session.status}"`,
          );
        }

        const now = new Date();
        const rotationSeconds =
          dto.qrRotationSeconds ?? session.qrRotationSeconds;
        const windowMinutes = dto.qrWindowMinutes ?? 60;
        const qrWindowExpiresAt = new Date(
          now.getTime() + windowMinutes * 60_000,
        );

        const updated = await tx.lectureSession.update({
          where: { id: session.id },
          data: {
            status: 'ACTIVE',
            actualStartedAt: now,
            qrRotationSeconds: rotationSeconds,
            qrWindowExpiresAt,
          },
        });

        let qrState: CachedQrState | null = null;
        if (updated.qrEnabled) {
          qrState = await this.issueNewQrToken(tx, {
            institutionId,
            lectureSessionId: updated.id,
            rotationSeconds,
            revokeExisting: true,
          });
        }

        // Schedule durable Outbox auto-lock after window closes + small buffer
        const autoLockAt = new Date(
          Math.max(qrWindowExpiresAt.getTime(), updated.scheduledEndAt.getTime()) +
            10 * 60_000,
        );
        await this.outbox.enqueue(tx, {
          institutionId,
          aggregateType: 'LectureSession',
          aggregateId: updated.id,
          eventType: OUTBOX_TOPICS.LECTURE_AUTO_LOCK,
          queueName: QUEUES.ATTENDANCE_LIFECYCLE,
          idempotencyKey: `lecture.auto_lock:${updated.id}`,
          nextAttemptAt: autoLockAt,
          payload: {
            lectureSessionId: updated.id,
            institutionId,
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'TEACHER',
            action: 'LECTURE_SESSION_STARTED',
            entityType: 'LectureSession',
            entityId: updated.id,
            newValues: {
              qrEnabled: updated.qrEnabled,
              qrRotationSeconds: rotationSeconds,
              qrWindowExpiresAt,
            },
          },
          tx,
        );

        return {
          session: updated,
          qrToken: qrState?.qrPayload ?? null,
          sequenceNo: qrState?.sequenceNo ?? null,
          issuedAt: qrState?.issuedAt ?? null,
          expiresAt: qrState?.expiresAt ?? null,
        };
      },
      { institutionId, userId: actor.userId },
    );
  }

  async getCurrentQr(actor: AuthenticatedActor, sessionId: string) {
    const institutionId = actor.activeInstitutionId!;
    const session = await this.assertCanManageSession(
      this.prisma,
      actor,
      sessionId,
    );
    if (session.status !== 'ACTIVE') {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.SESSION_NOT_ACTIVE,
        `Session must be ACTIVE to view QR token (current=${session.status})`,
      );
    }
    if (!session.qrEnabled) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'QR attendance is disabled for this session',
      );
    }
    if (session.qrWindowExpiresAt && session.qrWindowExpiresAt < new Date()) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.QR_EXPIRED,
        'QR window has expired for this session',
      );
    }

    const cached = await this.cache.getJson<CachedQrState>(
      institutionId,
      'qr-current',
      session.id,
    );
    if (cached && new Date(cached.expiresAt) > new Date()) {
      return {
        qrToken: cached.qrPayload,
        sequenceNo: cached.sequenceNo,
        issuedAt: cached.issuedAt,
        expiresAt: cached.expiresAt,
      };
    }

    // Rotate cleanly when cached slot expired inside active window
    const next = await this.prisma.runInTransaction(
      async (tx) =>
        this.issueNewQrToken(tx, {
          institutionId,
          lectureSessionId: session.id,
          rotationSeconds: session.qrRotationSeconds,
          revokeExisting: true,
        }),
      { institutionId, userId: actor.userId },
    );

    return {
      qrToken: next.qrPayload,
      sequenceNo: next.sequenceNo,
      issuedAt: next.issuedAt,
      expiresAt: next.expiresAt,
    };
  }

  async rotateQr(actor: AuthenticatedActor, sessionId: string) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const session = await this.assertCanManageSession(tx, actor, sessionId);
        if (session.status !== 'ACTIVE') {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.SESSION_NOT_ACTIVE,
            `Cannot rotate QR when session status is "${session.status}"`,
          );
        }
        if (!session.qrEnabled) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'QR attendance is disabled for this session',
          );
        }

        const next = await this.issueNewQrToken(tx, {
          institutionId,
          lectureSessionId: session.id,
          rotationSeconds: session.qrRotationSeconds,
          revokeExisting: true,
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'TEACHER',
            action: 'ATTENDANCE_QR_ROTATED',
            entityType: 'LectureSession',
            entityId: session.id,
            newValues: { sequenceNo: next.sequenceNo, expiresAt: next.expiresAt },
          },
          tx,
        );

        return {
          qrToken: next.qrPayload,
          sequenceNo: next.sequenceNo,
          issuedAt: next.issuedAt,
          expiresAt: next.expiresAt,
        };
      },
      { institutionId, userId: actor.userId },
    );
  }

  private async logRejectedScanAttempt(params: {
    institutionId: string;
    lectureSessionId: string;
    studentProfileId: string;
    qrTokenId?: string | null;
    deviceId?: string | null;
    outcome:
      | 'REJECTED_EXPIRED_QR'
      | 'REJECTED_INVALID_QR'
      | 'REJECTED_REPLAY'
      | 'REJECTED_DEVICE_CONFLICT'
      | 'REJECTED_NOT_ENROLLED'
      | 'REJECTED_LOCKED';
    scanIp?: string | null;
    scanLat?: number | null;
    scanLng?: number | null;
    wifiBssidHmac?: string | null;
    wifiHmacKeyVersion?: number | null;
    riskFlags?: string[];
  }): Promise<void> {
    await this.prisma.attendanceScanAttempt
      .create({
        data: {
          id: generateUuidV7(),
          institutionId: params.institutionId,
          lectureSessionId: params.lectureSessionId,
          studentProfileId: params.studentProfileId,
          qrTokenId: params.qrTokenId ?? null,
          deviceId: params.deviceId ?? null,
          outcome: params.outcome,
          scanIp: params.scanIp ?? null,
          scanLat: params.scanLat ?? null,
          scanLng: params.scanLng ?? null,
          wifiBssidHmac: params.wifiBssidHmac ?? null,
          wifiHmacKeyVersion: params.wifiHmacKeyVersion ?? null,
          riskScore: params.riskFlags?.length ? 50 : 0,
          riskFlags: params.riskFlags ?? [],
        },
      })
      .catch(() => undefined);
  }

  async scanQr(
    actor: AuthenticatedActor,
    dto: ScanAttendanceDto,
    clientIp: string | null,
  ) {
    const institutionId = actor.activeInstitutionId!;
    if (!actor.roles.includes('STUDENT') || !actor.studentProfileId) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_ROLE,
        'Only enrolled students may scan QR attendance',
      );
    }

    await this.rateLimit.assertWithinLimit({
      bucketKey: `attendance:scan:${institutionId}:${actor.userId}`,
      limit: 10,
      windowSeconds: 60,
      message: 'QR attendance scan rate limit exceeded (max 10/min)',
    });

    const claims = this.verifyQrPayload(dto.qrPayload);
    if (!claims) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.TOKEN_INVALID_OR_EXPIRED,
        'Invalid or tampered QR attendance signature',
      );
    }

    if (claims.iid !== institutionId) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.TENANT_MISMATCH,
        'QR payload belongs to another institution',
      );
    }

    // Derive keyed Wi-Fi BSSID HMAC immediately in memory; raw BSSID is never persisted
    let wifiBssidHmac: string | null = null;
    let wifiHmacKeyVersion: number | null = null;
    if (dto.wifiBssid) {
      const version = this.config.cryptoKeys.wifiHmacActiveVersion;
      const hexKey = this.config.cryptoKeys.wifiHmacKeys[String(version)];
      wifiBssidHmac = computeWifiBssidHmac(dto.wifiBssid, hexKey);
      wifiHmacKeyVersion = version;
    }

    const session = await this.prisma.lectureSession.findFirst({
      where: { id: claims.sid, institutionId },
    });
    if (!session) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Lecture session for QR payload was not found',
      );
    }

    const tokenHash = sha256Hex(dto.qrPayload);
    const qrToken = await this.prisma.attendanceQrToken.findFirst({
      where: { institutionId, tokenHash },
    });

    const isEnrolled = await this.enrollmentsService.isStudentEnrolledInOffering(
      institutionId,
      actor.studentProfileId,
      session.subjectOfferingId,
    );
    if (!isEnrolled) {
      await this.logRejectedScanAttempt({
        institutionId,
        lectureSessionId: session.id,
        studentProfileId: actor.studentProfileId,
        qrTokenId: qrToken?.lectureSessionId === session.id ? qrToken.id : null,
        outcome: 'REJECTED_NOT_ENROLLED',
        scanIp: clientIp,
        scanLat: dto.scanLat ?? null,
        scanLng: dto.scanLng ?? null,
        wifiBssidHmac,
        wifiHmacKeyVersion,
        riskFlags: ['NOT_ENROLLED'],
      });
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.NOT_ENROLLED,
        'You are not actively enrolled in this subject offering',
      );
    }

    if (session.status === 'LOCKED' || session.status === 'CANCELLED') {
      await this.logRejectedScanAttempt({
        institutionId,
        lectureSessionId: session.id,
        studentProfileId: actor.studentProfileId,
        qrTokenId: qrToken?.lectureSessionId === session.id ? qrToken.id : null,
        outcome: 'REJECTED_LOCKED',
        scanIp: clientIp,
        riskFlags: [`SESSION_${session.status}`],
      });
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.SESSION_LOCKED,
        `Lecture session is ${session.status} and cannot accept QR scans`,
      );
    }

    if (session.status !== 'ACTIVE' || !session.qrEnabled) {
      await this.logRejectedScanAttempt({
        institutionId,
        lectureSessionId: session.id,
        studentProfileId: actor.studentProfileId,
        outcome: 'REJECTED_INVALID_QR',
        scanIp: clientIp,
      });
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.SESSION_NOT_ACTIVE,
        'Lecture session QR attendance is not active',
      );
    }

    if (!qrToken || qrToken.lectureSessionId !== session.id) {
      await this.logRejectedScanAttempt({
        institutionId,
        lectureSessionId: session.id,
        studentProfileId: actor.studentProfileId,
        outcome: 'REJECTED_INVALID_QR',
        scanIp: clientIp,
      });
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.TOKEN_INVALID_OR_EXPIRED,
        'QR challenge token is unrecognized for this session',
      );
    }

    const now = new Date();
    if (qrToken.revokedAt !== null) {
      await this.logRejectedScanAttempt({
        institutionId,
        lectureSessionId: session.id,
        studentProfileId: actor.studentProfileId,
        qrTokenId: qrToken.id,
        outcome: 'REJECTED_REPLAY',
        scanIp: clientIp,
        riskFlags: ['REVOKED_OR_ROTATED_QR_REPLAY'],
      });
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.QR_EXPIRED,
        'QR token has rotated or been revoked (replay rejected)',
      );
    }

    if (qrToken.expiresAt < now || claims.exp * 1000 < now.getTime()) {
      await this.logRejectedScanAttempt({
        institutionId,
        lectureSessionId: session.id,
        studentProfileId: actor.studentProfileId,
        qrTokenId: qrToken.id,
        outcome: 'REJECTED_EXPIRED_QR',
        scanIp: clientIp,
        riskFlags: ['EXPIRED_QR'],
      });
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.QR_EXPIRED,
        'QR token has expired',
      );
    }

    // Resolve or register student's scanning device
    let deviceId: string | null = null;
    if (dto.deviceIdentifier) {
      const existingDev = await this.prisma.userDevice.findFirst({
        where: {
          userId: actor.userId,
          deviceIdentifier: dto.deviceIdentifier,
        },
      });
      if (existingDev) {
        deviceId = existingDev.id;
        await this.prisma.userDevice.update({
          where: { id: existingDev.id },
          data: { lastSeenAt: now, platform: dto.platform },
        });
      } else {
        const createdDev = await this.prisma.userDevice.create({
          data: {
            id: generateUuidV7(),
            userId: actor.userId,
            deviceIdentifier: dto.deviceIdentifier,
            platform: dto.platform,
            isTrusted: true,
          },
        });
        deviceId = createdDev.id;
      }
    }

    // Duplicate student attendance check
    const alreadyMarked = await this.prisma.attendanceRecord.findFirst({
      where: {
        institutionId,
        lectureSessionId: session.id,
        studentProfileId: actor.studentProfileId,
      },
    });
    if (alreadyMarked) {
      throw new DomainException(
        HttpStatus.CONFLICT,
        ErrorCodes.ALREADY_MARKED,
        'Attendance has already been marked for this student in this lecture session',
      );
    }

    // Shared-device check across classmates in same session (by UserDevice ID or physical deviceIdentifier)
    if (deviceId && dto.deviceIdentifier) {
      const sharedDeviceRecord = await this.prisma.attendanceRecord.findFirst({
        where: {
          institutionId,
          lectureSessionId: session.id,
          isDeviceException: false,
          studentProfileId: { not: actor.studentProfileId },
          OR: [
            { scannedDeviceId: deviceId },
            { scannedDevice: { deviceIdentifier: dto.deviceIdentifier } },
          ],
        },
      });
      if (sharedDeviceRecord) {
        await this.logRejectedScanAttempt({
          institutionId,
          lectureSessionId: session.id,
          studentProfileId: actor.studentProfileId,
          qrTokenId: qrToken.id,
          deviceId,
          outcome: 'REJECTED_DEVICE_CONFLICT',
          scanIp: clientIp,
          riskFlags: ['SHARED_DEVICE_CONFLICT'],
        });
        throw new DomainException(
          HttpStatus.CONFLICT,
          ErrorCodes.ATTENDANCE_DEVICE_CONFLICT,
          'This device has already been used by another student in this session; request teacher device exception approval',
        );
      }
    }

    // Evaluate GPS geofence & Wi-Fi HMAC allowlist as soft risk signals
    let riskScore = 0;
    const riskFlags: string[] = [];
    const riskWarnings: string[] = [];
    let distanceMeters: number | null = null;

    if (
      session.requireGeofence &&
      session.geofenceLat !== null &&
      session.geofenceLng !== null
    ) {
      if (dto.scanLat === undefined || dto.scanLng === undefined) {
        riskScore += 30;
        riskFlags.push('GPS_MISSING');
        riskWarnings.push('GPS coordinates were missing for geofence-enabled lecture');
      } else {
        distanceMeters = haversineDistanceMeters(
          Number(session.geofenceLat),
          Number(session.geofenceLng),
          dto.scanLat,
          dto.scanLng,
        );
        const radius = session.geofenceRadiusM ?? 100;
        if (distanceMeters > radius) {
          riskScore += 45;
          riskFlags.push('OUTSIDE_GEOFENCE');
          riskWarnings.push(
            `Location distance (${Math.round(distanceMeters)}m) exceeds geofence radius (${radius}m)`,
          );
        }
      }
    }

    if (session.requireWifiSignal) {
      if (!wifiBssidHmac || wifiHmacKeyVersion === null) {
        riskScore += 25;
        riskFlags.push('WIFI_MISSING');
        riskWarnings.push('Campus Wi-Fi AP BSSID signal was not supplied');
      } else {
        const allowAp = await this.prisma.institutionWifiAp.findFirst({
          where: {
            institutionId,
            isActive: true,
            hmacKeyVersion: wifiHmacKeyVersion,
            bssidHmac: wifiBssidHmac,
          },
        });
        if (!allowAp) {
          riskScore += 40;
          riskFlags.push('WIFI_UNRECOGNIZED');
          riskWarnings.push('Connected Wi-Fi AP does not match allowlisted campus APs');
        }
      }
    }

    riskScore = Math.min(100, riskScore);
    const attemptOutcome =
      riskScore > 0 ? 'FLAGGED_RISK_SIGNAL' : 'ACCEPTED';

    return this.prisma.runInTransaction(
      async (tx) => {
        const record = await tx.attendanceRecord.create({
          data: {
            id: generateUuidV7(),
            institutionId,
            lectureSessionId: session.id,
            studentProfileId: actor.studentProfileId!,
            qrTokenId: qrToken.id,
            qrTokenSequenceNo: qrToken.sequenceNo,
            scannedDeviceId: deviceId,
            scanPlatform: dto.platform,
            isDeviceException: false,
            markedByUserId: actor.userId,
            status: 'PRESENT',
            markingSource: 'QR_SCAN',
            markedAt: now,
            clientScanAt: dto.clientScanAt ? new Date(dto.clientScanAt) : null,
            scanIp: clientIp,
            scanLat: dto.scanLat ?? null,
            scanLng: dto.scanLng ?? null,
            distanceMeters:
              distanceMeters !== null
                ? Number(distanceMeters.toFixed(2))
                : null,
            wifiBssidHmac,
            wifiHmacKeyVersion,
            verificationSignals: {
              riskScore,
              riskFlags,
              distanceMeters:
                distanceMeters !== null
                  ? Number(distanceMeters.toFixed(2))
                  : null,
            },
          },
        });

        await tx.attendanceScanAttempt.create({
          data: {
            id: generateUuidV7(),
            institutionId,
            lectureSessionId: session.id,
            studentProfileId: actor.studentProfileId!,
            qrTokenId: qrToken.id,
            deviceId,
            outcome: attemptOutcome,
            scanIp: clientIp,
            scanLat: dto.scanLat ?? null,
            scanLng: dto.scanLng ?? null,
            distanceMeters:
              distanceMeters !== null
                ? Number(distanceMeters.toFixed(2))
                : null,
            wifiBssidHmac,
            wifiHmacKeyVersion,
            riskScore,
            riskFlags,
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: 'STUDENT',
            action: 'ATTENDANCE_QR_SCANNED',
            entityType: 'AttendanceRecord',
            entityId: record.id,
            newValues: {
              lectureSessionId: session.id,
              sequenceNo: qrToken.sequenceNo,
              status: 'PRESENT',
              riskScore,
              riskFlags,
            },
          },
          tx,
        );

        return {
          recordId: record.id,
          status: record.status,
          markedAt: record.markedAt,
          riskScore,
          riskWarnings,
        };
      },
      { institutionId, userId: actor.userId },
    );
  }

  async manualMark(
    actor: AuthenticatedActor,
    sessionId: string,
    dto: ManualMarkAttendanceDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const session = await this.assertCanManageSession(tx, actor, sessionId);
        if (session.status === 'LOCKED') {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.SESSION_LOCKED,
            'Cannot manually alter attendance after session is LOCKED; submit a post-lock correction request',
          );
        }
        if (session.status === 'CANCELLED') {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.CONFLICT_STATE,
            'Cannot mark attendance for a CANCELLED session',
          );
        }
        if (session.status !== 'ACTIVE') {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.SESSION_NOT_ACTIVE,
            `Start lecture session before marking manual attendance (status=${session.status})`,
          );
        }

        const roster = await this.enrollmentsService.getEnrolledRosterForOffering(
          institutionId,
          session.subjectOfferingId,
          tx,
        );
        const enrolledSet = new Set(roster.map((r) => r.studentProfileId));

        let updatedCount = 0;
        const now = new Date();
        for (const entry of dto.entries) {
          if (!enrolledSet.has(entry.studentProfileId)) {
            throw new DomainException(
              HttpStatus.UNPROCESSABLE_ENTITY,
              ErrorCodes.NOT_ENROLLED,
              `Student ${entry.studentProfileId} is not enrolled in this offering`,
            );
          }

          const existing = await tx.attendanceRecord.findFirst({
            where: {
              institutionId,
              lectureSessionId: session.id,
              studentProfileId: entry.studentProfileId,
            },
          });

          if (existing) {
            await tx.attendanceRecord.update({
              where: { id: existing.id },
              data: {
                status: entry.status,
                markingSource: 'MANUAL_TEACHER',
                markedByUserId: actor.userId,
                markedAt: now,
                overrideReason: entry.reason ?? existing.overrideReason,
              },
            });
          } else {
            await tx.attendanceRecord.create({
              data: {
                id: generateUuidV7(),
                institutionId,
                lectureSessionId: session.id,
                studentProfileId: entry.studentProfileId,
                status: entry.status,
                markingSource: 'MANUAL_TEACHER',
                markedByUserId: actor.userId,
                markedAt: now,
                overrideReason: entry.reason ?? null,
              },
            });
          }
          updatedCount += 1;
        }

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'TEACHER',
            action: 'ATTENDANCE_MANUAL_MARKED',
            entityType: 'LectureSession',
            entityId: session.id,
            newValues: { updatedCount },
          },
          tx,
        );

        return { updatedCount };
      },
      { institutionId, userId: actor.userId },
    );
  }

  async approveDeviceException(
    actor: AuthenticatedActor,
    sessionId: string,
    dto: ApproveDeviceExceptionDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const session = await this.assertCanManageSession(tx, actor, sessionId);
        if (session.status === 'LOCKED' && !actor.roles.includes('PRINCIPAL') && !actor.roles.includes('HOD')) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.SESSION_LOCKED,
            'Session is LOCKED; device exception after lock requires HOD or Principal approval',
          );
        }

        const isEnrolled =
          await this.enrollmentsService.isStudentEnrolledInOffering(
            institutionId,
            dto.studentProfileId,
            session.subjectOfferingId,
          );
        if (!isEnrolled) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.NOT_ENROLLED,
            'Student is not enrolled in this subject offering',
          );
        }

        if (dto.deviceId) {
          const dev = await tx.userDevice.findUnique({
            where: { id: dto.deviceId },
          });
          if (!dev) {
            throw new DomainException(
              HttpStatus.NOT_FOUND,
              ErrorCodes.RESOURCE_NOT_FOUND,
              'Device record not found',
            );
          }
        }

        const existing = await tx.attendanceRecord.findFirst({
          where: {
            institutionId,
            lectureSessionId: session.id,
            studentProfileId: dto.studentProfileId,
          },
        });

        const now = new Date();
        const saved = existing
          ? await tx.attendanceRecord.update({
              where: { id: existing.id },
              data: {
                status: dto.status,
                scannedDeviceId: dto.deviceId ?? existing.scannedDeviceId,
                isDeviceException: true,
                deviceExceptionReason: dto.reason,
                deviceExceptionApprovedById: actor.userId,
                markingSource: 'MANUAL_OVERRIDE',
                markedByUserId: actor.userId,
                markedAt: now,
              },
            })
          : await tx.attendanceRecord.create({
              data: {
                id: generateUuidV7(),
                institutionId,
                lectureSessionId: session.id,
                studentProfileId: dto.studentProfileId,
                scannedDeviceId: dto.deviceId ?? null,
                isDeviceException: true,
                deviceExceptionReason: dto.reason,
                deviceExceptionApprovedById: actor.userId,
                status: dto.status,
                markingSource: 'MANUAL_OVERRIDE',
                markedByUserId: actor.userId,
                markedAt: now,
              },
            });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'TEACHER',
            action: 'ATTENDANCE_DEVICE_EXCEPTION_APPROVED',
            entityType: 'AttendanceRecord',
            entityId: saved.id,
            newValues: {
              lectureSessionId: session.id,
              studentProfileId: dto.studentProfileId,
              deviceId: dto.deviceId ?? null,
              reason: dto.reason,
            },
          },
          tx,
        );

        return saved;
      },
      { institutionId, userId: actor.userId },
    );
  }

  /**
   * Shared lock routine used both by HTTP `/lock` endpoint and `AttendanceLifecycleWorkerProcessor`.
   */
  async finalizeAndLockSessionInternal(params: {
    institutionId: string;
    sessionId: string;
    actorUserId: string | null;
    actorRole: 'TEACHER' | 'HOD' | 'PRINCIPAL' | null;
    finalizeAbsent: boolean;
  }) {
    return this.prisma.runInTransaction(
      async (tx) => {
        const session = await tx.lectureSession.findFirst({
          where: { id: params.sessionId, institutionId: params.institutionId },
        });
        if (!session) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Lecture session not found',
          );
        }
        if (session.status === 'LOCKED') {
          const allRecords = await tx.attendanceRecord.findMany({
            where: { institutionId: params.institutionId, lectureSessionId: session.id },
          });
          return {
            status: 'LOCKED' as const,
            presentCount: allRecords.filter((r) => r.status === 'PRESENT').length,
            lateCount: allRecords.filter((r) => r.status === 'LATE').length,
            absentCount: allRecords.filter((r) => r.status === 'ABSENT').length,
            excusedCount: allRecords.filter((r) => r.status === 'EXCUSED').length,
          };
        }
        if (session.status !== 'ACTIVE') {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.CONFLICT_STATE,
            `Only ACTIVE lecture sessions can be locked (current=${session.status})`,
          );
        }

        const now = new Date();
        await tx.attendanceQrToken.updateMany({
          where: {
            institutionId: params.institutionId,
            lectureSessionId: session.id,
            revokedAt: null,
          },
          data: { revokedAt: now },
        });

        await tx.lectureSession.update({
          where: { id: session.id },
          data: { status: 'LOCKED', lockedAt: now },
        });

        if (params.finalizeAbsent) {
          const [roster, existing] = await Promise.all([
            this.enrollmentsService.getEnrolledRosterForOffering(
              params.institutionId,
              session.subjectOfferingId,
              tx,
            ),
            tx.attendanceRecord.findMany({
              where: { institutionId: params.institutionId, lectureSessionId: session.id },
              select: { studentProfileId: true },
            }),
          ]);
          const markedSet = new Set(existing.map((r) => r.studentProfileId));
          const toCreate = roster
            .filter((s) => !markedSet.has(s.studentProfileId))
            .map((s) => ({
              id: generateUuidV7(),
              institutionId: params.institutionId,
              lectureSessionId: session.id,
              studentProfileId: s.studentProfileId,
              status: 'ABSENT' as const,
              markingSource: 'SYSTEM_FINALIZE' as const,
              markedByUserId: params.actorUserId,
              markedAt: now,
            }));

          if (toCreate.length > 0) {
            await tx.attendanceRecord.createMany({ data: toCreate });
          }
        }

        const finalRecords = await tx.attendanceRecord.findMany({
          where: { institutionId: params.institutionId, lectureSessionId: session.id },
        });

        const summary = {
          status: 'LOCKED' as const,
          presentCount: finalRecords.filter((r) => r.status === 'PRESENT').length,
          lateCount: finalRecords.filter((r) => r.status === 'LATE').length,
          absentCount: finalRecords.filter((r) => r.status === 'ABSENT').length,
          excusedCount: finalRecords.filter((r) => r.status === 'EXCUSED').length,
        };

        await this.auditLogs.record(
          {
            institutionId: params.institutionId,
            actorUserId: params.actorUserId,
            actorType: params.actorUserId ? 'USER' : 'SYSTEM_JOB',
            actorRole: params.actorRole,
            action: 'LECTURE_SESSION_LOCKED',
            entityType: 'LectureSession',
            entityId: session.id,
            newValues: summary,
          },
          tx,
        );

        await this.cache.delete(
          params.institutionId,
          'qr-current',
          session.id,
        );

        return summary;
      },
      {
        institutionId: params.institutionId,
        userId: params.actorUserId ?? undefined,
      },
    );
  }

  async lockSession(
    actor: AuthenticatedActor,
    sessionId: string,
    dto: LockLectureSessionDto,
  ) {
    await this.assertCanManageSession(this.prisma, actor, sessionId);
    return this.finalizeAndLockSessionInternal({
      institutionId: actor.activeInstitutionId!,
      sessionId,
      actorUserId: actor.userId,
      actorRole: (actor.roles[0] as 'TEACHER' | 'HOD' | 'PRINCIPAL') ?? 'TEACHER',
      finalizeAbsent: dto.finalizeAbsent ?? true,
    });
  }

  async cancelSession(
    actor: AuthenticatedActor,
    sessionId: string,
    dto: CancelLectureSessionDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const session = await this.assertCanManageSession(tx, actor, sessionId);
        if (session.status === 'LOCKED' || session.status === 'CANCELLED') {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.CONFLICT_STATE,
            `Cannot cancel session with status "${session.status}"`,
          );
        }

        await tx.attendanceQrToken.updateMany({
          where: { institutionId, lectureSessionId: session.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });

        await tx.lectureSession.update({
          where: { id: session.id },
          data: { status: 'CANCELLED' },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'TEACHER',
            action: 'LECTURE_SESSION_CANCELLED',
            entityType: 'LectureSession',
            entityId: session.id,
            newValues: { reason: dto.reason },
          },
          tx,
        );

        await this.cache.delete(institutionId, 'qr-current', session.id);
        return { status: 'CANCELLED' as const };
      },
      { institutionId, userId: actor.userId },
    );
  }

  async listCorrections(
    actor: AuthenticatedActor,
    query: ListCorrectionsQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const skip = (query.page - 1) * query.limit;

    const isPrincipal = actor.roles.includes('PRINCIPAL');
    const isHod = actor.roles.includes('HOD');

    let scopeWhere: Prisma.AttendanceCorrectionRequestWhereInput;
    if (isPrincipal) {
      scopeWhere = {};
    } else if (isHod) {
      scopeWhere = {
        OR: [
          { approvingDepartmentId: { in: actor.headedDepartmentIds } },
          ...(actor.staffProfileId
            ? [{ requestedByStaffId: actor.staffProfileId }]
            : []),
        ],
      };
    } else if (actor.staffProfileId) {
      scopeWhere = { requestedByStaffId: actor.staffProfileId };
    } else {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_ROLE,
        'Staff role required to list attendance corrections',
      );
    }

    const where: Prisma.AttendanceCorrectionRequestWhereInput = {
      institutionId,
      ...scopeWhere,
      ...(query.status ? { status: query.status } : {}),
      ...(query.lectureSessionId
        ? { lectureSessionId: query.lectureSessionId }
        : {}),
      ...(query.escalatedOnly !== undefined
        ? { escalatedToPrincipal: query.escalatedOnly }
        : {}),
    };

    const [items, totalItems] = await Promise.all([
      this.prisma.attendanceCorrectionRequest.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
        include: {
          approvingDepartment: { select: { id: true, code: true, name: true } },
          attendanceRecord: {
            include: {
              studentProfile: {
                select: {
                  id: true,
                  admissionNumber: true,
                  membership: {
                    select: { user: { select: { firstName: true, lastName: true } } },
                  },
                },
              },
            },
          },
          requestedByStaff: {
            select: {
              id: true,
              employeeCode: true,
              membership: {
                select: { user: { select: { firstName: true, lastName: true } } },
              },
            },
          },
          reviewedByStaff: {
            select: {
              id: true,
              employeeCode: true,
              membership: {
                select: { user: { select: { firstName: true, lastName: true } } },
              },
            },
          },
          evidenceAttachments: {
            where: { deletedAt: null },
            select: {
              id: true,
              originalFilename: true,
              declaredMimeType: true,
              scanStatus: true,
            },
          },
        },
      }),
      this.prisma.attendanceCorrectionRequest.count({ where }),
    ]);

    return {
      items,
      pagination: buildPaginationMeta(query.page, query.limit, totalItems),
    };
  }

  async createCorrectionRequest(
    actor: AuthenticatedActor,
    dto: CreateCorrectionRequestDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    if (!actor.staffProfileId) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_ROLE,
        'Active staff profile required to submit attendance corrections',
      );
    }

    return this.prisma.runInTransaction(
      async (tx) => {
        const record = await tx.attendanceRecord.findFirst({
          where: { id: dto.attendanceRecordId, institutionId },
          include: {
            lectureSession: {
              include: {
                subjectOffering: {
                  include: {
                    subject: { select: { departmentId: true } },
                    academicClass: { select: { departmentId: true } },
                  },
                },
              },
            },
          },
        });
        if (!record) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Attendance record not found',
          );
        }

        await this.assertCanManageSession(tx, actor, record.lectureSessionId);

        if (record.lectureSession.status !== 'LOCKED') {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'Post-lock correction requests are only applicable to LOCKED sessions (use manual endpoint while ACTIVE)',
          );
        }

        if (record.status === dto.requestedStatus) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            `Requested status matches current status (${record.status})`,
          );
        }

        const existingPending = await tx.attendanceCorrectionRequest.findFirst({
          where: {
            institutionId,
            attendanceRecordId: record.id,
            status: 'PENDING',
          },
        });
        if (existingPending) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.CONFLICT_STATE,
            'A PENDING correction request already exists for this attendance record',
          );
        }

        const approvingDepartmentId =
          record.lectureSession.subjectOffering.academicClass?.departmentId ??
          record.lectureSession.subjectOffering.subject.departmentId;

        const dept = await tx.department.findFirst({
          where: { id: approvingDepartmentId, institutionId },
          select: { hodStaffId: true },
        });

        const escalatedToPrincipal =
          dept?.hodStaffId === actor.staffProfileId;

        const reqId = generateUuidV7();
        const created = await tx.attendanceCorrectionRequest.create({
          data: {
            id: reqId,
            institutionId,
            lectureSessionId: record.lectureSessionId,
            attendanceRecordId: record.id,
            approvingDepartmentId,
            requestedByStaffId: actor.staffProfileId!,
            previousStatus: record.status,
            requestedStatus: dto.requestedStatus,
            correctionCategory: dto.correctionCategory,
            escalatedToPrincipal,
            reason: dto.reason,
            status: 'PENDING',
          },
        });

        if (dto.supportingFileAssetId) {
          await this.filesService.attachCleanFilesToEntity(tx, {
            institutionId,
            actorUserId: actor.userId,
            isPrincipal: actor.roles.includes('PRINCIPAL'),
            fileAssetIds: [dto.supportingFileAssetId],
            targetField: 'attendanceCorrectionId',
            targetId: reqId,
          });
        }

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'TEACHER',
            action: 'ATTENDANCE_CORRECTION_REQUESTED',
            entityType: 'AttendanceCorrectionRequest',
            entityId: reqId,
            newValues: {
              attendanceRecordId: record.id,
              previousStatus: record.status,
              requestedStatus: dto.requestedStatus,
              escalatedToPrincipal,
            },
          },
          tx,
        );

        return created;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async reviewCorrectionRequest(
    actor: AuthenticatedActor,
    requestId: string,
    dto: ReviewCorrectionRequestDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    if (!actor.staffProfileId) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_ROLE,
        'Active staff profile required to review attendance corrections',
      );
    }

    return this.prisma.runInTransaction(
      async (tx) => {
        const reqRow = await tx.attendanceCorrectionRequest.findFirst({
          where: { id: requestId, institutionId },
          include: {
            approvingDepartment: { select: { id: true, hodStaffId: true } },
          },
        });
        if (!reqRow) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Attendance correction request not found',
          );
        }
        if (reqRow.status !== 'PENDING') {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.CONFLICT_STATE,
            `Correction request has already been ${reqRow.status}`,
          );
        }

        // Strict maker-checker: requester cannot approve or reject own request
        if (reqRow.requestedByStaffId === actor.staffProfileId) {
          throw new DomainException(
            HttpStatus.FORBIDDEN,
            ErrorCodes.SELF_APPROVAL_FORBIDDEN,
            'You cannot approve or reject your own attendance correction request',
          );
        }

        const isPrincipal = actor.roles.includes('PRINCIPAL');
        const isDeptHod =
          reqRow.approvingDepartment.hodStaffId === actor.staffProfileId;

        if (reqRow.escalatedToPrincipal) {
          if (!isPrincipal || isDeptHod) {
            throw new DomainException(
              HttpStatus.FORBIDDEN,
              ErrorCodes.FORBIDDEN_SCOPE,
              'Escalated HOD conflict correction requires independent Principal review',
            );
          }
        } else if (!isPrincipal && !isDeptHod) {
          throw new DomainException(
            HttpStatus.FORBIDDEN,
            ErrorCodes.FORBIDDEN_SCOPE,
            'Only the approving department HOD or Principal can review this correction request',
          );
        }

        const now = new Date();
        const updatedReq = await tx.attendanceCorrectionRequest.update({
          where: { id: reqRow.id },
          data: {
            status: dto.decision,
            reviewedByStaffId: actor.staffProfileId!,
            reviewedAt: now,
            reviewRemarks: dto.reviewRemarks ?? null,
          },
        });

        let updatedRecord = await tx.attendanceRecord.findUnique({
          where: { id: reqRow.attendanceRecordId },
        });
        if (dto.decision === 'APPROVED') {
          updatedRecord = await tx.attendanceRecord.update({
            where: { id: reqRow.attendanceRecordId },
            data: {
              status: reqRow.requestedStatus,
              markingSource: 'MANUAL_OVERRIDE',
              markedByUserId: actor.userId,
              overrideReason: reqRow.reason,
            },
          });
        }

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: isPrincipal ? 'PRINCIPAL' : 'HOD',
            action: `ATTENDANCE_CORRECTION_${dto.decision}`,
            entityType: 'AttendanceCorrectionRequest',
            entityId: reqRow.id,
            oldValues: { status: reqRow.previousStatus },
            newValues: {
              decision: dto.decision,
              newStatus:
                dto.decision === 'APPROVED'
                  ? reqRow.requestedStatus
                  : reqRow.previousStatus,
              reviewRemarks: dto.reviewRemarks ?? null,
            },
          },
          tx,
        );

        return {
          correctionRequest: updatedReq,
          attendanceRecord: updatedRecord,
        };
      },
      { institutionId, userId: actor.userId },
    );
  }

  async getStudentSummary(
    actor: AuthenticatedActor,
    studentId: string,
    query: StudentSummaryQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    // First validate student exists & caller visibility (including Parent canViewAttendance!)
    const student = await this.prisma.studentProfile.findFirst({
      where: { id: studentId, institutionId, deletedAt: null },
      select: { id: true, admissionNumber: true },
    });
    if (!student) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Student profile not found',
      );
    }

    if (
      actor.roles.includes('PARENT') &&
      !actor.roles.includes('PRINCIPAL') &&
      !actor.roles.includes('HOD')
    ) {
      await this.parentsService.assertParentChildAccess(
        institutionId,
        actor.membershipId!,
        studentId,
        'canViewAttendance',
      );
    } else {
      await this.studentsService.getById(actor, studentId);
    }

    const enrollments = await this.prisma.studentEnrollment.findMany({
      where: {
        institutionId,
        studentProfileId: studentId,
        enrollmentStatus: 'ACTIVE',
        ...(query.academicTermId ? { academicTermId: query.academicTermId } : {}),
      },
      select: {
        academicTermId: true,
        divisionId: true,
        divisionBatchId: true,
      },
    });
    const activeElectives = await this.prisma.subjectEnrollment.findMany({
      where: {
        institutionId,
        studentProfileId: studentId,
        status: 'ACTIVE',
        ...(query.academicTermId ? { academicTermId: query.academicTermId } : {}),
      },
      select: { subjectOfferingId: true },
    });

    const offeringOr: Prisma.SubjectOfferingWhereInput[] = [];
    for (const e of enrollments) {
      offeringOr.push({
        academicTermId: e.academicTermId,
        offeringScope: 'DIVISION',
        divisionId: e.divisionId,
      });
      if (e.divisionBatchId) {
        offeringOr.push({
          academicTermId: e.academicTermId,
          offeringScope: 'DIVISION_BATCH',
          divisionId: e.divisionId,
          divisionBatchId: e.divisionBatchId,
        });
      }
    }
    if (activeElectives.length > 0) {
      offeringOr.push({
        id: { in: activeElectives.map((el) => el.subjectOfferingId) },
      });
    }

    if (offeringOr.length === 0) {
      return {
        studentProfileId: studentId,
        thresholdPercentage: DEFAULT_ATTENDANCE_THRESHOLD_PCT,
        overallAttended: 0,
        overallConducted: 0,
        overallPercentage: 100,
        isOverallBelowThreshold: false,
        subjects: [],
      };
    }

    const offerings = await this.prisma.subjectOffering.findMany({
      where: { institutionId, OR: offeringOr },
      include: { subject: { select: { id: true, code: true, name: true } } },
    });

    const offeringIds = offerings.map((o) => o.id);
    const [lockedSessions, records] = await Promise.all([
      this.prisma.lectureSession.findMany({
        where: {
          institutionId,
          subjectOfferingId: { in: offeringIds },
          status: 'LOCKED',
        },
        select: { id: true, subjectOfferingId: true },
      }),
      this.prisma.attendanceRecord.findMany({
        where: {
          institutionId,
          studentProfileId: studentId,
          lectureSession: {
            subjectOfferingId: { in: offeringIds },
            status: 'LOCKED',
          },
        },
        select: {
          lectureSessionId: true,
          status: true,
          lectureSession: { select: { subjectOfferingId: true } },
        },
      }),
    ]);

    let overallAttended = 0;
    let overallConducted = 0;

    const subjects = offerings.map((off) => {
      const conducted = lockedSessions.filter(
        (ls) => ls.subjectOfferingId === off.id,
      ).length;
      const offRecords = records.filter(
        (r) => r.lectureSession.subjectOfferingId === off.id,
      );
      const present = offRecords.filter((r) => r.status === 'PRESENT').length;
      const late = offRecords.filter((r) => r.status === 'LATE').length;
      const excused = offRecords.filter((r) => r.status === 'EXCUSED').length;
      const absent = offRecords.filter((r) => r.status === 'ABSENT').length;
      const attended = present + late + excused;
      const pct =
        conducted === 0
          ? 100
          : Number(((attended / conducted) * 100).toFixed(2));
      overallAttended += attended;
      overallConducted += conducted;

      return {
        subjectOfferingId: off.id,
        subjectCode: off.subject.code,
        subjectName: off.subject.name,
        conducted,
        attended,
        present,
        late,
        excused,
        absent,
        percentage: pct,
        isBelowThreshold: conducted > 0 && pct < DEFAULT_ATTENDANCE_THRESHOLD_PCT,
      };
    });

    const overallPercentage =
      overallConducted === 0
        ? 100
        : Number(((overallAttended / overallConducted) * 100).toFixed(2));

    return {
      studentProfileId: studentId,
      thresholdPercentage: DEFAULT_ATTENDANCE_THRESHOLD_PCT,
      overallAttended,
      overallConducted,
      overallPercentage,
      isOverallBelowThreshold:
        overallConducted > 0 &&
        overallPercentage < DEFAULT_ATTENDANCE_THRESHOLD_PCT,
      subjects,
    };
  }

  async getOfferingRegister(
    actor: AuthenticatedActor,
    offeringId: string,
    query: OfferingRegisterQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    await this.assertCanManageOffering(this.prisma, actor, offeringId);

    const [sessions, roster] = await Promise.all([
      this.prisma.lectureSession.findMany({
        where: {
          institutionId,
          subjectOfferingId: offeringId,
          status: { not: 'CANCELLED' },
          ...(query.fromDate || query.toDate
            ? {
                sessionDate: {
                  ...(query.fromDate
                    ? { gte: new Date(`${query.fromDate.slice(0, 10)}T00:00:00.000Z`) }
                    : {}),
                  ...(query.toDate
                    ? { lte: new Date(`${query.toDate.slice(0, 10)}T00:00:00.000Z`) }
                    : {}),
                },
              }
            : {}),
        },
        orderBy: [{ sessionDate: 'asc' }, { scheduledStartAt: 'asc' }],
        select: {
          id: true,
          sessionDate: true,
          scheduledStartAt: true,
          status: true,
          sessionType: true,
          topic: true,
        },
      }),
      this.enrollmentsService.getEnrolledRosterForOffering(
        institutionId,
        offeringId,
      ),
    ]);

    const sessionIds = sessions.map((s) => s.id);
    const records =
      sessionIds.length > 0
        ? await this.prisma.attendanceRecord.findMany({
            where: { institutionId, lectureSessionId: { in: sessionIds } },
            select: {
              lectureSessionId: true,
              studentProfileId: true,
              status: true,
            },
          })
        : [];

    const lookup = new Map<string, string>();
    for (const r of records) {
      lookup.set(`${r.studentProfileId}:${r.lectureSessionId}`, r.status);
    }

    const lockedIds = new Set(
      sessions.filter((s) => s.status === 'LOCKED').map((s) => s.id),
    );
    const conducted = lockedIds.size;

    const students = roster.map((stu) => {
      const marks: Record<string, string | null> = {};
      let attended = 0;
      for (const s of sessions) {
        const st = lookup.get(`${stu.studentProfileId}:${s.id}`) ?? null;
        marks[s.id] = st;
        if (
          lockedIds.has(s.id) &&
          (st === 'PRESENT' || st === 'LATE' || st === 'EXCUSED')
        ) {
          attended += 1;
        }
      }
      const percentage =
        conducted === 0
          ? 100
          : Number(((attended / conducted) * 100).toFixed(2));
      return {
        ...stu,
        attended,
        conducted,
        percentage,
        isDefaulter: conducted > 0 && percentage < DEFAULT_ATTENDANCE_THRESHOLD_PCT,
        marks,
      };
    });

    return { sessions, students };
  }

  async listWifiAps(institutionId: string) {
    return this.prisma.institutionWifiAp.findMany({
      where: { institutionId, isActive: true },
      orderBy: [{ buildingName: 'asc' }, { label: 'asc' }],
      select: {
        id: true,
        departmentId: true,
        buildingName: true,
        roomCode: true,
        label: true,
        hmacKeyVersion: true,
        isActive: true,
        createdAt: true,
      },
    });
  }

  async registerWifiAp(actor: AuthenticatedActor, dto: RegisterWifiApDto) {
    const institutionId = actor.activeInstitutionId!;
    assertDepartmentScope(actor, [dto.departmentId ?? ''], 'Only Principal or Department HOD can register campus Wi-Fi APs');

    const version = this.config.cryptoKeys.wifiHmacActiveVersion;
    const hexKey = this.config.cryptoKeys.wifiHmacKeys[String(version)];
    const bssidHmac = computeWifiBssidHmac(dto.bssid, hexKey);

    return this.prisma.runInTransaction(
      async (tx) => {
        const dup = await tx.institutionWifiAp.findFirst({
          where: {
            institutionId,
            hmacKeyVersion: version,
            bssidHmac,
            isActive: true,
          },
        });
        if (dup) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.DUPLICATE_IDENTIFIER,
            'An active Wi-Fi AP entry already exists for this BSSID',
          );
        }

        const created = await tx.institutionWifiAp.create({
          data: {
            id: generateUuidV7(),
            institutionId,
            departmentId: dto.departmentId ?? null,
            buildingName: dto.buildingName?.trim() ?? null,
            roomCode: dto.roomCode?.trim().toUpperCase() ?? null,
            label: dto.label,
            bssidHmac,
            hmacKeyVersion: version,
            isActive: true,
            createdByUserId: actor.userId,
          },
          select: {
            id: true,
            departmentId: true,
            buildingName: true,
            roomCode: true,
            label: true,
            hmacKeyVersion: true,
            isActive: true,
            createdAt: true,
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'WIFI_AP_REGISTERED',
            entityType: 'InstitutionWifiAp',
            entityId: created.id,
            newValues: { label: created.label, hmacKeyVersion: version },
          },
          tx,
        );

        return created;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async deactivateWifiAp(actor: AuthenticatedActor, apId: string) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.institutionWifiAp.findFirst({
          where: { id: apId, institutionId, isActive: true },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Active Wi-Fi AP not found',
          );
        }
        assertDepartmentScope(actor, [existing.departmentId ?? '']);
        await tx.institutionWifiAp.update({
          where: { id: apId },
          data: { isActive: false },
        });
        return { isActive: false };
      },
      { institutionId, userId: actor.userId },
    );
  }
}

@ApiTags('Attendance & Dynamic QR')
@ApiBearerAuth()
@Controller('attendance')
export class AttendanceController {
  constructor(
    @Inject(AttendanceService) private readonly service: AttendanceService,
  ) {}

  @Get('sessions')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_READ)
  @ApiOperation({ summary: 'List scoped lecture sessions' })
  listSessions(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListSessionsQueryDto,
  ) {
    return this.service.listSessions(actor, query);
  }

  @Post('sessions')
  @RequirePermissions(PERMISSIONS.LECTURE_MANAGE)
  @ApiOperation({ summary: 'Schedule/create an ad-hoc or extra lecture session' })
  createSession(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateLectureSessionDto,
  ) {
    return this.service.createSession(actor, dto);
  }

  @Get('sessions/:id')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_READ)
  @ApiOperation({ summary: 'Get lecture session + enrolled roster & attendance status' })
  getSessionDetail(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.getSessionDetail(actor, id);
  }

  @Post('sessions/:id/start')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.LECTURE_MANAGE)
  @ApiOperation({ summary: 'Transition SCHEDULED -> ACTIVE and emit initial signed QR' })
  startSession(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: StartLectureSessionDto,
  ) {
    return this.service.startSession(actor, id, dto);
  }

  @Get('sessions/:id/qr/current')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_QR_ISSUE)
  @ApiOperation({ summary: 'Get or rotate active QR challenge token' })
  getCurrentQr(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.getCurrentQr(actor, id);
  }

  @Post('sessions/:id/qr/rotate')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.ATTENDANCE_QR_ISSUE)
  @ApiOperation({ summary: 'Force-rotate QR token and revoke previous sequence' })
  rotateQr(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.rotateQr(actor, id);
  }

  @Post('scan')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_SCAN)
  @ApiOperation({
    summary:
      'Student scans rotating QR (verifies signature, expiry, replay, enrollment, device conflict, and GPS/Wi-Fi risk signals)',
  })
  scanQr(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: ScanAttendanceDto,
    @Req() req: Request,
  ) {
    const ip =
      (req.headers['x-forwarded-for'] as string | undefined)
        ?.split(',')[0]
        ?.trim() ??
      req.ip ??
      null;
    return this.service.scanQr(actor, dto, ip);
  }

  @Post('sessions/:id/manual')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.ATTENDANCE_MARK_MANUAL)
  @ApiOperation({ summary: 'Pre-lock manual attendance marking by teacher while ACTIVE' })
  manualMark(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ManualMarkAttendanceDto,
  ) {
    return this.service.manualMark(actor, id, dto);
  }

  @Post('sessions/:id/device-exceptions')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_DEVICE_EXCEPTION_APPROVE)
  @ApiOperation({ summary: 'Approve audited shared/replacement device exception' })
  approveDeviceException(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ApproveDeviceExceptionDto,
  ) {
    return this.service.approveDeviceException(actor, id, dto);
  }

  @Post('sessions/:id/lock')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.LECTURE_MANAGE)
  @ApiOperation({ summary: 'Lock lecture session and finalize unmarked students ABSENT' })
  lockSession(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: LockLectureSessionDto,
  ) {
    return this.service.lockSession(actor, id, dto);
  }

  @Post('sessions/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.LECTURE_MANAGE)
  @ApiOperation({ summary: 'Cancel lecture session prior to locking' })
  cancelSession(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CancelLectureSessionDto,
  ) {
    return this.service.cancelSession(actor, id, dto);
  }

  @Get('corrections')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_READ)
  @ApiOperation({ summary: 'List post-lock attendance correction requests' })
  listCorrections(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListCorrectionsQueryDto,
  ) {
    return this.service.listCorrections(actor, query);
  }

  @Post('corrections')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_CORRECTION_REQUEST)
  @ApiOperation({
    summary:
      'Submit post-lock attendance correction request (auto-escalates HOD self-submissions to Principal)',
  })
  createCorrection(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateCorrectionRequestDto,
  ) {
    return this.service.createCorrectionRequest(actor, dto);
  }

  @Post('corrections/:id/review')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.ATTENDANCE_CORRECTION_REVIEW)
  @ApiOperation({
    summary:
      'Approve/reject post-lock correction (maker-checker & independent Principal escalation)',
  })
  reviewCorrection(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReviewCorrectionRequestDto,
  ) {
    return this.service.reviewCorrectionRequest(actor, id, dto);
  }

  @Get('students/:studentId/summary')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_READ)
  @ApiOperation({
    summary: 'Subject-wise & overall attendance summary + defaulter check',
  })
  getStudentSummary(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('studentId', new ParseUUIDPipe()) studentId: string,
    @Query() query: StudentSummaryQueryDto,
  ) {
    return this.service.getStudentSummary(actor, studentId, query);
  }

  @Get('offerings/:offeringId/register')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_READ)
  @ApiOperation({ summary: 'Full attendance register matrix for subject offering' })
  getOfferingRegister(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('offeringId', new ParseUUIDPipe()) offeringId: string,
    @Query() query: OfferingRegisterQueryDto,
  ) {
    return this.service.getOfferingRegister(actor, offeringId, query);
  }

  @Get('wifi-aps')
  @RequirePermissions(PERMISSIONS.LECTURE_MANAGE)
  @ApiOperation({ summary: 'List registered campus Wi-Fi AP HMAC fingerprints' })
  listWifiAps(@CurrentUser() actor: AuthenticatedActor) {
    return this.service.listWifiAps(actor.activeInstitutionId!);
  }

  @Post('wifi-aps')
  @RequirePermissions(PERMISSIONS.CALENDAR_MANAGE)
  @ApiOperation({ summary: 'Register campus Wi-Fi AP BSSID via keyed HMAC-SHA256' })
  registerWifiAp(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: RegisterWifiApDto,
  ) {
    return this.service.registerWifiAp(actor, dto);
  }

  @Delete('wifi-aps/:id')
  @RequirePermissions(PERMISSIONS.CALENDAR_MANAGE)
  @ApiOperation({ summary: 'Deactivate campus Wi-Fi AP fingerprint' })
  deactivateWifiAp(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.deactivateWifiAp(actor, id);
  }
}

@Module({
  imports: [
    AuditLogsModule,
    SubjectsModule,
    EnrollmentsModule,
    StudentsModule,
    ParentsModule,
    FilesModule,
  ],
  controllers: [AttendanceController],
  providers: [AttendanceService],
  exports: [AttendanceService],
})
export class AttendanceModule {}
