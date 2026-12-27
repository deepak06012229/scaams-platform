import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable } from '@nestjs/common';

export interface RequestContextStore {
  requestId: string;
  userId?: string | null;
  activeInstitutionId?: string | null;
  membershipId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  bypassTenantScope?: boolean;
}

export const requestContextStorage = new AsyncLocalStorage<RequestContextStore>();

export function getRequestContext(): RequestContextStore | undefined {
  return requestContextStorage.getStore();
}

@Injectable()
export class TenantContextService {
  getStore(): RequestContextStore | undefined {
    return requestContextStorage.getStore();
  }

  getRequestId(): string {
    return requestContextStorage.getStore()?.requestId ?? 'system';
  }

  getActiveInstitutionId(): string | null {
    return requestContextStorage.getStore()?.activeInstitutionId ?? null;
  }

  isTenantScopeBypassed(): boolean {
    return requestContextStorage.getStore()?.bypassTenantScope === true;
  }

  runWithInstitution<T>(institutionId: string | null, fn: () => T): T {
    const current = requestContextStorage.getStore();
    return requestContextStorage.run(
      {
        requestId: current?.requestId ?? 'system',
        userId: current?.userId ?? null,
        membershipId: current?.membershipId ?? null,
        ipAddress: current?.ipAddress ?? null,
        userAgent: current?.userAgent ?? null,
        activeInstitutionId: institutionId,
        bypassTenantScope: false,
      },
      fn,
    );
  }

  runWithSystemBypass<T>(fn: () => T): T {
    const current = requestContextStorage.getStore();
    return requestContextStorage.run(
      {
        requestId: current?.requestId ?? 'system',
        userId: current?.userId ?? null,
        membershipId: current?.membershipId ?? null,
        ipAddress: current?.ipAddress ?? null,
        userAgent: current?.userAgent ?? null,
        activeInstitutionId: null,
        bypassTenantScope: true,
      },
      fn,
    );
  }
}
