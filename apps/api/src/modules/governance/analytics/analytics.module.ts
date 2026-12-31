import {
  Controller,
  Get,
  HttpStatus,
  Inject,
  Injectable,
  Module,
  Param,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorCodes, PERMISSIONS } from '@scaams/constants';
import type { AuthenticatedActor } from '@scaams/shared-types';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import type { Prisma } from '../../../../../../prisma/generated/client';
import { CurrentUser, RequirePermissions } from '../../../common/decorators';
import { DomainException } from '../../../common/exceptions/domain.exception';
import { assertDepartmentScope } from '../../../common/utils/scope.util';
import { PrismaService } from '../../../infrastructure/database/prisma.module';
import { CacheService } from '../../../infrastructure/redis/redis.module';
import { SubjectsModule, SubjectsService } from '../../academic/subjects/subjects.module';

export class TermFilterQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  academicTermId?: string;
}

export class AttendanceTrendsQueryDto {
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
  @IsUUID()
  divisionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  subjectOfferingId?: string;

  @ApiPropertyOptional({ enum: ['DAY', 'WEEK'], default: 'DAY' })
  @IsOptional()
  @IsEnum(['DAY', 'WEEK'])
  granularity?: 'DAY' | 'WEEK';
}

export class ResultsDistributionQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  examCycleId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  subjectOfferingId?: string;
}

export class ScopedAcademicAnalyticsQueryDto {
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
  @IsUUID()
  subjectOfferingId?: string;
}

function getIsoWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

