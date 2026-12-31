import {
  Body,
  Controller,
  Get,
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
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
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

export class ListCurriculumSemestersQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' || value === true
      ? true
      : value === 'false' || value === false
        ? false
        : value,
  )
  @IsBoolean()
  isActive?: boolean;
}

export class CreateCurriculumSemesterDto {
  @ApiProperty({ example: 1, minimum: 1, maximum: 12 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  semesterNumber!: number;

  @ApiProperty({ example: 'SEM1' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(20)
  code!: string;

  @ApiProperty({ example: 'Semester 1' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  @ApiProperty({ example: 1, minimum: 1, maximum: 6 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(6)
  yearLevel!: number;
}

export class UpdateCurriculumSemesterDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateCurriculumUnitDto {
  @ApiProperty({ example: 1, minimum: 1, maximum: 50 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  unitNumber!: number;

  @ApiProperty({ example: 'Asymptotic Analysis & Arrays' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiProperty({ example: 8.5, minimum: 0 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(500)
  plannedHours!: number;

  @ApiPropertyOptional({ example: 20, minimum: 0, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  weightagePct?: number;
}

export class UpdateCurriculumUnitDto {
  @ApiPropertyOptional({ minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  unitNumber?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @ApiPropertyOptional({ minimum: 0, maximum: 500 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(500)
  plannedHours?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  weightagePct?: number | null;
}

export class CreateCurriculumTopicDto {
  @ApiProperty({ example: 1, minimum: 1, maximum: 200 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  topicNumber!: number;

  @ApiProperty({ example: 'Big-O, Big-Omega and Theta Notations' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(250)
  title!: string;

  @ApiProperty({ example: 2, minimum: 0 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(200)
  plannedHours!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(400)
  learningOutcome?: string;
}

export class UpdateSyllabusProgressDto {
  @ApiProperty({
    enum: ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'SKIPPED'],
  })
  @IsEnum(['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'SKIPPED'])
  status!: 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | 'SKIPPED';

  @ApiPropertyOptional({ example: 2, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(500)
  actualHours?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  lectureSessionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(400)
  remarks?: string;
}

@Injectable()
export class CurriculumService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
    @Inject(SubjectsService) private readonly subjectsService: SubjectsService,
  ) {}

  async listSemesters(
    institutionId: string,
    query: ListCurriculumSemestersQueryDto,
  ) {
    return this.prisma.curriculumSemester.findMany({
      where: {
        institutionId,
        ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      },
      orderBy: { semesterNumber: 'asc' },
    });
  }

  async createSemester(
    actor: AuthenticatedActor,
    dto: CreateCurriculumSemesterDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const dup = await tx.curriculumSemester.findFirst({
          where: {
            institutionId,
            OR: [
              { semesterNumber: dto.semesterNumber },
              { code: { equals: dto.code, mode: 'insensitive' } },
            ],
          },
        });
        if (dup) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.DUPLICATE_IDENTIFIER,
            `Curriculum semester #${dto.semesterNumber} or code "${dto.code}" already exists`,
          );
        }

        const created = await tx.curriculumSemester.create({
          data: {
            id: generateUuidV7(),
            institutionId,
            semesterNumber: dto.semesterNumber,
            code: dto.code,
            name: dto.name,
            yearLevel: dto.yearLevel,
            isActive: true,
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'CURRICULUM_SEMESTER_CREATED',
            entityType: 'CurriculumSemester',
            entityId: created.id,
            newValues: {
              semesterNumber: created.semesterNumber,
              code: created.code,
              name: created.name,
              yearLevel: created.yearLevel,
            },
          },
          tx,
        );

        return created;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async updateSemester(
    actor: AuthenticatedActor,
    id: string,
    dto: UpdateCurriculumSemesterDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.curriculumSemester.findFirst({
          where: { id, institutionId },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Curriculum semester not found',
          );
        }

        const updated = await tx.curriculumSemester.update({
          where: { id },
          data: {
            ...(dto.name !== undefined ? { name: dto.name } : {}),
            ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'CURRICULUM_SEMESTER_UPDATED',
            entityType: 'CurriculumSemester',
            entityId: id,
            oldValues: { name: existing.name, isActive: existing.isActive },
            newValues: { name: updated.name, isActive: updated.isActive },
          },
          tx,
        );

        return updated;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async getSubjectSyllabus(institutionId: string, subjectId: string) {
    const subject = await this.prisma.subject.findFirst({
      where: { id: subjectId, institutionId, deletedAt: null },
      select: { id: true, code: true, name: true, departmentId: true },
    });
    if (!subject) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Subject not found',
      );
    }

    return this.prisma.curriculumUnit.findMany({
      where: { institutionId, subjectId },
      orderBy: { unitNumber: 'asc' },
      include: {
        topics: {
          orderBy: { topicNumber: 'asc' },
        },
      },
    });
  }

  async createUnit(
    actor: AuthenticatedActor,
    subjectId: string,
    dto: CreateCurriculumUnitDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const subject = await tx.subject.findFirst({
          where: { id: subjectId, institutionId, deletedAt: null },
        });
        if (!subject) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Subject not found',
          );
        }
        assertDepartmentScope(actor, [subject.departmentId]);

        const existingUnits = await tx.curriculumUnit.findMany({
          where: { institutionId, subjectId },
          select: { id: true, unitNumber: true, weightagePct: true },
        });
        if (existingUnits.some((u) => u.unitNumber === dto.unitNumber)) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.DUPLICATE_IDENTIFIER,
            `Unit #${dto.unitNumber} already exists for this subject`,
          );
        }

        if (dto.weightagePct !== undefined) {
          const usedWeightage = existingUnits.reduce(
            (sum, u) => sum + Number(u.weightagePct ?? 0),
            0,
          );
          if (usedWeightage + dto.weightagePct > 100.0001) {
            throw new DomainException(
              HttpStatus.UNPROCESSABLE_ENTITY,
              ErrorCodes.BUSINESS_RULE_VIOLATION,
              `Total unit weightage cannot exceed 100% (current=${usedWeightage}%, adding=${dto.weightagePct}%)`,
            );
          }
        }

        const created = await tx.curriculumUnit.create({
          data: {
            id: generateUuidV7(),
            institutionId,
            subjectId,
            unitNumber: dto.unitNumber,
            title: dto.title,
            description: dto.description?.trim() ?? null,
            plannedHours: dto.plannedHours,
            weightagePct: dto.weightagePct ?? null,
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'CURRICULUM_UNIT_CREATED',
            entityType: 'CurriculumUnit',
            entityId: created.id,
            newValues: {
              subjectId,
              unitNumber: created.unitNumber,
              title: created.title,
            },
          },
          tx,
        );

        return created;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async updateUnit(
    actor: AuthenticatedActor,
    unitId: string,
    dto: UpdateCurriculumUnitDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const unit = await tx.curriculumUnit.findFirst({
          where: { id: unitId, institutionId },
          include: { subject: { select: { departmentId: true, deletedAt: true } } },
        });
        if (!unit || unit.subject.deletedAt !== null) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Curriculum unit not found',
          );
        }
        assertDepartmentScope(actor, [unit.subject.departmentId]);

        if (
          dto.unitNumber !== undefined &&
          dto.unitNumber !== unit.unitNumber
        ) {
          const dup = await tx.curriculumUnit.findFirst({
            where: {
              institutionId,
              subjectId: unit.subjectId,
              unitNumber: dto.unitNumber,
              id: { not: unitId },
            },
          });
          if (dup) {
            throw new DomainException(
              HttpStatus.CONFLICT,
              ErrorCodes.DUPLICATE_IDENTIFIER,
              `Unit #${dto.unitNumber} already exists for this subject`,
            );
          }
        }

        if (dto.weightagePct !== undefined && dto.weightagePct !== null) {
          const peers = await tx.curriculumUnit.findMany({
            where: {
              institutionId,
              subjectId: unit.subjectId,
              id: { not: unitId },
            },
            select: { weightagePct: true },
          });
          const otherSum = peers.reduce(
            (sum, u) => sum + Number(u.weightagePct ?? 0),
            0,
          );
          if (otherSum + dto.weightagePct > 100.0001) {
            throw new DomainException(
              HttpStatus.UNPROCESSABLE_ENTITY,
              ErrorCodes.BUSINESS_RULE_VIOLATION,
              `Total unit weightage cannot exceed 100%`,
            );
          }
        }

        const updated = await tx.curriculumUnit.update({
          where: { id: unitId },
          data: {
            ...(dto.unitNumber !== undefined
              ? { unitNumber: dto.unitNumber }
              : {}),
            ...(dto.title !== undefined ? { title: dto.title } : {}),
            ...(dto.description !== undefined
              ? {
                  description:
                    dto.description === null ? null : dto.description.trim(),
                }
              : {}),
            ...(dto.plannedHours !== undefined
              ? { plannedHours: dto.plannedHours }
              : {}),
            ...(dto.weightagePct !== undefined
              ? { weightagePct: dto.weightagePct }
              : {}),
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'CURRICULUM_UNIT_UPDATED',
            entityType: 'CurriculumUnit',
            entityId: unitId,
            oldValues: { unitNumber: unit.unitNumber, title: unit.title },
            newValues: { unitNumber: updated.unitNumber, title: updated.title },
          },
          tx,
        );

        return updated;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async createTopic(
    actor: AuthenticatedActor,
    unitId: string,
    dto: CreateCurriculumTopicDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const unit = await tx.curriculumUnit.findFirst({
          where: { id: unitId, institutionId },
          include: { subject: { select: { departmentId: true, deletedAt: true } } },
        });
        if (!unit || unit.subject.deletedAt !== null) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Curriculum unit not found',
          );
        }
        assertDepartmentScope(actor, [unit.subject.departmentId]);

        const dup = await tx.curriculumTopic.findFirst({
          where: {
            institutionId,
            curriculumUnitId: unitId,
            topicNumber: dto.topicNumber,
          },
        });
        if (dup) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.DUPLICATE_IDENTIFIER,
            `Topic #${dto.topicNumber} already exists in this unit`,
          );
        }

        const created = await tx.curriculumTopic.create({
          data: {
            id: generateUuidV7(),
            institutionId,
            curriculumUnitId: unitId,
            topicNumber: dto.topicNumber,
            title: dto.title,
            plannedHours: dto.plannedHours,
            learningOutcome: dto.learningOutcome?.trim() ?? null,
          },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'PRINCIPAL',
            action: 'CURRICULUM_TOPIC_CREATED',
            entityType: 'CurriculumTopic',
            entityId: created.id,
            newValues: {
              curriculumUnitId: unitId,
              topicNumber: created.topicNumber,
              title: created.title,
            },
          },
          tx,
        );

        return created;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async getOfferingProgress(actor: AuthenticatedActor, offeringId: string) {
    const institutionId = actor.activeInstitutionId!;
    const rawOffering = await this.prisma.subjectOffering.findFirst({
      where: { id: offeringId, institutionId },
      select: { id: true, subjectId: true },
    });
    if (!rawOffering) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Subject offering not found',
      );
    }

    const visibilityWhere =
      await this.subjectsService.buildOfferingVisibilityWhere(actor);
    const visibleOffering = await this.prisma.subjectOffering.findFirst({
      where: { AND: [{ id: offeringId }, visibilityWhere] },
      include: {
        subject: { select: { id: true, code: true, name: true } },
        academicTerm: { select: { id: true, name: true } },
        division: { select: { id: true, name: true } },
      },
    });
    if (!visibleOffering) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Subject offering is outside your syllabus scope',
      );
    }

    const [units, progressRows] = await Promise.all([
      this.prisma.curriculumUnit.findMany({
        where: { institutionId, subjectId: rawOffering.subjectId },
        orderBy: { unitNumber: 'asc' },
        include: {
          topics: { orderBy: { topicNumber: 'asc' } },
        },
      }),
      this.prisma.offeringSyllabusProgress.findMany({
        where: { institutionId, subjectOfferingId: offeringId },
      }),
    ]);

    const progressMap = new Map(
      progressRows.map((row) => [row.curriculumTopicId, row]),
    );

    let totalTopics = 0;
    let completedTopics = 0;
    let inProgressTopics = 0;
    let skippedTopics = 0;
    let totalPlannedHours = 0;
    let totalActualHours = 0;

    const shapedUnits = units.map((unit) => {
      totalPlannedHours += Number(unit.plannedHours);
      const topics = unit.topics.map((topic) => {
        totalTopics += 1;
        const progress = progressMap.get(topic.id) ?? null;
        const status = progress?.status ?? 'NOT_STARTED';
        if (status === 'COMPLETED') completedTopics += 1;
        else if (status === 'IN_PROGRESS') inProgressTopics += 1;
        else if (status === 'SKIPPED') skippedTopics += 1;

        if (progress) {
          totalActualHours += Number(progress.actualHours);
        }

        return {
          ...topic,
          progress: progress
            ? progress
            : {
                id: null,
                subjectOfferingId: offeringId,
                curriculumTopicId: topic.id,
                status: 'NOT_STARTED',
                actualHours: 0,
                completedAt: null,
                lectureSessionId: null,
                remarks: null,
                updatedAt: null,
              },
        };
      });

      return { ...unit, topics };
    });

    const activeTopics = totalTopics - skippedTopics;
    const completionPercentage =
      totalTopics === 0
        ? 0
        : activeTopics === 0
          ? 100
          : Number(((completedTopics / activeTopics) * 100).toFixed(2));

    return {
      offering: visibleOffering,
      summary: {
        totalTopics,
        completedTopics,
        inProgressTopics,
        skippedTopics,
        totalPlannedHours: Number(totalPlannedHours.toFixed(2)),
        totalActualHours: Number(totalActualHours.toFixed(2)),
      },
      completionPercentage,
      units: shapedUnits,
    };
  }

  async updateTopicProgress(
    actor: AuthenticatedActor,
    offeringId: string,
    topicId: string,
    dto: UpdateSyllabusProgressDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    if (!actor.staffProfileId) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'Active staff profile required to update syllabus progress',
      );
    }

    return this.prisma.runInTransaction(
      async (tx) => {
        const offering = await tx.subjectOffering.findFirst({
          where: { id: offeringId, institutionId },
          include: {
            subject: { select: { departmentId: true } },
            academicClass: { select: { departmentId: true } },
          },
        });
        if (!offering) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Subject offering not found',
          );
        }

        // Principal or Dept HOD or assigned active SubjectTeacher may update progress
        const isPrincipal = actor.roles.includes('PRINCIPAL');
        const isDeptHod =
          actor.roles.includes('HOD') &&
          (actor.headedDepartmentIds.includes(offering.subject.departmentId) ||
            (offering.academicClass &&
              actor.headedDepartmentIds.includes(
                offering.academicClass.departmentId,
              )));

        if (!isPrincipal && !isDeptHod) {
          const assignment = await tx.subjectTeacher.findFirst({
            where: {
              institutionId,
              subjectOfferingId: offeringId,
              staffProfileId: actor.staffProfileId!,
              isActive: true,
              unassignedAt: null,
            },
          });
          if (!assignment) {
            throw new DomainException(
              HttpStatus.FORBIDDEN,
              ErrorCodes.FORBIDDEN_SCOPE,
              'Only an assigned subject teacher, department HOD, or Principal can update syllabus progress',
            );
          }
        }

        const topic = await tx.curriculumTopic.findFirst({
          where: { id: topicId, institutionId },
          include: {
            curriculumUnit: { select: { id: true, subjectId: true } },
          },
        });
        if (!topic) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Curriculum topic not found',
          );
        }

        if (topic.curriculumUnit.subjectId !== offering.subjectId) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.BUSINESS_RULE_VIOLATION,
            'Curriculum topic belongs to a different subject than the subject offering',
          );
        }

        if (dto.lectureSessionId) {
          const session = await tx.lectureSession.findFirst({
            where: {
              id: dto.lectureSessionId,
              institutionId,
              subjectOfferingId: offeringId,
            },
          });
          if (!session) {
            throw new DomainException(
              HttpStatus.UNPROCESSABLE_ENTITY,
              ErrorCodes.BUSINESS_RULE_VIOLATION,
              'lectureSessionId does not belong to this subject offering',
            );
          }
        }

        const existing = await tx.offeringSyllabusProgress.findFirst({
          where: {
            institutionId,
            subjectOfferingId: offeringId,
            curriculumTopicId: topicId,
          },
        });

        const completedAt =
          dto.status === 'COMPLETED'
            ? (existing?.completedAt ?? new Date())
            : null;

        const saved = existing
          ? await tx.offeringSyllabusProgress.update({
              where: { id: existing.id },
              data: {
                status: dto.status,
                ...(dto.actualHours !== undefined
                  ? { actualHours: dto.actualHours }
                  : {}),
                completedAt,
                ...(dto.lectureSessionId !== undefined
                  ? { lectureSessionId: dto.lectureSessionId }
                  : {}),
                ...(dto.remarks !== undefined
                  ? { remarks: dto.remarks.trim() }
                  : {}),
                updatedByStaffId: actor.staffProfileId!,
              },
            })
          : await tx.offeringSyllabusProgress.create({
              data: {
                id: generateUuidV7(),
                institutionId,
                subjectOfferingId: offeringId,
                curriculumTopicId: topicId,
                status: dto.status,
                actualHours: dto.actualHours ?? 0,
                completedAt,
                lectureSessionId: dto.lectureSessionId ?? null,
                remarks: dto.remarks?.trim() ?? null,
                updatedByStaffId: actor.staffProfileId!,
              },
            });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: actor.roles[0] ?? 'TEACHER',
            action: 'SYLLABUS_PROGRESS_UPDATED',
            entityType: 'OfferingSyllabusProgress',
            entityId: saved.id,
            oldValues: existing
              ? {
                  status: existing.status,
                  actualHours: Number(existing.actualHours),
                }
              : undefined,
            newValues: {
              subjectOfferingId: offeringId,
              curriculumTopicId: topicId,
              status: saved.status,
              actualHours: Number(saved.actualHours),
            },
          },
          tx,
        );

        return saved;
      },
      { institutionId, userId: actor.userId },
    );
  }
}

@ApiTags('Curriculum & Syllabus')
@ApiBearerAuth()
@Controller('curriculum')
export class CurriculumController {
  constructor(
    @Inject(CurriculumService) private readonly service: CurriculumService,
  ) {}

  @Get('semesters')
  @RequirePermissions(PERMISSIONS.CURRICULUM_READ)
  @ApiOperation({ summary: 'List curriculum semesters (Sem 1–12)' })
  listSemesters(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListCurriculumSemestersQueryDto,
  ) {
    return this.service.listSemesters(actor.activeInstitutionId!, query);
  }

  @Post('semesters')
  @RequirePermissions(PERMISSIONS.CURRICULUM_SEMESTER_MANAGE)
  @ApiOperation({ summary: 'Create curriculum semester' })
  createSemester(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateCurriculumSemesterDto,
  ) {
    return this.service.createSemester(actor, dto);
  }

  @Patch('semesters/:id')
  @RequirePermissions(PERMISSIONS.CURRICULUM_SEMESTER_MANAGE)
  @ApiOperation({ summary: 'Update curriculum semester' })
  updateSemester(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateCurriculumSemesterDto,
  ) {
    return this.service.updateSemester(actor, id, dto);
  }

  @Get('subjects/:subjectId/syllabus')
  @RequirePermissions(PERMISSIONS.CURRICULUM_READ)
  @ApiOperation({ summary: 'Get structured units and topics for a subject' })
  getSubjectSyllabus(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('subjectId', new ParseUUIDPipe()) subjectId: string,
  ) {
    return this.service.getSubjectSyllabus(
      actor.activeInstitutionId!,
      subjectId,
    );
  }

  @Post('subjects/:subjectId/units')
  @RequirePermissions(PERMISSIONS.SYLLABUS_MANAGE)
  @ApiOperation({ summary: 'Create syllabus unit for a subject' })
  createUnit(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('subjectId', new ParseUUIDPipe()) subjectId: string,
    @Body() dto: CreateCurriculumUnitDto,
  ) {
    return this.service.createUnit(actor, subjectId, dto);
  }

  @Patch('units/:unitId')
  @RequirePermissions(PERMISSIONS.SYLLABUS_MANAGE)
  @ApiOperation({ summary: 'Update syllabus unit' })
  updateUnit(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('unitId', new ParseUUIDPipe()) unitId: string,
    @Body() dto: UpdateCurriculumUnitDto,
  ) {
    return this.service.updateUnit(actor, unitId, dto);
  }

  @Post('units/:unitId/topics')
  @RequirePermissions(PERMISSIONS.SYLLABUS_MANAGE)
  @ApiOperation({ summary: 'Add topic inside a syllabus unit' })
  createTopic(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('unitId', new ParseUUIDPipe()) unitId: string,
    @Body() dto: CreateCurriculumTopicDto,
  ) {
    return this.service.createTopic(actor, unitId, dto);
  }

  @Get('offerings/:offeringId/progress')
  @RequirePermissions(PERMISSIONS.CURRICULUM_READ)
  @ApiOperation({ summary: 'Get syllabus completion tracker for an offering' })
  getOfferingProgress(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('offeringId', new ParseUUIDPipe()) offeringId: string,
  ) {
    return this.service.getOfferingProgress(actor, offeringId);
  }

  @Patch('offerings/:offeringId/topics/:topicId/progress')
  @RequirePermissions(PERMISSIONS.SYLLABUS_PROGRESS_UPDATE)
  @ApiOperation({ summary: 'Update topic syllabus completion status for an offering' })
  updateTopicProgress(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('offeringId', new ParseUUIDPipe()) offeringId: string,
    @Param('topicId', new ParseUUIDPipe()) topicId: string,
    @Body() dto: UpdateSyllabusProgressDto,
  ) {
    return this.service.updateTopicProgress(actor, offeringId, topicId, dto);
  }
}

@Module({
  imports: [AuditLogsModule, SubjectsModule],
  controllers: [CurriculumController],
  providers: [CurriculumService],
  exports: [CurriculumService],
})
export class CurriculumModule {}
