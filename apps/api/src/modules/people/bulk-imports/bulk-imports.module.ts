import {
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  Module,
} from '@nestjs/common';
import { ErrorCodes } from '@scaams/constants';
import type { Prisma } from '../../../../../../prisma/generated/client';
import { DomainException } from '../../../common/exceptions/domain.exception';
import {
  hashPasswordArgon2id,
  randomTokenHex,
  sha256Hex,
} from '../../../common/utils/crypto.util';
import {
  buildCsvBuffer,
  parseCsvBuffer,
} from '../../../common/utils/csv.util';
import { generateUuidV7 } from '../../../common/utils/uuid.util';
import {
  PrismaService,
  type TransactionClient,
} from '../../../infrastructure/database/prisma.module';
import { StorageService } from '../../../infrastructure/storage/storage.module';
import {
  AuditLogsModule,
  AuditLogsService,
} from '../../governance/audit-logs/audit-logs.module';

export interface CsvImportRowError {
  rowNumber: number;
  field?: string;
  error: string;
}

const VALID_GENDERS = new Set([
  'MALE',
  'FEMALE',
  'NON_BINARY',
  'PREFER_NOT_TO_SAY',
]);

const VALID_STAFF_ROLES = new Set(['TEACHER', 'HOD', 'PRINCIPAL']);

@Injectable()
export class BulkImportService {
  private readonly logger = new Logger(BulkImportService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(StorageService) private readonly storage: StorageService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
  ) {}

  /**
   * Resolves or provisions a User (with high-entropy unusable provisional
   * Argon2id secret while PENDING_VERIFICATION), InstitutionMembership, and role.
   */
  async ensureProvisionedMembership(
    tx: TransactionClient,
    params: {
      institutionId: string;
      email: string;
      phone: string | null;
      firstName: string;
      lastName: string;
      role: 'STUDENT' | 'TEACHER' | 'HOD' | 'PRINCIPAL';
      profileType: 'STUDENT' | 'STAFF';
    },
  ) {
    let user = await tx.user.findFirst({
      where: {
        email: { equals: params.email, mode: 'insensitive' },
        deletedAt: null,
      },
    });
    if (!user) {
      const provisionalHash = await hashPasswordArgon2id(randomTokenHex(24));
      user = await tx.user.create({
        data: {
          id: generateUuidV7(),
          email: params.email,
          phone: params.phone,
          passwordHash: provisionalHash,
          firstName: params.firstName,
          lastName: params.lastName,
          status: 'PENDING_VERIFICATION',
        },
      });
    }

    let membership = await tx.institutionMembership.findFirst({
      where: { institutionId: params.institutionId, userId: user.id },
    });
    if (!membership) {
      membership = await tx.institutionMembership.create({
        data: {
          id: generateUuidV7(),
          institutionId: params.institutionId,
          userId: user.id,
          status: 'ACTIVE',
        },
      });
    } else if (params.profileType === 'STUDENT') {
      const existingProfile = await tx.studentProfile.findFirst({
        where: {
          institutionId: params.institutionId,
          membershipId: membership.id,
          deletedAt: null,
        },
      });
      if (existingProfile) {
        throw new DomainException(
          HttpStatus.CONFLICT,
          ErrorCodes.DUPLICATE_IDENTIFIER,
          `User "${params.email}" already has a StudentProfile in this institution`,
        );
      }
    } else {
      const existingProfile = await tx.staffProfile.findFirst({
        where: {
          institutionId: params.institutionId,
          membershipId: membership.id,
          deletedAt: null,
        },
      });
      if (existingProfile) {
        throw new DomainException(
          HttpStatus.CONFLICT,
          ErrorCodes.DUPLICATE_IDENTIFIER,
          `User "${params.email}" already has a StaffProfile in this institution`,
        );
      }
    }

    const existingRole = await tx.membershipRole.findFirst({
      where: {
        institutionId: params.institutionId,
        membershipId: membership.id,
        role: params.role,
      },
    });
    if (!existingRole) {
      await tx.membershipRole.create({
        data: {
          id: generateUuidV7(),
          institutionId: params.institutionId,
          membershipId: membership.id,
          role: params.role,
          isActive: true,
        },
      });
    } else if (!existingRole.isActive) {
      await tx.membershipRole.update({
        where: { id: existingRole.id },
        data: { isActive: true, revokedAt: null },
      });
    }

    return membership;
  }

