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
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import type { Prisma } from '../../../../../../prisma/generated/client';
import { CurrentUser, RequirePermissions } from '../../../common/decorators';
import {
  PaginationQueryDto,
  buildPaginationMeta,
  resolveSortField,
} from '../../../common/dto/pagination-query.dto';
import { DomainException } from '../../../common/exceptions/domain.exception';
import { generateUuidV7 } from '../../../common/utils/uuid.util';
import { PrismaService } from '../../../infrastructure/database/prisma.module';
import {
  AuditLogsModule,
  AuditLogsService,
} from '../../governance/audit-logs/audit-logs.module';

export type GradingScaleType =
  | 'PERCENTAGE'
  | 'TEN_POINT_GPA'
  | 'FOUR_POINT_GPA'
  | 'PASS_FAIL';

export type RoundingModeType = 'HALF_UP' | 'CEIL' | 'FLOOR' | 'TRUNCATE';
export type SgpaFormulaType =
  | 'CREDIT_WEIGHTED_AVG'
  | 'SIMPLE_AVG'
  | 'PASS_FAIL_ONLY';
export type SgpaDenominatorType = 'ATTEMPTED_CREDITS' | 'EARNED_CREDITS';

export class GradeBandDto {
  @ApiProperty({ example: 'A+' })
  @IsString()
  @MinLength(1)
  @MaxLength(10)
  grade!: string;

  @ApiProperty({ example: 80 })
  @IsNumber()
  @Min(0)
  @Max(100)
  minPercentage!: number;

  @ApiProperty({ example: 89.99 })
  @IsNumber()
  @Min(0)
  @Max(100)
  maxPercentage!: number;

  @ApiProperty({ example: 9 })
  @IsNumber()
  @Min(0)
  @Max(100)
  gradePoints!: number;

  @ApiProperty({ example: true })
  @IsBoolean()
  isPassing!: boolean;

