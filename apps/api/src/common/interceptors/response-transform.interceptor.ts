import {
  CallHandler,
  ExecutionContext,
  Inject,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { ApiSuccessResponse, PaginationMeta } from '@scaams/shared-types';
import type { Request } from 'express';
import { Observable, map } from 'rxjs';
import { SKIP_ENVELOPE_KEY } from '../decorators';

interface PaginatedPayload {
  items: unknown[];
  pagination?: PaginationMeta;
  nextCursor?: string | null;
}

function isPaginatedPayload(val: unknown): val is PaginatedPayload {
  return (
    typeof val === 'object' &&
    val !== null &&
    'items' in val &&
    Array.isArray((val as PaginatedPayload).items) &&
    ('pagination' in val || 'nextCursor' in val)
  );
}

@Injectable()
export class ResponseTransformInterceptor implements NestInterceptor {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_ENVELOPE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skip) {
      return next.handle();
    }

    const request = context
      .switchToHttp()
      .getRequest<Request & { requestId?: string }>();
    const requestId = request.requestId ?? 'unknown';

    return next.handle().pipe(
      map((payload: unknown): ApiSuccessResponse<unknown> => {
        if (isPaginatedPayload(payload)) {
          return {
            success: true,
            data: payload.items,
            meta: {
              timestamp: new Date().toISOString(),
              requestId,
              path: request.originalUrl,
              ...(payload.pagination ? { pagination: payload.pagination } : {}),
              ...(payload.nextCursor !== undefined
                ? { nextCursor: payload.nextCursor }
                : {}),
            },
          };
        }

        return {
          success: true,
          data: payload,
          meta: {
            timestamp: new Date().toISOString(),
            requestId,
            path: request.originalUrl,
          },
        };
      }),
    );
  }
}