@Injectable()
export class AnalyticsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(CacheService) private readonly cache: CacheService,
    @Inject(SubjectsService) private readonly subjectsService: SubjectsService,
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
        'Department analytics are outside your authority',
      );
    }
    const base = await this.subjectsService.buildOfferingVisibilityWhere(actor);
    return {
      AND: [
        base,
        {
          institutionId: actor.activeInstitutionId!,
          ...(filters.academicTermId ? { academicTermId: filters.academicTermId } : {}),
          ...(filters.divisionId ? { divisionId: filters.divisionId } : {}),
          ...(filters.subjectOfferingId ? { id: filters.subjectOfferingId } : {}),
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

  async institutionOverview(
    actor: AuthenticatedActor,
    query: TermFilterQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const cacheKey = `inst-overview:${query.academicTermId ?? 'all'}`;
    const cached = await this.cache.getJson<Record<string, unknown>>(
      institutionId,
      'analytics',
      cacheKey,
    );
    if (cached) {
      return { ...cached, cached: true };
    }

    const [
      totalStudents,
      totalStaff,
      totalDepartments,
      activeAssignments,
      totalBatches,
      publishedBatches,
      lockedSessions,
    ] = await Promise.all([
      this.prisma.studentProfile.count({
        where: { institutionId, deletedAt: null, academicStatus: 'ACTIVE' },
      }),
      this.prisma.staffProfile.count({
        where: { institutionId, deletedAt: null, employmentStatus: 'ACTIVE' },
      }),
      this.prisma.department.count({
        where: { institutionId, deletedAt: null, isActive: true },
      }),
      this.prisma.assignment.count({
        where: {
          institutionId,
          deletedAt: null,
          status: 'PUBLISHED',
          ...(query.academicTermId
            ? { subjectOffering: { academicTermId: query.academicTermId } }
            : {}),
        },
      }),
      this.prisma.resultBatch.count({
        where: {
          institutionId,
          ...(query.academicTermId ? { academicTermId: query.academicTermId } : {}),
        },
      }),
      this.prisma.resultBatch.count({
        where: {
          institutionId,
          status: { in: ['PUBLISHED', 'LOCKED'] },
          ...(query.academicTermId ? { academicTermId: query.academicTermId } : {}),
        },
      }),
      this.prisma.lectureSession.findMany({
        where: {
          institutionId,
          status: 'LOCKED',
          ...(query.academicTermId
            ? { subjectOffering: { academicTermId: query.academicTermId } }
            : {}),
        },
        include: { attendanceRecords: { select: { studentProfileId: true, status: true } } },
      }),
    ]);

    let totalAttRecords = 0;
    let totalAttended = 0;
    const perStudent = new Map<string, { attended: number; total: number }>();

    for (const ls of lockedSessions) {
      for (const r of ls.attendanceRecords) {
        totalAttRecords += 1;
        const curr = perStudent.get(r.studentProfileId) ?? { attended: 0, total: 0 };
        curr.total += 1;
        if (r.status === 'PRESENT' || r.status === 'LATE' || r.status === 'EXCUSED') {
          totalAttended += 1;
          curr.attended += 1;
        }
        perStudent.set(r.studentProfileId, curr);
      }
    }

    let defaulterCount = 0;
    for (const stat of perStudent.values()) {
      if (stat.total > 0 && (stat.attended / stat.total) * 100 < 75) {
        defaulterCount += 1;
      }
    }

    const avgAttendancePct =
      totalAttRecords > 0
        ? Number(((totalAttended / totalAttRecords) * 100).toFixed(2))
        : 100;
    const publishedBatchesPct =
      totalBatches > 0
        ? Number(((publishedBatches / totalBatches) * 100).toFixed(2))
        : 0;

    const payload = {
      academicTermId: query.academicTermId ?? null,
      totalStudents,
      totalStaff,
      totalDepartments,
      avgAttendancePct,
      defaulterCount,
      activeAssignments,
      totalBatches,
      publishedBatchesPct,
      cached: false,
    };

    await this.cache.setJson(institutionId, 'analytics', cacheKey, payload, 60);
    return payload;
  }

  async departmentOverview(
    actor: AuthenticatedActor,
    departmentId: string,
    query: TermFilterQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const dept = await this.prisma.department.findFirst({
      where: { id: departmentId, institutionId, deletedAt: null },
      select: { id: true, code: true, name: true },
    });
    if (!dept) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Department not found',
      );
    }
    assertDepartmentScope(actor, [departmentId]);

    const cacheKey = `dept-overview:${departmentId}:${query.academicTermId ?? 'all'}`;
    const cached = await this.cache.getJson<Record<string, unknown>>(
      institutionId,
      'analytics',
      cacheKey,
    );
    if (cached) {
      return { ...cached, cached: true };
    }

    const [totalStudents, totalStaff, lockedSessions, syllabusRows] =
      await Promise.all([
        this.prisma.studentProfile.count({
          where: { institutionId, homeDepartmentId: departmentId, deletedAt: null },
        }),
        this.prisma.staffProfile.count({
          where: { institutionId, departmentId, deletedAt: null },
        }),
        this.prisma.lectureSession.findMany({
          where: {
            institutionId,
            status: 'LOCKED',
            ...(query.academicTermId
              ? { subjectOffering: { academicTermId: query.academicTermId } }
              : {}),
            subjectOffering: {
              OR: [
                { subject: { departmentId } },
                { academicClass: { departmentId } },
              ],
            },
          },
          include: { attendanceRecords: { select: { status: true } } },
        }),
        this.prisma.offeringSyllabusProgress.findMany({
          where: {
            institutionId,
            subjectOffering: {
              ...(query.academicTermId ? { academicTermId: query.academicTermId } : {}),
              subject: { departmentId },
            },
          },
          select: { status: true },
        }),
      ]);

    let totalRecs = 0;
    let attendedRecs = 0;
    for (const s of lockedSessions) {
      for (const r of s.attendanceRecords) {
        totalRecs += 1;
        if (r.status === 'PRESENT' || r.status === 'LATE' || r.status === 'EXCUSED') {
          attendedRecs += 1;
        }
      }
    }

    const completedTopics = syllabusRows.filter(
      (r) => r.status === 'COMPLETED',
    ).length;
    const payload = {
      department: dept,
      academicTermId: query.academicTermId ?? null,
      totalStudents,
      totalStaff,
      lockedSessionsCount: lockedSessions.length,
      avgAttendancePct:
        totalRecs > 0 ? Number(((attendedRecs / totalRecs) * 100).toFixed(2)) : 100,
      syllabusCompletionPct:
        syllabusRows.length > 0
          ? Number(((completedTopics / syllabusRows.length) * 100).toFixed(2))
          : 0,
      cached: false,
    };

    await this.cache.setJson(institutionId, 'analytics', cacheKey, payload, 60);
    return payload;
  }

  async attendanceTrends(
    actor: AuthenticatedActor,
    query: AttendanceTrendsQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const offeringWhere = await this.resolveScopedOfferingFilter(actor, query);
    const sessions = await this.prisma.lectureSession.findMany({
      where: {
        institutionId,
        status: 'LOCKED',
        subjectOffering: offeringWhere,
      },
      include: { attendanceRecords: { select: { status: true } } },
      orderBy: { sessionDate: 'asc' },
    });

    const buckets = new Map<
      string,
      { sessionsCount: number; attended: number; total: number }
    >();
    const gran = query.granularity ?? 'DAY';

    for (const s of sessions) {
      const period =
        gran === 'WEEK'
          ? getIsoWeekKey(s.sessionDate)
          : s.sessionDate.toISOString().slice(0, 10);
      const b = buckets.get(period) ?? { sessionsCount: 0, attended: 0, total: 0 };
      b.sessionsCount += 1;
      for (const r of s.attendanceRecords) {
        b.total += 1;
        if (r.status === 'PRESENT' || r.status === 'LATE' || r.status === 'EXCUSED') {
          b.attended += 1;
        }
      }
      buckets.set(period, b);
    }

    return Array.from(buckets.entries()).map(([period, b]) => ({
      period,
      sessionsCount: b.sessionsCount,
      totalRecords: b.total,
      presentRatePct:
        b.total > 0 ? Number(((b.attended / b.total) * 100).toFixed(2)) : 100,
    }));
  }

  async resultsDistribution(
    actor: AuthenticatedActor,
    query: ResultsDistributionQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const offeringWhere = await this.resolveScopedOfferingFilter(actor, query);

    const batches = await this.prisma.resultBatch.findMany({
      where: {
        institutionId,
        ...(query.examCycleId ? { examCycleId: query.examCycleId } : {}),
        subjectOffering: offeringWhere,
      },
      include: {
        studentResults: {
          select: { resultStatus: true, isWithheld: true, grade: true, percentage: true },
        },
      },
    });

    let totalStudents = 0;
    let passedCount = 0;
    let failedCount = 0;
    let absentCount = 0;
    let withheldCount = 0;
    let scoreSum = 0;
    let scoreCount = 0;
    const gradeCounts: Record<string, number> = {};

    for (const b of batches) {
      for (const r of b.studentResults) {
        totalStudents += 1;
        if (r.isWithheld) {
          withheldCount += 1;
          continue;
        }
        if (r.resultStatus === 'PASS') passedCount += 1;
        else if (r.resultStatus === 'FAIL') failedCount += 1;
        else if (r.resultStatus === 'ABSENT') absentCount += 1;

        if (r.grade) {
          gradeCounts[r.grade] = (gradeCounts[r.grade] ?? 0) + 1;
        }
        if (r.percentage !== null) {
          scoreSum += Number(r.percentage);
          scoreCount += 1;
        }
      }
    }

    return {
      examCycleId: query.examCycleId ?? null,
      batchesCount: batches.length,
      totalStudents,
      passedCount,
      failedCount,
      absentCount,
      withheldCount,
      passRatePct:
        totalStudents > 0
          ? Number(((passedCount / totalStudents) * 100).toFixed(2))
          : 0,
      avgScorePct:
        scoreCount > 0 ? Number((scoreSum / scoreCount).toFixed(2)) : null,
      gradeCounts,
    };
  }

  async assignmentsEngagement(
    actor: AuthenticatedActor,
    query: ScopedAcademicAnalyticsQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const offeringWhere = await this.resolveScopedOfferingFilter(actor, query);

    const assignments = await this.prisma.assignment.findMany({
      where: {
        institutionId,
        deletedAt: null,
        subjectOffering: offeringWhere,
      },
      include: {
        submissions: { select: { isLate: true, status: true } },
      },
    });

    let totalSubmissions = 0;
    let onTimeCount = 0;
    let lateCount = 0;
    let pendingGradingCount = 0;

    for (const a of assignments) {
      for (const s of a.submissions) {
        totalSubmissions += 1;
        if (s.isLate) lateCount += 1;
        else onTimeCount += 1;
        if (s.status !== 'GRADED') pendingGradingCount += 1;
      }
    }

    return {
      totalAssignments: assignments.length,
      totalSubmissions,
      onTimeCount,
      lateCount,
      pendingGradingCount,
      onTimePct:
        totalSubmissions > 0
          ? Number(((onTimeCount / totalSubmissions) * 100).toFixed(2))
          : 0,
      latePct:
        totalSubmissions > 0
          ? Number(((lateCount / totalSubmissions) * 100).toFixed(2))
          : 0,
    };
  }

  async curriculumProgress(
    actor: AuthenticatedActor,
    query: ScopedAcademicAnalyticsQueryDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const offeringWhere = await this.resolveScopedOfferingFilter(actor, query);

    const offerings = await this.prisma.subjectOffering.findMany({
      where: offeringWhere,
      include: {
        subject: {
          select: {
            id: true,
            code: true,
            name: true,
            curriculumUnits: {
              include: { topics: { select: { id: true, plannedHours: true } } },
            },
          },
        },
        syllabusProgress: {
          where: { institutionId },
          select: { curriculumTopicId: true, status: true, actualHours: true },
        },
      },
    });

    return offerings.map((o) => {
      const allTopics = o.subject.curriculumUnits.flatMap((u) => u.topics);
      const totalTopics = allTopics.length;
      const completedTopics = o.syllabusProgress.filter(
        (p) => p.status === 'COMPLETED',
      ).length;
      const plannedHours = allTopics.reduce(
        (acc, t) => acc + Number(t.plannedHours),
        0,
      );
      const actualHours = o.syllabusProgress.reduce(
        (acc, p) => acc + Number(p.actualHours ?? 0),
        0,
      );

      return {
        subjectOfferingId: o.id,
        subjectCode: o.subject.code,
        subjectName: o.subject.name,
        totalTopics,
        completedTopics,
        completionPct:
          totalTopics > 0
            ? Number(((completedTopics / totalTopics) * 100).toFixed(2))
            : 0,
        plannedHours: Number(plannedHours.toFixed(2)),
        actualHours: Number(actualHours.toFixed(2)),
      };
    });
  }
}