  /**
   * Checks active or trial subscription plan capacity caps (`maxStudents` / `maxStaff`).
   */
  async assertSubscriptionQuota(
    tx: PrismaService | TransactionClient,
    institutionId: string,
    target: 'STUDENT' | 'STAFF',
    additionalCount: number,
  ): Promise<void> {
    if (additionalCount <= 0) return;

    const subscription = await tx.institutionSubscription.findFirst({
      where: {
        institutionId,
        status: { in: ['ACTIVE', 'TRIAL'] },
      },
      orderBy: { startsAt: 'desc' },
      include: { plan: true },
    });
    if (!subscription) {
      return;
    }

    if (target === 'STUDENT' && subscription.plan.maxStudents !== null) {
      const current = await tx.studentProfile.count({
        where: { institutionId, deletedAt: null },
      });
      if (current + additionalCount > subscription.plan.maxStudents) {
        throw new DomainException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCodes.CAPACITY_EXCEEDED,
          `Subscription plan student quota (${subscription.plan.maxStudents}) exceeded (current=${current}, adding=${additionalCount})`,
        );
      }
    }

    if (target === 'STAFF' && subscription.plan.maxStaff !== null) {
      const current = await tx.staffProfile.count({
        where: { institutionId, deletedAt: null },
      });
      if (current + additionalCount > subscription.plan.maxStaff) {
        throw new DomainException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCodes.CAPACITY_EXCEEDED,
          `Subscription plan staff quota (${subscription.plan.maxStaff}) exceeded (current=${current}, adding=${additionalCount})`,
        );
      }
    }
  }

  async executeStudentImportJob(asyncJobId: string): Promise<void> {
    const job = await this.prisma.asyncJobRecord.findUnique({
      where: { id: asyncJobId },
      include: { inputFile: true },
    });
    if (!job) {
      this.logger.warn(`Student import job ${asyncJobId} not found`);
      return;
    }
    if (
      job.status === 'COMPLETED' ||
      job.status === 'PARTIAL_SUCCESS' ||
      job.status === 'FAILED'
    ) {
      return;
    }

    const meta = (job.errorSummary ?? {}) as {
      academicTermId?: string | null;
      allowedDepartmentIds?: string[] | null;
      sendWelcomeEmails?: boolean;
      previewErrors?: CsvImportRowError[];
    };

    await this.prisma.asyncJobRecord.update({
      where: { id: job.id },
      data: { status: 'PROCESSING', startedAt: new Date() },
    });

    if (!job.inputFile) {
      await this.prisma.asyncJobRecord.update({
        where: { id: job.id },
        data: {
          status: 'FAILED',
          completedAt: new Date(),
          errorSummary: {
            ...meta,
            fatalError: 'Missing staged CSV input file',
          } as unknown as Prisma.InputJsonValue,
        },
      });
      return;
    }

    const csvBuffer = await this.storage.getObjectBuffer(job.inputFile.storageKey);
    const { rows } = parseCsvBuffer(csvBuffer);

    const departments = await this.prisma.department.findMany({
      where: { institutionId: job.institutionId, deletedAt: null },
      select: { id: true, code: true },
    });
    const deptByCode = new Map(
      departments.map((d) => [d.code.toUpperCase(), d.id]),
    );

    const allowedDepts = meta.allowedDepartmentIds
      ? new Set(meta.allowedDepartmentIds)
      : null;

    const rowErrors: CsvImportRowError[] = [];
    let successCount = 0;

    for (const row of rows) {
      const v = row.values;
      const email = (v.email ?? '').toLowerCase().trim();
      const firstName = (v.first_name ?? v.firstname ?? '').trim();
      const lastName = (v.last_name ?? v.lastname ?? '').trim();
      const admissionNumber = (
        v.admission_number ??
        v.admissionnumber ??
        ''
      )
        .trim()
        .toUpperCase();
      const deptCode = (v.department_code ?? v.departmentcode ?? '')
        .trim()
        .toUpperCase();
      const admissionYearRaw = Number(
        v.admission_year ?? v.admissionyear ?? '',
      );
      const universityPrn =
        (v.university_prn ?? v.universityprn ?? '').trim().toUpperCase() ||
        null;
      const phone = (v.phone ?? '').trim() || null;
      const genderRaw = (v.gender ?? '').trim().toUpperCase();
      const gender = VALID_GENDERS.has(genderRaw)
        ? (genderRaw as 'MALE' | 'FEMALE' | 'NON_BINARY' | 'PREFER_NOT_TO_SAY')
        : null;
      const dobRaw = (v.date_of_birth ?? v.dateofbirth ?? '').trim();
      const dateOfBirth =
        dobRaw && !Number.isNaN(Date.parse(dobRaw))
          ? new Date(`${dobRaw.slice(0, 10)}T00:00:00.000Z`)
          : null;

      if (
        !email ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        !firstName ||
        !lastName ||
        !admissionNumber ||
        !deptCode ||
        !Number.isInteger(admissionYearRaw) ||
        admissionYearRaw < 1980 ||
        admissionYearRaw > 2100
      ) {
        rowErrors.push({
          rowNumber: row.rowNumber,
          error: 'Missing or invalid required student columns',
        });
        continue;
      }

      const homeDepartmentId = deptByCode.get(deptCode);
      if (!homeDepartmentId) {
        rowErrors.push({
          rowNumber: row.rowNumber,
          field: 'department_code',
          error: `Unknown department code "${deptCode}"`,
        });
        continue;
      }
      if (allowedDepts && !allowedDepts.has(homeDepartmentId)) {
        rowErrors.push({
          rowNumber: row.rowNumber,
          field: 'department_code',
          error: `Department "${deptCode}" is outside your HOD scope`,
        });
        continue;
      }

      try {
        await this.prisma.runInTransaction(
          async (tx) => {
            await this.assertSubscriptionQuota(tx, job.institutionId, 'STUDENT', 1);

            const dupAdm = await tx.studentProfile.findFirst({
              where: {
                institutionId: job.institutionId,
                admissionNumber,
                deletedAt: null,
              },
            });
            if (dupAdm) {
              throw new Error(`Duplicate admissionNumber "${admissionNumber}"`);
            }

            if (universityPrn) {
              const dupPrn = await tx.studentProfile.findFirst({
                where: {
                  institutionId: job.institutionId,
                  universityPrn,
                  deletedAt: null,
                },
              });
              if (dupPrn) {
                throw new Error(`Duplicate universityPrn "${universityPrn}"`);
              }
            }

            const membership = await this.ensureProvisionedMembership(tx, {
              institutionId: job.institutionId,
              email,
              phone,
              firstName,
              lastName,
              role: 'STUDENT',
              profileType: 'STUDENT',
            });

            const student = await tx.studentProfile.create({
              data: {
                id: generateUuidV7(),
                institutionId: job.institutionId,
                membershipId: membership.id,
                homeDepartmentId,
                admissionNumber,
                universityPrn,
                admissionYear: admissionYearRaw,
                dateOfBirth,
                gender,
                academicStatus: 'ACTIVE',
              },
            });

            await this.auditLogs.record(
              {
                institutionId: job.institutionId,
                actorUserId: job.requestedByUserId,
                actorRole: 'PRINCIPAL',
                action: 'STUDENT_IMPORTED',
                entityType: 'StudentProfile',
                entityId: student.id,
                newValues: {
                  admissionNumber,
                  email,
                  asyncJobId: job.id,
                },
              },
              tx,
            );
          },
          { institutionId: job.institutionId, userId: job.requestedByUserId },
        );

        successCount += 1;
      } catch (err) {
        rowErrors.push({
          rowNumber: row.rowNumber,
          error: err instanceof Error ? err.message : 'Row import failed',
        });
      }
    }

    let outputFileAssetId: string | null = null;
    if (rowErrors.length > 0) {
      const errorCsvBuffer = buildCsvBuffer(
        ['rowNumber', 'field', 'error'],
        rowErrors.map((e) => ({
          rowNumber: e.rowNumber,
          field: e.field ?? '',
          error: e.error,
        })),
      );
      const errAssetId = generateUuidV7();
      const errKey = `institutions/${job.institutionId}/imports/${job.id}/errors_${errAssetId}.csv`;
      await this.storage.putObjectBuffer(errKey, errorCsvBuffer, 'text/csv');

      const now = new Date();
      await this.prisma.fileAsset.create({
        data: {
          id: errAssetId,
          institutionId: job.institutionId,
          uploadedByUserId: job.requestedByUserId,
          fileCategory: 'BULK_IMPORT',
          uploadStatus: 'UPLOADED',
          storageBucket: this.storage.bucket,
          storageKey: errKey,
          originalFilename: `student-import-errors-${job.id}.csv`,
          declaredMimeType: 'text/csv',
          detectedMimeType: 'text/csv',
          sizeBytes: BigInt(errorCsvBuffer.length),
          checksumSha256: sha256Hex(errorCsvBuffer.toString('utf8')),
          scanStatus: 'CLEAN',
          uploadedAt: now,
          scannedAt: now,
        },
      });
      outputFileAssetId = errAssetId;
    }

    const finalStatus =
      successCount === 0 && rowErrors.length > 0
        ? 'FAILED'
        : rowErrors.length > 0
          ? 'PARTIAL_SUCCESS'
          : 'COMPLETED';

    await this.prisma.asyncJobRecord.update({
      where: { id: job.id },
      data: {
        status: finalStatus,
        totalItems: rows.length,
        processedItems: successCount + rowErrors.length,
        errorCount: rowErrors.length,
        outputFileAssetId,
        completedAt: new Date(),
        errorSummary: {
          ...meta,
          stage: 'COMPLETED',
          successCount,
          errorCount: rowErrors.length,
          previewErrors: rowErrors.slice(0, 50),
        } as unknown as Prisma.InputJsonValue,
      },
    });
  }

  async executeStaffImportJob(asyncJobId: string): Promise<void> {
    const job = await this.prisma.asyncJobRecord.findUnique({
      where: { id: asyncJobId },
      include: { inputFile: true },
    });
    if (!job) {
      this.logger.warn(`Staff import job ${asyncJobId} not found`);
      return;
    }
    if (
      job.status === 'COMPLETED' ||
      job.status === 'PARTIAL_SUCCESS' ||
      job.status === 'FAILED'
    ) {
      return;
    }

    const meta = (job.errorSummary ?? {}) as {
      previewErrors?: CsvImportRowError[];
    };

    await this.prisma.asyncJobRecord.update({
      where: { id: job.id },
      data: { status: 'PROCESSING', startedAt: new Date() },
    });

    if (!job.inputFile) {
      await this.prisma.asyncJobRecord.update({
        where: { id: job.id },
        data: { status: 'FAILED', completedAt: new Date() },
      });
      return;
    }

    const csvBuffer = await this.storage.getObjectBuffer(job.inputFile.storageKey);
    const { rows } = parseCsvBuffer(csvBuffer);

    const departments = await this.prisma.department.findMany({
      where: { institutionId: job.institutionId, deletedAt: null },
      select: { id: true, code: true },
    });
    const deptByCode = new Map(
      departments.map((d) => [d.code.toUpperCase(), d.id]),
    );

    const rowErrors: CsvImportRowError[] = [];
    let successCount = 0;

    for (const row of rows) {
      const v = row.values;
      const email = (v.email ?? '').toLowerCase().trim();
      const firstName = (v.first_name ?? v.firstname ?? '').trim();
      const lastName = (v.last_name ?? v.lastname ?? '').trim();
      const employeeCode = (v.employee_code ?? v.employeecode ?? '')
        .trim()
        .toUpperCase();
      const designation = (v.designation ?? '').trim();
      const deptCode = (v.department_code ?? v.departmentcode ?? '')
        .trim()
        .toUpperCase();
      const roleRaw = (v.initial_role ?? v.role ?? 'TEACHER')
        .trim()
        .toUpperCase();
      const qualification = (v.qualification ?? '').trim() || null;
      const phone = (v.phone ?? '').trim() || null;
      const joiningRaw = (v.joining_date ?? v.joiningdate ?? '').trim();
      const joiningDate =
        joiningRaw && !Number.isNaN(Date.parse(joiningRaw))
          ? new Date(`${joiningRaw.slice(0, 10)}T00:00:00.000Z`)
          : null;

      if (
        !email ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        !firstName ||
        !lastName ||
        !employeeCode ||
        !designation ||
        !VALID_STAFF_ROLES.has(roleRaw)
      ) {
        rowErrors.push({
          rowNumber: row.rowNumber,
          error: 'Missing or invalid required staff columns',
        });
        continue;
      }

      const departmentId = deptCode ? deptByCode.get(deptCode) : null;
      if (deptCode && !departmentId) {
        rowErrors.push({
          rowNumber: row.rowNumber,
          field: 'department_code',
          error: `Unknown department code "${deptCode}"`,
        });
        continue;
      }

      try {
        await this.prisma.runInTransaction(
          async (tx) => {
            await this.assertSubscriptionQuota(tx, job.institutionId, 'STAFF', 1);

            const dupEmp = await tx.staffProfile.findFirst({
              where: {
                institutionId: job.institutionId,
                employeeCode,
                deletedAt: null,
              },
            });
            if (dupEmp) {
              throw new Error(`Duplicate employeeCode "${employeeCode}"`);
            }

            const roleEnum = roleRaw as 'TEACHER' | 'HOD' | 'PRINCIPAL';
            const membership = await this.ensureProvisionedMembership(tx, {
              institutionId: job.institutionId,
              email,
              phone,
              firstName,
              lastName,
              role: roleEnum,
              profileType: 'STAFF',
            });

            const staff = await tx.staffProfile.create({
              data: {
                id: generateUuidV7(),
                institutionId: job.institutionId,
                membershipId: membership.id,
                departmentId: departmentId ?? null,
                employeeCode,
                designation,
                qualification,
                joiningDate,
                employmentStatus: 'ACTIVE',
              },
            });

            await this.auditLogs.record(
              {
                institutionId: job.institutionId,
                actorUserId: job.requestedByUserId,
                actorRole: 'PRINCIPAL',
                action: 'STAFF_IMPORTED',
                entityType: 'StaffProfile',
                entityId: staff.id,
                newValues: { employeeCode, email, asyncJobId: job.id },
              },
              tx,
            );
          },
          { institutionId: job.institutionId, userId: job.requestedByUserId },
        );

        successCount += 1;
      } catch (err) {
        rowErrors.push({
          rowNumber: row.rowNumber,
          error: err instanceof Error ? err.message : 'Row import failed',
        });
      }
    }

    let outputFileAssetId: string | null = null;
    if (rowErrors.length > 0) {
      const errorCsvBuffer = buildCsvBuffer(
        ['rowNumber', 'field', 'error'],
        rowErrors.map((e) => ({
          rowNumber: e.rowNumber,
          field: e.field ?? '',
          error: e.error,
        })),
      );
      const errAssetId = generateUuidV7();
      const errKey = `institutions/${job.institutionId}/imports/${job.id}/staff_errors_${errAssetId}.csv`;
      await this.storage.putObjectBuffer(errKey, errorCsvBuffer, 'text/csv');

      const now = new Date();
      await this.prisma.fileAsset.create({
        data: {
          id: errAssetId,
          institutionId: job.institutionId,
          uploadedByUserId: job.requestedByUserId,
          fileCategory: 'BULK_IMPORT',
          uploadStatus: 'UPLOADED',
          storageBucket: this.storage.bucket,
          storageKey: errKey,
          originalFilename: `staff-import-errors-${job.id}.csv`,
          declaredMimeType: 'text/csv',
          detectedMimeType: 'text/csv',
          sizeBytes: BigInt(errorCsvBuffer.length),
          checksumSha256: sha256Hex(errorCsvBuffer.toString('utf8')),
          scanStatus: 'CLEAN',
          uploadedAt: now,
          scannedAt: now,
        },
      });
      outputFileAssetId = errAssetId;
    }

    const finalStatus =
      successCount === 0 && rowErrors.length > 0
        ? 'FAILED'
        : rowErrors.length > 0
          ? 'PARTIAL_SUCCESS'
          : 'COMPLETED';

    await this.prisma.asyncJobRecord.update({
      where: { id: job.id },
      data: {
        status: finalStatus,
        totalItems: rows.length,
        processedItems: successCount + rowErrors.length,
        errorCount: rowErrors.length,
        outputFileAssetId,
        completedAt: new Date(),
        errorSummary: {
          ...meta,
          stage: 'COMPLETED',
          successCount,
          errorCount: rowErrors.length,
          previewErrors: rowErrors.slice(0, 50),
        } as unknown as Prisma.InputJsonValue,
      },
    });
  }
}

@Module({
  imports: [AuditLogsModule],
  providers: [BulkImportService],
  exports: [BulkImportService],
})
export class BulkImportsModule {}
