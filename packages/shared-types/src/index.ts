import type {
  ErrorCode,
  InstitutionRoleName,
  PermissionKey,
  PlatformRoleName,
} from '@scaams/constants';

export type ClientPlatformName = 'WEB' | 'ANDROID' | 'IOS';

export interface ResponseMeta {
  timestamp: string;
  requestId: string;
  path?: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta: ResponseMeta & {
    pagination?: PaginationMeta;
    nextCursor?: string | null;
  };
}

export interface ApiErrorDetail {
  field?: string;
  code?: string;
  message: string;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: ErrorCode | string;
    message: string;
    details?: ApiErrorDetail[];
  };
  meta: ResponseMeta;
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

export interface AuthenticatedActor {
  userId: string;
  email: string | null;
  sessionId: string;
  tokenFamilyId: string;
  platform: ClientPlatformName;
  activeInstitutionId: string | null;
  membershipId: string | null;
  roles: InstitutionRoleName[];
  platformRoles: PlatformRoleName[];
  permissions: PermissionKey[];
  headedDepartmentIds: string[];
  staffProfileId: string | null;
  studentProfileId: string | null;
  mfaVerified: boolean;
  tokenVersion: number;
}

export interface HealthDependencyStatus {
  status: 'up' | 'down' | 'disabled';
  latencyMs?: number;
  detail?: string;
}

export interface HealthReadinessPayload {
  status: 'ok' | 'degraded';
  service: string;
  environment: string;
  timestamp: string;
  dependencies: {
    postgres: HealthDependencyStatus;
    redis: HealthDependencyStatus;
    storage: HealthDependencyStatus;
  };
}

export interface OutboxDispatchPayload<T = Record<string, unknown>> {
  outboxEventId: string;
  institutionId: string | null;
  aggregateType: string;
  aggregateId: string;
  eventType: string;
  idempotencyKey: string;
  payload: T;
}