  @ApiPropertyOptional({ example: 'Very Good' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  label?: string;
}

export class AggregationConfigDto {
  @ApiPropertyOptional({
    enum: ['CREDIT_WEIGHTED_AVG', 'SIMPLE_AVG', 'PASS_FAIL_ONLY'],
    default: 'CREDIT_WEIGHTED_AVG',
  })
  @IsOptional()
  @IsEnum(['CREDIT_WEIGHTED_AVG', 'SIMPLE_AVG', 'PASS_FAIL_ONLY'])
  sgpaFormulaType?: SgpaFormulaType;

  @ApiPropertyOptional({
    enum: ['HALF_UP', 'CEIL', 'FLOOR', 'TRUNCATE'],
    default: 'HALF_UP',
  })
  @IsOptional()
  @IsEnum(['HALF_UP', 'CEIL', 'FLOOR', 'TRUNCATE'])
  roundingMode?: RoundingModeType;

  @ApiPropertyOptional({ default: 2 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(4)
  roundingPrecision?: number;

  @ApiPropertyOptional({ default: 2 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(4)
  gpaPrecision?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  requireMandatoryComponentsPass?: boolean;

  @ApiPropertyOptional({ default: 'F' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(10)
  failGradeLabel?: string;

  @ApiPropertyOptional({ default: 'AB' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(10)
  absentGradeLabel?: string;

  @ApiPropertyOptional({ default: 4 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(50)
  atktMaxBacklogs?: number;

  @ApiPropertyOptional({
    enum: ['ATTEMPTED_CREDITS', 'EARNED_CREDITS'],
    default: 'ATTEMPTED_CREDITS',
  })
  @IsOptional()
  @IsEnum(['ATTEMPTED_CREDITS', 'EARNED_CREDITS'])
  sgpaDenominator?: SgpaDenominatorType;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(20)
  graceMarksCap?: number;
}

export class NormalizedAggregationConfig {
  sgpaFormulaType!: SgpaFormulaType;
  roundingMode!: RoundingModeType;
  roundingPrecision!: number;
  gpaPrecision!: number;
  requireMandatoryComponentsPass!: boolean;
  failGradeLabel!: string;
  absentGradeLabel!: string;
  atktMaxBacklogs!: number;
  sgpaDenominator!: SgpaDenominatorType;
  graceMarksCap!: number;
}

export class ListGradingSchemesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: ['PERCENTAGE', 'TEN_POINT_GPA', 'FOUR_POINT_GPA', 'PASS_FAIL'],
  })
  @IsOptional()
  @IsEnum(['PERCENTAGE', 'TEN_POINT_GPA', 'FOUR_POINT_GPA', 'PASS_FAIL'])
  scaleType?: GradingScaleType;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  isFormulaValidated?: boolean;
}

export class CreateGradingSchemeDto {
  @ApiProperty({ example: 'ENG-10PT-2026' })
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  code!: string;

  @ApiProperty({ example: 'Engineering 10-Point CBCS Grading' })
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @ApiProperty({
    enum: ['PERCENTAGE', 'TEN_POINT_GPA', 'FOUR_POINT_GPA', 'PASS_FAIL'],
  })
  @IsEnum(['PERCENTAGE', 'TEN_POINT_GPA', 'FOUR_POINT_GPA', 'PASS_FAIL'])
  scaleType!: GradingScaleType;

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  maxGradePoints?: number | null;

  @ApiPropertyOptional({ default: 40 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  passingPercentage?: number;

  @ApiProperty({ type: () => [GradeBandDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => GradeBandDto)
  gradeBands!: GradeBandDto[];

  @ApiPropertyOptional({ type: () => AggregationConfigDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => AggregationConfigDto)
  aggregationConfig?: AggregationConfigDto;

  @ApiProperty({ example: '2026-07-01' })
  @IsDateString()
  effectiveFrom!: string;

  @ApiPropertyOptional({ example: '2030-06-30' })
  @IsOptional()
  @IsDateString()
  effectiveTo?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateNewGradingVersionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name?: string;

  @ApiPropertyOptional({
    enum: ['PERCENTAGE', 'TEN_POINT_GPA', 'FOUR_POINT_GPA', 'PASS_FAIL'],
  })
  @IsOptional()
  @IsEnum(['PERCENTAGE', 'TEN_POINT_GPA', 'FOUR_POINT_GPA', 'PASS_FAIL'])
  scaleType?: GradingScaleType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  maxGradePoints?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  passingPercentage?: number;

  @ApiPropertyOptional({ type: () => [GradeBandDto] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => GradeBandDto)
  gradeBands?: GradeBandDto[];

  @ApiPropertyOptional({ type: () => AggregationConfigDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => AggregationConfigDto)
  aggregationConfig?: AggregationConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  effectiveFrom?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  effectiveTo?: string | null;
}

export class SimulateComponentInputDto {
  @ApiProperty({ example: 60 })
  @IsNumber()
  @Min(0.01)
  maxMarks!: number;

  @ApiPropertyOptional({ example: 24 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  minPassingMarks?: number;

  @ApiPropertyOptional({ example: 60 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  weightPercentage?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isMandatoryToPass?: boolean;

  @ApiPropertyOptional({ example: 42 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  marksObtained?: number | null;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isAbsent?: boolean;
}

export class SimulateGradingDto {
  @ApiPropertyOptional({ example: 74 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  percentage?: number;

  @ApiPropertyOptional({ example: 74 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  marksObtained?: number;

  @ApiPropertyOptional({ example: 100 })
  @IsOptional()
  @IsNumber()
  @Min(0.01)
  maxMarks?: number;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isAbsent?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  mandatoryComponentFailed?: boolean;

  @ApiPropertyOptional({ type: () => [SimulateComponentInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SimulateComponentInputDto)
  componentStatuses?: SimulateComponentInputDto[];
}

export class ValidateFormulaDto {
  @ApiPropertyOptional({
    example: 'Verified by Academic Council for 2026-27 CBCS regulation',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export interface EvaluatedSubjectOutcome {
  isAbsent: boolean;
  resultStatus: 'PASS' | 'FAIL' | 'ABSENT';
  rawPercentage: number | null;
  roundedPercentage: number | null;
  totalMarksObtained: number | null;
  totalMaxMarks: number | null;
  grade: string;
  gradePoints: number;
  isPassing: boolean;
  mandatoryFailed: boolean;
}

export interface TermSubjectInput {
  credits: number;
  gradePoints: number | null;
  resultStatus: 'PASS' | 'FAIL' | 'ABSENT' | 'WITHHELD' | 'EXEMPTED';
}

export interface ComputedTermOutcome {
  totalCreditsAttempted: number;
  totalCreditsEarned: number;
  sgpa: number | null;
  backlogsCount: number;
  termResultStatus: 'PENDING' | 'PASS' | 'ATKT' | 'FAIL' | 'WITHHELD';
}

function parseBands(raw: unknown): GradeBandDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((item) => ({
    grade: String((item as Record<string, unknown>).grade ?? '').trim(),
    minPercentage: Number((item as Record<string, unknown>).minPercentage),
    maxPercentage: Number((item as Record<string, unknown>).maxPercentage),
    gradePoints: Number((item as Record<string, unknown>).gradePoints),
    isPassing: Boolean((item as Record<string, unknown>).isPassing),
    label: (item as Record<string, unknown>).label
      ? String((item as Record<string, unknown>).label)
      : undefined,
  }));
}

function normalizeAggregationConfig(
  scaleType: GradingScaleType,
  raw?: Partial<AggregationConfigDto> | Record<string, unknown> | null,
): NormalizedAggregationConfig {
  const input = (raw ?? {}) as Record<string, unknown>;
  const defaultFormula: SgpaFormulaType =
    scaleType === 'PASS_FAIL' ? 'PASS_FAIL_ONLY' : 'CREDIT_WEIGHTED_AVG';
  const sgpaFormulaType =
    (input.sgpaFormulaType as SgpaFormulaType) ?? defaultFormula;
  const roundingMode = (input.roundingMode as RoundingModeType) ?? 'HALF_UP';
  const roundingPrecision =
    typeof input.roundingPrecision === 'number' ? input.roundingPrecision : 2;
  const gpaPrecision =
    typeof input.gpaPrecision === 'number' ? input.gpaPrecision : 2;
  const requireMandatoryComponentsPass =
    typeof input.requireMandatoryComponentsPass === 'boolean'
      ? input.requireMandatoryComponentsPass
      : true;
  const failGradeLabel =
    typeof input.failGradeLabel === 'string' && input.failGradeLabel.trim()
      ? input.failGradeLabel.trim()
      : 'F';
  const absentGradeLabel =
    typeof input.absentGradeLabel === 'string' && input.absentGradeLabel.trim()
      ? input.absentGradeLabel.trim()
      : 'AB';
  const atktMaxBacklogs =
    typeof input.atktMaxBacklogs === 'number' ? input.atktMaxBacklogs : 4;
  const sgpaDenominator =
    (input.sgpaDenominator as SgpaDenominatorType) ?? 'ATTEMPTED_CREDITS';
  const graceMarksCap =
    typeof input.graceMarksCap === 'number' ? input.graceMarksCap : 0;

  return {
    sgpaFormulaType,
    roundingMode,
    roundingPrecision,
    gpaPrecision,
    requireMandatoryComponentsPass,
    failGradeLabel,
    absentGradeLabel,
    atktMaxBacklogs,
    sgpaDenominator,
    graceMarksCap,
  };
}

export function roundWithMode(
  value: number,
  precision: number,
  mode: RoundingModeType,
): number {
  const factor = Math.pow(10, precision);
  const scaled = value * factor;
  let roundedScaled: number;
  switch (mode) {
    case 'CEIL':
      roundedScaled = Math.ceil(scaled - 1e-9);
      break;
    case 'FLOOR':
      roundedScaled = Math.floor(scaled + 1e-9);
      break;
    case 'TRUNCATE':
      roundedScaled = Math.trunc(scaled);
      break;
    case 'HALF_UP':
    default:
      roundedScaled = Math.round(scaled + 1e-9);
      break;
  }
  return Number((roundedScaled / factor).toFixed(precision));
}

function serializeGradingScheme(s: any) {
  return {
    id: s.id,
    institutionId: s.institutionId,
    code: s.code,
    name: s.name,
    version: s.version,
    scaleType: s.scaleType,
    maxGradePoints:
      s.maxGradePoints !== null && s.maxGradePoints !== undefined
        ? Number(s.maxGradePoints)
        : null,
    passingPercentage: Number(s.passingPercentage),
    gradeBands: s.gradeBands,
    aggregationConfig: s.aggregationConfig,
    isFormulaValidated: s.isFormulaValidated,
    formulaValidatedByUserId: s.formulaValidatedByUserId,
    formulaValidatedAt: s.formulaValidatedAt,
    formulaValidationNotes: s.formulaValidationNotes,
    effectiveFrom: s.effectiveFrom,
    effectiveTo: s.effectiveTo,
    isActive: s.isActive,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  };
}

@Injectable()
export class GradingService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditLogsService) private readonly auditLogs: AuditLogsService,
  ) {}

  validateSchemeConfiguration(params: {
    scaleType: GradingScaleType;
    maxGradePoints: number | null;
    passingPercentage: number;
    gradeBands: GradeBandDto[];
    aggregationConfig: NormalizedAggregationConfig;
  }) {
    const {
      scaleType,
      maxGradePoints,
      passingPercentage,
      gradeBands,
      aggregationConfig,
    } = params;

    if (passingPercentage < 0 || passingPercentage > 100) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'passingPercentage must be between 0 and 100',
      );
    }

    if (scaleType === 'TEN_POINT_GPA') {
      if (maxGradePoints === null || maxGradePoints <= 0 || maxGradePoints > 10) {
        throw new DomainException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCodes.BUSINESS_RULE_VIOLATION,
          'maxGradePoints for TEN_POINT_GPA must be within (0, 10]',
        );
      }
    } else if (scaleType === 'FOUR_POINT_GPA') {
      if (maxGradePoints === null || maxGradePoints <= 0 || maxGradePoints > 4) {
        throw new DomainException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCodes.BUSINESS_RULE_VIOLATION,
          'maxGradePoints for FOUR_POINT_GPA must be within (0, 4]',
        );
      }
    }

    if (
      scaleType === 'PASS_FAIL' &&
      aggregationConfig.sgpaFormulaType !== 'PASS_FAIL_ONLY'
    ) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'PASS_FAIL scale must use PASS_FAIL_ONLY sgpaFormulaType',
      );
    }

    if (gradeBands.length < 1) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'At least one grade band is required',
      );
    }

    const seenGrades = new Set<string>();
    const normalizedBands = gradeBands.map((b) => {
      const grade = b.grade.trim();
      if (!grade) {
        throw new DomainException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCodes.BUSINESS_RULE_VIOLATION,
          'Grade band label cannot be empty',
        );
      }
      if (seenGrades.has(grade.toUpperCase())) {
        throw new DomainException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCodes.BUSINESS_RULE_VIOLATION,
          `Duplicate grade band label "${grade}"`,
          [{
            field: 'gradeBands',
            code: 'DUPLICATE_GRADE_LABEL',
            message: `Duplicate grade band label "${grade}"`,
          }],
        );
      }
      seenGrades.add(grade.toUpperCase());

      if (
        b.minPercentage < 0 ||
        b.maxPercentage > 100 ||
        b.minPercentage > b.maxPercentage
      ) {
        throw new DomainException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCodes.BUSINESS_RULE_VIOLATION,
          `Invalid percentage interval [${b.minPercentage}, ${b.maxPercentage}] for grade "${grade}"`,
          [{
            field: 'gradeBands',
            code: 'INVALID_BAND_RANGE',
            message: `Invalid percentage interval [${b.minPercentage}, ${b.maxPercentage}] for grade "${grade}"`,
          }],
        );
      }

      if (
        maxGradePoints !== null &&
        maxGradePoints !== undefined &&
        b.gradePoints > maxGradePoints
      ) {
        throw new DomainException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCodes.BUSINESS_RULE_VIOLATION,
          `gradePoints (${b.gradePoints}) exceeds maxGradePoints (${maxGradePoints}) for grade "${grade}"`,
          [{
            field: 'gradeBands',
            code: 'GRADE_POINTS_EXCEED_MAX',
            message: `gradePoints (${b.gradePoints}) exceeds maxGradePoints (${maxGradePoints}) for grade "${grade}"`,
          }],
        );
      }

      if (b.isPassing && b.maxPercentage < passingPercentage) {
        throw new DomainException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCodes.BUSINESS_RULE_VIOLATION,
          `Passing grade band "${grade}" cannot sit completely below passingPercentage (${passingPercentage})`,
          [{
            field: 'gradeBands',
            code: 'PASSING_BAND_BELOW_PASS_THRESHOLD',
            message: `Passing grade band "${grade}" cannot sit completely below passingPercentage (${passingPercentage})`,
          }],
        );
      }

      return { ...b, grade };
    });

    const sorted = [...normalizedBands].sort((a, b) =>
      a.minPercentage !== b.minPercentage
        ? a.minPercentage - b.minPercentage
        : a.maxPercentage - b.maxPercentage,
    );

    if (sorted[0]!.minPercentage > 0) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'Grade bands must cover starting from 0%',
        [{
          field: 'gradeBands',
          code: 'BAND_COVERAGE_GAP',
          message: 'Grade bands must cover the 0% to 100% range without leading/trailing gaps',
        }],
      );
    }
    if (sorted[sorted.length - 1]!.maxPercentage < 100) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'Grade bands must cover up to 100%',
        [{
          field: 'gradeBands',
          code: 'BAND_COVERAGE_GAP',
          message: 'Grade bands must cover the 0% to 100% range without leading/trailing gaps',
        }],
      );
    }

    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1]!;
      const curr = sorted[i]!;
      if (curr.minPercentage <= prev.maxPercentage) {
        throw new DomainException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCodes.BUSINESS_RULE_VIOLATION,
          `Overlapping grade bands between "${prev.grade}" [${prev.minPercentage}, ${prev.maxPercentage}] and "${curr.grade}" [${curr.minPercentage}, ${curr.maxPercentage}]`,
          [{
            field: 'gradeBands',
            code: 'OVERLAPPING_BANDS',
            message: `Overlapping grade bands between "${prev.grade}" and "${curr.grade}"`,
          }],
        );
      }
      const gap = curr.minPercentage - prev.maxPercentage;
      if (gap > 1.0001) {
        throw new DomainException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCodes.BUSINESS_RULE_VIOLATION,
          `Coverage gap of ${gap.toFixed(2)}% between "${prev.grade}" (ends ${prev.maxPercentage}) and "${curr.grade}" (starts ${curr.minPercentage})`,
          [{
            field: 'gradeBands',
            code: 'BAND_COVERAGE_GAP',
            message: `Coverage gap between "${prev.grade}" and "${curr.grade}"`,
          }],
        );
      }
    }

    return sorted;
  }

  evaluateSubjectPerformance(
    scheme: {
      scaleType: string;
      passingPercentage: unknown;
      gradeBands: unknown;
      aggregationConfig: unknown;
    },
    input: {
      percentage?: number | null;
      marksObtained?: number | null;
      maxMarks?: number | null;
      isAbsent?: boolean;
      mandatoryComponentFailed?: boolean;
      componentStatuses?: Array<{
        maxMarks: number;
        minPassingMarks?: number;
        weightPercentage?: number;
        isMandatoryToPass?: boolean;
        marksObtained?: number | null;
        isAbsent?: boolean;
      }>;
    },
  ): EvaluatedSubjectOutcome {
    const scaleType = scheme.scaleType as GradingScaleType;
    const passingPercentage = Number(scheme.passingPercentage);
    const cfg = normalizeAggregationConfig(
      scaleType,
      scheme.aggregationConfig as Record<string, unknown>,
    );
    const bands = parseBands(scheme.gradeBands).sort(
      (a, b) => a.minPercentage - b.minPercentage,
    );

    if (input.isAbsent) {
      return {
        isAbsent: true,
        resultStatus: 'ABSENT',
        rawPercentage: null,
        roundedPercentage: null,
        totalMarksObtained: null,
        totalMaxMarks: input.maxMarks ?? null,
        grade: cfg.absentGradeLabel,
        gradePoints: 0,
        isPassing: false,
        mandatoryFailed: true,
      };
    }

    let rawPct: number;
    let totalMarksObtained: number | null = null;
    let totalMaxMarks: number | null = null;
    let mandatoryFailed = Boolean(input.mandatoryComponentFailed);

    if (input.componentStatuses && input.componentStatuses.length > 0) {
      const comps = input.componentStatuses;
      const allAbsent = comps.every((c) => Boolean(c.isAbsent));
      if (allAbsent) {
        const sumMax = comps.reduce((acc, c) => acc + c.maxMarks, 0);
        return {
          isAbsent: true,
          resultStatus: 'ABSENT',
          rawPercentage: null,
          roundedPercentage: null,
          totalMarksObtained: null,
          totalMaxMarks: Number(sumMax.toFixed(2)),
          grade: cfg.absentGradeLabel,
          gradePoints: 0,
          isPassing: false,
          mandatoryFailed: true,
        };
      }

      let rawObtainedSum = 0;
      let rawMaxSum = 0;
      let weightedScoreSum = 0;
      let totalWeightSum = 0;

      for (const comp of comps) {
        const compMarks = comp.isAbsent ? 0 : (comp.marksObtained ?? 0);
        if (!comp.isAbsent && compMarks > comp.maxMarks) {
          throw new DomainException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            ErrorCodes.MARKS_EXCEED_MAX,
            `Component marksObtained (${compMarks}) exceeds maxMarks (${comp.maxMarks})`,
          );
        }

        rawObtainedSum += compMarks;
        rawMaxSum += comp.maxMarks;

        const isMandatory = comp.isMandatoryToPass ?? true;
        const minPass = comp.minPassingMarks ?? 0;
        if (isMandatory && (comp.isAbsent || compMarks < minPass)) {
          mandatoryFailed = true;
        }

        const w = comp.weightPercentage ?? 100;
        totalWeightSum += w;
        weightedScoreSum += (compMarks / comp.maxMarks) * w;
      }

      totalMarksObtained = Number(rawObtainedSum.toFixed(2));
      totalMaxMarks = Number(rawMaxSum.toFixed(2));
      if (totalWeightSum > 0) {
        rawPct = (weightedScoreSum / totalWeightSum) * 100;
      } else {
        rawPct = rawMaxSum > 0 ? (rawObtainedSum / rawMaxSum) * 100 : 0;
      }
    } else if (typeof input.percentage === 'number') {
      rawPct = input.percentage;
    } else if (
      typeof input.marksObtained === 'number' &&
      typeof input.maxMarks === 'number' &&
      input.maxMarks > 0
    ) {
      if (input.marksObtained > input.maxMarks) {
        throw new DomainException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCodes.MARKS_EXCEED_MAX,
          `marksObtained (${input.marksObtained}) exceeds maxMarks (${input.maxMarks})`,
        );
      }
      totalMarksObtained = Number(input.marksObtained.toFixed(2));
      totalMaxMarks = Number(input.maxMarks.toFixed(2));
      rawPct = (input.marksObtained / input.maxMarks) * 100;
    } else {
      throw new DomainException(
        HttpStatus.BAD_REQUEST,
        ErrorCodes.VALIDATION_ERROR,
        'Provide percentage, marksObtained + maxMarks, or componentStatuses to evaluate grading',
      );
    }

    const clampedRaw = Math.max(0, Math.min(100, rawPct));
    const roundedPercentage = roundWithMode(
      clampedRaw,
      cfg.roundingPrecision,
      cfg.roundingMode,
    );

    const exactMatch = bands.find(
      (b) =>
        roundedPercentage >= b.minPercentage &&
        roundedPercentage <= b.maxPercentage,
    );
    const boundaryMatch =
      exactMatch ??
      bands.find((b, idx) => {
        const next = bands[idx + 1];
        return (
          roundedPercentage >= b.minPercentage &&
          (!next || roundedPercentage < next.minPercentage)
        );
      }) ??
      bands[0];

    const mandatoryGateFailed =
      cfg.requireMandatoryComponentsPass && mandatoryFailed;
    const isPassing =
      roundedPercentage >= passingPercentage &&
      !mandatoryGateFailed &&
      Boolean(boundaryMatch?.isPassing);

    if (!isPassing) {
      const failBand = bands.find((b) => !b.isPassing);
      return {
        isAbsent: false,
        resultStatus: 'FAIL',
        rawPercentage: Number(clampedRaw.toFixed(2)),
        roundedPercentage,
        totalMarksObtained,
        totalMaxMarks,
        grade: failBand?.grade ?? cfg.failGradeLabel,
        gradePoints: 0,
        isPassing: false,
        mandatoryFailed,
      };
    }

    return {
      isAbsent: false,
      resultStatus: 'PASS',
      rawPercentage: Number(clampedRaw.toFixed(2)),
      roundedPercentage,
      totalMarksObtained,
      totalMaxMarks,
      grade: boundaryMatch ? boundaryMatch.grade : 'P',
      gradePoints: boundaryMatch ? boundaryMatch.gradePoints : 0,
      isPassing: true,
      mandatoryFailed,
    };
  }

  computeTermGpa(
    scheme: {
      scaleType: string;
      isFormulaValidated: boolean;
      aggregationConfig: unknown;
    },
    subjects: TermSubjectInput[],
  ): ComputedTermOutcome {
    if (!scheme.isFormulaValidated) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.GRADING_FORMULA_NOT_VALIDATED,
        'Grading scheme formula has not been validated by an authorized Principal',
      );
    }

    const scaleType = scheme.scaleType as GradingScaleType;
    const cfg = normalizeAggregationConfig(
      scaleType,
      scheme.aggregationConfig as Record<string, unknown>,
    );

    if (subjects.some((s) => s.resultStatus === 'WITHHELD')) {
      return {
        totalCreditsAttempted: Number(
          subjects.reduce((acc, s) => acc + s.credits, 0).toFixed(2),
        ),
        totalCreditsEarned: 0,
        sgpa: null,
        backlogsCount: subjects.filter(
          (s) => s.resultStatus === 'FAIL' || s.resultStatus === 'ABSENT',
        ).length,
        termResultStatus: 'WITHHELD',
      };
    }

    let totalCreditsAttempted = 0;
    let totalCreditsEarned = 0;
    let weightedPointsSum = 0;
    let simplePointsSum = 0;
    let gradedSubjectCount = 0;
    let backlogsCount = 0;

    for (const subj of subjects) {
      if (subj.resultStatus === 'EXEMPTED') {
        continue;
      }
      totalCreditsAttempted += subj.credits;
      if (subj.resultStatus === 'PASS') {
        totalCreditsEarned += subj.credits;
      } else {
        backlogsCount += 1;
      }
      const gp = subj.gradePoints ?? 0;
      weightedPointsSum += subj.credits * gp;
      simplePointsSum += gp;
      gradedSubjectCount += 1;
    }

    let sgpa: number | null = null;
    if (
      cfg.sgpaFormulaType === 'CREDIT_WEIGHTED_AVG' &&
      scaleType !== 'PASS_FAIL' &&
      scaleType !== 'PERCENTAGE'
    ) {
      const denom =
        cfg.sgpaDenominator === 'EARNED_CREDITS'
          ? totalCreditsEarned
          : totalCreditsAttempted;
      sgpa =
        denom > 0
          ? roundWithMode(
              weightedPointsSum / denom,
              cfg.gpaPrecision,
              cfg.roundingMode,
            )
          : 0;
    } else if (
      cfg.sgpaFormulaType === 'SIMPLE_AVG' &&
      scaleType !== 'PASS_FAIL' &&
      scaleType !== 'PERCENTAGE'
    ) {
      sgpa =
        gradedSubjectCount > 0
          ? roundWithMode(
              simplePointsSum / gradedSubjectCount,
              cfg.gpaPrecision,
              cfg.roundingMode,
            )
          : 0;
    }

    const termResultStatus =
      backlogsCount === 0
        ? 'PASS'
        : backlogsCount <= cfg.atktMaxBacklogs
          ? 'ATKT'
          : 'FAIL';

    return {
      totalCreditsAttempted: Number(totalCreditsAttempted.toFixed(2)),
      totalCreditsEarned: Number(totalCreditsEarned.toFixed(2)),
      sgpa,
      backlogsCount,
      termResultStatus,
    };
  }

  async list(institutionId: string, query: ListGradingSchemesQueryDto) {
    const where: Prisma.GradingSchemeWhereInput = {
      institutionId,
      ...(query.scaleType ? { scaleType: query.scaleType } : {}),
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(query.isFormulaValidated !== undefined
        ? { isFormulaValidated: query.isFormulaValidated }
        : {}),
      ...(query.search
        ? {
            OR: [
              { code: { contains: query.search, mode: 'insensitive' } },
              { name: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const sortBy = resolveSortField(
      query.sortBy,
      ['code', 'name', 'version', 'effectiveFrom', 'createdAt'],
      'createdAt',
    );
    const sortOrder = query.sortOrder ?? 'desc';

    const [items, total] = await Promise.all([
      this.prisma.gradingScheme.findMany({
        where,
        orderBy: [{ [sortBy]: sortOrder }, { version: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.gradingScheme.count({ where }),
    ]);

    return {
      items: items.map(serializeGradingScheme),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getById(institutionId: string, id: string) {
    const scheme = await this.prisma.gradingScheme.findFirst({
      where: { institutionId, id },
    });
    if (!scheme) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Grading scheme not found',
      );
    }
    return serializeGradingScheme(scheme);
  }

  async create(actor: AuthenticatedActor, dto: CreateGradingSchemeDto) {
    const institutionId = actor.activeInstitutionId!;
    const code = dto.code.trim().toUpperCase();

    const existing = await this.prisma.gradingScheme.findFirst({
      where: { institutionId, code, version: 1 },
    });
    if (existing) {
      throw new DomainException(
        HttpStatus.CONFLICT,
        ErrorCodes.DUPLICATE_IDENTIFIER,
        `Grading scheme code "${code}" version 1 already exists`,
      );
    }

    const effectiveFrom = new Date(dto.effectiveFrom);
    const effectiveTo = dto.effectiveTo ? new Date(dto.effectiveTo) : null;
    if (effectiveTo && effectiveTo <= effectiveFrom) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'effectiveTo must be after effectiveFrom',
      );
    }

    const passingPercentage = dto.passingPercentage ?? 40;
    const maxGradePoints =
      dto.maxGradePoints !== undefined
        ? dto.maxGradePoints
        : dto.scaleType === 'TEN_POINT_GPA'
          ? 10
          : dto.scaleType === 'FOUR_POINT_GPA'
            ? 4
            : null;
    const normalizedConfig = normalizeAggregationConfig(
      dto.scaleType,
      dto.aggregationConfig,
    );
    const sortedBands = this.validateSchemeConfiguration({
      scaleType: dto.scaleType,
      maxGradePoints,
      passingPercentage,
      gradeBands: dto.gradeBands,
      aggregationConfig: normalizedConfig,
    });

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.gradingScheme.create({
        data: {
          id: generateUuidV7(),
          institutionId,
          code,
          name: dto.name.trim(),
          version: 1,
          scaleType: dto.scaleType,
          maxGradePoints,
          passingPercentage,
          gradeBands: sortedBands as unknown as Prisma.InputJsonValue,
          aggregationConfig:
            normalizedConfig as unknown as Prisma.InputJsonValue,
          isFormulaValidated: false,
          effectiveFrom,
          effectiveTo,
          isActive: dto.isActive ?? true,
        },
      });

      await this.auditLogs.record(
        {
          actorUserId: actor.userId,
          institutionId,
          actorRole: actor.roles[0] ?? null,
          action: 'GRADING_SCHEME_CREATED',
          entityType: 'GradingScheme',
          entityId: row.id,
          newValues: { code, version: 1, scaleType: dto.scaleType },
        },
        tx,
      );

      return row;
    });

    return serializeGradingScheme(created);
  }

  async createNewVersion(
    actor: AuthenticatedActor,
    id: string,
    dto: CreateNewGradingVersionDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const source = await this.prisma.gradingScheme.findFirst({
      where: { institutionId, id },
    });
    if (!source) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Grading scheme not found',
      );
    }

    const latest = await this.prisma.gradingScheme.findFirst({
      where: { institutionId, code: source.code },
      orderBy: { version: 'desc' },
    });
    const nextVersion = (latest?.version ?? source.version) + 1;

    const scaleType = (dto.scaleType ?? source.scaleType) as GradingScaleType;
    const passingPercentage =
      dto.passingPercentage ?? Number(source.passingPercentage);
    const maxGradePoints =
      dto.maxGradePoints !== undefined
        ? dto.maxGradePoints
        : source.maxGradePoints !== null
          ? Number(source.maxGradePoints)
          : null;
    const rawBands = dto.gradeBands ?? parseBands(source.gradeBands);
    const mergedCfgInput = {
      ...(source.aggregationConfig as Record<string, unknown>),
      ...(dto.aggregationConfig ?? {}),
    };
    const normalizedConfig = normalizeAggregationConfig(
      scaleType,
      mergedCfgInput,
    );
    const sortedBands = this.validateSchemeConfiguration({
      scaleType,
      maxGradePoints,
      passingPercentage,
      gradeBands: rawBands,
      aggregationConfig: normalizedConfig,
    });

    const effectiveFrom = dto.effectiveFrom
      ? new Date(dto.effectiveFrom)
      : source.effectiveFrom;
    const effectiveTo =
      dto.effectiveTo === null
        ? null
        : dto.effectiveTo
          ? new Date(dto.effectiveTo)
          : source.effectiveTo;
    if (effectiveTo && effectiveTo <= effectiveFrom) {
      throw new DomainException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCodes.BUSINESS_RULE_VIOLATION,
        'effectiveTo must be after effectiveFrom',
      );
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.gradingScheme.create({
        data: {
          id: generateUuidV7(),
          institutionId,
          code: source.code,
          name: dto.name?.trim() ?? source.name,
          version: nextVersion,
          scaleType,
          maxGradePoints,
          passingPercentage,
          gradeBands: sortedBands as unknown as Prisma.InputJsonValue,
          aggregationConfig:
            normalizedConfig as unknown as Prisma.InputJsonValue,
          isFormulaValidated: false,
          formulaValidatedByUserId: null,
          formulaValidatedAt: null,
          formulaValidationNotes: null,
          effectiveFrom,
          effectiveTo,
          isActive: true,
        },
      });

      await this.auditLogs.record(
        {
          actorUserId: actor.userId,
          institutionId,
          actorRole: actor.roles[0] ?? null,
          action: 'GRADING_SCHEME_VERSION_CREATED',
          entityType: 'GradingScheme',
          entityId: row.id,
          newValues: {
            sourceId: source.id,
            code: row.code,
            version: nextVersion,
            isFormulaValidated: false,
          },
        },
        tx,
      );

      return row;
    });

    return serializeGradingScheme(created);
  }

  async deactivate(actor: AuthenticatedActor, id: string) {
    const institutionId = actor.activeInstitutionId!;
    const existing = await this.prisma.gradingScheme.findFirst({
      where: { institutionId, id },
    });
    if (!existing) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Grading scheme not found',
      );
    }
    if (!existing.isActive) {
      throw new DomainException(
        HttpStatus.CONFLICT,
        ErrorCodes.CONFLICT_STATE,
        'Grading scheme is already deactivated',
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.gradingScheme.update({
        where: { id: existing.id },
        data: { isActive: false },
      });
      await this.auditLogs.record(
        {
          actorUserId: actor.userId,
          institutionId,
          actorRole: actor.roles[0] ?? null,
          action: 'GRADING_SCHEME_DEACTIVATED',
          entityType: 'GradingScheme',
          entityId: row.id,
          oldValues: { isActive: true },
          newValues: { isActive: false },
        },
        tx,
      );
      return row;
    });

    return serializeGradingScheme(updated);
  }

  async simulate(
    institutionId: string,
    id: string,
    dto: SimulateGradingDto,
  ) {
    const scheme = await this.prisma.gradingScheme.findFirst({
      where: { institutionId, id },
    });
    if (!scheme) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Grading scheme not found',
      );
    }

