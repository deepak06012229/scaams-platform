import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Injectable,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorCodes, PERMISSIONS } from '@scaams/constants';
import type { AuthenticatedActor } from '@scaams/shared-types';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import type { Prisma } from '../../../../../../prisma/generated/client';
import { CurrentUser, RequirePermissions } from '../../../common/decorators';
import { DomainException } from '../../../common/exceptions/domain.exception';
import { assertDepartmentScope } from '../../../common/utils/scope.util';
import { generateUuidV7 } from '../../../common/utils/uuid.util';
import { PrismaService } from '../../../infrastructure/database/prisma.module';
import {
  AuditLogsModule,
  AuditLogsService,
} from '../../governance/audit-logs/audit-logs.module';
import { SubjectsModule, SubjectsService } from '../subjects/subjects.module';

const HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

function parseTimeToMinutes(timeStr: string, fieldName: string): number {
  const m = HHMM_REGEX.exec(timeStr.trim());
  if (!m) {
    throw new DomainException(
      HttpStatus.BAD_REQUEST,
      ErrorCodes.VALIDATION_ERROR,
      `${fieldName} must be formatted as HH:mm (00:00–23:59)`,
    );
  }
  return Number(m[1]) * 60 + Number(m[2]);
}

function minutesToHhmm(totalMinutes: number): string {
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

function toUtcDateOnly(dateInput: string | Date): Date {
  const iso =
    dateInput instanceof Date
      ? dateInput.toISOString().slice(0, 10)
      : dateInput.slice(0, 10);
  const parsed = new Date(`${iso}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) {
    throw new DomainException(
      HttpStatus.BAD_REQUEST,
      ErrorCodes.VALIDATION_ERROR,
      `Invalid date value "${String(dateInput)}"`,
    );
  }
  return parsed;
}

function getIsoDayOfWeek(utcDate: Date): number {
  // JS getUTCDay(): 0=Sun..6=Sat -> ISO 1=Mon..7=Sun
  const d = utcDate.getUTCDay();
  return d === 0 ? 7 : d;
}

/**
 * Converts a YYYY-MM-DD calendar date and minute-of-day in the institution's
 * IANA timezone into an exact UTC Date instant without external libs.
 */
function zonedMinutesToUtcDate(
  utcDate: Date,
  minutesFromMidnight: number,
  timeZone: string,
): Date {
  const year = utcDate.getUTCFullYear();
  const month = utcDate.getUTCMonth();
  const day = utcDate.getUTCDate();
  const hour = Math.floor(minutesFromMidnight / 60);
  const minute = minutesFromMidnight % 60;

  const guessUtcMs = Date.UTC(year, month, day, hour, minute, 0, 0);
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const partsToMs = (ms: number): number => {
    const parts = fmt.formatToParts(new Date(ms));
    const map: Record<string, number> = {};
    for (const p of parts) {
      if (p.type !== 'literal') {
        map[p.type] = Number(p.value);
      }
    }
    const h = map.hour === 24 ? 0 : map.hour;
    return Date.UTC(
      map.year,
      map.month - 1,
      map.day,
      h,
      map.minute,
      map.second,
      0,
    );
  };

  const offset1 = partsToMs(guessUtcMs) - guessUtcMs;
  const candidate = guessUtcMs - offset1;
  const offset2 = partsToMs(candidate) - candidate;
  return new Date(guessUtcMs - offset2);
}

function mapPgExclusionError(err: unknown): never | null {
  const msg =
    err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const causeCode =
    typeof err === 'object' &&
    err !== null &&
    'meta' in err &&
    typeof (err as { meta?: { driverAdapterError?: { cause?: { code?: string; constraint?: string } } } }).meta?.driverAdapterError?.cause === 'object'
      ? (err as { meta?: { driverAdapterError?: { cause?: { code?: string; constraint?: string } } } }).meta?.driverAdapterError?.cause
      : undefined;

  if (
    causeCode?.code === '23P01' ||
    msg.includes('excl_timetable_') ||
    msg.includes('conflicting key value violates exclusion constraint')
  ) {
    const constraint = causeCode?.constraint ?? msg;
    const reason = constraint.includes('teacher')
      ? 'TEACHER_CONFLICT'
      : constraint.includes('room')
        ? 'ROOM_CONFLICT'
        : 'DIVISION_CONFLICT';
    throw new DomainException(
      HttpStatus.CONFLICT,
      ErrorCodes.TIMETABLE_CONFLICT,
      `Timetable slot overlaps an existing active schedule (${reason})`,
      [{ code: reason, message: `Conflict detected: ${reason}` }],
    );
  }
  return null;
}

export class ListTimetableQueryDto {
  @ApiProperty()
  @IsUUID()
  academicTermId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  divisionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  divisionBatchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  staffProfileId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(50)
  roomCode?: string;

  @ApiPropertyOptional({ example: '2026-07-06' })
  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @ApiPropertyOptional({ example: '2026-07-12' })
  @IsOptional()
  @IsDateString()
  toDate?: string;
}

export class MyScheduleQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  academicTermId?: string;

  @ApiPropertyOptional({ example: '2026-07-06' })
  @IsOptional()
  @IsDateString()
  weekStartDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  studentProfileId?: string;
}

export class CreateTimetableSlotDto {
  @ApiProperty()
  @IsUUID()
  academicTermId!: string;

  @ApiProperty()
  @IsUUID()
  subjectOfferingId!: string;

  @ApiProperty()
  @IsUUID()
  staffProfileId!: string;

  @ApiProperty({ minimum: 1, maximum: 7, example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(7)
  dayOfWeek!: number;

  @ApiProperty({ example: '09:00' })
  @IsString()
  @Matches(HHMM_REGEX, { message: 'startTime must be HH:mm (24h)' })
  startTime!: string;

  @ApiProperty({ example: '10:00' })
  @IsString()
  @Matches(HHMM_REGEX, { message: 'endTime must be HH:mm (24h)' })
  endTime!: string;

  @ApiPropertyOptional({ example: 'CR-101' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @MaxLength(50)
  roomCode?: string;

  @ApiPropertyOptional({
    enum: ['REGULAR', 'EXTRA', 'PRACTICAL', 'TUTORIAL', 'REMEDIAL'],
    default: 'REGULAR',
  })
  @IsOptional()
  @IsEnum(['REGULAR', 'EXTRA', 'PRACTICAL', 'TUTORIAL', 'REMEDIAL'])
  sessionType?: 'REGULAR' | 'EXTRA' | 'PRACTICAL' | 'TUTORIAL' | 'REMEDIAL';

  @ApiProperty({ example: '2026-07-01' })
  @IsDateString()
  effectiveFrom!: string;

  @ApiProperty({ example: '2026-12-15' })
  @IsDateString()
  effectiveTo!: string;
}

export class UpdateTimetableSlotDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  staffProfileId?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 7 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(7)
  dayOfWeek?: number;

  @ApiPropertyOptional({ example: '10:00' })
  @IsOptional()
  @IsString()
  @Matches(HHMM_REGEX, { message: 'startTime must be HH:mm (24h)' })
  startTime?: string;

  @ApiPropertyOptional({ example: '11:00' })
  @IsOptional()
  @IsString()
  @Matches(HHMM_REGEX, { message: 'endTime must be HH:mm (24h)' })
  endTime?: string;

  @ApiPropertyOptional({ example: 'LAB-2' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @MaxLength(50)
  roomCode?: string | null;

  @ApiPropertyOptional({
    enum: ['REGULAR', 'EXTRA', 'PRACTICAL', 'TUTORIAL', 'REMEDIAL'],
  })
  @IsOptional()
  @IsEnum(['REGULAR', 'EXTRA', 'PRACTICAL', 'TUTORIAL', 'REMEDIAL'])
  sessionType?: 'REGULAR' | 'EXTRA' | 'PRACTICAL' | 'TUTORIAL' | 'REMEDIAL';

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  effectiveFrom?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  effectiveTo?: string;
}

export class CreateTimetableExceptionDto {
  @ApiProperty()
  @IsUUID()
  timetableSlotId!: string;

  @ApiProperty({ example: '2026-07-13' })
  @IsDateString()
  exceptionDate!: string;

  @ApiProperty({ enum: ['CANCELLED', 'SUBSTITUTED', 'RESCHEDULED'] })
  @IsEnum(['CANCELLED', 'SUBSTITUTED', 'RESCHEDULED'])
  exceptionType!: 'CANCELLED' | 'SUBSTITUTED' | 'RESCHEDULED';

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  substituteStaffId?: string;

  @ApiPropertyOptional({ example: 'CR-202' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @MaxLength(50)
  newRoomCode?: string;

  @ApiPropertyOptional({ example: '11:00' })
  @IsOptional()
  @IsString()
  @Matches(HHMM_REGEX, { message: 'newStartTime must be HH:mm (24h)' })
  newStartTime?: string;

  @ApiPropertyOptional({ example: '12:00' })
  @IsOptional()
  @IsString()
  @Matches(HHMM_REGEX, { message: 'newEndTime must be HH:mm (24h)' })
  newEndTime?: string;

  @ApiProperty({ example: 'Faculty attending seminar; swapped lecture' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(3)
  @MaxLength(400)
  reason!: string;
}

export class GenerateSessionsDto {
  @ApiProperty()
  @IsUUID()
  academicTermId!: string;

  @ApiProperty({ example: '2026-07-06' })
  @IsDateString()
  fromDate!: string;

  @ApiProperty({ example: '2026-07-12' })
  @IsDateString()
  toDate!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  divisionId?: string;
}

export class ListCalendarEventsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  academicTermId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  toDate?: string;

  @ApiPropertyOptional({
    enum: ['HOLIDAY', 'EXAM_DAY', 'EVENT', 'WORKING_OVERRIDE'],
  })
  @IsOptional()
  @IsEnum(['HOLIDAY', 'EXAM_DAY', 'EVENT', 'WORKING_OVERRIDE'])
  eventType?: 'HOLIDAY' | 'EXAM_DAY' | 'EVENT' | 'WORKING_OVERRIDE';
}

export class CreateCalendarEventDto {
  @ApiProperty()
  @IsUUID()
  academicYearId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  academicTermId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiProperty({ example: 'Independence Day Holiday' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty({ example: '2026-08-15' })
  @IsDateString()
  eventDate!: string;

  @ApiProperty({ enum: ['HOLIDAY', 'EXAM_DAY', 'EVENT', 'WORKING_OVERRIDE'] })
  @IsEnum(['HOLIDAY', 'EXAM_DAY', 'EVENT', 'WORKING_OVERRIDE'])
  eventType!: 'HOLIDAY' | 'EXAM_DAY' | 'EVENT' | 'WORKING_OVERRIDE';

  @ApiProperty({ default: true })
  @IsBoolean()
  blocksRegularLectures!: boolean;
}

const SLOT_INCLUDE = {
  subjectOffering: {
    include: {
      subject: {
        select: {
          id: true,
          code: true,
          name: true,
          shortName: true,
          departmentId: true,
          subjectType: true,
        },
      },
      academicClass: {
        select: { id: true, code: true, name: true, departmentId: true },
      },
      division: { select: { id: true, name: true } },
      divisionBatch: { select: { id: true, code: true, name: true } },
    },
  },
  staffProfile: {
    select: {
      id: true,
      employeeCode: true,
      designation: true,
      membership: {
        select: {
          user: { select: { firstName: true, lastName: true } },
        },
      },
    },
  },
} as const;

@Injectable()
export class TimetableService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
    @Inject(SubjectsService) private readonly subjectsService: SubjectsService,
  ) {}

  private async assertNoSlotConflict(
    tx: Prisma.TransactionClient,
    params: {
      institutionId: string;
      academicTermId: string;
      excludeSlotId?: string;
      dayOfWeek: number;
      startMinute: number;
      endMinute: number;
      effectiveFrom: Date;
      effectiveTo: Date;
      staffProfileId: string;
      roomCode: string | null;
      subjectOffering: {
        id: string;
        offeringScope: 'DIVISION' | 'DIVISION_BATCH' | 'ELECTIVE';
        divisionId: string | null;
        divisionBatchId: string | null;
      };
    },
  ): Promise<void> {
    const candidates = await tx.timetableSlot.findMany({
      where: {
        institutionId: params.institutionId,
        academicTermId: params.academicTermId,
        isActive: true,
        dayOfWeek: params.dayOfWeek,
        ...(params.excludeSlotId ? { id: { not: params.excludeSlotId } } : {}),
        startMinute: { lt: params.endMinute },
        endMinute: { gt: params.startMinute },
        effectiveFrom: { lte: params.effectiveTo },
        effectiveTo: { gte: params.effectiveFrom },
      },
      include: {
        subjectOffering: {
          select: {
            id: true,
            offeringScope: true,
            divisionId: true,
            divisionBatchId: true,
          },
        },
      },
    });

    for (const s of candidates) {
      if (s.staffProfileId === params.staffProfileId) {
        throw new DomainException(
          HttpStatus.CONFLICT,
          ErrorCodes.TIMETABLE_CONFLICT,
          'Teacher is already scheduled for an overlapping slot',
          [
            {
              code: 'TEACHER_CONFLICT',
              field: 'staffProfileId',
              message: `Conflicts with slot ${s.id} (${s.startTime}-${s.endTime})`,
            },
          ],
        );
      }

      if (
        params.roomCode &&
        s.roomCode &&
        s.roomCode.toUpperCase() === params.roomCode.toUpperCase()
      ) {
        throw new DomainException(
          HttpStatus.CONFLICT,
          ErrorCodes.TIMETABLE_CONFLICT,
          `Room ${params.roomCode} is already booked for an overlapping slot`,
          [
            {
              code: 'ROOM_CONFLICT',
              field: 'roomCode',
              message: `Conflicts with slot ${s.id} (${s.startTime}-${s.endTime})`,
            },
          ],
        );
      }

      const o = s.subjectOffering;
      const target = params.subjectOffering;
      const sameOffering = o.id === target.id;
      const sameDivision =
        !!target.divisionId && o.divisionId === target.divisionId;
      const cohortClash =
        sameDivision &&
        (o.offeringScope === 'DIVISION' ||
          target.offeringScope === 'DIVISION' ||
          (o.divisionBatchId !== null &&
            o.divisionBatchId === target.divisionBatchId));

      if (sameOffering || cohortClash) {
        throw new DomainException(
          HttpStatus.CONFLICT,
          ErrorCodes.TIMETABLE_CONFLICT,
          'Division or subject offering already has an overlapping scheduled lecture',
          [
            {
              code: 'DIVISION_CONFLICT',
              field: 'subjectOfferingId',
              message: `Conflicts with slot ${s.id} (${s.startTime}-${s.endTime})`,
            },
          ],
        );
      }
    }
  }

  async listTimetable(
    actor: AuthenticatedActor,
    query: ListTimetableQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const visibilityWhere =
      await this.subjectsService.buildOfferingVisibilityWhere(actor);

    const offeringFilter: Prisma.SubjectOfferingWhereInput = {
      ...(query.divisionId ? { divisionId: query.divisionId } : {}),
      ...(query.divisionBatchId
        ? { divisionBatchId: query.divisionBatchId }
        : {}),
    };

    const slots = await this.prisma.timetableSlot.findMany({
      where: {
        institutionId,
        academicTermId: query.academicTermId,
        isActive: true,
        ...(query.staffProfileId
          ? { staffProfileId: query.staffProfileId }
          : {}),
        ...(query.roomCode
          ? { roomCode: { equals: query.roomCode, mode: 'insensitive' } }
          : {}),
        subjectOffering: {
          AND: [visibilityWhere, offeringFilter],
        },
      },
      orderBy: [{ dayOfWeek: 'asc' }, { startMinute: 'asc' }],
      include: SLOT_INCLUDE,
    });

    const slotIds = slots.map((s) => s.id);
    const exceptions =
      slotIds.length > 0
        ? await this.prisma.timetableException.findMany({
            where: {
              institutionId,
              timetableSlotId: { in: slotIds },
              ...(query.fromDate || query.toDate
                ? {
                    exceptionDate: {
                      ...(query.fromDate
                        ? { gte: toUtcDateOnly(query.fromDate) }
                        : {}),
                      ...(query.toDate
                        ? { lte: toUtcDateOnly(query.toDate) }
                        : {}),
                    },
                  }
                : {}),
            },
            orderBy: { exceptionDate: 'asc' },
          })
        : [];

    return { slots, exceptions };
  }

  async getMySchedule(actor: AuthenticatedActor, query: MyScheduleQueryDto) {
    const institutionId = actor.activeInstitutionId!;

    let term = query.academicTermId
      ? await this.prisma.academicTerm.findFirst({
          where: { id: query.academicTermId, institutionId },
        })
      : await this.prisma.academicTerm.findFirst({
          where: { institutionId, isCurrent: true },
        });
    if (!term) {
      term = await this.prisma.academicTerm.findFirst({
        where: { institutionId, status: 'ACTIVE' },
        orderBy: { startDate: 'desc' },
      });
    }
    if (!term) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'No active academic term found for schedule resolution',
      );
    }

    const baseDate = query.weekStartDate
      ? toUtcDateOnly(query.weekStartDate)
      : toUtcDateOnly(new Date());
    // Align to Monday if caller did not pass an explicit weekStartDate
    const weekStart = query.weekStartDate
      ? baseDate
      : new Date(
          baseDate.getTime() -
            (getIsoDayOfWeek(baseDate) - 1) * 24 * 60 * 60 * 1000,
        );
    const weekEnd = new Date(weekStart.getTime() + 6 * 24 * 60 * 60 * 1000);

    let slotWhere: Prisma.TimetableSlotWhereInput;

    if (actor.roles.includes('TEACHER') && actor.staffProfileId && !query.studentProfileId) {
      slotWhere = {
        institutionId,
        academicTermId: term.id,
        isActive: true,
        effectiveFrom: { lte: weekEnd },
        effectiveTo: { gte: weekStart },
        OR: [
          { staffProfileId: actor.staffProfileId },
          {
            subjectOffering: {
              teachers: {
                some: {
                  staffProfileId: actor.staffProfileId,
                  isActive: true,
                  unassignedAt: null,
                },
              },
            },
          },
        ],
      };
    } else if (actor.roles.includes('PARENT')) {
      const links = await this.prisma.parentStudentLink.findMany({
        where: {
          institutionId,
          parentMembershipId: actor.membershipId!,
          verificationStatus: 'VERIFIED',
        },
        select: { studentProfileId: true },
      });
      const verifiedChildIds = links.map((l) => l.studentProfileId);
      const targetStudentId =
        query.studentProfileId ??
        (verifiedChildIds.length === 1 ? verifiedChildIds[0] : undefined);
      if (!targetStudentId || !verifiedChildIds.includes(targetStudentId)) {
        throw new DomainException(
          HttpStatus.FORBIDDEN,
          ErrorCodes.FORBIDDEN_SCOPE,
          'Student is not verified/linked to this parent account',
        );
      }

      const enrollment = await this.prisma.studentEnrollment.findFirst({
        where: {
          institutionId,
          academicTermId: term.id,
          studentProfileId: targetStudentId,
          enrollmentStatus: 'ACTIVE',
        },
      });
      const orOfferings: Prisma.SubjectOfferingWhereInput[] = [];
      if (enrollment) {
        orOfferings.push({
          offeringScope: 'DIVISION',
          divisionId: enrollment.divisionId,
        });
        if (enrollment.divisionBatchId) {
          orOfferings.push({
            offeringScope: 'DIVISION_BATCH',
            divisionId: enrollment.divisionId,
            divisionBatchId: enrollment.divisionBatchId,
          });
        }
      }
      orOfferings.push({
        offeringScope: 'ELECTIVE',
        subjectEnrollments: {
          some: { studentProfileId: targetStudentId, status: 'ACTIVE' },
        },
      });
      slotWhere = {
        institutionId,
        academicTermId: term.id,
        isActive: true,
        effectiveFrom: { lte: weekEnd },
        effectiveTo: { gte: weekStart },
        subjectOffering: { OR: orOfferings },
      };
    } else {
      const visibilityWhere =
        await this.subjectsService.buildOfferingVisibilityWhere(actor);
      slotWhere = {
        institutionId,
        academicTermId: term.id,
        isActive: true,
        effectiveFrom: { lte: weekEnd },
        effectiveTo: { gte: weekStart },
        subjectOffering: visibilityWhere,
      };
    }

    const slots = await this.prisma.timetableSlot.findMany({
      where: slotWhere,
      orderBy: [{ dayOfWeek: 'asc' }, { startMinute: 'asc' }],
      include: SLOT_INCLUDE,
    });

    const slotIds = slots.map((s) => s.id);
    const [exceptions, calendarEvents] = await Promise.all([
      slotIds.length > 0
        ? this.prisma.timetableException.findMany({
            where: {
              institutionId,
              timetableSlotId: { in: slotIds },
              exceptionDate: { gte: weekStart, lte: weekEnd },
            },
            include: {
              substituteStaff: {
                select: {
                  id: true,
                  employeeCode: true,
                  membership: {
                    select: {
                      user: { select: { firstName: true, lastName: true } },
                    },
                  },
                },
              },
            },
          })
        : Promise.resolve([]),
      this.prisma.academicCalendarEvent.findMany({
        where: {
          institutionId,
          academicYearId: term.academicYearId,
          eventDate: { gte: weekStart, lte: weekEnd },
          OR: [{ academicTermId: null }, { academicTermId: term.id }],
        },
        orderBy: { eventDate: 'asc' },
      }),
    ]);

    const exceptionMap = new Map<string, (typeof exceptions)[number]>();
    for (const ex of exceptions) {
      const key = `${ex.timetableSlotId}:${ex.exceptionDate.toISOString().slice(0, 10)}`;
      exceptionMap.set(key, ex);
    }

    const days = [];
    for (let i = 0; i < 7; i++) {
      const dayDate = new Date(weekStart.getTime() + i * 24 * 60 * 60 * 1000);
      const dateStr = dayDate.toISOString().slice(0, 10);
      const dayOfWeek = getIsoDayOfWeek(dayDate);

      const dayEvents = calendarEvents.filter(
        (ev) => ev.eventDate.toISOString().slice(0, 10) === dateStr,
      );

      const daySlots = slots.filter(
        (s) =>
          s.dayOfWeek === dayOfWeek &&
          s.effectiveFrom <= dayDate &&
          s.effectiveTo >= dayDate,
      );

      const entries = daySlots.map((slot) => {
        const deptId = slot.subjectOffering.subject.departmentId;
        const holidayBlocked = dayEvents.some(
          (ev) =>
            ev.blocksRegularLectures &&
            (ev.departmentId === null || ev.departmentId === deptId),
        );
        const ex = exceptionMap.get(`${slot.id}:${dateStr}`) ?? null;
        const effectiveStatus = holidayBlocked
          ? 'HOLIDAY_BLOCKED'
          : ex
            ? ex.exceptionType
            : 'SCHEDULED';

        return {
          slot,
          exception: ex,
          effectiveStatus,
          effectiveStartTime:
            ex?.newStartMinute !== null && ex?.newStartMinute !== undefined
              ? minutesToHhmm(ex.newStartMinute)
              : slot.startTime,
          effectiveEndTime:
            ex?.newEndMinute !== null && ex?.newEndMinute !== undefined
              ? minutesToHhmm(ex.newEndMinute)
              : slot.endTime,
          effectiveRoomCode: ex?.newRoomCode ?? slot.roomCode,
          effectiveStaffProfile: ex?.substituteStaff ?? slot.staffProfile,
        };
      });

      days.push({
        date: dateStr,
        dayOfWeek,
        calendarEvents: dayEvents,
        entries,
      });
    }

    return {
      academicTermId: term.id,
      weekStartDate: weekStart.toISOString().slice(0, 10),
      weekEndDate: weekEnd.toISOString().slice(0, 10),
      days,
    };
  }

  async createSlot(actor: AuthenticatedActor, dto: CreateTimetableSlotDto) {
    const institutionId = actor.activeInstitutionId!;
    const startMinute = parseTimeToMinutes(dto.startTime, 'startTime');
    const endMinute = parseTimeToMinutes(dto.endTime, 'endTime');
    if (endMinute <= startMinute) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'endTime must be strictly after startTime',
      );
    }

    const effectiveFrom = toUtcDateOnly(dto.effectiveFrom);
    const effectiveTo = toUtcDateOnly(dto.effectiveTo);
    if (effectiveTo < effectiveFrom) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'effectiveTo must be on or after effectiveFrom',
      );
    }

    return this.prisma.runInTransaction(
      async (tx) => {
        const [term, offering, staff] = await Promise.all([
          tx.academicTerm.findFirst({
            where: { id: dto.academicTermId, institutionId },
          }),
          tx.subjectOffering.findFirst({
            where: { id: dto.subjectOfferingId, institutionId },
            include: {
              subject: { select: { departmentId: true } },
              academicClass: { select: { departmentId: true } },
            },
          }),
          tx.staffProfile.findFirst({
            where: {
              id: dto.staffProfileId,
              institutionId,
              deletedAt: null,
              employmentStatus: 'ACTIVE',
            },
          }),
        ]);

        if (!term) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Academic term not found',
          );
        }
        if (!offering) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Subject offering not found',
          );
        }
        if (offering.academicTermId !== term.id) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'Subject offering belongs to a different academic term',
          );
        }
        assertDepartmentScope(actor, [
          offering.subject.departmentId,
          offering.academicClass?.departmentId,
        ]);

        if (!staff) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'Scheduled staff member must have an active profile in the institution',
          );
        }

        const termStart = toUtcDateOnly(term.startDate);
        const termEnd = toUtcDateOnly(term.endDate);
        if (effectiveFrom < termStart || effectiveTo > termEnd) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'Timetable slot effective window must fall inside the academic term dates',
          );
        }

        const roomCode = dto.roomCode ?? null;
        await this.assertNoSlotConflict(tx, {
          institutionId,
          academicTermId: term.id,
          dayOfWeek: dto.dayOfWeek,
          startMinute,
          endMinute,
          effectiveFrom,
          effectiveTo,
          staffProfileId: staff.id,
          roomCode,
          subjectOffering: {
            id: offering.id,
            offeringScope: offering.offeringScope,
            divisionId: offering.divisionId,
            divisionBatchId: offering.divisionBatchId,
          },
        });

        try {
          const created = await tx.timetableSlot.create({
            data: {
              id: generateUuidV7(),
              institutionId,
              academicTermId: term.id,
              subjectOfferingId: offering.id,
              staffProfileId: staff.id,
              dayOfWeek: dto.dayOfWeek,
              startTime: minutesToHhmm(startMinute),
              endTime: minutesToHhmm(endMinute),
              startMinute,
              endMinute,
              roomCode,
              sessionType: dto.sessionType ?? 'REGULAR',
              effectiveFrom,
              effectiveTo,
              isActive: true,
            },
            include: SLOT_INCLUDE,
          });

          await this.auditLogs.record(
            {
              institutionId,
              actorUserId: actor.userId,
              actorRole: actor.roles[0] ?? 'PRINCIPAL',
              action: 'TIMETABLE_SLOT_CREATED',
              entityType: 'TimetableSlot',
              entityId: created.id,
              newValues: {
                academicTermId: term.id,
                subjectOfferingId: offering.id,
                staffProfileId: staff.id,
                dayOfWeek: dto.dayOfWeek,
                startTime: created.startTime,
                endTime: created.endTime,
                roomCode,
              },
            },
            tx,
          );

          return created;
        } catch (err) {
          mapPgExclusionError(err);
          throw err;
        }
      },
      { institutionId, userId: actor.userId },
    );
  }

  async updateSlot(
    actor: AuthenticatedActor,
    slotId: string,
    dto: UpdateTimetableSlotDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.timetableSlot.findFirst({
          where: { id: slotId, institutionId, isActive: true },
          include: {
            academicTerm: true,
            subjectOffering: {
              include: {
                subject: { select: { departmentId: true } },
                academicClass: { select: { departmentId: true } },
              },
            },
          },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Active timetable slot not found',
          );
        }

        assertDepartmentScope(actor, [
          existing.subjectOffering.subject.departmentId,
          existing.subjectOffering.academicClass?.departmentId,
        ]);

        const staffProfileId = dto.staffProfileId ?? existing.staffProfileId;
        if (dto.staffProfileId) {
          const staff = await tx.staffProfile.findFirst({
            where: {
              id: dto.staffProfileId,
              institutionId,
              deletedAt: null,
              employmentStatus: 'ACTIVE',
            },
          });
          if (!staff) {
            throw new DomainException(
              HttpStatus.UNPROCESSABLE_ENTITY,
              ErrorCodes.BUSINESS_RULE_VIOLATION,
              'Updated teacher must have an active staff profile',
            );
          }
        }

        const startMinute =
          dto.startTime !== undefined
            ? parseTimeToMinutes(dto.startTime, 'startTime')
            : existing.startMinute;
        const endMinute =
          dto.endTime !== undefined
            ? parseTimeToMinutes(dto.endTime, 'endTime')
            : existing.endMinute;
        if (endMinute <= startMinute) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'endTime must be strictly after startTime',
          );
        }

        const effectiveFrom = dto.effectiveFrom
          ? toUtcDateOnly(dto.effectiveFrom)
          : existing.effectiveFrom;
        const effectiveTo = dto.effectiveTo
          ? toUtcDateOnly(dto.effectiveTo)
          : existing.effectiveTo;
        if (effectiveTo < effectiveFrom) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'effectiveTo must be on or after effectiveFrom',
          );
        }

        const dayOfWeek = dto.dayOfWeek ?? existing.dayOfWeek;
        const roomCode =
          dto.roomCode !== undefined ? dto.roomCode : existing.roomCode;

        await this.assertNoSlotConflict(tx, {
          institutionId,
          academicTermId: existing.academicTermId,
          excludeSlotId: existing.id,
          dayOfWeek,
          startMinute,
          endMinute,
          effectiveFrom,
          effectiveTo,
          staffProfileId,
          roomCode,
          subjectOffering: {
            id: existing.subjectOffering.id,
            offeringScope: existing.subjectOffering.offeringScope,
            divisionId: existing.subjectOffering.divisionId,
            divisionBatchId: existing.subjectOffering.divisionBatchId,
          },
        });

        try {
          const updated = await tx.timetableSlot.update({
            where: { id: slotId },
            data: {
              staffProfileId,
              dayOfWeek,
              startTime: minutesToHhmm(startMinute),
              endTime: minutesToHhmm(endMinute),
              startMinute,
              endMinute,
              roomCode,
              ...(dto.sessionType !== undefined
                ? { sessionType: dto.sessionType }
                : {}),
              effectiveFrom,
              effectiveTo,
            },
            include: SLOT_INCLUDE,
          });

          await this.auditLogs.record(
            {
              institutionId,
              actorUserId: actor.userId,
              actorRole: actor.roles[0] ?? 'PRINCIPAL',
              action: 'TIMETABLE_SLOT_UPDATED',
              entityType: 'TimetableSlot',
              entityId: slotId,
              oldValues: {
                staffProfileId: existing.staffProfileId,
                dayOfWeek: existing.dayOfWeek,
                startTime: existing.startTime,
                endTime: existing.endTime,
                roomCode: existing.roomCode,
              },
              newValues: {
                staffProfileId: updated.staffProfileId,
                dayOfWeek: updated.dayOfWeek,
                startTime: updated.startTime,
                endTime: updated.endTime,
                roomCode: updated.roomCode,
              },
            },
            tx,
          );

          return updated;
        } catch (err) {
          mapPgExclusionError(err);
          throw err;
        }
      },
      { institutionId, userId: actor.userId },
    );
  }

  async deactivateSlot(actor: AuthenticatedActor, slotId: string) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.timetableSlot.findFirst({
          where: { id: slotId, institutionId, isActive: true },
          include: {
            subjectOffering: {
              include: {
                subject: { select: { departmentId: true } },
                academicClass: { select: { departmentId: true } },
              },
            },
          },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Active timetable slot not found',
          );
        }
        assertDepartmentScope(actor, [
          existing.subjectOffering.subject.departmentId,
          existing.subjectOffering.academicClass?.departmentId,
        ]);

        await tx.timetableSlot.update({
          where: { id: slotId },
          data: { isActive: false },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'TIMETABLE_SLOT_DEACTIVATED',
            entityType: 'TimetableSlot',
            entityId: slotId,
          },
          tx,
        );

        return { id: slotId, isActive: false };
      },
      { institutionId, userId: actor.userId },
    );
  }

  async createException(
    actor: AuthenticatedActor,
    dto: CreateTimetableExceptionDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const exceptionDate = toUtcDateOnly(dto.exceptionDate);

    let newStartMinute: number | null = null;
    let newEndMinute: number | null = null;
    if (dto.newStartTime || dto.newEndTime) {
      if (!dto.newStartTime || !dto.newEndTime) {
        throw new DomainException(
          HttpStatus.BAD_REQUEST,
          ErrorCodes.VALIDATION_ERROR,
          'Both newStartTime and newEndTime are required when overriding time',
        );
      }
      newStartMinute = parseTimeToMinutes(dto.newStartTime, 'newStartTime');
      newEndMinute = parseTimeToMinutes(dto.newEndTime, 'newEndTime');
      if (newEndMinute <= newStartMinute) {
        throw new DomainException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCodes.BUSINESS_RULE_VIOLATION,
          'newEndTime must be strictly after newStartTime',
        );
      }
    }

    if (dto.exceptionType === 'SUBSTITUTED' && !dto.substituteStaffId) {
      throw new DomainException(
        HttpStatus.BAD_REQUEST,
        ErrorCodes.VALIDATION_ERROR,
        'substituteStaffId is required for SUBSTITUTED exceptions',
      );
    }

    return this.prisma.runInTransaction(
      async (tx) => {
        const slot = await tx.timetableSlot.findFirst({
          where: { id: dto.timetableSlotId, institutionId, isActive: true },
          include: {
            subjectOffering: {
              include: {
                subject: { select: { departmentId: true } },
                academicClass: { select: { departmentId: true } },
              },
            },
          },
        });
        if (!slot) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Active timetable slot not found',
          );
        }
        assertDepartmentScope(actor, [
          slot.subjectOffering.subject.departmentId,
          slot.subjectOffering.academicClass?.departmentId,
        ]);

        if (
          exceptionDate < slot.effectiveFrom ||
          exceptionDate > slot.effectiveTo
        ) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'exceptionDate lies outside the slot effective window',
          );
        }

        if (dto.substituteStaffId) {
          const sub = await tx.staffProfile.findFirst({
            where: {
              id: dto.substituteStaffId,
              institutionId,
              deletedAt: null,
              employmentStatus: 'ACTIVE',
            },
          });
          if (!sub) {
            throw new DomainException(
              HttpStatus.UNPROCESSABLE_ENTITY,
              ErrorCodes.BUSINESS_RULE_VIOLATION,
              'Substitute staff member must have an active staff profile',
            );
          }
        }

        const dup = await tx.timetableException.findFirst({
          where: {
            institutionId,
            timetableSlotId: slot.id,
            exceptionDate,
          },
        });
        if (dup) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.DUPLICATE_IDENTIFIER,
            'A timetable exception already exists for this slot and date',
          );
        }

        const created = await tx.timetableException.create({
          data: {
            id: generateUuidV7(),
            institutionId,
            timetableSlotId: slot.id,
            exceptionDate,
            exceptionType: dto.exceptionType,
            substituteStaffId: dto.substituteStaffId ?? null,
            newRoomCode: dto.newRoomCode ?? null,
            newStartMinute,
            newEndMinute,
            reason: dto.reason,
            approvedByUserId: actor.userId,
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'TIMETABLE_EXCEPTION_CREATED',
            entityType: 'TimetableException',
            entityId: created.id,
            newValues: {
              timetableSlotId: slot.id,
              exceptionDate: dto.exceptionDate,
              exceptionType: dto.exceptionType,
              substituteStaffId: dto.substituteStaffId ?? null,
            },
          },
          tx,
        );

        return created;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async generateSessions(
    actor: AuthenticatedActor,
    dto: GenerateSessionsDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const fromDate = toUtcDateOnly(dto.fromDate);
    const toDate = toUtcDateOnly(dto.toDate);
    if (toDate < fromDate) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'toDate must be on or after fromDate',
      );
    }
    const daySpan =
      Math.round((toDate.getTime() - fromDate.getTime()) / 86400000) + 1;
    if (daySpan > 180) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'Session generation window cannot exceed 180 days per request',
      );
    }

    return this.prisma.runInTransaction(
      async (tx) => {
        const [institution, term] = await Promise.all([
          tx.institution.findFirst({
            where: { id: institutionId },
            select: { timezone: true },
          }),
          tx.academicTerm.findFirst({
            where: { id: dto.academicTermId, institutionId },
          }),
        ]);
        if (!term) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Academic term not found',
          );
        }

        if (dto.divisionId) {
          const div = await tx.division.findFirst({
            where: { id: dto.divisionId, institutionId },
            include: { academicClass: { select: { departmentId: true } } },
          });
          if (!div) {
            throw new DomainException(
              HttpStatus.NOT_FOUND,
              ErrorCodes.RESOURCE_NOT_FOUND,
              'Division not found',
            );
          }
          assertDepartmentScope(actor, [div.academicClass.departmentId]);
        }

        const isPrincipal = actor.roles.includes('PRINCIPAL');
        const hodDeptIds = actor.headedDepartmentIds;

        const slots = await tx.timetableSlot.findMany({
          where: {
            institutionId,
            academicTermId: term.id,
            isActive: true,
            effectiveFrom: { lte: toDate },
            effectiveTo: { gte: fromDate },
            subjectOffering: {
              ...(dto.divisionId ? { divisionId: dto.divisionId } : {}),
              ...(!isPrincipal
                ? {
                    OR: [
                      { subject: { departmentId: { in: hodDeptIds } } },
                      { academicClass: { departmentId: { in: hodDeptIds } } },
                    ],
                  }
                : {}),
            },
          },
          include: {
            subjectOffering: {
              include: { subject: { select: { departmentId: true } } },
            },
          },
        });

        if (slots.length === 0) {
          return {
            createdCount: 0,
            skippedHolidayCount: 0,
            skippedCancelledCount: 0,
            skippedExistingCount: 0,
          };
        }

        const slotIds = slots.map((s) => s.id);
        const [blockingEvents, exceptions, existingSessions] = await Promise.all([
          tx.academicCalendarEvent.findMany({
            where: {
              institutionId,
              academicYearId: term.academicYearId,
              blocksRegularLectures: true,
              eventDate: { gte: fromDate, lte: toDate },
              OR: [{ academicTermId: null }, { academicTermId: term.id }],
            },
          }),
          tx.timetableException.findMany({
            where: {
              institutionId,
              timetableSlotId: { in: slotIds },
              exceptionDate: { gte: fromDate, lte: toDate },
            },
          }),
          tx.lectureSession.findMany({
            where: {
              institutionId,
              timetableSlotId: { in: slotIds },
              sessionDate: { gte: fromDate, lte: toDate },
            },
            select: { timetableSlotId: true, sessionDate: true },
          }),
        ]);

        const exceptionMap = new Map(
          exceptions.map((ex) => [
            `${ex.timetableSlotId}:${ex.exceptionDate.toISOString().slice(0, 10)}`,
            ex,
          ]),
        );
        const existingSet = new Set(
          existingSessions.map(
            (ls) =>
              `${ls.timetableSlotId}:${ls.sessionDate.toISOString().slice(0, 10)}`,
          ),
        );

        const tz = institution?.timezone || 'Asia/Kolkata';
        const toCreate: Prisma.LectureSessionCreateManyInput[] = [];
        let skippedHolidayCount = 0;
        let skippedCancelledCount = 0;
        let skippedExistingCount = 0;

        for (let d = 0; d < daySpan; d++) {
          const curDate = new Date(fromDate.getTime() + d * 86400000);
          const dateStr = curDate.toISOString().slice(0, 10);
          const dayOfWeek = getIsoDayOfWeek(curDate);

          const dayEvents = blockingEvents.filter(
            (ev) => ev.eventDate.toISOString().slice(0, 10) === dateStr,
          );

          for (const slot of slots) {
            if (
              slot.dayOfWeek !== dayOfWeek ||
              slot.effectiveFrom > curDate ||
              slot.effectiveTo < curDate
            ) {
              continue;
            }

            const key = `${slot.id}:${dateStr}`;
            if (existingSet.has(key)) {
              skippedExistingCount += 1;
              continue;
            }

            const deptId = slot.subjectOffering.subject.departmentId;
            const isHoliday = dayEvents.some(
              (ev) => ev.departmentId === null || ev.departmentId === deptId,
            );
            if (isHoliday) {
              skippedHolidayCount += 1;
              continue;
            }

            const ex = exceptionMap.get(key);
            if (ex?.exceptionType === 'CANCELLED') {
              skippedCancelledCount += 1;
              continue;
            }

            const conductedByStaffId =
              ex?.exceptionType === 'SUBSTITUTED' && ex.substituteStaffId
                ? ex.substituteStaffId
                : slot.staffProfileId;
            const startMin =
              ex?.newStartMinute !== null && ex?.newStartMinute !== undefined
                ? ex.newStartMinute
                : slot.startMinute;
            const endMin =
              ex?.newEndMinute !== null && ex?.newEndMinute !== undefined
                ? ex.newEndMinute
                : slot.endMinute;
            const roomNumber = ex?.newRoomCode ?? slot.roomCode ?? null;

            toCreate.push({
              id: generateUuidV7(),
              institutionId,
              subjectOfferingId: slot.subjectOfferingId,
              conductedByStaffId,
              timetableSlotId: slot.id,
              sessionDate: curDate,
              scheduledStartAt: zonedMinutesToUtcDate(curDate, startMin, tz),
              scheduledEndAt: zonedMinutesToUtcDate(curDate, endMin, tz),
              roomNumber,
              sessionType: slot.sessionType,
              status: 'SCHEDULED',
            });
          }
        }

        if (toCreate.length > 0) {
          await tx.lectureSession.createMany({ data: toCreate });
        }

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'TIMETABLE_SESSIONS_GENERATED',
            entityType: 'AcademicTerm',
            entityId: term.id,
            newValues: {
              fromDate: dto.fromDate,
              toDate: dto.toDate,
              createdCount: toCreate.length,
              skippedHolidayCount,
              skippedCancelledCount,
              skippedExistingCount,
            },
          },
          tx,
        );

        return {
          createdCount: toCreate.length,
          skippedHolidayCount,
          skippedCancelledCount,
          skippedExistingCount,
        };
      },
      { institutionId, userId: actor.userId },
    );
  }

  async listCalendarEvents(
    institutionId: string,
    query: ListCalendarEventsQueryDto,
  ) {
    return this.prisma.academicCalendarEvent.findMany({
      where: {
        institutionId,
        ...(query.academicYearId
          ? { academicYearId: query.academicYearId }
          : {}),
        ...(query.academicTermId
          ? { academicTermId: query.academicTermId }
          : {}),
        ...(query.departmentId ? { departmentId: query.departmentId } : {}),
        ...(query.eventType ? { eventType: query.eventType } : {}),
        ...(query.fromDate || query.toDate
          ? {
              eventDate: {
                ...(query.fromDate
                  ? { gte: toUtcDateOnly(query.fromDate) }
                  : {}),
                ...(query.toDate ? { lte: toUtcDateOnly(query.toDate) } : {}),
              },
            }
          : {}),
      },
      orderBy: { eventDate: 'asc' },
    });
  }

  async createCalendarEvent(
    actor: AuthenticatedActor,
    dto: CreateCalendarEventDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    if (!actor.roles.includes('PRINCIPAL')) {
      if (!dto.departmentId) {
        throw new DomainException(
          HttpStatus.FORBIDDEN,
          ErrorCodes.FORBIDDEN_SCOPE,
          'Only Principal can create institution-wide calendar events',
        );
      }
      assertDepartmentScope(actor, [dto.departmentId]);
    }

    const eventDate = toUtcDateOnly(dto.eventDate);

    return this.prisma.runInTransaction(
      async (tx) => {
        const year = await tx.academicYear.findFirst({
          where: { id: dto.academicYearId, institutionId },
        });
        if (!year) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Academic year not found',
          );
        }

        if (dto.academicTermId) {
          const term = await tx.academicTerm.findFirst({
            where: {
              id: dto.academicTermId,
              institutionId,
              academicYearId: year.id,
            },
          });
          if (!term) {
            throw new DomainException(
              HttpStatus.UNPROCESSABLE_ENTITY,
              ErrorCodes.BUSINESS_RULE_VIOLATION,
              'Academic term does not exist inside the specified academic year',
            );
          }
        }

        if (dto.departmentId) {
          const dept = await tx.department.findFirst({
            where: { id: dto.departmentId, institutionId, deletedAt: null },
          });
          if (!dept) {
            throw new DomainException(
              HttpStatus.NOT_FOUND,
              ErrorCodes.RESOURCE_NOT_FOUND,
              'Department not found',
            );
          }
        }

        const dup = await tx.academicCalendarEvent.findFirst({
          where: {
            institutionId,
            academicYearId: year.id,
            departmentId: dto.departmentId ?? null,
            eventDate,
            title: { equals: dto.title, mode: 'insensitive' },
          },
        });
        if (dup) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.DUPLICATE_IDENTIFIER,
            `Calendar event "${dto.title}" already exists on ${dto.eventDate}`,
          );
        }

        const created = await tx.academicCalendarEvent.create({
          data: {
            id: generateUuidV7(),
            institutionId,
            academicYearId: year.id,
            academicTermId: dto.academicTermId ?? null,
            departmentId: dto.departmentId ?? null,
            title: dto.title,
            description: dto.description?.trim() ?? null,
            eventDate,
            eventType: dto.eventType,
            blocksRegularLectures: dto.blocksRegularLectures,
            createdByUserId: actor.userId,
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'CALENDAR_EVENT_CREATED',
            entityType: 'AcademicCalendarEvent',
            entityId: created.id,
            newValues: {
              title: created.title,
              eventDate: dto.eventDate,
              eventType: created.eventType,
              blocksRegularLectures: created.blocksRegularLectures,
            },
          },
          tx,
        );

        return created;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async deleteCalendarEvent(actor: AuthenticatedActor, eventId: string) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.academicCalendarEvent.findFirst({
          where: { id: eventId, institutionId },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Calendar event not found',
          );
        }
        if (!actor.roles.includes('PRINCIPAL')) {
          assertDepartmentScope(actor, [existing.departmentId]);
        }

        await tx.academicCalendarEvent.delete({ where: { id: eventId } });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'CALENDAR_EVENT_DELETED',
            entityType: 'AcademicCalendarEvent',
            entityId: eventId,
            oldValues: {
              title: existing.title,
              eventDate: existing.eventDate.toISOString().slice(0, 10),
            },
          },
          tx,
        );

        return { deleted: true };
      },
      { institutionId, userId: actor.userId },
    );
  }
}

@ApiTags('Timetable & Academic Calendar')
@ApiBearerAuth()
@Controller()
export class TimetableController {
  constructor(
    @Inject(TimetableService) private readonly service: TimetableService,
  ) {}

  @Get('timetable')
  @RequirePermissions(PERMISSIONS.TIMETABLE_READ)
  @ApiOperation({ summary: 'View division, teacher, or room timetable' })
  listTimetable(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListTimetableQueryDto,
  ) {
    return this.service.listTimetable(actor, query);
  }

  @Get('timetable/my-schedule')
  @RequirePermissions(PERMISSIONS.TIMETABLE_READ)
  @ApiOperation({
    summary:
      'Resolve personal weekly timetable with calendar holidays and slot exceptions',
  })
  getMySchedule(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: MyScheduleQueryDto,
  ) {
    return this.service.getMySchedule(actor, query);
  }

  @Post('timetable/slots')
  @RequirePermissions(PERMISSIONS.TIMETABLE_MANAGE)
  @ApiOperation({
    summary:
      'Create weekly timetable slot (enforces teacher, room, and division conflict protection)',
  })
  createSlot(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateTimetableSlotDto,
  ) {
    return this.service.createSlot(actor, dto);
  }

  @Patch('timetable/slots/:id')
  @RequirePermissions(PERMISSIONS.TIMETABLE_MANAGE)
  @ApiOperation({ summary: 'Modify timetable slot with overlap checks' })
  updateSlot(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateTimetableSlotDto,
  ) {
    return this.service.updateSlot(actor, id, dto);
  }

  @Delete('timetable/slots/:id')
  @RequirePermissions(PERMISSIONS.TIMETABLE_MANAGE)
  @ApiOperation({ summary: 'Deactivate timetable slot' })
  deactivateSlot(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.deactivateSlot(actor, id);
  }

  @Post('timetable/exceptions')
  @RequirePermissions(PERMISSIONS.TIMETABLE_MANAGE)
  @ApiOperation({ summary: 'Record cancel/substitute/reschedule date override' })
  createException(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateTimetableExceptionDto,
  ) {
    return this.service.createException(actor, dto);
  }

  @Post('timetable/generate-sessions')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.TIMETABLE_MANAGE)
  @ApiOperation({
    summary:
      'Materialize LectureSession rows idempotently across a date range while honoring holidays & overrides',
  })
  generateSessions(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: GenerateSessionsDto,
  ) {
    return this.service.generateSessions(actor, dto);
  }

  @Get('calendar-events')
  @RequirePermissions(PERMISSIONS.TIMETABLE_READ)
  @ApiOperation({ summary: 'List academic holidays, exam days, and overrides' })
  listCalendarEvents(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListCalendarEventsQueryDto,
  ) {
    return this.service.listCalendarEvents(actor.activeInstitutionId!, query);
  }

  @Post('calendar-events')
  @RequirePermissions(PERMISSIONS.CALENDAR_MANAGE)
  @ApiOperation({ summary: 'Create academic calendar event / holiday' })
  createCalendarEvent(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateCalendarEventDto,
  ) {
    return this.service.createCalendarEvent(actor, dto);
  }

  @Delete('calendar-events/:id')
  @RequirePermissions(PERMISSIONS.CALENDAR_MANAGE)
  @ApiOperation({ summary: 'Delete academic calendar event' })
  deleteCalendarEvent(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.deleteCalendarEvent(actor, id);
  }
}

@Module({
  imports: [AuditLogsModule, SubjectsModule],
  controllers: [TimetableController],
  providers: [TimetableService],
  exports: [TimetableService],
})
export class TimetableModule {}
