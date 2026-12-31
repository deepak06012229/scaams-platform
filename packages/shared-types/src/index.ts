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

export interface AuthUserSummary {
  id: string;
  email: string | null;
  firstName: string;
  lastName: string;
  mustChangePassword: boolean;
  mfaEnabled: boolean;
}

export interface MembershipInstitutionSummary {
  membershipId: string;
  institutionId: string;
  institutionCode: string;
  institutionName: string;
  roles: InstitutionRoleName[];
}

export interface WebLoginSessionPayload {
  mfaRequired: false;
  user: AuthUserSummary;
  activeInstitutionId: string | null;
  memberships: MembershipInstitutionSummary[];
  roles: InstitutionRoleName[];
  platformRoles: PlatformRoleName[];
  permissions: PermissionKey[];
  csrfToken: string;
  sessionId: string;
  expiresAt: string;
}

export interface MfaPendingLoginPayload {
  mfaRequired: true;
  mfaChallengeToken: string;
  expiresAt: string;
}

export type WebLoginResponsePayload = WebLoginSessionPayload | MfaPendingLoginPayload;

export interface CurrentUserMePayload {
  id: string;
  email: string | null;
  phone: string | null;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  status: string;
  emailVerifiedAt: string | null;
  mfaEnabled: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  activeInstitutionId: string | null;
  membershipId: string | null;
  staffProfileId: string | null;
  studentProfileId: string | null;
  headedDepartmentIds: string[];
  roles: InstitutionRoleName[];
  platformRoles: PlatformRoleName[];
  permissions: PermissionKey[];
  memberships: Array<{
    membershipId: string;
    status: string;
    institution: {
      id: string;
      code: string;
      name: string;
      status: string;
      subdomain: string;
    };
    roles: InstitutionRoleName[];
  }>;
}

export interface PaginatedItemsPayload<T> {
  items: T[];
  meta: PaginationMeta;
}