    const evaluation = this.evaluateSubjectPerformance(scheme, dto);
    return {
      schemeId: scheme.id,
      code: scheme.code,
      version: scheme.version,
      isFormulaValidated: scheme.isFormulaValidated,
      ...evaluation,
    };
  }

  async validateFormula(
    actor: AuthenticatedActor,
    id: string,
    dto: ValidateFormulaDto,
  ) {
    const institutionId = actor.activeInstitutionId!;
    const scheme = await this.prisma.gradingScheme.findFirst({
      where: { institutionId, id },
    });
    if (!scheme) {
      throw new DomainException(
        HttpStatus.NOT_FOUND,
        ErrorCodes.RESOURCE_NOT_FOUND,
        'Grading scheme not found',
      );
    }
    if (!scheme.isActive) {
      throw new DomainException(
        HttpStatus.CONFLICT,
        ErrorCodes.CONFLICT_STATE,
        'Cannot validate formula on an inactive grading scheme',
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { id: actor.userId },
      select: { mfaEnabled: true },
    });
    if (user?.mfaEnabled) {
      const session = await this.prisma.authSession.findUnique({
        where: { id: actor.sessionId },
        select: { mfaVerifiedAt: true },
      });
      const verifiedRecently =
        session?.mfaVerifiedAt &&
        Date.now() - session.mfaVerifiedAt.getTime() <= 15 * 60 * 1000;
      if (!verifiedRecently) {
        throw new DomainException(
          HttpStatus.FORBIDDEN,
          ErrorCodes.MFA_STEP_UP_REQUIRED,
          'Recent MFA verification is required to sign off grading formulas',
        );
      }
    }

    const scaleType = scheme.scaleType as GradingScaleType;
    const normalizedConfig = normalizeAggregationConfig(
      scaleType,
      scheme.aggregationConfig as Record<string, unknown>,
    );
    const sortedBands = this.validateSchemeConfiguration({
      scaleType,
      maxGradePoints:
        scheme.maxGradePoints !== null ? Number(scheme.maxGradePoints) : null,
      passingPercentage: Number(scheme.passingPercentage),
      gradeBands: parseBands(scheme.gradeBands),
      aggregationConfig: normalizedConfig,
    });

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.gradingScheme.update({
        where: { id: scheme.id },
        data: {
          gradeBands: sortedBands as unknown as Prisma.InputJsonValue,
          aggregationConfig:
            normalizedConfig as unknown as Prisma.InputJsonValue,
          isFormulaValidated: true,
          formulaValidatedByUserId: actor.userId,
          formulaValidatedAt: now,
          formulaValidationNotes: dto.notes?.trim() ?? null,
        },
      });

      await this.auditLogs.record(
        {
          actorUserId: actor.userId,
          institutionId,
          actorRole: actor.roles[0] ?? null,
          action: 'GRADING_SCHEME_FORMULA_VALIDATED',
          entityType: 'GradingScheme',
          entityId: row.id,
          newValues: {
            code: row.code,
            version: row.version,
            isFormulaValidated: true,
            formulaValidatedByUserId: actor.userId,
            formulaValidationNotes: row.formulaValidationNotes,
          },
        },
        tx,
      );

      return row;
    });

    return serializeGradingScheme(updated);
  }
}