@ApiTags('Analytics')
@ApiBearerAuth()
@Controller('analytics')
export class AnalyticsController {
  constructor(
    @Inject(AnalyticsService)
    private readonly analyticsService: AnalyticsService,
  ) {}

  @Get('institution/overview')
  @RequirePermissions(PERMISSIONS.ANALYTICS_INSTITUTION_READ)
  @ApiOperation({ summary: 'Institution-wide KPI summary (Redis cached)' })
  institutionOverview(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: TermFilterQueryDto,
  ) {
    return this.analyticsService.institutionOverview(actor, query);
  }

  @Get('departments/:departmentId/overview')
  @RequirePermissions(
    PERMISSIONS.ANALYTICS_INSTITUTION_READ,
    PERMISSIONS.ANALYTICS_DEPARTMENT_READ,
  )
  @ApiOperation({ summary: 'Department KPI summary (Redis cached)' })
  departmentOverview(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('departmentId', new ParseUUIDPipe()) departmentId: string,
    @Query() query: TermFilterQueryDto,
  ) {
    return this.analyticsService.departmentOverview(actor, departmentId, query);
  }

  @Get('attendance/trends')
  @RequirePermissions(
    PERMISSIONS.ANALYTICS_INSTITUTION_READ,
    PERMISSIONS.ANALYTICS_DEPARTMENT_READ,
    PERMISSIONS.ANALYTICS_OFFERING_READ,
  )
  @ApiOperation({ summary: 'Time-series attendance rate trend (DAY/WEEK)' })
  attendanceTrends(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: AttendanceTrendsQueryDto,
  ) {
    return this.analyticsService.attendanceTrends(actor, query);
  }

