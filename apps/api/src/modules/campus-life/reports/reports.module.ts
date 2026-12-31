import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Injectable,
  Module,
  Param,
  ParseUUIDPipe,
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
import { ErrorCodes, PERMISSIONS, QUEUES } from '@scaams/constants';
import type { AuthenticatedActor } from '@scaams/shared-types';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import type { Prisma } from '../../../../../../prisma/generated/client';
import { CurrentUser, RequirePermissions } from '../../../common/decorators';
import {
  PaginationQueryDto,
  buildPaginationMeta,
} from '../../../common/dto/pagination-query.dto';
import { DomainException } from '../../../common/exceptions/domain.exception';
import { sha256Hex } from '../../../common/utils/crypto.util';
import { assertDepartmentScope } from '../../../common/utils/scope.util';
import { generateUuidV7 } from '../../../common/utils/uuid.util';
import { PrismaService } from '../../../infrastructure/database/prisma.module';
import { OutboxModule, OutboxWriterService } from '../../../infrastructure/outbox/outbox.module';
import { StorageService } from '../../../infrastructure/storage/storage.module';
import { SubjectsModule, SubjectsService } from '../../academic/subjects/subjects.module';
import {
  AuditLogsModule,
  AuditLogsService,
} from '../../governance/audit-logs/audit-logs.module';
import { ParentsModule, ParentsService } from '../../people/parents/parents.module';

export class DailyAttendanceReportQueryDto extends PaginationQueryDto {
  @ApiProperty({ example: '2026-10-15' })
  @IsDateString()
  date!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  divisionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  subjectOfferingId?: string;
}

export class MonthlyAttendanceReportQueryDto extends PaginationQueryDto {
  @ApiProperty({ example: 2026 })
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year!: number;