@ApiTags('Grading Schemes')
@ApiBearerAuth()
@Controller('grading-schemes')
export class GradingController {
  constructor(
    @Inject(GradingService) private readonly gradingService: GradingService,
  ) {}

  @Get()
  @RequirePermissions(PERMISSIONS.GRADING_SCHEME_READ)
  @ApiOperation({ summary: 'List institutional grading schemes' })
  list(
    @CurrentUser() actor: AuthenticatedActor,
    @Query() query: ListGradingSchemesQueryDto,
  ) {
    return this.gradingService.list(actor.activeInstitutionId!, query);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.GRADING_SCHEME_READ)
  @ApiOperation({ summary: 'Get grading scheme details' })
  getById(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.gradingService.getById(actor.activeInstitutionId!, id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.GRADING_SCHEME_MANAGE)
  @ApiOperation({ summary: 'Create grading scheme (unvalidated v1)' })
  create(
    @CurrentUser() actor: AuthenticatedActor,
    @Body() dto: CreateGradingSchemeDto,
  ) {
    return this.gradingService.create(actor, dto);
  }

  @Post(':id/new-version')
  @RequirePermissions(PERMISSIONS.GRADING_SCHEME_MANAGE)
  @ApiOperation({
    summary:
      'Create immutable next version of grading scheme (requires fresh formula validation)',
  })
  createNewVersion(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CreateNewGradingVersionDto,
  ) {
    return this.gradingService.createNewVersion(actor, id, dto);
  }

  @Patch(':id/deactivate')
  @RequirePermissions(PERMISSIONS.GRADING_SCHEME_MANAGE)
  @ApiOperation({ summary: 'Deactivate grading scheme' })
  deactivate(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.gradingService.deactivate(actor, id);
  }

  @Post(':id/simulate')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.GRADING_SCHEME_READ)
  @ApiOperation({
    summary: 'Simulate grade and pass/fail outcome safely using scheme rules',
  })
  simulate(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: SimulateGradingDto,
  ) {
    return this.gradingService.simulate(actor.activeInstitutionId!, id, dto);
  }

  @Post(':id/validate-formula')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.GRADING_SCHEME_VALIDATE_FORMULA)
  @ApiOperation({
    summary: 'Principal formal sign-off on grading scheme bands and formula',
  })
  validateFormula(
    @CurrentUser() actor: AuthenticatedActor,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ValidateFormulaDto,
  ) {
    return this.gradingService.validateFormula(actor, id, dto);
  }
}

@Module({
  imports: [AuditLogsModule],
  controllers: [GradingController],
  providers: [GradingService],
  exports: [GradingService],
})
export class GradingModule {}
