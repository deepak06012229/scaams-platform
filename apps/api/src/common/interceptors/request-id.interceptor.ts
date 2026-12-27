import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { HEADERS } from '@scaams/constants';
import type { Request, Response } from 'express';
import { Observable } from 'rxjs';
import { requestContextStorage } from '../context/request-context';
import { generateUuidV7 } from '../utils/uuid.util';

@Injectable()
export class RequestIdInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request & { requestId?: string }>();
    const response = http.getResponse<Response>();

    const headerVal = request.headers[HEADERS.REQUEST_ID];
    const requestId =
      typeof headerVal === 'string' && headerVal.trim().length > 0
        ? headerVal.trim().slice(0, 64)
        : generateUuidV7();

    request.requestId = requestId;
    response.setHeader('X-Request-Id', requestId);

    const instHeader = request.headers[HEADERS.INSTITUTION_ID];
    const activeInstitutionId =
      typeof instHeader === 'string' && instHeader.trim().length > 0
        ? instHeader.trim()
        : null;

    return new Observable((subscriber) => {
      requestContextStorage.run(
        {
          requestId,
          activeInstitutionId,
          ipAddress: request.ip ?? null,
          userAgent:
            typeof request.headers['user-agent'] === 'string'
              ? request.headers['user-agent'].slice(0, 500)
              : null,
        },
        () => {
          const sub = next.handle().subscribe(subscriber);
          return () => sub.unsubscribe();
        },
      );
    });
  }
}
