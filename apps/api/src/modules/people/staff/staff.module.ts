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
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorCodes, PERMISSIONS, QUEUES } from '@scaams/constants';
import type { AuthenticatedActor } from '@scaams/shared-types';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import type { Response } from 'express';
import type { Prisma } from '../../../../../../prisma/generated/client';
import { CurrentUser, RequirePermissions } from '../../../common/decorators';
import {
  PaginationQueryDto,
  buildPaginationMeta,
  resolveSortField,
} from '../../../common/dto/pagination-query.dto';
import { DomainException } from '../../../common/exceptions/domain.exception';
import { sha256Hex } from '../../../common/utils/crypto.util';
import { parseCsvBuffer } from '../../../common/utils/csv.util';
import { generateUuidV7 } from '../../../common/utils/uuid.util';
import { PrismaService } from '../../../infrastructure/database/prisma.module';
import { OutboxWriterService } from '../../../infrastructure/outbox/outbox.module';
import { StorageService } from '../../../infrastructure/storage/storage.module';
import {
  AuditLogsModule,
  AuditLogsService,
} from '../../governance/audit-logs/audit-logs.module';
import {
  BulkImportService,
  BulkImportsModule,
  type CsvImportRowError,
} from '../bulk-imports/bulk-imports.module';
import type { UploadedCsvFile } from '../students/students.module';

export class ListStaffQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiPropertyOptional({
    enum: ['ACTIVE', 'ON_LEAVE', 'RESIGNED', 'RETIRED', 'SUSPENDED'],
  })
  @IsOptional()
  @IsEnum(['ACTIVE', 'ON_LEAVE', 'RESIGNED', 'RETIRED', 'SUSPENDED'])
  employmentStatus?:
    | 'ACTIVE'
    | 'ON_LEAVE'
    | 'RESIGNED'
    | 'RETIRED'
    | 'SUSPENDED';

  @ApiPropertyOptional({ enum: ['TEACHER', 'HOD', 'PRINCIPAL'] })
  @IsOptional()
  @IsEnum(['TEACHER', 'HOD', 'PRINCIPAL'])
  role?: 'TEACHER' | 'HOD' | 'PRINCIPAL';
}

