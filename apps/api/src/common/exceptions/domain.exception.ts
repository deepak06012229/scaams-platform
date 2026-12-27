import { HttpException, HttpStatus } from '@nestjs/common';
import type { ErrorCode } from '@scaams/constants';
import type { ApiErrorDetail } from '@scaams/shared-types';

export class DomainException extends HttpException {
  public readonly errorCode: ErrorCode | string;
  public readonly details?: ApiErrorDetail[];

  constructor(
    status: HttpStatus,
    errorCode: ErrorCode | string,
    message: string,
    details?: ApiErrorDetail[],
  ) {
    super({ code: errorCode, message, details }, status);
    this.errorCode = errorCode;
    this.details = details;
  }
}
