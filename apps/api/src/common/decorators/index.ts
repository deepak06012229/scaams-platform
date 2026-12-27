import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { PermissionKey, PlatformRoleName } from '@scaams/constants';
import type { AuthenticatedActor } from '@scaams/shared-types';

export const IS_PUBLIC_KEY = 'scaams:isPublic';
export const IS_PLATFORM_ROUTE_KEY = 'scaams:isPlatformRoute';
export const INSTITUTION_OPTIONAL_KEY = 'scaams:institutionOptional';
export const SKIP_ENVELOPE_KEY = 'scaams:skipEnvelope';
export const REQUIRED_PERMISSIONS_KEY = 'scaams:permissions';
export const REQUIRED_PLATFORM_ROLES_KEY = 'scaams:platformRoles';
export const REQUIRE_INSTITUTION_KEY = 'scaams:requireInstitution';
export const REQUIRE_MFA_STEP_UP_KEY = 'scaams:requireMfaStepUp';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const PlatformRoute = () => SetMetadata(IS_PLATFORM_ROUTE_KEY, true);
export const InstitutionOptional = () =>
  SetMetadata(INSTITUTION_OPTIONAL_KEY, true);
export const SkipEnvelope = () => SetMetadata(SKIP_ENVELOPE_KEY, true);

export const RequirePermissions = (...permissions: PermissionKey[]) =>
  SetMetadata(REQUIRED_PERMISSIONS_KEY, permissions);

export const RequirePlatformRole = (...roles: PlatformRoleName[]) =>
  SetMetadata(REQUIRED_PLATFORM_ROLES_KEY, roles);

export const RequireActiveInstitution = () =>
  SetMetadata(REQUIRE_INSTITUTION_KEY, true);

export const RequireMfaStepUp = () =>
  SetMetadata(REQUIRE_MFA_STEP_UP_KEY, true);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedActor | undefined => {
    const request = ctx
      .switchToHttp()
      .getRequest<{ user?: AuthenticatedActor }>();
    return request.user;
  },
);

export const ActiveInstitution = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string | null => {
    const request = ctx
      .switchToHttp()
      .getRequest<{ user?: AuthenticatedActor }>();
    return request.user?.activeInstitutionId ?? null;
  },
);
