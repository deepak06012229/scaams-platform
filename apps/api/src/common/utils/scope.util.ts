import { HttpStatus } from '@nestjs/common';
import { ErrorCodes } from '@scaams/constants';
import type { AuthenticatedActor } from '@scaams/shared-types';
import { DomainException } from '../exceptions/domain.exception';
import type {
  PrismaService,
  TransactionClient,
} from '../../infrastructure/database/prisma.module';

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

/**
 * Verifies Principal, offering/class Department HOD, or actively assigned
 * SubjectTeacher staff authority on a SubjectOffering.
 */
export async function assertOfferingStaffScope(
  db: PrismaService | TransactionClient,
  actor: AuthenticatedActor,
  subjectOfferingId: string,
  message = 'Subject offering is outside your teaching or department authority',
) {
  const institutionId = actor.activeInstitutionId!;
  const offering = await db.subjectOffering.findFirst({
    where: { id: subjectOfferingId, institutionId },
    include: {
      subject: {
        select: { id: true, code: true, name: true, departmentId: true },
      },
      academicClass: { select: { id: true, departmentId: true } },
    },
  });
  if (!offering) {
    throw new DomainException(
      HttpStatus.NOT_FOUND,
      ErrorCodes.RESOURCE_NOT_FOUND,
      'Subject offering not found',
    );
  }

  if (actor.roles.includes('PRINCIPAL')) {
    return offering;
  }

  if (actor.roles.includes('HOD')) {
    const depts = [
      offering.subject.departmentId,
      offering.academicClass?.departmentId,
    ].filter((d): d is string => !!d);
    if (depts.some((d) => actor.headedDepartmentIds.includes(d))) {
      return offering;
    }
  }

  if (actor.roles.includes('TEACHER') && actor.staffProfileId) {
    const assigned = await db.subjectTeacher.findFirst({
      where: {
        institutionId,
        subjectOfferingId: offering.id,
        staffProfileId: actor.staffProfileId,
        isActive: true,
        unassignedAt: null,
      },
    });
    if (assigned) {
      return offering;
    }
  }

  throw new DomainException(
    HttpStatus.FORBIDDEN,
    ErrorCodes.FORBIDDEN_SCOPE,
    message,
  );
}
