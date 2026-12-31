import { HttpStatus } from '@nestjs/common';
import { ErrorCodes } from '@scaams/constants';
import type { AuthenticatedActor } from '@scaams/shared-types';
import { DomainException } from '../exceptions/domain.exception';

/**
 * Enforces institution-wide (PRINCIPAL) or department-scoped (HOD) write
 * authority against one or more candidate department IDs.
 */
export function assertDepartmentScope(
  actor: AuthenticatedActor,
  departmentIds: Array<string | null | undefined>,
  message = 'Operation exceeds your headed department authority',
): void {
  if (actor.roles.includes('PRINCIPAL')) {
    return;
  }
  if (!actor.roles.includes('HOD')) {
    throw new DomainException(
      HttpStatus.FORBIDDEN,
      ErrorCodes.FORBIDDEN_ROLE,
      'Principal or department HOD authority required',
    );
  }
  const allowed = departmentIds.some(
    (deptId) => !!deptId && actor.headedDepartmentIds.includes(deptId),
  );
  if (!allowed) {
    throw new DomainException(
      HttpStatus.FORBIDDEN,
      ErrorCodes.FORBIDDEN_SCOPE,
      message,
    );
  }
}