export class CreateStaffDto {
  @ApiProperty({ example: 'prof.deshmukh@college.edu' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  email!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(20)
  phone?: string;

  @ApiProperty({ example: 'Suresh' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  firstName!: string;

  @ApiProperty({ example: 'Deshmukh' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  lastName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiProperty({ example: 'EMP-2026-01' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  employeeCode!: string;

  @ApiProperty({ example: 'Associate Professor' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  designation!: string;

  @ApiPropertyOptional({ example: 'Ph.D. Computer Science' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  qualification?: string;

  @ApiPropertyOptional({ example: '2026-07-01' })
  @IsOptional()
  @IsDateString()
  joiningDate?: string;

  @ApiProperty({ enum: ['TEACHER', 'HOD', 'PRINCIPAL'] })
  @IsEnum(['TEACHER', 'HOD', 'PRINCIPAL'])
  initialRole!: 'TEACHER' | 'HOD' | 'PRINCIPAL';
}

export class UpdateStaffDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  departmentId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  designation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  qualification?: string | null;

  @ApiPropertyOptional({ example: '2026-07-01' })
  @IsOptional()
  @IsDateString()
  joiningDate?: string | null;
}

export class UpdateStaffStatusDto {
  @ApiProperty({
    enum: ['ACTIVE', 'ON_LEAVE', 'RESIGNED', 'RETIRED', 'SUSPENDED'],
  })
  @IsEnum(['ACTIVE', 'ON_LEAVE', 'RESIGNED', 'RETIRED', 'SUSPENDED'])
  employmentStatus!:
    | 'ACTIVE'
    | 'ON_LEAVE'
    | 'RESIGNED'
    | 'RETIRED'
    | 'SUSPENDED';

  @ApiProperty({ example: 'Transferred or on sabbatical' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(5)
  @MaxLength(400)
  reason!: string;
}

export class StaffImportDto {
  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @Transform(({ obj, key }: { obj: Record<string, unknown>; key: string }) => {
    const raw = obj[key];
    if (raw === undefined || raw === null || raw === '') return undefined;
    if (raw === true || raw === 'true' || raw === '1') return true;
    if (raw === false || raw === 'false' || raw === '0') return false;
    return raw;
  })
  @IsBoolean()
  dryRun?: boolean;
}

const STAFF_SORT_FIELDS = [
  'employeeCode',
  'designation',
  'employmentStatus',
  'createdAt',
] as const;

const STAFF_INCLUDE = {
  department: { select: { id: true, code: true, name: true } },
  headedDepartments: {
    where: { deletedAt: null },
    select: { id: true, code: true, name: true },
  },
  membership: {
    select: {
      id: true,
      status: true,
      roles: { where: { isActive: true }, select: { id: true, role: true } },
      user: {
        select: {
          id: true,
          email: true,
          phone: true,
          firstName: true,
          lastName: true,
          status: true,
        },
      },
    },
  },
} as const;

@Injectable()
export class StaffService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(StorageService) private readonly storage: StorageService,
    @Inject(OutboxWriterService) private readonly outbox: OutboxWriterService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
    @Inject(BulkImportService) private readonly bulkImports: BulkImportService,
  ) {}

  async list(institutionId: string, query: ListStaffQueryDto) {
    const skip = (query.page - 1) * query.limit;
    const sortBy = resolveSortField(
      query.sortBy,
      STAFF_SORT_FIELDS,
      'employeeCode',
    );

    const where: Prisma.StaffProfileWhereInput = {
      institutionId,
      deletedAt: null,
      ...(query.departmentId ? { departmentId: query.departmentId } : {}),
      ...(query.employmentStatus
        ? { employmentStatus: query.employmentStatus }
        : {}),
      ...(query.role
        ? {
            membership: {
              roles: { some: { role: query.role, isActive: true } },
            },
          }
        : {}),
      ...(query.search
        ? {
            OR: [
              { employeeCode: { contains: query.search, mode: 'insensitive' } },
              { designation: { contains: query.search, mode: 'insensitive' } },
              {
                membership: {
                  user: {
                    OR: [
                      { firstName: { contains: query.search, mode: 'insensitive' } },
                      { lastName: { contains: query.search, mode: 'insensitive' } },
                      { email: { contains: query.search, mode: 'insensitive' } },
                    ],
                  },
                },
              },
            ],
          }
        : {}),
    };

    const [items, totalItems] = await Promise.all([
      this.prisma.staffProfile.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { [sortBy]: query.sortOrder },
        include: STAFF_INCLUDE,
      }),
      this.prisma.staffProfile.count({ where }),
    ]);

    return {
      items,
      pagination: buildPaginationMeta(query.page, query.limit, totalItems),
    };
  }

  async getById(actor: AuthenticatedActor, staffId: string) {
    const institutionId = actor.activeInstitutionId!;
    const staff = await this.prisma.staffProfile.findFirst({
      where: { id: staffId, institutionId, deletedAt: null },
      include: STAFF_INCLUDE,
    });
    if (!staff) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Staff profile not found',
      );
    }

    const isPrincipal = actor.roles.includes('PRINCIPAL');
    const isSelf = actor.staffProfileId === staff.id;
    const isDeptHod =
      actor.roles.includes('HOD') &&
      !!staff.departmentId &&
      actor.headedDepartmentIds.includes(staff.departmentId);

    if (!isPrincipal && !isSelf && !isDeptHod) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_SCOPE,
        'Staff profile is outside your permitted visibility scope',
      );
    }
    return staff;
  }

  async create(actor: AuthenticatedActor, dto: CreateStaffDto) {
    if (!actor.roles.includes('PRINCIPAL')) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_ROLE,
        'Only Principal can create staff profiles',
      );
    }
    const institutionId = actor.activeInstitutionId!;

    return this.prisma.runInTransaction(
      async (tx) => {
        await this.bulkImports.assertSubscriptionQuota(
          tx,
          institutionId,
          'STAFF',
          1,
        );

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

        const dupEmp = await tx.staffProfile.findFirst({
          where: {
            institutionId,
            employeeCode: dto.employeeCode,
            deletedAt: null,
          },
        });
        if (dupEmp) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.DUPLICATE_IDENTIFIER,
            `Employee code "${dto.employeeCode}" already exists`,
          );
        }

        const membership = await this.bulkImports.ensureProvisionedMembership(
          tx,
          {
            institutionId,
            email: dto.email,
            phone: dto.phone ?? null,
            firstName: dto.firstName,
            lastName: dto.lastName,
            role: dto.initialRole,
            profileType: 'STAFF',
          },
        );

        const created = await tx.staffProfile.create({
          data: {
            id: generateUuidV7(),
            institutionId,
            membershipId: membership.id,
            departmentId: dto.departmentId ?? null,
            employeeCode: dto.employeeCode,
            designation: dto.designation,
            qualification: dto.qualification?.trim() ?? null,
            joiningDate: dto.joiningDate
              ? new Date(`${dto.joiningDate.slice(0, 10)}T00:00:00.000Z`)
              : null,
            employmentStatus: 'ACTIVE',
          },
          include: STAFF_INCLUDE,
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: 'PRINCIPAL',
            action: 'STAFF_CREATED',
            entityType: 'StaffProfile',
            entityId: created.id,
            newValues: {
              employeeCode: created.employeeCode,
              initialRole: dto.initialRole,
              email: dto.email,
            },
          },
          tx,
        );

        return created;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async update(
    actor: AuthenticatedActor,
    staffId: string,
    dto: UpdateStaffDto,
  ) {
    if (!actor.roles.includes('PRINCIPAL')) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_ROLE,
        'Only Principal can update staff profile details',
      );
    }
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.staffProfile.findFirst({
          where: { id: staffId, institutionId, deletedAt: null },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Staff profile not found',
          );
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

        const updated = await tx.staffProfile.update({
          where: { id: staffId },
          data: {
            ...(dto.departmentId !== undefined
              ? { departmentId: dto.departmentId }
              : {}),
            ...(dto.designation !== undefined
              ? { designation: dto.designation }
              : {}),
            ...(dto.qualification !== undefined
              ? {
                  qualification:
                    dto.qualification === null ? null : dto.qualification.trim(),
                }
              : {}),
            ...(dto.joiningDate !== undefined
              ? {
                  joiningDate:
                    dto.joiningDate === null
                      ? null
                      : new Date(`${dto.joiningDate.slice(0, 10)}T00:00:00.000Z`),
                }
              : {}),
          },
          include: STAFF_INCLUDE,
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: 'PRINCIPAL',
            action: 'STAFF_UPDATED',
            entityType: 'StaffProfile',
            entityId: staffId,
            oldValues: {
              departmentId: existing.departmentId,
              designation: existing.designation,
            },
            newValues: {
              departmentId: updated.departmentId,
              designation: updated.designation,
            },
          },
          tx,
        );

        return updated;
      },
      { institutionId, userId: actor.userId },
    );
  }

  async updateStatus(
    actor: AuthenticatedActor,
    staffId: string,
    dto: UpdateStaffStatusDto,
  ) {
    if (!actor.roles.includes('PRINCIPAL')) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_ROLE,
        'Only Principal can change staff employment status',
      );
    }
    const institutionId = actor.activeInstitutionId!;
    return this.prisma.runInTransaction(
      async (tx) => {
        const existing = await tx.staffProfile.findFirst({
          where: { id: staffId, institutionId, deletedAt: null },
          include: {
            headedDepartments: {
              where: { deletedAt: null },
              select: { id: true, code: true, name: true },
            },
          },
        });
        if (!existing) {
          throw new DomainException(
            HttpStatus.NOT_FOUND,
            ErrorCodes.RESOURCE_NOT_FOUND,
            'Staff profile not found',
          );
        }

        const isActiveHod = existing.headedDepartments.length > 0;
        const blockingStatuses = new Set(['RESIGNED', 'RETIRED', 'SUSPENDED']);
        if (isActiveHod && blockingStatuses.has(dto.employmentStatus)) {
          throw new DomainException(
            HttpStatus.CONFLICT,
            ErrorCodes.CONFLICT_STATE,
            `Reassign HOD for department(s) (${existing.headedDepartments.map((d) => d.code).join(', ')}) before setting status to ${dto.employmentStatus}`,
          );
        }

        const updated = await tx.staffProfile.update({
          where: { id: staffId },
          data: { employmentStatus: dto.employmentStatus },
          include: STAFF_INCLUDE,
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: 'PRINCIPAL',
            action: 'STAFF_STATUS_CHANGED',
            entityType: 'StaffProfile',
            entityId: staffId,
            oldValues: { employmentStatus: existing.employmentStatus },
            newValues: {
              employmentStatus: dto.employmentStatus,
              reason: dto.reason,
            },
          },
          tx,
        );

        const warnings: string[] = [];
        if (isActiveHod && dto.employmentStatus === 'ON_LEAVE') {
          warnings.push(
            `Staff member is currently assigned as active HOD for ${existing.headedDepartments.map((d) => d.code).join(', ')}`,
          );
        }

        return { ...updated, warnings };
      },
      { institutionId, userId: actor.userId },
    );
  }

  async importCsv(
    actor: AuthenticatedActor,
    file: UploadedCsvFile | undefined,
    dto: StaffImportDto,
  ) {
    if (!actor.roles.includes('PRINCIPAL')) {
      throw new DomainException(
        HttpStatus.FORBIDDEN,
        ErrorCodes.FORBIDDEN_ROLE,
        'Only Principal can bulk import staff',
      );
    }
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new DomainException(
        HttpStatus.BAD_REQUEST,
        ErrorCodes.VALIDATION_ERROR,
        'Non-empty CSV file upload is required',
      );
    }

    const { headers, rows } = parseCsvBuffer(file.buffer);
    const headerSet = new Set(headers);
    const required = ['email', 'first_name', 'last_name', 'employee_code', 'designation'];
    if (
      rows.length === 0 ||
      !required.every((c) => headerSet.has(c) || headerSet.has(c.replace(/_/g, '')))
    ) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'Staff CSV must contain non-empty rows and columns: email, first_name, last_name, employee_code, designation',
      );
    }

    const institutionId = actor.activeInstitutionId!;
    const [departments, existingStaff] = await Promise.all([
      this.prisma.department.findMany({
        where: { institutionId, deletedAt: null },
        select: { id: true, code: true },
      }),
      this.prisma.staffProfile.findMany({
        where: { institutionId, deletedAt: null },
        select: { employeeCode: true },
      }),
    ]);

    const deptSet = new Set(departments.map((d) => d.code.toUpperCase()));
    const existingCodes = new Set(
      existingStaff.map((s) => s.employeeCode.toUpperCase()),
    );
    const seenCodes = new Set<string>();
    const previewErrors: CsvImportRowError[] = [];
    let validRows = 0;

    for (const row of rows) {
      const v = row.values;
      const email = (v.email ?? '').toLowerCase().trim();
      const firstName = (v.first_name ?? v.firstname ?? '').trim();
      const lastName = (v.last_name ?? v.lastname ?? '').trim();
      const code = (v.employee_code ?? v.employeecode ?? '').trim().toUpperCase();
      const designation = (v.designation ?? '').trim();
      const deptCode = (v.department_code ?? v.departmentcode ?? '')
        .trim()
        .toUpperCase();

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        previewErrors.push({ rowNumber: row.rowNumber, field: 'email', error: 'Invalid email' });
        continue;
      }
      if (!firstName || !lastName || !designation || !code) {
        previewErrors.push({ rowNumber: row.rowNumber, error: 'Missing required staff field' });
        continue;
      }
      if (deptCode && !deptSet.has(deptCode)) {
        previewErrors.push({ rowNumber: row.rowNumber, field: 'department_code', error: `Unknown department "${deptCode}"` });
        continue;
      }
      if (existingCodes.has(code) || seenCodes.has(code)) {
        previewErrors.push({ rowNumber: row.rowNumber, field: 'employee_code', error: `Duplicate employeeCode "${code}"` });
        continue;
      }
      seenCodes.add(code);
      validRows += 1;
    }

    await this.bulkImports.assertSubscriptionQuota(
      this.prisma,
      institutionId,
      'STAFF',
      validRows,
    );

    if (dto.dryRun === true) {
      return {
        statusCode: HttpStatus.OK,
        data: {
          dryRun: true,
          totalRows: rows.length,
          validRows,
          errorRows: rows.length - validRows,
          previewErrors: previewErrors.slice(0, 50),
        },
      };
    }

    const jobId = generateUuidV7();
    const assetId = generateUuidV7();
    const key = `institutions/${institutionId}/imports/${jobId}/${file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    await this.storage.putObjectBuffer(key, file.buffer, 'text/csv');

    const now = new Date();
    const checksumSha256 = sha256Hex(file.buffer.toString('utf8'));

    await this.prisma.runInTransaction(
      async (tx) => {
        await tx.fileAsset.create({
          data: {
            id: assetId,
            institutionId,
            uploadedByUserId: actor.userId,
            fileCategory: 'BULK_IMPORT',
            uploadStatus: 'UPLOADED',
            storageBucket: this.storage.bucket,
            storageKey: key,
            originalFilename: file.originalname,
            declaredMimeType: file.mimetype || 'text/csv',
            detectedMimeType: 'text/csv',
            sizeBytes: BigInt(file.buffer.length),
            checksumSha256,
            scanStatus: 'CLEAN',
            uploadedAt: now,
            scannedAt: now,
          },
        });

        await tx.asyncJobRecord.create({
          data: {
            id: jobId,
            institutionId,
            requestedByUserId: actor.userId,
            jobType: 'STAFF_CSV_IMPORT',
            status: 'QUEUED',
            totalItems: rows.length,
            processedItems: 0,
            errorCount: rows.length - validRows,
            inputFileAssetId: assetId,
            errorSummary: {
              stage: 'COMMITTED',
              validRows,
              errorRows: rows.length - validRows,
              previewErrors: previewErrors.slice(0, 50),
            } as unknown as Prisma.InputJsonValue,
          },
        });

        await this.outbox.enqueue(tx, {
          institutionId,
          aggregateType: 'AsyncJobRecord',
          aggregateId: jobId,
          eventType: 'bulk_import.staff',
          queueName: QUEUES.BULK_IMPORTS,
          idempotencyKey: `bulk_import.staff:${jobId}`,
          payload: { asyncJobId: jobId, institutionId },
        });

        await this.auditLogs.record(
          {
            institutionId,
            actorUserId: actor.userId,
            actorRole: 'PRINCIPAL',
            action: 'STAFF_IMPORT_COMMITTED',
            entityType: 'AsyncJobRecord',
            entityId: jobId,
            newValues: { totalRows: rows.length, validRows },
          },
          tx,
        );
      },
      { institutionId, userId: actor.userId },
    );

    return {
      statusCode: HttpStatus.ACCEPTED,
      data: {
        asyncJobId: jobId,
        status: 'QUEUED' as const,
      },
    };
  }
}

@ApiTags('Staff')
@ApiBearerAuth()
@Controller('staff')
export class StaffController {
  constructor(
    @Inject(StaffService) private readonly service: StaffService,
  ) {}

  @Get()
  @RequirePermissions(PERMISSIONS.STAFF_READ)
  @ApiOperation({ summary: 'List institutional staff directory' })
  list(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListStaffQueryDto,
  ) {
    return this.service.list(actor.activeInstitutionId!, query);
  }

  @Post('import')
  @RequirePermissions(PERMISSIONS.STAFF_MANAGE)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Bulk CSV staff import (<= 5MB, dryRun or BullMQ)' })
  async importCsv(
    @CurrentUser() actor: AuthenticatedActor,
    @UploadedFile() file: UploadedCsvFile | undefined,
    @Body() dto: StaffImportDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.service.importCsv(actor, file, dto);
    res.status(result.statusCode);
    return result.data;
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.STAFF_READ)
  @ApiOperation({ summary: 'Get staff profile & active roles' })
  getById(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.getById(actor, id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.STAFF_MANAGE)
  @ApiOperation({ summary: 'Create staff profile, membership, and role (Principal only)' })
  create(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateStaffDto,
  ) {
    return this.service.create(actor, dto);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.STAFF_MANAGE)
  @ApiOperation({ summary: 'Update staff profile details (Principal only)' })
  update(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateStaffDto,
  ) {
    return this.service.update(actor, id, dto);
  }

  @Patch(':id/status')
  @RequirePermissions(PERMISSIONS.STAFF_MANAGE)
  @ApiOperation({
    summary:
      'Change staff employment status (blocks destructive deactivation of active HOD)',
  })
  updateStatus(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateStaffStatusDto,
  ) {
    return this.service.updateStatus(actor, id, dto);
  }
}

@Module({
  imports: [AuditLogsModule, BulkImportsModule],
  controllers: [StaffController],
  providers: [StaffService],
  exports: [StaffService],
})
export class StaffModule {}