  @ApiProperty({ example: 10 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  month!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  divisionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  subjectOfferingId?: string;
}

export class SemesterAttendanceReportQueryDto extends PaginationQueryDto {
  @ApiProperty()
  @IsUUID()
  academicTermId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  divisionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  subjectOfferingId?: string;
}

export class DefaultersReportQueryDto extends SemesterAttendanceReportQueryDto {
  @ApiPropertyOptional({ default: 75 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  thresholdPct?: number;
}

export class AssignmentsReportQueryDto extends PaginationQueryDto {
  @ApiProperty()
  @IsUUID()
  academicTermId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  subjectOfferingId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  divisionId?: string;
}

export class ExaminationsReportQueryDto extends PaginationQueryDto {
  @ApiProperty()
  @IsUUID()
  examCycleId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  subjectOfferingId?: string;
}

export class StudentDossierQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  academicTermId?: string;
}

export type ExportReportType =
  | 'ATTENDANCE_DEFAULTERS'
  | 'ATTENDANCE_SEMESTER'
  | 'EXAMINATIONS'
  | 'ASSIGNMENTS';

export class CreateReportExportDto {
  @ApiProperty({
    enum: [
      'ATTENDANCE_DEFAULTERS',
      'ATTENDANCE_SEMESTER',
      'EXAMINATIONS',
      'ASSIGNMENTS',
    ],
  })
  @IsEnum([
    'ATTENDANCE_DEFAULTERS',
    'ATTENDANCE_SEMESTER',
    'EXAMINATIONS',
    'ASSIGNMENTS',
  ])
  reportType!: ExportReportType;

  @ApiProperty({ enum: ['CSV', 'PDF'] })
  @IsEnum(['CSV', 'PDF'])
  format!: 'CSV' | 'PDF';

  @ApiProperty()
  @IsObject()
  filters!: Record<string, unknown>;
}

function buildMinimalPdfBuffer(title: string, lines: string[]): Buffer {
  const safe = (input: string) =>
    input
      .replace(/[^\x20-\x7E]/g, ' ')
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)')
      .slice(0, 100);

  const displayLines = [title, ...lines.slice(0, 40)];
  let stream = 'BT\n/F1 10 Tf\n40 760 Td\n14 TL\n';
  for (let i = 0; i < displayLines.length; i++) {
    stream += i === 0 ? `(${safe(displayLines[i]!)}) Tj\n` : `T* (${safe(displayLines[i]!)}) Tj\n`;
  }
  stream += 'ET';

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let body = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body, 'utf8'));
    body += obj;
  }
  const xrefStart = Buffer.byteLength(body, 'utf8');
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    xref += `${String(off).padStart(10, '0')} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(body + xref + trailer, 'utf8');
}

function escapeCsvCell(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

@Injectable()
export class ReportsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
    @Inject(OutboxWriterService) private readonly outbox: OutboxWriterService,
    @Inject(SubjectsService) private readonly subjectsService: SubjectsService,
    @Inject(ParentsService) private readonly parentsService: ParentsService,
    @Inject(StorageService) private readonly storage: StorageService,
  ) {}

  private async resolveScopedOfferingFilter(
    actor: AuthenticatedActor,
    filters: {
      academicTermId?: string;
      departmentId?: string;
      divisionId?: string;
      subjectOfferingId?: string;
    },
  ): Promise<Prisma.SubjectOfferingWhereInput> {
    if (filters.departmentId && !actor.roles.includes('PRINCIPAL')) {
      assertDepartmentScope(
        actor,
        [filters.departmentId],
        'Requested department is outside your scope',
      );
    }

    const baseVisibility = await this.subjectsService.buildOfferingVisibilityWhere(
      actor,
    );

    return {
      AND: [
        baseVisibility,
        {
          institutionId: actor.activeInstitutionId!,
          ...(filters.academicTermId
            ? { academicTermId: filters.academicTermId }
            : {}),
          ...(filters.subjectOfferingId
            ? { id: filters.subjectOfferingId }
            : {}),
          ...(filters.divisionId ? { divisionId: filters.divisionId } : {}),
          ...(filters.departmentId
            ? {
                OR: [
                  { subject: { departmentId: filters.departmentId } },
                  { academicClass: { departmentId: filters.departmentId } },
                ],
              }
            : {}),
        },
      ],
    };
  }

  async dailyAttendance(
    actor: AuthenticatedActor,
    query: DailyAttendanceReportQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const offeringWhere = await this.resolveScopedOfferingFilter(actor, query);
    const dayDate = new Date(query.date.slice(0, 10));

    const where: Prisma.LectureSessionWhereInput = {
      institutionId,
      sessionDate: dayDate,
      subjectOffering: offeringWhere,
    };

    const [sessions, total] = await Promise.all([
      this.prisma.lectureSession.findMany({
        where,
        include: {
          subjectOffering: {
            select: {
              id: true,
              subject: { select: { code: true, name: true } },
              division: { select: { name: true } },
            },
          },
          attendanceRecords: { select: { status: true } },
        },
        orderBy: { scheduledStartAt: 'asc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.lectureSession.count({ where }),
    ]);

    const items = sessions.map((s) => {
      const present = s.attendanceRecords.filter((r) => r.status === 'PRESENT').length;
      const late = s.attendanceRecords.filter((r) => r.status === 'LATE').length;
      const excused = s.attendanceRecords.filter((r) => r.status === 'EXCUSED').length;
      const absent = s.attendanceRecords.filter((r) => r.status === 'ABSENT').length;
      const marked = s.attendanceRecords.length;
      const attended = present + late + excused;
      return {
        lectureSessionId: s.id,
        sessionDate: s.sessionDate,
        status: s.status,
        subjectCode: s.subjectOffering.subject.code,
        subjectName: s.subjectOffering.subject.name,
        divisionName: s.subjectOffering.division?.name ?? null,
        present,
        late,
        excused,
        absent,
        totalMarked: marked,
        attendancePct:
          marked > 0 ? Number(((attended / marked) * 100).toFixed(2)) : 0,
      };
    });

    return { items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async monthlyAttendance(
    actor: AuthenticatedActor,
    query: MonthlyAttendanceReportQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const offeringWhere = await this.resolveScopedOfferingFilter(actor, query);
    const start = new Date(Date.UTC(query.year, query.month - 1, 1));
    const end = new Date(Date.UTC(query.year, query.month, 1));

    const [offerings, total] = await Promise.all([
      this.prisma.subjectOffering.findMany({
        where: offeringWhere,
        include: {
          subject: { select: { code: true, name: true } },
          division: { select: { name: true } },
          lectureSessions: {
            where: {
              institutionId,
              sessionDate: { gte: start, lt: end },
              status: 'LOCKED',
            },
            include: { attendanceRecords: { select: { status: true } } },
          },
        },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.subjectOffering.count({ where: offeringWhere }),
    ]);

    const items = offerings.map((off) => {
      let attended = 0;
      let totalRecords = 0;
      for (const ls of off.lectureSessions) {
        totalRecords += ls.attendanceRecords.length;
        attended += ls.attendanceRecords.filter(
          (r) =>
            r.status === 'PRESENT' || r.status === 'LATE' || r.status === 'EXCUSED',
        ).length;
      }
      return {
        subjectOfferingId: off.id,
        subjectCode: off.subject.code,
        subjectName: off.subject.name,
        divisionName: off.division?.name ?? null,
        lockedSessionsCount: off.lectureSessions.length,
        avgAttendancePct:
          totalRecords > 0
            ? Number(((attended / totalRecords) * 100).toFixed(2))
            : 0,
      };
    });

    return { items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  private async computeSemesterAttendanceRows(
    actor: AuthenticatedActor,
    filters: {
      academicTermId: string;
      departmentId?: string;
      divisionId?: string;
      subjectOfferingId?: string;
    },
  ) {
    const institutionId = actor.activeInstitutionId!;
    const offeringWhere = await this.resolveScopedOfferingFilter(actor, filters);
    const offerings = await this.prisma.subjectOffering.findMany({
      where: offeringWhere,
      select: {
        id: true,
        divisionId: true,
        divisionBatchId: true,
        offeringScope: true,
      },
    });
    const offeringIds = offerings.map((o) => o.id);
    if (offeringIds.length === 0) {
      return [];
    }

    const lockedSessions = await this.prisma.lectureSession.findMany({
      where: {
        institutionId,
        subjectOfferingId: { in: offeringIds },
        status: 'LOCKED',
      },
      select: { id: true, subjectOfferingId: true },
    });

    const enrollments = await this.prisma.studentEnrollment.findMany({
      where: {
        institutionId,
        academicTermId: filters.academicTermId,
        enrollmentStatus: 'ACTIVE',
        ...(filters.divisionId ? { divisionId: filters.divisionId } : {}),
        ...(filters.departmentId
          ? { studentProfile: { homeDepartmentId: filters.departmentId } }
          : {}),
      },
      include: {
        studentProfile: {
          select: {
            id: true,
            admissionNumber: true,
            membership: {
              select: {
                user: { select: { firstName: true, lastName: true, email: true } },
              },
            },
          },
        },
        division: { select: { name: true } },
      },
    });

    const records = await this.prisma.attendanceRecord.findMany({
      where: {
        institutionId,
        lectureSessionId: { in: lockedSessions.map((s) => s.id) },
      },
      select: { studentProfileId: true, lectureSessionId: true, status: true },
    });

    const recByStudent = new Map<string, Array<{ sessionId: string; status: string }>>();
    for (const r of records) {
      const list = recByStudent.get(r.studentProfileId) ?? [];
      list.push({ sessionId: r.lectureSessionId, status: r.status });
      recByStudent.set(r.studentProfileId, list);
    }

    const sessionsByOff = new Map<string, string[]>();
    for (const ls of lockedSessions) {
      const list = sessionsByOff.get(ls.subjectOfferingId) ?? [];
      list.push(ls.id);
      sessionsByOff.set(ls.subjectOfferingId, list);
    }

    return enrollments.map((enr) => {
      const relevantSessionIds = new Set<string>();
      for (const off of offerings) {
        const matchesCohort =
          (off.offeringScope === 'DIVISION' && off.divisionId === enr.divisionId) ||
          (off.offeringScope === 'DIVISION_BATCH' &&
            off.divisionBatchId === enr.divisionBatchId);
        if (matchesCohort) {
          for (const sid of sessionsByOff.get(off.id) ?? []) {
            relevantSessionIds.add(sid);
          }
        }
      }

      const stuRecords = recByStudent.get(enr.studentProfileId) ?? [];
      let attended = 0;
      let conducted = 0;
      for (const r of stuRecords) {
        if (relevantSessionIds.has(r.sessionId)) {
          conducted += 1;
          if (r.status === 'PRESENT' || r.status === 'LATE' || r.status === 'EXCUSED') {
            attended += 1;
          }
        }
      }
      // If locked sessions exist without a record row yet, count them in conducted
      conducted = Math.max(conducted, relevantSessionIds.size);
      const percentage =
        conducted > 0 ? Number(((attended / conducted) * 100).toFixed(2)) : 100;

      return {
        studentProfileId: enr.studentProfileId,
        admissionNumber: enr.studentProfile.admissionNumber,
        rollNumber: enr.rollNumber,
        divisionName: enr.division.name,
        studentName: `${enr.studentProfile.membership.user.firstName} ${enr.studentProfile.membership.user.lastName}`,
        attended,
        conducted,
        percentage,
      };
    });
  }

  async semesterAttendance(
    actor: AuthenticatedActor,
    query: SemesterAttendanceReportQueryDto,
  ) {
    const rows = await this.computeSemesterAttendanceRows(actor, query);
    const total = rows.length;
    const start = (query.page - 1) * query.limit;
    return {
      items: rows.slice(start, start + query.limit),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async subjectWiseAttendance(
    actor: AuthenticatedActor,
    query: SemesterAttendanceReportQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const offeringWhere = await this.resolveScopedOfferingFilter(actor, query);
    const [offerings, total] = await Promise.all([
      this.prisma.subjectOffering.findMany({
        where: offeringWhere,
        include: {
          subject: { select: { code: true, name: true } },
          division: { select: { name: true } },
          lectureSessions: {
            where: { institutionId, status: 'LOCKED' },
            include: { attendanceRecords: { select: { status: true } } },
          },
        },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.subjectOffering.count({ where: offeringWhere }),
    ]);

    const items = offerings.map((o) => {
      let attended = 0;
      let totalRecs = 0;
      for (const ls of o.lectureSessions) {
        totalRecs += ls.attendanceRecords.length;
        attended += ls.attendanceRecords.filter(
          (r) =>
            r.status === 'PRESENT' || r.status === 'LATE' || r.status === 'EXCUSED',
        ).length;
      }
      return {
        subjectOfferingId: o.id,
        subjectCode: o.subject.code,
        subjectName: o.subject.name,
        divisionName: o.division?.name ?? null,
        lockedSessionsCount: o.lectureSessions.length,
        avgAttendancePct:
          totalRecs > 0
            ? Number(((attended / totalRecs) * 100).toFixed(2))
            : 100,
      };
    });

    return { items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async defaulters(
    actor: AuthenticatedActor,
    query: DefaultersReportQueryDto,
  ) {
    const threshold = query.thresholdPct ?? 75;
    const rows = await this.computeSemesterAttendanceRows(actor, query);
    const defaulters = rows.filter(
      (r) => r.conducted > 0 && r.percentage < threshold,
    );
    const total = defaulters.length;
    const start = (query.page - 1) * query.limit;
    return {
      thresholdPct: threshold,
      items: defaulters.slice(start, start + query.limit),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async assignmentsReport(
    actor: AuthenticatedActor,
    query: AssignmentsReportQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const offeringWhere = await this.resolveScopedOfferingFilter(actor, query);
    const where: Prisma.AssignmentWhereInput = {
      institutionId,
      deletedAt: null,
      subjectOffering: offeringWhere,
    };

    const [assignments, total] = await Promise.all([
      this.prisma.assignment.findMany({
        where,
        include: {
          subjectOffering: {
            select: {
              id: true,
              subject: { select: { code: true, name: true } },
            },
          },
          submissions: {
            select: { status: true, isLate: true, marksObtained: true },
          },
        },
        orderBy: { dueAt: 'desc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.assignment.count({ where }),
    ]);

    const items = assignments.map((a) => {
      const submittedCount = a.submissions.length;
      const lateCount = a.submissions.filter((s) => s.isLate).length;
      const graded = a.submissions.filter((s) => s.marksObtained !== null);
      const avgMarks =
        graded.length > 0
          ? Number(
              (
                graded.reduce((acc, s) => acc + Number(s.marksObtained ?? 0), 0) /
                graded.length
              ).toFixed(2),
            )
          : null;

      return {
        assignmentId: a.id,
        title: a.title,
        subjectCode: a.subjectOffering.subject.code,
        subjectName: a.subjectOffering.subject.name,
        status: a.status,
        maxMarks: Number(a.maxMarks),
        submittedCount,
        lateCount,
        gradedCount: graded.length,
        avgMarks,
      };
    });

    return { items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async examinationsReport(
    actor: AuthenticatedActor,
    query: ExaminationsReportQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const offeringWhere = await this.resolveScopedOfferingFilter(actor, query);
    const where: Prisma.ResultBatchWhereInput = {
      institutionId,
      examCycleId: query.examCycleId,
      subjectOffering: offeringWhere,
    };

    const [batches, total] = await Promise.all([
      this.prisma.resultBatch.findMany({
        where,
        include: {
          subjectOffering: {
            select: {
              id: true,
              subject: { select: { code: true, name: true } },
            },
          },
          studentResults: {
            select: { resultStatus: true, isWithheld: true, percentage: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.resultBatch.count({ where }),
    ]);

    const items = batches.map((b) => {
      const totalStudents = b.studentResults.length;
      const passedCount = b.studentResults.filter(
        (r) => !r.isWithheld && r.resultStatus === 'PASS',
      ).length;
      const failedCount = b.studentResults.filter(
        (r) => !r.isWithheld && r.resultStatus === 'FAIL',
      ).length;
      const absentCount = b.studentResults.filter(
        (r) => !r.isWithheld && r.resultStatus === 'ABSENT',
      ).length;
      const withheldCount = b.studentResults.filter((r) => r.isWithheld).length;
      const passRatePct =
        totalStudents > 0
          ? Number(((passedCount / totalStudents) * 100).toFixed(2))
          : 0;

      return {
        resultBatchId: b.id,
        subjectCode: b.subjectOffering.subject.code,
        subjectName: b.subjectOffering.subject.name,
        status: b.status,
        version: b.version,
        totalStudents,
        passedCount,
        failedCount,
        absentCount,
        withheldCount,
        passRatePct,
      };
    });

    return { items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async studentDossier(
    actor: AuthenticatedActor,
    studentId: string,
    query: StudentDossierQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const student = await this.prisma.studentProfile.findFirst({
      where: { id: studentId, institutionId, deletedAt: null },
      include: {
        membership: {
          select: { user: { select: { firstName: true, lastName: true, email: true } } },
        },
        homeDepartment: { select: { id: true, code: true, name: true } },
      },
    });
    if (!student) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Student profile not found',
      );
    }

    let allowAttendance = true;
    let allowAssignments = true;
    let allowResults = true;
    let maskWithheld = false;

    const isStaff = actor.roles.some((r) =>
      ['HOD', 'PRINCIPAL', 'TEACHER'].includes(r),
    );
    if (!isStaff) {
      if (actor.roles.includes('STUDENT')) {
        if (actor.studentProfileId !== studentId) {
          throw new DomainException(
            HttpStatus.FORBIDDEN,
            ErrorCodes.FORBIDDEN_SCOPE,
            'Students can only inspect their own dossier',
          );
        }
        maskWithheld = true;
      } else if (actor.roles.includes('PARENT')) {
        const link = await this.parentsService.assertParentChildAccess(
          institutionId,
          actor.membershipId!,
          studentId,
        );
        allowAttendance = link.canViewAttendance;
        allowAssignments = link.canViewAssignments;
        allowResults = link.canViewResults;
        maskWithheld = true;
      }
    } else if (actor.roles.includes('HOD') && !actor.roles.includes('PRINCIPAL')) {
      assertDepartmentScope(actor, [student.homeDepartmentId]);
    }

    const [attendanceCount, attendedCount, submissions, publishedResults, termSummaries] =
      await Promise.all([
        allowAttendance
          ? this.prisma.attendanceRecord.count({
              where: {
                institutionId,
                studentProfileId: studentId,
                lectureSession: {
                  status: 'LOCKED',
                  ...(query.academicTermId
                    ? { subjectOffering: { academicTermId: query.academicTermId } }
                    : {}),
                },
              },
            })
          : 0,
        allowAttendance
          ? this.prisma.attendanceRecord.count({
              where: {
                institutionId,
                studentProfileId: studentId,
                status: { in: ['PRESENT', 'LATE', 'EXCUSED'] },
                lectureSession: {
                  status: 'LOCKED',
                  ...(query.academicTermId
                    ? { subjectOffering: { academicTermId: query.academicTermId } }
                    : {}),
                },
              },
            })
          : 0,
        allowAssignments
          ? this.prisma.assignmentSubmission.findMany({
              where: { institutionId, studentProfileId: studentId },
              select: {
                id: true,
                status: true,
                isLate: true,
                marksObtained: true,
                assignment: { select: { title: true, maxMarks: true } },
              },
            })
          : [],
        allowResults
          ? this.prisma.studentResult.findMany({
              where: {
                institutionId,
                studentProfileId: studentId,
                resultBatch: {
                  status: { in: ['PUBLISHED', 'LOCKED'] },
                  ...(query.academicTermId
                    ? { academicTermId: query.academicTermId }
                    : {}),
                },
              },
              include: {
                resultBatch: {
                  select: {
                    examCycle: { select: { name: true } },
                    subjectOffering: {
                      select: { subject: { select: { code: true, name: true } } },
                    },
                  },
                },
              },
            })
          : [],
        allowResults
          ? this.prisma.studentTermSummary.findMany({
              where: {
                institutionId,
                studentProfileId: studentId,
                isPublished: true,
                ...(query.academicTermId
                  ? { academicTermId: query.academicTermId }
                  : {}),
              },
            })
          : [],
      ]);

    return {
      student: {
        id: student.id,
        admissionNumber: student.admissionNumber,
        name: `${student.membership.user.firstName} ${student.membership.user.lastName}`,
        department: student.homeDepartment,
      },
      attendance: allowAttendance
        ? {
            attended: attendedCount,
            conducted: attendanceCount,
            percentage:
              attendanceCount > 0
                ? Number(((attendedCount / attendanceCount) * 100).toFixed(2))
                : 100,
          }
        : null,
      assignments: allowAssignments ? submissions : null,
      results: allowResults
        ? publishedResults.map((r) =>
            maskWithheld && r.isWithheld
              ? {
                  id: r.id,
                  isWithheld: true,
                  resultStatus: 'WITHHELD',
                  totalMarksObtained: null,
                  grade: null,
                  subject: r.resultBatch.subjectOffering.subject,
                }
              : {
                  id: r.id,
                  isWithheld: r.isWithheld,
                  resultStatus: r.resultStatus,
                  totalMarksObtained:
                    r.totalMarksObtained !== null
                      ? Number(r.totalMarksObtained)
                      : null,
                  grade: r.grade,
                  subject: r.resultBatch.subjectOffering.subject,
                },
          )
        : null,
      termSummaries: allowResults
        ? termSummaries.map((t) => ({
            ...t,
            sgpa: t.sgpa !== null ? Number(t.sgpa) : null,
            cgpa: t.cgpa !== null ? Number(t.cgpa) : null,
          }))
        : null,
    };
  }

  async enqueueExport(
    actor: AuthenticatedActor,
    dto: CreateReportExportDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const deptFilter =
      typeof dto.filters.departmentId === 'string'
        ? dto.filters.departmentId
        : undefined;
    if (deptFilter && !actor.roles.includes('PRINCIPAL')) {
      assertDepartmentScope(actor, [deptFilter]);
    }

    const asyncJobId = generateUuidV7();
    const jobType =
      dto.format === 'PDF' ? 'REPORT_EXPORT_PDF' : 'REPORT_EXPORT_CSV';

    await this.prisma.$transaction(async (tx) => {
      await tx.asyncJobRecord.create({
        data: {
          id: asyncJobId,
          institutionId,
          requestedByUserId: actor.userId,
          jobType,
          status: 'QUEUED',
        },
      });

      await this.outbox.enqueue(tx, {
        institutionId,
        aggregateType: 'AsyncJobRecord',
        aggregateId: asyncJobId,
        eventType: 'reports.generate_export',
        queueName: QUEUES.REPORTS_EXPORT,
        idempotencyKey: `report-export:${asyncJobId}`,
        payload: {
          asyncJobId,
          institutionId,
          requestedByUserId: actor.userId,
          actorRoles: actor.roles,
          headedDepartmentIds: actor.headedDepartmentIds,
          staffProfileId: actor.staffProfileId,
          reportType: dto.reportType,
          format: dto.format,
          filters: dto.filters,
        },
      });

      await this.auditLogs.record(
        {
          institutionId,
          actorUserId: actor.userId,
          actorRole: actor.roles[0] ?? null,
          action: 'REPORT_EXPORT_QUEUED',
          entityType: 'AsyncJobRecord',
          entityId: asyncJobId,
          newValues: { reportType: dto.reportType, format: dto.format },
        },
        tx,
      );
    });

    return { asyncJobId, status: 'QUEUED' };
  }

  async getExportJob(actor: AuthenticatedActor, jobId: string) {
    const institutionId = actor.activeInstitutionId!;
    const job = await this.prisma.asyncJobRecord.findFirst({
      where: { id: jobId, institutionId },
    });
    if (!job) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Export job not found',
      );
    }
    if (
      job.requestedByUserId !== actor.userId &&
      !actor.roles.includes('PRINCIPAL')
    ) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Only the export requester or Principal can inspect this job',
      );
    }
    return job;
  }

  async executeExportJob(payload: {
    asyncJobId: string;
    institutionId: string;
    requestedByUserId: string;
    actorRoles: any[];
    headedDepartmentIds: string[];
    staffProfileId: string | null;
    reportType: ExportReportType;
    format: 'CSV' | 'PDF';
    filters: Record<string, unknown>;
  }) {
    const { asyncJobId, institutionId, requestedByUserId, reportType, format, filters } =
      payload;
    await this.prisma.asyncJobRecord.update({
      where: { id: asyncJobId },
      data: { status: 'PROCESSING', startedAt: new Date() },
    });

    const syntheticActor: AuthenticatedActor = {
      userId: requestedByUserId,
      email: null,
      sessionId: asyncJobId,
      tokenFamilyId: asyncJobId,
      platform: 'WEB',
      activeInstitutionId: institutionId,
      membershipId: null,
      roles: payload.actorRoles,
      platformRoles: [],
      permissions: [],
      headedDepartmentIds: payload.headedDepartmentIds ?? [],
      staffProfileId: payload.staffProfileId ?? null,
      studentProfileId: null,
      mfaVerified: true,
      tokenVersion: 1,
    };

    try {
      let headers: string[] = [];
      let rows: Array<Array<string | number | null>> = [];

      if (reportType === 'ATTENDANCE_DEFAULTERS') {
        const res = await this.defaulters(syntheticActor, {
          academicTermId: String(filters.academicTermId),
          thresholdPct:
            filters.thresholdPct !== undefined
              ? Number(filters.thresholdPct)
              : 75,
          departmentId: filters.departmentId ? String(filters.departmentId) : undefined,
          page: 1,
          limit: 500,
          sortOrder: 'asc',
          sortBy: 'createdAt',
        } as DefaultersReportQueryDto);
        headers = ['AdmissionNo', 'StudentName', 'Division', 'Attended', 'Conducted', 'Percentage'];
        rows = res.items.map((r) => [
          r.admissionNumber,
          r.studentName,
          r.divisionName,
          r.attended,
          r.conducted,
          r.percentage,
        ]);
      } else if (reportType === 'ATTENDANCE_SEMESTER') {
        const res = await this.semesterAttendance(syntheticActor, {
          academicTermId: String(filters.academicTermId),
          page: 1,
          limit: 500,
          sortOrder: 'asc',
          sortBy: 'createdAt',
        } as SemesterAttendanceReportQueryDto);
        headers = ['AdmissionNo', 'StudentName', 'Division', 'Attended', 'Conducted', 'Percentage'];
        rows = res.items.map((r) => [
          r.admissionNumber,
          r.studentName,
          r.divisionName,
          r.attended,
          r.conducted,
          r.percentage,
        ]);
      } else if (reportType === 'EXAMINATIONS') {
        const res = await this.examinationsReport(syntheticActor, {
          examCycleId: String(filters.examCycleId),
          page: 1,
          limit: 200,
          sortOrder: 'asc',
          sortBy: 'createdAt',
        } as ExaminationsReportQueryDto);
        headers = ['SubjectCode', 'SubjectName', 'Status', 'Total', 'Passed', 'Failed', 'PassRatePct'];
        rows = res.items.map((r) => [
          r.subjectCode,
          r.subjectName,
          r.status,
          r.totalStudents,
          r.passedCount,
          r.failedCount,
          r.passRatePct,
        ]);
      } else {
        const res = await this.assignmentsReport(syntheticActor, {
          academicTermId: String(filters.academicTermId),
          page: 1,
          limit: 200,
          sortOrder: 'asc',
          sortBy: 'createdAt',
        } as AssignmentsReportQueryDto);
        headers = ['Title', 'SubjectCode', 'Status', 'MaxMarks', 'Submitted', 'Late', 'AvgMarks'];
        rows = res.items.map((r) => [
          r.title,
          r.subjectCode,
          r.status,
          r.maxMarks,
          r.submittedCount,
          r.lateCount,
          r.avgMarks,
        ]);
      }

      const ext = format === 'PDF' ? 'pdf' : 'csv';
      const mime = format === 'PDF' ? 'application/pdf' : 'text/csv';
      const filename = `${reportType.toLowerCase()}-${asyncJobId.slice(0, 8)}.${ext}`;
      const buffer =
        format === 'PDF'
          ? buildMinimalPdfBuffer(`SCAAMS 2.0 Report: ${reportType}`, [
              headers.join(' | '),
              ...rows.map((r) => r.map((c) => c ?? '').join(' | ')),
            ])
          : Buffer.from(
              [
                headers.map(escapeCsvCell).join(','),
                ...rows.map((r) => r.map(escapeCsvCell).join(',')),
              ].join('\n'),
              'utf8',
            );

      const fileAssetId = generateUuidV7();
      const storageKey = `institutions/${institutionId}/reports/${fileAssetId}/${filename}`;
      await this.storage.putObjectBuffer(storageKey, buffer, mime);

      await this.prisma.$transaction(async (tx) => {
        await tx.fileAsset.create({
          data: {
            id: fileAssetId,
            institutionId,
            uploadedByUserId: requestedByUserId,
            fileCategory: 'REPORT_EXPORT',
            uploadStatus: 'UPLOADED',
            scanStatus: 'CLEAN',
            storageBucket: this.storage.bucket,
            storageKey,
            originalFilename: filename,
            declaredMimeType: mime,
            detectedMimeType: mime,
            sizeBytes: BigInt(buffer.byteLength),
            checksumSha256: sha256Hex(buffer),
            scannedAt: new Date(),
          },
        });

        await tx.asyncJobRecord.update({
          where: { id: asyncJobId },
          data: {
            status: 'COMPLETED',
            totalItems: rows.length,
            processedItems: rows.length,
            outputFileAssetId: fileAssetId,
            completedAt: new Date(),
          },
        });
      });

      return { ok: true, asyncJobId, fileAssetId, rowsCount: rows.length };
    } catch (err) {
      await this.prisma.asyncJobRecord.update({
        where: { id: asyncJobId },
        data: {
          status: 'FAILED',
          errorSummary: {
            message: err instanceof Error ? err.message : String(err),
          } as Prisma.InputJsonValue,
          completedAt: new Date(),
        },
      });
      throw err;
    }
  }
}

@ApiTags('Reports & Exports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(
    @Inject(ReportsService) private readonly reportsService: ReportsService,
  ) {}

  @Get('attendance/daily')
  @RequirePermissions(PERMISSIONS.REPORT_ATTENDANCE_READ)
  @ApiOperation({ summary: 'Daily lecture attendance summary report' })
  dailyAttendance(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: DailyAttendanceReportQueryDto,
  ) {
    return this.reportsService.dailyAttendance(actor, query);
  }

  @Get('attendance/monthly')
  @RequirePermissions(PERMISSIONS.REPORT_ATTENDANCE_READ)
  @ApiOperation({ summary: 'Monthly attendance aggregate matrix' })
  monthlyAttendance(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: MonthlyAttendanceReportQueryDto,
  ) {
    return this.reportsService.monthlyAttendance(actor, query);
  }

  @Get('attendance/semester')
  @RequirePermissions(PERMISSIONS.REPORT_ATTENDANCE_READ)
  @ApiOperation({ summary: 'Semester cumulative attendance report' })
  semesterAttendance(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: SemesterAttendanceReportQueryDto,
  ) {
    return this.reportsService.semesterAttendance(actor, query);
  }

  @Get('attendance/subject-wise')
  @RequirePermissions(PERMISSIONS.REPORT_ATTENDANCE_READ)
  @ApiOperation({ summary: 'Subject-wise attendance breakdown report' })
  subjectWiseAttendance(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: SemesterAttendanceReportQueryDto,
  ) {
    return this.reportsService.subjectWiseAttendance(actor, query);
  }

  @Get('attendance/defaulters')
  @RequirePermissions(PERMISSIONS.REPORT_ATTENDANCE_READ)
  @ApiOperation({ summary: 'Students below attendance threshold (default 75%)' })
  defaulters(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: DefaultersReportQueryDto,
  ) {
    return this.reportsService.defaulters(actor, query);
  }

  @Get('assignments')
  @RequirePermissions(PERMISSIONS.REPORT_ACADEMIC_READ)
  @ApiOperation({ summary: 'Assignment submission and grading completion report' })
  assignments(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: AssignmentsReportQueryDto,
  ) {
    return this.reportsService.assignmentsReport(actor, query);
  }

  @Get('examinations')
  @RequirePermissions(PERMISSIONS.REPORT_ACADEMIC_READ)
  @ApiOperation({ summary: 'Examination pass/fail and batch publication report' })
  examinations(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ExaminationsReportQueryDto,
  ) {
    return this.reportsService.examinationsReport(actor, query);
  }

  @Get('students/:studentId/performance')
  @RequirePermissions(PERMISSIONS.REPORT_STUDENT_DOSSIER_READ)
  @ApiOperation({ summary: 'Consolidated student academic dossier' })
  studentPerformance(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('studentId', new ParseUUIDPipe()) studentId: string,
    @Query() query: StudentDossierQueryDto,
  ) {
    return this.reportsService.studentDossier(actor, studentId, query);
  }

  @Post('exports')
  @HttpCode(HttpStatus.ACCEPTED)
  @RequirePermissions(PERMISSIONS.REPORT_EXPORT)
  @ApiOperation({ summary: 'Enqueue async CSV or PDF report export in MinIO' })
  createExport(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateReportExportDto,
  ) {
    return this.reportsService.enqueueExport(actor, dto);
  }

  @Get('exports/:jobId')
  @RequirePermissions(PERMISSIONS.REPORT_EXPORT)
  @ApiOperation({ summary: 'Poll async export status and retrieve FileAsset ID' })
  getExportJob(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('jobId', new ParseUUIDPipe()) jobId: string,
  ) {
    return this.reportsService.getExportJob(actor, jobId);
  }
}

@Module({
  imports: [AuditLogsModule, OutboxModule, SubjectsModule, ParentsModule],
  controllers: [ReportsController],
  providers: [ReportsService],
  exports: [ReportsService],
})
export class ReportsModule {}