  @Get('results/distribution')
  @RequirePermissions(
    PERMISSIONS.ANALYTICS_INSTITUTION_READ,
    PERMISSIONS.ANALYTICS_DEPARTMENT_READ,
    PERMISSIONS.ANALYTICS_OFFERING_READ,
  )
  @ApiOperation({ summary: 'Exam cycle grade and pass/fail distribution' })
  resultsDistribution(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ResultsDistributionQueryDto,
  ) {
    return this.analyticsService.resultsDistribution(actor, query);
  }

  @Get('assignments/engagement')
  @RequirePermissions(
    PERMISSIONS.ANALYTICS_INSTITUTION_READ,
    PERMISSIONS.ANALYTICS_DEPARTMENT_READ,
    PERMISSIONS.ANALYTICS_OFFERING_READ,
  )
  @ApiOperation({ summary: 'Assignment submission timeliness & grading stats' })
  assignmentsEngagement(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ScopedAcademicAnalyticsQueryDto,
  ) {
    return this.analyticsService.assignmentsEngagement(actor, query);
  }

  @Get('curriculum/progress')
  @RequirePermissions(
    PERMISSIONS.ANALYTICS_INSTITUTION_READ,
    PERMISSIONS.ANALYTICS_DEPARTMENT_READ,
    PERMISSIONS.ANALYTICS_OFFERING_READ,
  )
  @ApiOperation({ summary: 'Syllabus unit/topic progress across offerings' })
  curriculumProgress(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ScopedAcademicAnalyticsQueryDto,
  ) {
    return this.analyticsService.curriculumProgress(actor, query);
  }
}

@Module({
  imports: [SubjectsModule],
  controllers: [AnalyticsController],
  providers: [AnalyticsService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
