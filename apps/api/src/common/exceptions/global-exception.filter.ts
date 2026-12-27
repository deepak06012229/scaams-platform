import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ErrorCodes } from '@scaams/constants';
import type { ApiErrorDetail, ApiErrorResponse } from '@scaams/shared-types';
import type { Request, Response } from 'express';
import { getRequestContext } from '../context/request-context';
import { DomainException } from './domain.exception';

interface PrismaKnownErrorLike {
  code?: string;
  meta?: { target?: unknown; cause?: unknown };
  message: string;
}

function isPrismaKnownError(err: unknown): err is PrismaKnownErrorLike {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    typeof (err as { code?: unknown }).code === 'string' &&
    (err as { code: string }).code.startsWith('P2')
  );
}

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<Request & { requestId?: string }>();
    const response = ctx.getResponse<Response>();

    const requestId =
      request.requestId ??
      (request.headers['x-request-id'] as string | undefined) ??
      getRequestContext()?.requestId ??
      'unknown';

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code: string = ErrorCodes.INTERNAL_SERVER_ERROR;
    let message = 'An unexpected internal error occurred';
    let details: ApiErrorDetail[] | undefined;

    if (exception instanceof DomainException) {
      status = exception.getStatus();
      code = exception.errorCode;
      message = exception.message;
      details = exception.details;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'object' && body !== null) {
        const obj = body as {
          code?: string;
          message?: string | string[];
          details?: ApiErrorDetail[];
          error?: string;
        };
        code =
          obj.code ??
          (status === HttpStatus.BAD_REQUEST
            ? ErrorCodes.VALIDATION_ERROR
            : status === HttpStatus.UNAUTHORIZED
              ? ErrorCodes.AUTH_REQUIRED
              : status === HttpStatus.FORBIDDEN
                ? ErrorCodes.FORBIDDEN_SCOPE
                : status === HttpStatus.NOT_FOUND
                  ? ErrorCodes.RESOURCE_NOT_FOUND
                  : status === HttpStatus.TOO_MANY_REQUESTS
                    ? ErrorCodes.RATE_LIMIT_EXCEEDED
                    : ErrorCodes.INTERNAL_SERVER_ERROR);
        if (Array.isArray(obj.message)) {
          message = 'Request validation failed';
          details = obj.message.map((m) => ({ message: m }));
        } else {
          message = obj.message ?? exception.message;
          details = obj.details;
        }
      } else {
        message = String(body);
      }
    } else if (isPrismaKnownError(exception)) {
      if (exception.code === 'P2002') {
        status = HttpStatus.CONFLICT;
        code = ErrorCodes.DUPLICATE_IDENTIFIER;
        message = 'A record with the provided unique identifier already exists';
      } else if (exception.code === 'P2003') {
        status = HttpStatus.CONFLICT;
        code = ErrorCodes.CONFLICT_STATE;
        message = 'Operation violates a relational integrity constraint';
      } else if (exception.code === 'P2025') {
        status = HttpStatus.NOT_FOUND;
        code = ErrorCodes.RESOURCE_NOT_FOUND;
        message = 'Requested resource was not found';
      } else if (exception.code === 'P2034') {
        status = HttpStatus.CONFLICT;
        code = ErrorCodes.CONFLICT_STATE;
        message = 'Transaction write conflict detected, please retry';
      } else {
        status = HttpStatus.BAD_REQUEST;
        code = ErrorCodes.BUSINESS_RULE_VIOLATION;
        message = 'Database constraint rejected the operation';
      }
    }

    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        {
          requestId,
          path: request.originalUrl,
          method: request.method,
          error:
            exception instanceof Error ? exception.message : String(exception),
        },
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code,
        message,
        ...(details ? { details } : {}),
      },
      meta: {
        timestamp: new Date().toISOString(),
        requestId,
        path: request.originalUrl,
      },
    };

    response.status(status).json(payload);
  }
}
